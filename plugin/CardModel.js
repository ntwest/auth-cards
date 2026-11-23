// The card protocol, version 1: parse and clean a summon payload. Pure functions, shared by
// shell.qml and test-card-model.js. The schema is protocol/card-v1.schema.json.

var STATES = ["queued", "waiting", "touch", "busy", "error", "cancelled"]
var KINDS = ["trusted", "reported", "observed", "warning"]
// What a card past its deadline answers: nobody answered, which is not the owner's no (CANCEL).
var REPLY_ON_EXPIRY = "EXPIRED"
var MAX_ROWS = 16
var MAX_TEXT = 512
var KEY_RE = /^[A-Za-z0-9_-]{8,64}$/
var REPLY_RE = /^\/run\/user\/[0-9]+\/remote-approval\/cards\/r\.[A-Za-z0-9_-]{8,64}$/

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
  if (!Array.isArray(p.rows) || p.rows.length > MAX_ROWS) return {ok: false, error: "bad rows"}
  var rows = []
  for (var i = 0; i < p.rows.length; i++) {
    var r = p.rows[i]
    if (!r || !isString(r.label) || !isString(r.value) || KINDS.indexOf(r.kind) === -1)
      return {ok: false, error: "bad row " + i}
    rows.push({label: clean(r.label), value: clean(r.value), kind: r.kind})
  }
  if (typeof p.deadlineUnix !== "number" || !isFinite(p.deadlineUnix)) return {ok: false, error: "bad deadline"}
  if (!isString(p.reply) || !REPLY_RE.test(p.reply) || p.reply.indexOf("..") !== -1)
    return {ok: false, error: "bad reply path"}
  return {ok: true, card: {action: "show", requestKey: p.requestKey, title: clean(p.title),
    subtitle: clean(p.subtitle || ""), command: clean(p.command || ""), heldBy: clean(p.heldBy || ""),
    state: p.state, rows: rows, deadlineUnix: p.deadlineUnix, reply: p.reply}}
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
  if (state === "queued") return "Waiting for its turn"
  if (state === "touch") return "Touch your security key to approve \u00b7 Escape cancels" + left
  if (state === "busy") {
    var held = card.heldBy ? "Key held by the cancelled request '" + shortenMiddle(card.heldBy, 48) + "'"
                           : "Key held by a cancelled request"
    return held + "\nTouch to release it (it will not run), then touch again to approve \u00b7 Escape cancels" + left
  }
  if (state === "error") return "This request failed"
  if (state === "cancelled") return "Cancelled"
  return "Approve to use your security key" + left
}

