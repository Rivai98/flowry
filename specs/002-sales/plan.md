# Sales implementation plan

## Desktop flow

The Arabic RTL sales page loads the active catalog, maintains the cart, and uses a cash tender form. It displays the most recent sale and opens receipt lookup on demand. Owner reporting lives in settings. An active device license and signed-in session gate the Rust entry points.

- [Checkout page](../../src/features/checkout/CheckoutPage.tsx)
- [Sales client](../../src/features/checkout/api.ts)
- [Reports page](../../src/features/administration/AdministrationPage.tsx)

## Data and behavior

The Rust checkout service uses integer minor units and reads the current catalog and stock before accepting new sales. A single SQLite transaction writes the sale, receipt line snapshots, stock decrements, and stock movements. The saved request ID supports retries for the same operator, tender, and cart.

The void command authorizes the owner in Rust. It writes one reversal per sale and restores stock in one transaction. The daily report sums sales and reversals on their respective dates in Windows local time.

The SQLite sales schema still has a legacy shift reference. Direct sales use an internal grouping row and existing sales retain their original references. Old receipts remain searchable and eligible for reversal.

- [Checkout service](../../src-tauri/src/services/checkout.rs)
- [Reporting service](../../src-tauri/src/services/reports.rs)
- [Sales and receipt schema](../../src-tauri/migrations/002_checkout.sql)

## Validation

Automated checks cover the Rust transaction and role rules, receipt stability after archiving, legacy compatibility, and report dates. The native Windows walkthrough verified cashier checkout, receipt persistence across a local update, owner reversal and daily totals. See [tasks](tasks.md).
