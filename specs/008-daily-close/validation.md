# Validation · Daily close and cash count

## T001 implementation baseline

- Date: 2026-12-03
- Frontend baseline: Vite + React 19 + TypeScript 6, with the existing RTL Flowery design tokens and `formatMoney` minor-unit formatter.
- Fixture: one shop, one drawer, business date `2026-12-03`, expected cash `2650.00 EGP`, counted cash `2600.00 EGP`, variance `-50.00 EGP`.
- UI contract: `DayClosePreviewData` is injected by the caller. `DayClosePreview` emits `DayCloseSubmission` through an optional callback. No command, persistence, reopen, or shell registration is included in T007.

## Provisional policy gates

- Aggregate count is represented as one nonnegative integer amount in minor units. Zero is valid.
- A nonzero variance requires a discrepancy reason before the preview can be submitted.
- The UI presents one shop, one drawer, and one calendar-date preview. Time-zone, midnight cutoff, multi-till/shift counting, denomination/blind count, reopen window, and backdated-close policy remain pending approval.
- Owner authorization, durable snapshots, duplicate submission handling, stale previews, competing sales, closed-day write rejection, and reopen history require the backend work owned by T002/T004.

## Evidence status

- `pnpm build`: passed on 2026-12-03. TypeScript check and Vite production build completed successfully.
- Native Windows walkthrough and persistence evidence: pending T002/T003/T004/T005 integration.

## Draft verification · 2026-12-06

- The UI fixture exposed expected cash as 2500.00 EGP (opening 500.00 + sales 2250.00 − refunds 250.00), inconsistent with the approved-in-draft shared 2650.00 / 2600.00 / −50.00 example. Corrected its displayed sales/refund inputs to 2500.00 / 350.00, yielding expected 2650.00 EGP; a 2600.00 count yields −50.00 EGP. Zero count remains valid and yields a negative variance with expected cash above zero.
- `pnpm build`: passed on 2026-12-06 after the fixture correction (TypeScript check and Vite production build).
- Policy choices, persistence, native walkthrough and command wiring remain pending.
