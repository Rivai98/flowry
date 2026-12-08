# Validation · Product and variant catalog (T001 Baseline & Gap Assessment)

**Feature** `003-inventory/product-scope` · **Task** `T001` · **Date** `2026-12-03` · **Status** Baseline & gap assessment complete (no app edits)

[Specification](spec.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Shared contracts](../../operations-contracts.md) · [Handoff](../../operations-index.md)

## 1. Execution Scope & Environment Notes

- **Ownership**: `T001` only (`specs/003-inventory/product-scope/validation.md`). No application, migration, or `002-sales` files were modified.
- **Build & test execution in this worktree**:
  - `cargo test --manifest-path src-tauri/Cargo.toml` could not link in the sandboxed environment (`linker link.exe not found`).
  - `pnpm build` could not run in the sandboxed environment (`node_modules` not populated in worktree and offline sandbox blocks registry fetches; `tsc` not found).
  - Accordingly, all code findings below are **verified-by-source** from the committed files; runtime execution of `T003`, `T005`, `T006`, and native Windows walkthroughs remain **untested** on this branch.

## 2. Verified-by-Source Baseline

### 2.1 Migrations & Persistence (`src-tauri/src/db.rs`, `src-tauri/migrations/`, `src-tauri/src/services/backup.rs`)

- **Schema migrations** (`src-tauri/src/db.rs`): `MIGRATIONS` applies `0001_catalog.sql` through `007_store_identity.sql` inside an `Immediate` transaction and updates `PRAGMA user_version`.
  - `0001_catalog.sql`: `products`, `product_variants` (`sku TEXT NOT NULL COLLATE NOCASE UNIQUE`, `barcode TEXT UNIQUE`, `price_minor`, `stock_quantity`, `reorder_level`), `stock_movements` (`kind IN ('receipt', 'adjustment', 'sale', 'void')`, `quantity_delta <> 0`).
  - `004_catalog_archive.sql`: adds `product_variants.archived` (`0` or `1`, default `0`).
  - `005_catalog_images.sql`: adds `product_variants.image_type` and `image_data`.
  - `006_grouped_products.sql`: adds `products.image_type`, `products.image_data`, `sku_allocation (id=1, next_value=1)`, and `catalog_requests (request_id PRIMARY KEY, operator_id, product_id, result_variant_id, request_hash)`.
- **Backup & restore migration** (`src-tauri/src/services/backup.rs`): `open_candidate` copies the backup to a temp file, runs `db::migrate`, and validates `user_version`, `sqlite_schema`, `integrity_check`, and `foreign_key_check` before `replace_with_recovery` saves a pre-restore snapshot.

### 2.2 T002 Audit — Grouped Create, Identifiers & Ledger (`src-tauri/src/catalog.rs`)

- **Atomic grouped create & idempotency** (`catalog_create_product`, `create_product`):
  - Owner-only (`authorize_owner`) and license-checked (`ensure_active`).
  - Runs in `TransactionBehavior::Immediate`.
  - Uses `catalog_requests` (`replay_request` / `save_request`) with SHA-256 `product_request_hash`: identical `request_id` + `operator_id` + payload replays `ProductDetail`; changed payload or different operator returns `CatalogError::RequestConflict`.
  - Validates `name` (non-empty, `<= 120` chars), `brand` (`<= 120`), `variants` (`1..=100`), product image, and each variant (`label <= 120`, `barcode <= 64`, `price_minor`, `reorder_level`, `opening_quantity` in `0..=999_999_999`, variant image).
  - If `opening_quantity.unwrap_or(0) > 0`, `insert_variant` updates `stock_quantity` and inserts a `'receipt'` row into `stock_movements` (`note = 'Opening stock'`, `operator_id`) in the same transaction.
- **SKU & barcode allocation** (`allocate_sku`, `identifier_used`, `suggest_skus`):
  - `sku_generated == true`: accepts unused valid `FLOW-NNNNNN` (bumping `sku_allocation.next_value`) or allocates the next unused `FLOW-NNNNNN`.
  - `sku_generated == false`: requires `valid_identifier` (`1..=64` chars) and `!identifier_used` across both `sku` and `barcode` (`COLLATE NOCASE`), returning `CatalogError::DuplicateIdentifier` on collision.
  - Barcode is trimmed and stored as `NULLIF(?4, '')`, checked via `identifier_used` before insert.
- **Add variant & product photo** (`catalog_add_variant`, `catalog_product_update_image`):
  - `catalog_add_variant` reuses `catalog_requests` idempotency and `insert_variant` validation/ledger rules against an existing `product_id`.
- **Unit tests present in `src-tauri/src/catalog.rs`**:
  - `inventory_balance_and_ledger_commit_together`
  - `product_variant_optional_images_validation_and_lifecycle`
  - `grouped_create_retries_once_and_conflicts_on_changed_payload`
  - `grouped_create_rolls_back_everything_when_opening_movement_fails`
  - `generated_sku_collision_allocates_next_but_manual_collision_fails`
  - `bounded_product_reads_search_and_add_variant_preserve_parent_identity`
  - `exact_code_resolution_rejects_cross_field_collision_and_reports_archived_or_missing`
  - `product_image_update_preserves_product_and_variant_ids_and_rejects_remote_data`
  - `version_five_migration_adds_product_photos_and_sku_allocation_without_changing_ids`
  - `concurrent_generated_sku_saves_allocate_distinct_codes`

### 2.3 T004 Audit — Catalog UI & Bounded Images (`src/features/catalog/`)

- **Lightweight product grid & on-demand details** (`CatalogPage.tsx`, `api.ts`):
  - `catalogApi.products` (`catalog_products`) fetches bounded pages (`limit = 50`, backend max `100`) of `ProductSummary` with only product-level `image_type`/`image_data`.
  - Simple products (`variantCount === 1`) display `simplePriceMinor` and `simpleStockQuantity` on the card.
  - Opening a card loads `ProductDetail` via `catalogApi.productDetail` (`catalog_product_detail`), rendering `الدرجات والأحجام` with `variant.imageType ?? product.imageType` fallback, low-stock indicator (`!variant.archived && variant.stockQuantity <= variant.reorderLevel`), and archived badge.
- **Images** (`CatalogImages.tsx`, `ProductEditor.tsx`, `CatalogOperations.tsx`):
  - Supports 6 built-in cosmetic sprites (`lipstick`, `nail_polish`, `perfume`, `mascara`, `cream`, `serum`), local JPEG/PNG/WebP uploads resized in-browser to `<= 256px` WebP (`<= 70_000` chars), and neutral `Sparkles` placeholder.
  - Variant editors allow setting an override or clearing back to the product photo (`استخدام صورة المنتج`).
- **Role separation**: `isOwner` gates create, add variant, product photo edit, variant edit, stock receipt, stock adjustment, movement history, and `عرض المنتجات المؤرشفة`. Cashiers see active products/variants and can search/scan.

### 2.4 Stable Scanner Lookup Interface (`catalog_resolve_code`, `ExactCodeResolution`)

- **Published contract** (`src-tauri/src/catalog.rs:306-321, 680-702`, `src/features/catalog/api.ts:35-39, 101-102`):
  - Command: `catalog_resolve_code(token, code)` -> `ExactCodeResolution { status: "found" | "archived" | "missing" | "ambiguous", productId: number | null, item: CatalogItem | null }`.
  - Trims outer whitespace, rejects empty or `> 64` chars with `CatalogError::InvalidInput`, matches `v.sku = ?1 COLLATE NOCASE OR v.barcode = ?1 COLLATE NOCASE` (`LIMIT 2`).
  - Consumed by both `CatalogPage.tsx` (highlights matched variant in `ProductDetailsDialog`) and `CheckoutPage.tsx` (adds 1 unit to cart up to `stockQuantity`), with `Enter` (default) or `Tab` terminator, `repeat`/`isComposing` guards, and `scanGeneration` stale-response protection.

## 3. Untested Items & Test Gaps

1. **No compiled/executed test run on this branch**: `cargo test` and `pnpm build` were blocked by sandbox toolchain/offline dependencies; `T003`, `T005`, and `T006` remain unexecuted.
2. **No automated frontend tests**: `src/features/catalog/` has no Vitest/RTL or Playwright tests covering `ProductEditor`, `CatalogPage`, `CatalogOperations`, or `CatalogImages`.
3. **Missing Rust unit/integration tests**:
   - `stock_history` command pagination (`before_id`) and operator attribution on `opening_stock` (`'receipt'`) vs `sale`/`void`.
   - `backup_restore` end-to-end with a v5/v6 database containing products, variant overrides, and `stock_movements`.
   - `catalog_resolve_code` edge cases: leading-zero barcodes, whitespace-only/control-character payloads, `> 64`-char payloads, and `sku == barcode` on the same variant.
4. **Native Windows & hardware gates**:
   - Offline Windows walkthrough (`quickstart.md` US1 & US2) on the grouped-product codebase.
   - Physical USB 2D HID scanner hardware qualification (`006` dependency).
   - Low-end Windows PC performance qualification and x64/x86 release installer gates.

## 4. Policy Decisions Required

1. **Low-end Windows PC profile & thresholds** (`003` product-scope `spec.md`): Confirm target hardware baseline and acceptable latency for product grid, search, and detail opening.
2. **Scanner code normalization & limits** (`operations-contracts.md`, `006` `spec.md`):
   - Confirm whether `COLLATE NOCASE` for both `sku` and `barcode` (vs case-sensitive `barcode`) is the intended long-term rule (noting `0001_catalog.sql` defines `barcode TEXT UNIQUE` without `COLLATE NOCASE`).
   - Confirm max code length/byte limit (`64` chars currently) and whether invalid/control-character scans should return `ExactCodeResolution { status: "invalid" }` or `CatalogError::InvalidInput`.
3. **Archived variant stock movements**: Confirm whether `stock_receive` and `stock_adjust` must be rejected in Rust when `current.archived == true` (matching `api.ts` `itemArchived` message and UI button hiding).
4. **QR payload format & hardware model** (`006` `spec.md`): Confirm target USB scanner model, Windows keyboard layout, suffix (`Enter`/`Tab`), and whether plain SKU/barcode text only is sufficient.
5. **Post-create variant/product editing** (deferred): Confirm keeping `label`, `sku`, `barcode`, `reorder_level`, and product `name`/`brand` immutable after creation in this slice.

## 5. Smallest Implementation Work Left

### 5.1 Catalog Lane (`003-product-scope` — `src/features/catalog/`, `src-tauri/src/catalog.rs`)

1. **Fix controlled price input in `ProductEditor.tsx`** (`src/features/catalog/ProductEditor.tsx:126-129`): Replace `value={variant.priceMinor ? (variant.priceMinor / 100).toFixed(2) : ""}` with a raw string draft (or `defaultValue` pattern like `CatalogOperations.tsx`) so typing decimals (e.g. `125.50`) does not reformat mid-entry.
2. **Enforce control-character & self-collision checks in `catalog.rs`**:
   - Reject ASCII control characters in `resolve_code` (and `valid_identifier`), and surface an Arabic notice in `CatalogPage.tsx` when a scan exceeds 64 chars or contains invalid characters instead of returning silently.
   - Prevent a single variant from setting `sku` equal to its own `barcode` (`COLLATE NOCASE`) in `insert_variant`.
   - Trim `barcode` in `product_request_hash` and `variant_request_hash` to match `insert_variant`.
3. **Align archived stock-movement guard in `move_stock`** (`src-tauri/src/catalog.rs:1086-1130`): Reject `stock_receive` / `stock_adjust` on archived variants if policy confirms `itemArchived` enforcement in Rust.
4. **Fix active-product pagination filter** (`src-tauri/src/catalog.rs:589-614`, `CatalogPage.tsx:78`): Filter out products with `activeVariantCount == 0` in SQL when `!include_archived` (`HAVING SUM(CASE WHEN v.archived = 0 THEN 1 ELSE 0 END) > 0`) so `hasMore` pagination is accurate.

### 5.2 Out-of-Scope / Downstream Lanes (Do Not Edit in `003`)

- **`002-sales` / `007-cashier`**: `src/features/checkout/CheckoutPage.tsx` and `src-tauri/src/services/checkout.rs` remain owned by the `002` lane until released.
- **`006-scanner`**: Extracting the duplicated `Enter`/`Tab` keyboard-wedge listener from `CatalogPage.tsx` and `CheckoutPage.tsx` into `src/features/scanner/` belongs to `006-scanner` after `003` and `002` release their paths.

## 6. T003 and T005 execution evidence · 2026-12-03

Commit `0161bf3a55c5f5e2aef29399ef66e5cbe497b44e` on Windows `10.0.26200` x64. This run updates the execution status recorded in the T001 baseline above. Both walkthroughs remain open.

- **Rust.** Initialized MSVC x64 via `H:/Kontrol-Local-Dev/BuildTools/VC/Auxiliary/Build/vcvars64.bat` (VS 2022 17.14.42). Ran `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml catalog::tests::` (10 passed, 0 failed) and the same command with filter `prior_v4_backup_migrates_and_restores_successfully` (1 passed, 0 failed). Tests used in-memory SQLite or disposable files.
- **Frontend.** `pnpm install --offline --frozen-lockfile --ignore-scripts` and `pnpm build` passed. Headless Chrome 158.0.8127.107 used a temporary profile and a loopback-only Vite fixture mounting the catalog with mocked Tauri IPC. The fixture exercised frontend behavior with synthetic data.

### T003 · Grouped creation and legacy references

- Rust created two variants with five opening units and two movements. Identical replay returned the same product and changed payload returned a request conflict. An injected opening-ledger failure left zero products, variants and request records. A colliding manual SKU returned `DuplicateIdentifier`.
- The browser blocked an opening count of `-1` before IPC and displayed the Arabic duplicate-barcode notice for a mocked rejection. A corrected retry used a new request ID and sent two variants at 12,550 minor units each, with barcodes `00123` and `00124` and opening quantities 2 and 3.
- The v5 migration test retained product ID 41 and variant ID 73. The v4 file restore migrated the catalog, retained its seeded product and SKU, and left a recovery snapshot. Those fixtures contain no linked receipt and stock history assertions.
- **Remaining.** In a licensed offline Windows walkthrough on a disposable shop copy, seed a receipt and stock movements linked to an existing variant. Verify those links after upgrade. Submit duplicate SKU, duplicate barcode and negative-count requests through native IPC and compare database rows before and after each failed request. Fix the price draft and retest typing the full decimal price character by character. The browser reproduced the field rewriting the first digit `1` to `1.00`. The grouped payload check used a whole-field decimal value.

### T005 · Photos, stock, and cashier access

- Rust verified a receipt of +5 and an adjustment of −2, leaving balance 3 with two ledger rows after insufficient-stock and injected ledger-write failures. It verified archived barcode search filtering, and a product image update preserved variant IDs.
- The browser confirmed a cashier search sent the expected token and query with archived inclusion disabled, opened the matching product, and rendered the inherited lipstick image and the cream override. The owner header controls were absent for the cashier.
- **Remaining.** Reopen a disposable native database after saving a main photo and variant override, then verify both photos. Exercise receive, adjust, archive and reactivate through the owner UI. Call the native mutation commands with a cashier token and verify denials. Use a fixture with an existing sale, void, and receipt to confirm history and receipt facts survive catalog changes. Coordinate that fixture with the Spec 002 lane.

## 7. ProductEditor decimal input verification

- `pnpm exec tsc --noEmit` and the Vite production build passed. Build output went to a temporary directory.
- An isolated headless Chrome fixture mounted ProductEditor with mocked Tauri IPC. Sequential input preserved `1`, `12`, `12.`, `12.5`, and `12.50`. Submitting with `12.` or an empty required price sent no mutation. A third fractional digit was rejected.
- Grouped creation sent two variants with independent prices of 1250 and 5 minor units, retained their labels and generated SKUs, and preserved the second price when variants were toggled off and back on. Adding a variant to an existing product sent its product ID and a zero price as integer minor units. The captured mutation payloads excluded the price draft.
- The decimal typing retest in T003 is complete. The native Windows walkthrough remains open.
