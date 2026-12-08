use super::auth::{AuthError, Sessions};
use super::guard::{self, GuardError};
use crate::db::Database;
use rusqlite::Connection;
use serde::Serialize;
use tauri::{AppHandle, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DailyReport {
    local_date: String,
    gross_minor: i64,
    refund_minor: i64,
    net_minor: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ReportError {
    InvalidDate,
    LicenseRequired,
    Auth(AuthError),
    Storage,
}

impl From<GuardError> for ReportError {
    fn from(error: GuardError) -> Self {
        match error {
            GuardError::LicenseRequired => Self::LicenseRequired,
            GuardError::Unauthorized => Self::Auth(AuthError::Unauthorized),
            GuardError::OwnerRequired => Self::Auth(AuthError::OwnerRequired),
            GuardError::Storage => Self::Storage,
        }
    }
}

#[tauri::command]
pub(crate) fn reports_daily(
    app: AppHandle,
    database: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    local_date: String,
) -> Result<DailyReport, ReportError> {
    guard::require_license(&app)?;
    let connection = database.lock().map_err(|_| ReportError::Storage)?;
    guard::require_owner(&sessions, &token)?;
    daily_report(&connection, local_date)
}

fn daily_report(connection: &Connection, local_date: String) -> Result<DailyReport, ReportError> {
    let canonical: bool = connection
        .query_row(
            "SELECT COALESCE(date(?1, '+0 days') = ?1, 0)",
            [&local_date],
            |row| row.get(0),
        )
        .map_err(|_| ReportError::Storage)?;
    if !canonical {
        return Err(ReportError::InvalidDate);
    }
    let (gross_minor, refund_minor): (i64, i64) = connection
        .query_row(
            "SELECT
          (SELECT COALESCE(SUM(total_minor), 0) FROM sales
           WHERE date(sold_at, 'localtime') = ?1),
          (SELECT COALESCE(SUM(s.total_minor), 0) FROM sale_voids v
           JOIN sales s ON s.id = v.sale_id
           WHERE date(v.voided_at, 'localtime') = ?1)",
            [&local_date],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|_| ReportError::Storage)?;
    Ok(DailyReport {
        local_date,
        gross_minor,
        refund_minor,
        net_minor: gross_minor - refund_minor,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sale_and_refund_are_reported_on_their_respective_business_dates() {
        let directory = tempfile::tempdir().unwrap();
        let connection = crate::db::open(&directory.path().join("report.sqlite3")).unwrap();
        connection.execute_batch(
            "INSERT INTO operators (id, username, password_hash, role) VALUES (1, 'owner', 'hash', 'owner');
             INSERT INTO sales (id, operator_id, request_id, total_minor, tender_minor, sold_at)
             VALUES (1, 1, 'request-1', 250, 250, '2026-11-23 12:00:00');
             INSERT INTO sale_voids (sale_id, operator_id, reason, voided_at)
             VALUES (1, 1, 'Returned', '2026-11-26 12:00:00');",
        ).unwrap();
        let sale_day = connection
            .query_row("SELECT date(sold_at, 'localtime') FROM sales", [], |row| {
                row.get(0)
            })
            .unwrap();
        let refund_day = connection
            .query_row(
                "SELECT date(voided_at, 'localtime') FROM sale_voids",
                [],
                |row| row.get(0),
            )
            .unwrap();

        let older = daily_report(&connection, sale_day).unwrap();
        let latest = daily_report(&connection, refund_day).unwrap();
        assert_eq!(
            (older.gross_minor, older.refund_minor, older.net_minor),
            (250, 0, 250)
        );
        assert_eq!(
            (latest.gross_minor, latest.refund_minor, latest.net_minor),
            (0, 250, -250)
        );
    }
}
