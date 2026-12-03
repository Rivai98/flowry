# Tasks · Cashier workspace and sale finalization

[Specification](spec.md) · [Plan](plan.md) · [Quickstart](quickstart.md) · [Handoff](../operations-index.md)

## Setup and foundation

- [ ] T001 Record the implementation baseline and policy decisions in `specs/007-cashier-workspace/validation.md`. Use the dependencies in the plan to agree interfaces and gate provisional behavior.

## US1 · Build and review a cart

- [ ] T002 [US1] Deliver FR-001. Extend `src/features/checkout/CheckoutPage.tsx` after the 002 receipts and recovery integration. Consume the 006 scanner adapter and keep draft and receipt interactions separate.
- [ ] T003 [US1] Verify US1 against `specs/007-cashier-workspace/quickstart.md`. Exercise Arabic keyboard navigation and focus return, duplicate scan handling, invalid quantities, catalog refresh failure, retry and discard. Test cashier role boundaries.

## US2 · Finalize cash payment and retrieve receipt

- [ ] T004 [US2] Deliver FR-002. Extend the existing `src/features/checkout/` UI and adapter, using the 002 contract. Verify existing Rust atomic writes and replay first. Coordinate any necessary backend change in `src-tauri/src/services/checkout.rs` before handing it to 008.
- [ ] T005 [US2] Verify US2 against `specs/007-cashier-workspace/quickstart.md`. Check insufficient tender, stale stock or price, offline receipt lookup after restart, double submit, lost response replay, conflicting reuse and receipt void. Verify immutable receipt details and stock movement linkage.

## Integration

- [ ] T006 Record evidence for SC-001 and SC-002, review integration ownership, and capture build, test and native walkthrough results in `specs/007-cashier-workspace/validation.md`.

## Execution order

T001 precedes dependent implementation. T002 precedes T003 and T004 precedes T005. T006 runs after both stories and their integration dependencies. Finalize UI integration after 002 lands and after 006 publishes the scanner adapter. Backend checkout paths release to 008 once checkout regression gates pass.
