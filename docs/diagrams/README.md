# auth-cards pictures

These pictures show auth-cards from the machines down to one card's states. They were redrawn on 2026-12-01 from the code in this repo and its two sister repos. Each picture's `.puml` file names its sources in comments at the top. Where a picture and the code disagree, the code wins: fix the picture.

Each picture has a `.puml` source, an `.svg` with working box links, and a `.png` of the same drawing. Render from this folder with `plantuml -tsvg <file>.puml` and `plantuml -tpng <file>.puml`. [names.puml](names.puml) holds the shared names. Aliases for things in remote-approval match that repo's `docs/diagrams/names.puml`.

## Structure, from the outside in

| Picture | Zoom | Links to |
| --- | --- | --- |
| [context.svg](context.svg) | The owner, auth-cards, omarchy-auth-prompts, remote-approval, the Omarchy shell and the key. | The auth-cards box opens `container.svg`. |
| [container.svg](container.svg) | The four parts of this repo: the panel plugin, `AuthCard.qml`, the card-v1 protocol and the preview harness, with what uses each one. | The boundary goes back to `context.svg`. The plugin opens `component-panel_plugin.svg`. |
| [component-panel_plugin.svg](component-panel_plugin.svg) | Inside the panel plugin: `shell.qml`, `CardModel.js`, `Accent.js`, `Card.qml`. | The boundary goes back to `container.svg`. |
| [deployment-machines.svg](deployment-machines.svg) | What auth-cards code each machine runs, as last recorded: omarchy-main, Asus, Legion, basement. | None. |

## Flows

| Picture | Story |
| --- | --- |
| [sequence-local-pkexec.svg](sequence-local-pkexec.svg) | A `pkexec` at the machine the owner sits at. The local polkit card draws `AuthCard.qml`, and `pam_u2f` waits for the touch. |
| [sequence-remote-approval.svg](sequence-remote-approval.svg) | A root request on a target, approved by a touch at the seat. Shows the summon, `SHOWN`, and each way the card ends. |
| [sequence-ssh-login.svg](sequence-ssh-login.svg) | An SSH login from the seat: a touch-only key, and a PIN key through `card-pin` before the touch. |
| [sequence-install.svg](sequence-install.svg) | How a card change reaches each host: the seat's plugin symlink, and the copy omarchy-auth-prompts packages. |
| [sequence-show.svg](sequence-show.svg) | One card inside the plugin, from `open()` to `SHOWN`, `APPROVE`, `CANCEL`, `EXPIRED`, `CLOSED`, or a `close` with no reply. |
| [sequence-pin.svg](sequence-pin.svg) | A PIN card inside the plugin: fetch, send, the untrusted paths, and a missing helper. |
| [state-card.svg](state-card.svg) | A card's states. It marks which states a caller really sends today. |

The walkthrough is [docs/architecture.md](../architecture.md). Open items and gaps are in [docs/open-items.md](../open-items.md).
