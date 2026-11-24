# auth-cards

The shared look and feel for authentication cards on the Omarchy machines: one Omarchy shell
`panel` plugin (`remote-approval.auth-cards`) that shows cards, and the display protocol that summons them.
It knows nothing about PAM, SSH or keys. Its one consumer so far is `seat-agent-proxy` in
`/mnt/work/projects/remote-approval` (crate `card-client`). Design:
`/mnt/work/projects/omarchy-auth-prompts/docs/superpowers/specs/2026-11-22-remote-approval-design.md`,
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

    just check    # node model tests, qmllint
