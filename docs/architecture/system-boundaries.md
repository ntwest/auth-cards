---
kind: architecture
status: active
last_verified: 2026-12-05
---
# The card and its consumers

auth-cards separates display from authentication. The panel receives card-v1 JSON, draws one card,
and sends display outcomes to its caller. The caller owns authentication and key operations.

![The owner reads auth-cards; remote-approval summons its panel through the Omarchy shell, while omarchy-auth-prompts packages the shared card.](../diagrams/context.svg)

[Editable context source](../diagrams/context.puml).

## Two ways to use the card

The plugin manifest declares `remote-approval.auth-cards`, kind `panel`, entry `shell.qml`, and
`keepLoaded: true`. Its host accepts `open(payloadJson)` and exposes `close()` for shell hiding.
The remote-approval consumer is `seat-agent-proxy`, through its `card-client` crate.
The plugin runs that repository's fixed `card-pin` helper for PIN requests.

The shared drawing is `AuthCard.qml`. `Card.qml` adapts a parsed protocol card to that drawing.
omarchy-auth-prompts packages the same drawing for its local polkit and SSH askpass adapters.
Those adapters use QML properties and signals rather than card-v1.

![The panel host, shared QML card, protocol artifacts, and preview harness have separate consumers; local adapters use the shared drawing directly.](../diagrams/container.svg)

[Editable container source](../diagrams/container.puml).

## Ownership inside the panel

| File | Owns |
| --- | --- |
| `shell.qml` | Open cards, overlay, announcements, replies, helper processes, deadline sweep. |
| `CardModel.js` | Parsing, text cleaning, queue operations, PIN transitions, status wording. |
| `Accent.js` | Color parsing, contrast, and accent selection. |
| `Card.qml` | Bindings from the parsed card to presentation properties. |
| `AuthCard.qml` | Layout, input, Details, keyboard handling, and submit/cancel signals. |
| `manifest.json` | Plugin identity and loading declaration. |

![shell.qml delegates model rules to CardModel.js and drawing to Card.qml; Card.qml uses Accent.js and inherits AuthCard.qml.](../diagrams/component-panel_plugin.svg)

[Editable component source](../diagrams/component-panel_plugin.puml).

The overlay uses exclusive keyboard focus on the Wayland overlay layer. It shows the first open card
and covers the screen with a scrim. Clicking the background focuses the card input.
The panel host reads background, text, scrim, and font settings from the shell theme.

See [protocol lifecycle](display-protocol.md), [presentation](card-presentation.md), and the
[diagram index](../diagrams/README.md) for the next level of detail.

## Evidence

- Code: [manifest](../../plugin/manifest.json), [shell](../../plugin/shell.qml), [Card](../../plugin/Card.qml), [model](../../plugin/CardModel.js), [accent rules](../../plugin/Accent.js), [drawing](../../plugin/AuthCard.qml).
- External boundary: remote-approval `crates/card-client/src/lib.rs` and `crates/card-pin/src/lib.rs`; omarchy-auth-prompts `install.py`. These repos are read-only in this migration.
- Tests: [model checks](../../plugin/test-card-model.js), including protocol examples and accent checks; [Qt tests](../../tests/qml/tst_auth_card.qml), including `test_inline_details_preserve_input_and_keyboard_submission`.
- Verified: 2026-12-05 by reading auth-cards master `0d758ba`. External integration details are bounded by the consumer source checks recorded in the diagram sources.
