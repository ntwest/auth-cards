---
kind: architecture
status: active
last_verified: 2026-12-05
---
# Delivery and verification

auth-cards supplies plugin files and a reusable QML component. Installers live in the consumer repositories.
This repository's gate checks formatting, lint, JavaScript types, model logic, shared-card behavior, docs, and growth limits.

## Plugin loading and packaged copies

The manifest declares `keepLoaded`. The running shell retains its loaded plugin; saving files does
not update that process. Repository guidance requires GUI tests in `gui-sandbox` and permits shell
restart only with no authentication prompt in flight. This documentation migration performs neither action.

At the inspected consumer revisions, remote-approval's seat installer links the directory supplied
with `--cards-plugin` into the shell's plugin directory and enables its id.
omarchy-auth-prompts reads `AuthCard.qml` from `--auth-card` or carries it from the active release.
It packages regular-file copies into the polkit and SSH askpass plugins.
The release name ends in `-card-` plus the first 12 hexadecimal SHA-256 characters of the card bytes.

![The seat installer links a chosen plugin directory; the local-prompt installer packages a chosen card into release copies. Loaded shells keep their previous code until restarted.](../diagrams/sequence-install.svg)

[Editable delivery sequence](../diagrams/sequence-install.puml).

These are delivery mechanisms, not a current host inventory.
The [machine picture](../diagrams/deployment-machines.svg) preserves its explicitly dated December 1 snapshot.
It does not establish what runs now. Release and live-host checks belong to the consumer projects.

## Repository gate and its limits

`just ci` and `just check` run these checks in order:

1. Shell, justfile, and TOML formatting.
2. All tracked QML, JavaScript, schema and eight examples, JSON syntax, shell, Markdown, YAML, and TOML lint.
3. JavaScript `checkJs` type checking, including model tests.
4. Node model checks and offscreen Qt behavior tests with `qs.*` stubs and software rendering.
5. Strict docs integrity and read-only strict sprawl checks. Sprawl policy findings remain advisory in observe mode.

The Qt suite contains 14 test functions plus setup and teardown.
The Node suite includes a real subprocess check of the generated command with a nonexistent helper.
It does not run the real helper. Neither suite loads the full shell host.
The gate validates the schema and examples with pinned `check-jsonschema`. It does not exercise live authentication.
The [open-work list](../open-items.md) records the remaining coverage gaps.

## Preview harness

The screenshot harness stages the card, adapter, model, accent file, and a preview shell in a
`mktemp` directory. It copies the installed shell's Commons module to use the current theme.
It runs each example except close inside `gui-sandbox` and tears that sandbox down afterward.

Only the harness substitutes `AUTH_CARDS_PIN_HELPER`, using `tools/preview/card-pin-stub`.
The installed plugin ignores that variable and always builds its fixed helper command.
The preview can show masked dummy input, sent-PIN, Details, and untrusted states.
Its per-call `PIN` and `UNTRUSTED` assignments do not leak into later shots.
The script still defaults to the old `remote-approval-slice4/cards` scratch path.
It is not an installer or evidence of a live authentication result.

See the [diagram index](../diagrams/README.md) and [intent map](../context/intent-map.md).

## Evidence

- Code: [manifest](../../plugin/manifest.json), [gate](../../justfile), [preview script](../../tools/preview.sh), [preview host](../../tools/preview/shell.qml), [stub](../../tools/preview/card-pin-stub).
- Tests: [model suite](../../plugin/test-card-model.js) and [Qt suite](../../tests/qml/tst_auth_card.qml).
- External code: remote-approval master `5231eab`, `crates/remote-approval-install/src/seat.rs`, `link_plugin`; omarchy-auth-prompts master `bd3b315`, `install.py`, `selected_auth_card`, `read_auth_card`, release inputs, and version digest construction.
- Verified: 2026-12-05 by source inspection against auth-cards master `0d758ba` and the named consumer revisions. No installation or live-machine check was run.
