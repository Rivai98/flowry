# Verification Quickstart · Daily close and cash count

[Specification](spec.md) · [Tasks](tasks.md) · [Fixture contracts](../operations-contracts.md)

Use a disposable local shop database on Windows with active local licensing and separate owner and cashier sessions. Disconnect networking during the walkthrough. Start from the agreed implementation baseline. Use the 2650 expected / 2600 counted fixture in the shared contract and native Windows boundary checks near local midnight.

1. **US1.** Close a day with activity and a zero-activity day. Check invalid inputs, unauthorized requests, stale preview, duplicate retry and competing sale/close. Restart and inspect the saved snapshot. Acceptance requires the outcomes in the corresponding user story.
2. **US2.** Verify cashier rejection, old-date reopen rejection, reclose history, same-day close blocking a new void, later open-day void and replay of a sale already saved. Acceptance requires the outcomes in the corresponding user story.

Run `pnpm build` for frontend changes and `cargo test --manifest-path src-tauri/Cargo.toml` for Rust changes. If persistence changes, exercise upgrade and validated restore using a copy of prior data. Record the tested commit, Windows build, fixture, actual outcomes and any deferred gates in `validation.md`. This planning document contains no execution evidence.
