# Implementation Plan · Cashier workspace and sale finalization

**Date** 2026-12-03 · **Status** Proposed

[Specification](spec.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Contracts](../operations-contracts.md)

## Summary

Reuse React checkout, typed Tauri commands and SQLite sale/stock transactions. Preserve loading and stale response guards, distinguish definitive rejection from uncertain outcome, and avoid clearing the draft until persistence is confirmed. An already accepted identical retry must remain retrievable after daily close.

## Technical context and research

Use Flowery's existing Windows offline stack, React presentation, typed Tauri commands, Rust authorization and SQLite persistence. The baseline references in the specification identify existing behavior. T001 records the remaining implementation baseline and confirms applicable provisional choices.

## Constitution check

- Verify the complete Arabic RTL offline workflow with both roles. Keep licensing and the active activation issuer scope independent.
- Preserve auditable history, bounded inputs, role checks and atomic stock and money writes. Preserve old data through versioned migration and isolated restore verification wherever persisted data changes.
- Verify on the native Windows development baseline and record responsiveness. Low-end thresholds remain pending. Release x64/x86 installers and production activation issuer remain deferred.

## Project structure and delivery

- **US1.** Extend `src/features/checkout/CheckoutPage.tsx` after the 002 receipts and recovery integration. Consume the 006 scanner adapter and keep draft and receipt interactions separate.
- **US2.** Extend the existing `src/features/checkout/` UI and adapter, using the 002 contract. Verify existing Rust atomic writes and replay first. Coordinate any necessary backend change in `src-tauri/src/services/checkout.rs` before handing it to 008.

## Dependencies

Finalize UI integration after 002 lands and after 006 publishes the scanner adapter. Backend checkout paths release to 008 once checkout regression gates pass. Follow the [handoff](../operations-index.md) for write ownership and merge gates.

## Verification

Use the [quickstart](quickstart.md), record baseline and fixture, and capture actual results and unresolved failures before integration.
