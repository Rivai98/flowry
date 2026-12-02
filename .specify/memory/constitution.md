<!--
Sync Impact Report
- Version change: 1.3.0 -> 2.0.0 (MAJOR because Principle I no longer fixes the first-release scope)
- Modified principles:
  - I. Serve the shop floor now requires fresh scope confirmation for replacement Spec 1.
  - V. Validate complete workflows now ties restructuring and verification to approved requirements
    and acceptance criteria.
  - Governance now defines who coordinates, reviews, authors, and validates changes.
- Added sections:
  - None
- Removed sections: None
- Templates requiring updates:
  - ✅ Updated .specify/templates/plan-template.md
  - ✅ Updated .specify/templates/spec-template.md
  - ✅ Updated .specify/templates/tasks-template.md
- Follow-up TODOs:
  - TODO(LOW_END_PC_PROFILE): Confirm target low-end Windows PC hardware specification and measurable performance budgets.
  - Replacement Spec 1 product scope, workflow priorities, exclusions, and acceptance criteria
    are pending user confirmation during specification.
-->

# Flowery Constitution

## I. Serve the shop floor

Flowery is an Arabic-first, right-to-left Windows desktop application for cosmetics shops.
Kontrol is the reference for architecture and applicable operational workflows.
Replacement Spec 1 MUST establish its product scope from scratch through user-confirmed
requirements and acceptance criteria. Existing specs and code MUST be used as discovery inputs.
Any inherited inclusion, exclusion, or workflow priority requires explicit user confirmation
before it can define replacement Spec 1 scope.

## II. Keep the shop operational offline

Use Tauri 2, Rust, React, TypeScript, Vite, Tailwind, pnpm and SQLite, consistent with Kontrol. All core workflows MUST operate reliably offline on Windows without external network dependencies or remote asset fetches. Maintain a separate application identifier and data directory, version database migrations, and handle Windows WebView2 and local environment prerequisites explicitly.

## III. Keep stock and money auditable

Record stock movements for receipts, adjustments, sold items and returns or voids. Multi-step sales, voids, stock receipts and adjustments MUST execute inside single atomic SQLite transactions so any validation or persistence failure rolls back completely without leaving partial stock or ledger state. Reject insufficient stock at checkout, preserve sale prices and quantities after catalog changes, use integer minor currency units and record reversals with the actor, timestamp and reason.

## IV. Maintain independent licensing

Flowery verifies signed, product-specific licenses locally. The separate issuer holds signing authority. Keep private key material outside application bundles, repositories and test fixtures used by the desktop client. Use independent Flowery credentials and ensure licenses for other products are rejected.

## V. Validate complete workflows

Deliver and verify end-to-end slices through normal application entry points. Prioritize checkout integrity, role enforcement, database migrations and offline activation. Material feature work uses Spec Kit specifications, plans and tasks; small fixes may be tracked directly with a concise acceptance check.

Restructuring plans and implementation tasks MUST trace proposed changes to approved requirements
and acceptance criteria. Verification MUST demonstrate those criteria through the normal
application entry points where applicable.

Every release MUST pass reproducible, architecture-specific Windows release gates (automated backend/frontend checks, interactive end-to-end verification, and upgrade/install verification), while preserving prior Windows verification evidence and existing feature numbering. Each Windows release MUST produce two separately labeled, version-matched local setup files: x64 (64-bit) and x86 (32-bit). Verify clean install, offline activation, core workflows, and in-place updates on a compatible Windows environment for each architecture before distributing the release.

## VI. Distribute updates as local files

Use a versioned Windows setup executable for offline updates. Preserve the installation identity, stored business data and compatible activation across releases.

## VII. Maintain structured, maintainable engineering

Rust MUST own persistence, authorization, domain rules and boundary validation; React MUST invoke typed Tauri commands and MUST NOT duplicate authoritative business or permission logic. Keep modules cohesive with clear boundaries, bounded input/asset limits, explicit error codes and versioned migrations so behavior stays auditable and safe to evolve.

## VIII. Protect data with safe, recoverable backups

Owner-initiated backups MUST export consistent SQLite snapshots without silently overwriting existing destination files. Restore operations MUST validate candidate files (migrating supported prior schema versions inside an isolated temporary snapshot and passing SQLite integrity and foreign-key checks) before touching live data, MUST preserve a pre-restore recovery snapshot, MUST clear active sessions and MUST keep device-bound licensing independent of restored shop data.

## IX. Qualify performance on low-end PCs

Catalog lookups, paginated movement histories, image payloads and local UI rendering MUST remain lightweight and bounded so shop operations stay responsive on constrained Windows hardware. Releases MUST be qualified against the agreed target low-end Windows PC profile; concrete target hardware specs and measurable performance thresholds remain pending user clarification.

## Governance

The parent MUST coordinate work, assign a single owner per task, and review results against the
acceptance criteria. All project changes MUST be authored by designated external workers only.
The designated workers are Codex 1, Codex 2, Codex 3, and Antigravity (`agy`). Built-in subagents
MUST NOT perform project work. Each worker MUST validate their changes and report the results to
the parent for review. Tasks MAY run in parallel when their work is independent.

Record scope, architecture or principle changes in the affected specification and plan, and amend this constitution with a semantic version bump and `YYYY-MM-DD` date. Versioning follows semantic rules: MAJOR for backward-incompatible removals or redefinitions of core principles, MINOR for new principles or materially expanded mandatory guidance, and PATCH for non-semantic clarifications or wording fixes. Specifications, implementation plans (`Constitution Check`) and release checklists MUST verify compliance with these principles, preserve existing proposal statuses, feature numbering and prior verification evidence, and keep unresolved choices explicitly marked pending rather than assumed shipped or supported.

**Version** 2.0.0 | **Ratified** 2026-11-30 | **Last amended** 2026-12-02
