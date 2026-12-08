use super::auth::{AuthError, Sessions};
use super::licensing::ensure_active;
use crate::db::Database;
use rusqlite::Connection;
use serde::Serialize;
use tauri::{AppHandle, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DailySalesTotals {
    local_date: String,
    gross_minor: i64,
    refund_minor: i64,
    net_minor: i64,
}

pub(crate) type DailyReport = DailySalesTotals;

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ReportError {
    InvalidDate,
    LicenseRequired,
    Auth(AuthError),
    Storage,
}

#[tauri::command]
pub(crate) fn reports_daily(
    app: AppHandle,
    database: State<'_, Database>,
    sessions: State<'_, Sessions>,
    token: String,
    local_date: String,
) -> Result<DailyReport, ReportError> {
    ensure_active(&app).map_err(|_| ReportError::LicenseRequired)?;
    let connection = database.lock().map_err(|_| ReportError::Storage)?;
    sessions.require_owner(&token).map_err(ReportError::Auth)?;
    daily_sales_totals(&connection, local_date)
}

pub(crate) fn daily_sales_totals(
    connection: &Connection,
    local_date: String,
) -> Result<DailySalesTotals, ReportError> {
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
            "INSERT INTO shifts (id, opened_by, opening_float_minor) VALUES (1, 1, 0);
             INSERT INTO sales (id, shift_id, operator_id, request_id, total_minor, tender_minor, sold_at)
             VALUES (1, 1, 1, 'request-1', 250, 250, '2026-11-23 12:00:00');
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

        let older = daily_sales_totals(&connection, sale_day).unwrap();
        let latest = daily_sales_totals(&connection, refund_day).unwrap();
        assert_eq!(
            (older.gross_minor, older.refund_minor, older.net_minor),
            (250, 0, 250)
        );
        assert_eq!(
            (latest.gross_minor, latest.refund_minor, latest.net_minor),
            (0, 250, -250)
        );
    }

    #[test]
    fn empty_date_has_zero_totals() {
        let directory = tempfile::tempdir().unwrap();
        let connection = crate::db::open(&directory.path().join("report.sqlite3")).unwrap();

        let report = daily_sales_totals(&connection, "2026-11-23".into()).unwrap();

        assert_eq!((report.gross_minor, report.refund_minor, report.net_minor), (0, 0, 0));
    }

    #[test]
    fn invalid_date_is_rejected() {
        let directory = tempfile::tempdir().unwrap();
        let connection = crate::db::open(&directory.path().join("report.sqlite3")).unwrap();

        assert!(matches!(
            daily_sales_totals(&connection, "2026-02-30".into()),
            Err(ReportError::InvalidDate)
        ));
    }
}
