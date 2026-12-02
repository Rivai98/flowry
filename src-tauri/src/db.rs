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
];

pub fn migrate(connection: &mut Connection) -> rusqlite::Result<()> {
    let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let version: i64 = migration.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let current = usize::try_from(version).map_err(|_| rusqlite::Error::InvalidQuery)?;
    if current > MIGRATIONS.len() {
        return Err(rusqlite::Error::InvalidQuery);
    }
    for statement in &MIGRATIONS[current..] {
        migration.execute_batch(statement)?;
    }
    migration.pragma_update(None, "user_version", MIGRATIONS.len() as i64)?;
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
