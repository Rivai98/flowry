<!--
Sync Impact Report
- Version change: 1.1.0 -> 1.2.0 (MINOR: added structured engineering, backup safety, and low-end PC performance principles; expanded Windows offline reliability and architecture-specific release gate rules)
- Modified principles:
  - II. Keep the shop operational offline -> reinforced Windows offline reliability and runtime prerequisites
  - III. Keep stock and money auditable -> reinforced atomic SQLite transaction integrity
  - V. Validate complete workflows -> added reproducible architecture-specific Windows release gates (x64 required; x86/32-bit pending clarification)
  - VI. Distribute updates as local files -> preserved local installer identity, data, and compatible licensing guarantees
- Added sections:
  - VII. Maintain structured, maintainable engineering
  - VIII. Protect data with safe, recoverable backups
  - IX. Qualify performance on low-end PCs
- Removed sections: None
- Templates & specs checked:
  - .specify/templates/plan-template.md (aligned — no contradiction; Constitution Check pulls gates from this file)
  - .specify/templates/spec-template.md (aligned)
  - .specify/templates/tasks-template.md (aligned)
  - specs/003-inventory/spec.md (updated with Clarifications session 2026-12-01)
- Follow-up TODOs:
  - TODO(LOW_END_PC_PROFILE): Confirm target low-end Windows PC hardware specification and measurable performance budgets.
  - TODO(WINDOWS_32BIT_TARGET): Clarify ambiguous 32-bit/x86 wording ("60x" vs "32x" / both); do not claim 32-bit ships or is supported without dedicated validation.
-->

# Flowery Constitution

## I. Serve the shop floor

Flowery is an Arabic-first, right-to-left Windows desktop application for cosmetics shops. The first release prioritizes the daily sequence of catalog setup, receiving stock, checkout, voids and daily sales review. Kontrol is the reference for architecture and applicable operational workflows. Manual shifts, cash drawer reconciliation, Telegram and PlayStation operations are out of scope.

## II. Keep the shop operational offline

Use Tauri 2, Rust, React, TypeScript, Vite, Tailwind, pnpm and SQLite, consistent with Kontrol. All core workflows MUST operate reliably offline on Windows without external network dependencies or remote asset fetches. Maintain a separate application identifier and data directory, version database migrations, and handle Windows WebView2 and local environment prerequisites explicitly.

## III. Keep stock and money auditable

Record stock movements for receipts, adjustments, sold items and returns or voids. Multi-step sales, voids, stock receipts and adjustments MUST execute inside single atomic SQLite transactions so any validation or persistence failure rolls back completely without leaving partial stock or ledger state. Reject insufficient stock at checkout, preserve sale prices and quantities after catalog changes, use integer minor currency units and record reversals with the actor, timestamp and reason.

## IV. Maintain independent licensing

Flowery verifies signed, product-specific licenses locally. The separate issuer holds signing authority. Keep private key material outside application bundles, repositories and test fixtures used by the desktop client. Use independent Flowery credentials and ensure licenses for other products are rejected.

## V. Validate complete workflows

Deliver and verify end-to-end slices through normal application entry points. Prioritize checkout integrity, role enforcement, database migrations and offline activation. Material feature work uses Spec Kit specifications, plans and tasks; small fixes may be tracked directly with a concise acceptance check.

Every release MUST pass reproducible, architecture-specific Windows release gates (automated backend/frontend checks, interactive end-to-end verification, and upgrade/install verification), while preserving prior Windows verification evidence and existing feature numbering. Windows x64 (`x86_64`) is confirmed as always required for release. Any x86 / 32-bit Windows target remains pending explicit user clarification (prior wording mentioning `60x` or `32x` and both is unresolved); Flowery MUST NOT claim 32-bit/x86 builds ship or are technically supported without explicit confirmation and dedicated architecture-specific validation.

## VI. Distribute updates as local files

Use a versioned Windows setup executable for offline updates. Preserve the installation identity, stored business data and compatible activation across releases.

## VII. Maintain structured, maintainable engineering

Rust MUST own persistence, authorization, domain rules and boundary validation; React MUST invoke typed Tauri commands and MUST NOT duplicate authoritative business or permission logic. Keep modules cohesive with clear boundaries, bounded input/asset limits, explicit error codes and versioned migrations so behavior stays auditable and safe to evolve.

## VIII. Protect data with safe, recoverable backups

Owner-initiated backups MUST export consistent SQLite snapshots without silently overwriting existing destination files. Restore operations MUST validate candidate files (migrating supported prior schema versions inside an isolated temporary snapshot and passing SQLite integrity and foreign-key checks) before touching live data, MUST preserve a pre-restore recovery snapshot, MUST clear active sessions and MUST keep device-bound licensing independent of restored shop data.

## IX. Qualify performance on low-end PCs

Catalog lookups, paginated movement histories, image payloads and local UI rendering MUST remain lightweight and bounded so shop operations stay responsive on constrained Windows hardware. Releases MUST be qualified against the agreed target low-end Windows PC profile; concrete target hardware specs and measurable performance thresholds remain pending user clarification.

## Governance

Record scope, architecture or principle changes in the affected specification and plan, and amend this constitution with a semantic version bump and `YYYY-MM-DD` date. Versioning follows semantic rules: MAJOR for backward-incompatible removals or redefinitions of core principles, MINOR for new principles or materially expanded mandatory guidance, and PATCH for non-semantic clarifications or wording fixes. Specifications, implementation plans (`Constitution Check`) and release checklists MUST verify compliance with these principles, preserve existing proposal statuses, feature numbering and prior verification evidence, and keep unresolved choices explicitly marked pending rather than assumed shipped or supported.

**Version** 1.2.0 | **Ratified** 2026-11-30 | **Last amended** 2026-12-01
