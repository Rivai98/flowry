use crate::db::Database;
use crate::services::{
    auth::{Role, Sessions},
    licensing::ensure_active,
};
use rusqlite::{Connection, Row, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

const MAX_AMOUNT: i64 = 999_999_999;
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

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CatalogError {
    InvalidInput,
    DuplicateIdentifier,
    ItemUnavailable,
    StockLimit,
    InsufficientStock,
    Unauthorized,
    StorageUnavailable,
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
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    sessions
        .operator(&token)
        .map_err(|_| CatalogError::Unauthorized)?;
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
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    authorize_owner(&sessions, &token)?;
    create(&mut connection, item)
}

#[tauri::command]
pub fn catalog_update(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    change: CatalogChange,
) -> Result<CatalogItem, CatalogError> {
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    authorize_owner(&sessions, &token)?;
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

#[tauri::command]
pub fn stock_receive(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    receipt: StockReceipt,
) -> Result<CatalogItem, CatalogError> {
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    let operator_id = authorize_owner(&sessions, &token)?;
    move_stock(&mut connection, receipt, operator_id, false)
}

#[tauri::command]
pub fn stock_adjust(
    app: AppHandle,
    sessions: State<'_, Sessions>,
    database: State<'_, Database>,
    token: String,
    adjustment: StockReceipt,
) -> Result<CatalogItem, CatalogError> {
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let mut connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    let operator_id = authorize_owner(&sessions, &token)?;
    move_stock(&mut connection, adjustment, operator_id, true)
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
    ensure_active(&app).map_err(|_| CatalogError::Unauthorized)?;
    let connection = database
        .lock()
        .map_err(|_| CatalogError::StorageUnavailable)?;
    authorize_owner(&sessions, &token)?;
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

fn authorize_owner(sessions: &Sessions, token: &str) -> Result<i64, CatalogError> {
    let operator = sessions
        .operator(token)
        .map_err(|_| CatalogError::Unauthorized)?;
    if matches!(operator.role, Role::Owner) {
        Ok(operator.id)
    } else {
        Err(CatalogError::Unauthorized)
    }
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

    #[test]
    fn inventory_balance_and_ledger_commit_together() {
        let mut database = crate::db::open(Path::new(":memory:")).unwrap();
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
}
