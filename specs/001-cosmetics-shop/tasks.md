# Tasks · Flowery Cosmetics Shop Core

**Feature**: `001-cosmetics-shop`
**Branch**: `codex/001-flowery-core`
**Plan**: [Plan 001](plan.md) · **Spec**: [Spec 001](spec.md)
**Detailed Feature Checklists**: [Sales](../002-sales/tasks.md) · [Inventory](../003-inventory/tasks.md) · [Offline Activation](../004-activation/tasks.md) · [Local Update](../005-local-update/tasks.md)

> **Execution Rule**: No implementation, test-file edit, build, or packaging may start before **T001 (Gate 0)** receives explicit user approval.

---

## Preserved Implemented Baseline (Version `0.1.2`)

- [x] **B01** Constitution, Tauri 2 + React 19 + SQLite Arabic RTL shell, and `0001`–`005` migrations (`src-tauri/src/db.rs`, `src/app/App.tsx`).
- [x] **B02** Owner setup, Argon2 credentials, cashier provisioning, and role checks (`src-tauri/src/services/auth.rs`, `src/features/auth/`).
- [x] **B03** Cosmetics catalog, optional bundled/WebP variant images, stock intake/adjustment, and paged history (`src-tauri/src/catalog.rs`, `src/features/catalog/`).
- [x] **B04** Shift-free direct cash checkout, idempotent `requestId`, saved receipts, owner full voids, daily totals, and local backup/restore (`src-tauri/src/services/{checkout,reports,backup}.rs`, `src/features/{checkout,administration}/`).
- [x] **B05** Independent Ed25519 offline license protocol, Windows activation gate, standalone CLI/GUI issuer, and disposable-key NSIS upgrade test (`crates/flowery-license-protocol/`, `apps/license-issuer/`, `004-activation`, `005-local-update`).

---

## Actionable Execution Checklist (Simple Scale)

### Step 0: Explicit User Plan Approval and Decision Freeze
- [ ] **T001 [GATE 0]** `[Agent: Coordinator + User]` Review `specs/001-cosmetics-shop/{spec,plan,tasks}.md`, decide the 3 open items in `spec.md` Section 5 (baseline freeze vs. targeted fixes, external production key timing, Shop #1 launch defaults), and grant explicit approval to proceed. *(Blocks all tasks below)*

### Step 1: Baseline Codebase and Automated Test Verification
- [ ] **T002** `[Agent: Backend Rust]` Run `cargo test --manifest-path src-tauri/Cargo.toml` and `cargo test --manifest-path crates/flowery-license-protocol/Cargo.toml` to verify current baseline tests without code edits. *(Depends on T001)*
- [ ] **T003** `[Agent: Frontend React/RTL]` Run `pnpm build` (`tsc --noEmit && vite build`) and confirm clean TypeScript and production bundle output on the baseline. *(Depends on T001; parallel with T002)*

### Step 2: Approved Targeted Baseline Fixes and Missing Regression Tests
- [ ] **T004** `[Agent: Backend Rust]` Add automated Rust regression tests in `src-tauri/src/catalog.rs` for duplicate SKU/barcode rejection (`DuplicateIdentifier`), disk reopen persistence (`AC-03`), and role enforcement checks (`AC-02`). *(Depends on T002)*
- [ ] **T005** `[Agent: Backend Rust + Frontend React/RTL]` *(Conditional — execute only if approved in T001)* Apply approved scoped fixes for known baseline limitations (receipt `FL-` lookup parsing in `CheckoutPage.tsx`, `archived` guard in `stock_receive`/`stock_adjust`, case-insensitive barcode check, or low-stock filter) and re-run `cargo test` + `pnpm build`. *(Depends on T001, T004)*

### Step 3: Offline Activation and External Issuer Release Provisioning
- [ ] **T006** `[Agent: Licensing & Packaging]` Verify `apps/license-issuer` CLI and GUI release build readiness (`apps/license-issuer/README.md`) while keeping private keys strictly outside Git and app bundles. *(Depends on T004, T005)*
- [ ] **T007** `[Agent: Licensing & Packaging]` Provision `FLOWERY_LICENSE_PUBLIC_KEY_HEX` in the release environment from the external Flowery public key (`004` A09 prerequisite). *(Depends on T006)*

### Step 4: Windows NSIS Packaging and Install-Over Upgrade Verification
- [ ] **T008** `[Agent: Licensing & Packaging]` Build the release Windows x64 NSIS setup (`Flowery_<version>_x64-setup.exe`) with `pnpm tauri build` using the configured verification key. *(Depends on T007)*
- [ ] **T009** `[Agent: Windows Verification]` Run clean-install offline Windows verification covering `AC-01` through `AC-09` (activation, rejection, renewal, owner/cashier roles, variants/images, stock+sale atomicity, void, daily report, v4->v5 backup restore). *(Depends on T008)*
- [ ] **T010** `[Agent: Windows Verification]` Run local NSIS install-over upgrade verification (`AC-10`, `005` task 4) confirming `flowery.sqlite3`, variant images, saved receipts, and `license.token` remain valid and intact under `%APPDATA%\com.flowery.desktop`. *(Depends on T009)*

### Step 5: Final Pre-Release Acceptance Audit and Sign-Off
- [ ] **T011** `[Agent: Coordinator + User]` Update task/verification status with observed evidence, confirm `002`–`005` consistency, and obtain explicit user approval before any commit or release distribution. *(Depends on T010)*
