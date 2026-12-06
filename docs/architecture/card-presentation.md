---
kind: architecture
status: active
last_verified: 2026-12-05
---
# Shared card presentation

`AuthCard.qml` supplies one layout for the panel and local authentication adapters.
Its caller supplies presentation properties and handles `submitRequested` and `cancelRequested`.
The component does not decide whether authentication succeeds.

## Keys, input, and Details

The card has a Details button and keyboard submission. It draws no Approve or Cancel button.
Enter submits when enabled; Escape cancels when allowed. Input guards suppress actions. Preview mode suppresses submission.
The Details button takes Enter, Return, or Space when focused. Content, command, and Details panes
handle Up, Down, Page Up, and Page Down for scrolling. There are no bare-letter shortcuts.

Details expands inline and keeps the compact card's anchor height. A changed request identity clears
secret input and collapses Details after initialization. Expanding Details alone preserves the input.
The input uses password echo by default. Standalone callers supply their own properties;
the model's cleaning rules apply to protocol and fetched text, not every possible standalone property.

![Guarded input blocks actions; preview blocks submission; Escape requests cancel, Details activation toggles the pane, and Enter submits only when enabled.](../diagrams/activity-card-keys.svg)

[Editable keyboard activity](../diagrams/activity-card-keys.puml).

The panel adapter enables submit only for `waiting` or a verified PIN field.
A touch card does not approve on Enter. It shows a lock for PIN state and a key for other states.
Touch and busy blink; queued dims. A verified PIN field also carries a lock icon.

## Information and warnings

Warning rows appear on the face and under Details. Other rows appear only under Details.
<!-- markdownlint-disable-next-line MD038 -- Contract strings include the leading space. -->
Observed values gain ` (seen by this seat)`; reported values gain ` (reported)`.
Details also shows how many other cards wait.
The panel adapter passes no requesting process and uses `Requested on the remote host; details below`.

Local callers can supply process identity and agent context separately.
The shared drawing builds process rows, agent rows, and a destination row for SSH or Git requests.
Unknown values are not invented. The Qt tests cover these distinctions.

For `look: ssh-login`, the card labels the request `SSH`.
Only that look with `rootLogin: true` shows the fixed `SSH ROOT ACCESS REQUESTED` warning after U+F071.
The warning uses white text on `#b91c1c` across themes.
These flags remain visible while a PIN card is checking.

## Accent selection

A card without a look keeps the passed base accent. The shell host defaults it from
`remote-privilege.accent`, falling back to `#e6a23c`.
The adapter also reads theme keys to select an SSH or remote-approval accent.

SSH prefers a valid `ssh-askpass.accent` override. Without one, a polkit accent with saturation
below 0.2 uses `#3fa7d6`. Otherwise it uses the opposite hue, saturation at most 0.85,
and lightness clamped to 0.58–0.72.

The selector keeps a preferred color only at alpha at least 0.9, background contrast at least 3,
and RGB distance at least 0.28 from excluded colors. Otherwise it tries fixed alternatives,
then chooses the best score if none pass. Remote approval excludes both polkit and SSH accents.
The colors distinguish request types; they do not authenticate the summoner.

The [component picture](system-boundaries.md#ownership-inside-the-panel) shows where these rules live.
The [diagram index](../diagrams/README.md) links all sources.

## Evidence

- Code: [shared drawing](../../plugin/AuthCard.qml), `requestSubmit`, `requestCancel`, `toggleDetails`, `processRows`, `agentRows`, `onRequestIdentityChanged`, and keyboard handlers; [adapter](../../plugin/Card.qml); [accent rules](../../plugin/Accent.js), `preferredSshAccent`, `selectAccent`, `accentFor`.
- Tests: [Qt behavior tests](../../tests/qml/tst_auth_card.qml), `test_details_keyboard`, `test_new_request_clears_secret_and_details`, `test_inline_details_preserve_input_and_keyboard_submission`, `test_masked_input_and_accessible_name`, `test_process_provenance_is_separate_from_agent_context`, and `test_submit_guard_and_preview`.
- Tests: [model checks](../../plugin/test-card-model.js), look, warning, icon, PIN-field, and accent assertions. The gate does not directly load `Card.qml`.
- Verified: 2026-12-05 by source inspection against master `0d758ba`.
