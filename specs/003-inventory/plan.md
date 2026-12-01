# Implementation Plan · Inventory

Use the desktop app’s offline Rust and SQLite persistence with an Arabic right-to-left catalog view. See the [shop architecture](../001-cosmetics-shop/plan.md).

## Proposed first walkthrough

Review the owner walkthrough and acceptance criteria in the [specification](spec.md). The proposed sequence is add product and variant, choose a built-in image or local photo or skip the image, save, find the variant and record its initial receipt. Use the existing catalog editor, search and stock receipt workflow. Review any requested differences before scoping new code.

## Existing implementation

- Keep product names and brands in `products`. Keep sellable identifiers, label, price in minor units, quantity, threshold and archive state in `product_variants`. Add archive status through migration `004_catalog_archive.sql` with existing variants active by default.
- Add optional variant images through migration `005_catalog_images.sql` (`image_type` and `image_data`). Bounded backend validation restricts built-in images to stable cosmetic IDs (`lipstick`, `nail_polish`, `perfume`, `mascara`, `cream`, `serum`) and custom images to compact base64 WebP payloads (<= 64KB, verified RIFF/WEBP container), rejecting filesystem paths and remote URLs.
- Maintain full SQLite schema and backup compatibility: backup candidate validation migrates prior schema backups (such as v4) to the current version in temporary snapshot before integrity and schema checks, preserving historical shop data and identities across restores.
- Authorize owner commands in Rust for create, update, receive, adjust and movement history. Let signed-in operators read the catalog. Validate SKU and barcode uniqueness and stock bounds at the database boundary.
- Commit receipt or adjustment and its ledger movement together. Page movement history by movement ID. Sales and voids write movements within their own stock transaction. See the [Sales plan](../002-sales/plan.md).
- Show low-stock indicators for active variants. Provide owner controls for price edits, archive status, image selection/replacement/clearing, stock receipt, adjustment and movement history. Keep archived variants out of checkout and reject them in Rust if submitted directly.
- Render built-in cosmetic icons using CSS sprite (300% 200% positions) over `public/product-images/cosmetics.webp`, local custom images via data URL, and neutral placeholders for unassigned records. Resize local uploads in-browser via canvas to <= 256px WebP before submission. Cashiers view thumbnails in catalog without editing access.

## Verification

The desktop Rust tests for ledger rollback and receipt history after repricing or archiving passed. Added focused regressions for prior v4 backup migration and roundtrip restore, as well as variant image validation and lifecycle. Verified Vite and TypeScript builds without issues. An isolated Windows installation verified owner and cashier controls and the low-stock display. See [tasks](tasks.md).

On 2026-12-01, approved catalog-only validation ran `cargo test --manifest-path src-tauri/Cargo.toml` (10 passed, 0 failed), `tsc --noEmit`, `vite build`, and an isolated native Windows WebView2 CDP + Playwright walkthrough on a debug `--no-bundle` build (`FLOWERY_ALLOW_DEV_UNLICENSED=1`, disposable identifier `com.flowery.catalog-smoke-7f3a9c`). No code changes were needed. The native walkthrough verified owner creation of a built-in cosmetic variant (`lipstick`), a local custom photo variant (JPEG, PNG, and WebP 400x300 fixtures resized in-browser to 256x192 WebP), and a no-photo placeholder variant (with optional barcode omitted); duplicate SKU and duplicate supplied barcode rejection; search by name, SKU, and barcode where provided; zero and negative receipt rejection in UI validation and backend (`invalidInput`) without balance changes; receiving 3 units per variant; a single initial `receipt` movement row per variant showing `+٣`, timestamp, and owner operator; image and balance persistence across leaving/reopening Inventory and full app restart; and cashier read-only catalog search with UI controls hidden and Rust owner commands (`catalog_create`, `stock_receive`, `stock_history`) returning `unauthorized`. Limit: this run used a debug unlicensed dev build and disposable profile rather than a signed production license or NSIS installer, and covered only the approved catalog scope.
