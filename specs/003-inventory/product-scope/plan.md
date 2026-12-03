# Implementation Plan · Product and variant catalog

**Date** 2026-12-03 · **Status** Proposed

[Specification](spec.md) · [Tasks](tasks.md) · [Quickstart](quickstart.md) · [Contracts](../../operations-contracts.md)

## Summary

Use the existing Tauri/Rust catalog boundary, SQLite migrations and React catalog screens. Audit approved capabilities before adding code. Preserve image limits and test old-schema restore in an isolated database.

## Technical context and research

Use Flowery's existing Windows offline stack, React presentation, typed Tauri commands, Rust authorization and SQLite persistence. The baseline references in the specification identify existing behavior. T001 records the remaining implementation baseline and confirms applicable provisional choices.

## Constitution check

- Verify the complete Arabic RTL offline workflow with both roles. Keep licensing and the active activation issuer scope independent.
- Preserve auditable history, bounded inputs, role checks and atomic stock and money writes. Preserve old data through versioned migration and isolated restore verification wherever persisted data changes.
- Verify on the native Windows development baseline and record responsiveness. Low-end thresholds remain pending. Release x64/x86 installers and production activation issuer remain deferred.

## Project structure and delivery

- **US1.** Audit grouped create and existing migrations in `src-tauri/src/catalog.rs` and `src-tauri/src/db.rs`. Close gaps in atomic create, identifier validation and movement history while preserving historical references.
- **US2.** Work in `src/features/catalog/`. Preserve offline built-in and locally imported bounded images and keep catalog listings lightweight. Publish the lookup result to the scanner lane.

## Dependencies

Can begin on the agreed baseline. Publish the stable variant lookup contract before enabling 006 integration. Catalog-only work is independently verifiable. Follow the [handoff](../../operations-index.md) for write ownership and merge gates.

## Verification

Use the [quickstart](quickstart.md), record baseline and fixture, and capture actual results and unresolved failures before integration.
