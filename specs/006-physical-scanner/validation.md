# Validation baseline · Physical QR and barcode scanner

## Baseline inspected for T001

- Catalog uses `catalogApi.resolveCode(token, code)` from `src/features/catalog/api.ts`.
- The unchanged resolver contract is `ExactCodeResolution`: `found`, `archived`, `missing`, or `ambiguous`, with nullable `productId` and `item`.
- Catalog SKU and optional barcode editor fields currently cap identifiers at 64 characters. Inventory and Checkout scan handlers also use a 64-character client cap.
- Checkout already checks `cart quantity < item.stockQuantity` before adding one unit. Stock persistence and authoritative resolution remain in Rust.
- Existing screen handlers ignore repeat keydown and composition, and support Enter by default with Tab selectable.
- Current scan calls are offline Tauri invokes; no network transport is introduced.

## Provisional implementation decisions

- Scanner support remains focused keyboard-wedge input into the dedicated screen field. Enter/Tab semantics are exposed as reusable React keyboard handling; this task does not wire screens or alter focus outside those fields.
- Submitted values are trimmed, preserve leading zeroes, and reject control characters and values over 64 UTF-16 code units before calling the catalog resolver. Payloads remain inert text; URL, JSON, GS1 parsing, and normalization are not added.
- Each view can use a latest-request guard and invalidate it on context changes. This prevents stale lookup completions from mutating current UI. Separate deliberate scans should receive distinct requests; stock clamping remains enforced by the checkout consumer and Rust transaction.
- These choices operationalize the current 64-character field limit and existing resolver behavior. The spec still marks payload formats and scanner hardware/suffix open; no hardware compatibility claim is made.

## T001–T004 status

- T001 baseline and provisional implementation policy recorded.
- T002 reusable keyboard-wedge handler and catalog-facing resolver adapter implemented in `src/features/scanner/`.
- T004 request-generation guard and stock increment clamp helper implemented; existing screen wiring and resolver changes remain with T007/T008 and 007 ownership.

## Validation evidence

- `node --test src/features/scanner/scanner.test.mjs` passed all 11 cases on Node v26.13.0. Coverage includes configured Enter and Tab, empty Tab, IME composition, repeat keydown, embedded control characters, and request invalidation after a newer lookup or context change.
- `.\node_modules\.bin\tsc.cmd --noEmit` passed.
- Native Windows scanner walkthroughs and Inventory and Checkout integration remain pending. T003 and T005 retain their open acceptance checks.
