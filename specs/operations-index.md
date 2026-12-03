# Flowery operations planning and worktree handoff

**Date** 2026-12-03 · Proposed implementation sequence.

| Scope | Specification | Plan | Tasks | Verification |
| --- | --- | --- | --- | --- |
| 003 Product and variant catalog | [Spec](003-inventory/product-scope/spec.md) | [Plan](003-inventory/product-scope/plan.md) | [Tasks](003-inventory/product-scope/tasks.md) | [Quickstart](003-inventory/product-scope/quickstart.md) |
| 006 Physical QR and barcode scanner | [Spec](006-physical-scanner/spec.md) | [Plan](006-physical-scanner/plan.md) | [Tasks](006-physical-scanner/tasks.md) | [Quickstart](006-physical-scanner/quickstart.md) |
| 007 Cashier workspace and sale finalization | [Spec](007-cashier-workspace/spec.md) | [Plan](007-cashier-workspace/plan.md) | [Tasks](007-cashier-workspace/tasks.md) | [Quickstart](007-cashier-workspace/quickstart.md) |
| 008 Daily close and cash count | [Spec](008-daily-close/spec.md) | [Plan](008-daily-close/plan.md) | [Tasks](008-daily-close/tasks.md) | [Quickstart](008-daily-close/quickstart.md) |
| 009 Financial totals and cash reconciliation | [Spec](009-financial-totals/spec.md) | [Plan](009-financial-totals/plan.md) | [Tasks](009-financial-totals/tasks.md) | [Quickstart](009-financial-totals/quickstart.md) |

Read the [shared contracts](operations-contracts.md). The 003 supplement links to the approved inventory baseline and its existing evidence. [002 checkout reliability](002-sales/worktree-handoff.md) retains its existing handoff and integration gate. Decisions listed as pending in the feature specs are outstanding.

## Future worktree assignments

Use one designated numbered worker per lane once implementation is authorized. These are proposed branch labels and ownership boundaries.

| Lane / suggested branch | Exclusive source write domain | Entry and merge gates |
| --- | --- | --- |
| Products / `003-product-scope` | `src/features/catalog/`, `src-tauri/src/catalog.rs` and catalog migration changes in `src-tauri/src/db.rs` | Start on agreed baseline. Publish stable lookup contract. Merge before scanner catalog integration and release the catalog and migration paths. |
| Scanner transport / `006-scanner` | New `src/features/scanner/` | Can start alongside 003 and 009 report foundation. Publish the consumer interface before 007 wiring. |
| Scanner Inventory integration / `006-scanner-inventory` | Catalog UI and resolver paths released by 003 | Rebase on merged 003 and scanner transport. Qualify native hardware. |
| Cashier / `007-cashier` | `src/features/checkout/` and `src-tauri/src/services/checkout.rs` once 002 releases them | Land 002 checkout recovery and receipt integration first. Consume merged 006 transport. Verify checkout and release its service path to 008. |
| Totals foundation / `009-totals-foundation` | `src-tauri/src/services/reports.rs` and new `src/features/financial-totals/` | Publish aggregate contract and merge before 008 backend integration. Preserve existing report compatibility. |
| Day-close UI / `008-close-ui` | New `src/features/day-close/` | Can start once shared interfaces stabilize. Integrate against the backend after its merge. |
| Day-close backend / `008-close-backend` | New day-close service, plus checkout service and migration paths after release by 007 and 003 | Requires 009 aggregate, confirmed date/count policy and checkout acceptance. Publish snapshot reader. |
| Totals reconciliation / `009-reconciliation` | Reports service and totals UI after the foundation lane releases them | Requires merged 008 snapshot interface. Verify open and closed day totals. |
| Shared wiring / `operations-integration` | `src-tauri/src/main.rs`, `src-tauri/src/services/mod.rs`, `src/app/App.tsx`, shared styles if required | Sole owner of shared entry points. Merge incremental command registration and route wiring when needed for native slice checks. Run final Windows verification from the combined head. |

Future lanes report source and documentation paths, verified behavior, builds, pending decisions and merge blockers. Owners record evidence in their feature directory. Parallel work uses separate paths. Rebase any lane reusing a released path onto the merged owner before edits. Return fixes to the owning lane.

## Planning analysis

The feature specs map US1 and US2 to FR-001 and FR-002 and their story tasks. Where a story spans worktrees the tasks name separate owners and integration dependencies. T006 gates both success criteria against the quickstart. The report foundation feeds close and reconciliation follows close, which avoids an implementation cycle. Shared command registration and app-shell wiring have one integration owner. Hardware qualification, cash policy confirmation and native implementation evidence remain pending. Release installers and the production activation issuer remain deferred.
