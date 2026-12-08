use super::auth::{Operator, Sessions};
use super::guard::{self, GuardError};
use crate::db::Database;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tauri::{AppHandle, State};

const MAX_AMOUNT: i64 = 999_999_999;
const MAX_REQUEST_ID_LEN: usize = 128;
const MAX_NAME_CHARS: usize = 120;
const MAX_PHONE_CHARS: usize = 40;
const MAX_NOTES_CHARS: usize = 240;
const MAX_INVOICE_REF_CHARS: usize = 120;
const MAX_LINES: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PurchaseError {
    InvalidInput,
    SupplierNotFound,
    ArchivedSupplier,
    SupplierConflict,
    UnknownVariant,
    ArchivedVariant,
    StockLimit,
    RequestConflict,
    InvoiceNotFound,
    OwnerRequired,
    Unauthorized,
    LicenseRequired,
    Storage,
}

impl From<GuardError> for PurchaseError {
    fn from(error: GuardError) -> Self {
        match error {
            GuardError::LicenseRequired => Self::LicenseRequired,
            GuardError::Unauthorized => Self::Unauthorized,
            GuardError::OwnerRequired => Self::OwnerRequired,
            GuardError::Storage => Self::Storage,
        }
    }
}

impl From<rusqlite::Error> for PurchaseError {
    fn from(error: rusqlite::Error) -> Self {
        eprintln!("Purchase database operation failed: {error}");
        Self::Storage
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupplierInput {
    pub name: String,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Supplier {
    pub id: i64,
    pub name: String,
    pub phone: String,
    pub notes: String,
    pub archived: bool,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseInvoiceInput {
    pub request_id: String,
    pub supplier_id: i64,
    pub invoice_ref: String,
    pub lines: Vec<PurchaseInvoiceLineInput>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseInvoiceLineInput {
    pub variant_id: i64,
    pub quantity: i64,
    pub cost_minor: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseInvoiceLine {
    pub variant_id: i64,
    pub description: String,
    pub sku: String,
    pub quantity: i64,
    pub cost_minor: i64,
    pub line_total_minor: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseInvoice {
    pub invoice_id: i64,
    pub supplier_id: i64,
    pub supplier_name: String,
    pub operator_id: i64,
    pub invoice_ref: String,
    pub request_id: String,
    pub total_cost_minor: i64,
    pub received_at: String,
    pub lines: Vec<PurchaseInvoiceLine>,
}

type PurchaseResult<T> = Result<T, PurchaseError>;

#[tauri::command]
pub(crate) fn purchases_create_supplier(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    input: SupplierInput,
) -> PurchaseResult<Supplier> {
    owner_purchase(&app, &db, &sessions, &token, |connection, _| {
        create_supplier(connection, input)
    })
}

#[tauri::command]
pub(crate) fn purchases_list_suppliers(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    include_archived: Option<bool>,
) -> PurchaseResult<Vec<Supplier>> {
    owner_purchase(&app, &db, &sessions, &token, |connection, _| {
        list_suppliers(connection, include_archived.unwrap_or(false))
    })
}

#[tauri::command]
pub(crate) fn purchases_receive_invoice(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    input: PurchaseInvoiceInput,
) -> PurchaseResult<PurchaseInvoice> {
    owner_purchase(&app, &db, &sessions, &token, |connection, operator| {
        receive_invoice(connection, operator, input)
    })
}

#[tauri::command]
pub(crate) fn purchases_get_invoice(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    invoice_id: i64,
) -> PurchaseResult<PurchaseInvoice> {
    owner_purchase(&app, &db, &sessions, &token, |connection, _| {
        get_invoice(connection, invoice_id)
    })
}

fn owner_purchase<T>(
    app: &AppHandle,
    db: &Database,
    sessions: &Sessions,
    token: &str,
    operation: impl FnOnce(&mut Connection, &Operator) -> PurchaseResult<T>,
) -> PurchaseResult<T> {
    guard::require_license(app)?;
    let mut connection = db.lock().map_err(|_| PurchaseError::Storage)?;
    let operator = guard::require_owner(sessions, token)?;
    operation(&mut connection, &operator)
}

fn create_supplier(connection: &mut Connection, input: SupplierInput) -> PurchaseResult<Supplier> {
    let name = input.name.trim();
    let phone = input.phone.as_deref().unwrap_or("").trim();
    let notes = input.notes.as_deref().unwrap_or("").trim();

    if name.is_empty()
        || name.chars().count() > MAX_NAME_CHARS
        || phone.chars().count() > MAX_PHONE_CHARS
        || notes.chars().count() > MAX_NOTES_CHARS
    {
        return Err(PurchaseError::InvalidInput);
    }

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let duplicate: Option<i64> = transaction
        .query_row(
            "SELECT id FROM suppliers WHERE name = ?1",
            [name],
            |row| row.get(0),
        )
        .optional()?;
    if duplicate.is_some() {
        return Err(PurchaseError::SupplierConflict);
    }

    transaction.execute(
        "INSERT INTO suppliers (name, phone, notes) VALUES (?1, ?2, ?3)",
        params![name, phone, notes],
    )?;
    let supplier_id = transaction.last_insert_rowid();
    let supplier = query_supplier(&transaction, supplier_id)?;
    transaction.commit()?;
    Ok(supplier)
}

fn list_suppliers(connection: &Connection, include_archived: bool) -> PurchaseResult<Vec<Supplier>> {
    let mut statement = connection.prepare(
        "SELECT id, name, phone, notes, archived, created_at
         FROM suppliers
         WHERE (?1 <> 0 OR archived = 0)
         ORDER BY name COLLATE NOCASE ASC, id ASC",
    )?;
    let rows = statement
        .query_map([include_archived], |row| {
            Ok(Supplier {
                id: row.get(0)?,
                name: row.get(1)?,
                phone: row.get(2)?,
                notes: row.get(3)?,
                archived: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(rows)
}

fn query_supplier(connection: &Connection, supplier_id: i64) -> PurchaseResult<Supplier> {
    connection
        .query_row(
            "SELECT id, name, phone, notes, archived, created_at
             FROM suppliers
             WHERE id = ?1",
            [supplier_id],
            |row| {
                Ok(Supplier {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    phone: row.get(2)?,
                    notes: row.get(3)?,
                    archived: row.get(4)?,
                    created_at: row.get(5)?,
                })
            },
        )
        .optional()?
        .ok_or(PurchaseError::SupplierNotFound)
}

struct NormalizedInvoice {
    request_id: String,
    supplier_id: i64,
    invoice_ref: String,
    lines: BTreeMap<i64, (i64, i64)>,
}

fn normalize_invoice(input: &PurchaseInvoiceInput) -> PurchaseResult<NormalizedInvoice> {
    let request_id = input.request_id.trim();
    let invoice_ref = input.invoice_ref.trim();

    if request_id.is_empty()
        || request_id.len() > MAX_REQUEST_ID_LEN
        || invoice_ref.is_empty()
        || invoice_ref.chars().count() > MAX_INVOICE_REF_CHARS
        || input.supplier_id <= 0
        || input.lines.is_empty()
        || input.lines.len() > MAX_LINES
    {
        return Err(PurchaseError::InvalidInput);
    }

    let mut lines = BTreeMap::<i64, (i64, i64)>::new();
    let mut total_cost_minor: i64 = 0;

    for line in &input.lines {
        if line.variant_id <= 0
            || !(1..=MAX_AMOUNT).contains(&line.quantity)
            || !(0..=MAX_AMOUNT).contains(&line.cost_minor)
        {
            return Err(PurchaseError::InvalidInput);
        }
        let line_total = line
            .quantity
            .checked_mul(line.cost_minor)
            .ok_or(PurchaseError::InvalidInput)?;
        total_cost_minor = total_cost_minor
            .checked_add(line_total)
            .ok_or(PurchaseError::InvalidInput)?;
        if lines
            .insert(line.variant_id, (line.quantity, line.cost_minor))
            .is_some()
        {
            return Err(PurchaseError::InvalidInput);
        }
    }

    Ok(NormalizedInvoice {
        request_id: request_id.to_owned(),
        supplier_id: input.supplier_id,
        invoice_ref: invoice_ref.to_owned(),
        lines,
    })
}

fn receive_invoice(
    connection: &mut Connection,
    operator: &Operator,
    input: PurchaseInvoiceInput,
) -> PurchaseResult<PurchaseInvoice> {
    let normalized = normalize_invoice(&input)?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;

    if let Some(existing) = previously_received(&transaction, operator, &normalized)? {
        return Ok(existing);
    }

    let supplier_archived: Option<bool> = transaction
        .query_row(
            "SELECT archived FROM suppliers WHERE id = ?1",
            [normalized.supplier_id],
            |row| row.get(0),
        )
        .optional()?;
    match supplier_archived {
        None => return Err(PurchaseError::SupplierNotFound),
        Some(true) => return Err(PurchaseError::ArchivedSupplier),
        Some(false) => {}
    }

    for (&variant_id, &(quantity, _cost_minor)) in &normalized.lines {
        let variant: Option<(i64, bool)> = transaction
            .query_row(
                "SELECT stock_quantity, archived FROM product_variants WHERE id = ?1",
                [variant_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let (stock_quantity, archived) = variant.ok_or(PurchaseError::UnknownVariant)?;
        if archived {
            return Err(PurchaseError::ArchivedVariant);
        }
        let next_stock = stock_quantity
            .checked_add(quantity)
            .ok_or(PurchaseError::StockLimit)?;
        if next_stock > MAX_AMOUNT {
            return Err(PurchaseError::StockLimit);
        }
    }

    transaction.execute(
        "INSERT INTO purchase_invoices (supplier_id, operator_id, invoice_ref, request_id)
         VALUES (?1, ?2, ?3, ?4)",
        params![
            normalized.supplier_id,
            operator.id,
            normalized.invoice_ref,
            normalized.request_id
        ],
    )?;
    let invoice_id = transaction.last_insert_rowid();
    let movement_note = format!("فاتورة شراء: {}", normalized.invoice_ref);

    for (variant_id, (quantity, cost_minor)) in normalized.lines {
        transaction.execute(
            "INSERT INTO purchase_invoice_lines (invoice_id, variant_id, quantity, cost_minor)
             VALUES (?1, ?2, ?3, ?4)",
            params![invoice_id, variant_id, quantity, cost_minor],
        )?;
        transaction.execute(
            "UPDATE product_variants SET stock_quantity = stock_quantity + ?1 WHERE id = ?2",
            params![quantity, variant_id],
        )?;
        transaction.execute(
            "INSERT INTO stock_movements (variant_id, kind, quantity_delta, note, operator_id)
             VALUES (?1, 'receipt', ?2, ?3, ?4)",
            params![variant_id, quantity, movement_note, operator.id],
        )?;
    }

    let invoice = get_invoice(&transaction, invoice_id)?;
    transaction.commit()?;
    Ok(invoice)
}

fn previously_received(
    connection: &Connection,
    operator: &Operator,
    normalized: &NormalizedInvoice,
) -> PurchaseResult<Option<PurchaseInvoice>> {
    let existing_id: Option<i64> = connection
        .query_row(
            "SELECT id FROM purchase_invoices WHERE request_id = ?1",
            [&normalized.request_id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(invoice_id) = existing_id else {
        return Ok(None);
    };

    let existing = get_invoice(connection, invoice_id)?;
    let existing_lines = existing
        .lines
        .iter()
        .map(|line| (line.variant_id, (line.quantity, line.cost_minor)))
        .collect::<BTreeMap<_, _>>();

    if existing.operator_id != operator.id
        || existing.supplier_id != normalized.supplier_id
        || existing.invoice_ref != normalized.invoice_ref
        || existing_lines != normalized.lines
    {
        return Err(PurchaseError::RequestConflict);
    }

    Ok(Some(existing))
}

fn get_invoice(connection: &Connection, invoice_id: i64) -> PurchaseResult<PurchaseInvoice> {
    if invoice_id <= 0 {
        return Err(PurchaseError::InvoiceNotFound);
    }

    let header: Option<(i64, String, i64, String, String, String)> = connection
        .query_row(
            "SELECT i.supplier_id, s.name, i.operator_id, i.invoice_ref, i.request_id, i.received_at
             FROM purchase_invoices i
             JOIN suppliers s ON s.id = i.supplier_id
             WHERE i.id = ?1",
            [invoice_id],
            |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                ))
            },
        )
        .optional()?;
    let (supplier_id, supplier_name, operator_id, invoice_ref, request_id, received_at) =
        header.ok_or(PurchaseError::InvoiceNotFound)?;

    let mut statement = connection.prepare(
        "SELECT l.variant_id,
                CASE WHEN v.label = '' THEN p.name ELSE p.name || ' / ' || v.label END,
                v.sku,
                l.quantity,
                l.cost_minor
         FROM purchase_invoice_lines l
         JOIN product_variants v ON v.id = l.variant_id
         JOIN products p ON p.id = v.product_id
         WHERE l.invoice_id = ?1
         ORDER BY l.id ASC",
    )?;

    let raw_lines = statement
        .query_map([invoice_id], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
                row.get::<_, i64>(4)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut lines = Vec::with_capacity(raw_lines.len());
    let mut total_cost_minor: i64 = 0;
    for (variant_id, description, sku, quantity, cost_minor) in raw_lines {
        let line_total_minor = quantity
            .checked_mul(cost_minor)
            .ok_or(PurchaseError::Storage)?;
        total_cost_minor = total_cost_minor
            .checked_add(line_total_minor)
            .ok_or(PurchaseError::Storage)?;
        lines.push(PurchaseInvoiceLine {
            variant_id,
            description,
            sku,
            quantity,
            cost_minor,
            line_total_minor,
        });
    }

    Ok(PurchaseInvoice {
        invoice_id,
        supplier_id,
        supplier_name,
        operator_id,
        invoice_ref,
        request_id,
        total_cost_minor,
        received_at,
        lines,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::auth::Role;

    fn setup_db() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        crate::db::migrate(&mut conn).unwrap();
        conn.execute_batch(
            "INSERT INTO operators (id, username, password_hash, role) VALUES
                 (1, 'owner', 'hash-owner', 'owner'),
                 (2, 'cashier', 'hash-cashier', 'cashier');
             INSERT INTO products (id, name, brand) VALUES (1, 'Rose Serum', 'Flowery');
             INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity) VALUES
                 (1, 1, '30ml', 'RS-30', 15000, 2),
                 (2, 1, '50ml', 'RS-50', 22000, 4);",
        )
        .unwrap();
        conn
    }

    fn owner() -> Operator {
        Operator {
            id: 1,
            role: Role::Owner,
        }
    }

    fn cashier() -> Operator {
        Operator {
            id: 2,
            role: Role::Cashier,
        }
    }

    #[test]
    fn supplier_create_and_list_respect_uniqueness_and_archiving() {
        let mut conn = setup_db();
        let created = create_supplier(
            &mut conn,
            SupplierInput {
                name: "  Al-Nour Cosmetics  ".to_string(),
                phone: Some("01000000000".to_string()),
                notes: Some("Main distributor".to_string()),
            },
        )
        .unwrap();
        assert_eq!(created.name, "Al-Nour Cosmetics");
        assert!(!created.archived);

        assert_eq!(
            create_supplier(
                &mut conn,
                SupplierInput {
                    name: "al-nour cosmetics".to_string(),
                    phone: None,
                    notes: None,
                },
            ),
            Err(PurchaseError::SupplierConflict)
        );
        assert_eq!(
            create_supplier(
                &mut conn,
                SupplierInput {
                    name: "   ".to_string(),
                    phone: None,
                    notes: None,
                },
            ),
            Err(PurchaseError::InvalidInput)
        );

        let archived = create_supplier(
            &mut conn,
            SupplierInput {
                name: "Beta Supply".to_string(),
                phone: None,
                notes: None,
            },
        )
        .unwrap();
        conn.execute(
            "UPDATE suppliers SET archived = 1 WHERE id = ?1",
            [archived.id],
        )
        .unwrap();

        let active_only = list_suppliers(&conn, false).unwrap();
        assert_eq!(active_only.len(), 1);
        assert_eq!(active_only[0].id, created.id);

        let with_archived = list_suppliers(&conn, true).unwrap();
        assert_eq!(with_archived.len(), 2);
    }

    #[test]
    fn receive_invoice_records_costs_movements_and_isolates_variants() {
        let mut conn = setup_db();
        let supplier = create_supplier(
            &mut conn,
            SupplierInput {
                name: "Cairo Beauty".to_string(),
                phone: None,
                notes: None,
            },
        )
        .unwrap();

        let saved = receive_invoice(
            &mut conn,
            &owner(),
            PurchaseInvoiceInput {
                request_id: "req-inv-1".to_string(),
                supplier_id: supplier.id,
                invoice_ref: "INV-2026-01".to_string(),
                lines: vec![PurchaseInvoiceLineInput {
                    variant_id: 1,
                    quantity: 5,
                    cost_minor: 8000,
                }],
            },
        )
        .unwrap();

        assert_eq!(saved.supplier_id, supplier.id);
        assert_eq!(saved.supplier_name, "Cairo Beauty");
        assert_eq!(saved.operator_id, 1);
        assert_eq!(saved.invoice_ref, "INV-2026-01");
        assert_eq!(saved.total_cost_minor, 40000);
        assert_eq!(saved.lines.len(), 1);
        assert_eq!(saved.lines[0].variant_id, 1);
        assert_eq!(saved.lines[0].quantity, 5);
        assert_eq!(saved.lines[0].cost_minor, 8000);
        assert_eq!(saved.lines[0].line_total_minor, 40000);

        let fetched = get_invoice(&conn, saved.invoice_id).unwrap();
        assert_eq!(fetched, saved);

        let stock_v1: i64 = conn
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let stock_v2: i64 = conn
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 2",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(stock_v1, 7);
        assert_eq!(stock_v2, 4);

        let movement: (String, i64, i64) = conn
            .query_row(
                "SELECT kind, quantity_delta, operator_id FROM stock_movements WHERE variant_id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .unwrap();
        assert_eq!(movement, ("receipt".to_string(), 5, 1));
    }

    #[test]
    fn receive_invoice_idempotency_handles_exact_retry_and_payload_conflicts() {
        let mut conn = setup_db();
        let supplier = create_supplier(
            &mut conn,
            SupplierInput {
                name: "Cairo Beauty".to_string(),
                phone: None,
                notes: None,
            },
        )
        .unwrap();

        let first = receive_invoice(
            &mut conn,
            &owner(),
            PurchaseInvoiceInput {
                request_id: "req-idem-1".to_string(),
                supplier_id: supplier.id,
                invoice_ref: "INV-100".to_string(),
                lines: vec![PurchaseInvoiceLineInput {
                    variant_id: 1,
                    quantity: 5,
                    cost_minor: 8000,
                }],
            },
        )
        .unwrap();

        let retry = receive_invoice(
            &mut conn,
            &owner(),
            PurchaseInvoiceInput {
                request_id: "  req-idem-1  ".to_string(),
                supplier_id: supplier.id,
                invoice_ref: "  INV-100 ".to_string(),
                lines: vec![PurchaseInvoiceLineInput {
                    variant_id: 1,
                    quantity: 5,
                    cost_minor: 8000,
                }],
            },
        )
        .unwrap();
        assert_eq!(retry, first);

        // Changed cost_minor with same request_id -> RequestConflict
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-idem-1".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-100".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: 5,
                        cost_minor: 8500,
                    }],
                },
            ),
            Err(PurchaseError::RequestConflict)
        );

        // Changed quantity with same request_id -> RequestConflict
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-idem-1".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-100".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: 6,
                        cost_minor: 8000,
                    }],
                },
            ),
            Err(PurchaseError::RequestConflict)
        );

        // Changed invoice_ref with same request_id -> RequestConflict
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-idem-1".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-101".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: 5,
                        cost_minor: 8000,
                    }],
                },
            ),
            Err(PurchaseError::RequestConflict)
        );

        let stock_v1: i64 = conn
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let movement_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get(0))
            .unwrap();
        assert_eq!(stock_v1, 7);
        assert_eq!(movement_count, 1);
    }

    #[test]
    fn receive_invoice_prevents_partial_writes_on_invalid_archived_or_overflow_lines() {
        let mut conn = setup_db();
        let supplier = create_supplier(
            &mut conn,
            SupplierInput {
                name: "Cairo Beauty".to_string(),
                phone: None,
                notes: None,
            },
        )
        .unwrap();

        // Duplicate variant in lines -> InvalidInput
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-dup-line".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-200".to_string(),
                    lines: vec![
                        PurchaseInvoiceLineInput {
                            variant_id: 1,
                            quantity: 2,
                            cost_minor: 8000,
                        },
                        PurchaseInvoiceLineInput {
                            variant_id: 1,
                            quantity: 3,
                            cost_minor: 8000,
                        },
                    ],
                },
            ),
            Err(PurchaseError::InvalidInput)
        );

        // Single line MAX_AMOUNT * MAX_AMOUNT fits in i64, so on variant 1 (stock 2) it hits StockLimit
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-single-max-stock-limit".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-201A".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: MAX_AMOUNT,
                        cost_minor: MAX_AMOUNT,
                    }],
                },
            ),
            Err(PurchaseError::StockLimit)
        );
        assert_eq!(
            conn.query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get::<_, i64>(0),
            )
            .unwrap(),
            2
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM purchase_invoices", [], |row| row.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get::<_, i64>(0))
                .unwrap(),
            0
        );

        // Truly overflowing invoice total across 10 valid distinct lines -> InvalidInput
        conn.execute_batch(
            "INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity) VALUES
                 (3, 1, 'v3', 'RS-03', 1000, 0),
                 (4, 1, 'v4', 'RS-04', 1000, 0),
                 (5, 1, 'v5', 'RS-05', 1000, 0),
                 (6, 1, 'v6', 'RS-06', 1000, 0),
                 (7, 1, 'v7', 'RS-07', 1000, 0),
                 (8, 1, 'v8', 'RS-08', 1000, 0),
                 (9, 1, 'v9', 'RS-09', 1000, 0),
                 (10, 1, 'v10', 'RS-10', 1000, 0);",
        )
        .unwrap();
        let overflow_lines = (1..=10)
            .map(|variant_id| PurchaseInvoiceLineInput {
                variant_id,
                quantity: MAX_AMOUNT,
                cost_minor: MAX_AMOUNT,
            })
            .collect();
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-overflow".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-201".to_string(),
                    lines: overflow_lines,
                },
            ),
            Err(PurchaseError::InvalidInput)
        );
        assert_eq!(
            conn.query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get::<_, i64>(0),
            )
            .unwrap(),
            2
        );
        assert_eq!(
            conn.query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 2",
                [],
                |row| row.get::<_, i64>(0),
            )
            .unwrap(),
            4
        );
        assert_eq!(
            conn.query_row(
                "SELECT COALESCE(SUM(stock_quantity), 0) FROM product_variants WHERE id BETWEEN 3 AND 10",
                [],
                |row| row.get::<_, i64>(0),
            )
            .unwrap(),
            0
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM purchase_invoices", [], |row| row.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get::<_, i64>(0))
                .unwrap(),
            0
        );

        // Second line archived -> ArchivedVariant, first line must NOT write stock
        conn.execute("UPDATE product_variants SET archived = 1 WHERE id = 2", [])
            .unwrap();
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-partial-archived".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-202".to_string(),
                    lines: vec![
                        PurchaseInvoiceLineInput {
                            variant_id: 1,
                            quantity: 5,
                            cost_minor: 8000,
                        },
                        PurchaseInvoiceLineInput {
                            variant_id: 2,
                            quantity: 1,
                            cost_minor: 9000,
                        },
                    ],
                },
            ),
            Err(PurchaseError::ArchivedVariant)
        );

        // Stock limit exceeded -> StockLimit, no stock or invoice written
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-stock-limit".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-203".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: MAX_AMOUNT,
                        cost_minor: 1,
                    }],
                },
            ),
            Err(PurchaseError::StockLimit)
        );

        // Archived supplier -> ArchivedSupplier
        conn.execute("UPDATE suppliers SET archived = 1 WHERE id = ?1", [supplier.id])
            .unwrap();
        assert_eq!(
            receive_invoice(
                &mut conn,
                &owner(),
                PurchaseInvoiceInput {
                    request_id: "req-arch-sup".to_string(),
                    supplier_id: supplier.id,
                    invoice_ref: "INV-204".to_string(),
                    lines: vec![PurchaseInvoiceLineInput {
                        variant_id: 1,
                        quantity: 1,
                        cost_minor: 8000,
                    }],
                },
            ),
            Err(PurchaseError::ArchivedSupplier)
        );

        let stock_v1: i64 = conn
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let invoice_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM purchase_invoices", [], |row| row.get(0))
            .unwrap();
        let movement_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get(0))
            .unwrap();
        assert_eq!(stock_v1, 2);
        assert_eq!(invoice_count, 0);
        assert_eq!(movement_count, 0);
    }

    #[test]
    fn owner_guard_rejects_cashier_and_missing_session() {
        let cashier_sessions = Sessions::for_test("cashier-token", cashier());
        assert_eq!(
            guard::require_owner(&cashier_sessions, "cashier-token")
                .map_err(PurchaseError::from)
                .err(),
            Some(PurchaseError::OwnerRequired)
        );
        assert_eq!(
            guard::require_owner(&cashier_sessions, "wrong-token")
                .map_err(PurchaseError::from)
                .err(),
            Some(PurchaseError::Unauthorized)
        );
    }
}
