---
kind: context
status: active
last_verified: 2026-12-05
---
# Current repository state

Current architecture lives in [five topic pages](../architecture/README.md), checked against master `0d758ba`.
The [former walkthrough](../architecture.md) is a superseded redirect for existing consumer links.
The [diagram index](../diagrams/README.md) links updated sources and renders.

## What matters now

The missing-helper hang is fixed in the code: `env` reports a failed helper launch through its exit code.
The model regression checks the resulting warning and hidden PIN field.
PIN fetch timing and unverified look/root-warning behavior still need a policy decision.
The [intent map](intent-map.md) records these choices and the remaining coverage work.

The [open-work list](../open-items.md) remains the dated review record. Its December 1 deployment,
branch, and worktree observations are historical. This migration establishes no current live-host state.

## Verification scope

The repository gate is `just ci`, with `just check` retained as the same gate: formatting, lint, JavaScript types,
Node model tests, offscreen Qt card tests, strict docs integrity, and read-only strict sprawl.
Schema validation covers all eight examples. Sprawl remains in observe mode because card complexity
still needs a packaging decision; no baseline or budget was raised.
It does not exercise the full shell host, real PIN helper, PAM, SSH, or a security key.
There is no newly identified flaky test. The docs migration runs no installer or shell restart.
The [migration receipt](decisions.md) records check results and retirement scope.

## Work ownership

The documentation branch is `docs/architecture-20261205`, based on `0d758ba`.
The migration uses a worktree isolated from the main checkout. The requested finish is a local fast-forward merge
and worktree removal, with no push. Sibling migrations belong to their separate sessions.
