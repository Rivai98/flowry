# Verification Quickstart · Physical QR and barcode scanner

[Specification](spec.md) · [Tasks](tasks.md) · [Fixture contracts](../operations-contracts.md)

Use a disposable local shop database on Windows with active local licensing and separate owner and cashier sessions. Disconnect networking during the walkthrough. Start from the agreed implementation baseline. One active sellable variant with SKU TEST-QR and barcode 001234567890, one archived variant, and one out-of-stock variant.

1. **US1.** Test a USB 2D keyboard-wedge unit offline with Enter and Tab, typing, paste, composition, repeat keydown and a modal. Record device model, firmware, Windows version and keyboard layout. Acceptance requires the outcomes in the corresponding user story.
2. **US2.** Try plain SKU QR, supported 1D label, unknown text, URL, invalid controls, overlong and ambiguous input. Scan the same code twice and switch context with a lookup pending. Verify the expected actions or visible failures. Acceptance requires the outcomes in the corresponding user story.

Run `pnpm build` for frontend changes and `cargo test --manifest-path src-tauri/Cargo.toml` for Rust changes. If persistence changes, exercise upgrade and validated restore using a copy of prior data. Record the tested commit, Windows build, fixture, actual outcomes and any deferred gates in `validation.md`. This planning document contains no execution evidence.
