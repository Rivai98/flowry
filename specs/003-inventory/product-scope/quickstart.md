# Verification Quickstart · Product and variant catalog

[Specification](spec.md) · [Tasks](tasks.md) · [Fixture contracts](../../operations-contracts.md)

Use a disposable local shop database on Windows with active local licensing and separate owner and cashier sessions. Disconnect networking during the walkthrough. Start from the agreed implementation baseline. Product with two shades and one existing receipt referencing a variant. Preserve original receipt facts after price or archive changes.

1. **US1.** Create two variants offline. Retry with a duplicate SKU, duplicate barcode, or a negative opening count. Verify no partial records. Open an existing shop database and check product, receipt, and stock history references. Acceptance requires the outcomes in the corresponding user story.
2. **US2.** Check product photos across restart, then receive, adjust, archive and reactivate. Verify cashier search works and owner mutations fail for a cashier. Verify sale and void history survives product changes. Acceptance requires the outcomes in the corresponding user story.

Run `pnpm build` for frontend changes and `cargo test --manifest-path src-tauri/Cargo.toml` for Rust changes. If persistence changes, exercise upgrade and validated restore using a copy of prior data. Record the tested commit, Windows build, fixture, actual outcomes and any deferred gates in `validation.md`. This planning document contains no execution evidence.
