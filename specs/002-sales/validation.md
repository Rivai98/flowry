# Spec 2 integration validation

Integration base `41f3ae1` with the T007 CheckoutPage change in this worktree. Automated checks ran on Windows 11 Pro x64 (build 26200), with Visual Studio 2022 tools 17.14.42, Rust 1.99.1, Node 26.13.0 and pnpm 12.14.0.

## Automated evidence

From the integration worktree, initialize the x64 toolchain and run the application gates:

```powershell
cmd.exe /d /c 'call "H:\Kontrol-Local-Dev\BuildTools\VC\Auxiliary\Build\vcvars64.bat" && call pnpm build && cargo test --manifest-path src-tauri/Cargo.toml'
```

If dependencies are missing, run `pnpm install --offline --frozen-lockfile` against a populated pnpm store. On this run the empty isolated store lacked `jiti@2.7.0`. The retry reused all 49 packages from a worktree-local copy of the existing store with zero downloads and the lockfile frozen. The copied cache now lives at the ignored path `src-tauri/target/spec2-pnpm-store`. The current dependency tree is ready for the parent run.

The combined command exited successfully. The frontend passed TypeScript checking and the Vite production build (2,202 modules transformed). The full Rust application suite passed 21 of 21 tests with Cargo offline. Coverage includes injected transaction rollback, same-request replay and conflicting payload rejection, cash and restart persistence, legacy and archived receipts, owner-only void and one-time stock restoration, and sales and refunds on their respective business dates.

T007 code review confirmed that general lookup opens with no saved result and the shortcut seeds the latest sale. Lookup and void errors belong to the dialog. On close, Checkout restores search focus when the catalog is ready. If a void refresh is still loading or needs a retry, the search field receives focus when it becomes available. A successful void reloads catalog values and clears the last-sale banner only for the matching sale. Checkout retains its separate sale and catalog feedback.


## Current integration rerun

The Windows x64 MSVC run passed all 23 Rust application tests with Cargo offline. The suite used isolated databases and covered sale rollback and replay, receipt persistence and legacy reads, owner-only void with one-time stock restoration, local-date reporting, and inherited, custom and migrated photo behavior. `pnpm build` passed TypeScript and the Vite production build. `git diff --check` passed.

Playwright ran the production frontend in a fresh headless Microsoft Edge context on Windows. The browser routed asset requests to the local build and used in-memory fixtures for Tauri IPC. The run exercised the app through sign-in, navigation and normal UI controls, without a live shop database.

- Owner and cashier opened directly to Checkout. The cashier run covered SKU search, Enter and Tab barcode scans, insufficient and exact tender feedback, the successful sale receipt shortcut, and new-sale clearing with search focus.
- Initial and re-entry catalog failures exposed Retry and blocked sale submission. Re-entry preserved the draft and EGP 450 tender. On retry, missing SKU-1 and reduced stock for SKU-2 required correction, and the refreshed EGP 125 price appeared in the total. Closing receipts preserved the catalog error.
- Numeric and full receipt references worked. Blank, malformed, missing and injected-failure queries removed stale detail and void actions. A pending command blocked Escape and backdrop dismissal. Idle Escape, close and backdrop restored search focus, and general lookup reopened empty.
- The cashier had no void or Settings action. An injected void failure retained the receipt. A successful void of an earlier receipt preserved the unrelated last-sale banner, and a successful void of the matching receipt cleared it.
- The bundled checkout thumbnail loaded. The inventory photo editor showed a decode error for an invalid image and converted a generated 400 × 200 PNG to a 256 × 128 WebP, then showed the saved fixture image in product details. Shared ScrollArea overflow supported keyboard Home/End and pointer thumb drag in Checkout.
- Receipt lookup, dialog bounds, horizontal page overflow and focus return passed at 760 × 640 and 1280 × 800 with 100% and 130% app zoom in light and dark themes.

The native Windows WebView2 walkthrough is partially verified: a user-confirmed owner smoke on disposable `com.flowery.spec2demo` passed, while the remaining native quickstart checks below are still open. Automated checks (23/23 Rust tests, `pnpm build`, `git diff --check`, and mocked headless Microsoft Edge) are complete; the remaining native gate covers the unexercised multi-role, fault-injection, legacy-fixture, restart, and viewport/zoom matrix items.

### Provenance and fixture status

Parent read-only git and file review confirmed:
- Integration base `41f3ae1`; T003 Rust rollback/replay/conflict fixture at `ebfa83b`; T004 and T005 implementation at `9a5afbd`; T006 `ReceiptsDialog` implementation at `8aea37c`; T007 integrated source and mock evidence documented in this file.
- Ignored fault-injection helper `src-tauri/target/spec2-gui-faults.js` is present on disk.
- Rust test `direct_checkout_preserves_legacy_shift_and_can_reverse_its_receipt` constructs legacy data in memory; no tracked ready GUI legacy fixture was found in the repository.
- A deterministic synthetic SQLite legacy QA fixture was generated under the ignored path `src-tauri/target/spec2-legacy-qa/`:
  - Generator: `src-tauri/target/spec2-legacy-qa/generate_fixture.py` (Python `sqlite3` + `src-tauri/migrations/0001_catalog.sql` through `007_store_identity.sql`, `PRAGMA user_version = 7`, deterministic Argon2id `m=19456,t=2,p=1` hashes).
  - Database: `src-tauri/target/spec2-legacy-qa/flowery.sqlite3` (`106496` bytes, verified identical across repeated runs with `sha256=4d32eb40e144aa95284b44b07bbf9951e7bbc1232749560e6dccbe165abf092b`, `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check` empty).
  - Isolated launch config: `src-tauri/target/spec2-legacy-qa/tauri.launch.json` (`identifier: "com.flowery.spec2legacyqa"`, Vite port `1424`).
  - QA-only credentials and seed data: owner `qa-owner` / `qa-owner-pass-2026`, cashier `qa-cashier` / `qa-cashier-pass1`; active variants `QA-SKU-A` (`3` units at `EGP 100.00`, barcode `6220000000011`), `QA-SKU-B` (`5` units at `EGP 125.00`, barcode `6220000000028`), and `QA-LEG-01` (`2` units remaining at `EGP 150.00`, barcode `6220000000035`); legacy open shift `id=1` (`opened_by=2`, `opening_float_minor=10000`, `closed_at=NULL`) and legacy sale `id=1` / `FL-00000001` (`total_minor=15000`, `tender_minor=20000`, `sold_at='2026-11-23 12:00:00'`, line snapshot `'سيروم فيتامين سي قديم / 30ml (Legacy Snapshot)'`).

### Confirmed native Windows WebView2 smoke (`com.flowery.spec2demo`)

User-confirmed native Windows WebView2 smoke on disposable `com.flowery.spec2demo` in dark theme at normal width (exact viewport dimensions, zoom level, and offline network status were not recorded):
- Owner signed in and opened directly to Checkout.
- `BLS-01` started with `11` units in stock; selecting 1 unit reduced available stock to `10` at unit price `EGP 210`.
- Tender `EGP 250` produced `EGP 40` change and saved receipt `FL-00000004`.
- The last-sale shortcut opened receipt `FL-00000004`.
- Numeric lookup `4` retrieved the same receipt `FL-00000004`.
- Owner void with a reason restored `BLS-01` stock to `11`, and focus returned to the search input.

Additional independently observed native evidence from parent (`com.flowery.spec2demo`):
- At `762px` width in light theme at both `100%` and `130%` zoom, pressing `Enter` in the receipt lookup field now submits valid `FL-00000004` after the fix.
- `Escape` and backdrop dismissal close the receipt dialog and return focus to the search input; full reference lookup (`FL-00000004`) and unknown lookup `99999999` clear the previous result.
- Scrollbar thumb drag is available in dark theme Checkout, narrow light Checkout, and the narrow light Inventory add-product variant dialog.
- SKU and Arabic name search found `BLS-03`, quantity limits blocked adding beyond the last available unit in the cart, insufficient tender `EGP 200` against `EGP 210` total was rejected, exact tender `EGP 210` yielded `EGP 0` change and saved a separate receipt `FL-00000005`, and **New Sale** removed the last-sale banner and returned focus to the search input.

### Native automation blockers

- `codex1` is blocked.
- The assistant environment cannot launch the native Windows WebView2 desktop window, write to `%APPDATA%`, or drive native desktop UI automation against WebView2 (and is also constrained from launching the app or touching `AppData` during preparation).
- As a result, launching the isolated legacy fixture (`com.flowery.spec2legacyqa`), cashier-role native walkthrough, DevTools `spec2Faults` injection, and live GUI legacy receipt void/reporting verification remain parent-executed.

### Isolated legacy QA fixture launch procedure (parent)

To run the synthetic legacy fixture without touching `com.flowery.desktop` or `com.flowery.spec2demo`:

```powershell
$qaDataDir = Join-Path $env:APPDATA "com.flowery.spec2legacyqa"
New-Item -ItemType Directory -Force -Path $qaDataDir | Out-Null
Copy-Item -Force "src-tauri/target/spec2-legacy-qa/flowery.sqlite3" (Join-Path $qaDataDir "flowery.sqlite3")
cmd.exe /d /c 'call "H:\Kontrol-Local-Dev\BuildTools\VC\Auxiliary\Build\vcvars64.bat" && set "FLOWERY_ALLOW_DEV_UNLICENSED=1" && call pnpm tauri dev --config src-tauri/target/spec2-legacy-qa/tauri.launch.json'
```

## Parent-only Windows GUI verification — partial (remaining native gate)

Use a disposable Windows VM or Windows account with WebView2 and the build prerequisites already available. Flowery uses the Windows roaming application-data folder under `com.flowery.desktop`. Use the disposable account or VM to isolate the database and WebView state. Start from a fresh profile or a disposable copy of an existing test shop. Record the Windows version, account role, fixture SKUs, receipt references and each observed result. Use a separate legacy test fixture for the legacy receipt step.

Run from the integration worktree in the disposable environment with local packages already available. Disconnect external networking for the offline walkthrough while keeping loopback available.

```powershell
cmd.exe /d /c 'call "H:\Kontrol-Local-Dev\BuildTools\VC\Auxiliary\Build\vcvars64.bat" && set "FLOWERY_ALLOW_DEV_UNLICENSED=1" && call pnpm tauri dev'
```

The repository's debug mode reads that setting at compile time. Run all five [quickstart steps](quickstart.md) and record the following:

1. **Checkout.** Seed an owner, cashier, and variants with unique SKUs and barcodes. Give SKU A three units at EGP 100 and SKU B enough stock for another sale and a multi-line draft. Sign in as cashier and verify direct Checkout entry, name/SKU lookup, Enter and Tab barcode scans and stock limits. Verify insufficient cash saves no sale, exact cash previews zero change, and two A units for EGP 250 produce EGP 50 change and leave one A unit. Verify the banner, the matching receipt shortcut, new-sale clearing, and search focus. Sign in as owner to confirm direct entry.
2. **Catalog recovery.** Inject the initial failure before sign-in, then retry. As owner create a draft and tender, visit Inventory, arm the next failure and return to Checkout. Confirm the draft survives and checkout cannot submit. On retry, simulate A missing or archived and B below its drafted quantity. Repeat with a valid repriced line. Confirm the affected lines stay identifiable, remove or reduce as required, and verify refreshed totals and tender preview. Reload the real catalog before saving against real stock and prices. While the catalog error is visible, open and close Receipts and confirm the catalog error persists.
3. **Receipts and focus.** Make two distinguishable sales and record both IDs and references. Reprice or archive a sold variant, restart and look up the first receipt by numeric ID and full reference. Check original descriptions, quantities, unit prices, amounts and tender/change. From a successful result, test blank/malformed input, a missing numeric ID, and an injected failure separately, restoring a valid result before each. During lookup and after each failure, confirm the previous detail and void action are gone. Retrieve the second receipt, dismiss with Escape, close button and backdrop in separate sessions, verify search focus, and confirm general lookup reopens empty. Check the last-sale shortcut before restart or after a fresh sale. Verify focus starts in the lookup field and Escape/backdrop cannot dismiss the dialog while a command is pending.
4. **Roles, void and reporting.** Retrieve a legacy receipt in the isolated legacy fixture. Verify cashier read access and absence of void and Settings actions. As owner, inject a failed void and check the dialog retains the receipt and the displayed error, with stock and banner intact. Then void an earlier sale while a different sale's banner is visible. Confirm stock refreshes and the unrelated banner remains. Void the sale represented by the banner and confirm that banner clears, stock is restored once, and reopening the receipt shows the reversal without a second void action. Compare day gross, refunds and net with the fixture. Run the Rust business-date check for different sale and refund dates.
5. **Layout.** At 1280×800 and 760×640, repeat confirmation, errors and receipt lookup at both 100% and 130% app zoom, in light and dark themes. Verify keyboard reachability and visible focus, readable mixed-script references, and the absence of clipped controls or horizontal page overflow.

### Temporary command fault controls

In the debug Vite run, open WebView2 DevTools with Ctrl+Shift+I and paste the contents of `src-tauri/target/spec2-gui-faults.js` into the Console. Wait for the async setup to finish. This ignored file wraps only the frontend catalog-list, receipt-lookup and void API calls. Node syntax and stub-API checks passed for one-shot errors, transformed and pass-through catalog results, and restoration. The WebView injection itself is pending the parent. Reinstall the controls after an app restart or reload.

```javascript
spec2Faults.failCatalog = true; // Arm before sign-in or before returning to Checkout.
spec2Faults.failReceipt = true; // Arm with a valid receipt visible, then submit another valid ID.
spec2Faults.failVoid = true; // Arm with a valid owner receipt visible, then submit a void reason.

// Replace these fixture SKUs with the seeded SKUs. Arm before clicking checkout Retry.
spec2Faults.mapCatalog = (items) => items.filter((item) => item.sku !== "SKU-A")
  .map((item) => item.sku === "SKU-B" ? { ...item, stockQuantity: 1 } : item);
// For a separate archived run, set archived: true on SKU A instead of filtering it out.
// For repricing, set priceMinor: 12500 on a valid line in a separate retry.
```

Each switch or transform is consumed by the next matching request. The injected errors wait 900 ms to expose pending UI, and catalog transforms change only the returned copy. Call `spec2Faults.restore()` when done, then leave and return to Checkout to fetch actual values. Verify `git diff --check` and use `git status --short` to inspect the handoff. No installer or activation evidence was collected for this integration run.
