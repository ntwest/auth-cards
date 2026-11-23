// The card protocol, version 1: parse and clean a summon payload. Pure functions, shared by
// shell.qml and test-card-model.js. The schema is protocol/card-v1.schema.json.

var STATES = ["queued", "waiting", "touch", "error", "cancelled"]
var KINDS = ["trusted", "reported", "observed", "warning"]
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
    subtitle: clean(p.subtitle || ""), command: clean(p.command || ""),
    state: p.state, rows: rows, deadlineUnix: p.deadlineUnix, reply: p.reply}}
}

if (typeof module !== "undefined" && module.exports) {
  module.exports.parse = parse
  module.exports.clean = clean
}
