# Checkout Contracts

## Existing desktop boundary

The desktop commands in `src-tauri/src/main.rs` stay registered with their existing Rust authorization and license checks.

| Command | Request | Result and access |
| --- | --- | --- |
| `checkout_complete_sale` | `{ token, input: { requestId, tenderMinor, lines: [{ variantId, quantity }] } }` | Receipt for authenticated owner or cashier on an active license. Authoritative stock, archive and cash checks. Rust accepts 1–200 submitted lines, positive quantities and variant IDs and a nonblank request ID up to 128 bytes. |
| `checkout_receipt` | `{ token, saleId }` | Receipt for signed-in owner or cashier on an active license. `sale_not_found` for a missing sale. |
| `checkout_void_sale` | `{ token, saleId, reason }` | Receipt with reversal metadata for owner. Existing `owner_required` and `already_voided` apply. Rust checks trimmed nonempty reason up to 1,000 bytes. |
| `reports_daily` | `{ token, localDate }` | Existing owner-only date report with `localDate`, `grossMinor`, `refundMinor` and `netMinor`. Date uses canonical `YYYY-MM-DD` and Windows local time. |

Receipt includes `saleId`, `reference`, `totalMinor`, `tenderMinor`, `changeMinor`, `soldAt`, `lines` (variant ID, description, quantity and unit price in minor units) and nullable `void` (operator ID, reason and timestamp). Reuse `checkoutError` for command feedback. Stock errors, insufficient tender, request conflicts, invalid input and storage failures do not indicate success.

## Checkout view

- Catalog states are loading, ready and failed. Failed shows retry on initial load and subsequent refresh. Loading or failed prevents sale submission and scan mutation. A successful response becomes the source for the current preview and invalid-line indicators. While an invalid line remains, disable submit and offer a correction for that line.
- Preserve the existing scanner character and terminator handling, stale-response guard, pending-scan submit guard, and stock clamping for incremental adds. A stale scan result must not clear a different query.
- Scope checkout and receipt errors to their own operations. Closing receipts must not clear a checkout catalog error.

## Proposed receipt dialog integration

`ReceiptsDialog.tsx` exports `ReceiptsDialog` with props `token: string`, `isOwner: boolean`, `initialReceipt: Receipt | null`, `onClose: () => void`, and `onVoided: (receipt: Receipt) => void`. Mount for one dialog session. The checkout parent passes null for general lookup and the saved result for the last-sale shortcut.

The dialog owns lookup parsing, result, error, pending, keyboard dismissal and focus. On submitted lookup, clear the prior detail and error before parsing. Accept the existing positive safe numeric ID or case-insensitive `FL-` reference with optional leading zeroes, using ASCII digit entry as in the baseline. Show only the current successful result. Keep previous valid detail on a failed void, and replace it with the returned voided result on success. Disable close and conflicting actions during a command. Honor the existing backdrop/Escape conventions when idle and return focus to search when closed. Ignore callbacks from a stale session. `onVoided` lets Checkout refresh stock and clear a matching last-sale banner.
