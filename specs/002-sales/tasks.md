# Sales tasks

## Implemented

- [x] S01 Open to checkout after sign-in and allow sales without a manual shift.
- [x] S02 Search active stock, build a cart, take cash, and show change and the receipt reference.
- [x] S03 Save the sale, line snapshots, and inventory movements in one transaction and support safe checkout retries.
- [x] S04 Retrieve a saved receipt by number and authorize a single full owner void with a reason.
- [x] S05 Show owner daily gross sales, refunds, and net sales by local date.

## Automated validation

- [x] S06 Verify that a rejected line leaves no sale, a retry commits once, and a void restores stock once.
- [x] S07 Verify that archived variants are rejected for new sales, old receipt prices remain unchanged, and old sales can be reversed.
- [x] S08 Verify that the daily report uses the sale date for gross sales and the reversal date for refunds.

## Native Windows walkthrough

- [x] S09 In an activated desktop build, sign in as a cashier and record a cash sale. Check stock, change, and receipt after restarting.
- [x] S10 Sign in as the owner, retrieve the receipt, void it with a reason, and verify restored stock and daily totals through the desktop UI.

Windows verification used an isolated activated installation. A cashier sold two units at EGP 100 each, took EGP 250 and received EGP 50 change. The receipt and remaining unit persisted across restart and update. The owner void restored stock to three and the day showed EGP 200 gross, EGP 200 refunds and zero net.
