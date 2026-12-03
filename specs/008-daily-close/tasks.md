# Tasks · Daily close and cash count

[Specification](spec.md) · [Plan](plan.md) · [Quickstart](quickstart.md) · [Handoff](../operations-index.md)

## Setup and foundation

- [ ] T001 Record the implementation baseline and policy decisions in `specs/008-daily-close/validation.md`. Use the dependencies in the plan to agree interfaces and gate provisional behavior.

## US1 · Review and close a business day

- [ ] T002 [US1] Deliver FR-001. Model day state and immutable close revisions in `src-tauri/src/services/day_close.rs` and a versioned migration in `src-tauri/src/db.rs`. Gate new checkout writes and reversals within their transactions. Hand the close preview and submit contract to T007.
- [ ] T003 [US1] Verify US1 against `specs/008-daily-close/quickstart.md`. Close a day with activity and a zero-activity day. Check invalid inputs, unauthorized requests, stale preview, duplicate retry and competing sale/close. Restart and inspect the saved snapshot.

## US2 · Correct a closed count with an audit trail

- [ ] T004 [US2] Deliver FR-002. Implement reopen and revision policy only after approval in the same day-close service. Hand the contract to T008. Test close/void contention, migration and restore, including historical receipts predating day close.
- [ ] T005 [US2] Verify US2 against `specs/008-daily-close/quickstart.md`. Verify cashier rejection, old-date reopen rejection, reclose history, same-day close blocking a new void, later open-day void and replay of a sale already saved.

## Worktree split

- [ ] T007 [P] [US1] Build the count and preview view in `src/features/day-close/` against the approved draft contract and fixture. T002 owns the backend and migration. T003 requires both branches plus command registration.
- [ ] T008 [US2] Wire the approved reopen and snapshot history UI in `src/features/day-close/` after T007. T004 owns the reopen service and audit persistence. T005 requires both branches. Defer T004, T005 and T008 together if reopen is not approved.

## Integration

- [ ] T006 Record evidence for SC-001 and SC-002, review integration ownership, and capture build, test and native walkthrough results in `specs/008-daily-close/validation.md`.

## Execution order

T001 precedes dependent implementation. T002 precedes T003 and T004 precedes T005. T006 runs after both stories and their integration dependencies. Backend close integration follows 007 checkout ownership release and the shared aggregation foundation from 009. Develop the new day-close UI separately against the contract. Verify 009 reconciliation after close integration.
