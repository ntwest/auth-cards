pragma ComponentBehavior: Bound
// remote-approval.auth-cards: hosts approval cards. Summoned with a protocol v1 payload
// (protocol/card-v1.schema.json); see CardModel.js for the checks. Replies go to the payload's
// FIFO as one line, APPROVE, CANCEL, EXPIRED or CLOSED, written on a child's stdin and only into an
// existing FIFO the user owns, so a gone caller never leaves a regular file behind. When a card
// first comes to the front it also gets SHOWN, and the caller acts only after that. Every card,
// in any state, is cancelled at its deadline.
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import qs.Commons
import "CardModel.js" as CardModel

Item {
    id: root
    property var shell: null
    property var manifest: null
    // Open cards in arrival order; the first is shown.
    property var cards: []
    readonly property var current: cards.length ? cards[0] : null
    property real now: Date.now() / 1000

    // The theme interface: the only place this plugin reads the shell's theme.
    readonly property color accent: Color.pick("remote-privilege.accent", "#e6a23c")
    readonly property color background: Color.polkit.background
    readonly property color foreground: Color.polkit.text
    readonly property color scrim: Color.polkit.scrim
    readonly property string fontFamily: Style.font.menuFamily

    function open(payloadJson) {
        var p = null
        try { p = JSON.parse(payloadJson || "") } catch (e) { return }
        var r = CardModel.parse(p)
        if (!r.ok) {
            console.warn("auth-cards: refused payload:", r.error)
            return
        }
        cards = CardModel.upsert(cards, r.card)
        if (!cards.length) hideSelf()
        announce()
        if (r.card.state === "pin") runPin(r.card, "fetch", "")
    }

    // The PIN helper is found from the shell's own HOME, never from a payload.
    readonly property string home: Quickshell.env("HOME") || ""

    // Runs the PIN helper; `stdinLine` (the PIN, for "send") goes only to its stdin. With no
    // helper the card is unverified.
    function runPin(c, verb, stdinLine) {
        var command = CardModel.pinCommand(c, verb, home)
        var proc = command && pinComponent.createObject(root, {requestKey: c.requestKey, socket: c.pinSocket,
            verb: verb, stdinLine: stdinLine})
        if (!proc) {
            cards = CardModel.withPin(cards, c.requestKey, c.pinSocket, "untrusted")
            return
        }
        proc.command = command
        proc.running = true
    }

    function pinDone(proc, exitCode, out) {
        if (proc.verb === "fetch") cards = CardModel.fetched(cards, proc.requestKey, proc.socket, exitCode, out)
        else if (exitCode !== 0) cards = CardModel.withPin(cards, proc.requestKey, proc.socket, exitCode === 3 ? "untrusted" : "failed")
    }

    // Escape: the PIN field empties and nothing is sent.
    function cancelCard() {
        CardModel.pinCancel(displayedCard.input, function() { root.answer("CANCEL") })
    }

    function sendPin() {
        var c = current
        CardModel.pinSubmit(c, displayedCard.input, home, function(command, line) {
            root.cards = CardModel.withPin(root.cards, c.requestKey, c.pinSocket, "sent")
            root.runPin(c, "send", line)
        })
    }

    // Tells the card at the front, once, that it is on screen.
    function announce() {
        var c = CardModel.toAnnounce(cards)
        if (!c || !panel.visible) return
        c.announced = true
        reply(c, "SHOWN")
    }

    // Called by the shell's hide: every open card is closed.
    function close() {
        for (let i = 0; i < cards.length; i++) reply(cards[i], "CLOSED")
        cards = []
    }

    function answer(message) {
        if (!current) return
        var c = current
        reply(c, message)
        if (message === "APPROVE") {
            // Stay open; the caller moves the card to "touch" and closes it when done.
            return
        }
        cards = cards.slice(1)
        if (!cards.length) hideSelf()
        announce()
    }

    function hideSelf() {
        if (root.shell && typeof root.shell.hide === "function")
            root.shell.hide((root.manifest && root.manifest.id) || "remote-approval.auth-cards")
    }

    function reply(card, message) {
        replyComponent.createObject(root, {message: message + "\n", command: ["timeout", "5", "sh", "-c",
            "[ -p \"$1\" ] && [ -O \"$1\" ] && dd of=\"$1\" conv=nocreat status=none", "sh", card.reply], running: true})
    }

    Component {
        id: replyComponent
        Process {
            property string message: ""
            stdinEnabled: true
            onStarted: { write(message); stdinEnabled = false }
            onExited: destroy()
        }
    }

    Component {
        id: pinComponent
        Process {
            id: helper
            property string requestKey: ""
            property string socket: ""
            property string verb: ""
            property string stdinLine: ""
            property int code: -1
            property bool exitedOnce: false
            property bool readAll: false
            stdinEnabled: true
            stdout: StdioCollector {
                id: collected
                waitForEnd: true
                onStreamFinished: { helper.readAll = true; helper.finish() }
            }
            onStarted: { write(stdinLine); stdinLine = ""; stdinEnabled = false }
            onExited: function(exitCode) { code = exitCode; exitedOnce = true; finish() }
            function finish() {
                if (!exitedOnce || !readAll) return
                root.pinDone(helper, code, collected.text)
                destroy()
            }
        }
    }

    Timer {
        interval: 500
        repeat: true
        running: root.current !== null
        onTriggered: {
            root.now = Date.now() / 1000
            var swept = CardModel.sweep(root.cards, root.now)
            if (!swept.expired.length) return
            for (let i = 0; i < swept.expired.length; i++) root.reply(swept.expired[i], CardModel.REPLY_ON_EXPIRY)
            root.cards = swept.keep
            if (!root.cards.length) root.hideSelf()
            root.announce()
        }
    }

    // Quickshell selects a platform window at runtime; its interface metadata is uncreatable.
    // qmllint disable uncreatable-type
    PanelWindow {
    // qmllint enable uncreatable-type
        id: panel
        visible: root.current !== null
        anchors { top: true; bottom: true; left: true; right: true }
        color: "transparent"
        WlrLayershell.namespace: "omarchy-auth-cards"
        WlrLayershell.layer: WlrLayer.Overlay
        WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive
        exclusionMode: ExclusionMode.Ignore
        Rectangle { anchors.fill: parent; color: root.scrim }
        MouseArea { anchors.fill: parent; onClicked: displayedCard.focusInput() }
        Card {
            id: displayedCard
            anchors.horizontalCenter: parent.horizontalCenter
            y: Math.max(Style.space(16), (panel.height - displayedCard.anchorHeight) / 2)
            width: Math.min(displayedCard.implicitWidth, panel.width - Style.gapsOut * 2)
            height: Math.min(implicitHeight, panel.height - y - Style.space(16))
            focus: true
            card: root.current
            moreWaiting: Math.max(0, root.cards.length - 1)
            secondsLeft: root.current ? root.current.deadlineUnix - root.now : 0
            baseAccent: root.accent
            background: root.background
            foreground: root.foreground
            fontFamily: root.fontFamily
            onSubmitRequested: CardModel.pinField(root.current) ? root.sendPin() : root.answer("APPROVE")
            onCancelRequested: root.cancelCard()
            Component.onCompleted: focusInput()
        }
    }
}
