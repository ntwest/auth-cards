---
kind: process
status: active
last_verified: 2026-12-05
---

# auth-cards

The shared look and feel for authentication cards on the Omarchy machines: one Omarchy shell
`panel` plugin (`remote-approval.auth-cards`) that shows cards, and the display protocol that summons them.
It knows nothing about PAM, SSH or keys. Its consumers are `seat-agent-proxy` in
`/mnt/work/projects/remote-approval` (crate `card-client`) and omarchy-auth-prompts, whose installer
packages `plugin/AuthCard.qml` into the local polkit and SSH askpass plugins. Design:
`/mnt/work/projects/omarchy-auth-prompts/docs/specs/2026-11-22-remote-approval-design.md`,
section "auth-cards".

## Rules

- The protocol is `protocol/card-v1.schema.json`. Changing it changes this repo and `card-client`
  together; `protocol/examples/` are the shared contract fixtures both sides test against.
- The plugin is `keepLoaded`: a file save does not reach the running shell. Test in `gui-sandbox`;
  apply with `omarchy-restart-shell` only with no `pkexec` in flight.
- Keys follow Omarchy: Enter approves, Escape cancels. No bare-letter keys.
- Replies go to a FIFO the caller made, written on a child's stdin, guarded with `[ -p ] && [ -O ]`
  and a 5 s timeout, never creating a regular file.

## Gate

    just ci       # format, lint, checkJs, model/Qt tests, docs and read-only sprawl
    just check    # same gate; retained for callers

Run `just setup` for the locked npm tools. Standalone tool versions are pinned in
`mise.toml`; use `mise exec -- just ci` when they are not active in your shell.
Qt 6.8 or later is required; this gate was checked with Qt 6.12.0. Set `QMLLINT` or
`QMLTESTRUNNER` to override the Qt binaries. Tests run offscreen. QML lint covers every
tracked QML file, including a scratch-staged preview with its runtime sibling imports.
Sprawl remains in observe mode while the card complexity warning needs a packaging decision.
