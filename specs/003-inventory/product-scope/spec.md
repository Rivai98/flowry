# Feature Specification · Product and variant catalog

**Feature** 003 · **Date** 2026-12-03 · **Status** Proposed planning scope

[Approved inventory decisions](../spec.md) and their [prior implementation evidence](../plan.md) govern this supplement. It preserves the approval of the catalog walkthrough and the later product decisions.

[Operations index](../../operations-index.md) · [Shared contracts](../../operations-contracts.md) · [Plan](plan.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md)

## User Scenarios & Testing

### US1 · Create a product and its sellable variants (P1)

An owner can create a product with shades and sizes and enter opening stock while saving.

**Independent acceptance.** Save a product with two variants, opening quantities 3 and blank, and verify quantities 3 and 0, one attributable receipt for +3, and no partial product or stock data when either write fails.

### US2 · Find and maintain products (P2)

Owners can inspect and maintain variants from a product card. Cashiers can view and search the catalog.

**Independent acceptance.** Search a variant SKU or barcode and land on the parent card and matching variant. Verify main photo, override and placeholder states. Check owner-only mutations using both roles.

## Requirements

- **FR-001.** Preserve product grouping and stable variant identity. Generate an editable unique SKU by default, allow an optional separate packaging barcode and validate both identifiers authoritatively. Persist product, variants and any opening quantities together. Preserve existing price, low-stock threshold and whole-unit rules.
- **FR-002.** Show one card per product and use الدرجات والأحجام for variants. Apply product main photo, optional variant override and placeholder fallback. Keep receiving, adjustments with reasons, low-stock indicators, price changes and archive/reactivate available to owners. Keep archived variants out of new sales and preserve history.

### Key entities

Product groups variants. Variant owns SKU, optional barcode, unit price, stock, threshold, archive state and optional image. Stock movement records variant, operator, timestamp, signed quantity and source. Historic rows retain their variant IDs.

## Success criteria

- **SC-001.** Pass all US1 and US2 acceptance scenarios offline on the Windows development baseline, including permission and failure checks.
- **SC-002.** Every rejected or retried action in the [verification walkthrough](quickstart.md) produces the stated outcome and preserves the expected durable records.

## Assumptions

Preserve existing catalog search, opening quantity and image decisions. Keep existing receipt-backed adjustments and archive behavior. Batch, expiry and supplier purchasing remain deferred.

## Clarifications pending

Confirm the low-end Windows PC profile and threshold for product card and search qualification. Confirm the desired owner workflow for merging or renaming existing shade/size labels if a concrete need arises. Keep merge out of this slice.

No answers were recorded on 2026-12-03. Proposed policy requires confirmation before implementation relies on it.
