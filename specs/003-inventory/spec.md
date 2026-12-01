# Feature Specification · Inventory

**Feature** `003-inventory`
**Date** 2026-12-01
**Status** Draft for review

## First business feature proposal

Start with the owner’s path from opening Inventory to looking up a product with its first stock on hand. This proposal describes the walkthrough and acceptance criteria for review before further implementation. Existing inventory capabilities and their verification are recorded in the [implementation plan](plan.md).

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
