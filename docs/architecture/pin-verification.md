---
kind: architecture
status: active
last_verified: 2026-12-05
---
# PIN verification and submission

A PIN card shows a field only after the fixed helper fetches valid service text.
The summon cannot choose a program or supply the text shown in that field's card.

## Fetching service text

Parsing a PIN show replaces its title with `Security key PIN`, clears subtitle, command, and rows,
and drops the summon's key name. The model starts at `checking`. It retains `look`, `rootLogin`,
and the supplied tries count. Those presentation fields are not verified by the fetch.

The helper path is the shell's absolute `HOME` plus `/.local/lib/remote-approval/card-pin`.
A home containing `..` is unusable. The generated argv is `/usr/bin/env -- <helper> fetch <socket>`
or `/usr/bin/env -- <helper> send <socket>`. The payload never supplies the helper path.

`env` turns a missing helper into a normal failed process exit. That fixes the old path where
Quickshell emitted no exit signal for a missing executable. A failed fetch now becomes `untrusted`,
with `This card could not be verified` and no input field.
This fix assumes `/usr/bin/env` itself can start.

![A PIN show starts checking and fetches service text through env; only valid exit-zero text enables the field. Enter clears the field and sends stdin, while failed fetches show a warning.](../diagrams/sequence-pin.svg)

[Editable PIN sequence](../diagrams/sequence-pin.puml).

The host waits for both process exit and stdout completion before applying a result.
Only exit 0 with valid JSON verifies the card. Required fetched fields are a string title and valid rows.
Subtitle, command, and key name are optional and checked when present. Fetched text is cleaned before display.

A result applies only when request key and socket still match a PIN card in `checking`.
It cannot restore a field after submission. A new show resets checking even for the same socket,
so an older matching fetch can still affect that replacement. A new socket changes request identity and clears input.

## Sending and cancelling

Enter sends only a verified, nonempty PIN field with a usable helper path.
The model appends a newline, clears the field, then calls the host. The host marks the card `sent`
and writes the PIN only to the helper's stdin. After writing, the process clears its stdin property.
The PIN is absent from argv and FIFO replies, and the plugin does not log it.

A send exit of 0 leaves `sent` until a later summon. Exit 3 sets `untrusted`; another failed exit
sets `failed`. Escape clears the field and replies `CANCEL` without starting a send.
The helper is an external program; its peer checks and memory handling belong to remote-approval.

## Timing and trust limits

A fetch starts immediately after every accepted PIN show, even behind another card.
`SHOWN` waits for the visible front card; it does not gate fetching.
A failed fetch does not retry by itself. A later show starts another fetch.

At the inspected remote-approval revision, `card-pin` checks the socket peer's user and PID
against the service unit's main process. It applies five-second read and write timeouts after that check.
Its blocking connect has no explicit deadline. These limits are separate from the plugin's FIFO timeout.
The helper returns 0 for success, 1 for failure, 2 for usage, and 3 for an untrusted peer.

The two unresolved behavior choices are fetch timing and showing look/root-warning before verification.
They remain in the [intent map](../context/intent-map.md). See the [diagram index](../diagrams/README.md)
for the broader SSH integration example.

## Evidence

- Code: [model](../../plugin/CardModel.js), `parsePin`, `pinHelper`, `pinCommand`, `fetched`, `pinSubmit`, `pinCancel`, `withPin`; [shell](../../plugin/shell.qml), `open`, `runPin`, `pinDone`, `sendPin`, and `pinComponent`.
- Tests: [model checks](../../plugin/test-card-model.js), missing-helper subprocess regression and PIN fetch, stale-result, submit, and cancel checks. This is not a Quickshell process integration test.
- External code: remote-approval master `5231eab`, `crates/card-pin/src/lib.rs`, `connect`, `is_service`, `fetch`, and `send`; `crates/card-client/src/lib.rs`, `text_json`.
- Verified: 2026-12-05 by source inspection against auth-cards master `0d758ba` and the named external revision. No helper or key operation was run.
