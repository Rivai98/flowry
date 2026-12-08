#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod catalog;
mod db;
mod services;

use std::{fs, sync::Mutex};
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&data_dir)?;
            app.manage(Mutex::new(db::open(&data_dir.join("flowery.sqlite3"))?));
            app.manage(services::auth::Sessions::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            catalog::catalog_list,
            catalog::catalog_create,
            catalog::catalog_sku_suggest,
            catalog::catalog_create_product,
            catalog::catalog_add_variant,
            catalog::catalog_products,
            catalog::catalog_checkout_variants,
            catalog::catalog_resolve_code,
            catalog::catalog_product_detail,
            catalog::catalog_product_update_image,
            catalog::catalog_update,
            catalog::stock_receive,
            catalog::stock_adjust,
            catalog::stock_history,
            services::licensing::license_status,
            services::licensing::activate_license,
            services::auth::auth_needs_setup,
            services::auth::auth_setup,
            services::auth::auth_login,
            services::auth::auth_logout,
            services::auth::auth_create_cashier,
            services::auth::store_get_name,
            services::auth::store_set_name,
            services::checkout::checkout_complete_sale,
            services::checkout::checkout_receipt,
            services::checkout::checkout_void_sale,
            services::purchases::purchases_create_supplier,
            services::purchases::purchases_list_suppliers,
            services::purchases::purchases_receive_invoice,
            services::purchases::purchases_get_invoice,
            services::reports::reports_daily,
            services::backup::backup_create,
            services::backup::backup_restore,
        ])
        .run(tauri::generate_context!())
        .expect("Flowery failed to start");
}
