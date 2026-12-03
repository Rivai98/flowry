# Tasks · Physical QR and barcode scanner

[Specification](spec.md) · [Plan](plan.md) · [Quickstart](quickstart.md) · [Handoff](../operations-index.md)

## Setup and foundation

- [ ] T001 Record the implementation baseline and policy decisions in `specs/006-physical-scanner/validation.md`. Use the dependencies in the plan to agree interfaces and gate provisional behavior.

## US1 · Scan a code on the intended screen

- [ ] T002 [US1] Deliver FR-001. Implement reusable focused input handling in new `src/features/scanner/` files including a catalog-facing adapter. Hand the Inventory adapter to T007. Hand the checkout consumer contract to 007.
- [ ] T003 [US1] Verify US1 against `specs/006-physical-scanner/quickstart.md`. Test a USB 2D keyboard-wedge unit offline with Enter and Tab, typing, paste, composition, repeat keydown and a modal. Record device model, firmware, Windows version and keyboard layout.

## US2 · Resolve a scan to exactly one variant

- [ ] T004 [US2] Deliver FR-002. Use the current `resolveCode` contract and measure existing matching behavior. Coordinate backend resolver changes with T008. Implement stale-result protection, preserve stock clamping, and hand checkout wiring to 007.
- [ ] T005 [US2] Verify US2 against `specs/006-physical-scanner/quickstart.md`. Try plain SKU QR, supported 1D label, unknown text, URL, invalid controls, overlong and ambiguous input. Scan the same code twice and switch context with a lookup pending. Verify the expected actions or visible failures.

## Worktree split

- [ ] T007 [US1] Adopt the shared scanner adapter in Inventory after 003 releases catalog paths. Verify its context behavior before native hardware signoff. T002 owns the new scanner directory.
- [ ] T008 [US2] Validate or adapt the existing Rust resolver in `src-tauri/src/catalog.rs` after 003 and coordinate matching and ambiguity rules. T004 owns scan result handling in the scanner directory. Run T005 with the merged Inventory adapter and 007 checkout consumer.

## Integration

- [ ] T006 Record evidence for SC-001 and SC-002, review integration ownership, and capture build, test and native walkthrough results in `specs/006-physical-scanner/validation.md`.

## Execution order

T001 precedes dependent implementation. T002 precedes T003 and T004 precedes T005. T006 runs after both stories and their integration dependencies. Transport can start independently. Catalog adapter integration follows 003. Checkout wiring follows 002 and is owned by 007. Hardware claims require native Windows testing.
