# Implementation Plan: Flowery v1

**Branch**: `001-flowery-v1` | **Date**: 2026-12-08 | **Spec**: [specs/001-flowery-v1/spec.md](file:///F:/flowry/specs/001-flowery-v1/spec.md)

**Input**: Feature specification from `/specs/001-flowery-v1/spec.md` and `.specify/memory/constitution.md` (v3.0.0).

## Summary

Flowery v1 is an offline, Arabic right-to-left (RTL) Windows desktop application for a single cosmetics shop with one shared sales device operated by an owner and multiple cashiers. The implementation builds on the existing Tauri 2 + Rust (`rusqlite`) + React 19 + TypeScript + Vite codebase by:

1. Consolidating the Rust crates into a single Cargo workspace (`app`, `protocol`, `issuer`, and `issuer-gui`).
2. Refactoring `src-tauri/src/` into cohesive domain modules with shared license, session, and role enforcement plus uniform error mapping.
3. Executing a forward-only SQLite migration that removes the `sales.shift_id` dependency (landed together with affected runtime/test SQL updates and migration/restart regression), retains legacy `shifts` history unless safe preservation is proven, preserves `backup_restore` support for existing versions, and safely adds `operator_id` foreign keys after verifying no orphan operator references exist.
4. Introducing a bounded, shared catalog model with legacy `catalog_list`/`catalog_create` retained during caller migration, switching checkout and inventory callers, and then verifying search parity before removing the unused flat endpoints.
5. Implementing confirmed v1 workflows: supplier purchase invoices with costs (`FR-003`), cash-only sales with atomic stock/money updates and `request_id` idempotency (`FR-004`), receipt lookup and optional 80 mm thermal printing (`FR-005`), full/partial returns and exchanges (`FR-006`), product-level audible expiry alerts (`FR-007`), and daily sales summary + gross profit reporting (`FR-008`), all in an offline Arabic RTL interface (`FR-009`).
6. Extracting frontend `settings/`, a shared scanner hook/control, and `ReceiptDialog` (preserving the stale-receipt fix), and removing unused Tailwind in favor of plain CSS using the approved Flowery design tokens (`Warm Atelier & Botanical Rose`).
7. Gating work that depends on unresolved `spec.md` Open Decisions until product confirmation, without guessing or assuming archived behaviors are approved.

## Technical Context

**Language/Version**: Rust (edition 2024, Tauri 2) + TypeScript ~6.0.3 / React 19.1.0 / Vite 8.0.16  
**Primary Dependencies**: `tauri` 2, `rusqlite` 0.40.2 (`bundled`, `backup`), `argon2` 0.6.0, `ed25519-dalek` 2.2 (via `flowery-license-protocol`), `serde` 1, `@tauri-apps/api` 2.12.4, `@tauri-apps/plugin-dialog` 2.8.4, `lucide-react` 1.57.0, `@fontsource-variable/cairo` 5.3.0. (Unused `tailwindcss` / `@tailwindcss/vite` scheduled for removal in implementation.)  
**Storage**: Local SQLite (`flowery.sqlite3`) with `STRICT` tables, `foreign_keys = ON`, `TransactionBehavior::Immediate`, forward-only `PRAGMA user_version` migrations, and integer minor units (`_minor` in EGP piasters).  
**Testing**: `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build` (`tsc --noEmit && vite build`) at every implementation commit.  
**Target Platform**: Windows desktop (single shared shop PC, offline-first). Hardware/OS version targets remain open in `spec.md`.  
**Project Type**: Desktop application (Tauri 2 Rust backend + React/Vite frontend) + supporting license protocol/issuer crates.  
**Performance Goals**: Instant keyboard-first checkout search/scan and atomic local commits; concrete volume/latency targets are gated on `spec.md` Open Decisions (typical/peak volume, catalog size, target PC hardware).  
**Constraints**: 100% offline routine operations; Arabic RTL (`dir="rtl"`); atomic money and stock invariants; `request_id` idempotency; immutable sale snapshots (`sale_lines`); no invented operator records or deleted history; no guessing on Open Decisions.  
**Scale/Scope**: Single shop, single sales device, owner + cashier accounts (`FR-001`–`FR-009`).

## Constitution Check

*GATE: Checked against `.specify/memory/constitution.md` (v3.0.0).*

| Principle | How Plan Complies | Gate Status |
| --- | --- | --- |
| I. Design for the shop floor | Single-device owner/cashier accounts (`FR-001`), clear stock/money visibility, settings grouped in `src/features/settings/` | PASS |
| II. Keep checkout fast and clear | Shared keyboard-first scanner hook/control, bounded catalog lookup, visible stock/due/change/errors, extracted `ReceiptDialog` | PASS |
| III. Choose the simplest complete workflow | Removes unused `shifts` dependency from routine sales; keeps optional 80 mm printing non-blocking; gates unresolved Open Decisions | PASS |
| IV. Use one coherent Arabic experience | Plain CSS using approved Flowery tokens (`Warm Atelier & Botanical Rose`), consistent Arabic RTL terminology (`البيع` for checkout) | PASS |
| V. Keep the shop working offline | Local SQLite with `Immediate` transactions, `request_id` idempotency, offline license verification, durable receipts | PASS |
| VI. Keep money and stock trustworthy | Integer minor units, atomic stock/money mutations, immutable `sale_lines` snapshots, safe operator FKs without deleting history or inventing operators, linked returns/exchanges | PASS |
| VII. Verify work the way the shop uses it | Real current-schema migration fixture tests, unit/integration tests per workflow, `cargo test` (`src-tauri` + `protocol`) + `pnpm build` per commit | PASS |

## Architecture & Design Decisions (Embedded)

### 1. Cargo Workspace Structure
Convert the root repository into a Cargo workspace (`Cargo.toml` at repo root) with four members:
- `src-tauri` (`flowery` — main desktop app)
- `crates/flowery-license-protocol` (`flowery-license-protocol` — Ed25519 token verification & shared protocol)
- `apps/license-issuer` (`flowery-license-issuer` — CLI/library issuer)
- `apps/license-issuer/gui/src-tauri` (`flowery-license-issuer-gui` — issuer desktop GUI)

**Decision on 4th member (`flowery-license-issuer-gui`)**: Include `apps/license-issuer/gui/src-tauri` as the 4th workspace member rather than leaving it standalone. It already depends on both `flowery-license-issuer` and `flowery-license-protocol` via relative paths; workspace membership unifies `Cargo.lock`, prevents dependency drift (`tauri`, `serde`, `flowery-license-protocol`), and allows `cargo test --workspace` to validate protocol/issuer compatibility in one graph. See Complexity Tracking below.

### 2. Backend Cohesive Domain Modules & Shared Enforcement
Refactor `src-tauri/src/` into cohesive domain modules with a shared enforcement and error layer:
- **Shared Guard & Error Mapping** (`src-tauri/src/services/guard.rs` or `error.rs`):
  - Centralize `require_license(app)`, `require_session(app, sessions, token)`, and `require_owner(app, sessions, token)` so individual modules do not duplicate license/auth checks.
  - Provide a unified `AppError` / serializable command error mapping (`license_required`, `unauthorized`, `owner_required`, `invalid_input`, `not_found`, `conflict`, etc.) preserving existing frontend error codes.
  - Preserve `services/licensing.rs` Ed25519 signature verification, device-ID binding, and expiry checks (`ensure_active`, `license_status`, `activate_license`).
- **Domain Modules**:
  - `licensing`: offline license activation, status, expiry enforcement.
  - `auth`: owner setup, cashier creation, login/logout, store identity (`store_settings`).
  - `catalog`: bounded shared catalog model (products, variants, SKU/barcode resolution, stock adjustments).
  - `purchases`: supplier records, supplier purchase invoices, purchase lines with `cost_minor`, atomic stock receipt (`FR-003`).
  - `checkout`: cash-only sales (`request_id` idempotency, atomic stock deduction, immutable `sale_lines` snapshots), receipt lookup, voids (`FR-004`, `FR-005`).
  - `returns`: full/partial cash returns and exchanges linked to original `sale_id`, capped at remaining eligible quantities, atomic cash + stock updates (`FR-006`).
  - `expiry`: product-level expiry date storage, near-expiry / expired classification, alert status queries (`FR-007`).
  - `reports`: daily sales summary (net of returns/voids) and gross profit report (`FR-008`).
  - `printing`: optional 80 mm thermal receipt formatting and Windows print dispatch (`FR-005`), decoupled from sale completion.
  - `backup`: SQLite online backup and restore (`backup_create`, `backup_restore`).

### 3. Bounded Shared Catalog Model (Staged)
Transition from the legacy flat `catalog_list` (`CatalogItem[]`) and `catalog_create` endpoints in `src-tauri/src/catalog.rs`, `src-tauri/src/main.rs`, and `src/features/catalog/api.ts` in three runnable stages:
1. **Bounded API first (legacy retained)**: Add/standardize bounded, paginated/filtered queries (`catalog_products`, `catalog_product_detail`, `catalog_resolve_code`, and bounded checkout variant search returning sellable variants with product name, variant label, price, and current stock) while retaining `catalog_list` and `catalog_create` so existing callers remain runnable.
2. **Switch callers**: Migrate `CatalogPage` (inventory) and `CheckoutPage` (checkout) to consume the bounded shared model and `useScannerInput`.
3. **Verify parity & remove unused endpoints**: Verify frontend search parity across both callers, confirm zero remaining references, and remove `catalog_list` and `catalog_create` from Tauri command handlers and frontend APIs.

### 4. Forward-Only SQLite Migration (`008_v1_schema.sql`)
Add a forward-only migration in `src-tauri/migrations/` (registered in `db.rs::MIGRATIONS`), landed together with all affected runtime/test SQL updates and migration/restart regression tests:
- **Remove `sales.shift_id` dependency & retain `shifts` history**:
  - Rebuild `sales` without `shift_id` (preserving `id`, `operator_id`, `request_id`, `total_minor`, `tender_minor`, `sold_at`), copying all existing rows intact, and update all affected runtime/test SQL (`checkout.rs`, `reports.rs` test fixtures) in the same runnable change.
  - Retain the legacy `shifts` table and its historical rows intact unless safe preservation is proven, alongside `sale_lines`, `sale_voids`, `stock_movements`, and historical receipts/reports.
- **Backup/Restore Version Compatibility**:
  - Update `services/backup.rs` (`backup_restore`) so existing supported backup `user_version`s continue to restore and migrate forward cleanly alongside v8+.
- **Safe `operator_id` Foreign Keys**:
  - Before recreating `sales`, `sale_voids`, and `stock_movements` with `REFERENCES operators(id)`, run an explicit SQLite integrity check in the migration for any `operator_id` values not present in `operators(id)` (including `sale_voids.operator_id` and `stock_movements.operator_id`).
  - **Strict rule**: Never invent dummy operator rows and never delete historical sales/voids/movements. If orphan `operator_id` values exist, abort the migration with a clear diagnostic error so the database can be inspected safely.
- **Confirmed Policy-Independent v1 Tables (forward-only)**:
  - `suppliers`, `purchase_invoices`, `purchase_invoice_lines` (`cost_minor`, `quantity`, `variant_id`, `request_id` idempotency).
  - Base `sale_returns`, `sale_return_lines`, `sale_exchanges` (referencing `sales(id)`, `operators(id)`, `request_id` idempotency, `refund_minor` / `net_cash_minor`).
  - Base product-level `expiry_date` (`FR-007`) without batch allocation at checkout.
  - *Defer open-policy-dependent schema* (such as return eligibility/restock policy fields, mixed-date expiry tracking, warning lead-time/repeat/acknowledgment config) and its dependent acceptance checks to their respective gated tasks (`T022`, `T026`).
- **Migration & Restart Regression Testing**:
  - Add a Rust test in `src-tauri` using a real current-schema (v7) SQLite fixture populated with `shifts`, `sales`, `sale_lines`, `sale_voids`, `stock_movements`, and `operators` to verify that `db::migrate` and app-restart reopening preserve all `shifts`, receipts, stock balances, voids, and reports, preserve `backup_restore` compatibility for supported versions, and reject orphan `operator_id` rows without inventing or deleting data.

### 5. Frontend Architecture & Plain CSS
- **`src/features/settings/`**: Extract `StoreSettings`, `StoreIdentitySetting`, `SettingsDisclosure`, theme/zoom preferences, and future printer/expiry configuration out of `src/app/App.tsx`.
- **Shared Scanner Control/Hook** (`src/shared/scanner/`): Extract a reusable `useScannerInput` hook and scanner input component handling `Enter`/`Tab` terminators, race-condition generation guards, and keyboard focus, while preserving distinct scan actions in `CheckoutPage` (add/increment cart line) and `CatalogPage` (resolve/select product).
- **Extracted `ReceiptDialog` & Stale-Receipt Fix** (`src/features/checkout/ReceiptDialog.tsx`): Move receipt lookup, display, print trigger, void/return actions into a dedicated component. Preserve and test the stale-receipt fix: clearing `receipt` state on lookup start/failure so a failed lookup never leaves a prior receipt or its actions on screen (Spec Scenario 2.5).
- **Plain CSS & Tailwind Removal**: Migrate any remaining utility classes (if any) to plain CSS in `src/styles.css` using the approved `Warm Atelier & Botanical Rose` token set and `previews/checkout-combined.html` styling, then remove `tailwindcss` and `@tailwindcss/vite` from `package.json`, `vite.config.ts`, and `src/styles.css` during implementation.

### 6. Open Decisions & Gating Policy
The following `spec.md` Open Decisions remain unresolved and MUST NOT be guessed. Only the tasks directly depending on them (including open-policy-dependent schema and dependent acceptance) are gated; independent Windows offline checks can run on the available baseline before target qualification:
1. **Volume, catalog size, Windows version & PC hardware**: Gates target-hardware/volume qualification and latency benchmarking (`T029`), while independent Windows offline checks run on the available baseline (`T028`).
2. **Barcode coverage & shared variant codes**: Gates final barcode-collision/disambiguation rules (`FR-002`).
3. **Thermal printer model & connection**: Gates physical 80 mm hardware print verification (`FR-005`).
4. **Expiry date handling (mixed dates per product), warning lead time, sound repeat/ack**: Gates final alert policy constants and acknowledgment UX (`FR-007`).
5. **Return/exchange permissions, eligibility window, and restock rules**: Gates final role/eligibility enforcement and restock toggle (`FR-006`).
6. **Cost basis on price changes & profit treatment of returns/exchanges**: Gates final multi-cost profit calculation formula (`FR-008`).
7. **Reporting day date boundary**: Gates final day-cutoff boundary in daily summary (`FR-008`).
8. **Backup/restore, offline activation, local updates in v1 release scope**: Gates release-packaging acceptance criteria.

## Project Structure

### Documentation (this feature)

```text
specs/001-flowery-v1/
├── spec.md              # Approved v1 feature specification
├── plan.md              # This implementation plan (self-contained)
└── tasks.md             # Dependency-ordered implementation tasks
```

*(Per authoring scope, no separate `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, or `checklists/` files are generated.)*

### Source Code (repository root)

```text
Cargo.toml                             # Root Cargo workspace (to be added in implementation)
package.json                           # Frontend dependencies (Tailwind removal in implementation)
vite.config.ts                         # Vite config (remove @tailwindcss/vite in implementation)
previews/
└── checkout-combined.html             # Finalized Arabic RTL checkout preview ("البيع")

crates/
└── flowery-license-protocol/          # Workspace member: Ed25519 license verification

apps/
└── license-issuer/                    # Workspace member: License issuer CLI/lib
    └── gui/src-tauri/                 # Workspace member (4th): License issuer GUI

src-tauri/                             # Workspace member: Main Flowery Tauri 2 backend
├── migrations/
│   ├── 0001_catalog.sql .. 007_store_identity.sql
│   └── 008_v1_schema.sql              # Forward-only migration (remove shift_id, safe operator FKs, v1 tables)
└── src/
    ├── main.rs                        # Tauri command registration
    ├── db.rs                          # SQLite connection & migration runner
    ├── catalog.rs                     # Bounded shared catalog module
    └── services/
        ├── mod.rs
        ├── guard.rs                   # Shared license, session, role, and error mapping
        ├── licensing.rs               # License verification & expiry
        ├── auth.rs                    # Owner/cashier auth & store settings
        ├── purchases.rs               # Supplier purchase invoices & costs
        ├── checkout.rs                # Direct cash sales, receipts, voids
        ├── returns.rs                 # Full/partial returns & exchanges
        ├── expiry.rs                  # Product-level expiry monitoring
        ├── reports.rs                 # Daily sales summary & gross profit
        ├── printing.rs                # Optional 80 mm thermal printing
        └── backup.rs                  # Backup & restore

src/                                   # React 19 + TypeScript frontend
├── styles.css                         # Plain CSS with Flowery Warm Atelier tokens
├── app/App.tsx                        # Root shell & navigation
├── shared/
│   ├── format.ts                      # Arabic/EGP minor-unit & date formatting
│   └── scanner/                       # Shared scanner hook & input component
└── features/
    ├── auth/                          # Owner setup, login, cashier management
    ├── licensing/                     # License gate UI
    ├── settings/                      # Extracted settings pages (identity, theme/zoom, reports, backup, license)
    ├── catalog/                       # Bounded catalog, variant editor, purchases, expiry
    ├── checkout/                      # Cash checkout, shared scanner, ReceiptDialog, returns/exchanges
    └── administration/                # Daily sales & profit reports, backup UI
```

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| 4th Cargo workspace member (`apps/license-issuer/gui/src-tauri`) | `flowery-license-issuer-gui` already depends on `flowery-license-issuer` and `flowery-license-protocol` via relative paths; including it in the root workspace ensures a single `Cargo.lock`, consistent `tauri`/`serde`/protocol versions, and unified `cargo test --workspace` validation. | Leaving it outside the workspace creates a separate `Cargo.lock` and risks silent version/API skew against `flowery-license-protocol`. |
