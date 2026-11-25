// The card protocol, version 1: parse and clean a summon payload. Pure functions, shared by
// shell.qml and test-card-model.js. The schema is protocol/card-v1.schema.json.

var STATES = ["queued", "waiting", "touch", "busy", "error", "cancelled", "pin"]
var KINDS = ["trusted", "reported", "observed", "warning"]
// What a card past its deadline answers: nobody answered, which is not the owner's no (CANCEL).
var REPLY_ON_EXPIRY = "EXPIRED"
var MAX_ROWS = 16
var MAX_TEXT = 512
var KEY_RE = /^[A-Za-z0-9_-]{8,64}$/
var REPLY_RE = /^\/run\/user\/[0-9]+\/remote-approval\/cards\/r\.[A-Za-z0-9_-]{8,64}$/
var PIN_SOCKET_RE = /^\/run\/user\/[0-9]+\/remote-approval\/pin\/[A-Za-z0-9_-]{8,64}\.sock$/
// A security key's name, as the seat config writes it.
var KEY_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/
var UNVERIFIED = "This card could not be verified"
// The only program a PIN card runs, under the owner's home: remote-approval's installed card-pin.
var CARD_PIN = "/.local/lib/remote-approval/card-pin"

// Escapes control characters and bidirectional overrides, and caps the length, so a value can
// neither hide text nor reorder what is shown.
function clean(text) {
  var s = String(text)
  var out = ""
  var shown = 0
  var chars = Array.from(s)
  for (var i = 0; i < chars.length && shown < MAX_TEXT; i++) {
    var c = chars[i]
    var code = c.codePointAt(0)
    if (code < 0x20 || code === 0x7f) {
      out += "\\x" + ("0" + code.toString(16)).slice(-2)
    } else if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)
               || code === 0x200e || code === 0x200f || code === 0x061c) {
      out += "\\u" + code.toString(16)
    } else {
      out += c
    }
    shown++
  }
  var rest = chars.length - shown
  if (rest > 0) out += "… " + rest + " more characters"
  return out
}

function isString(v) { return typeof v === "string" }

// Checks a payload against protocol v1. Returns {ok: true, card} with every text cleaned, or
// {ok: false, error}.
function parse(p) {
  if (!p || typeof p !== "object") return {ok: false, error: "not an object"}
  if (p.version !== 1) return {ok: false, error: "unknown version"}
  if (!isString(p.requestKey) || !KEY_RE.test(p.requestKey)) return {ok: false, error: "bad requestKey"}
  if (p.action === "close") return {ok: true, card: {action: "close", requestKey: p.requestKey}}
  if (p.action !== "show") return {ok: false, error: "unknown action"}
  if (!isString(p.title)) return {ok: false, error: "bad title"}
  if (p.subtitle !== undefined && !isString(p.subtitle)) return {ok: false, error: "bad subtitle"}
  if (p.command !== undefined && !isString(p.command)) return {ok: false, error: "bad command"}
  if (p.heldBy !== undefined && !isString(p.heldBy)) return {ok: false, error: "bad heldBy"}
  if (STATES.indexOf(p.state) === -1) return {ok: false, error: "unknown state"}
  if (p.keyName !== undefined && !(isString(p.keyName) && KEY_NAME_RE.test(p.keyName)))
    return {ok: false, error: "bad keyName"}
  var rows = cleanRows(p.rows)
  if (!rows) return {ok: false, error: "bad rows"}
  if (typeof p.deadlineUnix !== "number" || !isFinite(p.deadlineUnix)) return {ok: false, error: "bad deadline"}
  if (!isString(p.reply) || !REPLY_RE.test(p.reply) || p.reply.indexOf("..") !== -1)
    return {ok: false, error: "bad reply path"}
  var card = {action: "show", requestKey: p.requestKey, title: clean(p.title),
    subtitle: clean(p.subtitle || ""), command: clean(p.command || ""), heldBy: clean(p.heldBy || ""),
    state: p.state, rows: rows, deadlineUnix: p.deadlineUnix, reply: p.reply}
  if (p.state !== "pin") {
    if (p.keyName !== undefined) card.keyName = clean(p.keyName)
    return {ok: true, card: card}
  }
  if (!isString(p.pinSocket) || !PIN_SOCKET_RE.test(p.pinSocket)) return {ok: false, error: "bad pinSocket"}
  // Any owner process can summon a card: a payload that names a program to run is refused.
  if (p.pinHelper !== undefined) return {ok: false, error: "bad pinHelper"}
  if (p.pinTries !== undefined && !(Number.isInteger(p.pinTries) && p.pinTries >= 0)) return {ok: false, error: "bad pinTries"}
  // Anyone can summon a card: until the service's own text comes back from the checked socket,
  // the summon's text is not shown.
  // The key's name is the service's too: it comes back with the text, not from the summon.
  card.title = "Security key PIN"
  card.subtitle = card.command = ""
  card.rows = []
  card.pinSocket = p.pinSocket
  card.pinTries = p.pinTries === undefined ? -1 : p.pinTries
  card.pin = "checking"
  return {ok: true, card: card}
}

// Rows checked and cleaned, or null.
function cleanRows(rows) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) return null
  var out = []
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i]
    if (!r || !isString(r.label) || !isString(r.value) || KINDS.indexOf(r.kind) === -1) return null
    out.push({label: clean(r.label), value: clean(r.value), kind: r.kind})
  }
  return out
}

// The helper under `home` (the shell's HOME), or "" when HOME is unusable.
function pinHelper(home) {
  return isString(home) && home.charAt(0) === "/" && home.indexOf("..") === -1 ? home + CARD_PIN : ""
}

// The helper's command line, verb "fetch" or "send", or null with no helper. The PIN itself only
// ever goes on stdin.
function pinCommand(card, verb, home) {
  var helper = pinHelper(home)
  return helper ? [helper, verb, card.pinSocket] : null
}

// The cards after the fetch for (requestKey, socket) ended. Only exit 0 with the service's text
// verifies the card; anything else leaves it unverified, with no field. A fetch changes only a card
// still checking that socket: a late one never brings back a field once the PIN was sent.
function fetched(cards, key, socket, exitCode, out) {
  return cards.map(function(c) {
    if (c.requestKey !== key || c.state !== "pin" || c.pinSocket !== socket || c.pin !== "checking") return c
    var t = null
    try { t = exitCode === 0 ? JSON.parse(out) : null } catch (e) { t = null }
    var rows = t && cleanRows(t.rows)
    var n = Object.assign({}, c, {pin: "untrusted"})
    if (!rows || !isString(t.title) || (t.subtitle !== undefined && !isString(t.subtitle))
        || (t.command !== undefined && !isString(t.command))) return n
    if (t.keyName !== undefined && !(isString(t.keyName) && KEY_NAME_RE.test(t.keyName))) return n
    var v = Object.assign(n, {pin: "verified", title: clean(t.title), subtitle: clean(t.subtitle || ""),
      command: clean(t.command || ""), rows: rows})
    if (t.keyName !== undefined) v.keyName = clean(t.keyName)
    return v
  })
}

// The cards with the PIN card for (requestKey, socket) moved to `pin`: "sent", "failed" or "untrusted".
function withPin(cards, key, socket, pin) {
  return cards.map(function(c) {
    return c.requestKey === key && c.state === "pin" && c.pinSocket === socket ? Object.assign({}, c, {pin: pin}) : c
  })
}

function pinField(card) { return !!card && card.state === "pin" && card.pin === "verified" }
// The submit button's label: a PIN card's sends the PIN; every other card's approves.
// The face icon: a lock while a PIN card asks for or checks the PIN, the key otherwise, so the
// key appears only once a touch is wanted.
var KEY_ICON = "\uf43d"
var LOCK_ICON = "\uf023"
function iconFor(card) { return card && card.state === "pin" ? LOCK_ICON : KEY_ICON }

function submitLabel(card) { return pinField(card) ? "Send PIN" : "Approve" }
function pinWarning(card) { return card && card.state === "pin" && card.pin === "untrusted" ? UNVERIFIED : "" }

// Enter on a PIN card: hands the field to `run(command, stdin)` and clears the field at once.
function pinSubmit(card, input, home, run) {
  var command = pinCommand(card, "send", home)
  if (!pinField(card) || !command || !input.text.length) return false
  var line = input.text + "\n"
  input.text = ""
  run(command, line)
  return true
}

// Escape on a PIN card: clears the field and cancels; nothing is sent.
function pinCancel(input, cancel) {
  input.text = ""
  cancel()
}

// The cards after `c` arrives: a show replaces the card with its key in place, keeping whether it
// was announced, or joins the end; a close removes it.
function upsert(cards, c) {
  var next = []
  var replaced = false
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].requestKey !== c.requestKey) next.push(cards[i])
    else if (c.action === "show") {
      c.announced = cards[i].announced === true
      next.push(c)
      replaced = true
    }
  }
  if (c.action === "show" && !replaced) next.push(c)
  return next
}

// The card on screen that has not yet been reported to its caller as SHOWN, or null.
function toAnnounce(cards) {
  return cards.length && cards[0].announced !== true ? cards[0] : null
}

// Splits cards into those still within their deadline and those past it, in any state.
function sweep(cards, now) {
  var keep = [], expired = []
  for (var i = 0; i < cards.length; i++)
    (now >= cards[i].deadlineUnix ? expired : keep).push(cards[i])
  return {keep: keep, expired: expired}
}

if (typeof module !== "undefined" && module.exports) {
  module.exports.upsert = upsert
  module.exports.toAnnounce = toAnnounce
  module.exports.sweep = sweep
  module.exports.parse = parse
  module.exports.clean = clean
  module.exports.REPLY_ON_EXPIRY = REPLY_ON_EXPIRY
  module.exports.stateText = stateText
  module.exports.submitLabel = submitLabel
  module.exports.iconFor = iconFor
  module.exports.KEY_ICON = KEY_ICON
  module.exports.LOCK_ICON = LOCK_ICON
  module.exports.pinCommand = pinCommand
  module.exports.pinHelper = pinHelper
  module.exports.fetched = fetched
  module.exports.pinField = pinField
  module.exports.withPin = withPin
  module.exports.pinWarning = pinWarning
  module.exports.pinSubmit = pinSubmit
  module.exports.pinCancel = pinCancel
}

// Keeps the start and the end, which carry the program and the argument that matter.
function shortenMiddle(text, max) {
  var chars = Array.from(String(text || ""))
  if (chars.length <= max) return chars.join("")
  var keepEnd = Math.ceil((max - 1) * 0.6)
  var keepStart = max - 1 - keepEnd
  return chars.slice(0, keepStart).join("") + "\u2026" + chars.slice(chars.length - keepEnd).join("")
}

// The status line under the command. "busy": the key is still waiting out a cancelled request's
// touch; a touch only releases it (that request never runs), and the key then asks again for
// this one. The wording is the frozen polkit card's.
function stateText(card, secondsLeft) {
  var left = secondsLeft > 0 ? " \u00b7 " + Math.ceil(secondsLeft) + " s" : ""
  var state = card ? card.state : "waiting"
  var key = card && card.keyName ? clean(card.keyName) : ""
  if (state === "queued") return "Waiting for its turn"
  if (state === "touch") return "Touch " + (key || "your security key") + " to approve \u00b7 Escape cancels" + left
  if (state === "busy") {
    var held = card.heldBy ? "Key held by the cancelled request '" + shortenMiddle(card.heldBy, 48) + "'"
                           : "Key held by a cancelled request"
    return held + "\nTouch to release it (it will not run), then touch again to approve \u00b7 Escape cancels" + left
  }
  if (state === "pin") {
    if (card.pin === "checking") return "Checking this card\u2026"
    if (card.pin === "sent") return "Checking the PIN" + (key ? " for " + key : "") + "\u2026"
    if (card.pin === "failed") return "The PIN could not be sent \u00b7 Escape cancels"
    if (card.pin !== "verified") return "Escape cancels"
    var tries = card.pinTries >= 0 ? " (" + card.pinTries + (card.pinTries === 1 ? " try" : " tries") + " left)" : ""
    return (key ? "Enter the PIN for " + key : "Enter your security key's PIN") + tries + " \u00b7 Escape cancels" + left
  }
  if (state === "error") return "This request failed"
  if (state === "cancelled") return "Cancelled"
  return "Approve to use " + (key || "your security key") + left
}

