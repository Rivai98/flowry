# Feature Specification · Inventory

**Feature** `003-inventory`
**Date** 2026-12-01
**Status** Approved (catalog-only walkthrough verified)

## First business feature

Start with the owner’s path from opening Inventory to looking up a product with its first stock on hand. The walkthrough below defines the approved catalog scope. Existing inventory capabilities and their verification are recorded in the [implementation plan](plan.md).

1. In Inventory, the owner selects Add item and enters the product name, brand, variant label, SKU and selling price. The barcode is optional. The owner can set a low-stock threshold.
2. The owner can choose a built-in cosmetic image, select a local product photo, or leave the image empty. Show a thumbnail preview for either image source and a neutral placeholder when the owner skips the image.
3. The owner saves the item. The catalog lists the variant with its price, image or placeholder, and zero stock. The owner searches for it by product name or SKU, or by barcode when one was supplied.
4. On that variant, the owner selects Receive stock, enters the initial quantity and saves. The catalog shows the new on-hand balance. The movement history shows the initial receipt with the quantity, operator and timestamp.

### Review acceptance

- Run the walkthrough once with a built-in image, once with a local photo, and once with no photo. Each saved variant remains searchable and renders its image or placeholder after leaving and reopening Inventory. The flow works offline.
- Creating a duplicate SKU or a duplicate supplied barcode is rejected. A photo can be skipped without blocking save.
- For a newly saved variant, receiving 3 units raises the balance from 0 to 3 and creates one receipt movement for +3. A zero or negative receipt quantity leaves the balance and history unchanged.
- A cashier can view and search the saved items. The owner’s add and receive actions require an owner session.

## User scenarios and acceptance

1. **Set up a sellable variant.** The owner creates a variant with product and brand names, a variant label, a SKU, an optional barcode, a price and a low-stock threshold. Reusing a SKU or a supplied barcode is rejected. Owners and cashiers can find active variants by product, brand, variant name, SKU or barcode.
2. **Maintain stock.** With 5 units on hand, the owner receives 4 and records a downward adjustment of 2 with a reason. The balance becomes 7, and the ledger shows both movements with quantities, timestamps and the operator. An adjustment below zero leaves balance and history unchanged. A cashier cannot create variants, change prices, record stock movement or inspect the movement ledger.
3. **Identify low stock and retire variants.** An active variant at or below its threshold shows a low-stock indicator. The owner can change its price and archive or reactivate it. Archived variants are accessible through the owner’s archive filter and unavailable for new sales. Owners can still inspect their historical movements.
4. **Reconcile checkout with inventory.** A completed sale decreases stock and records a movement. An eligible full void adds back the original quantity. Original receipt prices and quantities remain available after a price change or archive. See [Sales specification](../002-sales/spec.md).
5. **Variant image customization and offline rendering.** When creating or editing a variant, the owner can optionally attach a product image: either by selecting an offline built-in cosmetic icon (lipstick, nail polish, perfume, mascara, cream, serum) or uploading a local custom photo (JPEG, PNG, WebP) resized compactly in-browser to <= 256px WebP and stored directly in SQLite. Historical variants and records without images render a neutral placeholder. The owner can replace or clear the image at any time. Cashiers see the thumbnail in the catalog table without permission to mutate it. Bulk catalog listings and sales transactions remain compact and performant.

## Scope

The first walkthrough covers one shop, whole units, product and variant entry, optional imagery, search and initial stock receipt. The remaining scenarios describe existing inventory capabilities. Batch, expiry and supplier purchasing are deferred. Physical count corrections are entered as stock adjustments.

## Clarifications

### Session 2026-12-01

- **Confirmed engineering and release principles** (aligned with `.specify/memory/constitution.md` v1.2.0):
  - **Structured, maintainable engineering**: Keep Rust as the authority for persistence, role enforcement, SKU/barcode uniqueness, and bounded image/input validation behind typed Tauri commands, with React handling presentation only.
  - **Windows and offline reliability**: Keep all `003-inventory` catalog, image, and stock workflows 100% offline on Windows with isolated application identity/data directory and versioned migrations.
  - **Transaction integrity**: Keep stock receipts, adjustments, sales, and voids atomic with `stock_movements` in SQLite so failed writes never leave partial balance changes.
  - **Safe recoverable backups and local updates**: Keep SQLite backup export non-destructive, validate and migrate prior-schema candidate backups (e.g., v4 to v5) in temporary snapshots with integrity/foreign-key checks and pre-restore recovery copies before replacing live data, and preserve shop data and compatible licenses across local offline Windows updates.
  - **Performance qualification on low-end PCs**: Keep catalog queries, paged movement histories, and `<= 256px` / `<= 64KB` WebP thumbnails compact, and require qualification against the target low-end Windows PC profile once confirmed.
  - **Reproducible architecture-specific Windows release gates**: Release requires reproducible architecture-specific Windows verification gates. **Windows x64 (`x86_64`) is confirmed as always required for release.** Existing `003-inventory` approval status, feature numbering (`001`–`005`), and prior Windows verification evidence recorded in [plan.md](plan.md) and [tasks.md](tasks.md) are preserved.
- **Material open choices (Pending — Not Shipped / Not Implemented)**:
  - **Target low-end PC baseline (Pending)**: Exact target low-end Windows PC hardware specification and measurable performance qualification thresholds remain to be confirmed with the user.
  - **32-bit / x86 Windows architecture scope (Pending)**: User wording regarding 32-bit/x86 (`60x` or `32x` and both) is ambiguous and needs explicit clarification. Do **not** claim that x86/32-bit Windows builds ship already or promise technical support for them without explicit confirmation and dedicated architecture-specific release validation.
  - **QR / 2D barcode scanning exploration (Pending / Idea Only — No Implementation or Commitment)**:
    - *Exploratory starting point*: First evaluate a standard **USB 2D scanner acting as keyboard input (HID wedge)** feeding the existing catalog/checkout lookup path before considering any camera or custom hardware integration.
    - *Safety and intent constraints (for future scoping)*: Any future QR handling must safely process arbitrary QR text payloads (bounded length, control-character/encoding sanitization, no execution of URLs/paths/commands, and clean non-destructive handling when unmatched) and preserve operator scanning intent (reliable focus/delimiter handling so rapid scan input targets lookup rather than corrupting quantities or unrelated fields).
    - *Unresolved questions*: Supported QR payload formats (plain SKU/barcode vs structured/GS1/URL/JSON text), target scanner hardware model and suffix/Enter configuration, and exact operator flows (catalog lookup, variant barcode entry, and/or checkout scan) remain open for clarification; no QR implementation or delivery commitment is made here.
