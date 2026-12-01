# Tasks · Inventory

## First business feature proposal

- [x] Draft the owner walkthrough and acceptance criteria in the [inventory specification](spec.md).
- [x] Review product and variant entry, built-in/custom/no-photo choices, save and search, and the initial stock receipt with the product owner.
- [x] Record the approved scope and any changes requested before planning implementation.

## Existing implementation and verification

- [x] Model products, variants and movement history in SQLite.
- [x] Add searchable catalog, owner-only creation and duplicate identifier validation.
- [x] Add atomic stock receipt and adjustment, low-stock indicators and paged owner movement history.
- [x] Add price editing, archive and reactivation. Reject archived variants in new checkout transactions.
- [x] Add optional product-variant image schema migration `005_catalog_images.sql` with `image_type` and `image_data`.
- [x] Implement bounded backend validation for stable built-in cosmetic IDs and custom WebP thumbnails (<=64KB, RIFF/WEBP check, path/URL rejection).
- [x] Preserve SQLite schema compatibility and backup validation for historical shop data, adding migration for candidate backups on restore.
- [x] Add CSS sprite rendering (300% 200% positions) for built-in cosmetics contact sheet (`public/product-images/cosmetics.webp`) and neutral placeholders for unassigned variants.
- [x] Add compact in-dialog image chooser with built-in palette, clear button, and local file upload with browser-side canvas resizing to <=256px WebP.
- [x] Verify that a failed movement write leaves the stock balance unchanged and that repricing/archive preserve historical sale behavior.
- [x] Add focused regression tests for backup migration roundtrip and variant image validation lifecycle.
- [x] Verify inventory workflows and role controls interactively on a Windows installation.

Windows verification covered creation, duplicate SKU rejection, search, stock receipt and adjustment, movement history, archive and reactivation, low-stock display, persistence across update, and cashier read-only access.

The Windows image walkthrough verified the bundled thumbnail, local JPEG import, 256-pixel WebP conversion, persistence after reloading the catalog, and clearing the image. The desktop Rust suite also verified restoring a version 4 backup into the current schema.

Observed 2026-12-01 catalog-only verification (`cargo test`, `tsc --noEmit`, `vite build`, and native Windows WebView2 CDP + Playwright against an isolated debug build with `FLOWERY_ALLOW_DEV_UNLICENSED=1` and disposable profile `com.flowery.catalog-smoke-7f3a9c`): confirmed built-in sprite, local JPG/PNG/WebP resize to 256x192 WebP, no-photo placeholder, duplicate SKU/barcode rejection, name/SKU/barcode search, non-positive receipt rejection, +3 receipt balance and single ledger entry with operator and timestamp, persistence across view switches and app restart, and cashier read-only permissions (UI and Rust backend `unauthorized`). No code gaps found; debug unlicensed build used instead of production installer/license.
