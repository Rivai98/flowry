# Tasks: Sales Checkout Reliability

**Inputs** [Spec](spec.md), [plan](plan.md), [contracts](contracts/checkout.md), [research](research.md), [data model](data-model.md) and [quickstart](quickstart.md).

## Phase 1 — Setup

- [ ] T001 Record the merged baseline, confirm the checkout gap reproductions in `src/features/checkout/CheckoutPage.tsx`, and save build and native baseline outcomes in `specs/002-sales/validation.md` (FR-001, FR-002, FR-004).

## Phase 2 — Foundation

- [x] T002 Review the component boundary in `specs/002-sales/contracts/checkout.md` against `src/features/checkout/api.ts` and `src-tauri/src/main.rs`. Freeze the agreed props and unchanged command shapes for the implementation lanes (FR-003, FR-004, FR-006).

## Phase 3 — US1 Complete and recover a cash checkout

**Independent test** With the baseline receipts UI, reject catalog load and refresh, recover a retained draft, and complete one correct cash sale.

- [x] T003 [P] [US1] Add a test in `src-tauri/src/services/checkout.rs` that fails insertion of a sale stock movement after sale, line and stock writes have started. Assert rollback of sale, lines, quantity and movements, then remove the test fault and verify successful retry plus same-request replay without extra stock movement. Run the existing conflicting retry, legacy receipt and cash rules where covered, and use the same test to verify changed payload conflict if needed (FR-003, SC-002).
- [x] T004 [P] [US1] In `src/features/checkout/CheckoutPage.tsx` give initial load, re-entry, post-sale and explicit retry a tracked catalog readiness state. Guard against stale responses and block cart adds, scan mutation and submission while data is unavailable. Preserve the existing focus and scan guards (FR-001, FR-002, FR-005).
- [ ] T005 [US1] In `src/features/checkout/CheckoutPage.tsx` retain draft quantities and tender through refresh. Expose invalidated lines with remove/reduce controls, prevent silent omission or revival, and recompute the preview using refreshed prices. Preserve same-payload retry identity, success actions and search focus. Run quickstart steps 1–2 with the existing receipt UI (FR-001, FR-002, FR-003, FR-005, SC-001).

## Phase 4 — US2 Retrieve the intended saved receipt

**Independent test** With two saved receipts, run quickstart step 3 and verify that each unsuccessful lookup leaves zero stale actions.

- [x] T006 [P] [US2] In new `src/features/checkout/ReceiptsDialog.tsx` implement the session-local contract, reusing existing modal markup and CSS classes. Preserve numeric and full reference parsing. Clear the old result before validation or invocation, show explicit pending and error feedback, and render saved unit prices alongside quantities and totals. Keep owner actions tied to the visible receipt and preserve keyboard dismissal and focus behavior (FR-004, FR-005, FR-006, SC-003).
- [ ] T007 [US2] In `src/features/checkout/CheckoutPage.tsx` replace the inline receipt state and markup with `ReceiptsDialog`. Mount with null for general lookup or seed from the explicit last-sale action. Preserve checkout errors, return search focus, and refresh the catalog and clear any matching banner after the existing void succeeds. Run quickstart step 3 against the integrated app (FR-004, FR-005, FR-006, SC-003).

## Phase 5 — Cross-cutting validation

- [ ] T008 Run the full Rust suite, frontend build and quickstart steps 1–5 through normal entry points. Capture outcomes, including role enforcement, reversal date/stock and layout, in `specs/002-sales/validation.md` (FR-001–FR-006, SC-001–SC-005).
- [ ] T009 [Deferred] After app completion, qualify the release outside the implementation merge gates. Complete production issuer and installer work, then record x64 and x86 installers, per-architecture build/native and upgrade evidence, and low-end hardware qualification in `specs/002-sales/validation.md`. Use the deferred release qualification procedure in `specs/002-sales/quickstart.md` (FR-001, FR-003, FR-004, FR-005, FR-006).

T001 remains open (no native pre-change baseline recorded). T005, T007 and T008 remain open for the remaining native Windows WebView2 quickstart checks (after the confirmed owner happy-path smoke on `com.flowery.spec2demo`), while T009 stays deferred. See the [integration validation record](validation.md) for automated results, the confirmed native smoke, and the remaining native checks.

## Dependencies and Delivery

- T001 → T002. Then T003, T004 and T006 can start independently. T005 follows T004 in the checkout lane. T007 follows T005 and T006 after both lanes land. T008 follows T003 and T007. T009 is deferred until after app completion, outside the implementation merge gates.
- US1 can be validated and merged against the baseline receipts UI. The US2 component can be type-checked independently before wiring, then tested natively after T007. Use the [worktree handoff](worktree-handoff.md) for file ownership and merge order.
- Start with US1 checkout recovery and persistence coverage. Add US2 receipt isolation and then run the combined gate.

## Traceability

| Requirement | Tasks |
| --- | --- |
| FR-001 | T001, T004, T005, T008, T009 |
| FR-002 | T001, T004, T005, T008 |
| FR-003 | T002, T003, T005, T008, T009 |
| FR-004 | T001, T002, T006, T007, T008, T009 |
| FR-005 | T004, T005, T006, T007, T008, T009 |
| FR-006 | T002, T006, T007, T008, T009 |
| SC-001 | T005, T008 |
| SC-002 | T003, T008 |
| SC-003 | T006, T007, T008 |
| SC-004 | T008 |
| SC-005 | T008 |

## Prior Verification

Historical S01–S08 recorded direct sales, durable receipt retrieval, atomic persistence, retry, authorization, reversal and report-date coverage. S09–S10 used an isolated activated Windows installation. A cashier sold two units at EGP 100 each, took EGP 250 and received EGP 50 change. The receipt and remaining unit persisted across restart and update. The owner void restored stock to three and the day showed EGP 200 gross, EGP 200 refunds and zero net. This earlier evidence is preserved from the pre-planning Spec 2 tasks at `df2b7a3`.
