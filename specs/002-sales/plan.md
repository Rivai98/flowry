# Implementation Plan: Sales Checkout Reliability

**Checkout** `main` at planning baseline `df2b7a3`

**Date** 2026-12-03

**Input** [Spec 2](spec.md)

## Summary

Keep the confirmed cash flow and add explicit recovery for catalog refresh and receipt lookup. Separate the receipt dialog from checkout state so the work can proceed in isolated worktrees. Preserve the typed desktop commands and SQLite schema. Regression-check existing owner functions without changing their scope.

## Technical Context

- **Stack** Tauri 2, Rust (2024), rusqlite/SQLite, React 19, TypeScript, Vite and pnpm. Use the repository lockfiles and existing UI classes.
- **Target** Arabic RTL Windows desktop, offline with WebView2 installed. One local shop per installation. Release validation covers x64 and x86.
- **Data** Existing SQLite tables and versioned migrations. Checkout's current session owns the transient draft and retry ID.
- **Validation** Rust service tests for persistence invariants, TypeScript and Vite through `pnpm build`, and offline Tauri walkthroughs. A test-only Tauri-boundary stub can induce failure for the two UI lanes.
- **Performance** Reuse the existing catalog command and scanner generation guard. Fetch once per explicit retry or existing refresh trigger. Avoid polling or remote fetches. Record the agreed low-end Windows profile and thresholds before release qualification.

## Constitution Check

Reviewed before research and after design.

| Principle | Planning gate |
| --- | --- |
| I. Shop floor | FR-001–FR-005 preserve Spec 1 US1 and its Arabic design. Existing void/report behavior stays provisional under FR-006. |
| II. Offline | Run through the local desktop with the existing bundled assets and Windows prerequisites. |
| III. Auditability | Rust transactions, integer minor units and receipt snapshots remain authoritative. Exercise write rollback and replay on the existing schema. |
| IV. Licensing | Existing product-specific gate and roles apply. Real release verification uses an offline license with issuer-held private keys. |
| V. Complete workflows | FR/SC coverage in tasks, desktop walkthrough and designated worker ownership. Preserve historical verification. Require automated, native, clean install and in-place update evidence per architecture for release. |
| VI. Local updates | Retain existing identity and data directory. Record x64 and x86 version-matched installers during release qualification. |
| VII. Maintainability | UI previews and recovery state stay in React. Validation, authorization and persistence stay in Rust. Reuse current typed command contracts. |
| VIII. Backups | Keep existing snapshot/restore path and schema compatibility. Use disposable data for QA. |
| IX. Low-end PCs | Keep requests bounded by existing triggers and limits. Target hardware and performance thresholds are pending release qualification inputs. |

## Project Structure

- `src/features/checkout/CheckoutPage.tsx` owns the catalog, cart and tender and mounts the receipt dialog.
- Proposed `src/features/checkout/ReceiptsDialog.tsx` owns receipt lookup and presentation. `src/features/checkout/api.ts` remains the existing typed command adapter.
- `src-tauri/src/services/checkout.rs` owns checkout and receipts. Add a focused test inside its existing test module for rollback after a write. `src-tauri/src/services/reports.rs`, `src/features/administration/AdministrationPage.tsx` and `src-tauri/migrations/002_checkout.sql` are regression references.
- Supporting artifacts are [research](research.md), [data model](data-model.md), [contracts](contracts/checkout.md), [quickstart](quickstart.md), [tasks](tasks.md) and [worktree handoff](worktree-handoff.md).

## Delivery Phases

1. Establish the baseline and agree the component contract before code branches.
2. Implement the checkout recovery and receipt dialog component independently. Add transaction regression coverage in parallel.
3. Wire the receipt component after both UI branches land. Run combined desktop and build gates. Qualify installers separately when preparing release.

The optional Spec Kit context refresh is skipped to honor the planning scope and retain the existing agent context.
