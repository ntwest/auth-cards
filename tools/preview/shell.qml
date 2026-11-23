// Preview harness: shows one protocol example on Card.qml with the default theme colours, for
// screenshots in gui-sandbox. Not installed. Example: AUTH_CARDS_EXAMPLE=<path to json>.
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland

import "CardModel.js" as CardModel

ShellRoot {
    id: root
    property var card: null
    FileView {
        path: Quickshell.env("AUTH_CARDS_EXAMPLE")
        onLoaded: {
            var r = CardModel.parse(JSON.parse(text()))
            if (r.ok) root.card = r.card
            else console.warn("preview: refused", r.error)
        }
    }
    PanelWindow {
        visible: root.card !== null
        anchors { top: true; bottom: true; left: true; right: true }
        color: Qt.rgba(0.063, 0.075, 0.082, 0.5)
        WlrLayershell.layer: WlrLayer.Overlay
        WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive
        exclusionMode: ExclusionMode.Ignore
        Card {
            id: card
            anchors.horizontalCenter: parent.horizontalCenter
            y: Math.max(40, (parent.height - card.anchorHeight) / 2)
            width: card.implicitWidth
            card: root.card
            moreWaiting: Number(Quickshell.env("AUTH_CARDS_MORE") || 0)
            secondsLeft: 17
            accent: "#e6a23c"
            onSubmitRequested: console.log("REPLY APPROVE")
            onCancelRequested: console.log("REPLY CANCEL")
            Component.onCompleted: focusInput()
            Timer {
                interval: 500
                running: root.card !== null && Quickshell.env("AUTH_CARDS_DETAILS") === "1"
                onTriggered: card.toggleDetails()
            }
        }
    }
}
