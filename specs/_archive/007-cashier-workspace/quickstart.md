# Verification Quickstart · Cashier workspace and sale finalization

[Specification](spec.md) · [Tasks](tasks.md) · [Fixture contracts](../operations-contracts.md)

Use a disposable local shop database on Windows with active local licensing and separate owner and cashier sessions. Disconnect networking during the walkthrough. Start from the agreed implementation baseline. Cashier and owner sessions, variant on hand 3, price 1000, tender 1200. Confirm receipt replay by request ID.

1. **US1.** Exercise Arabic keyboard navigation and focus return, duplicate scan handling, invalid quantities, catalog refresh failure, retry and discard. Test cashier role boundaries. Acceptance requires the outcomes in the corresponding user story.
2. **US2.** Check insufficient tender, stale stock or price, offline receipt lookup after restart, double submit, lost response replay, conflicting reuse and receipt void. Verify immutable receipt details and stock movement linkage. Acceptance requires the outcomes in the corresponding user story.

Run `pnpm build` for frontend changes and `cargo test --manifest-path src-tauri/Cargo.toml` for Rust changes. If persistence changes, exercise upgrade and validated restore using a copy of prior data. Record the tested commit, Windows build, fixture, actual outcomes and any deferred gates in `validation.md`. This planning document contains no execution evidence.
