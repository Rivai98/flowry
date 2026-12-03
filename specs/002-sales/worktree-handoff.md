# Worktree Handoff: Sales Checkout Reliability

Future implementation only. Start from the same approved baseline after planning artifacts land. The parent assigns each lane to its designated worker and reviews results. The workers below are proposed assignments. No implementation worktree has been created or assigned.

| Order | Proposed owner and lane | Exclusive write ownership | Dependency and acceptance |
| --- | --- | --- | --- |
| Setup | codex1, coordination evidence | `specs/002-sales/validation.md` | T001–T002. Record build and reproduction status and agree the interface. |
| 1 | codex3, transaction regression | `src-tauri/src/services/checkout.rs` test module only | T003 after setup. Prove rollback after writes begin, then successful replay and conflict. Run Rust suite. |
| 2 | codex2, receipts | New `src/features/checkout/ReceiptsDialog.tsx` only | T006 after setup. Implement fixed props and session behavior. Run `pnpm build`. The component is connected in the integration step. |
| 3 | codex1, checkout | `src/features/checkout/CheckoutPage.tsx` only | T004–T005 after setup. Validate checkout against the inline receipts UI using quickstart steps 1–2 and `pnpm build`. |
| 4 | codex1, integration and evidence | `src/features/checkout/CheckoutPage.tsx`, `specs/002-sales/validation.md` | T007–T008 after relevant merges. Wire props, run combined implementation gates, and record integrated evidence. |

Lanes 1–3 branch independently from the planning baseline and may run concurrently. Use proposed branch names `spec2-transaction-regression`, `spec2-receipts-dialog`, and `spec2-checkout-recovery` in separate sibling worktrees. No lane edits shared styles, API adapters, package manifests, schema, app shell or another lane's ownership. If a boundary must change, return it to the parent for sequencing. Keep fault-injection UI stubs local and out of submitted diffs.

Merge transaction regression, receipts component, then checkout recovery. Start integration at the combined head in a separate `spec2-sales-integration` worktree. If integration finds a component or service defect, return it to its owning lane, merge the fix, and refresh the integration baseline. Require clean diffs and successful automated checks before each merge. Require integrated native Windows evidence before accepting the slice. T009 and production issuer and installer work are deferred until after app completion and sit outside the implementation merge gates. Follow [quickstart](quickstart.md) for deferred release qualification.

Workers report changed paths, acceptance coverage, commands and results, decisions and blockers. The integration owner records the baseline and tested commit, fixture and Windows details, observed versus expected results, and deferred architecture-specific release qualification.
