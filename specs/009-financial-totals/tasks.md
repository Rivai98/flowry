# Tasks · Financial totals and cash reconciliation

[Specification](spec.md) · [Plan](plan.md) · [Quickstart](quickstart.md) · [Handoff](../operations-index.md)

## Setup and foundation

- [ ] T001 Record the implementation baseline and policy decisions in `specs/009-financial-totals/validation.md`. Use the dependencies in the plan to agree interfaces and gate provisional behavior.

## US1 · Review sales totals by business date

- [ ] T002 [US1] Deliver FR-001. Expose a reusable read-only aggregate through `src-tauri/src/services/reports.rs` while keeping `reports_daily` callers compatible. Qualify fixture math and date behavior before 008 integration. Publish the aggregate interface for 008 and keep the existing command shape for T007.
- [ ] T003 [US1] Verify US1 against `specs/009-financial-totals/quickstart.md`. Compare receipt totals to gross, run a same-day and cross-day void, and test negative net, empty dates, invalid dates, unauthorized access and restart.

## US2 · Compare drawer expectation with the physical count

- [ ] T004 [US2] Deliver FR-002. After 008 publishes the snapshot reader, compose it with the reusable aggregate in the report lane. Preserve snapshots and existing reports. Test bounded date queries with realistic history and retain explicit missing-data states.
- [ ] T005 [US2] Verify US2 against `specs/009-financial-totals/quickstart.md`. Inspect an open day, closed revision and reopened day. Verify saved and live values are labeled correctly, variance sign matches the count difference, and receipt tender/change do not inflate totals.

## Worktree split

- [ ] T007 [P] [US1] Build the daily totals view in `src/features/financial-totals/` against the existing `reports_daily` contract. T002 owns the reusable aggregate and can merge before T007. T003 requires both branches and route wiring.

## Integration

- [ ] T006 Record evidence for SC-001 and SC-002, review integration ownership, and capture build, test and native walkthrough results in `specs/009-financial-totals/validation.md`.

## Execution order

T001 precedes dependent implementation. T002 precedes T003 and T004 precedes T005. T006 runs after both stories and their integration dependencies. Report aggregation and totals UI can start before 008. Reconciliation reads 008 snapshots after that interface lands. Coordinate shared shell and command registration in the integration lane.
