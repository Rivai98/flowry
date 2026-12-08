use crate::db::Database;
use argon2::{Argon2, PasswordHasher, PasswordVerifier};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::Serialize;
use std::{fmt::Write, sync::Mutex};
use tauri::{AppHandle, State};

use super::licensing::ensure_active;

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Role {
    Owner,
    Cashier,
}

#[derive(Clone, Copy)]
pub(crate) struct Operator {
    pub(crate) id: i64,
    pub(crate) role: Role,
}

struct ActiveSession {
    token: String,
    operator: Operator,
}

#[derive(Default)]
pub(crate) struct Sessions(Mutex<Option<ActiveSession>>);

impl Sessions {
    pub(crate) fn operator(&self, token: &str) -> Result<Operator, AuthError> {
        let session = self.0.lock().map_err(|_| AuthError::Storage)?;
        session
            .as_ref()
            .filter(|active| active.token == token)
            .map(|active| active.operator)
            .ok_or(AuthError::Unauthorized)
    }

    pub(crate) fn require_owner(&self, token: &str) -> Result<(), AuthError> {
        if matches!(self.operator(token)?.role, Role::Owner) {
            Ok(())
        } else {
            Err(AuthError::OwnerRequired)
        }
    }

    pub(crate) fn end_after_restore<T, E>(
        &self,
        token: &str,
        restore: impl FnOnce() -> Result<T, E>,
    ) -> Result<T, E>
    where
        E: From<AuthError>,
    {
        let mut session = self.0.lock().map_err(|_| AuthError::Storage)?;
        let active = session
            .as_ref()
            .filter(|active| active.token == token)
            .ok_or(AuthError::Unauthorized)?;
        if !matches!(active.operator.role, Role::Owner) {
            return Err(AuthError::OwnerRequired.into());
        }
        let restored = restore()?;
        *session = None;
        Ok(restored)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AuthError {
    InvalidInput,
    InvalidShopName,
    InvalidCredentials,
    AlreadyConfigured,
    UsernameTaken,
    Unauthorized,
    OwnerRequired,
    LicenseRequired,
    Storage,
}

impl From<rusqlite::Error> for AuthError {
    fn from(error: rusqlite::Error) -> Self {
        eprintln!("Authentication database operation failed: {error}");
        Self::Storage
    }
}

#[derive(Serialize)]
pub(crate) struct Login {
    token: String,
    role: Role,
    username: String,
}

#[tauri::command]
pub(crate) fn auth_needs_setup(app: AppHandle, db: State<'_, Database>) -> Result<bool, AuthError> {
    require_license(&app)?;
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    Ok(!owner_exists(&connection)?)
}

#[tauri::command]
pub(crate) fn auth_list_usernames(
    app: AppHandle,
    db: State<'_, Database>,
) -> Result<Vec<String>, AuthError> {
    require_license(&app)?;
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    Ok(sign_in_usernames(&connection)?)
}

#[tauri::command]
pub(crate) fn auth_setup(
    app: AppHandle,
    db: State<'_, Database>,
    username: String,
    password: String,
    shop_name: Option<String>,
) -> Result<(), AuthError> {
    require_license(&app)?;
    let username = username.trim();
    let hash = credential_hash(username, &password)?;
    let mut connection = db.lock().map_err(|_| AuthError::Storage)?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if owner_exists(&transaction)? {
        return Err(AuthError::AlreadyConfigured);
    }
    let shop_name = validated_shop_name(shop_name.unwrap_or_default())?;
    transaction.execute(
        "INSERT INTO operators (username, password_hash, role) VALUES (?1, ?2, 'owner')",
        params![username, hash],
    )?;
    transaction.execute(
        "UPDATE store_settings SET setting_value = ?1 WHERE setting_key = 'shop_name'",
        [if shop_name.is_empty() { "Flowery" } else { shop_name.as_str() }],
    )?;
    transaction.commit()?;
    Ok(())
}

#[tauri::command]
pub(crate) fn auth_login(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    username: String,
    password: String,
) -> Result<Login, AuthError> {
    require_license(&app)?;
    if password.len() > 1024 {
        return Err(AuthError::InvalidCredentials);
    }
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    let record = credentials(&connection, username.trim())?;
    let (operator, hash) = record.ok_or(AuthError::InvalidCredentials)?;
    Argon2::default()
        .verify_password(password.as_bytes(), hash.as_str())
        .map_err(|_| AuthError::InvalidCredentials)?;
    let token = session_token()?;
    *sessions.0.lock().map_err(|_| AuthError::Storage)? = Some(ActiveSession {
        token: token.clone(),
        operator,
    });
    Ok(Login {
        token,
        role: operator.role,
        username: username.trim().to_owned(),
    })
}

#[tauri::command]
pub(crate) fn store_get_name(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
) -> Result<String, AuthError> {
    require_license(&app)?;
    sessions.operator(&token)?;
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    Ok(connection.query_row(
        "SELECT setting_value FROM store_settings WHERE setting_key = 'shop_name'",
        [],
        |row| row.get(0),
    )?)
}

#[tauri::command]
pub(crate) fn store_set_name(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    shop_name: String,
) -> Result<String, AuthError> {
    require_license(&app)?;
    sessions.require_owner(&token)?;
    let shop_name = validated_shop_name(shop_name)?;
    let shop_name = if shop_name.is_empty() { "Flowery" } else { shop_name.as_str() };
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    connection.execute(
        "UPDATE store_settings SET setting_value = ?1 WHERE setting_key = 'shop_name'",
        [shop_name],
    )?;
    Ok(shop_name.to_owned())
}

fn validated_shop_name(name: String) -> Result<String, AuthError> {
    let name = name.trim();
    if name.chars().count() > 80 {
        return Err(AuthError::InvalidShopName);
    }
    Ok(name.to_owned())
}

#[tauri::command]
pub(crate) fn auth_logout(sessions: State<'_, Sessions>, token: String) -> Result<(), AuthError> {
    let mut session = sessions.0.lock().map_err(|_| AuthError::Storage)?;
    if session.as_ref().is_some_and(|active| active.token == token) {
        *session = None;
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn auth_create_cashier(
    app: AppHandle,
    db: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    username: String,
    password: String,
) -> Result<(), AuthError> {
    require_license(&app)?;
    let username = username.trim();
    let hash = credential_hash(username, &password)?;
    let connection = db.lock().map_err(|_| AuthError::Storage)?;
    sessions.require_owner(&token)?;
    let inserted = connection.execute(
        "INSERT INTO operators (username, password_hash, role) VALUES (?1, ?2, 'cashier')
         ON CONFLICT(username) DO NOTHING",
        params![username, hash],
    )?;
    if inserted == 0 {
        return Err(AuthError::UsernameTaken);
    }
    Ok(())
}

fn owner_exists(connection: &Connection) -> rusqlite::Result<bool> {
    connection.query_row(
        "SELECT EXISTS (SELECT 1 FROM operators WHERE role = 'owner')",
        [],
        |row| row.get(0),
    )
}

fn sign_in_usernames(connection: &Connection) -> rusqlite::Result<Vec<String>> {
    if !owner_exists(connection)? {
        return Ok(Vec::new());
    }
    let mut statement = connection.prepare(
        "SELECT username FROM operators WHERE role IN ('owner', 'cashier') ORDER BY username",
    )?;
    statement.query_map([], |row| row.get(0))?.collect()
}

fn credentials(
    connection: &Connection,
    username: &str,
) -> Result<Option<(Operator, String)>, AuthError> {
    Ok(connection
        .query_row(
            "SELECT id, password_hash, role = 'owner' FROM operators WHERE username = ?1",
            [username],
            |row| {
                let role = if row.get::<_, bool>(2)? {
                    Role::Owner
                } else {
                    Role::Cashier
                };
                Ok((
                    Operator {
                        id: row.get(0)?,
                        role,
                    },
                    row.get(1)?,
                ))
            },
        )
        .optional()?)
}

fn credential_hash(username: &str, password: &str) -> Result<String, AuthError> {
    if username.is_empty() || username.len() > 64 || password.len() < 8 || password.len() > 1024 {
        return Err(AuthError::InvalidInput);
    }
    let mut salt_bytes = [0_u8; 16];
    getrandom::fill(&mut salt_bytes).map_err(|_| AuthError::Storage)?;
    Argon2::default()
        .hash_password_with_salt(password.as_bytes(), &salt_bytes)
        .map(|hash| hash.to_string())
        .map_err(|_| AuthError::Storage)
}

fn session_token() -> Result<String, AuthError> {
    let mut bytes = [0_u8; 32];
    getrandom::fill(&mut bytes).map_err(|_| AuthError::Storage)?;
    let mut token = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        write!(token, "{byte:02x}").map_err(|_| AuthError::Storage)?;
    }
    Ok(token)
}

fn require_license(app: &AppHandle) -> Result<(), AuthError> {
    ensure_active(app).map_err(|_| AuthError::LicenseRequired)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_in_usernames_require_owner_setup_and_return_display_names() -> rusqlite::Result<()> {
        let mut connection = Connection::open_in_memory()?;
        crate::db::migrate(&mut connection)?;
        assert!(sign_in_usernames(&connection)?.is_empty());

        connection.execute(
            "INSERT INTO operators (username, password_hash, role) VALUES (?1, ?2, 'cashier')",
            ["cashier", "unused"],
        )?;
        assert!(sign_in_usernames(&connection)?.is_empty());

        connection.execute(
            "INSERT INTO operators (username, password_hash, role) VALUES (?1, ?2, 'owner')",
            ["Admin", "unused"],
        )?;
        assert_eq!(sign_in_usernames(&connection)?, ["Admin", "cashier"]);
        Ok(())
    }
}
