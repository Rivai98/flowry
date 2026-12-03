# Feature Specification · Daily close and cash count

**Feature** 008 · **Date** 2026-12-03 · **Status** Proposed planning scope

Uses [cashier finalization](../007-cashier-workspace/spec.md) and the [shared business-date and cash contracts](../operations-contracts.md).

[Operations index](../operations-index.md) · [Shared contracts](../operations-contracts.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md)

## User Scenarios & Testing

### US1 · Review and close a business day (P1)

The owner reviews cash activity, records a physical count and closes an eligible day.

**Independent acceptance.** On the example fixture, enter a count of 2600 with expected 2650. The close records variance −50 and an owner note. A double submission yields one close. A simultaneous new sale either precedes and is reflected in the close or is rejected.

### US2 · Correct a closed count with an audit trail (P2)

An owner can inspect close history and, if approved, reopen with a reason and reclose.

**Independent acceptance.** Reopen with an owner reason, record a revised count, then reclose. Both snapshots and reopen author remain available. A later authorized void of a prior-day sale affects the currently open day.

## Requirements

- **FR-001.** Propose one shop-wide count per local business date. Show opening float, gross, refunds, expected and counted cash and variance. Validate a nonnegative count and require an owner reason for a nonzero variance. Record author, timestamp and a durable snapshot. Reject new financial entries dated to a closed day.
- **FR-002.** Propose owner-only reopen restricted to the current business date and require a reason. Preserve old snapshots and record every reopen. Distinguish unsubmitted cart discard and owner receipt void from close and reopen. Support report and receipt reads after close.

### Key entities

BusinessDay keyed by local date. CloseRevision stores movement totals, float, physical count, variance, author, time and reason. ReopenEvent records owner, timestamp, reason and prior revision.

## Success criteria

- **SC-001.** Pass all US1 and US2 acceptance scenarios offline on the Windows development baseline, including permission and failure checks.
- **SC-002.** Every rejected or retried action in the [verification walkthrough](quickstart.md) produces the stated outcome and preserves the expected durable records.

## Assumptions

One shop, one drawer and calendar day are provisional. Proposed counting uses one aggregate count in minor units, manual float with explicit zero allowed, and discrepancy note. Historical days stay unsealed unless explicitly closed under approved policy.

## Clarifications pending

Confirm shop time zone, midnight cutoff and whether multiple tills or shifts close independently. Confirm who counts, whether denominations or blind count are needed, and how opening float is entered. Confirm reopen window, discrepancy reason and backdated close policy.

No answers were recorded on 2026-12-03. Proposed policy requires confirmation before implementation relies on it.
