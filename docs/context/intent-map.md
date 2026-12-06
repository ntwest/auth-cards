---
kind: context
status: active
last_verified: 2026-12-05
---
# Unfinished auth-cards work

The architecture migration changes documentation only. [docs/open-items.md](../open-items.md) remains
the open-work list, including its dated deployment and review history.
This map carries unresolved intent out of the superseded walkthrough.

## Active bets

The owner's documentation migration is complete when the topic pages, diagrams, strict docs check,
and repository gate pass. Its branch is `docs/architecture-20261205`; no runtime change is planned.
See [current state](current-state.md) and [architecture](../architecture/README.md).

## Deferred work

- **Host and adapter tests:** add behavior coverage for `shell.qml` and `Card.qml`. Current Qt tests
  load only `AuthCard.qml`; the model suite tests pure functions and the missing-helper subprocess.
  Evidence: [gate](../../justfile), [Qt suite](../../tests/qml/tst_auth_card.qml), open-work missing tests 1–2.
- **Protocol coverage:** validate examples against JSON Schema, add a shared fetched-text fixture,
  and coordinate Rust example coverage and fixture selection with remote-approval.
  Evidence: [schema](../../protocol/card-v1.schema.json), [model tests](../../plugin/test-card-model.js),
  open-work missing tests 3–6. The parser currently accepts extras the schema forbids.
- **Preview cleanup:** replace the old default output path and remove stale staged-QML ignore entries.
  Evidence: [preview](../../tools/preview.sh), [.gitignore](../../.gitignore), open item 7.
- **Shared interface checks:** document or test the fetched-text shape, helper argv/exit codes,
  QML property interface, theme keys, and plugin id across consumers.
  The architecture now describes these boundaries; cross-repository enforcement remains absent.
  Evidence: [PIN flow](../architecture/pin-verification.md), [presentation](../architecture/card-presentation.md),
  and open-work contracts 1–5.

## Rejected directions

The model rejects a payload-selected PIN helper on PIN cards. The fixed installed helper prevents
a summon from choosing an executable. No work here reopens that choice.
Evidence: [model](../../plugin/CardModel.js), `parsePin`, `pinHelper`, and `pinCommand`.

## Blocked (waiting on)

A shared-card split needs the consumer installer to carry additional files. Keep that coordination
with omarchy-auth-prompts before changing packaging. Evidence: open item 4 and
[shared drawing](../../plugin/AuthCard.qml).
No sibling repository is changed by this migration.

## Needs owner decision

- **Fetch timing:** should fetching wait until the card is in front? It currently starts on every
  PIN show, before visibility is guaranteed. The code establishes behavior but not the desired policy.
  Evidence: [host](../../plugin/shell.qml), `open`; [PIN timing](../architecture/pin-verification.md#timing-and-trust-limits);
  open item 5(a).
- **Unverified presentation:** should look and the root-warning flag wait for service verification?
  They currently survive `parsePin`. The schema does not resolve the desired policy.
  Evidence: [model](../../plugin/CardModel.js), `parsePin`; open item 5(b).
- **Unused protocol states:** retain or remove `queued`, `waiting`, `cancelled`, and `APPROVE`?
  The current parser supports them; the December 1 review found no live caller using them.
  No protocol change is authorized here. Evidence: [schema](../../protocol/card-v1.schema.json),
  [protocol page](../architecture/display-protocol.md), open-work owner question 4.
- **Growth budget:** the dated review requests a tests-budget decision and a future card split.
  This migration does not remeasure or change sprawl policy. Evidence:
  [sprawl configuration](../../agent-practice-sprawl.toml), open items 3–4.

## Resolved intent

The missing-helper question from the old walkthrough is resolved by master `0d758ba`.
`pinCommand` uses `env`, and the subprocess regression requires failed exit, untrusted warning,
and no field. This does not prove a full Quickshell integration path.
Evidence: [model regression](../../plugin/test-card-model.js) and [PIN flow](../architecture/pin-verification.md).

## Legacy-unverified sweep

The baseline checker reported no `legacy_unverified` findings. It indexed six documents,
including the newly bootstrapped governance file. The old architecture and diagram index lacked
structured status, but their unknown kinds did not trigger that finding.
The read-only analyzers classified the walkthrough as superseded after promotion, the diagram
index as still active, and the open-work list as still active. These classifications are now declared.
The retirement receipt is in [decisions](decisions.md).
