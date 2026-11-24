// Preview harness: shows one protocol example on Card.qml with the default theme colours, for
// screenshots in gui-sandbox. Not installed. Example: AUTH_CARDS_EXAMPLE=<path to json>.
// A pin example runs AUTH_CARDS_PIN_HELPER (the stub in this folder), never the payload's helper.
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
            if (!r.ok) { console.warn("preview: refused", r.error); return }
            root.card = r.card
            if (r.card.state === "pin" && root.stub) root.runPin("fetch", "")
        }
    }
    readonly property string stub: Quickshell.env("AUTH_CARDS_PIN_HELPER") || ""
    function runPin(verb, line) {
        var c = Object.assign({}, root.card, {pinHelper: stub})
        var proc = pinComponent.createObject(root, {verb: verb, stdinLine: line})
        proc.command = CardModel.pinCommand(c, verb)
        proc.running = true
    }
    Component {
        id: pinComponent
        Process {
            id: helper
            property string verb: ""
            property string stdinLine: ""
            stdinEnabled: true
            property int code: -1
            property bool readAll: false
            stdout: StdioCollector { id: collected; waitForEnd: true; onStreamFinished: { helper.readAll = true; helper.finish() } }
            onStarted: { write(stdinLine); stdinLine = ""; stdinEnabled = false }
            onExited: function(exitCode) { code = exitCode; finish() }
            function finish() {
                if (code < 0 || !readAll) return
                if (verb === "fetch") root.card = CardModel.fetched([root.card], root.card.requestKey, root.card.pinSocket, code, collected.text)[0]
                else console.log("REPLY PIN-SENT exit " + code)
                destroy()
            }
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
            onSubmitRequested: if (!CardModel.pinSubmit(root.card, input, function(command, line) { root.runPin("send", line) }))
                console.log("REPLY APPROVE")
            onCancelRequested: CardModel.pinCancel(input, function() { console.log("REPLY CANCEL") })
            Component.onCompleted: focusInput()
            Timer {
                interval: 500
                running: root.card !== null && Quickshell.env("AUTH_CARDS_DETAILS") === "1"
                onTriggered: card.toggleDetails()
            }
        }
    }
}
