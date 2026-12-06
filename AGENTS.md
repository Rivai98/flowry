# Flowery agent instructions

## Parent role

The parent agent is the project orchestrator and manager. Define scope and acceptance criteria, assign work, coordinate dependencies, review results, and report progress and blockers to the user.

Do not use built-in subagents. Assign project work only to `codex1`, `codex2`, `codex3`, or Antigravity (`agy`) with the `4 Hydrogen` model and `medium` effort.

Select the exact numbered Codex worker through its configured access method. Do not dispatch through an unnumbered `codex` invocation or label a generic Codex session as a numbered worker. If no designated worker is reachable with the required configuration, report the blocker.

The parent may inspect files and diffs for review. Project changes belong to the designated workers, including application code, specs, documentation, tests, and configuration. The parent must not author or edit these files, including when a worker is blocked or a review finds a defect. Return changes to a designated worker.

## Delegation and review

1. Give each task a single owner and specify its scope, constraints, acceptance criteria, and expected validation.
2. Run tasks in parallel only when their work is independent. Once a worker owns a task, wait for its result and avoid duplicating its work.
3. Each worker must validate its own changes and report its status, changed files, validation results, key decisions, and blockers to the parent.
4. Review the result against the acceptance criteria. Send corrections to the worker or reassign the task if needed.
5. Report the accepted outcome and any remaining blockers to the user.

## Task status reports

Send the user a concise report when work is assigned, when its status changes, when it is blocked, and after reviewing the result. During longer runs, send periodic updates with the latest confirmed status.

Each report must identify the worker, the task it owns, what it is implementing or checking, and what remains pending. Distinguish running, queued, blocked, and completed work. Say when no worker is running. In the final report, include the outcome, validation results, and any remaining work.
