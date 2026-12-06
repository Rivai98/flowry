# Implementation Plan · Physical QR and barcode scanner

**Date** 2026-12-03 · **Status** Proposed

[Specification](spec.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Contracts](../operations-contracts.md)

## Summary

Reuse existing Inventory and Checkout lookup behavior, with Rust validation and React field focus. Set a byte limit in the typed contract after checking current catalog limits. Maintain a per-view/session lookup guard and order accepted scans so repeated intentional scans are not dropped.

## Technical context and research

Use Flowery's existing Windows offline stack, React presentation, typed Tauri commands, Rust authorization and SQLite persistence. The baseline references in the specification identify existing behavior. T001 records the remaining implementation baseline and confirms applicable provisional choices.

## Constitution check

- Verify the complete Arabic RTL offline workflow with both roles. Keep licensing and the active activation issuer scope independent.
- Preserve auditable history, bounded inputs, role checks and atomic stock and money writes. Preserve old data through versioned migration and isolated restore verification wherever persisted data changes.
- Verify on the native Windows development baseline and record responsiveness. Low-end thresholds remain pending. Release x64/x86 installers and production activation issuer remain deferred.

## Project structure and delivery

- **US1.** Implement reusable focused input handling in new `src/features/scanner/` files including a catalog-facing adapter. Integrate Inventory after the product lane releases its catalog paths. Hand the checkout consumer contract to 007.
- **US2.** Use the current `resolveCode` contract and measure existing matching behavior. Coordinate any resolver change in `src-tauri/src/catalog.rs` after 003. Implement stale-result protection, preserve stock clamping, and hand checkout wiring to 007.

## Dependencies

Transport can start independently. Catalog adapter integration follows 003. Checkout wiring follows 002 and is owned by 007. Hardware claims require native Windows testing. Follow the [handoff](../operations-index.md) for write ownership and merge gates.

## Verification

Use the [quickstart](quickstart.md), record baseline and fixture, and capture actual results and unresolved failures before integration.
