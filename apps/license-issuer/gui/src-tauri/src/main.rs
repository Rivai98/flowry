#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use flowery_license_issuer::{issue_for_days, read_key};
use flowery_license_protocol::issuer::IssuerKey;
use std::sync::Mutex;
use tauri::State;

type SigningSession = Mutex<Option<IssuerKey>>;

#[tauri::command]
async fn choose_signing_key(session: State<'_, SigningSession>) -> Result<Option<String>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("اختر المفتاح الخاص لـFlowery")
        .pick_file()
        .await
    else {
        return Ok(None);
    };

    let key = read_key(file.path()).map_err(|_| "key_unreadable")?;
    *session.lock().map_err(|_| "session_unavailable")? = Some(key);
    Ok(Some(file.file_name()))
}

#[tauri::command]
fn issue_token(
    session: State<'_, SigningSession>,
    device_id: &str,
    days: u64,
) -> Result<String, String> {
    let session = session.lock().map_err(|_| "session_unavailable")?;
    let key = session.as_ref().ok_or("key_missing")?;
    issue_for_days(key, device_id, days).map_err(|_| "issue_failed".into())
}

fn main() {
    tauri::Builder::default()
        .manage(SigningSession::default())
        .invoke_handler(tauri::generate_handler![choose_signing_key, issue_token])
        .run(tauri::generate_context!())
        .expect("Flowery Issuer failed to start");
}
