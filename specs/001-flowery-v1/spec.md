# Feature Specification: Flowery v1

**Created**: 2026-12-08  
**Status**: Draft for product review

Flowery is an offline Arabic right-to-left Windows app for a cosmetics shop. The owner manages products, purchases, and reports. The owner and multiple cashiers share one sales device and take turns using it.

## User Scenarios & Testing

### 1. Prepare the shop and receive stock

The owner records products and their sellable variants, sets selling prices, and receives stock against a supplier purchase invoice. A cashier signs in with their own account when taking over the device.

1. Given two sellable variants of one product, when the owner sets their prices and receives five units of one variant against a supplier invoice, then the invoice identifies the supplier, variant, quantity, and purchase cost. Only the received variant's balance increases by five.
2. Given two cashier accounts on the same device, when the second cashier takes over and completes a sale, then the sale records the second cashier and the shared stock reflects both cashiers' completed sales.

### 2. Take cash and issue a receipt

The cashier finds a sellable variant, adds it to the sale, enters the cash received, and completes the transaction. The customer can receive a printed copy if a thermal printer is available.

1. Given four units in stock at EGP 12.50 each, when the cashier sells one and enters EGP 20.00 cash, then the app shows EGP 7.50 change, saves one receipt, records one sale, and leaves three units in stock.
2. Given stock of four units, when the cashier requests five, or tenders less than the amount due, then the sale is refused and no receipt, cash movement, or stock deduction is recorded.
3. Given a completed sale, when the cashier submits its completion request again, then the original recorded result is returned and stock and totals reflect one sale. After reopening the app, the saved receipt can be retrieved by its reference without internet access.
4. Given a saved receipt and an available 80 mm thermal printer, when printing is requested, then the printed Arabic receipt shows the same reference, items, quantities, and totals as the saved receipt. If the printer is unavailable, the saved sale remains complete and its receipt can be printed later.
5. Given a receipt already on screen, when a subsequent lookup fails, then the app reports the failure and clears the previous receipt and its actions.

### 3. Return or exchange items

The shop looks up the original sale, selects the units being returned, and records a full return, a partial return, or an exchange.

1. Given two units sold at EGP 50.00 each, when one unit is returned, then the cash refund is EGP 50.00, the other unit remains eligible for return, and the original receipt retains its original prices and quantities. A full return can refund all remaining eligible units.
2. Given an eligible return worth EGP 50.00, when an EGP 65.00 replacement is selected, then the cash difference due is EGP 15.00. If the replacement costs EGP 40.00, the refund due is EGP 10.00.
3. Given that all units from a sale have already been returned, when another return is attempted, then it is refused with no new refund or stock change. A successful return or exchange identifies the original sale and the operator.
4. Given a returned item eligible to go back into sellable stock and an exchange for an in-stock replacement, when the exchange completes, then incoming and outgoing quantities and the cash difference are recorded together. If the replacement cannot be supplied, the exchange leaves money and stock unchanged.

### 4. Monitor expiry and review the day

The shop records expiry information for products it wants to monitor. The owner reviews the day's recorded sales and a profit report based on the shop's recorded prices and costs.

1. Given a product with a recorded expiry date, when the configured test date enters the agreed warning window or reaches expiration, then the app identifies the product, distinguishes the two states, and provides an audible alert. The warning window and alert behavior remain open for review.
2. Given two cash sales of EGP 40.00 and EGP 60.00 and an EGP 10.00 cash refund in the reporting day, when the owner opens the day's summary, then the recorded values reconcile to EGP 90.00 net sales.
3. Given a sold item priced at EGP 100.00 with a single applicable purchase cost of EGP 80.00 and no returns, when the owner views the profit report, then it shows EGP 20.00 gross profit for the item. The calculation when costs differ remains open for review.

## Requirements

| ID | Requirement |
| --- | --- |
| FR-001 | Support separate owner and cashier accounts on a single shared Windows sales device. Attribute completed sales and reversals to the responsible operator. |
| FR-002 | Support a product catalog with sellable variants, owner-entered prices, stock balances, and keyboard-first product lookup. Finalize barcode handling after the shop confirms its labeling. |
| FR-003 | Record each stock receipt with its supplier, purchase invoice, variants, quantities, and purchase costs. Apply receipt quantities to stock once. |
| FR-004 | Complete cash-only sales with stock validation, exact tender and change, a durable saved receipt, and duplicate-submission protection. Save the sale and deduct stock together. |
| FR-005 | Support receipt lookup and optional printing to an 80 mm thermal printer. Keep receipt records independent of printer availability and preserve historical sale prices and quantities. |
| FR-006 | Support full and partial cash returns and exchanges linked to the original sale. Cap returns at quantities actually sold and still eligible. Record resulting cash and stock changes together. |
| FR-007 | Provide audible alerts for approaching expiry and expired products. Keep batch allocation out of checkout. |
| FR-008 | Provide an owner-facing daily sales summary and gross profit report from recorded sales, returns, and purchase costs. |
| FR-009 | Keep the daily workflows usable offline in a coherent Arabic right-to-left interface. Keep product search, cash entry, receipt lookup, and the result of each action clear. |

## Scope

**In scope** — One shop and one shared sales device, owner and cashier accounts, product and stock management, supplier purchases, cash sales and receipts, optional thermal printing, returns and exchanges, product expiry alerts, a daily sales summary, and a gross profit report.

**Out of scope for v1** — Multi-device sales and synchronization, non-cash payments, discounts, customer records and loyalty, A4 receipt printing, batch tracking and allocation, cash drawer counts, and shift reconciliation.

## Open Decisions

These items remain open for review. The acceptance scenarios above use small test fixtures and establish no shop volume or hardware targets.

| Decision | What it affects |
| --- | --- |
| Typical and peak sales volume, catalog size, target Windows version and PC hardware | Qualification workload, acceptable response times, and the device used to verify them |
| Actual barcode coverage and whether variants share codes | How a scan identifies a sellable variant and which manual lookup and scanner scenarios need verification |
| Thermal printer model and connection | Compatibility and native Windows printing checks for the agreed 80 mm format |
| How the shop records expiry when units of one product have different dates, warning lead time, and when sound repeats or is acknowledged | Accuracy and usefulness of expiry alerts within product-level monitoring |
| Return and exchange permissions, eligibility rules, and which returned items may reenter sellable stock | Cashier authority, refund validation, and sellable stock adjustments |
| Cost basis when purchase prices change and profit treatment of returns or exchanges | Reproducibility of the profit report |
| Which transactions count toward a reporting day at the date boundary | Completeness of the daily sales summary |
| Backup and restore, offline activation, and local updates as first-release product scope | Which operational workflows need separate acceptance criteria |

## Success Criteria

- **SC-001** — Complete a purchase receipt, a cash sale, and a receipt lookup on one Windows device with no internet connection. The received quantity, sale deduction, and saved receipt must reconcile before and after reopening the app.
- **SC-002** — Pass the checkout scenarios for insufficient stock, insufficient cash, duplicate submission, failed lookup, and unavailable printer with no unintended sale, stock, or receipt changes.
- **SC-003** — Pass full return, partial return, and exchange scenarios, including cash due in both directions and refusal to return more than the remaining eligible quantity.
- **SC-004** — Verify a near-expiry and an expired product each produce the correct visible status and audible alert once the alert policy is agreed. Verify the daily sales summary and profit report against known totals for the agreed policies.
- **SC-005** — Print a saved receipt on a supported 80 mm thermal printer and match its reference, line quantities, and monetary totals to the saved transaction.
