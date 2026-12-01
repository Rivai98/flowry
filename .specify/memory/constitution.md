# Flowery Constitution

## I. Serve the shop floor

Flowery is an Arabic-first, right-to-left Windows desktop application for cosmetics shops. The first release prioritizes the daily sequence of catalog setup, receiving stock, checkout, voids and daily sales review. Kontrol is the reference for architecture and applicable operational workflows. Manual shifts, cash drawer reconciliation, Telegram and PlayStation operations are out of scope.

## II. Keep the shop operational offline

Use Tauri 2, Rust, React, TypeScript, Vite, Tailwind, pnpm and SQLite, consistent with Kontrol. Rust owns persistence, authorization and application rules. React calls typed Tauri commands. Use a separate application identifier and data directory, and version database migrations.

## III. Keep stock and money auditable

Record stock movements for receipts, adjustments, sold items and returns or voids. Commit each sale and stock decrement together. Reject insufficient stock at checkout. Preserve sale prices and quantities after catalog changes. Use integer minor currency units and record reversals with the actor, timestamp and reason.

## IV. Maintain independent licensing

Flowery verifies signed, product-specific licenses locally. The separate issuer holds signing authority. Keep private key material outside application bundles, repositories and test fixtures used by the desktop client. Use independent Flowery credentials and ensure licenses for other products are rejected.

## V. Validate complete workflows

Deliver and verify end-to-end slices through normal application entry points. Prioritize checkout integrity, role enforcement, database migrations and offline activation. Material feature work uses Spec Kit specifications, plans and tasks. Small fixes may be tracked directly with a concise acceptance check.

## VI. Distribute updates as local files

Use a versioned Windows setup executable for offline updates. Preserve the installation identity, stored business data and activation across compatible releases.

## Governance

Record scope or architecture changes in the affected specification and plan. Update this constitution when a principle changes, with a version and amendment date.

**Version** 1.1.0 | **Ratified** 2026-11-30 | **Last amended** 2026-11-30
