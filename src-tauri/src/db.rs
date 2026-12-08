use rusqlite::{Connection, TransactionBehavior};
use std::{path::Path, sync::Mutex, time::Duration};

pub type Database = Mutex<Connection>;

pub const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/0001_catalog.sql"),
    include_str!("../migrations/002_checkout.sql"),
    include_str!("../migrations/003_auth.sql"),
    include_str!("../migrations/004_catalog_archive.sql"),
    include_str!("../migrations/005_catalog_images.sql"),
    include_str!("../migrations/006_grouped_products.sql"),
    include_str!("../migrations/007_store_identity.sql"),
    include_str!("../migrations/008_v1_schema.sql"),
    include_str!("../migrations/009_purchases.sql"),
];

const V8_SCHEMA_VERSION: usize = 8;

pub fn migrate(connection: &mut Connection) -> rusqlite::Result<()> {
    let version: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let needs_fk_disable = usize::try_from(version)
        .map(|current| current < V8_SCHEMA_VERSION && MIGRATIONS.len() >= V8_SCHEMA_VERSION)
        .unwrap_or(false);

    let previous_foreign_keys: bool = if needs_fk_disable {
        connection.pragma_query_value(None, "foreign_keys", |row| row.get(0))?
    } else {
        false
    };
    if previous_foreign_keys {
        connection.pragma_update(None, "foreign_keys", false)?;
    }

    let result = apply_migrations(connection);

    if previous_foreign_keys {
        if let Err(restore_err) = connection.pragma_update(None, "foreign_keys", true) {
            return match result {
                Ok(()) => Err(restore_err),
                Err(migration_err) => Err(rusqlite::Error::SqliteFailure(
                    rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_ERROR),
                    Some(format!(
                        "migration failed ({migration_err}); failed to restore foreign_keys ({restore_err})"
                    )),
                )),
            };
        }
    }

    result
}

fn apply_migrations(connection: &mut Connection) -> rusqlite::Result<()> {
    let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let version: i64 = migration.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let current = usize::try_from(version).map_err(|_| rusqlite::Error::InvalidQuery)?;
    if current > MIGRATIONS.len() {
        return Err(rusqlite::Error::InvalidQuery);
    }
    if current < MIGRATIONS.len() {
        for statement in &MIGRATIONS[current..] {
            migration.execute_batch(statement)?;
        }
        let has_fk_violation: bool = migration.query_row(
            "SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_check)",
            [],
            |row| row.get(0),
        )?;
        if has_fk_violation {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CONSTRAINT_FOREIGNKEY),
                Some("foreign key check failed after migration".to_string()),
            ));
        }
        migration.pragma_update(None, "user_version", MIGRATIONS.len() as i64)?;
    }
    migration.commit()?;
    Ok(())
}

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let mut connection = Connection::open(path)?;
    connection.busy_timeout(Duration::from_secs(5))?;
    connection.pragma_update(None, "foreign_keys", true)?;
    migrate(&mut connection)?;
    Ok(connection)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_v7_database(path: &Path) -> Connection {
        let connection = Connection::open(path).unwrap();
        connection.pragma_update(None, "foreign_keys", true).unwrap();
        for statement in &MIGRATIONS[..7] {
            connection.execute_batch(statement).unwrap();
        }
        connection.pragma_update(None, "user_version", 7).unwrap();
        connection
    }

    #[test]
    fn v7_migration_and_restart_preserve_shifts_receipts_voids_stock_and_reports() {
        let directory = tempfile::tempdir().unwrap();
        let db_path = directory.path().join("legacy-v7.sqlite3");

        {
            let v7 = create_v7_database(&db_path);
            v7.execute_batch(
                "INSERT INTO operators (id, username, password_hash, role) VALUES
                     (1, 'owner', 'hash-owner', 'owner'),
                     (2, 'cashier', 'hash-cashier', 'cashier');
                 INSERT INTO products (id, name, brand) VALUES (1, 'Rose Serum', 'Flowery');
                 INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity)
                 VALUES (1, 1, '30ml', 'RS-30', 10000, 7);
                 INSERT INTO shifts (id, opened_by, opening_float_minor, closed_at) VALUES
                     (10, 2, 5000, NULL),
                     (11, 1, 2000, '2026-11-22 22:00:00');
                 INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor, sold_at) VALUES
                     (1, 10, 2, 'req-v7-1', 20000, 25000, '2026-11-23 12:00:00'),
                     (2, 11, 1, 'req-v7-2', 10000, 10000, '2026-11-23 15:00:00');
                 INSERT INTO sale_lines (sale_id, variant_id, description, quantity, unit_price_minor) VALUES
                     (1, 1, 'Rose Serum / 30ml', 2, 10000),
                     (2, 1, 'Rose Serum / 30ml', 1, 10000);
                 INSERT INTO sale_voids (sale_id, operator_id, reason, voided_at)
                 VALUES (2, 1, 'Customer changed mind', '2026-11-24 10:00:00');
                 INSERT INTO stock_movements (id, variant_id, kind, quantity_delta, note, sale_id, operator_id) VALUES
                     (1, 1, 'receipt', 9, 'Opening stock', NULL, 1),
                     (2, 1, 'sale', -2, '', 1, 2),
                     (3, 1, 'sale', -1, '', 2, 1),
                     (4, 1, 'void', 1, 'Customer changed mind', 2, 1);",
            )
            .unwrap();
        }

        {
            let migrated = open(&db_path).unwrap();
            let version: i64 = migrated
                .pragma_query_value(None, "user_version", |row| row.get(0))
                .unwrap();
            let fk_enabled: bool = migrated
                .pragma_query_value(None, "foreign_keys", |row| row.get(0))
                .unwrap();
            assert_eq!(version, MIGRATIONS.len() as i64);
            assert!(fk_enabled);

            let has_shift_id: bool = migrated
                .query_row(
                    "SELECT EXISTS (SELECT 1 FROM pragma_table_info('sales') WHERE name = 'shift_id')",
                    [],
                    |row| row.get(0),
                )
                .unwrap();
            assert!(!has_shift_id);

            let shifts_count: i64 = migrated
                .query_row("SELECT COUNT(*) FROM shifts", [], |row| row.get(0))
                .unwrap();
            assert_eq!(shifts_count, 2);

            let open_shift: (i64, i64, Option<String>) = migrated
                .query_row(
                    "SELECT opened_by, opening_float_minor, closed_at FROM shifts WHERE id = 10",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .unwrap();
            assert_eq!(open_shift, (2, 5000, None));
        }

        // Simulate full app restart by reopening the migrated database file.
        let reopened = open(&db_path).unwrap();
        let version: i64 = reopened
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, MIGRATIONS.len() as i64);

        let sale_row: (i64, String, i64, i64) = reopened
            .query_row(
                "SELECT operator_id, request_id, total_minor, tender_minor FROM sales WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .unwrap();
        assert_eq!(sale_row, (2, "req-v7-1".to_string(), 20000, 25000));

        let line_count: i64 = reopened
            .query_row("SELECT COUNT(*) FROM sale_lines", [], |row| row.get(0))
            .unwrap();
        let void_count: i64 = reopened
            .query_row("SELECT COUNT(*) FROM sale_voids", [], |row| row.get(0))
            .unwrap();
        let movement_count: i64 = reopened
            .query_row("SELECT COUNT(*) FROM stock_movements", [], |row| row.get(0))
            .unwrap();
        let stock_qty: i64 = reopened
            .query_row(
                "SELECT stock_quantity FROM product_variants WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!((line_count, void_count, movement_count, stock_qty), (2, 1, 4, 7));

        let (gross_sale_day, void_refund_day): (i64, i64) = reopened
            .query_row(
                "SELECT
                    (SELECT COALESCE(SUM(total_minor), 0) FROM sales WHERE sold_at = '2026-11-23 12:00:00'),
                    (SELECT COALESCE(SUM(s.total_minor), 0) FROM sale_voids v JOIN sales s ON s.id = v.sale_id WHERE v.voided_at = '2026-11-24 10:00:00')",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!((gross_sale_day, void_refund_day), (20000, 10000));
    }

    #[test]
    fn v7_migration_aborts_on_orphan_operator_id_and_restores_foreign_keys_setting() {
        for case in ["sales", "sale_voids", "stock_movements"] {
            let directory = tempfile::tempdir().unwrap();
            let db_path = directory.path().join(format!("orphan-{case}.sqlite3"));
            let mut conn = create_v7_database(&db_path);

            conn.execute_batch(
                "INSERT INTO operators (id, username, password_hash, role) VALUES (1, 'owner', 'hash', 'owner');
                 INSERT INTO products (id, name) VALUES (1, 'Serum');
                 INSERT INTO product_variants (id, product_id, sku, price_minor, stock_quantity)
                 VALUES (1, 1, 'SR-1', 5000, 5);
                 INSERT INTO shifts (id, opened_by, opening_float_minor) VALUES (1, 1, 0);",
            )
            .unwrap();

            match case {
                "sales" => {
                    conn.execute(
                        "INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor)
                         VALUES (1, 1, 999, 'orphan-sale', 5000, 5000)",
                        [],
                    )
                    .unwrap();
                }
                "sale_voids" => {
                    conn.execute_batch(
                        "INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor)
                         VALUES (1, 1, 1, 'valid-sale', 5000, 5000);
                         INSERT INTO sale_voids (sale_id, operator_id, reason)
                         VALUES (1, 999, 'Orphan void');",
                    )
                    .unwrap();
                }
                "stock_movements" => {
                    conn.execute(
                        "INSERT INTO stock_movements (id, variant_id, kind, quantity_delta, operator_id)
                         VALUES (1, 1, 'receipt', 5, 999)",
                        [],
                    )
                    .unwrap();
                }
                _ => unreachable!(),
            }

            assert!(migrate(&mut conn).is_err(), "expected orphan {case} to abort migration");

            let version: i64 = conn
                .pragma_query_value(None, "user_version", |row| row.get(0))
                .unwrap();
            let fk_enabled: bool = conn
                .pragma_query_value(None, "foreign_keys", |row| row.get(0))
                .unwrap();
            let operator_count: i64 = conn
                .query_row("SELECT COUNT(*) FROM operators", [], |row| row.get(0))
                .unwrap();
            let has_shift_id: bool = conn
                .query_row(
                    "SELECT EXISTS (SELECT 1 FROM pragma_table_info('sales') WHERE name = 'shift_id')",
                    [],
                    |row| row.get(0),
                )
                .unwrap();

            assert_eq!(version, 7);
            assert!(fk_enabled, "foreign_keys must be restored on failed migration");
            assert_eq!(operator_count, 1, "must not invent dummy operators");
            assert!(has_shift_id, "failed migration must roll back schema changes");
        }
    }

    #[test]
    fn sqlite_foreign_keys_enforced_after_v8_migration() {
        let directory = tempfile::tempdir().unwrap();
        let conn = open(&directory.path().join("fk-v8.sqlite3")).unwrap();
        conn.execute_batch(
            "INSERT INTO operators (id, username, password_hash, role) VALUES (1, 'owner', 'hash', 'owner');
             INSERT INTO products (id, name) VALUES (1, 'Lipstick');
             INSERT INTO product_variants (id, product_id, sku, price_minor, stock_quantity)
             VALUES (1, 1, 'LP-1', 1000, 5);
             INSERT INTO sales (id, operator_id, request_id, total_minor, tender_minor)
             VALUES (1, 1, 'sale-1', 1000, 1000);",
        )
        .unwrap();

        assert!(
            conn.execute(
                "INSERT INTO sales (operator_id, request_id, total_minor, tender_minor)
                 VALUES (999, 'bad-sale', 1000, 1000)",
                [],
            )
            .is_err()
        );
        assert!(
            conn.execute(
                "INSERT INTO sale_voids (sale_id, operator_id, reason)
                 VALUES (1, 999, 'Bad operator')",
                [],
            )
            .is_err()
        );
        assert!(
            conn.execute(
                "INSERT INTO stock_movements (variant_id, kind, quantity_delta, operator_id)
                 VALUES (1, 'adjustment', -1, 999)",
                [],
            )
            .is_err()
        );
    }
}
