# Implementation Plan · Daily close and cash count

**Date** 2026-12-03 · **Status** Proposed

[Specification](spec.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Contracts](../operations-contracts.md)

## Summary

Use SQLite write transactions and authoritative date resolution. Use a fresh preview version or reject stale close requests. Authorize in Rust and add bounded typed errors. Show checkout closed-day feedback using the existing error path. Keep saved snapshots independent of report recalculation.

## Technical context and research

Use Flowery's existing Windows offline stack, React presentation, typed Tauri commands, Rust authorization and SQLite persistence. The baseline references in the specification identify existing behavior. T001 records the remaining implementation baseline and confirms applicable provisional choices.

## Constitution check

- Verify the complete Arabic RTL offline workflow with both roles. Keep licensing and the active activation issuer scope independent.
- Preserve auditable history, bounded inputs, role checks and atomic stock and money writes. Preserve old data through versioned migration and isolated restore verification wherever persisted data changes.
- Verify on the native Windows development baseline and record responsiveness. Low-end thresholds remain pending. Release x64/x86 installers and production activation issuer remain deferred.

## Project structure and delivery

- **US1.** Model day state and immutable close revisions in `src-tauri/src/services/day_close.rs` and a versioned migration in `src-tauri/src/db.rs`. Gate new checkout writes and reversals within their transactions. Implement owner count workflow in new `src/features/day-close/`.
- **US2.** Implement reopen and revision policy only after approval in the same day-close service and UI. Test close/void contention, migration and restore, including historical receipts predating day close.

## Dependencies

Backend close integration follows 007 checkout ownership release and the shared aggregation foundation from 009. Develop the new day-close UI separately against the contract. Verify 009 reconciliation after close integration. Follow the [handoff](../operations-index.md) for write ownership and merge gates.

## Verification

Use the [quickstart](quickstart.md), record baseline and fixture, and capture actual results and unresolved failures before integration.
