---
kind: architecture
status: active
last_verified: 2026-12-05
---
# Display protocol and card lifecycle

card-v1 carries display requests and replies. The schema is the caller contract; the model parser
is the running plugin's validation. They differ in their treatment of extra fields.

## Payload validation

A show payload requires version 1, action `show`, request key, title, state, rows, deadline, and reply path.
Optional fields include subtitle, command, held-by text, key name, look, root-login flag, PIN socket,
and remaining PIN tries. A close payload carries only version, action `close`, and request key.
The [schema](../../protocol/card-v1.schema.json) and [examples](../../protocol/examples/) define the shared contract.

The parser accepts seven states: `queued`, `waiting`, `touch`, `busy`, `error`, `cancelled`, and `pin`.
Rows use `trusted`, `reported`, `observed`, or `warning`; a card has at most 16 rows.
A request key contains 8–64 ASCII letters, digits, underscores, or hyphens.
Key names use the same characters with a 1–32 character limit.
The deadline must be a finite number.

Reply paths match `/run/user/<digits>/remote-approval/cards/r.<requestKey-shaped-token>`.
PIN sockets match `/run/user/<digits>/remote-approval/pin/<requestKey-shaped-token>.sock`.
The parser checks these shapes; it does not require the path token to equal the payload's request key.
Reply paths also reject `..`.

The schema rejects extra properties on payloads and rows. The parser ignores unknown fields,
including extras on close payloads. It rejects `pinHelper` only for a PIN show with a valid socket.
On other states that field is ignored and never becomes a command.
It checks `pinTries` only for PIN shows; the schema constrains it wherever it appears on a show.

Displayed strings pass through `clean`. It escapes control characters, bidirectional marks, and
zero-width format characters. It keeps at most 512 source characters, followed by `… N more characters`.
A valid existing truncation marker stays intact, so repeated cleaning preserves its count.

## Queue order and replies

A new request key joins the end of the list. Showing an existing key replaces it in place and
preserves its announcement flag. Only the first card is drawn.
A close payload removes its key without a reply. It is different from the shell hiding the plugin.

![Valid JSON is parsed and upserted; only the visible front card gets SHOWN. Enter on waiting leaves the card, while Escape, expiry, and shell hiding produce different outcomes.](../diagrams/sequence-show.svg)

[Editable lifecycle source](../diagrams/sequence-show.puml).

| Reply line | Trigger | Effect |
| --- | --- | --- |
| `SHOWN` | Front card, panel visible, not yet announced. | Marks that card announced once. |
| `APPROVE` | Enter on `waiting`. | Keeps the card; the caller owns its next step. |
| `CANCEL` | Escape. | Removes the front card and announces the next. |
| `EXPIRED` | `now >= deadlineUnix`, in any state. | Removes expired cards and announces the next. |
| `CLOSED` | Shell calls `close()`. | Replies for every open card, then clears the list. |

A timer checks deadlines every 500 ms while a card exists. Expiry means nobody answered;
it does not mean the owner pressed Escape. The model names that distinction `REPLY_ON_EXPIRY`.
A touch card never approves on Enter. PIN submission uses the separate [helper flow](pin-verification.md).

![A card can be replaced by another state under the same key; PIN verification controls the field, and Escape, expiry, shell hiding, or caller close end the card.](../diagrams/state-card.svg)

[Editable state source](../diagrams/state-card.puml).

## FIFO writes and failure signals

Each reply is a newline-terminated line written on a child's stdin. The child runs `timeout 5`
around a shell guard and a write to an existing FIFO:

```sh
[ -p "$1" ] && [ -O "$1" ] && dd of="$1" conv=nocreat status=none
```

The guard requires a FIFO owned by the user. `conv=nocreat` prevents a missing caller path from
becoming a regular file. Failure to create the reply process drops the line.

Malformed JSON returns silently before model parsing. A refused parsed payload logs
`auth-cards: refused payload:` with the model error. Both failures leave the list unchanged and send no reply.
The plugin does not log reply lines or PIN values. It defines no metrics or alerts.

The schema comment requires callers to act only after `SHOWN`. That is a consumer obligation,
not authentication of the summoner. Any process of the shell's user can summon a card.

## The inspected caller's lifetime

At remote-approval revision `5231eab`, `card-client` creates the reply FIFO with mode `0600` and
keeps a writer open to avoid early hang-up. It skips repeated `SHOWN` lines and maps `EXPIRED`
to its deadline outcome. Unrecognized replies become closed.

Its shell summon has a ten-second process timeout, separate from the card deadline and the
five-second FIFO write. Failure or timeout kills and waits for the child and fails the open request.
Dropping that failed request removes its FIFO without sending a close payload.

Explicit `Shown::close` summons close and removes the FIFO. Dropping `Shown` without closing only
removes the FIFO. The plugin can therefore keep the card until Escape, expiry, shell hiding,
or a later close. Subsequent replies fail the FIFO guard if the caller's path is gone.

## Evidence

- Code: [schema](../../protocol/card-v1.schema.json); [model](../../plugin/CardModel.js), `parse`, `parseShow`, `parsePin`, `clean`, `upsert`, `toAnnounce`, `sweep`; [shell](../../plugin/shell.qml), `open`, `announce`, `answer`, `close`, `reply`, and Timer.
- Tests: [model checks](../../plugin/test-card-model.js), including example parsing, malformed fields, cleaning, announcement preservation, and deadline outcomes.
- External code: remote-approval master `5231eab`, `crates/card-client/src/lib.rs`, `OmarchyShell::summon` and `open`; `crates/card-client/src/shown.rs`, `next_line`, `close`, and `Drop`.
- Test limits: the gate does not validate examples with a JSON Schema validator or load `shell.qml` end to end. See [open work](../open-items.md).
- Verified: 2026-12-05 by source inspection against master `0d758ba`.
