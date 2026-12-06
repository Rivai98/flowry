# Feature Specification · Financial totals and cash reconciliation

**Feature** 009 · **Date** 2026-12-03 · **Status** Proposed planning scope

Extends the [existing owner report](../002-sales/contracts/checkout.md) and reads [daily close snapshots](../008-daily-close/spec.md).

[Operations index](../operations-index.md) · [Shared contracts](../operations-contracts.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md)

## User Scenarios & Testing

### US1 · Review sales totals by business date (P1)

The owner sees gross sales, refunds and net sales for a selected business date offline.

**Independent acceptance.** With a prior-day 350 refund and current-day 2500 in sales, today reports gross 2500, refunds 350 and net 2150. The earlier sale remains in its original gross total. No-activity dates show zero.

### US2 · Compare drawer expectation with the physical count (P2)

The owner can explain the expected drawer, the physical count and variance for a closed day.

**Independent acceptance.** On the shared fixture, show sales net 2150 and expected drawer 2650. A physical count of 2600 shows −50 and identifies the saved close revision. An open day without count shows count and variance as pending.

## Requirements

- **FR-001.** Preserve the existing event-date attribution for sales and full reversals, report refunds as a positive magnitude and allow negative net. Sum stored final sale amounts after change. Keep reports owner-only and show explicit date and error states.
- **FR-002.** Show opening float, expected cash, physical count, signed variance and close state separately from sales totals. Prefer the saved snapshot for closed-day reconciliation and keep prior revisions retrievable. Keep formal accounting and cash movements beyond supported sale/refund events deferred.

### Key entities

DailySalesTotals contains date, gross, refund and net. CashReconciliation references float, expected, count, variance and the close revision when present.

## Success criteria

- **SC-001.** Pass all US1 and US2 acceptance scenarios offline on the Windows development baseline, including permission and failure checks.
- **SC-002.** Every rejected or retried action in the [verification walkthrough](quickstart.md) produces the stated outcome and preserves the expected durable records.

## Assumptions

Operational owner reports use cash transactions and full reversals. Formal ledger, tax reporting, payable/receivable accounts, expenses, cash drops, profit/COGS and bank reconciliation are deferred. Until a float is recorded, display expected cash as pending.

## Clarifications pending

Which date ranges or exports are required beyond a daily date selector? Are expenses, drawer drops or non-cash tenders needed in a subsequent release? Does the shop use any currency or rounding convention beyond its current minor-unit format?

No answers were recorded on 2026-12-03. Proposed policy requires confirmation before implementation relies on it.
