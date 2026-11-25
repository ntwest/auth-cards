# Card pictures

The walkthrough at [/mnt/work/projects/auth-cards/docs/architecture.md](/mnt/work/projects/auth-cards/docs/architecture.md) wins where a picture differs. There is no container picture, because auth-cards is one panel plugin.

Each picture is embedded as SVG and as PNG. The image is also a link to that file. Open the SVG to follow a box link. The PNG is the same picture without those links.

[names.puml](names.puml) holds the names the pictures share.

## System zoom

This picture shows the owner, auth-cards, card-client, and card-pin. The auth-cards box opens the component picture.

[![Context: the owner, auth-cards, card-client, and card-pin](context.svg)](context.svg)

[![PNG of that system picture](context.png)](context.png)

The picture says `Enter on waiting or PIN`. The code submits on Enter for a waiting card or a verified PIN field.

Next picture: [component-plugin.svg](component-plugin.svg).

Source: [context.puml](context.puml).

## Plugin components

This picture shows `shell.qml`, `CardModel.js`, and `Card.qml`. Its boundary opens the system picture. The code is [plugin/shell.qml](../../plugin/shell.qml), [plugin/CardModel.js](../../plugin/CardModel.js), and [plugin/Card.qml](../../plugin/Card.qml).

[![Plugin pieces: shell.qml, CardModel.js, and Card.qml](component-plugin.svg)](component-plugin.svg)

[![PNG of the plugin components](component-plugin.png)](component-plugin.png)

The picture says `Enter submits waiting or a PIN`. Same limit.

Next picture: [sequence-show.svg](sequence-show.svg).

Source: [component-plugin.puml](component-plugin.puml).

## One show

This picture shows one show payload, then SHOWN, APPROVE, CANCEL, EXPIRED, CLOSED, or a close with no reply. The code is [plugin/shell.qml](../../plugin/shell.qml) and [plugin/CardModel.js](../../plugin/CardModel.js).

[![Show: SHOWN, APPROVE, CANCEL, EXPIRED, CLOSED, and close with no reply](sequence-show.svg)](sequence-show.svg)

[![PNG of that card show](sequence-show.png)](sequence-show.png)

The picture draws `not JSON, or parse refuses` as CardModel returning not ok. A JSON syntax error returns in shell.qml before parse, writes nothing, and logs nothing. Only a CardModel.parse refusal logs `auth-cards: refused payload:`.

Next picture: [sequence-pin.svg](sequence-pin.svg).

Source: [sequence-show.puml](sequence-show.puml).

## PIN summon

This picture shows a pin summon, the card-pin fetch, and send. The code is the same two files.

[![PIN: the card-pin fetch and send](sequence-pin.svg)](sequence-pin.svg)

[![PNG of that PIN summon](sequence-pin.png)](sequence-pin.png)

The picture draws a missing `$HOME/.local/lib/remote-approval/card-pin` as `withPin untrusted`. The code does not check that the file exists. A missing binary stays on `Checking this card…`. `withPin untrusted` runs when pinCommand is null or createObject fails, and also when send exits 3.

Next picture: none. The contract is [/mnt/work/projects/auth-cards/protocol/card-v1.schema.json](/mnt/work/projects/auth-cards/protocol/card-v1.schema.json).

Source: [sequence-pin.puml](sequence-pin.puml).
