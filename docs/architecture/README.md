---
kind: architecture
status: active
last_verified: 2026-12-05
---
# auth-cards architecture

auth-cards owns the shared authentication card, its panel host, and the card-v1 display protocol.
It does not implement PAM, SSH, or key operations.

Read these pages by topic:

- [System boundaries](system-boundaries.md): the plugin, shared card, and external consumers.
- [Display protocol and lifecycle](display-protocol.md): validation, queue order, replies, and deadlines.
- [PIN verification](pin-verification.md): fixed helper, trusted text, and secret handling.
- [Card presentation](card-presentation.md): keyboard behavior, Details, warnings, and theme colors.
- [Delivery and verification](delivery-and-verification.md): packaging boundaries, preview harness, and tests.

The [diagram index](../diagrams/README.md) links editable sources and rendered SVGs.
The [open-work list](../open-items.md) retains the dated review and its gaps.
The [intent map](../context/intent-map.md) separates unfinished work from current behavior.
The [current state](../context/current-state.md) and [decisions](../context/decisions.md) record this migration.

Repository instructions remain in [AGENTS.md](../../AGENTS.md), also exposed through
[CLAUDE.md](../../CLAUDE.md). Documentation follows [Agent Practice Docs](../../AGENT-PRACTICE-DOCS.md).

## Evidence

- Code: [manifest](../../plugin/manifest.json), [panel host](../../plugin/shell.qml), and [shared card](../../plugin/AuthCard.qml).
- Tests: [model checks](../../plugin/test-card-model.js) and [Qt behavior tests](../../tests/qml/tst_auth_card.qml).
- Verified: 2026-12-05 by source inspection against master at `0d758ba`. Each topic names its detailed evidence.
