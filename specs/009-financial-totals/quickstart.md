# Verification Quickstart · Financial totals and cash reconciliation

[Specification](spec.md) · [Tasks](tasks.md) · [Fixture contracts](../operations-contracts.md)

Use a disposable local shop database on Windows with active local licensing and separate owner and cashier sessions. Disconnect networking during the walkthrough. Start from the agreed implementation baseline. Use the shared 2500 gross, 350 refund, 2150 net fixture and a refund-only date.

1. **US1.** Compare receipt totals to gross, run a same-day and cross-day void, and test negative net, empty dates, invalid dates, unauthorized access and restart. Acceptance requires the outcomes in the corresponding user story.
2. **US2.** Inspect an open day, closed revision and reopened day. Verify saved and live values are labeled correctly, variance sign matches the count difference, and receipt tender/change do not inflate totals. Acceptance requires the outcomes in the corresponding user story.

Run `pnpm build` for frontend changes and `cargo test --manifest-path src-tauri/Cargo.toml` for Rust changes. If persistence changes, exercise upgrade and validated restore using a copy of prior data. Record the tested commit, Windows build, fixture, actual outcomes and any deferred gates in `validation.md`. This planning document contains no execution evidence.
