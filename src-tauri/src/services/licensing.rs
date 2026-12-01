use flowery_license_protocol::{LicenseError, MAX_TOKEN_LENGTH, verify_license};
use serde::Serialize;
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};

const LICENSE_FILENAME: &str = "license.token";
const TRUST_KEY: Option<&str> = option_env!("FLOWERY_LICENSE_PUBLIC_KEY_HEX");

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatus {
    pub active: bool,
    pub device_id: Option<String>,
    pub expires_at: Option<u64>,
    pub issue: Option<ActivationIssue>,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ActivationIssue {
    TrustUnavailable,
    DeviceUnavailable,
    ClockUnavailable,
    Missing,
    Invalid,
    WrongDevice,
    NotYetValid,
    Expired,
    StorageUnavailable,
}

#[tauri::command]
pub fn license_status(app: AppHandle) -> LicenseStatus {
    current_status(&app)
}

fn current_status(app: &AppHandle) -> LicenseStatus {
    if development_bypass() {
        return active_status(None, None);
    }
    let device = match device_id() {
        Ok(device) => device,
        Err(issue) => return inactive_status(None, issue),
    };
    match check_saved_license(app, &device) {
        Ok(expires_at) => active_status(Some(device), Some(expires_at)),
        Err(issue) => inactive_status(Some(device), issue),
    }
}

#[tauri::command]
pub fn activate_license(app: AppHandle, token: String) -> Result<LicenseStatus, ActivationIssue> {
    let public_key = configured_public_key()?;
    let device = device_id()?;
    let token = token.trim();
    let claims =
        verify_license(token, &public_key, &device, unix_time()?).map_err(activation_issue)?;
    save_license(&app, token)?;
    Ok(active_status(Some(device), Some(claims.expires_at)))
}

pub fn ensure_active(app: &AppHandle) -> Result<(), String> {
    if development_bypass() {
        return Ok(());
    }
    let device = device_id().map_err(license_required)?;
    check_saved_license(app, &device).map_err(license_required)?;
    Ok(())
}

fn check_saved_license(app: &AppHandle, device: &str) -> Result<u64, ActivationIssue> {
    let public_key = configured_public_key()?;
    let token = read_license(app)?;
    verify_license(&token, &public_key, device, unix_time()?)
        .map(|claims| claims.expires_at)
        .map_err(activation_issue)
}

fn development_bypass() -> bool {
    cfg!(debug_assertions)
        && TRUST_KEY.is_none()
        && option_env!("FLOWERY_ALLOW_DEV_UNLICENSED") == Some("1")
}

fn configured_public_key() -> Result<[u8; 32], ActivationIssue> {
    let configured = TRUST_KEY.ok_or(ActivationIssue::TrustUnavailable)?;
    decode_public_key(configured).ok_or(ActivationIssue::TrustUnavailable)
}

fn decode_public_key(configured: &str) -> Option<[u8; 32]> {
    if configured.len() != 64 || !configured.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    let mut public_key = [0; 32];
    for (index, byte) in public_key.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&configured[index * 2..][..2], 16).ok()?;
    }
    Some(public_key)
}

#[cfg(windows)]
fn device_id() -> Result<String, ActivationIssue> {
    use sha2::{Digest, Sha256};
    use winreg::{
        RegKey,
        enums::{HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_64KEY},
    };

    let registry = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(
            "SOFTWARE\\Microsoft\\Cryptography",
            KEY_READ | KEY_WOW64_64KEY,
        )
        .map_err(|_| ActivationIssue::DeviceUnavailable)?;
    let machine_guid: String = registry
        .get_value("MachineGuid")
        .map_err(|_| ActivationIssue::DeviceUnavailable)?;
    let machine_guid = machine_guid.trim().to_ascii_lowercase();
    if machine_guid.is_empty() {
        return Err(ActivationIssue::DeviceUnavailable);
    }
    let mut hash = Sha256::new();
    hash.update(b"Flowery Windows device v1\0");
    hash.update(machine_guid.as_bytes());
    Ok(format!("{:x}", hash.finalize()))
}

#[cfg(not(windows))]
fn device_id() -> Result<String, ActivationIssue> {
    Err(ActivationIssue::DeviceUnavailable)
}

fn license_path(app: &AppHandle) -> Result<PathBuf, ActivationIssue> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join(LICENSE_FILENAME))
        .map_err(|_| ActivationIssue::StorageUnavailable)
}

fn read_license(app: &AppHandle) -> Result<String, ActivationIssue> {
    let file = File::open(license_path(app)?).map_err(|error| match error.kind() {
        io::ErrorKind::NotFound => ActivationIssue::Missing,
        _ => ActivationIssue::StorageUnavailable,
    })?;
    let mut token = String::new();
    file.take((MAX_TOKEN_LENGTH + 1) as u64)
        .read_to_string(&mut token)
        .map_err(|error| match error.kind() {
            io::ErrorKind::InvalidData => ActivationIssue::Invalid,
            _ => ActivationIssue::StorageUnavailable,
        })?;
    if token.len() > MAX_TOKEN_LENGTH {
        return Err(ActivationIssue::Invalid);
    }
    Ok(token)
}

fn save_license(app: &AppHandle, token: &str) -> Result<(), ActivationIssue> {
    let path = license_path(app)?;
    let directory = path.parent().ok_or(ActivationIssue::StorageUnavailable)?;
    fs::create_dir_all(directory).map_err(|_| ActivationIssue::StorageUnavailable)?;
    let mut pending = tempfile::NamedTempFile::new_in(directory)
        .map_err(|_| ActivationIssue::StorageUnavailable)?;
    pending
        .write_all(token.as_bytes())
        .map_err(|_| ActivationIssue::StorageUnavailable)?;
    pending
        .as_file()
        .sync_all()
        .map_err(|_| ActivationIssue::StorageUnavailable)?;
    pending
        .persist(path)
        .map_err(|_| ActivationIssue::StorageUnavailable)?;
    Ok(())
}

fn unix_time() -> Result<u64, ActivationIssue> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_secs())
        .map_err(|_| ActivationIssue::ClockUnavailable)
}

fn activation_issue(error: LicenseError) -> ActivationIssue {
    match error {
        LicenseError::WrongDevice => ActivationIssue::WrongDevice,
        LicenseError::NotYetValid => ActivationIssue::NotYetValid,
        LicenseError::Expired => ActivationIssue::Expired,
        LicenseError::InvalidPublicKey => ActivationIssue::TrustUnavailable,
        _ => ActivationIssue::Invalid,
    }
}

fn license_required(issue: ActivationIssue) -> String {
    format!("A valid Flowery license is required ({issue:?}).")
}

fn active_status(device_id: Option<String>, expires_at: Option<u64>) -> LicenseStatus {
    LicenseStatus {
        active: true,
        device_id,
        expires_at,
        issue: None,
    }
}

fn inactive_status(device_id: Option<String>, issue: ActivationIssue) -> LicenseStatus {
    LicenseStatus {
        active: false,
        device_id,
        expires_at: None,
        issue: Some(issue),
    }
}
