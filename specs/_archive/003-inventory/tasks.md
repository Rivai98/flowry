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

## Usability and contextual scanner tasks — approved

- [x] U01 Obtain approval of the usability and scanner execution plan (approved 2026-12-01).
- [x] U02 Replace technical labels and simplify photo cards, product details and add-product form.
- [x] U03 Implement explicit scan/search input with exact-match resolution and inventory navigation.
- [x] U04 Connect the same scan resolution to Sales cart addition with stock checks and clear errors.
- [x] U05 Validate focus, terminator handling, successive scans, role controls and unknown/archived codes.
- [x] U06 Verify Windows walkthrough and document emulated versus physical-scanner evidence.

Implementation checks on 2026-12-01: `npm run build` passed TypeScript and Vite; `cargo test --manifest-path src-tauri/Cargo.toml --offline` passed all 19 tests, including exact ambiguous collision, archived, and missing code resolution. An isolated debug no-bundle Tauri build used identifier `com.flowery.usability.d37cb3190018`, `FLOWERY_ALLOW_DEV_UNLICENSED=1`, no public-key environment value, and WebView2 CDP port 39611. Playwright verified simple and grouped creation with built-in photos and opening balances; exact barcode navigation/highlight without stock change; one-dialog stock/history panels with back navigation; unknown, archived, and deliberately seeded ambiguous codes without unintended mutation; cashier role controls; normal text search; Enter and Tab terminators; successive sales scans capped at available stock; synthetic repeat/composition guards; quantity-field isolation; restart persistence; and checkout confirmation remaining explicit. Evidence screenshots are retained under `C:\Users\oanas\AppData\Local\Temp\flowery-usability-d37cb3190018\`. This used keyboard-emulated scans only; physical hardware is unverified. The signed production license and x64/x86 installer gate remain unverified.

2026-12-01 scan review corrections: removed the prior typing-speed and minimum-character heuristic. The configured Enter/Tab terminator now starts exact resolution for any non-empty trimmed code; missing codes stay in the search field with a no-match message. Checkout tracks pending resolutions, blocks sale submission until they finish, and discards callbacks after deactivation, unmount, or token change. `npm run build` passed. A fresh isolated no-bundle debug build completed with profile identifier `com.flowery.scanreview.d1975c6b74e0`; the Windows control tool refused to open the executable, so the focused native scenarios (2-character code, delayed keypress, repeats, and pending scan during page change/checkout) remain unverified. No production data or installer was used.

Final review verification on 2026-12-01 completed the previously blocked native scenarios in a new isolated Windows profile. A two-character SKU and 250ms-per-character input resolved correctly. Holding an exclusive lock on the disposable SQLite database delayed actual resolver queries: checkout stayed disabled until resolution finished, three distinct queued scans added three units, and navigation discarded a pending result. A confirmed sale cleared the cart without a late scan restoring it. The test used real Tauri IPC and a debug-only profile; physical scanner compatibility and release installer verification remain pending.
