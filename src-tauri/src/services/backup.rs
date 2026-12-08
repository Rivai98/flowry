use super::auth::{AuthError, Sessions};
use super::guard::{self, GuardError};
use crate::db::Database;
use rusqlite::{
    Connection, OpenFlags,
    backup::{Backup, StepResult},
};
use serde::Serialize;
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::{AppHandle, Manager, State};
use tempfile::{Builder, NamedTempFile};

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum BackupError {
    InvalidPath,
    DestinationExists,
    ConfirmationRequired,
    InvalidBackup,
    LicenseRequired,
    Auth(AuthError),
    Storage,
}

impl From<GuardError> for BackupError {
    fn from(error: GuardError) -> Self {
        match error {
            GuardError::LicenseRequired => Self::LicenseRequired,
            GuardError::Unauthorized => Self::Auth(AuthError::Unauthorized),
            GuardError::OwnerRequired => Self::Auth(AuthError::OwnerRequired),
            GuardError::Storage => Self::Storage,
        }
    }
}

impl From<AuthError> for BackupError {
    fn from(error: AuthError) -> Self {
        Self::Auth(error)
    }
}

impl From<io::Error> for BackupError {
    fn from(error: io::Error) -> Self {
        eprintln!("Backup file operation failed: {error}");
        Self::Storage
    }
}

impl From<rusqlite::Error> for BackupError {
    fn from(error: rusqlite::Error) -> Self {
        eprintln!("Backup database operation failed: {error}");
        Self::Storage
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RestoreReceipt {
    recovery_path: PathBuf,
}

#[tauri::command]
pub(crate) fn backup_create(
    app: AppHandle,
    database: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    path: PathBuf,
) -> Result<PathBuf, BackupError> {
    guard::require_license(&app)?;
    let directory = parent_directory(&path)?;
    let live = database.lock().map_err(|_| BackupError::Storage)?;
    guard::require_owner(&sessions, &token)?;
    export_snapshot(&live, &path, directory)?;
    Ok(path)
}

#[tauri::command]
pub(crate) fn backup_restore(
    app: AppHandle,
    database: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    path: PathBuf,
    confirmed: bool,
) -> Result<RestoreReceipt, BackupError> {
    guard::require_license(&app)?;
    if !confirmed {
        return Err(BackupError::ConfirmationRequired);
    }
    parent_directory(&path)?;
    let mut live = database.lock().map_err(|_| BackupError::Storage)?;
    guard::require_owner(&sessions, &token)?;
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|_| BackupError::Storage)?;
    let candidate = open_candidate(&path, &app_data, &live)?;
    sessions.end_after_restore(&token, || {
        replace_with_recovery(&mut live, &candidate, &app_data)
    })
}

fn parent_directory(path: &Path) -> Result<&Path, BackupError> {
    if !path.is_absolute() || path.file_name().is_none() {
        return Err(BackupError::InvalidPath);
    }
    path.parent().ok_or(BackupError::InvalidPath)
}

fn export_snapshot(live: &Connection, path: &Path, directory: &Path) -> Result<(), BackupError> {
    let snapshot = snapshot_file(live, directory, ".flowery-export-")?;
    match snapshot.persist_noclobber(path) {
        Ok(_) => Ok(()),
        Err(error) if error.error.kind() == io::ErrorKind::AlreadyExists => {
            Err(BackupError::DestinationExists)
        }
        Err(error) => Err(error.error.into()),
    }
}

fn snapshot_file(
    source: &Connection,
    directory: &Path,
    prefix: &str,
) -> Result<NamedTempFile, BackupError> {
    let snapshot = Builder::new()
        .prefix(prefix)
        .suffix(".sqlite3")
        .tempfile_in(directory)?;
    let mut destination = Connection::open(snapshot.path())?;
    copy_database(source, &mut destination)?;
    drop(destination);
    snapshot.as_file().sync_all()?;
    Ok(snapshot)
}

fn copy_database(source: &Connection, destination: &mut Connection) -> Result<(), BackupError> {
    let backup = Backup::new(source, destination)?;
    match backup.step(-1)? {
        StepResult::Done => Ok(()),
        _ => Err(BackupError::Storage),
    }
}

fn open_candidate(
    path: &Path,
    directory: &Path,
    live: &Connection,
) -> Result<CandidateBackup, BackupError> {
    if !fs::metadata(path)
        .map_err(|_| BackupError::InvalidBackup)?
        .is_file()
    {
        return Err(BackupError::InvalidBackup);
    }
    let source = open_read_only(path).map_err(|_| BackupError::InvalidBackup)?;
    let file =
        snapshot_file(&source, directory, ".flowery-restore-").map_err(|error| match error {
            BackupError::Storage => BackupError::InvalidBackup,
            other => other,
        })?;
    {
        let mut writable = Connection::open(file.path()).map_err(|_| BackupError::InvalidBackup)?;
        writable
            .busy_timeout(Duration::from_secs(5))
            .map_err(|_| BackupError::InvalidBackup)?;
        writable
            .pragma_update(None, "foreign_keys", true)
            .map_err(|_| BackupError::InvalidBackup)?;
        writable
            .pragma_update(None, "trusted_schema", false)
            .map_err(|_| BackupError::InvalidBackup)?;
        crate::db::migrate(&mut writable).map_err(|_| BackupError::InvalidBackup)?;
    }
    let connection = open_read_only(file.path()).map_err(|_| BackupError::InvalidBackup)?;
    validate_candidate(&connection, live)?;
    Ok(CandidateBackup {
        connection,
        _file: file,
    })
}

struct CandidateBackup {
    connection: Connection,
    _file: NamedTempFile,
}

fn open_read_only(path: &Path) -> rusqlite::Result<Connection> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    connection.busy_timeout(Duration::from_secs(5))?;
    connection.pragma_update(None, "trusted_schema", false)?;
    Ok(connection)
}

fn validate_candidate(candidate: &Connection, live: &Connection) -> Result<(), BackupError> {
    let (live_version, live_schema) = database_schema(live)?;
    let (candidate_version, candidate_schema) =
        database_schema(candidate).map_err(|_| BackupError::InvalidBackup)?;
    if candidate_version != live_version || candidate_schema != live_schema {
        return Err(BackupError::InvalidBackup);
    }
    let check: bool = candidate
        .query_row(
            "SELECT (SELECT integrity_check FROM pragma_integrity_check LIMIT 1) = 'ok'
                AND NOT EXISTS (SELECT 1 FROM pragma_foreign_key_check)",
            [],
            |row| row.get(0),
        )
        .map_err(|_| BackupError::InvalidBackup)?;
    if !check {
        return Err(BackupError::InvalidBackup);
    }
    Ok(())
}

fn database_schema(connection: &Connection) -> rusqlite::Result<(i64, Vec<String>)> {
    let version = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let mut statement = connection
        .prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY type, name")?;
    let schema = statement
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok((version, schema))
}

fn replace_with_recovery(
    live: &mut Connection,
    candidate: &CandidateBackup,
    directory: &Path,
) -> Result<RestoreReceipt, BackupError> {
    let recovery_directory = directory.join("recovery");
    fs::create_dir_all(&recovery_directory)?;
    let snapshot = snapshot_file(live, &recovery_directory, "flowery-recovery-")?;
    let (_, recovery_path) = snapshot.keep().map_err(|error| error.error)?;
    copy_database(&candidate.connection, live)?;
    Ok(RestoreReceipt { recovery_path })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn product_name(database: &Connection) -> String {
        database
            .query_row("SELECT name FROM products WHERE id = 1", [], |row| {
                row.get(0)
            })
            .unwrap()
    }

    #[test]
    fn restore_recovers_export_and_keeps_pre_restore_snapshot() {
        let directory = tempfile::tempdir().unwrap();
        let mut live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        live.execute("INSERT INTO products (id, name) VALUES (1, 'Rose')", [])
            .unwrap();
        let exported = directory.path().join("exported.sqlite3");
        export_snapshot(&live, &exported, directory.path()).unwrap();
        live.execute("UPDATE products SET name = 'Plum' WHERE id = 1", [])
            .unwrap();
        live.execute(
            "INSERT INTO shifts (opened_by, opening_float_minor) VALUES (1, 0)",
            [],
        )
        .unwrap();
        assert!(matches!(
            export_snapshot(&live, &exported, directory.path()),
            Err(BackupError::DestinationExists)
        ));

        let candidate = open_candidate(&exported, directory.path(), &live).unwrap();
        let restored = replace_with_recovery(&mut live, &candidate, directory.path()).unwrap();
        assert_eq!(product_name(&live), "Rose");
        assert_eq!(
            product_name(&open_read_only(&restored.recovery_path).unwrap()),
            "Plum"
        );
    }

    #[test]
    fn restore_preserves_grouped_product_photos_and_opening_stock_history() {
        let directory = tempfile::tempdir().unwrap();
        let mut live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        live.execute_batch(
            "INSERT INTO products (id, name, image_type, image_data)
             VALUES (1, 'Lipstick X', 'builtin', 'lipstick');
             INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity, image_type, image_data)
             VALUES (1, 1, 'Red', 'LP-RED', 10000, 3, 'custom', 'dGVzdC13ZWJw');
             INSERT INTO stock_movements (id, variant_id, kind, quantity_delta, note)
             VALUES (1, 1, 'receipt', 3, 'Opening stock');",
        )
        .unwrap();

        let exported = directory.path().join("grouped-catalog.sqlite3");
        export_snapshot(&live, &exported, directory.path()).unwrap();
        live.execute_batch(
            "UPDATE products SET image_data = 'serum' WHERE id = 1;
             UPDATE product_variants SET stock_quantity = 0, image_data = NULL WHERE id = 1;
             DELETE FROM stock_movements WHERE id = 1;",
        )
        .unwrap();

        let candidate = open_candidate(&exported, directory.path(), &live).unwrap();
        replace_with_recovery(&mut live, &candidate, directory.path()).unwrap();

        let (product_image_type, product_image_data, variant_image_type, variant_image_data, stock): (
            String,
            String,
            String,
            String,
            i64,
        ) = live
            .query_row(
                "SELECT p.image_type, p.image_data, v.image_type, v.image_data, v.stock_quantity
                 FROM products p JOIN product_variants v ON v.product_id = p.id WHERE p.id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
            )
            .unwrap();
        assert_eq!(product_image_type, "builtin");
        assert_eq!(product_image_data, "lipstick");
        assert_eq!(variant_image_type, "custom");
        assert_eq!(variant_image_data, "dGVzdC13ZWJw");
        assert_eq!(stock, 3);

        let (kind, quantity, note): (String, i64, String) = live
            .query_row(
                "SELECT kind, quantity_delta, note FROM stock_movements WHERE variant_id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .unwrap();
        assert_eq!((kind.as_str(), quantity, note.as_str()), ("receipt", 3, "Opening stock"));
    }

    #[test]
    fn invalid_backup_leaves_current_catalog_untouched() {
        let directory = tempfile::tempdir().unwrap();
        let live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        live.execute("INSERT INTO products (id, name) VALUES (1, 'Rose')", [])
            .unwrap();
        let corrupt = directory.path().join("corrupt.sqlite3");
        fs::write(&corrupt, b"not a SQLite snapshot").unwrap();

        assert!(matches!(
            open_candidate(&corrupt, directory.path(), &live),
            Err(BackupError::InvalidBackup)
        ));
        assert_eq!(product_name(&live), "Rose");
    }

    #[test]
    fn prior_v4_backup_migrates_and_restores_successfully() {
        let directory = tempfile::tempdir().unwrap();
        let v4_path = directory.path().join("v4.sqlite3");
        {
            let v4_db = Connection::open(&v4_path).unwrap();
            v4_db.pragma_update(None, "foreign_keys", true).unwrap();
            for stmt in &crate::db::MIGRATIONS[..4] {
                v4_db.execute_batch(stmt).unwrap();
            }
            v4_db.pragma_update(None, "user_version", 4).unwrap();
            v4_db
                .execute(
                    "INSERT INTO products (id, name, brand) VALUES (1, 'Lip Gloss', 'Flora')",
                    [],
                )
                .unwrap();
            v4_db.execute(
                "INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity, reorder_level, archived)
                 VALUES (1, 1, 'Glossy Pink', 'LP-01', 5000, 10, 2, 0)",
                [],
            ).unwrap();
        }

        let mut live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        live.execute(
            "INSERT INTO products (id, name) VALUES (1, 'Old Perfume')",
            [],
        )
        .unwrap();

        let candidate = open_candidate(&v4_path, directory.path(), &live).unwrap();
        let receipt = replace_with_recovery(&mut live, &candidate, directory.path()).unwrap();
        assert!(receipt.recovery_path.exists());

        let version: i64 = live
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, crate::db::MIGRATIONS.len() as i64);

        let (name, sku, image_type, image_data): (String, String, Option<String>, Option<String>) = live
            .query_row(
                "SELECT p.name, v.sku, v.image_type, v.image_data FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .unwrap();
        assert_eq!(name, "Lip Gloss");
        assert_eq!(sku, "LP-01");
        assert_eq!(image_type, None);
        assert_eq!(image_data, None);

        let exported_v5 = directory.path().join("exported_v5.sqlite3");
        export_snapshot(&live, &exported_v5, directory.path()).unwrap();
        let candidate_v5 = open_candidate(&exported_v5, directory.path(), &live).unwrap();
        replace_with_recovery(&mut live, &candidate_v5, directory.path()).unwrap();
        assert_eq!(product_name(&live), "Lip Gloss");
    }

    #[test]
    fn v7_backup_migrates_and_restores_with_shifts_sales_voids_and_stock_movements() {
        let directory = tempfile::tempdir().unwrap();
        let v7_path = directory.path().join("v7-backup.sqlite3");
        {
            let v7_db = Connection::open(&v7_path).unwrap();
            v7_db.pragma_update(None, "foreign_keys", true).unwrap();
            for stmt in &crate::db::MIGRATIONS[..7] {
                v7_db.execute_batch(stmt).unwrap();
            }
            v7_db.pragma_update(None, "user_version", 7).unwrap();
            v7_db
                .execute_batch(
                    "INSERT INTO operators (id, username, password_hash, role) VALUES (1, 'owner', 'hash', 'owner');
                     INSERT INTO products (id, name, brand) VALUES (1, 'Lip Gloss', 'Flora');
                     INSERT INTO product_variants (id, product_id, label, sku, price_minor, stock_quantity)
                     VALUES (1, 1, 'Pink', 'LG-01', 5000, 9);
                     INSERT INTO shifts (id, opened_by, opening_float_minor) VALUES (3, 1, 1000);
                     INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor)
                     VALUES (1, 3, 1, 'v7-sale-1', 5000, 5000);
                     INSERT INTO sale_lines (sale_id, variant_id, description, quantity, unit_price_minor)
                     VALUES (1, 1, 'Lip Gloss / Pink', 1, 5000);
                     INSERT INTO sale_voids (sale_id, operator_id, reason)
                     VALUES (1, 1, 'Returned');
                     INSERT INTO stock_movements (id, variant_id, kind, quantity_delta, note, sale_id, operator_id)
                     VALUES (1, 1, 'void', 1, 'Returned', 1, 1);",
                )
                .unwrap();
        }

        let mut live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        let candidate = open_candidate(&v7_path, directory.path(), &live).unwrap();
        replace_with_recovery(&mut live, &candidate, directory.path()).unwrap();

        let version: i64 = live
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, crate::db::MIGRATIONS.len() as i64);

        let (shift_float, sale_total, void_reason, movement_kind): (i64, i64, String, String) = live
            .query_row(
                "SELECT
                    (SELECT opening_float_minor FROM shifts WHERE id = 3),
                    (SELECT total_minor FROM sales WHERE id = 1),
                    (SELECT reason FROM sale_voids WHERE sale_id = 1),
                    (SELECT kind FROM stock_movements WHERE id = 1)",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .unwrap();
        assert_eq!(
            (shift_float, sale_total, void_reason.as_str(), movement_kind.as_str()),
            (1000, 5000, "Returned", "void")
        );
    }

    #[test]
    fn v7_backup_with_orphan_operator_is_rejected_without_touching_live() {
        let directory = tempfile::tempdir().unwrap();
        let orphan_v7 = directory.path().join("orphan-v7.sqlite3");
        {
            let v7_db = Connection::open(&orphan_v7).unwrap();
            v7_db.pragma_update(None, "foreign_keys", true).unwrap();
            for stmt in &crate::db::MIGRATIONS[..7] {
                v7_db.execute_batch(stmt).unwrap();
            }
            v7_db.pragma_update(None, "user_version", 7).unwrap();
            v7_db
                .execute_batch(
                    "INSERT INTO shifts (id, opened_by, opening_float_minor) VALUES (1, 999, 0);
                     INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor)
                     VALUES (1, 1, 999, 'orphan-sale', 5000, 5000);",
                )
                .unwrap();
        }

        let live = crate::db::open(&directory.path().join("live.sqlite3")).unwrap();
        live.execute("INSERT INTO products (id, name) VALUES (1, 'Rose')", [])
            .unwrap();

        assert!(matches!(
            open_candidate(&orphan_v7, directory.path(), &live),
            Err(BackupError::InvalidBackup)
        ));
        assert_eq!(product_name(&live), "Rose");
    }
}
