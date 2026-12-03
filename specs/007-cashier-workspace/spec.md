# Feature Specification · Cashier workspace and sale finalization

**Feature** 007 · **Date** 2026-12-03 · **Status** Proposed planning scope

Build on [002 checkout reliability](../002-sales/plan.md), its [checkout commands](../002-sales/contracts/checkout.md) and [scanner behavior](../006-physical-scanner/spec.md).

[Operations index](../operations-index.md) · [Shared contracts](../operations-contracts.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md)

## User Scenarios & Testing

### US1 · Build and review a cart (P1)

A cashier can search, scan, review quantities and price, and correct or discard the draft.

**Independent acceptance.** Add one item manually and one by scan, change quantity, remove an item and review subtotal and change. Decline discard to retain the draft, then confirm discard and verify inventory and sales totals stay the same.

### US2 · Finalize cash payment and retrieve receipt (P2)

An owner or cashier completes a valid cash sale once and can retrieve the resulting receipt.

**Independent acceptance.** Pay 1200 minor units for a 1000 sale. Verify one receipt with 200 change, one stock deduction and one reportable transaction. Simulate lost response and retry. An owner can void an eligible sale once with a reason, restoring stock. A cashier cannot void it.

## Requirements

- **FR-001.** Preserve offline Arabic RTL, manual search, available-stock indicators and authoritative prices. Scope scan actions to lookup. Offer explicit removal and draft discard. Keep inventory mutation, close, totals and receipt reversal owner-only via backend checks.
- **FR-002.** Validate stock, price, archive status and tender at commit. Preserve request identity for retry of an unchanged submission. On definitive failure keep a correctable draft and show a clear error. On success show the stored receipt and clear the draft. Preserve receipt lookup and full owner void with reason and audit.

### Key entities

Draft cart is transient. A finalization request carries stable request ID, tender and variant quantities. Sale, receipt lines, stock movements and full reversal are persistent audit records.

## Success criteria

- **SC-001.** Pass all US1 and US2 acceptance scenarios offline on the Windows development baseline, including permission and failure checks.
- **SC-002.** Every rejected or retried action in the [verification walkthrough](quickstart.md) produces the stated outcome and preserves the expected durable records.

## Assumptions

Cash-only payment and existing receipt lookup remain the starting scope. Full owner void is the existing reversal mechanism. Partial refunds, mixed tenders, discounts and fiscal or printer integration are deferred pending scope confirmation.

## Clarifications pending

Is receipt printing or export needed in this cut, and on which device or format? Should cashiers see any receipt history beyond the existing lookup? Should a confirmed draft persist after navigating away or restarting?

No answers were recorded on 2026-12-03. Proposed policy requires confirmation before implementation relies on it.
