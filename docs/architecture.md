# auth-cards architecture

**Author:** agent:grok; revised by agent:claude on 2026-12-01

**Date:** 2026-11-25, revised 2026-12-01

**Status:** Active

**Tree:** this document describes `master` as of 2026-12-01 plus branch `review-20261201`, which moved the accent colours into `plugin/Accent.js` and redrew the pictures. It does not propose a rebuild. Open items and gaps are in [docs/open-items.md](open-items.md).

## Overview

auth-cards is the card the owner sees at the seat. It is one Omarchy shell panel plugin, `remote-approval.auth-cards`, plus the card-v1 display protocol that summons it. It does not implement PAM, SSH, or keys. Its one protocol consumer is `seat-agent-proxy` in [/mnt/work/projects/remote-approval](/mnt/work/projects/remote-approval), through the `card-client` crate. For a PIN card the plugin runs one fixed helper, `card-pin`, also from that repo. `plugin/AuthCard.qml` is also the only copy of the card drawing: omarchy-auth-prompts packages it into its local polkit and SSH askpass plugins with `install.py --auth-card`.

Read the high-level picture first, then the mid-level walkthrough in this document, then the sequence pictures and the schema. This document does not copy those detail designs. Where a picture and the code disagree, the code wins, and the picture should be fixed. The section "What the code does today" records behavior that may surprise a reader.

## Background & Motivation

The owner approves or cancels at the seat. The program that needs the answer lives in `remote-approval`. It must not draw its own card, and the card must not learn PAM, SSH, or key operations.

The earlier plan is the `auth-cards` section of [/mnt/work/projects/omarchy-auth-prompts/docs/specs/2026-11-22-remote-approval-design.md](/mnt/work/projects/omarchy-auth-prompts/docs/specs/2026-11-22-remote-approval-design.md), read at the heading `### auth-cards (new repo, QML)`. That section asks for one Quickshell plugin, a JSON payload plus a reply path, and `seat-agent-proxy` as the only consumer. The code on `master` is that plugin. Where that section and the code differ, the later section "Where the earlier plan and the code differ" names the difference. A difference is not a decision to change the code.

## Goals & Non-Goals

This document walks a reader from the seat down to the plugin pieces and the protocol, then links out.

In scope:

- The owner, the panel plugin, `card-client`, and `card-pin`.
- How a summon becomes one card, one reply line, or no reply.
- How a PIN card fetches its text and sends a PIN.
- Behavior the code still has, including the gaps named below.
- Decisions already in the code and the schema.

Out of scope:

- A new protocol, a second plugin, or a container split. The product is one panel plugin.
- PAM, SSH, FIDO, the key service, and the proxy's queue. Those stay in `remote-approval`.
- Pasting the PlantUML, or copying the schema field by field.
- A change to the running code.

## Proposed Design

The pictures are indexed in [docs/diagrams/README.md](diagrams/README.md). Read them in this order.

1. Where auth-cards sits: [context.svg](diagrams/context.svg), then the machines in [deployment-machines.svg](diagrams/deployment-machines.svg).
2. The parts of this repo: [container.svg](diagrams/container.svg), then inside the panel plugin: [component-panel_plugin.svg](diagrams/component-panel_plugin.svg).
3. The flows across repos: a local `pkexec` in [sequence-local-pkexec.svg](diagrams/sequence-local-pkexec.svg), a remote approval in [sequence-remote-approval.svg](diagrams/sequence-remote-approval.svg), an SSH login with a touch or PIN key in [sequence-ssh-login.svg](diagrams/sequence-ssh-login.svg), and how a change is installed in [sequence-install.svg](diagrams/sequence-install.svg).
4. Inside the plugin: one card in [sequence-show.svg](diagrams/sequence-show.svg), a PIN card in [sequence-pin.svg](diagrams/sequence-pin.svg), and the states in [state-card.svg](diagrams/state-card.svg).
5. The contract: [protocol/card-v1.schema.json](../protocol/card-v1.schema.json) and the fixtures in [protocol/examples/](../protocol/examples/).

Each picture also has a PNG beside its SVG. Open the SVG to follow a box link.

[![Context: the owner, auth-cards, its sister repos, the shell and the key](diagrams/context.png)](diagrams/context.svg)

[![Containers: the panel plugin, AuthCard.qml, the protocol and the preview harness](diagrams/container.png)](diagrams/container.svg)

[![Machines: what auth-cards code each host runs](diagrams/deployment-machines.png)](diagrams/deployment-machines.svg)

### The owner, the plugin, and the two programs

Four parties meet at the seat. The owner answers the front card. The plugin shows it. `card-client` summons it. `card-pin` fetches the PIN card's text and takes the PIN.

```mermaid
flowchart LR
  owner[Owner at the seat]
  plugin[auth-cards panel plugin]
  client[card-client in seat-agent-proxy]
  pin[card-pin]
  owner -->|Enter on waiting or a verified PIN, Escape always| plugin
  client -->|card-v1 JSON to open| plugin
  plugin -->|one line on the caller's FIFO| client
  plugin -->|fetch or send, PIN on stdin| pin
```

`card-client` is a crate. `seat-agent-proxy` depends on it. The real summon is `omarchy-shell shell summon remote-approval.auth-cards` plus the JSON payload. That string is `OmarchyShell` in [/mnt/work/projects/remote-approval/crates/card-client/src/lib.rs](/mnt/work/projects/remote-approval/crates/card-client/src/lib.rs). The crate waits up to 10 seconds for that process to exit. That wait is not the card's deadline and not the FIFO `timeout 5`. If `omarchy-shell` has not exited, the crate kills the child, waits for it, and returns false. `open` then fails with `shell refused the card`. The same kill runs when `try_wait` itself returns an error. The `Shown` value built before the summon is dropped on that failure. Drop removes the FIFO and does not send a `close` payload.

The Omarchy shell, when the plugin is already mounted, calls the plugin's `open(payloadJson)`. The plugin id in [/mnt/work/projects/auth-cards/plugin/manifest.json](/mnt/work/projects/auth-cards/plugin/manifest.json) is `remote-approval.auth-cards`. The same id is `CARDS_PLUGIN_ID` in `remote-approval`'s `layout` crate. `keepLoaded` is true, and the panel entry is `shell.qml`. A file save does not reach the running shell.

`card-client` creates the reply FIFO itself, under `/run/user/<uid>/remote-approval/cards/r.<requestKey>`, mode `0600`. It holds the FIFO open for writing so a read does not see a hang-up early. It treats the first `SHOWN` as the card being on screen and skips a repeated `SHOWN`. It maps `APPROVE`, `CANCEL`, `EXPIRED`, and anything else to approve, cancel, deadline, and closed. Its comment says a caller must not act before `SHOWN`.

`Shown::close` summons a `close` payload and then removes the FIFO. `Drop`, when `close` was not called, only removes the FIFO. No `close` payload is sent. The card stays on screen until Escape, a later `close`, the shell hiding the plugin, or the deadline. A later `CANCEL`, `EXPIRED`, or `CLOSED` write then fails the `[ -p ]` check, because the path is gone. The caller does not receive that line. The plugin still removes the card on Escape or at the deadline.

`card-pin` is a separate program. The seat install places it at `~/.local/lib/remote-approval/card-pin`. `layout` names that directory `USER_LIB_SUBDIR` and the file `CARD_PIN_BIN`. The plugin does not take the path from a payload. `card-pin fetch <socket>` prints one JSON line of card text. `card-pin send <socket>` reads the PIN from stdin. Exit codes in its library are 0 done, 1 failed, 2 usage, and 3 untrusted. Before it does either job it makes itself non-dumpable. It trusts only the main process of the user unit `remote-approval-proxy.service`. `connect` calls `UnixStream::connect` with no deadline, so a hung connect is not cut off at five seconds and the card can stay on `Checking this card…`. A connect error returns exit 1 at once. After connect, `is_service` checks the peer. A failed check prints `untrusted` and returns exit 3, with no five-second wait. Only after that check passes does `card-pin` set `WAIT`, five seconds, as both the read timeout and the write timeout. That bound is in [/mnt/work/projects/remote-approval/crates/card-pin/src/lib.rs](/mnt/work/projects/remote-approval/crates/card-pin/src/lib.rs).

The plugin never talks to PAM, sshd, or a FIDO device. `look` and `rootLogin` change what the card draws. They do not open a session.

### Plugin pieces

[![Inside the panel plugin: shell.qml, CardModel.js, Accent.js and Card.qml](diagrams/component-panel_plugin.png)](diagrams/component-panel_plugin.svg)

The plugin is six files. The picture names the first four, and draws `AuthCard.qml` beside them because it is also used on its own.

| Piece | Role |
| --- | --- |
| [/mnt/work/projects/auth-cards/plugin/shell.qml](/mnt/work/projects/auth-cards/plugin/shell.qml) | Receives `open`, keeps the open list, writes the FIFO, runs `card-pin`, and owns the overlay. |
| [/mnt/work/projects/auth-cards/plugin/CardModel.js](/mnt/work/projects/auth-cards/plugin/CardModel.js) | Parses card-v1, cleans text, keeps the open list, decides PIN state, and words the status line. Pure functions. The node tests import it. |
| [/mnt/work/projects/auth-cards/plugin/Accent.js](/mnt/work/projects/auth-cards/plugin/Accent.js) | Picks each `look`'s accent from the shell theme. Pure functions. `Card.qml` and the node tests import it. |
| [/mnt/work/projects/auth-cards/plugin/Card.qml](/mnt/work/projects/auth-cards/plugin/Card.qml) | Binds one parsed card onto the layout. Enter and Escape start here. |
| [/mnt/work/projects/auth-cards/plugin/AuthCard.qml](/mnt/work/projects/auth-cards/plugin/AuthCard.qml) | Draws the card. The only copy: omarchy-auth-prompts packages this file into its local cards. `Card.qml` is an `AuthCard`. Its Qt tests are `tests/qml/tst_auth_card.qml`. |
| [/mnt/work/projects/auth-cards/plugin/manifest.json](/mnt/work/projects/auth-cards/plugin/manifest.json) | Id, `panel` kind, `keepLoaded`, entry `shell.qml`. |

`shell.qml` holds `cards` in arrival order. `current` is `cards[0]`, or null. The overlay is a `PanelWindow`, namespace `omarchy-auth-cards`, layer overlay, exclusive keyboard focus, exclusion ignored. It is visible only while `current` is set. A scrim covers the screen. A click focuses the card.

The shell theme enters in one place. `shell.qml` reads `remote-privilege.accent` with default `#e6a23c`, and the polkit background, text, scrim, and menu font. `Card.qml` then picks an accent from `look`. No `look` keeps that passed accent. For `ssh-login`, `preferredSshAccent` chooses in this order. A parsed `ssh-askpass.accent` is preferred first, before any contrast check. If that setting is empty or unreadable, and the polkit accent's saturation is below 0.2, the preferred color is `#3fa7d6`. Otherwise the preferred color is the polkit accent's opposite hue, with saturation at most 0.85 and lightness held from 0.58 to 0.72. `sshAccent` passes that color to `selectAccent`. `selectAccent` keeps it only when its alpha is at least 0.9, its contrast with the background is at least 3, and its distance from the polkit accent is at least 0.28. Otherwise it takes the first later fixed choice that passes those tests, or the best score if none pass. `remote-approval` uses the remote-privilege accent, default `#e6a23c`, moved aside from the polkit accent and the ssh accent by the same `selectAccent` rule. The functions are `accentFor`, `preferredSshAccent`, `sshAccent`, `approvalAccent`, and `selectAccent` in `Accent.js`. The comment there says the colors are ported so a card keeps the color its old prompt had, and a remote request does not pass for the local pkexec dialog.

`Card.qml` shows warning rows on the face as well as under Details. Other rows are only under Details. An observed row is suffixed ` (seen by this seat)`. A reported row is suffixed ` (reported)`. If more cards are open, Details also says how many are waiting. `requestingProcess` is null, and the process line is the fixed text `Requested on the remote host; details below`.

The face icon is the lock, U+F023, only in state `pin`. Every other state uses the key, U+F43D. `touch` and `busy` blink. `queued` dims. A verified PIN field also shows the lock inside the field. The field is secret. The prompt label is `PIN`.

`AuthCard.qml` draws one button, Details. It does not draw Approve or Cancel. Enter is the submit. Escape is the cancel. There is no bare-letter shortcut. Details, once it has focus, also takes Enter, Return, or Space. The content pane, the command box, and the details pane also take Up, Down, Page Up, and Page Down to scroll. Those scroll keys are part of the card. Escape and Enter are not the only keys it handles. Enter submits only when submit is enabled.

### Summon, reply, and the front card

[![One card: SHOWN, APPROVE, CANCEL, EXPIRED, CLOSED, and close with no reply](diagrams/sequence-show.png)](diagrams/sequence-show.svg)

`open` handles the JSON in two steps. `JSON.parse` sits in a `try/catch`. A syntax error, including an empty string, returns at once. The open list does not change, no FIFO line is written, and nothing is logged. `CardModel.parse` runs only after `JSON.parse` succeeds. If it returns `ok: false`, `open` logs `auth-cards: refused payload:` plus `r.error` and returns the same way: no list change and no FIFO line.

`CardModel.parse` accepts version 1 only. `requestKey` must match `^[A-Za-z0-9_-]{8,64}$`. `action` is `show` or `close`.

A `show` needs `title`, `state`, `rows`, `deadlineUnix`, and `reply`. `subtitle`, `command`, `heldBy`, `keyName`, `look`, and `rootLogin` are optional. `state` is one of `queued`, `waiting`, `touch`, `busy`, `error`, `cancelled`, and `pin`. A row kind is `trusted`, `reported`, `observed`, or `warning`, and there are at most 16 rows. `reply` must match `^/run/user/[0-9]+/remote-approval/cards/r\.[A-Za-z0-9_-]{8,64}$` and must not contain `..`. State `pin` also needs `pinSocket` matching `^/run/user/[0-9]+/remote-approval/pin/[A-Za-z0-9_-]{8,64}\.sock$`.

`pinHelper` is refused only on that `pin` path, and only after `pinSocket` has matched. The error is `bad pinHelper`, even when the value is the real helper path. A `pin` show whose socket fails the pattern returns `bad pinSocket` and never reports `bad pinHelper`. On any other state, `parse` ignores `pinHelper` and does not copy it onto the card. A `waiting` show that includes `pinHelper` still parses. The security outcome holds: the plugin never runs a program the payload names. `pinCommand` uses only the fixed path under `HOME`.

The schema is tighter than `parse`. Both payload shapes set `additionalProperties` to false. `parse` does not reject unknown fields. A `close` object with an extra field is accepted. Unknown fields on a `show` are ignored, apart from `pinHelper` in the case above. `pinTries` is checked only in the `pin` branch, after a good socket, and only then must be an integer of at least 0. A `waiting` show with `pinTries` set to `-1` parses, and that field is not copied. The schema applies its `pinTries` integer minimum to any `show` that includes the field. The schema stays the caller contract. `parse` is what the running plugin enforces. This description does not add a validator.

Every displayed string passes `clean`. Control characters, bidirectional marks, and zero-width format characters are escaped. A value keeps at most 512 characters and then `… N more characters`. A string that already has a well-formed marker is not counted again.

`upsert` replaces a card with the same `requestKey` in place and keeps `announced`. A new key joins the end. A `close` removes that key and writes no FIFO line. That is not `CLOSED`. If the list is then empty, `hideSelf` asks the shell to hide this plugin. `announce` runs after every accepted payload.

`announce` writes `SHOWN` only for the front card, only when that card is not yet announced, and only when the panel is visible. It sets `announced` and writes the line once. A card behind the front is not announced. When the front card leaves, the next card is announced if the panel is still visible.

The reply is one line, `message` plus a newline, written on a child process's stdin. The child is `timeout 5` around a shell that runs only when the path is a FIFO and the user owns it:

```sh
[ -p "$1" ] && [ -O "$1" ] && dd of="$1" conv=nocreat status=none
```

`conv=nocreat` does not create a regular file. The 5 second limit is this write. If `createObject` fails, `reply` returns and the line is dropped.

The lines are:

| Line | When |
| --- | --- |
| `SHOWN` | Once, when the front card is announced and the panel is visible. |
| `APPROVE` | Enter on a waiting card. The card stays. No caller sends `waiting` today, and remote-approval treats `APPROVE` as a failure. |
| `CANCEL` | Escape. The owner said no. The front card leaves. The field is cleared first when the card is a PIN card. |
| `EXPIRED` | `now >= deadlineUnix`, any state. This is not `CANCEL`. |
| `CLOSED` | The shell hides the plugin. One line for every card still open, announced or not. |

A 500 ms timer runs while a card is open. It sets `now` from `Date.now() / 1000` and calls `sweep`. Expired cards get `EXPIRED`, leave the list, and the new front card is announced. The constant is `REPLY_ON_EXPIRY`.

Enter submits only when `showSubmit` is true. `Card.qml` sets that for state `waiting`, or when the PIN field is shown. The field is shown only for state `pin` and `pin === "verified"`. A `touch` card does not approve on Enter. The same is true for `queued`, `busy`, `error`, `cancelled`, and a PIN card that is not verified. Escape always calls `cancelCard`, which clears a PIN field and replies `CANCEL`.

`answer("APPROVE")` does not remove the card and does not hide the panel. `answer("CANCEL")` removes the front card, hides the panel when the list is empty, and announces the new front card. Hiding an already empty list writes no `CLOSED`, because `close` replies for the cards still in the list.

Status text comes from `stateText`. When `secondsLeft` is above 0, the suffix is ` · N s`, and `N` is `Math.ceil(secondsLeft)`. `queued` says `Waiting for its turn` and shows no seconds. `touch` says to touch the named key, or `your security key`, to log in when `look` is `ssh-login` and to approve otherwise, then ` · Escape cancels`, then the seconds when any remain. `busy` names `heldBy`, shortened in the middle to 48 characters, and says the touch releases a cancelled request and does not run it. That second line also ends with ` · Escape cancels` and then the seconds. `error` says `This request failed`. `cancelled` says `Cancelled`. Neither shows seconds. `waiting` says `Approve to use` the key and does append the seconds. With 9.2 seconds left and no key name, the line is `Approve to use your security key · 10 s`. A verified PIN line ends with ` · Escape cancels` and the seconds. `queued`, `error`, `cancelled`, and a PIN card that is not verified do not show seconds.

The shared fixtures cover these shapes: `approval.json`, `approval-host-mismatch.json`, `queued.json`, `touch.json`, `busy.json`, `pin.json`, `pin-root.json`, and `close.json`. `plugin/test-card-model.js` parses every file in that directory. `card-client`'s `tests/contract.rs` compares the payloads it builds with six of those files: `approval.json`, `touch.json`, `busy.json`, `close.json`, `pin.json`, and `pin-root.json`. It never loads `queued.json` or `approval-host-mismatch.json`. Editing those two does not fail the Rust contract test. The node test is what parses them.

### PIN

[![A PIN card: the card-pin fetch and send](diagrams/sequence-pin.png)](diagrams/sequence-pin.svg)

A `pin` summon does not show its own title, subtitle, command, rows, or `keyName`. `parse` sets the title to `Security key PIN`, clears subtitle, command, and rows, leaves `keyName` unset, stores `pinSocket`, and sets `pin` to `checking`. `pinTries` omitted becomes `-1`, which the status line does not show. The status line while checking is `Checking this card…`. There is no field and no warning yet.

`shell.qml` starts that fetch from `open`, for every accepted card whose state is `pin`. It does not ask whether the card is in front. `SHOWN` is still only for the front card.

The helper path is only `pinHelper`. `HOME` must be a string, must start with `/`, and must not contain `..`. The path is that `HOME` plus `/.local/lib/remote-approval/card-pin`. Otherwise the command is null. `pinCommand` returns `[helper, verb, pinSocket]`. The verb is `fetch` or `send`. The PIN is never an argument.

`runPin` builds a `Process`. If the command is null or `createObject` fails, it sets `pin` to `untrusted` and returns. Otherwise it starts the process. Stdin is enabled. For a fetch the stdin line is empty. The process collects stdout until the stream ends, and `pinDone` runs only after both `onExited` and that stream end.

`fetched` changes a card only when the key, the state `pin`, the socket, and `pin === "checking"` all match. A late result does not move a card that has left `checking`. Exit 0 with JSON that has a string `title` and valid `rows` sets `pin` to `verified` and replaces title, subtitle, command, and rows with the cleaned fetched text. `subtitle` and `command` may be absent. `keyName`, when present, must match `^[A-Za-z0-9_-]{1,32}$` and is then cleaned. Anything else, including a non-zero exit and exit 0 with text that fails those checks, sets `pin` to `untrusted`. The warning is the fixed string `This card could not be verified`. There is no field.

On a verified card the status line asks for the PIN, names the key when the fetch returned one, adds the tries left when `pinTries` is at least 0, and says Escape cancels. The submit label is `Send PIN`. Enter calls `pinSubmit`. That requires a verified field, a command, and a non-empty field. It appends a newline, clears the field, and the shell sets `pin` to `sent` before starting `card-pin send` with that line on stdin. The status is then `Checking the PIN…`, with the key name when the fetch provided one. The field is gone until a new summon.

`pinDone` for `send` leaves `sent` in place on exit 0. Exit 3 sets `untrusted`. Any other non-zero exit sets `failed`, and the status says `The PIN could not be sent · Escape cancels`.

Escape calls `pinCancel`. The field is cleared and the reply is `CANCEL`. `send` is not started.

A later `show` for the same `requestKey` whose state is still `pin` replaces the card, sets `pin` back to `checking`, and fetches again, whether or not `pinSocket` changed. `open` does that for every accepted `pin` card. A failed fetch is not retried on its own. There is no timer that starts another fetch. `fetched` matches on key, state `pin`, socket, and `pin === "checking"`. An older in-flight result can still move that replacement while it is `checking` and the socket matches. A result that arrives after `pin` has left `checking` does not. A new socket also changes `requestIdentity`, which is `requestKey` plus `pinSocket`, so `AuthCard` clears the field on that change. The same socket does not change `requestIdentity`. If the field was showing, `showInput` going false still clears it.

`look` and `rootLogin` are copied onto the card before the PIN branch drops the summon text. `fetched` copies the rest of the card with `Object.assign`, so both survive a successful fetch. The test `a fetch keeps look and rootLogin` requires that. `rootWarning` returns the fixed string U+F071 plus ` SSH ROOT ACCESS REQUESTED` when `look` is `ssh-login` and `rootLogin` is true. It does not look at `pin`. `Card.qml` binds that string to `alertText`. `AuthCard.qml` draws it as white text on `#b91c1c` whenever it is non-empty. So a root SSH warning can show while the card is still `checking`, before fetch verifies it. The heading is also `SSH` plus the title, which during checking is `Security key PIN`, because `requestKindFor` returns `SSH` for `ssh-login`. An approval card, or a card with no `look`, never shows that box. The fixture is `pin-root.json`.

### What the code does today

These are current behavior. They are not fixes, and they are not a decision to change the code.

**A PIN fetch starts before the card is in front.** `open` calls `runPin(r.card, "fetch", "")` for every accepted `pin` card, including one `upsert` placed behind another card. `toAnnounce` returns only `cards[0]`. After the peer check passes, `card-pin` allows five seconds for the service's read and five seconds for its write. A hung connect is not under that bound. A failed peer check exits 3 at once. Once `fetch` has returned, `fetched` sets `untrusted` on a non-zero exit, and it will not change a card whose `pin` is no longer `checking`. A card that is not in front can therefore become `untrusted` before the owner sees it and before its caller hears `SHOWN`. A later successful fetch does not clear that. Exit 0 with text that fails the checks takes the same `untrusted` path. A failed fetch is not retried on its own. A later `show` for that key resets `pin` to `checking` and fetches again whether or not the socket changed. An older in-flight result can still apply to that new `checking` card when the socket matches.

**A helper that fails to start stays on `Checking this card…`.** `runPin` sets `untrusted` only when `pinCommand` is null or `createObject` fails. A missing binary is neither. The code does not stat the file. `HOME` can still be absolute and free of `..`, so the command is the path under that home. The installed Quickshell is `0.3.2.r7.g2b4501a-8.1`. Its `Process::onErrorOccurred` for `QProcess::FailedToStart` logs `Process failed to start, likely because the binary could not be found`, drops the process, and does not emit `exited` and does not end the stdout stream. `shell.qml` reaches `pinDone` only from `finish`, which requires both. `pin` stays `checking`. The status stays `Checking this card…`. There is no warning and no field. Enter does not submit. Escape still replies `CANCEL`. The deadline still replies `EXPIRED`.

**A root SSH warning can show before the fetch.** For state `pin`, `parse` keeps `look` and `rootLogin` and drops the summon's title, subtitle, command, rows, and `keyName`. `rootWarning` does not wait for `verified`. A summon with `look` `ssh-login` and `rootLogin` true shows the red box, the ssh accent, and the `SSH` heading while the status is still `Checking this card…`. The box text is the fixed warning, not the summon's title.

**The preview harness is not installed.** [tools/preview.sh](../tools/preview.sh) shoots every example in `gui-sandbox`. Each `PIN=… shot` and `UNTRUSTED=1 shot` assignment lasts only for that call, so later examples get no typed digits. A run on 2026-12-01 made no `queued-typed.png` or `touch-typed.png`. The 2026-11-25 draft said the opposite. [tools/preview/shell.qml](../tools/preview/shell.qml) substitutes `AUTH_CARDS_PIN_HELPER`, the stub [tools/preview/card-pin-stub](../tools/preview/card-pin-stub), only in that harness. The plugin does not read that variable.

### Where the earlier plan and the code differ

The plan text is the `auth-cards` section of the 2026-11-22 remote-approval design, the heading `### auth-cards (new repo, QML)`. The code is the tree named above. Neither side is edited here.

The section and the code agree that this repo owns the card layout, one Quickshell plugin, and the display protocol. They agree the consumer in that project is `seat-agent-proxy` only. `card-pin` is a helper the plugin runs. It is not a second protocol consumer. They agree the plugin knows nothing about PAM, SSH, or keys as those systems. The code does not speak to them. They agree the display protocol is a JSON payload plus a reply path, with the schema in this repo and fixtures both sides use. The section says this reuses the ssh-askpass pattern rather than inventing a channel. This document did not re-read that older program.

They differ on the following. The code is what runs.

- **Seat card states in use.** `seat-agent-proxy` sends only `touch`, `busy`, `pin`, and `error`. `queued`, `waiting`, and `cancelled` have no caller.
- **States.** The section lists `queued`, `waiting`, `touch`, `busy`, `error`, and `cancelled`. `CardModel.js` and the schema also include `pin`. The fixtures `pin.json` and `pin-root.json` use it.
- **Row kinds.** The section says each row is marked trusted, reported, or observed. The schema and `KINDS` also include `warning`. `Card.qml` shows warning rows on the face.
- **Reply spelling.** The section writes shown, approve, cancel, expired, and closed in lowercase. The plugin writes `SHOWN`, `APPROVE`, `CANCEL`, `EXPIRED`, and `CLOSED`.
- **Payload.** The section lists title, optional subtitle and command, rows, state, deadline, and a reply path. A `show` in the schema also requires `version` 1, `action`, and `requestKey`, and it may include `heldBy`, `keyName`, `look`, `rootLogin`, and, for `pin`, `pinSocket` and `pinTries`. A `close` payload is only `version`, `action`, and `requestKey`, and it writes no FIFO line. The section does not mention `close` or the PIN fields.
- **Theme.** The section says the module defines a small theme interface and generic rows instead of the polkit-specific properties on the frozen `AuthCard.qml`. `shell.qml` is that interface, and `Card.qml` passes generic rows. `AuthCard.qml` is no longer a copy: since 2026-12-01 it is the only card, and omarchy-auth-prompts packages it. It still defaults colors from `Color.polkit` and still builds process rows for the local polkit card. `Card.qml` passes `requestingProcess` null, so those rows stay empty on a seat card.
- **What is tested.** The section says the schema has a contract test here and in `card-client`. This repo's check is `just check`: `node plugin/test-card-model.js` (202 checks of `CardModel.js` and `Accent.js`), the 16 Qt tests of `AuthCard.qml` in `tests/qml`, and `qmllint`. The node test parses every example. It does not run a JSON Schema validator. `card-client`'s `tests/contract.rs` compares built payloads with `approval.json`, `touch.json`, `busy.json`, `close.json`, `pin.json`, and `pin-root.json` only. `shell.qml` and `Card.qml` have no test. The gaps are listed in [docs/open-items.md](open-items.md).

## API / Interface Changes

Nothing here changes the interface. The schema is the caller contract for card-v1. `CardModel.parse` is what the running plugin enforces, and it is looser, as listed under "Summon, reply, and the front card". No validator is added by describing that gap.

A caller sends one JSON object to `open`. A `show` carries version, action, request key, title, state, rows, deadline, and reply path, plus the optional fields the schema lists. A `close` carries version, action, and request key. The schema rejects extra fields. `parse` accepts a `close` that has them, and it ignores unknown `show` fields except `pinHelper` after a valid `pin` socket.

The plugin writes at most these lines, each with a trailing newline, to the caller's FIFO: `SHOWN`, `APPROVE`, `CANCEL`, `EXPIRED`, `CLOSED`. A `CardModel.parse` refusal writes nothing. A JSON syntax error writes nothing and logs nothing. A `close` action writes nothing.

The PIN helper's argv is only the fixed path, `fetch` or `send`, and the socket. The PIN crosses only as stdin of `send`. The fetched text is one JSON object with `title`, `rows`, and optional `subtitle`, `command`, and `keyName`. That object is not a summon payload. It has no `reply` and no `action`.

`card-client`'s contract test compares six fixtures: `approval.json`, `touch.json`, `busy.json`, `close.json`, `pin.json`, and `pin-root.json`. The node test parses the other two as well. Changing the schema or an example that `card-client` builds changes both repos. The rule is in [/mnt/work/projects/auth-cards/AGENTS.md](/mnt/work/projects/auth-cards/AGENTS.md).

## Data Model Changes

There is no stored record and no migration. The plugin keeps an in-memory list.

A shown card has `action`, `requestKey`, `title`, `subtitle`, `command`, `heldBy`, `state`, `rows`, `deadlineUnix`, and `reply`. It may have `look`, `rootLogin`, and `keyName`. A PIN card also has `pinSocket`, `pinTries`, and `pin`. `announced` is added by the shell, not by the payload.

`pin` is `checking`, `verified`, `sent`, `failed`, or `untrusted`. The field exists only for `verified`. `upsert` keeps list order and the `announced` flag. `sweep` splits the list at `deadlineUnix`. The list dies with the shell process. A restart starts empty.

## Alternatives Considered

**A payload-named helper.** On a `pin` card, after `pinSocket` matches, `parse` refuses `pinHelper`. The comment on that check says any owner process can summon a card, so a payload that names a program to run is refused. Any other `pinHelper` is ignored and is not copied. The trade-off is that a summon cannot point the installed plugin at another binary. The preview harness can, only because it is a different program and it ignores the payload for the path. A named helper would run as the shell's user with a path chosen by whoever can summon. The plugin never takes that path.

**Trusting the summon's PIN text.** The code drops title, subtitle, command, rows, and `keyName` until `card-pin fetch` exits 0 and the JSON passes the checks. The schema comment says the same for title, subtitle, command, and rows. The trade-off is a card that says `Security key PIN` and `Checking this card…` until the fetch returns, and a fixed warning with no field when it does not. The summon cannot place its own service text on that card. `look` and `rootLogin` are not part of that drop. That exception is recorded above, not chosen away here.

**Replying `CANCEL` when the deadline passes.** `sweep` replies `EXPIRED` in every state. `CardModel.js` says a deadline means nobody answered, which is not the owner's no. `card-client` maps `EXPIRED` to a deadline, not a cancel. Replying `CANCEL` would make a timeout look like Escape. The code does not do that.

## Security & Privacy Considerations

The plugin trusts a payload enough to show a card. It does not authenticate the summoner. The comment in `parse` says any owner process can summon a card. The shell command is local. The checks below are what the plugin enforces. They are not an auth boundary against another user.

A summon cannot choose the program. `pinHelper` is refused only when `state` is `pin` and `pinSocket` has already passed. Anywhere else it is ignored. The running path is still only `HOME` plus a fixed suffix, and only when `HOME` is absolute and contains no `..`. The reply path and the PIN socket must match the `/run/user/<uid>/remote-approval/` patterns and must not contain `..`.

The reply write requires a FIFO the user owns, uses `dd` with `conv=nocreat`, and is wrapped in `timeout 5`. A missing caller does not leave a regular file behind.

Displayed text is cleaned before it is shown. The cap is 512 characters. Control characters and bidirectional and zero-width marks are escaped so a value cannot hide or reorder the card.

The PIN is not put in argv, not written to the reply FIFO, and not logged by the plugin. `pinSubmit` clears the field before `runPin`. The process clears its stdin property after the write. Escape clears the field and does not call `send`. `card-pin` reads the PIN from stdin before it connects, keeps it in a locked buffer, and wipes it if the service check fails. Those last steps are in `card-pin`, not in this repo. The plugin's job is to put the line only on that stdin.

Until a fetch verifies the card, the summon's title, subtitle, command, rows, and `keyName` are not shown. A failed fetch shows the fixed warning and no field. The remaining exposure is the one the code keeps: `look` and `rootLogin` from the summon are shown immediately, so a summon can put up the ssh accent and the fixed root box before the service has been checked. The box text is not attacker-controlled. The accent and the `SSH` heading are.

`SHOWN` is how `card-client` learns the card is the one on screen. The plugin can still start a PIN fetch before that line. If the peer check passes, the five-second read and write timeouts then run while another card is in front. A hung connect is not cut off, so the card can stay on `Checking this card…` for longer than five seconds. Once `fetch` returns, a non-zero result stays `untrusted`. Severity: a queued PIN card can lose its field for that socket before the owner sees it. What the code already does: Escape still cancels, and the deadline still expires. A failed fetch is not retried by itself. A later `show` for that key fetches again even when the socket is unchanged. An older in-flight result can still apply to the new `checking` card when the socket matches.

A missing `card-pin` binary does not take the `untrusted` path. Severity: the card can sit on `Checking this card…` with no field until Escape or the deadline. Quickshell logs the failed start. The plugin does not turn that into the warning.

## Observability

The plugin logs a `CardModel.parse` refusal with `console.warn` and `r.error`, the text `auth-cards: refused payload:`. A JSON syntax error returns before that log and leaves no plugin line. The plugin does not log `SHOWN`, `APPROVE`, `CANCEL`, `EXPIRED`, `CLOSED`, or the PIN. A helper that fails to start is logged by Quickshell, not by `pinDone`, because `pinDone` does not run. Quickshell's line is `Process failed to start, likely because the binary could not be found`.

There are no metrics and no alerts in this repo. The 2026-11-22 design's Logging section is about `approve-pam` and the proxy journal. It is not a log from this plugin. A caller that never sees `SHOWN` learns that from its own wait, in `card-client`, not from a plugin counter.

The useful signals on a seat are the card itself, the reply line, and `card-pin`'s exit code as the plugin applies it: `verified`, `sent`, `failed`, or `untrusted`.

## Rollout Plan

The plugin is already implemented and the commit above is already pushed. There is no feature flag in the plugin.

`keepLoaded` means the running shell keeps the plugin it loaded. A save to the files does not update that process. The repo rule is to test in `gui-sandbox`, and to apply with `omarchy-restart-shell` only when no `pkexec` is in flight.

The check in this repo is `just check`. That runs `node plugin/test-card-model.js`, the Qt tests in `tests/qml` offscreen with `qs.*` stubs, and `qmllint` on the plugin QML. It does not start the shell and it does not run `card-pin`.

The pictures [sequence-install.svg](diagrams/sequence-install.svg) and [deployment-machines.svg](diagrams/deployment-machines.svg) show both install paths and what each host runs. The seat installer links the plugin directory passed as `--cards-plugin` to `~/.config/omarchy/plugins/remote-approval.auth-cards` and enables that id. It also installs `card-pin` under `~/.local/lib/remote-approval/`. Rolling back a plugin change means restoring that linked directory and restarting the shell with no `pkexec` in flight. On main the link points at the primary checkout, so an uncommitted edit there is live after the next restart. omarchy-auth-prompts copies `AuthCard.qml` into an immutable release named `-card-<digest>`, so the local cards change only on its next install. The plugin has no second switch inside `open`.

`tools/preview.sh` is a screenshot harness for `gui-sandbox`. It is not part of that install.

## Key Decisions

These are decisions already in the code and the protocol.

**One keepLoaded panel plugin.** The id is `remote-approval.auth-cards` and the entry is `shell.qml`. The shell must already have the plugin mounted to deliver a summon. A file save does not reach that process.

**card-v1 is the contract.** The schema and `protocol/examples/` are what this repo and `card-client` share. A protocol change moves both.

**The plugin does not implement PAM, SSH, or keys.** `seat-agent-proxy` is the consumer. The plugin draws `look` and runs the fixed PIN helper. It does not open a session or touch a key.

**One reply line, on a FIFO the caller made.** The write is guarded by `[ -p ]` and `[ -O ]`, limited by `timeout 5`, and uses `conv=nocreat`. A gone caller must not leave a regular file.

**`SHOWN` once, for the front card, when the panel is visible.** The caller acts only after that. A card that is not in front is not announced.

**`APPROVE` leaves the card. `CANCEL` and `EXPIRED` remove it. `EXPIRED` is not `CANCEL`.** Enter on a waiting card is the owner's yes, and the caller moves the card on. A deadline means nobody answered.

**`close` writes no FIFO line. `CLOSED` is the shell hiding the plugin.** Withdrawing one request is not an owner outcome, and it is not every open card ending because the shell hid the plugin.

**Enter submits only a waiting card or a verified PIN field. Escape always cancels. No bare-letter keys.** A touch card does not approve on Enter. The touch is the approval. Omarchy uses Enter and Escape.

**The PIN helper is a fixed path, or it is not run.** The path is absolute `HOME` with no `..`, plus `/.local/lib/remote-approval/card-pin`. A payload field `pinHelper` is refused only when `state` is `pin` and `pinSocket` has already matched, because any owner process can summon a card. On every other payload that field is ignored. The plugin still does not run a program the payload names.

**A PIN card does not show the summon's text.** The title becomes `Security key PIN` until fetch returns exit 0 and valid JSON. The PIN goes only on stdin of `card-pin send`. Escape clears the field and does not send.

**Text is cleaned before display.** A value must not hide text or reorder the card, and it is capped at 512 characters.

**`look` picks the accent. `rootLogin` adds a fixed red box only on an ssh-login card.** A remote request must not pass for the local pkexec dialog. The box is white on `#b91c1c` and reads `SSH ROOT ACCESS REQUESTED` after U+F071.

## Open Questions

The sources do not answer these. This document does not pick an answer.

Should a `pin` fetch wait until that card is in front? `open` starts it immediately, and `SHOWN` waits for the front card. After the peer check, `card-pin` allows five seconds for the service's read and five seconds for its write. A hung connect has no such limit. A failed peer check exits 3 immediately. Once `fetch` returns, a non-zero result stays `untrusted`. The sequence picture shows the fetch on the summon, not on `SHOWN`. It does not say what should happen when the card is behind another.

Should `look` and `rootLogin` stay hidden until the fetch verifies the card? The code shows them at once, and the model test requires a successful fetch to keep them. The schema says the summon's title, subtitle, command, rows, and `keyName` are not shown. It does not say whether the root box waits.

Should a helper that fails to start become `untrusted`? The code does that when `pinCommand` is null or `createObject` fails. A missing binary takes neither path, Quickshell does not emit `exited` for `FailedToStart`, and the card stays on `Checking this card…`. This repo does not say which of those outcomes is required.

## References

- [docs/diagrams/README.md](diagrams/README.md), the picture index
- [docs/open-items.md](open-items.md), open items and gaps
- [protocol/card-v1.schema.json](../protocol/card-v1.schema.json) and [protocol/examples/](../protocol/examples/)
- [plugin/](../plugin/): `shell.qml`, `CardModel.js`, `Accent.js`, `Card.qml`, `AuthCard.qml`, `manifest.json`
- [/mnt/work/projects/omarchy-auth-prompts/docs/specs/2026-11-22-remote-approval-design.md](/mnt/work/projects/omarchy-auth-prompts/docs/specs/2026-11-22-remote-approval-design.md), section `auth-cards`
- [/mnt/work/projects/omarchy-auth-prompts/docs/architecture/three-repositories.md](/mnt/work/projects/omarchy-auth-prompts/docs/architecture/three-repositories.md) and [authentication-ui.md](/mnt/work/projects/omarchy-auth-prompts/docs/architecture/authentication-ui.md)
- [/mnt/work/projects/remote-approval/docs/architecture.md](/mnt/work/projects/remote-approval/docs/architecture.md)
- Boundary code read, not changed: [/mnt/work/projects/remote-approval/crates/card-client/src/lib.rs](/mnt/work/projects/remote-approval/crates/card-client/src/lib.rs) and [/mnt/work/projects/remote-approval/crates/card-pin/src/lib.rs](/mnt/work/projects/remote-approval/crates/card-pin/src/lib.rs)

## PR Plan

No code change is scheduled by this document. The fixes and decisions still open are numbered in [docs/open-items.md](open-items.md). The open questions above need the owner's answer before a patch.
