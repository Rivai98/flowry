# Feature Specification: Sales Checkout Reliability

**Created** 2026-12-03

**Status** Planning. Direct cash checkout inherits Spec 1 confirmation. The reliability refinements below are proposed.

**Baseline** Merged Spec 1 at `df2b7a3`. See [Spec 1](../001-cosmetics-shop/spec.md) and [design instructions](../001-cosmetics-shop/design-instructions.md).

## Clarifications

### Session 2026-12-03

- Confirmed in Spec 1 US1 and FR-003. Owners and cashiers land on Checkout after offline sign-in, find items by search or scan, take EGP cash, and receive a durable receipt. Keep the existing stock, tender, retry and receipt rules.
- Planning assumption from source review. On a failed catalog refresh, preserve the draft and pause sale submission until a fresh catalog can be reviewed. When a fresh catalog invalidates a line, keep it identifiable until the operator resolves it.
- Planning assumption from source review. A new receipt lookup invalidates the previous result immediately, including when the new reference is malformed.
- Pending product confirmation. Owner voids and daily totals retain their current semantics for regression coverage. Spec 1 still identifies those workflows as provisional. Target low-end Windows hardware and performance thresholds also remain pending. Neither requires a choice to plan the confirmed checkout slice.
- No new stakeholder answers were collected in this session.

## User Scenarios & Testing

### US1 — Complete and recover a cash checkout (P1)

An owner or cashier can finish a cash sale offline and recover the draft when the catalog cannot be refreshed.

**Independent test** On an isolated Windows shop, fail and recover catalog refresh with a draft in progress, resolve a stock change, then sell two units at EGP 100 for EGP 250 and verify the EGP 50 change and stock deduction.

1. Given an active session, when the operator signs in, then Checkout opens. Name, SKU, barcode and supported scanner input still find items, with unavailable stock clearly indicated.
2. Given a draft, when catalog loading or refresh fails, then an Arabic retry action is visible, the draft survives, and checkout cannot submit until refresh succeeds. A fresh catalog that makes a line unavailable or overstocked identifies the affected line and requires correction before sale. If refreshed prices differ, the displayed total and tender preview reflect the fresh values.
3. Given valid cart quantities, when tender is insufficient, then no sale or stock movement is saved. Exact cash shows zero change. On success the confirmation shows the receipt reference and amounts, with receipt and new-sale actions and focus returned to search.
4. Given an identical retry with the same request ID, operator, tender and normalized cart, then the original receipt is returned with a single stock deduction. A conflicting reuse is rejected. A failed write leaves no partial sale or stock change.

### US2 — Retrieve the intended saved receipt (P1)

An owner or cashier finds a persisted receipt and can tell which sale the dialog represents.

**Independent test** With two distinct saved receipts, reopen Flowery and look one up by number and full reference. Then look up a malformed reference, a missing reference and the second valid receipt.

1. Given a saved sale, when looked up by either supported reference form, then its original line descriptions, quantities, unit prices and amounts are preserved after restart, catalog repricing or archival. The last-sale shortcut opens the corresponding receipt.
2. Given a previously displayed receipt, when a new lookup is submitted, then the prior detail and its actions are unavailable during lookup and after a malformed, missing or failed lookup. A successful lookup displays the newly requested receipt. Opening the general lookup begins without a previous result.
3. Given an eligible receipt, the existing owner-only void action remains tied to that receipt. Cashiers can read receipts. Existing voided receipts retain their reversal state. This scenario preserves provisional behavior.

### Edge Cases

- A catalog request can fail on initial load, after a sale, or on re-entry with a draft. A removed or archived item must never silently return to a later sale.
- A scan in flight, repeated submission, an unknown scan code, or a change of screen must preserve the existing scan and submission safeguards.
- A failed lookup or failure of the existing void action must leave a clear Arabic error and a usable dialog. A valid receipt remains visible after a failed void attempt.
- Legacy pre-direct-sale receipts remain readable.

## Requirements

- **FR-001** Preserve offline direct cash checkout for owner and cashier, including search, scan, quantity limits, live EGP tender feedback, saved receipt confirmation and search focus.
- **FR-002** Provide explicit catalog loading, failure and retry states. Preserve the draft and prevent submission without a successful refresh for the active checkout view. Identify invalidated lines, let the operator remove or reduce them as applicable, and show updated totals before submission.
- **FR-003** Preserve atomic sale and stock updates, authoritative validation of present catalog values and tender, original receipt snapshots, and existing same-request retry and conflict behavior.
- **FR-004** Preserve saved receipt lookup by numeric ID and formatted reference. Provide one current result per lookup, with distinct pending, error and result states and no stale actionable receipt. Preserve the last-sale shortcut.
- **FR-005** Preserve Arabic RTL, readable mixed-script references, keyboard focus and existing theme and zoom behavior in checkout and receipts.
- **FR-006** Preserve current access rules and regression-check the provisional full owner void and local-date daily report, including separate sale/refund posting dates and stock restoration once.

### Key Entities

Catalog variant and stock, checkout draft and request identity, sale and receipt line snapshots, stock movement, sale void and daily sales summary.

## Success Criteria

- **SC-001** A failed refresh and each invalid draft case block submission until repaired. The recovery walkthrough completes one sale with correct change and stock.
- **SC-002** A rejected or interrupted write leaves zero partial sale, receipt or stock records. An identical retry has one sale and one set of stock movements.
- **SC-003** Both receipt forms return identical saved details after restart. Every malformed, missing or failed lookup hides the previous result and actions.
- **SC-004** The flow passes offline at 1280×800 and the native Windows minimum of 760×640 at 100% and 130% zoom, with reachable keyboard actions, visible focus, readable references and no page overflow in light and dark themes.
- **SC-005** Existing role, one-time reversal and business-date checks pass. The owner sees gross, refunds and net for the selected local date.

## Scope and Assumptions

Cash only. Scope excludes new payment types, shifts and drawer reconciliation, discounts, partial returns, printing, fiscal integration, new reporting features, and changes to inventory management, licensing, or backup. Session and licensing prerequisites are inherited. Draft recovery covers the current signed-in checkout session. Saved receipts provide restart recovery.
