// The card protocol, version 1: parse and clean a summon payload, keep the open list, and word
// the status line. Pure functions, shared by shell.qml and test-card-model.js. The schema is
// protocol/card-v1.schema.json. Colours are in Accent.js.

var STATES = ["queued", "waiting", "touch", "busy", "error", "cancelled", "pin"]
var KINDS = ["trusted", "reported", "observed", "warning"]
// How a card looks: an ssh login and a remote approval each have an accent of their own, so a
// remote request never passes for the local pkexec dialog. No look keeps the caller's accent.
var LOOKS = ["ssh-login", "remote-approval"]
var WARNING_ICON = "\uf071"
var ROOT_WARNING = WARNING_ICON + " SSH ROOT ACCESS REQUESTED"
// What a card past its deadline answers: nobody answered, which is not the owner's no (CANCEL).
var REPLY_ON_EXPIRY = "EXPIRED"
var MAX_ROWS = 16
var MAX_TEXT = 512
// What clean adds after a cut: "… N more characters", N up to 12 digits.
var MARKED_RE = /^([\s\S]*)\u2026 ([0-9]{1,12}) more characters$/
var KEY_RE = /^[A-Za-z0-9_-]{8,64}$/
var REPLY_RE = /^\/run\/user\/[0-9]+\/remote-approval\/cards\/r\.[A-Za-z0-9_-]{8,64}$/
var PIN_SOCKET_RE = /^\/run\/user\/[0-9]+\/remote-approval\/pin\/[A-Za-z0-9_-]{8,64}\.sock$/
// A security key's name, as the seat config writes it.
var KEY_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/
var UNVERIFIED = "This card could not be verified"
// The only program a PIN card runs, under the owner's home: remote-approval's installed card-pin.
var CARD_PIN = "/.local/lib/remote-approval/card-pin"

// Escapes control characters (C0 and C1), bidirectional and zero-width format characters, and caps the length, so a value can
// neither hide text nor reorder what is shown.
function clean(text) {
  var s = String(text)
  // Text a cleaner already cut: at most MAX_TEXT kept characters, then a well-formed marker. It
  // is kept whole, so the count in it stays the one counted on the original. A marker with too
  // many digits, or a longer text, is cut as any other text.
  var cut = MARKED_RE.exec(s)
  // `$` also matches before one trailing line break, which would drop that character and keep a
  // marker Rust rejects. The match has to cover the whole string.
  if (cut && cut[0].length === s.length) {
    var kept = cut[1].match(/\\x[0-9a-f]{2}|\\u[0-9a-f]{4}|[\s\S]/gu) || []
    if (kept.length <= MAX_TEXT) return escapeChars(Array.from(cut[1]), Infinity).text + "\u2026 " + Number(cut[2]) + " more characters"
  }
  var chars = Array.from(s)
  var units = s.match(/\\x[0-9a-f]{2}|\\u[0-9a-f]{4}|[\s\S]/gu) || []
  // Already escaped, and still at most MAX_TEXT characters: the escapes made the string longer
  // than the cap, but nothing was cut. Keep it, so a second pass does not invent a count.
  if (units.length < chars.length && units.length <= MAX_TEXT) return escapeChars(chars, Infinity).text
  var r = escapeChars(chars, MAX_TEXT)
  var rest = chars.length - r.shown
  return rest > 0 ? r.text + "\u2026 " + rest + " more characters" : r.text
}

// The first `limit` characters escaped: the text and how many characters it took.
function escapeChars(chars, limit) {
  var out = ""
  var shown = 0
  for (var i = 0; i < chars.length && shown < limit; i++) {
    var c = chars[i]
    var code = c.codePointAt(0)
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      out += "\\x" + ("0" + code.toString(16)).slice(-2)
    } else if ((code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e)
               || (code >= 0x2060 && code <= 0x2069) || code === 0xfeff || code === 0x061c) {
      out += "\\u" + ("000" + code.toString(16)).slice(-4)
    } else {
      out += c
    }
    shown++
  }
  return {text: out, shown: shown}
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
  return parseShow(p)
}

function showTextError(p) {
  if (!isString(p.title)) return "bad title"
  if (p.subtitle !== undefined && !isString(p.subtitle)) return "bad subtitle"
  if (p.command !== undefined && !isString(p.command)) return "bad command"
  if (p.heldBy !== undefined && !isString(p.heldBy)) return "bad heldBy"
  return ""
}

function showFieldError(p) {
  var error = showTextError(p)
  if (error) return error
  if (STATES.indexOf(p.state) === -1) return "unknown state"
  if (p.keyName !== undefined && !(isString(p.keyName) && KEY_NAME_RE.test(p.keyName)))
    return "bad keyName"
  if (p.look !== undefined && LOOKS.indexOf(p.look) === -1) return "bad look"
  if (p.rootLogin !== undefined && typeof p.rootLogin !== "boolean") return "bad rootLogin"
  return ""
}

function parseShow(p) {
  var error = showFieldError(p)
  if (error) return {ok: false, error: error}
  var rows = cleanRows(p.rows)
  if (!rows) return {ok: false, error: "bad rows"}
  if (typeof p.deadlineUnix !== "number" || !isFinite(p.deadlineUnix)) return {ok: false, error: "bad deadline"}
  if (!isString(p.reply) || !REPLY_RE.test(p.reply) || p.reply.indexOf("..") !== -1)
    return {ok: false, error: "bad reply path"}
  var card = {action: "show", requestKey: p.requestKey, title: clean(p.title),
    subtitle: clean(p.subtitle || ""), command: clean(p.command || ""), heldBy: clean(p.heldBy || ""),
    state: p.state, rows: rows, deadlineUnix: p.deadlineUnix, reply: p.reply}
  if (p.look !== undefined) card.look = p.look
  if (p.rootLogin !== undefined) card.rootLogin = p.rootLogin
  if (p.state === "pin") return parsePin(p, card)
  if (p.keyName !== undefined) card.keyName = clean(p.keyName)
  return {ok: true, card: card}
}

function parsePin(p, card) {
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
  // Quickshell emits no exited signal for a missing program. env reports exec failure by exit code.
  return helper ? ["/usr/bin/env", "--", helper, verb, card.pinSocket] : null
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

// The kind of request a card names: "SSH" for an ssh login, else none.
function requestKindFor(card) { return card && card.look === "ssh-login" ? "SSH" : "" }
// The root box on an ssh login card whose user is root, or "". Never on another kind of card.
function rootWarning(card) { return card && card.look === "ssh-login" && card.rootLogin === true ? ROOT_WARNING : "" }

function pinField(card) { return !!card && card.state === "pin" && card.pin === "verified" }
// The submit button's label: a PIN card's sends the PIN; every other card's approves.
// The face icon: a lock only in the pin state (while the PIN is typed or checked), the key in
// every other state.
var KEY_ICON = "\uf43d"
var LOCK_ICON = "\uf023"
function iconFor(card) { return card && card.state === "pin" ? LOCK_ICON : KEY_ICON }
// The lock inside a PIN card's field, so the PIN is typed under a lock (the face icon is hidden
// while the field shows).
function inputIconFor(card) { return card && card.state === "pin" ? LOCK_ICON : "" }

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
  module.exports.LOOKS = LOOKS
  module.exports.requestKindFor = requestKindFor
  module.exports.rootWarning = rootWarning
  module.exports.WARNING_ICON = WARNING_ICON
  module.exports.stateText = stateText
  module.exports.submitLabel = submitLabel
  module.exports.iconFor = iconFor
  module.exports.inputIconFor = inputIconFor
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
  var keyLabel = key || "your security key"
  // An ssh login's touch logs in; every other card's approves.
  var then = card && card.look === "ssh-login" ? "log in" : "approve"
  if (state === "queued") return "Waiting for its turn"
  if (state === "touch") return "Touch " + keyLabel + " to " + then + " \u00b7 Escape cancels" + left
  if (state === "busy") {
    var held = card.heldBy ? "Key held by the cancelled request '" + shortenMiddle(card.heldBy, 48) + "'"
                           : "Key held by a cancelled request"
    return held + "\nTouch to release it (it will not run), then touch again to " + then + " \u00b7 Escape cancels" + left
  }
  if (state === "pin") return pinStateText(card, key, left)
  if (state === "error") return "This request failed"
  if (state === "cancelled") return "Cancelled"
  return "Approve to use " + keyLabel + left
}

function pinStateText(card, key, left) {
  if (card.pin === "checking") return "Checking this card\u2026"
  if (card.pin === "sent") return "Checking the PIN" + (key ? " for " + key : "") + "\u2026"
  if (card.pin === "failed") return "The PIN could not be sent \u00b7 Escape cancels"
  if (card.pin !== "verified") return "Escape cancels"
  var tries = card.pinTries >= 0 ? " (" + card.pinTries + (card.pinTries === 1 ? " try" : " tries") + " left)" : ""
  return (key ? "Enter the PIN for " + key : "Enter your security key's PIN") + tries + " \u00b7 Escape cancels" + left
}

