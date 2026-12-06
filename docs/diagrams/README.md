---
kind: architecture
status: active
last_verified: 2026-12-05
---
# auth-cards diagrams

These diagrams explain the current [architecture topics](../architecture/README.md).
Local behavior follows auth-cards master `0d758ba`. Consumer flows are boundary examples,
not proof of current deployments. Each source records its evidence.

## Structure and ownership

| Picture and editable source | Reader question | Further view |
| --- | --- | --- |
| [Context SVG](context.svg), [source](context.puml) | Who uses auth-cards? | Links to container SVG. |
| [Container SVG](container.svg), [source](container.puml) | Who uses the panel, shared card, protocol, and preview? | Links back to context and into panel components. |
| [Component SVG](component-panel_plugin.svg), [source](component-panel_plugin.puml) | Which file owns each panel responsibility? | Links back to container SVG. |
| [Historical machines SVG](deployment-machines.svg), [source](deployment-machines.puml) | What did the December 1 records say ran on each host? | Dated history only, not current inventory. |

The container picture includes shared code and contract artifacts for orientation; they do not all
run as separate processes. [names.puml](names.puml) holds the shared labels and aliases.

## Lifecycle and interaction

| Picture and editable source | Answer |
| --- | --- |
| [Card lifecycle SVG](sequence-show.svg), [source](sequence-show.puml) | Parsing precedes upsert; SHOWN belongs only to the visible front card. Replies distinguish Escape, expiry, and shell hiding. |
| [PIN SVG](sequence-pin.svg), [source](sequence-pin.puml) | A fixed helper fetches service text; only verification enables input. Missing helper now produces an untrusted warning. |
| [Card states SVG](state-card.svg), [source](state-card.puml) | An accepted card can wait behind the front card. PIN checking, verified, sent, failed, and untrusted are separate substates. |
| [Keyboard activity SVG](activity-card-keys.svg), [source](activity-card-keys.puml) | Guards, focus, and enabled flags decide whether a key cancels, submits, or opens Details. |
| [Delivery SVG](sequence-install.svg), [source](sequence-install.puml) | Consumers link the plugin or package shared-card copies. Loaded code needs a later shell restart. |

## Consumer boundary examples

These existing sequences retain their source-recorded consumer scope. The auth-cards gate does not
execute their PAM, SSH, or key operations. The SSH picture explicitly marks that fetch is not gated by SHOWN.

| Picture and editable source | Scope |
| --- | --- |
| [Local polkit SVG](sequence-local-pkexec.svg), [source](sequence-local-pkexec.puml) | Local polkit uses the packaged drawing; authentication stays outside auth-cards. |
| [Remote approval SVG](sequence-remote-approval.svg), [source](sequence-remote-approval.puml) | The proxy summons a touch card and receives display outcomes. |
| [SSH login SVG](sequence-ssh-login.svg), [source](sequence-ssh-login.puml) | The proxy uses touch or PIN cards during an SSH login. |

## Rendering and reading

Run `plantuml -failfast2 -tsvg <file>.puml` from this directory. Includes use the bundled C4 library
and local registry, never network URLs. SVG sits beside its source. Existing PNG copies are refreshed
with `plantuml -failfast2 -tpng <file>.puml` so older links keep showing the same drawing.
`names.puml` is an include-only registry and has no standalone render.

Architecture pages embed SVGs with text alternatives at the passages they explain.
See [open work](../open-items.md) for remaining behavior and coverage questions.
