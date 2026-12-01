# Sales specification

Flowery opens to sales after sign-in. The owner and cashier can complete a cash sale directly. No opening float, shift opening, shift closing, or drawer reconciliation is required.

## Checkout and receipts

1. Find an active variant by name, SKU, or barcode, add it to the cart, and set the quantity. Flowery displays the total in Egyptian pounds.
2. Enter the cash received and confirm the sale. Flowery shows the reference and change. Open the receipt to see its number, lines, total, amount received, and change. The receipt can be retrieved by number after reopening the app.
3. Checkout rejects an unavailable variant, insufficient stock, or insufficient cash. A rejected checkout changes neither sales nor stock. A retry with the same request and cart returns the original receipt without charging stock twice.
4. A receipt retains the purchased descriptions, quantities, and unit prices. Later price or archive changes preserve the original sale.

## Voids and daily totals

1. The owner can find a completed receipt and void the sale with a reason. Flowery records a full cash refund and restores the original quantities. The receipt remains available with its reversal record.
2. Flowery rejects a cashier void and any repeat void of the same sale.
3. The owner chooses a date in report settings and sees gross sales, refunds, and net sales for that local Windows date. A refund affects the day it is recorded. Net sales equal gross sales minus refunds.

Card payments, partial returns, dedicated printing, and fiscal integration remain outside this feature.

See the [shop specification](../001-cosmetics-shop/spec.md), [inventory](../003-inventory/spec.md), and [activation](../004-activation/spec.md).
