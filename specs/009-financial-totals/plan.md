# Implementation Plan · Financial totals and cash reconciliation

**Date** 2026-12-03 · **Status** Proposed

[Specification](spec.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Contracts](../operations-contracts.md)

## Summary

Reuse current Rust owner checks, SQLite event-date aggregate and money formatter. Use integer minor units and checked arithmetic. Keep the aggregation separate from close commands so both use one definition. Inspect representative local history for bounded responsiveness.

## Technical context and research

Use Flowery's existing Windows offline stack, React presentation, typed Tauri commands, Rust authorization and SQLite persistence. The baseline references in the specification identify existing behavior. T001 records the remaining implementation baseline and confirms applicable provisional choices.

## Constitution check

- Verify the complete Arabic RTL offline workflow with both roles. Keep licensing and the active activation issuer scope independent.
- Preserve auditable history, bounded inputs, role checks and atomic stock and money writes. Preserve old data through versioned migration and isolated restore verification wherever persisted data changes.
- Verify on the native Windows development baseline and record responsiveness. Low-end thresholds remain pending. Release x64/x86 installers and production activation issuer remain deferred.

## Project structure and delivery

- **US1.** Expose a reusable read-only aggregate through `src-tauri/src/services/reports.rs` while keeping `reports_daily` callers compatible. Qualify fixture math and date behavior before 008 integration. Create owner totals UI in `src/features/financial-totals/`.
- **US2.** After 008 publishes the snapshot reader, compose it with the reusable aggregate in the report lane. Preserve snapshots and existing reports. Test bounded date queries with realistic history and retain explicit missing-data states.

## Dependencies

Report aggregation and totals UI can start before 008. Reconciliation reads 008 snapshots after that interface lands. Coordinate shared shell and command registration in the integration lane. Follow the [handoff](../operations-index.md) for write ownership and merge gates.

## Verification

Use the [quickstart](quickstart.md), record baseline and fixture, and capture actual results and unresolved failures before integration.
