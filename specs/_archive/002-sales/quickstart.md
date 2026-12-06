# Quickstart: Validate Sales Checkout Reliability

Use a disposable Windows installation or VM with WebView2, Node/pnpm, Rust and MSVC build tools. Use a fresh Flowery profile in that environment. Seed an owner, cashier and two distinguishable active variants, one with three units priced at EGP 100. Preserve an isolated copy of a shop with a legacy receipt for upgrade checks.

## Build and run

From the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml
pnpm tauri dev
```

Use `FLOWERY_ALLOW_DEV_UNLICENSED=1` in the debug process only if needed for the development walkthrough. Use actual offline activation for packaged verification. Install build prerequisites before disconnecting the native walkthrough environment from the network.

## Walkthrough

1. **US1 happy path.** Sign in as cashier. Search by name and SKU, then scan a barcode using Enter and Tab in separate runs. Verify stock limits, insufficient tender leaves stock unchanged, exact cash previews zero change, and two EGP 100 items paid with EGP 250 give EGP 50 change, one unit remaining and a saved receipt reference. Verify last-sale actions and search focus. Repeat owner sign-in and verify direct checkout entry.
2. **US1 recovery.** In a disposable debug run, use a temporary local command-boundary stub to reject the next catalog list call, first during initial load and then on re-entry with a draft. Remove the rejection for the next call. Verify retry, retained tender and quantities, and blocked submission while unavailable. Return archived/missing and lowered-stock fixtures on successful retry. Confirm each line remains identifiable, must be repaired, and is never silently charged. Include a repriced valid line and verify the recalculated preview. Remove all temporary fault injection from the branch.
3. **US2 receipts.** Produce two distinct receipts. Restart. Retrieve the first by ID and by its full reference. Compare descriptions, quantities, unit prices, totals, tender and change after repricing or archiving the variant. With that result displayed, submit a malformed reference, a missing one, and an injected storage failure in separate runs. Verify no stale detail or void action remains. Retrieve the second, close and reopen general lookup to verify it starts empty. Check the last-sale shortcut separately.
4. **Preservation.** Retrieve a legacy receipt. As cashier verify read access and no void or Settings action. As owner void one receipt with a reason and confirm original quantities restore once. Compare the owner daily gross, refunds and net to the fixture. Use the Rust report test to verify that a reversal on a different local date is counted on the reversal date.
5. **Layout.** Repeat checkout confirmation, errors and receipt lookup at 1280×800 and the native Windows minimum of 760×640, at 100% and 130% zoom, in light and dark. Record keyboard focus, mixed-script references, and any clipped controls or horizontal page overflow.

## Deferred release qualification

After app completion, perform T009 and production issuer and installer work outside the implementation merge gates. For each architecture run the automated gates and native walkthrough on compatible Windows. Build version-matched x64 and x86 installers, for example with `pnpm tauri build --target x86_64-pc-windows-msvc` and `pnpm tauri build --target i686-pc-windows-msvc` using the matching toolchains and Flowery verification public key. Record artifact names, build/version, architecture, Windows version, clean install and real offline activation results. Upgrade a compatible prior installation in place using the local installer and verify activation, historical receipts, stock, new checkout and owner totals. Record low-end test hardware and agreed thresholds before qualification. Follow the [repository setup](../../README.md) for issuer prerequisites.
