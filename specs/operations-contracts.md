# Flowery operations contracts

**Date** 2026-12-03 · Proposed where explicitly marked. [Planning index](operations-index.md)

## Catalog and scan input

- The stable sale key is variant ID. A product ID identifies the parent Inventory card. The variant owns SKU, optional packaging barcode, price, stock and archive state. Keep barcode and SKU as strings.
- Proposed lookup accepts bounded plain text and returns a unique parent and variant, no match, invalid input or ambiguity. Preserve the established code case behavior until verified. Detect cross-namespace collisions after applying the same matching rules. Confirm accepted byte limit and any QR formatting before implementation. Keep arbitrary payloads inert.
- The focused-field adapter consumes Enter or configured Tab only in the lookup context. Its consumer applies results only to the same view and session. Inventory highlights the variant. Checkout adds one unit subject to stock. Results arriving after navigation, dialog changes or invalidation cannot modify a stale draft.

## Sale and authorization

- Reuse the existing [checkout commands](002-sales/contracts/checkout.md). Owner and cashier can finalize a cash sale and look up receipts. Owner-only operations include catalog writes, full receipt void, counts, close, reopen and financial reporting.
- A finalized sale and its stock movements share a transaction. Request ID identifies one attempt, and an identical retry returns the stored receipt. A conflicting retry has an explicit error. Preserve immutable receipt lines and authoritative price, tender and change.
- Discard removes a draft with no financial event. Full void creates one attributable reversal and restores stock once. Daily close creates an audited day snapshot and governs subsequent writes for that business date.

## Business date and close

- The current report derives local dates from stored sale and void timestamps using the Windows local clock. Proposed day-close integration uses one authoritative date calculation for new transactions, voids, totals and close. Confirm timezone and cutoff before persisting day keys. Document timezone changes and legacy-row attribution for migration. Preserve saved close date and revision on later reads.
- Proposed interfaces cover owner preview by date, close with request identity, preview revision, float, count and reason, snapshot detail by date/revision, and owner reopen with reason. Preserve explicit unauthorized, invalid, stale, already closed and storage outcomes. A stale preview requires refresh and a new confirmation.
- Check open-day status and authoritatively calculate amounts in the same SQLite write transaction as the relevant write. Read and replay an already committed identical sale after close. A later eligible void books against its own open business date and preserves the earlier snapshot. Reopening appends an event, and reclosing appends a revision.
- Keep old databases readable and old sales and voids reportable. Backfill or interpret legacy dates explicitly after agreeing the business date policy. Create no artificial close records for legacy activity. Include day data in validated backups.

## Amounts and fixture

- Use integer minor units. Gross is the sum of finalized sale totals on the selected sale date, before full reversals. Refund is the positive sum of reversed sale totals on the void date. Net equals gross minus refund and may be negative.
- Proposed expected cash equals recorded opening float plus net cash activity. Customer tender and change are receipt fields. The net cash contribution of a sale equals its amount due. Variance equals counted cash minus expected cash. Missing float or count is shown explicitly. Closed reconciliation reads saved snapshot values.
- Shared fixture. Opening float 500, today's sales 2500, and today an owner voids an earlier day's sale of 350. Today's net is 2150, expected drawer 2650, counted drawer 2600 and variance −50. The sale of 350 stays in original-day gross. A day with only that reversal has net −350.
