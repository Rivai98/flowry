# Tasks · Product and variant catalog

[Specification](spec.md) · [Plan](plan.md) · [Quickstart](quickstart.md) · [Handoff](../../operations-index.md)

## Setup and foundation

- [ ] T001 Record the implementation baseline and policy decisions in `specs/003-inventory/product-scope/validation.md`. Use the dependencies in the plan to agree interfaces and gate provisional behavior.

## US1 · Create a product and its sellable variants

- [ ] T002 [US1] Deliver FR-001. Audit grouped create and existing migrations in `src-tauri/src/catalog.rs` and `src-tauri/src/db.rs`. Close gaps in atomic create, identifier validation and movement history while preserving historical references.
- [ ] T003 [US1] Verify US1 against `specs/003-inventory/product-scope/quickstart.md`. Create two variants offline. Retry with a duplicate SKU, duplicate barcode, or a negative opening count. Verify no partial records. Open an existing shop database and check product, receipt, and stock history references.

## US2 · Find and maintain products

- [ ] T004 [US2] Deliver FR-002. Work in `src/features/catalog/`. Preserve offline built-in and locally imported bounded images and keep catalog listings lightweight. Publish the lookup result to the scanner lane.
- [ ] T005 [US2] Verify US2 against `specs/003-inventory/product-scope/quickstart.md`. Check product photos across restart, then receive, adjust, archive and reactivate. Verify cashier search works and owner mutations fail for a cashier. Verify sale and void history survives product changes.

## Integration

- [ ] T006 Record evidence for SC-001 and SC-002, review integration ownership, and capture build, test and native walkthrough results in `specs/003-inventory/product-scope/validation.md`.

## Execution order

T001 precedes dependent implementation. T002 precedes T003 and T004 precedes T005. T006 runs after both stories and their integration dependencies. Can begin on the agreed baseline. Publish the stable variant lookup contract before enabling 006 integration. Catalog-only work is independently verifiable.
