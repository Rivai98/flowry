# Implementation Plan · Flowery Cosmetics Shop Core

**Feature**: `001-cosmetics-shop`
**Branch**: `codex/001-flowery-core`
**Baseline Version**: `0.1.2`
**Specification**: [Spec 001](spec.md)
**Preserved Feature Plans**: [Sales](../002-sales/plan.md) · [Inventory](../003-inventory/plan.md) · [Offline Activation](../004-activation/plan.md) · [Local Update](../005-local-update/plan.md)

## 1. Technical Context & Preserved Baseline

- **Desktop Stack**: Tauri 2 (`src-tauri/Cargo.toml`), Rust 2024 edition, React 19, TypeScript `~6.0.3`, Vite `^8.0.16`, Tailwind CSS `^4.3.3`, pnpm, `@fontsource-variable/cairo`, `lucide-react`, and `@tauri-apps/plugin-dialog` (`package.json`).
- **Persistence**: Bundled SQLite (`rusqlite` `0.40.2` with `bundled` and `backup` features) at `%APPDATA%\com.flowery.desktop\flowery.sqlite3`, governed by ordered migrations in `src-tauri/src/db.rs`:
  - `0001_catalog.sql`: `products`, `product_variants`, `stock_movements`.
  - `002_checkout.sql`: `shifts`, `sales`, `sale_lines`, `sale_voids`, plus `sale_id` and `operator_id` on `stock_movements`.
  - `003_auth.sql`: `operators` with `single_owner` partial unique index.
  - `004_catalog_archive.sql`: `archived` flag on `product_variants`.
  - `005_catalog_images.sql`: `image_type` (`builtin` / `custom`) and `image_data` on `product_variants` (`user_version = 5`).
- **Licensing & Packaging**:
  - Protocol crate: `crates/flowery-license-protocol/src/lib.rs` (`FLOWERY1`, Ed25519 signature over `Flowery offline license v1\0`, product `"flowery"`).
  - Independent issuer: `apps/license-issuer` (CLI + Tauri GUI keeping private keys strictly outside Git and desktop bundles).
  - Windows installer: `src-tauri/tauri.conf.json` (`productName: "Flowery"`, `identifier: "com.flowery.desktop"`, `targets: ["nsis"]`, `allowDowngrades: false`, `webviewInstallMode.type: "skip"`, `nsis.installMode: "currentUser"`).

---

## 2. Architecture & Centry-Inspired Interaction Boundaries

| Domain | Backend (Rust / SQLite) | Frontend (Arabic RTL / React) |
| --- | --- | --- |
| **Activation Gate** | `services/licensing.rs`: `license_status`, `activate_license`, `ensure_active` via Windows `MachineGuid` + `FLOWERY_LICENSE_PUBLIC_KEY_HEX` + atomic `license.token`. | `src/features/licensing/LicenseGate.tsx`: device ID display, token entry, Arabic error mapping, non-destructive renewal dialog. |
| **Access & Roles** | `services/auth.rs`: `auth_needs_setup`, `auth_setup`, `auth_login`, `auth_logout`, `auth_create_cashier`, Argon2 hashing, in-memory `Sessions`. | `src/features/auth/AuthPages.tsx`: first-run owner setup, login screen, Settings cashier creation form. |
| **Catalog & Stock** | `catalog.rs`: `catalog_list`, `catalog_create`, `catalog_update`, `stock_receive`, `stock_adjust`, `stock_history` (50-row cursor paging, image & uniqueness validation). | `src/features/catalog/CatalogPage.tsx`: single search + archive filter, low-stock banner/badge, sprite/custom WebP image picker (<=256px), owner-only item/stock dialogs. |
| **Cash Checkout & Voids** | `services/checkout.rs`: `checkout_complete_sale`, `checkout_receipt`, `checkout_void_sale` (`DIRECT_SALE_GROUP = -1`, `request_id` idempotency, `FL-00000001` reference, single-use owner void). | `src/features/checkout/CheckoutPage.tsx`: default post-login screen, active variant search (`includeImages = false`), cart, cash tender/change, on-demand receipt & void dialog. |
| **Reports & Backup** | `services/reports.rs` (`reports_daily`) & `services/backup.rs` (`backup_create`, `backup_restore` with v4->v5 migration, integrity/FK checks, `recovery/` snapshot). | `src/features/administration/AdministrationPage.tsx` & `src/app/App.tsx`: Settings disclosures for daily report, cashier accounts, backup/restore, and license renewal. |

---

## 3. Exact Ordered Execution Plan

Proposed owners after approval are Codex 1 for checkout and frontend, Codex 3 for inventory and Rust regression tests, Codex 2 for licensing, and the coordinator for Windows packaging and acceptance. If a Codex worker is unavailable, assign its work to AGY in the same workspace. Use the existing build caches and a single isolated Windows profile.

### Step 0: Explicit User Plan Approval and Decision Freeze
- **Dependencies**: None (entry gate before any implementation, test-code edit, build, or packaging).
- **Assigned Agent**: `Coordinator` + `User` (explicit sign-off required).
- **Actions**: Review `specs/001-cosmetics-shop/{spec,plan,tasks}.md`, confirm the 3 material open decisions in `spec.md` Section 5 (baseline freeze vs. targeted fixes, external production key window, Shop #1 launch defaults), and grant explicit approval to start execution.
- **Exit Gate**: Recorded user approval of Spec 001 scope, decisions, and task order.

### Step 1: Baseline Codebase and Automated Test Verification
- **Dependencies**: Step 0.
- **Assigned Agents**: `Backend Rust Agent` + `Frontend React/RTL Agent`.
- **Actions**: Without modifying production behavior yet, run the baseline checks (`cargo test --manifest-path src-tauri/Cargo.toml`, `cargo test --manifest-path crates/flowery-license-protocol/Cargo.toml`, `pnpm build`) and audit every requirement in `spec.md` against current behavior to establish a clean baseline report.
- **Exit Gate**: Baseline test/build status documented; any unexpected regression isolated before edits.

### Step 2: Approved Targeted Baseline Fixes and Missing Regression Tests
- **Dependencies**: Step 1 (and Step 0 decision on targeted fixes).
- **Assigned Agents**: `Backend Rust Agent` (Rust rules & SQLite tests) + `Frontend React/RTL Agent` (UI fixes, if approved).
- **Actions**:
  - Always add missing automated coverage in `src-tauri/src/catalog.rs` for duplicate SKU/barcode rejection (`DuplicateIdentifier`) and reopen-from-disk persistence (`AC-03`), plus explicit role-rejection checks (`AC-02`) if not covered by command tests.
  - Only if approved in Step 0: implement scoped fixes for known baseline limitations (e.g., parsing `FL-` receipt references in `CheckoutPage.tsx`, rejecting `archived = 1` in Rust `stock_receive`/`stock_adjust`, case-insensitive barcode check in `catalog.rs`, or an Inventory low-stock filter).
  - Re-run `cargo test` and `pnpm build` after edits.
- **Exit Gate**: All automated Rust and frontend checks pass with zero regressions and no skipped assertions.

### Step 3: Offline Activation and External Issuer Release Provisioning
- **Dependencies**: Step 2 (and Step 0 confirmation of external production key availability).
- **Assigned Agent**: `Licensing & Packaging Agent` (with operator holding external key outside Git).
- **Actions**: Verify `apps/license-issuer` CLI (`keygen`, `issue`, `public-key`) and GUI builds, confirm private key material remains strictly external to the repository and desktop bundle, and prepare `FLOWERY_LICENSE_PUBLIC_KEY_HEX` in the release build environment (or document disposable-key staging if production keys are deferred).
- **Exit Gate**: Verified public key hex supplied to release environment without exposing private key material.

### Step 4: Windows NSIS Packaging and Install-Over Upgrade Verification
- **Dependencies**: Step 3.
- **Assigned Agent**: `Windows Verification Agent` + `Licensing & Packaging Agent`.
- **Actions**: Build the versioned Windows x64 NSIS setup (`Flowery_<version>_x64-setup.exe`) with `pnpm tauri build`, execute clean-install verification (`AC-01`–`AC-09`) on an offline Windows environment, and execute install-over upgrade verification (`AC-10`) preserving `%APPDATA%\com.flowery.desktop\flowery.sqlite3`, variant images, saved receipts, and `license.token`.
- **Exit Gate**: Signed-license clean install and in-place NSIS upgrade pass all 10 acceptance cases (`AC-01`–`AC-10`).

### Step 5: Final Pre-Release Acceptance Audit and Sign-Off
- **Dependencies**: Step 4.
- **Assigned Agent**: `Coordinator` (reviewer) + `User` (commit/release sign-off).
- **Actions**: Reconcile `specs/001-cosmetics-shop/tasks.md` with observed verification evidence, confirm `002`–`005` alignment, present final diff and test results to the user, and await explicit user confirmation before committing implementation changes or distributing the build.
- **Exit Gate**: User sign-off on completed release candidate.

---

## 4. Verification Matrix (Existing vs. Proposed)

| Acceptance Case | Existing Recorded Evidence (`002`–`005` / Code) | Proposed Verification Action |
| --- | --- | --- |
| **AC-01 Offline Activation** | `flowery-license-protocol/src/tests.rs` + disposable-key Windows smoke (`004` A04–A08). | Verify with production `FLOWERY_LICENSE_PUBLIC_KEY_HEX` NSIS build on offline Windows (`004` A09). |
| **AC-02 Role Enforcement** | `auth.rs` / `catalog.rs` / `checkout.rs` / `reports.rs` / `backup.rs` guards + disposable walkthrough (`002`, `003`). | Add command/helper role assertions in Rust tests + re-verify cashier UI/IPC denial on release build. |
| **AC-03 Catalog & Duplicate SKU** | Disposable walkthrough (`003`); automated `catalog.rs` test missing (`001` T007). | Add Rust unit test in `catalog.rs` for duplicate SKU/barcode rejection & disk persistence across reopen. |
| **AC-04 Image Persistence** | `catalog.rs` `product_variant_optional_images_validation_and_lifecycle` + Windows walkthrough (`003`). | Re-verify across app restart, backup/restore, and NSIS upgrade in Step 4. |
| **AC-05 Stock & Ledger Atomicity** | `catalog.rs` `inventory_balance_and_ledger_commit_together` (trigger-induced rollback). | Run `cargo test` in Step 1/2 + Windows stock receipt/adjustment walkthrough in Step 4. |
| **AC-06 Stock + Sale Atomicity** | `checkout.rs` `rejected_line_leaves_no_sale_and_retry_commits_only_once` & `archived_variant_preserves_original_receipt_and_can_still_be_voided`. | Run `cargo test` in Step 1/2 + Windows multi-line checkout/retry walkthrough in Step 4. |
| **AC-07 Void, Daily Totals & Low Stock** | `checkout.rs` `owner_void_restores_stock_once` & `reports.rs` `sale_and_refund_are_reported_on_their_respective_business_dates`. | Run `cargo test` in Step 1/2 + Windows void, daily report, and low-stock UI check in Step 4. |
| **AC-08 Old Data Upgrade** | `backup.rs` `prior_v4_backup_migrates_and_restores_successfully` & `checkout.rs` `direct_checkout_preserves_legacy_shift_and_can_reverse_its_receipt`. | Run `cargo test` in Step 1/2 + verify v4 backup restore on Windows release build in Step 4. |
| **AC-09 Backup & License Isolation** | `backup.rs` `restore_recovers_export_and_keeps_pre_restore_snapshot` & `invalid_backup_leaves_current_catalog_untouched`. | Run `cargo test` + verify Windows export, corrupt reject, recovery copy, and license independence. |
| **AC-10 Local NSIS Update** | Isolated `0.1.0 -> 0.1.1` disposable-key NSIS test (`005` task 3). | Build production-keyed NSIS installer (`005` task 4) and verify in-place upgrade retains DB + license. |
