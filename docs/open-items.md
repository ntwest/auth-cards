---
kind: status
status: active
created: 2026-12-01
last_verified: 2026-12-05
---

# auth-cards open items and gaps

## Reconciliation on 2026-12-05

This file remains the open-work list. The December 1 review below is retained as dated history.
Current checked behavior is in the [architecture topics](architecture/README.md); unfinished intent
is in the [intent map](context/intent-map.md).

Item 5(c) is resolved by master `0d758ba`: the fixed helper now runs through `/usr/bin/env`, so a
missing helper reports a failed exit and the card becomes untrusted with no field. The model suite
checks that subprocess result. There is still no full shell-host integration test.
Items 5(a) and 5(b), fetch timing and unverified look/root-warning presentation, remain open.

The release, host, branch, worktree, line-count, and sprawl observations below are December 1
observations, not fresh checks. The docs migration does not deploy, push, clean other branches,
or change budgets. The old walkthrough is now a superseded redirect, and its stale missing-helper
diagram is corrected. No sibling documentation is changed.


This is the review of 2026-12-01 on branch `review-20261201`. It lists every open item found, with its state, the evidence, and the next step. A closed section records what earlier handoffs asked for and is already done. The gaps sections list missing tests, contracts between repos that no file in this repo writes down, places where docs and code disagree, and risky spots.

Sources read: `AGENTS.md`, `docs/`, the git log, shared facts from `knowledge-remember search auth-cards`, omarchy-auth-prompts' `docs/architecture/*.md` and the 2026-11-28 seat key service handoff, and remote-approval's `docs/architecture.md` and the `card-client`, `card-pin`, `seat-agent-proxy` and installer crates. No host was touched. Live state below comes from dated shared facts, not from a fresh check.

## Open items

| # | Item | State and evidence | Next step | Who |
| --- | --- | --- | --- | --- |
| 1 | Master is 6 commits ahead of `origin/master`. | `git rev-list --left-right --count origin/master...master` gave `0 6` on 2026-12-01. `origin/master` is `dda73d2`. The unpushed commits are `d617d0d` through `463dd6a`. | Push master after this branch is reviewed and merged. | Lead session, with the owner's go-ahead. |
| 2 | Every host still runs card digest `1de1164ec912`. Master's card is `6057deb3dc02`. | The shared fact `auth-prompts-release-5b8b864-20261201` names `-card-1de1164ec912` on main, Legion and Asus. That digest matches `AuthCard.qml` at `dda73d2` and `d24288c`. Commit `463dd6a` removed the "Remote job process" and "Reported by" rows, which changes the digest. omarchy-auth-prompts no longer passes `reportedBy`: a grep of its QML, JS and Python outside `_archive` finds none. | The next omarchy-auth-prompts user release picks up the new card. Run its gate with `--auth-card` at master, then a labelled `pkexec-queued` check on each host. | omarchy-auth-prompts session. |
| 3 | The tests module is over its line budget: 569 of 367. | `agent-practice-sprawl check --no-update --strict` reports `FAIL module-budget tests`. The Qt tests and their `qs.*` stubs moved here in `463dd6a`, about 250 lines. | The owner decides whether to raise the budget. About 655 would be today's size plus 15%. This review did not raise it. | Owner. |
| 4 | `AuthCard.qml` has a file-complexity smell. | `WARN smell-file-complexity plugin/AuthCard.qml::<module>`, with no baseline entry. The file is 538 lines. It holds layout, keyboard handling, process rows, agent rows and the details list. | Split when the card next changes. The natural cut is the process and agent rows, about 40 lines. But omarchy-auth-prompts packages one file, so a split needs its installer to carry two files. Agree that first. | Owner, with the omarchy-auth-prompts session. |
| 5 | Three behavior questions from the 2026-11-25 architecture draft are still open. | (a) A PIN fetch starts before its card is in front. (b) `look` and `rootLogin` show before the fetch verifies the card. (c) A missing `card-pin` binary leaves the card on "Checking this card…" instead of `untrusted`. (a) and (b) are still true in `plugin/shell.qml` and `plugin/CardModel.js` today. (c) is read from the code and from Quickshell's `Process` source: `shell.qml` has no handler for a failed start. It has not been run. | Ask the owner which outcome each one should have. (c) is the clearest fix: handle the `Process` start error and set `untrusted`. | Owner. |
| 6 | The merged worktree `/mnt/work/worktrees/auth-cards/model-sprawl` is still checked out. Branch `feat/pin-mode` is still local. | `refactor/card-model-sprawl` at `d617d0d` is an ancestor of master, and that worktree is clean. `feat/pin-mode` was merged before 2026-11-28, as the handoff of that day records. | Remove the worktree and both branches with the `git-cleanup` skill. | Lead session. |
| 7 | `tools/preview.sh` writes to an old default folder. | Its default output is `/mnt/scratch/omarchy-auth-prompts/remote-approval-slice4/cards`, from a finished slice. `.gitignore` still lists `tools/preview/Card.qml`, `CardModel.js` and `AuthCard.qml`. The harness stages its files in a `mktemp` folder, so those paths are never written. | Default to the session scratch folder, or require the argument. Drop the stale `.gitignore` lines. This review added `tools/preview/Accent.js` to keep the list consistent, which the cleanup should drop too. | Any session. |
| 8 | Asus runs an older panel plugin than main. | Shared fact `asus-ssh-seat-to-main-live-20261129`: Asus installed the plugin from `dda73d2`. Main links the live checkout. | Reinstall Asus's seat with `--cards-plugin` at the merged master when the next remote-approval seat install runs there. | Lead session, at a planned install. |

## Closed since the 2026-11-28 handoff

- **Rebuild the local pkexec card on auth-cards.** Done. omarchy-auth-prompts packages `plugin/AuthCard.qml` into its polkit and askpass plugins (commit `09ab6b3` there, decision `docs/adr/0001-local-polkit-shares-auth-card.md`). Live checks passed on main, Legion and Asus on 2026-11-29 and on four hosts on 2026-12-01 (shared facts `local-polkit-auth-cards-live-20261129`, `laptop-local-auth-cards-live-20261129` and `auth-prompts-release-5b8b864-20261201`).
- **Card wait as a setting.** Done in remote-approval. `seat.toml` takes an optional `[card_wait]` table with `touch_secs` and `pin_secs`, reloaded on `SIGHUP`. Its `docs/architecture.md` records it under "Mid level: inside the seat key service".
- **The card's Qt tests live with the card.** Done in `463dd6a`. `just check` runs `tests/qml/tst_auth_card.qml`: 14 test functions, which qmltestrunner reports as 16 with its setup and teardown.
- **Diagrams disagree with the code.** Fixed on this branch. The 2026-11-25 draft listed four wrong phrases and left the pictures alone. The pictures are now redrawn: a JSON syntax error no longer goes through `parse`; a missing `card-pin` no longer leads to `untrusted`; and Enter submits only a waiting card or a verified PIN field.
- **Module charters.** Done on this branch. Every module in `agent-practice-sprawl.toml` now has an `owns` sentence. `plugin` is split into `card` (`AuthCard.qml`) and `card-host` (the rest of `plugin/`). Their budgets add up to the old 1366.
- **Stale sprawl baseline.** Done on this branch. The entries for `CardModel.js::parse`, which the card-model refactor removed, are gone. The `AuthCard.qml::space` "function" is accepted with its cause: lizard has no QML grammar and reads the `Column` after `Style.space(12)` at line 186 as one 257-line function.
- **`CardModel.js` mixed two jobs.** Done on this branch. The accent colour maths moved to `plugin/Accent.js`. `CardModel.js` went from 435 to 321 lines.

## Missing tests

1. **`shell.qml` has no test.** `open`, `announce`, `answer`, `close`, `reply`, the 500 ms sweep, `runPin` and `pinDone` hold the plugin's lifecycle rules: `SHOWN` once and only for the front card, `CLOSED` for each open card, the FIFO guard, and the PIN state changes. Only the pure functions in `CardModel.js` and the drawing in `AuthCard.qml` are tested. A `qmltestrunner` test can load `shell.qml` with a stub `Process` and check the replies it would write.
2. **`Card.qml` has no test.** Its bindings decide `showSubmit`, `submitOnEnter`, the warning text and the accent. The rule "a touch card does not approve on Enter" lives only there.
3. **No test checks the examples against the schema.** `plugin/test-card-model.js` parses every example with `CardModel.parse`. Nothing validates them against `protocol/card-v1.schema.json`, and `parse` is looser than the schema. `parse` accepts unknown fields, while the schema sets `additionalProperties` to false. A small JSON Schema check in `just check` would catch an example or a schema edit that drifts.
4. **Two examples have no Rust check.** `card-client`'s `tests/contract.rs` compares its payloads with six examples. It never loads `queued.json` or `approval-host-mismatch.json`, so an edit to either fails nothing on the Rust side.
5. **The fetched PIN text has no fixture.** `card-pin fetch` prints `card_client::text_json`. `CardModel.fetched` parses it. No example file holds that shape, so the two sides are tested apart.
6. **The Rust contract test reads the live checkout.** By default `card-client`'s contract test reads `/mnt/work/projects/auth-cards/protocol/examples`, whatever branch is checked out there. `AUTH_CARDS_PROTOCOL` overrides it. A remote-approval build therefore tests against whatever the auth-cards checkout holds that day, not a pinned contract.

## Contracts between repos that this repo does not write down

1. **The fetched PIN text.** One JSON object: `title`, `rows`, and optional `subtitle`, `command` and `keyName`. It is defined only by `card_client::text_json` in remote-approval and `CardModel.fetched` here. It is not in the schema.
2. **The `card-pin` program contract.** The argv is `card-pin fetch|send <socket>`, the PIN goes on stdin, and exit codes are 0 done, 1 failed, 2 usage and 3 untrusted. The path suffix `/.local/lib/remote-approval/card-pin` is written in `CardModel.js` and, as `USER_LIB_SUBDIR` plus `CARD_PIN_BIN`, in remote-approval's `layout` crate. Nothing ties the two.
3. **`AuthCard.qml`'s property interface.** omarchy-auth-prompts' polkit and askpass adapters can set any of its 41 settable properties and connect its two signals, `submitRequested` and `cancelRequested`. That interface is the real contract with the local cards. It has no version, and the only guard is this repo's Qt tests plus the release digest.
4. **Theme keys.** The plugin reads `remote-privilege.accent` and `ssh-askpass.accent` from the shell's colour settings. The same keys name the colours of the older ntw prompts. They are documented only in `Card.qml` comments.
5. **The plugin id.** `remote-approval.auth-cards` is written in `plugin/manifest.json`, as a fallback in `shell.qml`'s `hideSelf`, and as `CARDS_PLUGIN_ID` in remote-approval's `layout` crate. AGENTS.md names it. Nothing checks that the three agree.

## Docs that disagree with the code

1. **This repo's `docs/architecture.md`**, the 2026-11-25 draft. It said `docs/` was untracked, which stopped being true when `dda73d2` committed it. It called `AuthCard.qml` a copy of the frozen card, when it is now the only source. It also said the preview harness leaks `PIN` and `UNTRUSTED` into the `queued` and `touch` shots. That is wrong. bash keeps a `PIN=… shot` assignment only for that call, and a preview run on 2026-12-01 made no `queued-typed.png` or `touch-typed.png`. This branch corrects those passages.
2. **omarchy-auth-prompts `docs/architecture/authentication-ui.md`**, section "Details separates sources of information". It still says the card can show "Remote job process" and "Reported by" rows. `463dd6a` removed them.
3. **remote-approval `docs/architecture.md`**, "Goals and non-goals". It still lists "No move of the frozen local polkit card or ssh-askpass onto `auth-cards`" as a non-goal. omarchy-auth-prompts has since moved both onto this card. The non-goal is about remote-approval's own scope, but it now reads as a statement about the system.
4. **omarchy-auth-prompts `docs/architecture/three-repositories.md`** was brought up to date on 2026-12-01 and now names auth-cards at `463dd6a`. Its list of plugin files will lack `Accent.js` once this branch merges.
5. **`Card.qml` and `shell.qml` describe `waiting` and `APPROVE` as live paths.** No caller sends `queued`, `waiting` or `cancelled`. `seat-agent-proxy` sends only `touch`, `busy`, `pin` and `error`, as `card.rs`, `conn/card_wait.rs` and `conn/pin_flow.rs` show. remote-approval treats an `APPROVE` reply as a failure, byte 5, so the Enter-to-approve path has no live caller.

## Risky spots

1. **On main, the live seat plugin is the primary checkout's working tree.** The seat installer symlinks `--cards-plugin`. Main's link points at `/mnt/work/projects/auth-cards/plugin`, and so does the shared fact `remote-approval-seat-install-20261125`. Any uncommitted edit there, from any session, goes live on the next shell restart. This branch works in a worktree to stay out of it. Fix: point the link at a release folder, or at a dedicated clean worktree on master, so only merged code reaches the seat.
2. **Hosts without a checkout copy the card from main.** omarchy-auth-prompts' installer tells Legion, Asus and basement to copy `plugin/AuthCard.qml` from main's checkout. With item 1 open, that copy can carry unpushed and unreviewed bytes. The release digest records what was copied, but not which commit it came from.
3. **Any process of the owner can summon a card.** The card is not an authentication boundary. `parse` says so, and refuses a payload that names a program. Also, `look` and `rootLogin` show before a PIN card is verified, so a summon can put up the SSH accent and the root warning box. The box's text is fixed. This is open item 5(b).
4. **An unused approve path.** Enter on a `waiting` card replies `APPROVE`, and the card stays. No caller uses it today, so it is untested in practice. If a future caller sends `waiting` and expects `APPROVE` to mean "approved", the touch-is-the-approval rule would be bypassed on that caller's side. Remove `waiting` and `APPROVE`, or document them as reserved.
5. **The tests module ratchet is failing in observe mode.** Nothing blocks today. If the repo moves to enforce mode before item 3 is settled, every commit fails.

## Questions for the owner

1. Should the seat's plugin link on main point at a clean master worktree or a release folder, instead of the primary checkout? See risky spot 1.
2. Raise the tests budget to about 655, or keep the tests module failing until the shell tests land?
3. The three PIN behavior questions in open item 5.
4. Should `queued`, `waiting`, `cancelled` and the `APPROVE` reply stay in card-v1? No caller sends or uses them today.
