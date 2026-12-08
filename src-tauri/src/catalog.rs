use crate::db::Database;
use crate::services::{
    auth::{Role, Sessions},
    guard::{self, GuardError},
};
use rusqlite::{Connection, OptionalExtension, Row, Transaction, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, State};

const MAX_AMOUNT: i64 = 999_999_999;
const MAX_SEARCH_CHARS: usize = 120;
const DEFAULT_PAGE_LIMIT: u8 = 50;
const MAX_PAGE_LIMIT: u8 = 100;
const MAX_CUSTOM_IMAGE_CHARS: usize = 70_000;
const MAX_CUSTOM_IMAGE_BYTES: usize = 65_536;
const WEBP_DATA_PREFIX: &str = "data:image/webp;base64,";
const BUILTIN_IMAGE_IDS: &[&str] = &[
    "lipstick",
    "nail_polish",
    "perfume",
    "mascara",
    "cream",
    "serum",
];

const CATALOG_COLUMNS: &str = "
    SELECT v.id, p.name, p.brand, v.label, v.sku, v.barcode,
           v.price_minor, v.stock_quantity, v.reorder_level, v.archived";
const CATALOG_FROM: &str = "FROM product_variants v JOIN products p ON p.id = v.product_id";

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogItem {
    id: i64,
    name: String,
    brand: String,
    label: String,
    sku: String,
    barcode: Option<String>,
    price_minor: i64,
    stock_quantity: i64,
    reorder_level: i64,
    archived: bool,
    image_type: Option<String>,
    image_data: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogChange {
    variant_id: i64,
    price_minor: i64,
    archived: bool,
    image_type: Option<String>,
    image_data: Option<String>,
    update_image: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateItem {
    name: String,
    brand: String,
    label: String,
    sku: String,
    barcode: String,
    price_minor: i64,
    reorder_level: i64,
    image_type: Option<String>,
    image_data: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProduct {
    request_id: String,
    name: String,
    brand: String,
    image_type: Option<String>,
    image_data: Option<String>,
    variants: Vec<CreateProductVariant>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProductVariant {
    label: String,
    sku: String,
    sku_generated: bool,
    barcode: Option<String>,
    price_minor: i64,
    reorder_level: i64,
    opening_quantity: Option<i64>,
    image_type: Option<String>,
    image_data: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddProductVariant {
    request_id: String,
    product_id: i64,
    variant: CreateProductVariant,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductImageChange {
    product_id: i64,
    image_type: Option<String>,
    image_data: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductSummary {
    id: i64,
    name: String,
    brand: String,
    variant_count: i64,
    active_variant_count: i64,
    image_type: Option<String>,
    image_data: Option<String>,
    simple_price_minor: Option<i64>,
    simple_stock_quantity: Option<i64>,
    matched_variant_id: Option<i64>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductDetail {
    id: i64,
    name: String,
    brand: String,
    image_type: Option<String>,
    image_data: Option<String>,
    variants: Vec<CatalogItem>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExactCodeResolution {
    status: &'static str,
    product_id: Option<i64>,
    item: Option<CatalogItem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StockReceipt {
    variant_id: i64,
    quantity: i64,
    note: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockMovement {
    id: i64,
    kind: String,
    quantity_delta: i64,
    note: String,
    recorded_at: String,
    operator: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckoutVariantQuery {
    pub search: Option<String>,
    pub in_stock_only: Option<bool>,
    pub offset: Option<u32>,
    pub limit: Option<u8>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckoutVariant {
    pub id: i64,
    pub product_id: i64,
    pub name: String,
    pub brand: String,
    pub label: String,
    pub sku: String,
    pub barcode: Option<String>,
    pub price_minor: i64,
    pub stock_quantity: i64,
    pub reorder_level: i64,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CatalogError {
    InvalidInput,
    DuplicateIdentifier,
    RequestConflict,
    ItemUnavailable,
    StockLimit,
    InsufficientStock,
    LicenseRequired,
    Unauthorized,
    StorageUnavailable,
}

impl From<GuardError> for CatalogError {
    fn from(error: GuardError) -> Self {
        match error {
            GuardError::LicenseRequired => Self::LicenseRequired,
            GuardError::Unauthorized | GuardError::OwnerRequired => Self::Unauthorized,
            GuardError::Storage => Self::StorageUnavailable,
        }
    }
}

impl From<rusqlite::Error> for CatalogError {
    fn from(_: rusqlite::Error) -> Self {
        Self::StorageUnavailable
    }
}

#[tauri::command]
pub fn catalog_list(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    include_images: Option<bool>,
) -> Result<Vec<CatalogItem>, CatalogError> {
    guard::require_license(&app)?;
    guard::require_session(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    let images = if include_images.unwrap_or(true) {
        "v.image_type, v.image_data"
    } else {
        "NULL, NULL"
    };
    let mut query = connection.prepare(&format!(
        "{CATALOG_COLUMNS}, {images} {CATALOG_FROM} ORDER BY p.name, v.label, v.id"
    ))?;
    Ok(query
        .query_map([], catalog_row)?
        .collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn catalog_create(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    item: CreateItem,
) -> Result<CatalogItem, CatalogError> {
    guard::require_license(&app)?;
    guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    create(&mut connection, item)
}

#[tauri::command]
pub fn catalog_sku_suggest(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    count: Option<u8>,
) -> Result<Vec<String>, CatalogError> {
    guard::require_license(&app)?;
    guard::require_session(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    suggest_skus(&connection, count.unwrap_or(1))
}

#[tauri::command]
pub fn catalog_create_product(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    product: CreateProduct,
) -> Result<ProductDetail, CatalogError> {
    guard::require_license(&app)?;
    let operator = guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    create_product(&mut connection, product, operator.id)
}

#[tauri::command]
pub fn catalog_add_variant(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    input: AddProductVariant,
) -> Result<CatalogItem, CatalogError> {
    guard::require_license(&app)?;
    let operator = guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    add_product_variant(&mut connection, input, operator.id)
}

#[tauri::command]
pub fn catalog_products(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    search: Option<String>,
    offset: Option<u32>,
    limit: Option<u8>,
    include_archived: Option<bool>,
) -> Result<Vec<ProductSummary>, CatalogError> {
    guard::require_license(&app)?;
    let include_archived =
        authorize_products_query(&sessions, &token, include_archived.unwrap_or(false))?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    product_summaries(
        &connection,
        search.as_deref().unwrap_or(""),
        offset.unwrap_or(0),
        limit.unwrap_or(DEFAULT_PAGE_LIMIT),
        include_archived,
    )
}

#[tauri::command]
pub fn catalog_checkout_variants(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    query: Option<CheckoutVariantQuery>,
) -> Result<Vec<CheckoutVariant>, CatalogError> {
    guard::require_license(&app)?;
    guard::require_session(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    checkout_variants(&connection, &query.unwrap_or_default())
}

#[tauri::command]
pub fn catalog_resolve_code(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    code: String,
) -> Result<ExactCodeResolution, CatalogError> {
    guard::require_license(&app)?;
    guard::require_session(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    resolve_code(&connection, &code)
}

#[tauri::command]
pub fn catalog_product_detail(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    product_id: i64,
) -> Result<ProductDetail, CatalogError> {
    guard::require_license(&app)?;
    let include_archived = authorize_product_detail_query(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    product_detail(&connection, product_id, include_archived)
}

#[tauri::command]
pub fn catalog_product_update_image(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    change: ProductImageChange,
) -> Result<ProductDetail, CatalogError> {
    guard::require_license(&app)?;
    guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    update_product_image(&mut connection, change)
}

#[tauri::command]
pub fn catalog_update(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    change: CatalogChange,
) -> Result<CatalogItem, CatalogError> {
    guard::require_license(&app)?;
    guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    update(&mut connection, change)
}

fn decode_base64(input: &str) -> Option<Vec<u8>> {
    let mut buffer = Vec::with_capacity(input.len() * 3 / 4);
    let mut accumulator: u32 = 0;
    let mut bits: u32 = 0;
    for &byte in input.as_bytes() {
        if byte.is_ascii_whitespace() {
            continue;
        }
        if byte == b'=' {
            break;
        }
        let val = match byte {
            b'A'..=b'Z' => byte - b'A',
            b'a'..=b'z' => byte - b'a' + 26,
            b'0'..=b'9' => byte - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return None,
        };
        accumulator = (accumulator << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            buffer.push((accumulator >> bits) as u8);
        }
    }
    Some(buffer)
}

fn validate_builtin_image(data: &str) -> Result<String, CatalogError> {
    let normalized = data.trim().replace('-', "_");
    if BUILTIN_IMAGE_IDS.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(CatalogError::InvalidInput)
    }
}

fn validate_custom_image(data: &str) -> Result<String, CatalogError> {
    let trimmed = data.trim();
    if !trimmed.starts_with(WEBP_DATA_PREFIX) || trimmed.len() > MAX_CUSTOM_IMAGE_CHARS {
        return Err(CatalogError::InvalidInput);
    }
    let encoded = &trimmed[WEBP_DATA_PREFIX.len()..];
    let decoded = decode_base64(encoded).ok_or(CatalogError::InvalidInput)?;
    if decoded.len() < 12 || decoded.len() > MAX_CUSTOM_IMAGE_BYTES {
        return Err(CatalogError::InvalidInput);
    }
    if &decoded[0..4] != b"RIFF" || &decoded[8..12] != b"WEBP" {
        return Err(CatalogError::InvalidInput);
    }
    Ok(trimmed.to_string())
}

fn validate_image(
    image_type: Option<&str>,
    image_data: Option<&str>,
) -> Result<(Option<String>, Option<String>), CatalogError> {
    match (image_type.map(str::trim), image_data.map(str::trim)) {
        (Some("builtin"), Some(data)) if !data.is_empty() => {
            let valid_id = validate_builtin_image(data)?;
            Ok((Some("builtin".to_string()), Some(valid_id)))
        }
        (Some("custom"), Some(data)) if !data.is_empty() => {
            let valid_custom = validate_custom_image(data)?;
            Ok((Some("custom".to_string()), Some(valid_custom)))
        }
        (None, None) | (Some(""), Some("")) | (Some(""), None) | (None, Some("")) => {
            Ok((None, None))
        }
        _ => Err(CatalogError::InvalidInput),
    }
}

fn update(connection: &mut Connection, change: CatalogChange) -> Result<CatalogItem, CatalogError> {
    if change.variant_id <= 0 || !(0..=MAX_AMOUNT).contains(&change.price_minor) {
        return Err(CatalogError::InvalidInput);
    }
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if change.update_image.unwrap_or(false) {
        let (image_type, image_data) =
            validate_image(change.image_type.as_deref(), change.image_data.as_deref())?;
        transaction.execute(
            "UPDATE product_variants SET price_minor = ?2, archived = ?3, image_type = ?4, image_data = ?5 WHERE id = ?1",
            params![change.variant_id, change.price_minor, change.archived, image_type, image_data],
        )?;
    } else {
        transaction.execute(
            "UPDATE product_variants SET price_minor = ?2, archived = ?3 WHERE id = ?1",
            params![change.variant_id, change.price_minor, change.archived],
        )?;
    }
    let item = query_item(&transaction, change.variant_id)?;
    transaction.commit()?;
    Ok(item)
}

fn update_product_image(
    connection: &mut Connection,
    change: ProductImageChange,
) -> Result<ProductDetail, CatalogError> {
    if change.product_id <= 0 {
        return Err(CatalogError::InvalidInput);
    }
    let (image_type, image_data) =
        validate_image(change.image_type.as_deref(), change.image_data.as_deref())?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let changed = transaction.execute(
        "UPDATE products SET image_type = ?2, image_data = ?3 WHERE id = ?1",
        params![change.product_id, image_type, image_data],
    )?;
    if changed == 0 {
        return Err(CatalogError::ItemUnavailable);
    }
    let product = product_detail(&transaction, change.product_id, true)?;
    transaction.commit()?;
    Ok(product)
}

#[tauri::command]
pub fn stock_receive(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    receipt: StockReceipt,
) -> Result<CatalogItem, CatalogError> {
    guard::require_license(&app)?;
    let operator = guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    move_stock(&mut connection, receipt, operator.id, false)
}

#[tauri::command]
pub fn stock_adjust(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    adjustment: StockReceipt,
) -> Result<CatalogItem, CatalogError> {
    guard::require_license(&app)?;
    let operator = guard::require_owner(&sessions, &token)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    move_stock(&mut connection, adjustment, operator.id, true)
}

#[tauri::command]
pub fn stock_history(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    variant_id: i64,
    before_id: Option<i64>,
) -> Result<Vec<StockMovement>, CatalogError> {
    guard::require_license(&app)?;
    guard::require_owner(&sessions, &token)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    let mut statement = connection.prepare(
        "SELECT m.id, m.kind, m.quantity_delta, m.note, m.recorded_at, o.username
         FROM stock_movements m LEFT JOIN operators o ON o.id = m.operator_id
         WHERE m.variant_id = ?1 AND (?2 IS NULL OR m.id < ?2)
         ORDER BY m.id DESC LIMIT 50",
    )?;
    Ok(statement
        .query_map(params![variant_id, before_id], |row| {
            Ok(StockMovement {
                id: row.get(0)?,
                kind: row.get(1)?,
                quantity_delta: row.get(2)?,
                note: row.get(3)?,
                recorded_at: row.get(4)?,
                operator: row.get(5)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

fn authorize_products_query(
    sessions: &Sessions,
    token: &str,
    include_archived: bool,
) -> Result<bool, CatalogError> {
    let operator = guard::require_session(sessions, token)?;
    if include_archived && !matches!(operator.role, Role::Owner) {
        return Err(CatalogError::Unauthorized);
    }
    Ok(include_archived)
}

fn authorize_product_detail_query(
    sessions: &Sessions,
    token: &str,
) -> Result<bool, CatalogError> {
    let operator = guard::require_session(sessions, token)?;
    Ok(matches!(operator.role, Role::Owner))
}

fn normalize_search_and_bounds(
    search: &str,
    limit: u8,
) -> Result<(&str, String), CatalogError> {
    if search.chars().count() > MAX_SEARCH_CHARS || limit == 0 || limit > MAX_PAGE_LIMIT {
        return Err(CatalogError::InvalidInput);
    }
    let query = search.trim();
    let escaped = query
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    Ok((query, format!("%{escaped}%")))
}

fn suggest_skus(connection: &Connection, count: u8) -> Result<Vec<String>, CatalogError> {
    if !(1..=20).contains(&count) {
        return Err(CatalogError::InvalidInput);
    }
    let mut next = connection.query_row(
        "SELECT next_value FROM sku_allocation WHERE id = 1",
        [],
        |row| row.get::<_, i64>(0),
    )?;
    let mut suggestions = Vec::with_capacity(count as usize);
    while suggestions.len() < count as usize {
        let candidate = format!("FLOW-{next:06}");
        next += 1;
        if !identifier_used(connection, &candidate)? {
            suggestions.push(candidate);
        }
    }
    Ok(suggestions)
}

fn product_summaries(
    connection: &Connection,
    search: &str,
    offset: u32,
    limit: u8,
    include_archived: bool,
) -> Result<Vec<ProductSummary>, CatalogError> {
    let (query, pattern) = normalize_search_and_bounds(search, limit)?;
    let mut statement = connection.prepare(
        "SELECT p.id, p.name, p.brand, COUNT(v.id), SUM(CASE WHEN v.archived = 0 THEN 1 ELSE 0 END), p.image_type, p.image_data,
         CASE WHEN COUNT(v.id) = 1 THEN MAX(v.price_minor) END,
         CASE WHEN COUNT(v.id) = 1 THEN MAX(v.stock_quantity) END,
         (SELECT v2.id FROM product_variants v2
          WHERE v2.product_id = p.id AND (?5 <> 0 OR v2.archived = 0)
            AND (?1 <> '' AND (v2.sku LIKE ?2 ESCAPE '\\' COLLATE NOCASE OR v2.barcode LIKE ?2 ESCAPE '\\' COLLATE NOCASE))
          ORDER BY v2.id LIMIT 1)
         FROM products p LEFT JOIN product_variants v ON v.product_id = p.id
         WHERE (?1 = '' OR p.name LIKE ?2 ESCAPE '\\' COLLATE NOCASE OR p.brand LIKE ?2 ESCAPE '\\' COLLATE NOCASE
           OR EXISTS (SELECT 1 FROM product_variants vs WHERE vs.product_id = p.id AND (?5 <> 0 OR vs.archived = 0)
             AND (vs.sku LIKE ?2 ESCAPE '\\' COLLATE NOCASE OR vs.barcode LIKE ?2 ESCAPE '\\' COLLATE NOCASE)))
         GROUP BY p.id ORDER BY p.name COLLATE NOCASE, p.id LIMIT ?3 OFFSET ?4",
    )?;
    statement
        .query_map(
            params![
                query,
                pattern,
                limit as i64,
                offset as i64,
                include_archived
            ],
            |row| {
                Ok(ProductSummary {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    brand: row.get(2)?,
                    variant_count: row.get(3)?,
                    active_variant_count: row.get(4)?,
                    image_type: row.get(5)?,
                    image_data: row.get(6)?,
                    simple_price_minor: row.get(7)?,
                    simple_stock_quantity: row.get(8)?,
                    matched_variant_id: row.get(9)?,
                })
            },
        )?
        .collect::<Result<_, _>>()
        .map_err(Into::into)
}

fn checkout_variants(
    connection: &Connection,
    input: &CheckoutVariantQuery,
) -> Result<Vec<CheckoutVariant>, CatalogError> {
    let limit = input.limit.unwrap_or(DEFAULT_PAGE_LIMIT);
    let offset = input.offset.unwrap_or(0);
    let in_stock_only = input.in_stock_only.unwrap_or(false);
    let (query, pattern) =
        normalize_search_and_bounds(input.search.as_deref().unwrap_or(""), limit)?;
    let mut statement = connection.prepare(
        "SELECT v.id, p.id, p.name, p.brand, v.label, v.sku, v.barcode,
                v.price_minor, v.stock_quantity, v.reorder_level
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.archived = 0
           AND (?1 = 0 OR v.stock_quantity > 0)
           AND (?2 = ''
             OR p.name LIKE ?3 ESCAPE '\\' COLLATE NOCASE
             OR p.brand LIKE ?3 ESCAPE '\\' COLLATE NOCASE
             OR v.label LIKE ?3 ESCAPE '\\' COLLATE NOCASE
             OR v.sku LIKE ?3 ESCAPE '\\' COLLATE NOCASE
             OR v.barcode LIKE ?3 ESCAPE '\\' COLLATE NOCASE)
         ORDER BY p.name COLLATE NOCASE, p.id, v.label COLLATE NOCASE, v.id
         LIMIT ?4 OFFSET ?5",
    )?;
    statement
        .query_map(
            params![
                in_stock_only,
                query,
                pattern,
                limit as i64,
                offset as i64
            ],
            |row| {
                Ok(CheckoutVariant {
                    id: row.get(0)?,
                    product_id: row.get(1)?,
                    name: row.get(2)?,
                    brand: row.get(3)?,
                    label: row.get(4)?,
                    sku: row.get(5)?,
                    barcode: row.get(6)?,
                    price_minor: row.get(7)?,
                    stock_quantity: row.get(8)?,
                    reorder_level: row.get(9)?,
                })
            },
        )?
        .collect::<Result<_, _>>()
        .map_err(Into::into)
}

fn product_detail(
    connection: &Connection,
    product_id: i64,
    include_archived: bool,
) -> Result<ProductDetail, CatalogError> {
    if product_id <= 0 {
        return Err(CatalogError::InvalidInput);
    }
    let parent = connection
        .query_row(
            "SELECT id, name, brand, image_type, image_data FROM products WHERE id = ?1",
            [product_id],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                ))
            },
        )
        .optional()?
        .ok_or(CatalogError::ItemUnavailable)?;
    let mut statement = connection.prepare(&format!(
        "{CATALOG_COLUMNS}, v.image_type, v.image_data {CATALOG_FROM}
         WHERE v.product_id = ?1 AND (?2 <> 0 OR v.archived = 0)
         ORDER BY v.label COLLATE NOCASE, v.id"
    ))?;
    let variants = statement
        .query_map(params![product_id, include_archived], catalog_row)?
        .collect::<Result<_, _>>()?;
    Ok(ProductDetail {
        id: parent.0,
        name: parent.1,
        brand: parent.2,
        image_type: parent.3,
        image_data: parent.4,
        variants,
    })
}

fn resolve_code(connection: &Connection, code: &str) -> Result<ExactCodeResolution, CatalogError> {
    let code = code.trim();
    if code.is_empty() || code.chars().count() > 64 {
        return Err(CatalogError::InvalidInput);
    }
    let mut statement = connection.prepare(&format!(
        "{CATALOG_COLUMNS}, v.image_type, v.image_data, p.id {CATALOG_FROM}
         WHERE v.sku = ?1 COLLATE NOCASE OR v.barcode = ?1 COLLATE NOCASE
         ORDER BY v.id LIMIT 2"
    ))?;
    let found = statement
        .query_map([code], |row| Ok((catalog_row(row)?, row.get::<_, i64>(12)?)))?
        .collect::<Result<Vec<_>, _>>()?;
    if found.is_empty() {
        return Ok(ExactCodeResolution { status: "missing", product_id: None, item: None });
    }
    if found.len() > 1 {
        return Ok(ExactCodeResolution { status: "ambiguous", product_id: None, item: None });
    }
    let (item, product_id) = found.into_iter().next().expect("one exact code match");
    let status = if item.archived { "archived" } else { "found" };
    Ok(ExactCodeResolution { status, product_id: Some(product_id), item: Some(item) })
}

fn validate_request_id(request_id: &str) -> Result<(), CatalogError> {
    if request_id.trim().is_empty() || request_id.chars().count() > 128 {
        Err(CatalogError::InvalidInput)
    } else {
        Ok(())
    }
}

fn request_hash(fields: &[String]) -> String {
    let mut digest = Sha256::new();
    for field in fields {
        digest.update((field.len() as u64).to_be_bytes());
        digest.update(field.as_bytes());
    }
    digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn product_request_hash(product: &CreateProduct) -> String {
    let mut fields = vec![
        product.name.trim().to_string(),
        product.brand.trim().to_string(),
        product.image_type.clone().unwrap_or_default(),
        product.image_data.clone().unwrap_or_default(),
    ];
    for variant in &product.variants {
        fields.extend([
            variant.label.trim().to_string(),
            variant.sku.trim().to_string(),
            variant.sku_generated.to_string(),
            variant.barcode.clone().unwrap_or_default(),
            variant.price_minor.to_string(),
            variant.reorder_level.to_string(),
            variant.opening_quantity.unwrap_or(0).to_string(),
            variant.image_type.clone().unwrap_or_default(),
            variant.image_data.clone().unwrap_or_default(),
        ]);
    }
    request_hash(&fields)
}

fn variant_request_hash(input: &AddProductVariant) -> String {
    request_hash(&[
        input.product_id.to_string(),
        input.variant.label.trim().to_string(),
        input.variant.sku.trim().to_string(),
        input.variant.sku_generated.to_string(),
        input.variant.barcode.clone().unwrap_or_default(),
        input.variant.price_minor.to_string(),
        input.variant.reorder_level.to_string(),
        input.variant.opening_quantity.unwrap_or(0).to_string(),
        input.variant.image_type.clone().unwrap_or_default(),
        input.variant.image_data.clone().unwrap_or_default(),
    ])
}

fn replay_request(
    transaction: &Transaction<'_>,
    request_id: &str,
    operator_id: i64,
    hash: &str,
) -> Result<Option<(i64, Option<i64>)>, CatalogError> {
    let previous = transaction.query_row(
        "SELECT product_id, result_variant_id, operator_id, request_hash FROM catalog_requests WHERE request_id = ?1",
        [request_id],
        |row| Ok((row.get::<_, i64>(0)?, row.get::<_, Option<i64>>(1)?, row.get::<_, i64>(2)?, row.get::<_, String>(3)?)),
    ).optional()?;
    match previous {
        None => Ok(None),
        Some((product_id, variant_id, saved_operator, saved_hash))
            if saved_operator == operator_id && saved_hash == hash =>
        {
            Ok(Some((product_id, variant_id)))
        }
        Some(_) => Err(CatalogError::RequestConflict),
    }
}

fn save_request(
    transaction: &Transaction<'_>,
    request_id: &str,
    operator_id: i64,
    product_id: i64,
    variant_id: Option<i64>,
    hash: &str,
) -> Result<(), CatalogError> {
    transaction.execute(
        "INSERT INTO catalog_requests (request_id, operator_id, product_id, result_variant_id, request_hash) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![request_id, operator_id, product_id, variant_id, hash],
    )?;
    Ok(())
}

fn identifier_used(connection: &Connection, identifier: &str) -> Result<bool, CatalogError> {
    Ok(connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM product_variants WHERE sku = ?1 COLLATE NOCASE OR barcode = ?1 COLLATE NOCASE)",
        [identifier],
        |row| row.get(0),
    )?)
}

fn allocate_sku(
    transaction: &Transaction<'_>,
    preferred: &str,
    generated: bool,
) -> Result<String, CatalogError> {
    let requested = preferred.trim();
    if !generated && !valid_identifier(requested) {
        return Err(CatalogError::InvalidInput);
    }
    if !generated && identifier_used(transaction, requested)? {
        return Err(CatalogError::DuplicateIdentifier);
    }
    if !generated {
        return Ok(requested.to_string());
    }
    if generated
        && !requested.is_empty()
        && valid_identifier(requested)
        && !identifier_used(transaction, requested)?
    {
        bump_sku_sequence(transaction, requested)?;
        return Ok(requested.to_string());
    }
    let mut next: i64 = transaction.query_row(
        "SELECT next_value FROM sku_allocation WHERE id = 1",
        [],
        |row| row.get(0),
    )?;
    loop {
        let candidate = format!("FLOW-{next:06}");
        next += 1;
        if !identifier_used(transaction, &candidate)? {
            transaction.execute(
                "UPDATE sku_allocation SET next_value = ?1 WHERE id = 1",
                [next],
            )?;
            return Ok(candidate);
        }
    }
}

fn bump_sku_sequence(transaction: &Transaction<'_>, sku: &str) -> Result<(), CatalogError> {
    if let Some(number) = sku
        .strip_prefix("FLOW-")
        .and_then(|suffix| suffix.parse::<i64>().ok())
    {
        transaction.execute(
            "UPDATE sku_allocation SET next_value = MAX(next_value, ?1) WHERE id = 1",
            [number.saturating_add(1)],
        )?;
    }
    Ok(())
}

fn valid_identifier(identifier: &str) -> bool {
    !identifier.is_empty() && identifier.chars().count() <= 64
}

fn validate_variant(input: &CreateProductVariant) -> Result<(), CatalogError> {
    let label = input.label.trim();
    let barcode = input.barcode.as_deref().unwrap_or("").trim();
    if label.chars().count() > 120
        || barcode.chars().count() > 64
        || !(0..=MAX_AMOUNT).contains(&input.price_minor)
        || !(0..=MAX_AMOUNT).contains(&input.reorder_level)
        || !(0..=MAX_AMOUNT).contains(&input.opening_quantity.unwrap_or(0))
    {
        return Err(CatalogError::InvalidInput);
    }
    validate_image(input.image_type.as_deref(), input.image_data.as_deref())?;
    Ok(())
}

fn insert_variant(
    transaction: &Transaction<'_>,
    product_id: i64,
    input: &CreateProductVariant,
    operator_id: i64,
) -> Result<CatalogItem, CatalogError> {
    validate_variant(input)?;
    let sku = allocate_sku(transaction, &input.sku, input.sku_generated)?;
    let barcode = input.barcode.as_deref().unwrap_or("").trim();
    if !barcode.is_empty() && !valid_identifier(barcode) {
        return Err(CatalogError::InvalidInput);
    }
    if !barcode.is_empty() && identifier_used(transaction, barcode)? {
        return Err(CatalogError::DuplicateIdentifier);
    }
    let (image_type, image_data) =
        validate_image(input.image_type.as_deref(), input.image_data.as_deref())?;
    transaction.execute(
        "INSERT INTO product_variants (product_id, label, sku, barcode, price_minor, reorder_level, image_type, image_data)
         VALUES (?1, ?2, ?3, NULLIF(?4, ''), ?5, ?6, ?7, ?8)",
        params![product_id, input.label.trim(), sku, barcode, input.price_minor, input.reorder_level, image_type, image_data],
    ).map_err(map_identifier_error)?;
    let variant_id = transaction.last_insert_rowid();
    let opening = input.opening_quantity.unwrap_or(0);
    if opening > 0 {
        transaction.execute(
            "UPDATE product_variants SET stock_quantity = ?1 WHERE id = ?2",
            params![opening, variant_id],
        )?;
        transaction.execute(
            "INSERT INTO stock_movements (variant_id, kind, quantity_delta, note, operator_id) VALUES (?1, 'receipt', ?2, 'Opening stock', ?3)",
            params![variant_id, opening, operator_id],
        )?;
    }
    query_item(transaction, variant_id)
}

fn map_identifier_error(error: rusqlite::Error) -> CatalogError {
    match error {
        rusqlite::Error::SqliteFailure(failure, _)
            if failure.code == rusqlite::ErrorCode::ConstraintViolation =>
        {
            CatalogError::DuplicateIdentifier
        }
        other => CatalogError::from(other),
    }
}

fn create_product(
    connection: &mut Connection,
    product: CreateProduct,
    operator_id: i64,
) -> Result<ProductDetail, CatalogError> {
    validate_request_id(&product.request_id)?;
    if product.name.trim().is_empty()
        || product.name.trim().chars().count() > 120
        || product.brand.trim().chars().count() > 120
        || product.variants.is_empty()
        || product.variants.len() > 100
    {
        return Err(CatalogError::InvalidInput);
    }
    let (image_type, image_data) =
        validate_image(product.image_type.as_deref(), product.image_data.as_deref())?;
    for variant in &product.variants {
        validate_variant(variant)?;
    }
    let hash = product_request_hash(&product);
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if let Some((product_id, _)) =
        replay_request(&transaction, &product.request_id, operator_id, &hash)?
    {
        return product_detail(&transaction, product_id, true);
    }
    transaction.execute(
        "INSERT INTO products (name, brand, image_type, image_data) VALUES (?1, ?2, ?3, ?4)",
        params![
            product.name.trim(),
            product.brand.trim(),
            image_type,
            image_data
        ],
    )?;
    let product_id = transaction.last_insert_rowid();
    for variant in &product.variants {
        insert_variant(&transaction, product_id, variant, operator_id)?;
    }
    save_request(
        &transaction,
        &product.request_id,
        operator_id,
        product_id,
        None,
        &hash,
    )?;
    let detail = product_detail(&transaction, product_id, true)?;
    transaction.commit()?;
    Ok(detail)
}

fn add_product_variant(
    connection: &mut Connection,
    input: AddProductVariant,
    operator_id: i64,
) -> Result<CatalogItem, CatalogError> {
    validate_request_id(&input.request_id)?;
    if input.product_id <= 0 {
        return Err(CatalogError::InvalidInput);
    }
    validate_variant(&input.variant)?;
    let hash = variant_request_hash(&input);
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if let Some((product_id, variant_id)) =
        replay_request(&transaction, &input.request_id, operator_id, &hash)?
    {
        if product_id != input.product_id {
            return Err(CatalogError::RequestConflict);
        }
        return query_item(
            &transaction,
            variant_id.ok_or(CatalogError::RequestConflict)?,
        );
    }
    let exists: bool = transaction.query_row(
        "SELECT EXISTS(SELECT 1 FROM products WHERE id = ?1)",
        [input.product_id],
        |row| row.get(0),
    )?;
    if !exists {
        return Err(CatalogError::ItemUnavailable);
    }
    let item = insert_variant(&transaction, input.product_id, &input.variant, operator_id)?;
    save_request(
        &transaction,
        &input.request_id,
        operator_id,
        input.product_id,
        Some(item.id),
        &hash,
    )?;
    transaction.commit()?;
    Ok(item)
}

fn create(connection: &mut Connection, item: CreateItem) -> Result<CatalogItem, CatalogError> {
    let name = item.name.trim();
    let brand = item.brand.trim();
    let label = item.label.trim();
    let sku = item.sku.trim();
    let barcode = item.barcode.trim();
    if name.is_empty()
        || sku.is_empty()
        || ![name, brand, label]
            .iter()
            .all(|value| value.chars().count() <= 120)
        || ![sku, barcode]
            .iter()
            .all(|value| value.chars().count() <= 64)
        || !(0..=MAX_AMOUNT).contains(&item.price_minor)
        || !(0..=MAX_AMOUNT).contains(&item.reorder_level)
    {
        return Err(CatalogError::InvalidInput);
    }

    let (image_type, image_data) =
        validate_image(item.image_type.as_deref(), item.image_data.as_deref())?;

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let duplicate: bool = transaction.query_row(
        "SELECT EXISTS(SELECT 1 FROM product_variants
        WHERE sku = ?1 OR (barcode IS NOT NULL AND barcode = ?1 COLLATE NOCASE)
        OR (?2 <> '' AND (sku = ?2 OR barcode = ?2)))",
        params![sku, barcode],
        |row| row.get(0),
    )?;
    if duplicate {
        return Err(CatalogError::DuplicateIdentifier);
    }
    // Match the same display name and brand so a second SKU becomes a variant.
    transaction.execute(
        "INSERT INTO products (name, brand) SELECT ?1, ?2
         WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = ?1 AND brand = ?2)",
        params![name, brand],
    )?;
    transaction.execute(
        "INSERT INTO product_variants (product_id, label, sku, barcode, price_minor, reorder_level, image_type, image_data)
         VALUES ((SELECT id FROM products WHERE name = ?1 AND brand = ?2),
                 ?3, ?4, NULLIF(?5, ''), ?6, ?7, ?8, ?9)",
        params![
            name,
            brand,
            label,
            sku,
            barcode,
            item.price_minor,
            item.reorder_level,
            image_type,
            image_data
        ],
    )?;
    let saved = query_item(&transaction, transaction.last_insert_rowid())?;
    transaction.commit()?;
    Ok(saved)
}

fn move_stock(
    connection: &mut Connection,
    receipt: StockReceipt,
    operator_id: i64,
    adjusting: bool,
) -> Result<CatalogItem, CatalogError> {
    let note = receipt.note.trim();
    let lower_bound = if adjusting { -MAX_AMOUNT } else { 1 };
    if receipt.variant_id <= 0
        || !(lower_bound..=MAX_AMOUNT).contains(&receipt.quantity)
        || receipt.quantity == 0
        || (adjusting && note.is_empty())
        || note.chars().count() > 240
    {
        return Err(CatalogError::InvalidInput);
    }

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let current = query_item(&transaction, receipt.variant_id)?;
    let next_quantity = current.stock_quantity + receipt.quantity;
    if next_quantity < 0 {
        return Err(CatalogError::InsufficientStock);
    }
    if next_quantity > MAX_AMOUNT {
        return Err(CatalogError::StockLimit);
    }
    transaction.execute(
        "UPDATE product_variants SET stock_quantity = stock_quantity + ?1 WHERE id = ?2",
        params![receipt.quantity, receipt.variant_id],
    )?;
    transaction.execute(
        "INSERT INTO stock_movements (variant_id, kind, quantity_delta, note, operator_id)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            receipt.variant_id,
            if adjusting { "adjustment" } else { "receipt" },
            receipt.quantity,
            note,
            operator_id
        ],
    )?;
    let saved = query_item(&transaction, receipt.variant_id)?;
    transaction.commit()?;
    Ok(saved)
}

fn query_item(connection: &Connection, id: i64) -> Result<CatalogItem, CatalogError> {
    connection
        .query_row(
            &format!(
                "{CATALOG_COLUMNS}, v.image_type, v.image_data {CATALOG_FROM} WHERE v.id = ?1"
            ),
            [id],
            catalog_row,
        )
        .map_err(|error| match error {
            rusqlite::Error::QueryReturnedNoRows => CatalogError::ItemUnavailable,
            _ => CatalogError::StorageUnavailable,
        })
}

fn catalog_row(row: &Row<'_>) -> rusqlite::Result<CatalogItem> {
    Ok(CatalogItem {
        id: row.get(0)?,
        name: row.get(1)?,
        brand: row.get(2)?,
        label: row.get(3)?,
        sku: row.get(4)?,
        barcode: row.get(5)?,
        price_minor: row.get(6)?,
        stock_quantity: row.get(7)?,
        reorder_level: row.get(8)?,
        archived: row.get(9)?,
        image_type: row.get(10)?,
        image_data: row.get(11)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn create_request(request_id: &str, sku: &str) -> CreateProduct {
        CreateProduct {
            request_id: request_id.into(),
            name: "Grouped lipstick".into(),
            brand: "Flowery".into(),
            image_type: Some("builtin".into()),
            image_data: Some("lipstick".into()),
            variants: vec![
                CreateProductVariant {
                    label: "Rose".into(),
                    sku: sku.into(),
                    sku_generated: true,
                    barcode: None,
                    price_minor: 12000,
                    reorder_level: 2,
                    opening_quantity: Some(3),
                    image_type: None,
                    image_data: None,
                },
                CreateProductVariant {
                    label: "Berry".into(),
                    sku: "BERRY-01".into(),
                    sku_generated: false,
                    barcode: Some("123456".into()),
                    price_minor: 13000,
                    reorder_level: 1,
                    opening_quantity: Some(2),
                    image_type: Some("builtin".into()),
                    image_data: Some("serum".into()),
                },
            ],
        }
    }

    fn add_owner(database: &Connection) {
        database.execute("INSERT INTO operators (id, username, password_hash, role) VALUES (1, 'owner', 'hash', 'owner')", []).unwrap();
    }

    #[test]
    fn inventory_balance_and_ledger_commit_together() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let variant = create(
            &mut database,
            CreateItem {
                name: "Blush".into(),
                brand: String::new(),
                label: "Peach".into(),
                sku: "BL-01".into(),
                barcode: String::new(),
                price_minor: 12_000,
                reorder_level: 2,
                image_type: None,
                image_data: None,
            },
        )
        .unwrap();
        let movement = |quantity, note: &str| StockReceipt {
            variant_id: variant.id,
            quantity,
            note: note.into(),
        };

        assert_eq!(
            move_stock(&mut database, movement(5, ""), 1, false)
                .unwrap()
                .stock_quantity,
            5
        );
        assert_eq!(
            move_stock(&mut database, movement(-2, "Damaged"), 1, true)
                .unwrap()
                .stock_quantity,
            3
        );
        assert!(matches!(
            move_stock(&mut database, movement(-4, "Damaged"), 1, true),
            Err(CatalogError::InsufficientStock)
        ));
        database
            .execute_batch(
                "CREATE TEMP TRIGGER fail_ledger BEFORE INSERT ON stock_movements
                 BEGIN SELECT RAISE(ABORT, 'simulated ledger write failure'); END;",
            )
            .unwrap();
        assert!(matches!(
            move_stock(&mut database, movement(2, ""), 1, false),
            Err(CatalogError::StorageUnavailable)
        ));
        let ledger: (i64, i64) = database
            .query_row(
                "SELECT COUNT(*), SUM(quantity_delta) FROM stock_movements",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!(ledger, (2, 3));
        assert_eq!(query_item(&database, variant.id).unwrap().stock_quantity, 3);
    }

    #[test]
    fn product_variant_optional_images_validation_and_lifecycle() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();

        let item_builtin = create(
            &mut database,
            CreateItem {
                name: "Matte Lipstick".into(),
                brand: "Rose".into(),
                label: "Ruby Red".into(),
                sku: "LIP-01".into(),
                barcode: String::new(),
                price_minor: 15_000,
                reorder_level: 5,
                image_type: Some("builtin".into()),
                image_data: Some("lipstick".into()),
            },
        )
        .unwrap();
        assert_eq!(item_builtin.image_type.as_deref(), Some("builtin"));
        assert_eq!(item_builtin.image_data.as_deref(), Some("lipstick"));

        let item_nail = create(
            &mut database,
            CreateItem {
                name: "Nail Polish".into(),
                brand: "Rose".into(),
                label: "Gloss Coral".into(),
                sku: "NP-01".into(),
                barcode: String::new(),
                price_minor: 8_000,
                reorder_level: 2,
                image_type: Some("builtin".into()),
                image_data: Some("nail-polish".into()),
            },
        )
        .unwrap();
        assert_eq!(item_nail.image_data.as_deref(), Some("nail_polish"));

        assert_eq!(
            create(
                &mut database,
                CreateItem {
                    name: "Unknown".into(),
                    brand: String::new(),
                    label: String::new(),
                    sku: "UNK-01".into(),
                    barcode: String::new(),
                    price_minor: 1000,
                    reorder_level: 0,
                    image_type: Some("builtin".into()),
                    image_data: Some("car_wheel".into()),
                },
            ),
            Err(CatalogError::InvalidInput)
        );

        let valid_webp = "data:image/webp;base64,UklGRgQAAABXRUJQ";
        let item_custom = create(
            &mut database,
            CreateItem {
                name: "Night Cream".into(),
                brand: "Glow".into(),
                label: "Lavender".into(),
                sku: "CRM-01".into(),
                barcode: String::new(),
                price_minor: 25_000,
                reorder_level: 3,
                image_type: Some("custom".into()),
                image_data: Some(valid_webp.into()),
            },
        )
        .unwrap();
        assert_eq!(item_custom.image_type.as_deref(), Some("custom"));
        assert_eq!(item_custom.image_data.as_deref(), Some(valid_webp));

        assert_eq!(
            create(
                &mut database,
                CreateItem {
                    name: "Bad URL".into(),
                    brand: String::new(),
                    label: String::new(),
                    sku: "BAD-01".into(),
                    barcode: String::new(),
                    price_minor: 1000,
                    reorder_level: 0,
                    image_type: Some("custom".into()),
                    image_data: Some("https://example.com/photo.webp".into()),
                },
            ),
            Err(CatalogError::InvalidInput)
        );

        assert_eq!(
            create(
                &mut database,
                CreateItem {
                    name: "Bad Path".into(),
                    brand: String::new(),
                    label: String::new(),
                    sku: "BAD-02".into(),
                    barcode: String::new(),
                    price_minor: 1000,
                    reorder_level: 0,
                    image_type: Some("custom".into()),
                    image_data: Some("C:\\images\\photo.webp".into()),
                },
            ),
            Err(CatalogError::InvalidInput)
        );

        let updated = update(
            &mut database,
            CatalogChange {
                variant_id: item_custom.id,
                price_minor: 26_000,
                archived: false,
                image_type: Some("builtin".into()),
                image_data: Some("perfume".into()),
                update_image: Some(true),
            },
        )
        .unwrap();
        assert_eq!(updated.price_minor, 26_000);
        assert_eq!(updated.image_type.as_deref(), Some("builtin"));
        assert_eq!(updated.image_data.as_deref(), Some("perfume"));

        let cleared = update(
            &mut database,
            CatalogChange {
                variant_id: item_custom.id,
                price_minor: 26_000,
                archived: false,
                image_type: None,
                image_data: None,
                update_image: Some(true),
            },
        )
        .unwrap();
        assert_eq!(cleared.image_type, None);
        assert_eq!(cleared.image_data, None);

        let preserved = update(
            &mut database,
            CatalogChange {
                variant_id: item_builtin.id,
                price_minor: 16_000,
                archived: false,
                image_type: None,
                image_data: None,
                update_image: Some(false),
            },
        )
        .unwrap();
        assert_eq!(preserved.price_minor, 16_000);
        assert_eq!(preserved.image_type.as_deref(), Some("builtin"));
        assert_eq!(preserved.image_data.as_deref(), Some("lipstick"));
    }

    #[test]
    fn grouped_create_retries_once_and_conflicts_on_changed_payload() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let saved =
            create_product(&mut database, create_request("create-1", "FLOW-000001"), 1).unwrap();
        let replay =
            create_product(&mut database, create_request("create-1", "FLOW-000001"), 1).unwrap();
        assert_eq!(saved.id, replay.id);
        assert_eq!(saved.variants.len(), 2);
        assert_eq!(
            saved.variants[0].stock_quantity + saved.variants[1].stock_quantity,
            5
        );
        let movements: i64 = database
            .query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get(0))
            .unwrap();
        assert_eq!(movements, 2);
        let mut changed = create_request("create-1", "FLOW-000001");
        changed.variants[0].price_minor += 1;
        assert_eq!(
            create_product(&mut database, changed, 1),
            Err(CatalogError::RequestConflict)
        );
        assert_eq!(saved.image_data.as_deref(), Some("lipstick"));
        assert_eq!(saved.variants[1].image_data, None);
        assert_eq!(saved.variants[0].image_data.as_deref(), Some("serum"));
    }

    #[test]
    fn grouped_create_rolls_back_everything_when_opening_movement_fails() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        database.execute_batch("CREATE TEMP TRIGGER fail_opening BEFORE INSERT ON stock_movements BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;").unwrap();
        assert_eq!(
            create_product(&mut database, create_request("rollback", "FLOW-000001"), 1),
            Err(CatalogError::StorageUnavailable)
        );
        let counts: (i64, i64, i64) = database.query_row(
            "SELECT (SELECT COUNT(*) FROM products), (SELECT COUNT(*) FROM product_variants), (SELECT COUNT(*) FROM catalog_requests)", [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).unwrap();
        assert_eq!(counts, (0, 0, 0));
    }

    #[test]
    fn generated_sku_collision_allocates_next_but_manual_collision_fails() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let first =
            create_product(&mut database, create_request("sku-1", "FLOW-000001"), 1).unwrap();
        assert_eq!(first.variants[1].sku, "FLOW-000001");
        assert_eq!(
            database
                .query_row(
                    "SELECT next_value FROM sku_allocation WHERE id = 1",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            2
        );
        let mut generated = CreateProduct {
            request_id: "sku-2".into(),
            ..create_request("unused", "FLOW-000001")
        };
        generated.variants.truncate(1);
        let second = create_product(&mut database, generated, 1).unwrap();
        assert_eq!(second.variants[0].sku, "FLOW-000002");
        let mut manual = create_request("sku-3", "FLOW-000001");
        manual.variants.truncate(1);
        manual.variants[0].sku_generated = false;
        assert_eq!(
            create_product(&mut database, manual, 1),
            Err(CatalogError::DuplicateIdentifier)
        );
    }

    #[test]
    fn bounded_product_reads_search_and_add_variant_preserve_parent_identity() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let saved =
            create_product(&mut database, create_request("read-1", "FLOW-000001"), 1).unwrap();
        let matches = product_summaries(&database, "123456", 0, 20, false).unwrap();
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].id, saved.id);
        assert_eq!(matches[0].matched_variant_id, Some(saved.variants[0].id));
        assert!(matches!(
            product_summaries(&database, "", 0, 101, false),
            Err(CatalogError::InvalidInput)
        ));
        let detail = product_detail(&database, saved.id, true).unwrap();
        assert_eq!(detail.variants.len(), 2);
        update(
            &mut database,
            CatalogChange {
                variant_id: saved.variants[0].id,
                price_minor: saved.variants[0].price_minor,
                archived: true,
                image_type: None,
                image_data: None,
                update_image: Some(false),
            },
        )
        .unwrap();
        assert!(
            product_summaries(&database, "123456", 0, 20, false)
                .unwrap()
                .is_empty()
        );
        let archived_matches = product_summaries(&database, "123456", 0, 20, true).unwrap();
        assert_eq!(
            archived_matches[0].matched_variant_id,
            Some(saved.variants[0].id)
        );
        let added = add_product_variant(
            &mut database,
            AddProductVariant {
                request_id: "add-1".into(),
                product_id: saved.id,
                variant: CreateProductVariant {
                    label: "New shade".into(),
                    sku: "NEW-01".into(),
                    sku_generated: false,
                    barcode: None,
                    price_minor: 9000,
                    reorder_level: 0,
                    opening_quantity: None,
                    image_type: None,
                    image_data: None,
                },
            },
            1,
        )
        .unwrap();
        assert_eq!(
            product_detail(&database, saved.id, true).unwrap().variants.len(),
            3
        );
        assert_eq!(added.stock_quantity, 0);
    }

    #[test]
    fn exact_code_resolution_rejects_cross_field_collision_and_reports_archived_or_missing() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let saved = create_product(&mut database, create_request("scan-resolution", "FLOW-000001"), 1).unwrap();
        let active_sku = &saved.variants[0].sku;
        database.execute(
            "UPDATE product_variants SET barcode = ?1 WHERE id = ?2",
            params![active_sku, saved.variants[1].id],
        ).unwrap();
        assert_eq!(resolve_code(&database, active_sku).unwrap().status, "ambiguous");

        database.execute("UPDATE product_variants SET barcode = NULL WHERE id = ?1", [saved.variants[1].id]).unwrap();
        database.execute("UPDATE product_variants SET archived = 1 WHERE id = ?1", [saved.variants[0].id]).unwrap();
        assert_eq!(resolve_code(&database, active_sku).unwrap().status, "archived");
        assert_eq!(resolve_code(&database, "NO-SUCH-CODE").unwrap().status, "missing");
    }

    #[test]
    fn product_image_update_preserves_product_and_variant_ids_and_rejects_remote_data() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let created = create_product(
            &mut database,
            create_request("image-parent", "FLOW-000001"),
            1,
        )
        .unwrap();
        let variant_ids = created
            .variants
            .iter()
            .map(|variant| variant.id)
            .collect::<Vec<_>>();
        let updated = update_product_image(
            &mut database,
            ProductImageChange {
                product_id: created.id,
                image_type: Some("builtin".into()),
                image_data: Some("cream".into()),
            },
        )
        .unwrap();
        assert_eq!(updated.image_data.as_deref(), Some("cream"));
        assert_eq!(
            updated
                .variants
                .iter()
                .map(|variant| variant.id)
                .collect::<Vec<_>>(),
            variant_ids
        );

        assert_eq!(
            update_product_image(
                &mut database,
                ProductImageChange {
                    product_id: created.id,
                    image_type: Some("custom".into()),
                    image_data: Some("https://example.com/photo.webp".into()),
                },
            ),
            Err(CatalogError::InvalidInput)
        );
        assert_eq!(
            product_detail(&database, created.id, true)
                .unwrap()
                .image_data
                .as_deref(),
            Some("cream")
        );
    }

    #[test]
    fn version_five_migration_adds_product_photos_and_sku_allocation_without_changing_ids() {
        let mut database = rusqlite::Connection::open_in_memory().unwrap();
        for migration in &crate::db::MIGRATIONS[..5] {
            database.execute_batch(migration).unwrap();
        }
        database.pragma_update(None, "user_version", 5).unwrap();
        database
            .execute("INSERT INTO products (id, name) VALUES (41, 'Legacy')", [])
            .unwrap();
        database.execute("INSERT INTO product_variants (id, product_id, sku, price_minor) VALUES (73, 41, 'LEG-73', 500)", []).unwrap();
        crate::db::migrate(&mut database).unwrap();
        let legacy: (i64, i64, Option<String>) = database.query_row(
            "SELECT p.id, v.id, p.image_data FROM products p JOIN product_variants v ON v.product_id = p.id WHERE p.id = 41",
            [], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).unwrap();
        assert_eq!(legacy, (41, 73, None));
        assert_eq!(
            suggest_skus(&database, 2).unwrap(),
            vec!["FLOW-000001", "FLOW-000002"]
        );
    }

    #[test]
    fn concurrent_generated_sku_saves_allocate_distinct_codes() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("catalog.sqlite3");
        let initial = crate::db::open(&path).unwrap();
        add_owner(&initial);
        drop(initial);
        let workers = (0..2)
            .map(|index| {
                let path = path.clone();
                std::thread::spawn(move || {
                    let mut database = crate::db::open(&path).unwrap();
                    let mut product = create_request(&format!("concurrent-{index}"), "FLOW-000001");
                    product.name = format!("Product {index}");
                    product.variants.truncate(1);
                    create_product(&mut database, product, 1).unwrap().variants[0]
                        .sku
                        .clone()
                })
            })
            .collect::<Vec<_>>();
        let mut skus = workers
            .into_iter()
            .map(|worker| worker.join().unwrap())
            .collect::<Vec<_>>();
        skus.sort();
        assert_eq!(skus, vec!["FLOW-000001", "FLOW-000002"]);
    }

    #[test]
    fn guard_error_mapping_and_archived_authorization() {
        use crate::services::auth::Operator;

        assert_eq!(
            CatalogError::from(GuardError::LicenseRequired),
            CatalogError::LicenseRequired
        );
        assert_eq!(
            CatalogError::from(GuardError::OwnerRequired),
            CatalogError::Unauthorized
        );
        assert_eq!(
            CatalogError::from(GuardError::Unauthorized),
            CatalogError::Unauthorized
        );
        assert_eq!(
            CatalogError::from(GuardError::Storage),
            CatalogError::StorageUnavailable
        );

        let cashier_sessions = Sessions::for_test(
            "cashier-token",
            Operator {
                id: 2,
                role: Role::Cashier,
            },
        );
        let owner_sessions = Sessions::for_test(
            "owner-token",
            Operator {
                id: 1,
                role: Role::Owner,
            },
        );

        assert_eq!(
            authorize_products_query(&cashier_sessions, "cashier-token", true),
            Err(CatalogError::Unauthorized)
        );
        assert_eq!(
            authorize_products_query(&cashier_sessions, "cashier-token", false),
            Ok(false)
        );
        assert_eq!(
            authorize_products_query(&owner_sessions, "owner-token", true),
            Ok(true)
        );
        assert_eq!(
            authorize_product_detail_query(&cashier_sessions, "cashier-token"),
            Ok(false)
        );
        assert_eq!(
            authorize_product_detail_query(&owner_sessions, "owner-token"),
            Ok(true)
        );

        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);
        let saved =
            create_product(&mut database, create_request("auth-detail", "FLOW-000001"), 1).unwrap();
        update(
            &mut database,
            CatalogChange {
                variant_id: saved.variants[0].id,
                price_minor: saved.variants[0].price_minor,
                archived: true,
                image_type: None,
                image_data: None,
                update_image: Some(false),
            },
        )
        .unwrap();

        let cashier_detail = product_detail(&database, saved.id, false).unwrap();
        assert_eq!(cashier_detail.variants.len(), 1);
        assert!(!cashier_detail.variants[0].archived);

        let owner_detail = product_detail(&database, saved.id, true).unwrap();
        assert_eq!(owner_detail.variants.len(), 2);
    }

    #[test]
    fn checkout_variants_filters_availability_limits_and_stable_pagination() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
        add_owner(&database);

        let p1 = create_product(
            &mut database,
            CreateProduct {
                request_id: "cv-1".into(),
                name: "Velvet Lip".into(),
                brand: "Luxe%Brand".into(),
                image_type: Some("builtin".into()),
                image_data: Some("lipstick".into()),
                variants: vec![
                    CreateProductVariant {
                        label: "Coral".into(),
                        sku: "VL-COR".into(),
                        sku_generated: false,
                        barcode: Some("77001".into()),
                        price_minor: 15000,
                        reorder_level: 1,
                        opening_quantity: Some(4),
                        image_type: None,
                        image_data: None,
                    },
                    CreateProductVariant {
                        label: "Amber".into(),
                        sku: "VL-AMB".into(),
                        sku_generated: false,
                        barcode: Some("77002".into()),
                        price_minor: 16000,
                        reorder_level: 1,
                        opening_quantity: Some(0),
                        image_type: None,
                        image_data: None,
                    },
                ],
            },
            1,
        )
        .unwrap();
        create_product(
            &mut database,
            CreateProduct {
                request_id: "cv-2".into(),
                name: "Hydra Cream".into(),
                brand: "Botanica".into(),
                image_type: None,
                image_data: None,
                variants: vec![CreateProductVariant {
                    label: "50ml".into(),
                    sku: "HC-050".into(),
                    sku_generated: false,
                    barcode: Some("77003".into()),
                    price_minor: 22000,
                    reorder_level: 2,
                    opening_quantity: Some(3),
                    image_type: None,
                    image_data: None,
                }],
            },
            1,
        )
        .unwrap();

        let coral_id = p1
            .variants
            .iter()
            .find(|variant| variant.label == "Coral")
            .unwrap()
            .id;
        update(
            &mut database,
            CatalogChange {
                variant_id: coral_id,
                price_minor: 15000,
                archived: true,
                image_type: None,
                image_data: None,
                update_image: Some(false),
            },
        )
        .unwrap();

        // Limits and search length validation
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    limit: Some(0),
                    ..Default::default()
                },
            ),
            Err(CatalogError::InvalidInput)
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    limit: Some(101),
                    ..Default::default()
                },
            ),
            Err(CatalogError::InvalidInput)
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("a".repeat(121)),
                    ..Default::default()
                },
            ),
            Err(CatalogError::InvalidInput)
        );

        // Archived excluded; in_stock_only filters out zero-stock Amber
        let all_active = checkout_variants(&database, &CheckoutVariantQuery::default()).unwrap();
        assert_eq!(
            all_active
                .iter()
                .map(|variant| variant.sku.as_str())
                .collect::<Vec<_>>(),
            vec!["HC-050", "VL-AMB"]
        );
        let in_stock = checkout_variants(
            &database,
            &CheckoutVariantQuery {
                in_stock_only: Some(true),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(
            in_stock
                .iter()
                .map(|variant| variant.sku.as_str())
                .collect::<Vec<_>>(),
            vec!["HC-050"]
        );

        // Search across name, brand (with literal '%'), label, SKU, barcode
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("hydra".into()),
                    ..Default::default()
                },
            )
            .unwrap()
            .len(),
            1
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("luxe%".into()),
                    ..Default::default()
                },
            )
            .unwrap()[0]
                .sku,
            "VL-AMB"
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("amber".into()),
                    ..Default::default()
                },
            )
            .unwrap()[0]
                .sku,
            "VL-AMB"
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("hc-050".into()),
                    ..Default::default()
                },
            )
            .unwrap()[0]
                .sku,
            "HC-050"
        );
        assert_eq!(
            checkout_variants(
                &database,
                &CheckoutVariantQuery {
                    search: Some("77002".into()),
                    ..Default::default()
                },
            )
            .unwrap()[0]
                .sku,
            "VL-AMB"
        );

        // Stable bounded pagination
        let page1 = checkout_variants(
            &database,
            &CheckoutVariantQuery {
                limit: Some(1),
                offset: Some(0),
                ..Default::default()
            },
        )
        .unwrap();
        let page2 = checkout_variants(
            &database,
            &CheckoutVariantQuery {
                limit: Some(1),
                offset: Some(1),
                ..Default::default()
            },
        )
        .unwrap();
        let page3 = checkout_variants(
            &database,
            &CheckoutVariantQuery {
                limit: Some(1),
                offset: Some(2),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(page1.len(), 1);
        assert_eq!(page2.len(), 1);
        assert!(page3.is_empty());
        assert_eq!(page1[0].sku, "HC-050");
        assert_eq!(page2[0].sku, "VL-AMB");
    }
}
