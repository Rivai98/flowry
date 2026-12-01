# Tasks · Inventory

## First business feature proposal

- [x] Draft the owner walkthrough and acceptance criteria in the [inventory specification](spec.md).
- [x] Review product and variant entry, built-in/custom/no-photo choices, save and search, and the initial stock receipt with the product owner.
- [x] Record the approved scope and any changes requested before planning implementation.

## Next catalog iteration — approved

- [x] C01 Obtain approval for the grouped product and variant implementation plan.
- [x] C02 Add compatible product-photo and SKU-allocation migration; retain existing product and variant identities.
- [x] C03 Implement owner product/variant commands with generated editable SKUs, idempotent saves and atomic opening stock movements.
- [x] C04 Implement bounded product summaries, on-demand variant details and parent/variant search results.
- [x] C05 Replace variant cards with product cards and a variants details view, preserving owner actions and cashier access.
- [x] C06 Implement product and repeatable-variant editor with optional opening quantities and product-photo inheritance/override.
- [x] C07 Verify old data and backup restore compatibility, including product photos, variant images and opening stock history.
- [x] C08 Run focused regression checks for uniqueness/concurrent saves, retries, rollback, permissions, search and photo inheritance.
- [x] C09 Run the acceptance example on isolated Windows with built-in and local photos, later receipt and restart.
- [ ] C10 Build and verify x64 and x86 local installers before release; record any unavailable test environment explicitly.
- [x] C11 Record observed results and present the catalog iteration for user review.

The grouped native Windows walkthrough is recorded below; x64/x86 release verification remains pending. Existing checked tasks below describe the earlier flat-catalog baseline.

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

2026-12-01 backup regression verification: the full Rust suite passed all 18 tests, including prior-v4 migration/restore and current-schema restore preserving the product photo, variant override, stock balance, and opening receipt history. Frontend TypeScript/Vite build passed.

2026-12-01 grouped native Windows acceptance (C08/C09): built a debug, no-bundle executable with `npm run tauri build -- --debug --no-bundle --config <TEMP overlay>`; the overlay set a unique identifier (`com.flowery.acceptance.4c2fc5f547a0`) and an empty `beforeBuildCommand`. `FLOWERY_ALLOW_DEV_UNLICENSED=1` was set only for this temporary build. Python Playwright attached through WebView2 CDP port 39611; no dev server or installed app was used. Disposable test credentials were retained through restart and the profile was removed after verification.

Created product **Lipstick X** with product-level built-in lipstick image. Red100 used generated SKU `FLOW-000001`, opening quantity 3, and inherited that image. Pink120 used manual SKU `LIPX-PINK120`, barcode `6501234567890`, opening quantity 2, and a local PNG photo converted to the custom WebP override. Name, generated-SKU, and barcode searches returned the product. The movement history showed exactly one `Opening stock` receipt for each initial variant (+3 and +2), then one later +4 receipt for Pink120; its resulting balance was 6. Added a third variant, Mauve140 (`LIPX-MAUVE140`), at zero stock after checking those initial ledger rows. A disposable cashier account could search and read the catalog; owner actions were hidden and backend `catalog_create_product` and `stock_receive` calls returned `unauthorized`.

Captured the catalog details screenshot before restart at `C:\Users\oanas\AppData\Local\Temp\flowery-native-4c2fc5f547a0\catalog-details-before-restart.png`. Gracefully closed and relaunched the same isolated executable, signed back in with the owner credentials, and confirmed all three variants, both image sources, generated/manual SKUs, barcode, and balances 3/6 persisted. The unique app-data profiles and temporary overlay contents were removed after verification; the screenshot was retained. This acceptance used a temporary debug unlicensed build and did not verify a signed production license or installer. C10 remains pending x64/x86 installer build and verification.
