# Feature Specification · Physical QR and barcode scanner

**Feature** 006 · **Date** 2026-12-03 · **Status** Proposed planning scope

[Approved contextual scanning and terminators](../003-inventory/spec.md) govern this proposal. The [product supplement](../003-inventory/product-scope/spec.md) owns catalog identifiers.

[Operations index](../operations-index.md) · [Shared contracts](../operations-contracts.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md)

## User Scenarios & Testing

### US1 · Scan a code on the intended screen (P1)

An operator can scan into the dedicated lookup field using a physical 2D keyboard-wedge scanner.

**Independent acceptance.** With lookup focused, Enter resolves a scan by default and configured Tab resolves once without traversing the form. Composition and repeat keydown do not resolve. With quantity, tender, or a dialog field focused, scanning does not invoke lookup.

### US2 · Resolve a scan to exactly one variant (P2)

The same supported payload identifies a variant in Inventory and adds one unit in Sales when eligible.

**Independent acceptance.** Read a packaging barcode with leading zeros and a QR containing a supported SKU. Inventory highlights the matching shade or size. Sales adds one unit per deliberate scan within available stock. Unknown, malformed, ambiguous, stale and archived checkout results leave the cart unchanged.

## Requirements

- **FR-001.** Use focused keyboard input and a configured Enter or Tab terminator. Interpret typed and scanned text identically regardless of typing speed. Keep normal focus traversal outside the dedicated input. Retain manual lookup and show an Arabic notice for failed scans.
- **FR-002.** Propose exact plain SKU or packaging barcode payloads for QR and supported 1D symbols. Trim outer whitespace, preserve leading zeros, reject control characters and oversized inputs and resolve against catalog identifiers. Treat payloads as inert text. Keep unmatched text visible. Reject ambiguity across namespaces without silently selecting a variant.

### Key entities

Scanner input is a text event plus terminator and screen context. Lookup produces a variant ID, parent identity and sellability or an explicit no-match, invalid or ambiguous outcome.

## Success criteria

- **SC-001.** Pass all US1 and US2 acceptance scenarios offline on the Windows development baseline, including permission and failure checks.
- **SC-002.** Every rejected or retried action in the [verification walkthrough](quickstart.md) produces the stated outcome and preserves the expected durable records.

## Assumptions

USB 2D HID keyboard wedge is the first candidate. Plain identifier mapping is provisional. Camera, serial/COM, vendor SDKs, proprietary transports, GS1 parsing, structured JSON and URL mapping are deferred. Bluetooth is outside initial hardware qualification.

## Clarifications pending

Which scanner model, firmware, Windows keyboard layout and suffix will be used? Are labels plain SKU or packaging barcode, GS1, URL or another format? Is USB-only coverage sufficient for initial deployment?

No answers were recorded on 2026-12-03. Proposed policy requires confirmation before implementation relies on it.
