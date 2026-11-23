// Unit tests for CardModel.js: `node plugin/test-card-model.js`.
const assert = require("assert")
const fs = require("fs")
const path = require("path")
const m = require("./CardModel.js")
let passed = 0
function check(cond, name) { assert.ok(cond, name); passed++ }
function eq(a, b, name) { assert.deepStrictEqual(a, b, name); passed++ }

const dir = path.join(__dirname, "..", "protocol", "examples")
for (const f of fs.readdirSync(dir)) {
  const r = m.parse(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
  check(r.ok, "example parses: " + f + " " + (r.error || ""))
}

const good = JSON.parse(fs.readFileSync(path.join(dir, "approval.json"), "utf8"))
function variant(change) { const p = JSON.parse(JSON.stringify(good)); change(p); return m.parse(p) }

check(!variant(p => { p.version = 2 }).ok, "rejects unknown version")
check(!variant(p => { p.reply = "/tmp/x" }).ok, "rejects reply outside cards dir")
check(!variant(p => { p.reply = "/run/user/1000/remote-approval/cards/../x" }).ok, "rejects reply with ..")
check(!variant(p => { p.requestKey = "short" }).ok, "rejects short request key")
check(!variant(p => { p.state = "approved" }).ok, "rejects unknown state")
check(!variant(p => { p.rows[0].kind = "bold" }).ok, "rejects unknown row kind")
check(!variant(p => { p.rows = Array(17).fill(p.rows[0]) }).ok, "rejects seventeen rows")
check(variant(p => { p.rows = Array(16).fill(p.rows[0]) }).ok, "accepts sixteen rows")

eq(m.clean("a\u001bb‮c"), "a\\x1bb\\u202ec", "clean escapes control and bidi")
eq(m.clean("tab\there"), "tab\\x09here", "clean escapes tab")
const long = m.clean("x".repeat(600))
check(long.startsWith("x".repeat(512)) && long.endsWith("… 88 more characters"), "clean caps at 512 with count")
eq(m.clean("plain ← text"), "plain ← text", "clean keeps printable unicode")

const parsed = variant(p => { p.rows[0].value = "evil‮" })
check(parsed.ok && parsed.card.rows[0].value === "evil\\u202e", "parse cleans row values")

check(!variant(p => { p.command = 5 }).ok, "rejects non-string command")
const cmd = variant(p => { p.command = "rm\u001b[2J" })
check(cmd.ok && cmd.card.command === "rm\\x1b[2J", "parse cleans the command")
check(variant(p => { delete p.subtitle; delete p.command }).ok, "subtitle and command are optional")

// Card list handling: the host announces SHOWN once per card, when it is first on screen,
// and closes every card past its deadline whatever its state.
const a = {requestKey: "aaaaaaaa", action: "show", state: "touch", deadlineUnix: 100}
const b = {requestKey: "bbbbbbbb", action: "show", state: "touch", deadlineUnix: 200}
let list = m.upsert([], a)
eq(list.map(c => c.requestKey), ["aaaaaaaa"], "upsert adds a card")
eq(m.toAnnounce(list), a, "the first card is announced")
list[0].announced = true
eq(m.toAnnounce(list), null, "a card is announced once")
list = m.upsert(list, Object.assign({}, a, {state: "waiting"}))
check(list.length === 1 && list[0].state === "waiting" && list[0].announced, "replacing keeps the announcement")
list = m.upsert(list, b)
eq(m.toAnnounce(list), null, "a card behind the first is not announced")
list = m.upsert(list, {requestKey: "aaaaaaaa", action: "close"})
eq(m.toAnnounce(list), list[0], "the next card is announced when it comes to the front")
check(list.length === 1 && list[0].requestKey === "bbbbbbbb", "close removes the card")
const swept = m.sweep([a, b], 150)
eq(swept.expired.map(c => c.requestKey), ["aaaaaaaa"], "a touch card past its deadline expires")
eq(swept.keep.map(c => c.requestKey), ["bbbbbbbb"], "a card within its deadline stays")
eq(m.sweep([b], 200).expired.length, 1, "the deadline itself expires")

// The key held by a cancelled request.
const busy = m.parse(JSON.parse(fs.readFileSync(path.join(dir, "busy.json"), "utf8")))
check(busy.ok && busy.card.state === "busy", "busy example parses")
eq(busy.card.heldBy, "/usr/bin/true PRESS-ESCAPE-1", "parse keeps heldBy")
check(!variant(p => { p.heldBy = 5 }).ok, "rejects non-string heldBy")
eq(variant(p => { p.heldBy = "a\u202eb" }).card.heldBy, "a\\u202eb", "parse cleans heldBy")
eq(m.stateText(busy.card, 12),
   "Key held by the cancelled request '/usr/bin/true PRESS-ESCAPE-1'\n"
   + "Touch to release it (it will not run), then touch again to approve · Escape cancels · 12 s",
   "busy text names the cancelled request")
eq(m.stateText(Object.assign({}, busy.card, {heldBy: ""}), 0),
   "Key held by a cancelled request\n"
   + "Touch to release it (it will not run), then touch again to approve · Escape cancels",
   "busy text without a name")
const longHeld = m.stateText(Object.assign({}, busy.card, {heldBy: "/usr/bin/" + "x".repeat(80) + " END"}), 0)
check(longHeld.split("\n")[0].length < 90 && longHeld.indexOf("…") !== -1 && longHeld.indexOf("END'") !== -1,
      "a long cancelled command keeps its start and end")
eq(m.stateText(Object.assign({}, busy.card, {state: "touch"}), 3),
   "Touch your security key to approve · Escape cancels · 3 s", "touch text")
eq(m.stateText(Object.assign({}, busy.card, {state: "queued"}), 3), "Waiting for its turn", "queued text")

eq(m.REPLY_ON_EXPIRY, "EXPIRED", "a card past its deadline answers EXPIRED, not CANCEL")

console.log(passed + " passed")
