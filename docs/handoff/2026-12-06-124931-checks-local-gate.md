---
kind: handoff
status: "active"
created: "2026-12-06"
created_at: "2026-12-06T12:49:32Z"
last_verified: 2026-12-06
owner: "agent:codex"
branch: "checks-20261205"
scope: "checks-20261205"
worktree: "/mnt/work/worktrees/auth-cards/checks-20261205"
base_commit: "b73ca6d067124b02e81af25cc39462dddae9402b"
supersedes: ""
handoff_reason: "user_requested"
host: "codex"
---

# Local checks gate ready for review

## Goal

Give auth-cards a passing local gate under the two checks briefs. Implementation and the results
report are complete. Keep this branch local; the owner has not authorized merging or pushing.

## Done

- Added strict per-file lint for all nine QML files, including a scratch-staged preview.
  Fixed qualification, typed stubs, shadowed ids, block-scoped variables, and process initialization.
- Added pinned ESLint, TypeScript checkJs, Node, schema validation, and config tools.
  All eight protocol examples validate; protocol and fixture bytes remain unchanged.
- Composed formatting, lint, types, tests, strict docs, and read-only strict sprawl into `just ci`.
  Kept `just check` and existing caller recipe names. Added setup, fmt, and standalone checks.
- Applied mechanical formatting separately and updated gate documentation. No hook was installed.
- Passed `just ci` after rematerializing tracked files in this worktree, running `npm ci`, and
  starting a fresh shell. Model tests passed 205 assertions; Qt reported 16 passing results.
- Verified disposable QML, JavaScript, schema, shell, and config errors fail their checks.
  Reverted every probe. Each required check's exit status is listed in the results report.
- Wrote the results report. Its accuracy review found no actionable issues; readability and
  fact-preservation verification passed. No installation, live authentication, merge, or push ran.

## Not yet done

No implementation remains within the authorized checks scope. Owner review and any later integration
are pending. Sprawl enforcement, card splitting, full shell-host coverage, and live authentication
remain outside this completed work.

## Failed approaches

- Combined QML lint hid diagnostics that appeared when files were linted separately.
  The gate now checks each file and supplies singleton module declarations explicitly.
- Preview source imports resolve only after staging sibling plugin files. Lint now stages those files
  on scratch instead of excluding the preview.
- This Qt build omitted some error-severity text diagnostics. The wrapper emits JSON diagnostics.
- The prose engine could not inspect a scratch-path report. A temporary draft inside this worktree
  allowed verification; the reviewed report and writing session were then moved to scratch.

## Key decisions

- Keep sprawl in observe mode. Card complexity needs a split coordinated with the consumer installer.
  Optional full scanning also reports JavaScript files as unused despite QML and justfile references.
- Never edit the sprawl baseline, raise budgets, or accept pending edges for this task.
  Baseline bytes still match the starting master revision.
- Two line-scoped QML exceptions cover Quickshell's runtime-created platform window interface.
  Missing-property, missing-type, import, and unqualified-access checks remain enabled.
- Keep hosted CI and diagram-render verification outside this local-gate change.

## Current state

The implementation head is `b73ca6d067124b02e81af25cc39462dddae9402b`, based on master `e1e1ad8`.
The handoff commit follows that head. The worktree was clean before this handoff was written.
The original checkout and sibling repositories were not edited. The branch has no upstream.
The results report describes the implementation head and is not rewritten for this handoff commit.

## Pointers

- `justfile` — authoritative local gate and standalone check recipes.
- `AGENTS.md` — repository rules and documented tool prerequisites.
- `docs/context/current-state.md` — current verification scope.
- `/mnt/scratch/omarchy-auth-prompts/checks-review-20261205/briefs/common.md` — shared hard limits.
- `/mnt/scratch/omarchy-auth-prompts/checks-review-20261205/briefs/auth-cards.md` — ordered task scope.
- `/mnt/scratch/omarchy-auth-prompts/checks-review-20261205/results/auth-cards.md` — final results and limits.
- `/mnt/scratch/auth-cards-checks/ci-fresh.log` — passing aggregate gate log.
- `/mnt/scratch/auth-cards-checks/statuses.txt` — individual recipe exit statuses.
- `/mnt/scratch/auth-cards-checks/sprawl-full.log` — optional full-scan findings.

## Resume steps

1. Use the pickup-handoff skill for scope `checks-20261205` in the recorded worktree.
2. Check branch, worktree status, and commit drift; read both briefs and the results report.
3. Review the local commits. Run `just ci` if changes or fresh verification require it.
4. Wait for explicit owner authorization before merging, pushing, deploying, or changing sprawl policy.

## Setup & warnings

Use the pinned versions in `mise.toml` and the npm lockfile. `just setup` restores npm tools.
Qt 6.8 or later is required; verification used Qt 6.12.0. Docs and sprawl use existing installed tools.
Set `TMPDIR` to task-owned scratch for checks. Qt overrides are `QMLLINT` and `QMLTESTRUNNER`.
Sprawl's normal scan passes with two warnings; the optional full scan reports three failures in observe mode.
Neither proves a live GUI, real helper, PAM, SSH, or security-key path. Preserve all brief prohibitions.
