# Tasks: Flowery v1

**Input**: Design documents from `/specs/001-flowery-v1/` (`plan.md`, `spec.md`, `.specify/memory/constitution.md`)

**Per-Commit Validation Gate**: Every implementation commit MUST run and pass:
1. `cargo test` in `src-tauri`
2. `cargo test` in `crates/flowery-license-protocol`
3. `pnpm build` (`tsc --noEmit && vite build`)

*(No implementation tests are run during this authoring-only phase; only document and preview checks apply now.)*

---

## Phase 1: Setup & Cargo Workspace Restructure

**Purpose**: Establish the unified Cargo workspace and clean CSS foundation before domain refactoring.

- [x] T001 Create root Cargo workspace in `Cargo.toml` including `src-tauri`, `crates/flowery-license-protocol`, `apps/license-issuer`, and `apps/license-issuer/gui/src-tauri` [FR-001, FR-009]. **Outcome:** Single workspace `Cargo.toml` and unified `Cargo.lock` resolving all 4 members without version skew. **Validation:** Run `cargo test` in `src-tauri`, `cargo test` in `crates/flowery-license-protocol`, `cargo check --workspace`, and `pnpm build`.
- [x] T002 [P] Audit `src/styles.css`, `vite.config.ts`, and `package.json` for unused Tailwind CSS utilities and prepare plain-CSS token alignment with `previews/checkout-combined.html` [FR-009]. **Outcome:** Confirmed list of any Tailwind classes to replace with plain CSS using `Warm Atelier & Botanical Rose` tokens before removing `@tailwindcss/vite` and `tailwindcss`. **Validation:** `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.

**Checkpoint 1**: Cargo workspace compiles cleanly and CSS migration inventory is ready.

---

## Phase 2: Foundational Backend, Migration & Frontend Architecture

**Purpose**: Core infrastructure that MUST complete before user story implementation.

### Backend Domain Modules & Shared Enforcement

- [x] T003 Create shared license/session/role guard and unified error mapping in `src-tauri/src/services/guard.rs` and `src-tauri/src/services/mod.rs` [FR-001, FR-004, FR-009]. **Outcome:** Centralized `require_license`, `require_session`, `require_owner`, and consistent serializable error variants (`license_required`, `unauthorized`, `owner_required`, `invalid_input`, `not_found`, `conflict`) while preserving `services/licensing.rs` Ed25519 signature and expiry checks. **Validation:** Unit tests in `src-tauri/src/services/guard.rs` verifying expired/missing license and role rejection, `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, and `pnpm build`.
- [x] T004 Refactor `src-tauri/src/services/auth.rs`, `checkout.rs`, `reports.rs`, and `backup.rs` to use `services/guard.rs` instead of duplicated license/session checks [FR-001, FR-004, FR-008, FR-009]. **Outcome:** Cohesive domain modules with identical external error codes and preserved existing unit tests. **Validation:** All existing tests pass via `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.

### Forward-Only SQLite Migration, Shift Removal & Real-Schema Regression

- [x] T005 Author forward-only policy-independent migration `src-tauri/migrations/008_v1_schema.sql` (registered in `src-tauri/src/db.rs`) **together with** updating all affected runtime/test SQL consuming `sales.shift_id` (`src-tauri/src/services/checkout.rs` and `src-tauri/src/services/reports.rs` test fixtures) and `src-tauri/src/services/backup.rs` supported `user_version` compatibility [FR-001, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008]. **Outcome:** Rebuilds `sales` without `shift_id` while **retaining legacy `shifts` history** (unless safe preservation is proven) and preserving all `sale_lines`, `sale_voids`, `stock_movements`, receipts, and reports; checks for orphan `operator_id` rows across `sales`, `sale_voids`, and `stock_movements` without inventing operators or deleting history, then adds `REFERENCES operators(id)`; adds confirmed policy-independent schema (`suppliers`, `purchase_invoices`, `purchase_invoice_lines`, base `sale_returns`/`sale_return_lines`/`sale_exchanges`, and base product-level `expiry_date`) while deferring open-policy-dependent schema to gated tasks (`T022`, `T026`); preserves `backup_restore` compatibility for existing supported backup versions. **Validation:** Migration and updated runtime SQL compile and pass `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [x] T006 Add real current-schema (v7) SQLite migration, app-restart persistence, orphan-operator abort, and `backup_restore` supported-version regression tests in `src-tauri/src/db.rs` and `src-tauri/src/services/backup.rs` (landed with `T005` so shift removal, runtime SQL, and migration/restart regression form one runnable state) [FR-001, FR-004, FR-005, FR-008]. **Outcome:** Fixture populated with legacy `shifts`, `sales`, `sale_lines`, `sale_voids`, `stock_movements`, and `operators` verifies zero data loss on `shifts`, receipts, stock balances, voids, and reports across migration and simulated app restart, verifies `backup_restore` on existing supported versions, and verifies migration aborts safely on orphan `operator_id` without inventing operators or deleting rows. **Validation:** `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.

### Bounded Shared Catalog Model (Staged)

- [x] T007 Add bounded shared catalog query API in `src-tauri/src/catalog.rs`, `src-tauri/src/main.rs`, and `src/features/catalog/api.ts` **while retaining** legacy `catalog_list` and `catalog_create` until all callers switch [FR-002, FR-004, FR-009]. **Outcome:** Bounded paginated/filtered variant and product queries (`catalog_products`, `catalog_product_detail`, `catalog_resolve_code`, and bounded sellable-variant lookup for checkout) available alongside existing `catalog_list`/`catalog_create` so `CatalogPage` and `CheckoutPage` remain runnable. **Validation:** Rust unit tests for bounded search/pagination and exact code resolution, `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.

### Frontend Structural Extractions

- [x] T008 [P] Extract settings domain from `src/app/App.tsx` into `src/features/settings/` (`StoreSettings.tsx`, `StoreIdentitySetting.tsx`, `DisplayPreferences.tsx`) [FR-001, FR-008, FR-009]. **Outcome:** Clean `App.tsx` shell delegating store identity, theme/zoom, reports, cashier accounts, backup, and license renewal to `src/features/settings/`. **Validation:** `pnpm build` passes with zero TypeScript errors; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [x] T009 [P] Extract shared keyboard/barcode scanner hook and input control into `src/shared/scanner/useScannerInput.ts` and `src/shared/scanner/ScannerInput.tsx` [FR-002, FR-004, FR-009]. **Outcome:** Shared `Enter`/`Tab` terminator handling, generation-based race guard, and focus management, preserving distinct scan callbacks for `CheckoutPage` (add/increment cart) and `CatalogPage` (select/open product). **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [x] T010 [P] Extract `src/features/checkout/ReceiptDialog.tsx` from `src/features/checkout/CheckoutPage.tsx` preserving and verifying the stale-receipt fix [FR-004, FR-005, FR-006, FR-009]. **Outcome:** Dedicated receipt lookup/display/print/void dialog that clears any prior `receipt` state on lookup start or failure (Spec Scenario 2.5). **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.

**Checkpoint 2**: Foundation ready — shared guards, forward-only policy-independent v8 schema + runtime shift-free SQL + restart/backup-restore regression, bounded catalog API (with legacy retained), and extracted frontend modules are in place.

---

## Phase 3: User Story 1 — Prepare the shop and receive stock

**Goal**: Owner manages owner/cashier accounts, sellable product variants, and supplier purchase invoices with costs that atomically increment stock (`FR-001`, `FR-002`, `FR-003`, `FR-009`).

**Independent Test**: Create two variants of one product, set prices, receive 5 units of one variant on a supplier invoice with cost, sign in as a second cashier, and verify stock balance and operator attribution.

- [x] T011 [US1] Implement `src-tauri/src/services/purchases.rs` and register commands in `src-tauri/src/main.rs` for suppliers, purchase invoices, and `request_id`-idempotent stock receipts with `cost_minor` [FR-001, FR-003]. **Outcome:** Atomic `Immediate` transaction recording supplier, invoice reference, variant, quantity, `cost_minor`, `operator_id`, and `stock_movements` (`kind = 'receipt'`) exactly once per `request_id`. **Validation:** Rust integration tests for single receipt, duplicate `request_id` idempotency, and variant isolation; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T012 [US1] Build supplier purchase invoice UI and API client in `src/features/catalog/purchasesApi.ts` and `src/features/catalog/PurchaseInvoiceModal.tsx`, wired into `src/features/catalog/CatalogPage.tsx` [FR-002, FR-003, FR-009]. **Outcome:** Owner can select/create supplier, enter invoice lines with variant, quantity, and purchase cost in EGP, and submit in Arabic RTL. **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T013 [US1] Switch `src/features/catalog/CatalogPage.tsx` (inventory) to `useScannerInput` and the bounded shared catalog API, keeping search parity, multi-cashier switching, and owner-only guards intact [FR-001, FR-002, FR-009]. **Outcome:** Keyboard-first product/variant lookup and editing via bounded catalog endpoints without calling `catalog_list` or `catalog_create`. **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T014 [US1] **[GATED: Open Decision — barcode coverage & shared variant codes]** Finalize barcode collision/disambiguation handling in `src-tauri/src/catalog.rs` and `src/shared/scanner/` once shop confirms whether variants share barcodes [FR-002, FR-009]. **Outcome:** Deterministic scan resolution or variant picker when multiple variants share a code. **Validation:** Rust unit tests for unique vs shared barcode resolution; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.

**Checkpoint 3**: User Story 1 complete and independently testable.

---

## Phase 4: User Story 2 — Take cash and issue a receipt

**Goal**: Cashier completes cash-only sales directly (no shift required), receives durable immutable receipts with `request_id` idempotency, looks up receipts safely, and optionally prints to an 80 mm thermal printer (`FR-004`, `FR-005`, `FR-009`).

**Independent Test**: Sell 1 of 4 units at EGP 12.50 with EGP 20.00 cash; verify EGP 7.50 change, 3 remaining stock, duplicate-submission idempotency, offline restart retrieval, failed lookup clearing prior receipt, and non-blocking print when printer is unavailable.

- [ ] T015 [US2] Complete and verify shift-free `src-tauri/src/services/checkout.rs` cash sale invariants (`operator_id` attribution, `request_id` idempotency, conflict handling, atomic stock deduction, and immutable `sale_lines` snapshots) [FR-001, FR-004, FR-005]. **Outcome:** `checkout_complete_sale`, `checkout_receipt`, and `checkout_void_sale` verified for all cash-only sale, void, and receipt-immutability invariants. **Validation:** Rust unit/integration tests for insufficient stock, insufficient tender, duplicate `request_id`, request conflict, and post-catalog-edit receipt immutability; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T016 [US2] Switch `src/features/checkout/CheckoutPage.tsx` and `src/features/checkout/ReceiptDialog.tsx` to the bounded catalog API, `useScannerInput`, and Arabic RTL title `البيع` matching `previews/checkout-combined.html` [FR-002, FR-004, FR-005, FR-009]. **Outcome:** Fast keyboard-first cash checkout with visible stock, due, change, error states, and stale-receipt-free lookup without calling `catalog_list`. **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T017 [US2] Verify frontend search parity across `CatalogPage` and `CheckoutPage`, then remove unused flat `catalog_list` and `catalog_create` endpoints from `src-tauri/src/catalog.rs`, `src-tauri/src/main.rs`, and `src/features/catalog/api.ts` [FR-002, FR-004, FR-009]. **Outcome:** Confirmed zero remaining callers of `catalog_list`/`catalog_create`, verified bounded search parity (empty query, partial Arabic/SKU/barcode match, bounds), and removed dead flat list/create endpoints cleanly. **Validation:** `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T018 [US2] Implement `src-tauri/src/services/printing.rs` and printer settings in `src/features/settings/` for 80 mm Arabic thermal receipt formatting and non-blocking print dispatch [FR-005, FR-009]. **Outcome:** Saved receipt prints reference, line items, quantities, and totals to configured 80 mm printer; printer unavailability never rolls back or blocks a completed sale. **Validation:** Unit tests for 80 mm receipt formatting and unavailable-printer graceful error; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T019 [US2] **[GATED: Open Decision — thermal printer model & connection]** Verify physical 80 mm thermal printing against the shop's confirmed printer model and Windows driver/port [FR-005]. **Outcome:** Confirmed hardware print output matching saved receipt reference, quantities, and totals (SC-005). **Validation:** Hardware print check on target Windows printer + `cargo test` (`src-tauri`, `crates/flowery-license-protocol`) + `pnpm build`.

**Checkpoint 4**: User Story 2 complete and independently testable; unused flat `catalog_list`/`catalog_create` endpoints removed after caller migration and search parity verification.

---

## Phase 5: User Story 3 — Return or exchange items

**Goal**: Shop looks up an original sale and records full returns, partial returns, or exchanges with atomic stock and cash-difference updates capped at eligible quantities (`FR-006`, `FR-001`, `FR-009`).

**Independent Test**: From a sale of 2 units at EGP 50.00, return 1 unit (EGP 50.00 refund, 1 unit still eligible), exchange an eligible EGP 50.00 return for EGP 65.00 (EGP 15.00 due) and for EGP 40.00 (EGP 10.00 refund), and verify over-return refusal.

- [ ] T020 [US3] Implement `src-tauri/src/services/returns.rs` and register commands in `src-tauri/src/main.rs` for full/partial cash returns and exchanges linked to `sales(id)` with `request_id` idempotency and `operator_id` attribution [FR-001, FR-006]. **Outcome:** Atomic `Immediate` transactions capping returned quantities at sold-minus-returned eligible units, recording `sale_returns`/`sale_return_lines`/`sale_exchanges`, incoming/outgoing `stock_movements`, and cash refund or net difference. **Validation:** Rust integration tests for partial return, full return, over-return refusal, exchange with cash due in both directions, and out-of-stock replacement rollback; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T021 [US3] Add return and exchange workflow UI in `src/features/checkout/ReturnExchangeModal.tsx` and wire into `src/features/checkout/ReceiptDialog.tsx` and `src/features/checkout/api.ts` [FR-006, FR-009]. **Outcome:** Operator can select eligible quantities from a looked-up receipt, optionally pick a replacement variant for exchange, see exact refund or cash due, and complete atomically in Arabic RTL. **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T022 [US3] **[GATED: Open Decision — return/exchange permissions, eligibility & restock rules]** Add policy-dependent return/exchange schema (e.g., eligibility/restock policy fields) and enforce final cashier vs owner authority, eligibility window, and non-sellable restock rules plus dependent acceptance tests in `src-tauri/src/services/returns.rs` and `ReturnExchangeModal.tsx` [FR-001, FR-006]. **Outcome:** Policy-compliant schema, authorization, and restock behavior without guessing. **Validation:** Rust tests for role/eligibility/restock policy; `cargo test` (`src-tauri`, `crates/flowery-license-protocol`) + `pnpm build`.

**Checkpoint 5**: User Story 3 complete and independently testable.

---

## Phase 6: User Story 4 — Monitor expiry and review the day

**Goal**: Track product-level expiry with visible/audible alerts and provide owner-only daily sales summary and gross profit reports (`FR-007`, `FR-008`, `FR-009`).

**Independent Test**: Record expiry dates on products, verify near-expiry vs expired distinction and audible alert on configured test date; verify daily summary reconciles sales minus refunds and profit report computes selling price minus purchase cost.

- [ ] T023 [US4] Implement `src-tauri/src/services/expiry.rs` and register commands in `src-tauri/src/main.rs` for product-level expiry date storage and near-expiry / expired classification (no batch allocation at checkout) [FR-007]. **Outcome:** Queries returning products approaching expiry or expired relative to a target/current date without touching checkout line allocation. **Validation:** Rust unit tests for near-expiry vs expired boundary classification; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T024 [US4] Add product expiry editor field in `src/features/catalog/ProductEditor.tsx` and product-level audible alert banner/sound in `src/app/App.tsx` (or `src/features/catalog/ExpiryAlertBanner.tsx`) [FR-007, FR-009]. **Outcome:** Clear Arabic RTL distinction between near-expiry and expired products plus local Web Audio / system sound alert. **Validation:** `pnpm build` passes; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T025 [US4] Update `src-tauri/src/services/reports.rs` and `src/features/administration/AdministrationPage.tsx` for daily sales summary (net of voids and returns) and owner gross profit report from recorded sales, returns, and purchase costs [FR-008, FR-009]. **Outcome:** Owner-only `reports_daily` and gross profit report reconciling cash sales, returns, and single-cost gross profit in EGP minor units. **Validation:** Rust tests for `40.00 + 60.00 - 10.00 = 90.00` net sales and `100.00 - 80.00 = 20.00` gross profit; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, plus `pnpm build`.
- [ ] T026 [US4] **[GATED: Open Decisions — expiry lead time/repeat/mixed dates, cost basis on price changes, reporting day boundary]** Add policy-dependent expiry/reporting schema (e.g., mixed-date tracking, lead-time/repeat/acknowledgment config) and finalize configurable policies plus dependent acceptance tests in `expiry.rs` and `reports.rs` [FR-007, FR-008]. **Outcome:** Agreed shop policies encoded in schema/logic and covered by deterministic tests. **Validation:** Rust tests for agreed policies; `cargo test` (`src-tauri`, `crates/flowery-license-protocol`) + `pnpm build`.

**Checkpoint 6**: User Story 4 complete and independently testable.

---

## Phase 7: Polish, Plain CSS Cleanup & Verification

**Purpose**: Remove unused Tailwind, finalize plain CSS identity, run independent Windows baseline checks, and verify gated target-qualification and release-scope items.

- [ ] T027 Remove `@tailwindcss/vite` and `tailwindcss` from `package.json`, `vite.config.ts`, and `src/styles.css`, completing plain CSS styling with approved Flowery tokens [FR-009]. **Outcome:** Zero Tailwind dependency; cohesive Arabic RTL plain CSS across all screens and dialogs matching `previews/checkout-combined.html`. **Validation:** `pnpm build` succeeds cleanly; `cargo test` in `src-tauri` and `crates/flowery-license-protocol`.
- [ ] T028 Run independent offline Windows baseline acceptance checks on the available Windows baseline before unknown target qualification (small-fixture `SC-001`–`SC-003`, fixture `SC-004`, offline restart persistence, and `backup_restore` supported versions) [FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009]. **Outcome:** Baseline Windows verification report confirming core offline workflows without waiting on unknown target hardware/volume decisions. **Validation:** `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, `pnpm build`, and baseline Windows acceptance checklist pass.
- [ ] T029 **[GATED: Open Decisions — target Windows PC/volume/catalog size & backup/activation/update release scope]** Run target-hardware/volume/catalog-size qualification and confirmed release-scope acceptance checks (completing policy-dependent `SC-004` and hardware `SC-005` alongside `T019`, `T022`, `T026`) [FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009]. **Outcome:** Final qualification report on target hardware confirming volume/latency targets and confirmed release-scope workflows. **Validation:** `cargo test` in `src-tauri` and `crates/flowery-license-protocol`, `pnpm build`, and target Windows qualification checklist pass.

---

## Dependencies & Execution Order

- **Phase 1 (Setup)**: Starts immediately (`T001`, `T002` in parallel).
- **Phase 2 (Foundational)**: Depends on `T001`/`T002`. `T003` (after `T001`) -> `T004` -> `T005` -> `T006` (`T005` and `T006` land together so shift removal, affected runtime SQL, `backup_restore` compatibility, and migration/restart regression are runnable as a unit); `T007` after `T003` (retaining legacy endpoints); `T008`, `T009`, `T010` in parallel (`[P]`) after `T002`. **Blocks Phases 3–6**.
- **Phase 3 (US1 — Shop & Purchases)**: Depends on Phase 2. `T011` after `T005`, `T006`; `T012` after `T011`, `T007`; `T013` after `T007`, `T009`; `T014` after `T013` (gated on barcode Open Decision).
- **Phase 4 (US2 — Cash Checkout & Printing)**: Depends on Phase 2. `T015` after `T005`, `T006`; `T016` after `T007`, `T009`, `T010`, `T015`; `T017` after `T013`, `T016` (verifies search parity and removes `catalog_list`/`catalog_create`); `T018` after `T015`, `T008`; `T019` after `T018` (gated on printer Open Decision).
- **Phase 5 (US3 — Returns & Exchanges)**: Depends on Phase 2 and `T015`. `T020` after `T005`, `T006`, `T015`; `T021` after `T020`, `T010`, `T016`; `T022` after `T020`, `T021` (gated on return policy Open Decision).
- **Phase 6 (US4 — Expiry & Reports)**: Depends on Phase 2 (`T005`, `T006`) and `T011`/`T015`/`T020`. `T023` after `T005`, `T006`; `T024` after `T023`, `T013`; `T025` after `T011`, `T015`, `T020`; `T026` after `T023`, `T024`, `T025` (gated on expiry/cost/boundary Open Decisions).
- **Phase 7 (Polish & Verification)**: `T027` after UI phases (`T012`, `T016`, `T017`, `T021`, `T024`, `T025`); `T028` after `T027` (un-gated baseline Windows checks); `T029` after `T014`, `T019`, `T022`, `T026`, `T028` (gated target qualification & release scope).

## Requirement Coverage Matrix

| Requirement | Tasks |
| --- | --- |
| FR-001 (Owner & cashier accounts, attribution) | T001, T003, T004, T005, T006, T008, T011, T013, T015, T020, T022, T028, T029 |
| FR-002 (Catalog, variants, lookup, barcodes) | T007, T009, T012, T013, T014, T016, T017, T028, T029 |
| FR-003 (Supplier purchase invoices & costs) | T005, T011, T012, T028, T029 |
| FR-004 (Cash-only sales, stock, idempotency) | T003, T004, T005, T006, T007, T009, T010, T015, T016, T017, T028, T029 |
| FR-005 (Receipt lookup, 80mm print, snapshots) | T005, T006, T010, T015, T016, T018, T019, T028, T029 |
| FR-006 (Full/partial returns & exchanges) | T005, T010, T020, T021, T022, T028, T029 |
| FR-007 (Product-level audible expiry alerts) | T005, T023, T024, T026, T028, T029 |
| FR-008 (Daily sales summary & gross profit) | T004, T005, T006, T008, T025, T026, T028, T029 |
| FR-009 (Offline Arabic RTL interface) | T001, T002, T003, T004, T007, T008, T009, T010, T012, T013, T014, T016, T017, T018, T021, T024, T025, T027, T028, T029 |
