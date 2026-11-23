// An approval card in the frozen cards' layout (AuthCard.qml): the command, who and where, any
// warning, the status and the key icon on the face; every row under Details.
import QtQuick

AuthCard {
    id: root
    // A card parsed by CardModel.parse().
    property var card: null
    property int moreWaiting: 0
    property real secondsLeft: 0
    readonly property string cardState: card ? card.state : "waiting"

    function warnings() {
        if (!card) return ""
        var out = []
        for (var i = 0; i < card.rows.length; i++)
            if (card.rows[i].kind === "warning") out.push(card.rows[i].label + ": " + card.rows[i].value)
        return out.join("\n")
    }
    function details() {
        if (!card) return []
        var suffix = {trusted: "", observed: " (seen by this seat)", reported: " (reported)", warning: ""}
        var out = []
        for (var i = 0; i < card.rows.length; i++) {
            var r = card.rows[i]
            out.push({text: r.label + ": " + r.value + suffix[r.kind]})
        }
        if (moreWaiting > 0) out.push({text: moreWaiting + " more waiting"})
        return out
    }
    function stateText() {
        if (cardState === "queued") return "Waiting for its turn"
        if (cardState === "touch") return "Touch your security key to approve · Escape cancels" + (secondsLeft > 0 ? " · " + Math.ceil(secondsLeft) + " s" : "")
        if (cardState === "error") return "This request failed"
        if (cardState === "cancelled") return "Cancelled"
        return "Approve to use your security key" + (secondsLeft > 0 ? " · " + Math.ceil(secondsLeft) + " s" : "")
    }

    requestKind: ""
    title: card ? card.title : ""
    subtitle: card ? card.subtitle : ""
    command: card ? card.command : ""
    warning: warnings()
    status: stateText()
    detailRows: details()
    requestingProcess: null
    processUnavailableText: "Requested on the remote host; details below"
    requestIdentity: card ? card.requestKey : ""
    showInput: false
    showSubmit: cardState === "waiting"
    submitEnabled: cardState === "waiting"
    // The touch is the approval; Enter approves only the older two-step "waiting" state.
    submitOnEnter: cardState === "waiting"
    submitLabel: "Approve"
    cancelLabel: "Cancel"
    blinkIcon: cardState === "touch"
    dimIcon: cardState === "queued"
}
