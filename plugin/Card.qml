// An approval card in the frozen cards' layout (AuthCard.qml): the command, who and where, any
// warning, the status and the key icon on the face; every row under Details.
import QtQuick
import qs.Commons as Commons
import "CardModel.js" as CardModel
import "Accent.js" as Accent

AuthCard {
    id: root
    // A card parsed by CardModel.parse().
    property var card: null
    property int moreWaiting: 0
    property real secondsLeft: 0
    readonly property string cardState: card ? card.state : "waiting"
    // The accent of a card with no `look`: whatever the host passes (the plugin's shell passes
    // the remote-privilege accent), unchanged.
    property color baseAccent: Commons.Color.polkit.accent
    // A colour setting through Qt, so named colours work; null when it is empty or unreadable.
    function settingColor(value) {
        if (!value) return null
        try {
            const c = Qt.color(value)
            return c && c.valid !== false ? c : null
        } catch (e) {
            return null
        }
    }
    // The card's look picks its accent as its old prompt did, from the theme: an ssh login the
    // polkit accent's opposite hue ([ssh-askpass] accent overrides), a remote approval
    // [remote-privilege] accent, each moved aside from the others when they collide or do not read.
    readonly property var lookAccent: card && card.look ? Accent.accentFor(card.look, {
        polkitAccent: Commons.Color.polkit.accent,
        background: root.background,
        sshOverride: settingColor(Commons.Color.pick("ssh-askpass.accent", "")),
        approvalPreferred: settingColor(Commons.Color.pick("remote-privilege.accent", "#e6a23c"))}) : null

    function warnings() {
        if (!card) return ""
        var out = CardModel.pinWarning(card) ? [CardModel.pinWarning(card)] : []
        for (let i = 0; i < card.rows.length; i++)
            if (card.rows[i].kind === "warning") out.push(card.rows[i].label + ": " + card.rows[i].value)
        return out.join("\n")
    }
    function details() {
        if (!card) return []
        var suffix = {trusted: "", observed: " (seen by this seat)", reported: " (reported)", warning: ""}
        var out = []
        for (let i = 0; i < card.rows.length; i++) {
            const r = card.rows[i]
            out.push({text: r.label + ": " + r.value + suffix[r.kind]})
        }
        if (moreWaiting > 0) out.push({text: moreWaiting + " more waiting"})
        return out
    }
    accent: lookAccent ? Qt.rgba(lookAccent.r, lookAccent.g, lookAccent.b, lookAccent.a) : baseAccent
    requestKind: CardModel.requestKindFor(card)
    title: card ? card.title : ""
    subtitle: card ? card.subtitle : ""
    command: card ? card.command : ""
    warning: warnings()
    alertText: CardModel.rootWarning(card)
    inputIcon: CardModel.inputIconFor(card)
    status: CardModel.stateText(card, secondsLeft)
    detailRows: details()
    requestingProcess: null
    processUnavailableText: "Requested on the remote host; details below"
    // A new PIN summon for the same card (a wrong PIN) comes with a new socket: the field empties.
    requestIdentity: card ? card.requestKey + (card.pinSocket || "") : ""
    // The PIN field shows only once the helper verified the service and fetched its text.
    showInput: CardModel.pinField(card)
    promptLabel: "PIN"
    // The field appears after the fetch, often before the window has focus: take it anyway.
    onShowInputChanged: if (showInput) Qt.callLater(focusInput)
    showSubmit: cardState === "waiting" || showInput
    submitEnabled: showSubmit
    // The touch is the approval; Enter approves only the older two-step "waiting" state, or
    // sends the PIN.
    submitOnEnter: showSubmit
    submitLabel: CardModel.submitLabel(card)
    cancelLabel: "Cancel"
    icon: CardModel.iconFor(card)
    blinkIcon: cardState === "touch" || cardState === "busy"
    dimIcon: cardState === "queued"
}
