# Data Model: Sales Checkout Reliability

The existing SQLite schema in `src-tauri/migrations/002_checkout.sql` remains the persistence contract.

| Entity | Identity and relationships | Invariants |
| --- | --- | --- |
| Active catalog variant | Existing product variant ID. A draft refers to this ID. | Current unit price in minor units, active/archive status and available stock come from the catalog and are validated again by Rust at sale time. |
| Checkout draft | In-memory draft for the current operator and checkout session. Variant ID → positive quantity, with last-known labels for unavailable lines. | Tender preview uses current integer minor units. A missing/archived variant blocks sale until removed. A quantity above current stock blocks sale until reduced or removed. Refresh does not silently drop or resurrect a line. |
| Submission identity | Unique `sales.request_id` plus the original operator, tender and normalized quantities. | Same identity and payload return the original receipt, including current reversal metadata if present. Same ID with a different operator, tender or cart conflicts. |
| Sale | Positive SQLite ID, operator, UTC persistence timestamp, total, tender and legacy shift FK. | `FL-` followed by ID padded to at least eight digits. Change is tender minus total. Direct sales use the existing internal group row. Historical shift references remain intact. |
| Sale line snapshot | One row per sale and variant. | Description, quantity and unit price record the completed purchase and survive catalog edits. |
| Stock movement | Linked to sale, actor and variant. | Sale writes negative deltas. Existing void writes positive deltas with the reason. Each set of movements commits with its corresponding sale or reversal. |
| Sale void | Zero or one row per sale. | Existing owner-only full reversal records actor, timestamp and trimmed reason. Original sale remains readable. |
| Daily sales summary | Derived for a Windows-local calendar date. | Gross is sale totals on that date. Refunds are original totals of sales reversed on that date. Net equals gross minus refunds. |

Draft → rejected/recoverable or completed. A successful completion clears the draft and displays its saved receipt reference. A saved sale can acquire one reversal. Loading or failed receipt lookup holds no selected receipt.
