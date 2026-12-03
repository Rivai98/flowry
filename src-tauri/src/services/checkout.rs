use super::auth::{Operator, Role, Sessions};
use super::licensing::ensure_active;
use crate::db::Database;
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tauri::{AppHandle, State};

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckoutError {
    InvalidInput,
    UnknownVariant,
    InsufficientStock,
    InsufficientTender,
    RequestConflict,
    OwnerRequired,
    SaleNotFound,
    AlreadyVoided,
    Unauthorized,
    LicenseRequired,
    Storage,
}

impl From<rusqlite::Error> for CheckoutError {
    fn from(error: rusqlite::Error) -> Self {
        eprintln!("Checkout database operation failed: {error}");
        Self::Storage
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleInput {
    pub request_id: String,
    pub tender_minor: i64,
    pub lines: Vec<SaleItemInput>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleItemInput {
    pub variant_id: i64,
    pub quantity: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Receipt {
    pub sale_id: i64,
    pub reference: String,
    pub total_minor: i64,
    pub tender_minor: i64,
    pub change_minor: i64,
    pub sold_at: String,
    pub lines: Vec<ReceiptLine>,
    pub void: Option<SaleVoid>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleVoid {
    pub operator_id: i64,
    pub reason: String,
    pub voided_at: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReceiptLine {
    pub variant_id: i64,
    pub description: String,
    pub quantity: i64,
    pub unit_price_minor: i64,
}

type CheckoutResult<T> = Result<T, CheckoutError>;

#[tauri::command]
pub(crate) fn checkout_complete_sale(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    input: SaleInput,
) -> CheckoutResult<Receipt> {
    authenticated_checkout(&app, &db, &sessions, &token, |connection, operator| {
        complete_sale(connection, operator, input)
    })
}

#[tauri::command]
pub(crate) fn checkout_receipt(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    sale_id: i64,
) -> CheckoutResult<Receipt> {
    authenticated_checkout(&app, &db, &sessions, &token, |connection, _| {
        sale_receipt(connection, sale_id)
    })
}

#[tauri::command]
pub(crate) fn checkout_void_sale(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    sale_id: i64,
    reason: String,
) -> CheckoutResult<Receipt> {
    authenticated_checkout(&app, &db, &sessions, &token, |connection, operator| {
        void_sale(connection, operator, sale_id, &reason)
    })
}

fn authenticated_checkout<T>(
    app: &AppHandle,
    db: &Database,
    sessions: &Sessions,
    token: &str,
    operation: impl FnOnce(&mut Connection, &Operator) -> CheckoutResult<T>,
) -> CheckoutResult<T> {
    ensure_active(app).map_err(|_| CheckoutError::LicenseRequired)?;
    let mut connection = db.lock().map_err(|_| CheckoutError::Storage)?;
    let operator = sessions
        .operator(token)
        .map_err(|_| CheckoutError::Unauthorized)?;
    operation(&mut connection, &operator)
}

// Existing databases require a shift foreign key on each sale. Reserve a
// negative ID for direct sales so the legacy shift rows remain untouched.
const DIRECT_SALE_GROUP: i64 = -1;

fn complete_sale(
    connection: &mut Connection,
    operator: &Operator,
    input: SaleInput,
) -> CheckoutResult<Receipt> {
    let requested = normalized_cart(&input)?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if let Some(receipt) = previously_submitted(&transaction, operator, &input, &requested)? {
        return Ok(receipt);
    }
    let lines = requested
        .into_iter()
        .map(|(variant_id, quantity)| priced_line(&transaction, variant_id, quantity))
        .collect::<CheckoutResult<Vec<_>>>()?;
    let total_minor = sale_total(&lines)?;
    if input.tender_minor < total_minor {
        return Err(CheckoutError::InsufficientTender);
    }
    let sale_id = insert_sale(&transaction, operator, &input, total_minor)?;
    for line in lines {
        insert_sale_line(&transaction, operator, sale_id, line)?;
    }
    let receipt = sale_receipt(&transaction, sale_id)?;
    transaction.commit()?;
    Ok(receipt)
}

fn normalized_cart(input: &SaleInput) -> CheckoutResult<BTreeMap<i64, i64>> {
    if input.request_id.trim().is_empty()
        || input.request_id.len() > 128
        || input.tender_minor < 0
        || input.lines.is_empty()
        || input.lines.len() > 200
    {
        return Err(CheckoutError::InvalidInput);
    }
    let mut cart = BTreeMap::<i64, i64>::new();
    for line in &input.lines {
        if line.variant_id <= 0 || line.quantity <= 0 {
            return Err(CheckoutError::InvalidInput);
        }
        let quantity = cart.entry(line.variant_id).or_default();
        *quantity = quantity
            .checked_add(line.quantity)
            .ok_or(CheckoutError::InvalidInput)?;
    }
    Ok(cart)
}

fn previously_submitted(
    connection: &Connection,
    operator: &Operator,
    input: &SaleInput,
    requested: &BTreeMap<i64, i64>,
) -> CheckoutResult<Option<Receipt>> {
    let original: Option<(i64, i64)> = connection
        .query_row(
            "SELECT id, operator_id FROM sales WHERE request_id = ?1",
            [&input.request_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let Some((sale_id, original_operator)) = original else {
        return Ok(None);
    };
    let receipt = sale_receipt(connection, sale_id)?;
    let original_cart = receipt
        .lines
        .iter()
        .map(|line| (line.variant_id, line.quantity))
        .collect::<BTreeMap<_, _>>();
    if original_operator != operator.id
        || receipt.tender_minor != input.tender_minor
        || &original_cart != requested
    {
        return Err(CheckoutError::RequestConflict);
    }
    Ok(Some(receipt))
}

fn priced_line(
    connection: &Connection,
    variant_id: i64,
    quantity: i64,
) -> CheckoutResult<ReceiptLine> {
    let variant: Option<(String, i64, i64)> = connection
        .query_row(
            "SELECT CASE WHEN v.label = '' THEN p.name ELSE p.name || ' / ' || v.label END,
            v.price_minor, v.stock_quantity
         FROM product_variants v JOIN products p ON p.id = v.product_id
         WHERE v.id = ?1 AND v.archived = 0",
            [variant_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()?;
    let (description, unit_price_minor, stock_quantity) =
        variant.ok_or(CheckoutError::UnknownVariant)?;
    if stock_quantity < quantity {
        return Err(CheckoutError::InsufficientStock);
    }
    Ok(ReceiptLine {
        variant_id,
        description,
        quantity,
        unit_price_minor,
    })
}

fn sale_total(lines: &[ReceiptLine]) -> CheckoutResult<i64> {
    lines.iter().try_fold(0_i64, |total, line| {
        line.unit_price_minor
            .checked_mul(line.quantity)
            .and_then(|line_total| total.checked_add(line_total))
            .ok_or(CheckoutError::InvalidInput)
    })
}

fn insert_sale(
    transaction: &Transaction<'_>,
    operator: &Operator,
    input: &SaleInput,
    total_minor: i64,
) -> CheckoutResult<i64> {
    transaction.execute(
        "INSERT INTO shifts (id, opened_by, opening_float_minor, closed_at)
         VALUES (?1, ?2, 0, CURRENT_TIMESTAMP) ON CONFLICT(id) DO NOTHING",
        params![DIRECT_SALE_GROUP, operator.id],
    )?;
    transaction.execute(
        "INSERT INTO sales (shift_id, operator_id, request_id, total_minor, tender_minor)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            DIRECT_SALE_GROUP,
            operator.id,
            input.request_id,
            total_minor,
            input.tender_minor
        ],
    )?;
    Ok(transaction.last_insert_rowid())
}

fn insert_sale_line(
    transaction: &Transaction<'_>,
    operator: &Operator,
    sale_id: i64,
    line: ReceiptLine,
) -> CheckoutResult<()> {
    transaction.execute(
        "INSERT INTO sale_lines (sale_id, variant_id, description, quantity, unit_price_minor)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            sale_id,
            line.variant_id,
            line.description,
            line.quantity,
            line.unit_price_minor
        ],
    )?;
    transaction.execute(
        "UPDATE product_variants SET stock_quantity = stock_quantity - ?2 WHERE id = ?1",
        params![line.variant_id, line.quantity],
    )?;
    transaction.execute(
        "INSERT INTO stock_movements (variant_id, kind, quantity_delta, sale_id, operator_id)
         VALUES (?1, 'sale', ?2, ?3, ?4)",
        params![line.variant_id, -line.quantity, sale_id, operator.id],
    )?;
    Ok(())
}

fn sale_receipt(connection: &Connection, sale_id: i64) -> CheckoutResult<Receipt> {
    let headers: Option<(i64, i64, String)> = connection
        .query_row(
            "SELECT total_minor, tender_minor, sold_at FROM sales WHERE id = ?1",
            [sale_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()?;
    let (total_minor, tender_minor, sold_at) = headers.ok_or(CheckoutError::SaleNotFound)?;
    let mut statement = connection.prepare(
        "SELECT variant_id, description, quantity, unit_price_minor
         FROM sale_lines WHERE sale_id = ?1 ORDER BY variant_id",
    )?;
    let lines = statement
        .query_map([sale_id], |row| {
            Ok(ReceiptLine {
                variant_id: row.get(0)?,
                description: row.get(1)?,
                quantity: row.get(2)?,
                unit_price_minor: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(Receipt {
        sale_id,
        reference: format!("FL-{sale_id:08}"),
        total_minor,
        tender_minor,
        change_minor: tender_minor - total_minor,
        sold_at,
        lines,
        void: sale_void(connection, sale_id)?,
    })
}

fn sale_void(connection: &Connection, sale_id: i64) -> CheckoutResult<Option<SaleVoid>> {
    Ok(connection
        .query_row(
            "SELECT operator_id, reason, voided_at FROM sale_voids WHERE sale_id = ?1",
            [sale_id],
            |row| {
                Ok(SaleVoid {
                    operator_id: row.get(0)?,
                    reason: row.get(1)?,
                    voided_at: row.get(2)?,
                })
            },
        )
        .optional()?)
}

fn void_sale(
    connection: &mut Connection,
    operator: &Operator,
    sale_id: i64,
    reason: &str,
) -> CheckoutResult<Receipt> {
    if !matches!(operator.role, Role::Owner) {
        return Err(CheckoutError::OwnerRequired);
    }
    let reason = reason.trim();
    if reason.is_empty() || reason.len() > 1000 {
        return Err(CheckoutError::InvalidInput);
    }
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let mut receipt = sale_receipt(&transaction, sale_id)?;
    record_void(&transaction, operator, &receipt, reason)?;
    receipt.void = sale_void(&transaction, sale_id)?;
    transaction.commit()?;
    Ok(receipt)
}

fn record_void(
    transaction: &Transaction<'_>,
    operator: &Operator,
    receipt: &Receipt,
    reason: &str,
) -> CheckoutResult<()> {
    let inserted = transaction.execute(
        "INSERT INTO sale_voids (sale_id, operator_id, reason) VALUES (?1, ?2, ?3)
         ON CONFLICT(sale_id) DO NOTHING",
        params![receipt.sale_id, operator.id, reason],
    )?;
    if inserted == 0 {
        return Err(CheckoutError::AlreadyVoided);
    }
    for line in &receipt.lines {
        transaction.execute(
            "UPDATE product_variants SET stock_quantity = stock_quantity + ?2 WHERE id = ?1",
            params![line.variant_id, line.quantity],
        )?;
        transaction.execute(
            "INSERT INTO stock_movements (variant_id, kind, quantity_delta, sale_id, operator_id, note)
             VALUES (?1, 'void', ?2, ?3, ?4, ?5)",
            params![line.variant_id, line.quantity, receipt.sale_id, operator.id, reason],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shop() -> (Connection, Operator, Operator) {
        let connection = crate::db::open(std::path::Path::new(":memory:")).unwrap();
        connection
            .execute_batch(
                "INSERT INTO products (id, name) VALUES (1, 'Lipstick');
             INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity)
             VALUES (1, 1, 'Rose', 'ROSE', 10000, 3), (2, 1, 'Plum', 'PLUM', 5000, 0);",
            )
            .unwrap();
        let owner = Operator {
            id: 1,
            role: Role::Owner,
        };
        let cashier = Operator {
            id: 2,
            role: Role::Cashier,
        };
        (connection, owner, cashier)
    }

    fn order(lines: &[(i64, i64)]) -> SaleInput {
        SaleInput {
            request_id: "checkout-1".to_string(),
            tender_minor: 25000,
            lines: lines
                .iter()
                .map(|&(variant_id, quantity)| SaleItemInput {
                    variant_id,
                    quantity,
                })
                .collect(),
        }
    }

    fn stock(connection: &Connection) -> i64 {
        connection
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap()
    }

    #[test]
    fn rejected_line_leaves_no_sale_and_retry_commits_only_once() {
        let (mut connection, _, cashier) = shop();
        let rejected = complete_sale(&mut connection, &cashier, order(&[(1, 2), (2, 1)]));
        assert!(matches!(rejected, Err(CheckoutError::InsufficientStock)));
        assert_eq!(stock(&connection), 3);

        let receipt = complete_sale(&mut connection, &cashier, order(&[(1, 2)])).unwrap();
        let repeated = complete_sale(&mut connection, &cashier, order(&[(1, 2)])).unwrap();
        assert_eq!(receipt.reference, repeated.reference);
        assert_eq!(receipt.change_minor, 5000);
        assert_eq!(stock(&connection), 1);
        assert!(matches!(
            complete_sale(&mut connection, &cashier, order(&[(1, 1)])),
            Err(CheckoutError::RequestConflict)
        ));
    }

    #[test]
    fn failed_write_rolls_back_sale_and_replays_without_conflict() {
        let (mut connection, _, cashier) = shop();
        connection
            .execute_batch(
                "UPDATE product_variants SET stock_quantity = 2 WHERE id = 2;
                 CREATE TEMP TRIGGER fail_second_stock_movement
                 BEFORE INSERT ON stock_movements
                 WHEN NEW.variant_id = 2
                 BEGIN
                   SELECT RAISE(ABORT, 'simulated checkout write failure');
                 END;",
            )
            .unwrap();

        assert!(matches!(
            complete_sale(&mut connection, &cashier, order(&[(1, 1), (2, 1)])),
            Err(CheckoutError::Storage)
        ));
        assert_eq!(stock(&connection), 3);
        assert_eq!(
            connection
                .query_row(
                    "SELECT stock_quantity FROM product_variants WHERE id = 2",
                    [],
                    |row| row.get::<_, i64>(0),
                )
                .unwrap(),
            2
        );
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM sales", [], |row| row.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM stock_movements", [], |row| {
                    row.get::<_, i64>(0)
                })
                .unwrap(),
            0
        );

        connection
            .execute_batch("DROP TRIGGER fail_second_stock_movement;")
            .unwrap();
        let receipt = complete_sale(&mut connection, &cashier, order(&[(1, 1), (2, 1)])).unwrap();
        let replay = complete_sale(&mut connection, &cashier, order(&[(1, 1), (2, 1)])).unwrap();
        assert_eq!(receipt.reference, replay.reference);
        assert_eq!(stock(&connection), 2);
        assert_eq!(
            connection
                .query_row(
                    "SELECT stock_quantity FROM product_variants WHERE id = 2",
                    [],
                    |row| row.get::<_, i64>(0),
                )
                .unwrap(),
            1
        );

        let mut conflict = order(&[(1, 1), (2, 1)]);
        conflict.tender_minor += 1;
        assert!(matches!(
            complete_sale(&mut connection, &cashier, conflict),
            Err(CheckoutError::RequestConflict)
        ));
        assert_eq!(stock(&connection), 2);
    }

    #[test]
    fn owner_void_restores_stock_once() {
        let (mut connection, owner, cashier) = shop();
        let receipt = complete_sale(&mut connection, &cashier, order(&[(1, 2)])).unwrap();
        assert!(matches!(
            void_sale(&mut connection, &cashier, receipt.sale_id, "Returned"),
            Err(CheckoutError::OwnerRequired)
        ));
        void_sale(&mut connection, &owner, receipt.sale_id, "Returned").unwrap();
        assert!(matches!(
            void_sale(&mut connection, &owner, receipt.sale_id, "Returned"),
            Err(CheckoutError::AlreadyVoided)
        ));
        assert_eq!(stock(&connection), 3);
    }

    #[test]
    fn direct_checkout_preserves_legacy_shift_and_can_reverse_its_receipt() {
        let (mut connection, owner, cashier) = shop();
        connection
            .execute_batch(
                "INSERT INTO shifts (id, opened_by, opening_float_minor)
                 VALUES (1, 2, 10000);
                 INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor)
                 VALUES (1, 1, 2, 'legacy-sale', 10000, 10000);
                 INSERT INTO sale_lines (sale_id, variant_id, description, quantity, unit_price_minor)
                 VALUES (1, 1, 'Original description', 1, 10000);
                 UPDATE product_variants SET stock_quantity = 2 WHERE id = 1;",
            )
            .unwrap();

        let direct_receipt = complete_sale(&mut connection, &cashier, order(&[(1, 1)])).unwrap();
        assert_eq!(direct_receipt.sale_id, 2);
        assert_eq!(stock(&connection), 1);
        let legacy_receipt = void_sale(&mut connection, &owner, 1, "Returned").unwrap();
        assert_eq!(legacy_receipt.lines[0].description, "Original description");
        assert_eq!(stock(&connection), 2);
        let legacy_shift: (i64, Option<String>) = connection
            .query_row(
                "SELECT opening_float_minor, closed_at FROM shifts WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!(legacy_shift, (10000, None));
    }

    #[test]
    fn archived_variant_preserves_original_receipt_and_can_still_be_voided() {
        let (mut connection, owner, cashier) = shop();
        let receipt = complete_sale(&mut connection, &cashier, order(&[(1, 1)])).unwrap();
        connection
            .execute(
                "UPDATE product_variants SET archived = 1, price_minor = 15000 WHERE id = 1",
                [],
            )
            .unwrap();

        let repeat = complete_sale(&mut connection, &cashier, order(&[(1, 1)])).unwrap();
        assert_eq!(repeat.sale_id, receipt.sale_id);
        assert_eq!(repeat.lines[0].unit_price_minor, 10000);
        let mut new_sale = order(&[(1, 1)]);
        new_sale.request_id = "checkout-2".into();
        assert!(matches!(
            complete_sale(&mut connection, &cashier, new_sale),
            Err(CheckoutError::UnknownVariant)
        ));
        assert_eq!(stock(&connection), 2);
        void_sale(&mut connection, &owner, receipt.sale_id, "Returned").unwrap();
        assert_eq!(stock(&connection), 3);
    }

    #[test]
    fn offline_checkout_smoke_exact_insufficient_cash_receipt_lookup_and_restart_persistence() {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("flowery-smoke.sqlite3");

        {
            let mut connection = crate::db::open(&db_path).unwrap();
            connection
                .execute_batch(
                    "INSERT INTO operators (id, username, password_hash, role)
                     VALUES (1, 'owner', 'hash', 'owner');
                     INSERT INTO products (id, name, brand)
                     VALUES (1, 'روج مطفي', 'Maybelline');
                     INSERT INTO product_variants (id, product_id, label, sku, barcode, price_minor, stock_quantity)
                     VALUES (1, 1, 'Rose 01', 'LIP-001', '6221234567890', 10000, 5);",
                )
                .unwrap();

            let owner = Operator {
                id: 1,
                role: Role::Owner,
            };

            // Insufficient cash tender must be rejected with no sale or stock change.
            let insufficient_cash = complete_sale(
                &mut connection,
                &owner,
                SaleInput {
                    request_id: "smoke-insufficient-cash".into(),
                    tender_minor: 19999,
                    lines: vec![SaleItemInput {
                        variant_id: 1,
                        quantity: 2,
                    }],
                },
            );
            assert!(matches!(
                insufficient_cash,
                Err(CheckoutError::InsufficientTender)
            ));
            assert_eq!(stock(&connection), 5);
            assert!(matches!(
                sale_receipt(&connection, 1),
                Err(CheckoutError::SaleNotFound)
            ));

            // Insufficient stock must be rejected with no sale or stock change.
            let insufficient_stock = complete_sale(
                &mut connection,
                &owner,
                SaleInput {
                    request_id: "smoke-insufficient-stock".into(),
                    tender_minor: 60000,
                    lines: vec![SaleItemInput {
                        variant_id: 1,
                        quantity: 6,
                    }],
                },
            );
            assert!(matches!(
                insufficient_stock,
                Err(CheckoutError::InsufficientStock)
            ));
            assert_eq!(stock(&connection), 5);

            // Exact cash tender: 2 x 100.00 = 200.00, tender 200.00 -> change 0, stock 3.
            let exact_receipt = complete_sale(
                &mut connection,
                &owner,
                SaleInput {
                    request_id: "smoke-exact-cash".into(),
                    tender_minor: 20000,
                    lines: vec![SaleItemInput {
                        variant_id: 1,
                        quantity: 2,
                    }],
                },
            )
            .unwrap();
            assert_eq!(exact_receipt.sale_id, 1);
            assert_eq!(exact_receipt.reference, "FL-00000001");
            assert_eq!(exact_receipt.total_minor, 20000);
            assert_eq!(exact_receipt.tender_minor, 20000);
            assert_eq!(exact_receipt.change_minor, 0);
            assert_eq!(stock(&connection), 3);

            // Cash tender with change: 1 x 100.00, tender 150.00 -> change 50.00, stock 2.
            let change_receipt = complete_sale(
                &mut connection,
                &owner,
                SaleInput {
                    request_id: "smoke-change-cash".into(),
                    tender_minor: 15000,
                    lines: vec![SaleItemInput {
                        variant_id: 1,
                        quantity: 1,
                    }],
                },
            )
            .unwrap();
            assert_eq!(change_receipt.sale_id, 2);
            assert_eq!(change_receipt.reference, "FL-00000002");
            assert_eq!(change_receipt.total_minor, 10000);
            assert_eq!(change_receipt.tender_minor, 15000);
            assert_eq!(change_receipt.change_minor, 5000);
            assert_eq!(stock(&connection), 2);

            // Price change after sale must not alter saved receipt line snapshots.
            connection
                .execute(
                    "UPDATE product_variants SET price_minor = 12500 WHERE id = 1",
                    [],
                )
                .unwrap();
        }

        // Reopen disposable SQLite file to verify persistence across restart.
        let reopened = crate::db::open(&db_path).unwrap();
        assert_eq!(stock(&reopened), 2);

        let lookup_first = sale_receipt(&reopened, 1).unwrap();
        assert_eq!(lookup_first.reference, "FL-00000001");
        assert_eq!(lookup_first.total_minor, 20000);
        assert_eq!(lookup_first.change_minor, 0);
        assert_eq!(lookup_first.lines.len(), 1);
        assert_eq!(lookup_first.lines[0].description, "روج مطفي / Rose 01");
        assert_eq!(lookup_first.lines[0].quantity, 2);
        assert_eq!(lookup_first.lines[0].unit_price_minor, 10000);

        let lookup_second = sale_receipt(&reopened, 2).unwrap();
        assert_eq!(lookup_second.reference, "FL-00000002");
        assert_eq!(lookup_second.change_minor, 5000);
        assert!(matches!(
            sale_receipt(&reopened, 999),
            Err(CheckoutError::SaleNotFound)
        ));
    }
}
