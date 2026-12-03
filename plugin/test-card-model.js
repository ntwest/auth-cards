// Unit tests for CardModel.js: `node plugin/test-card-model.js`.
const {spawnSync} = require("child_process")
const assert = require("assert")
const fs = require("fs")
const path = require("path")
const m = require("./CardModel.js")
const accent = require("./Accent.js")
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

eq(variant(p => { p.heldBy = null; p.state = null; p.rows = null }).error,
   "bad heldBy", "show text is checked before metadata and rows")
eq(variant(p => { p.rows = null; p.deadlineUnix = null; p.reply = null }).error,
   "bad rows", "rows are checked before the deadline and reply")
eq(variant(p => { p.action = "close"; p.title = null; p.reply = null }),
   {ok: true, card: {action: "close", requestKey: good.requestKey}}, "close ignores show fields")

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

// state_text_names_the_key: a card whose payload names its security key says it in the status line.
{
  const touchEx = JSON.parse(fs.readFileSync(path.join(dir, "touch.json"), "utf8"))
  eq(touchEx.keyName, "ntw-nano-a", "the touch example names its key")
  const named = m.parse(touchEx)
  check(named.ok, "a card with a keyName parses")
  eq(named.card.keyName, "ntw-nano-a", "parse keeps keyName")
  eq(m.stateText(named.card, 3), "Touch ntw-nano-a to log in · Escape cancels · 3 s", "an ssh login touch says to log in and names the key")
  eq(m.stateText(Object.assign({}, named.card, {look: "remote-approval"}), 3), "Touch ntw-nano-a to approve · Escape cancels · 3 s", "an approval touch says to approve")
  eq(m.stateText(Object.assign({}, named.card, {state: "busy", heldBy: "x"}), 0).split("\n")[1], "Touch to release it (it will not run), then touch again to log in · Escape cancels", "a busy ssh login says to log in")
  eq(m.stateText(Object.assign({}, named.card, {state: "waiting"}), 0), "Approve to use ntw-nano-a", "waiting names the key")
  eq(m.stateText(Object.assign({}, named.card, {state: "queued"}), 0), "Waiting for its turn", "queued is unchanged")
  eq(m.stateText(Object.assign({}, named.card, {state: "error"}), 0), "This request failed", "error is unchanged")
  // Without a keyName every wording is the one it always had.
  const plain = m.parse(good).card
  check(plain.keyName === undefined || plain.keyName === "", "no keyName, none on the card")
  eq(m.stateText(Object.assign({}, plain, {state: "touch"}), 3), "Touch your security key to approve · Escape cancels · 3 s", "touch unchanged without a key name")
  eq(m.stateText(Object.assign({}, plain, {state: "waiting"}), 0), "Approve to use your security key", "waiting unchanged without a key name")
  function named2(change) { const p = JSON.parse(JSON.stringify(touchEx)); change(p); return m.parse(p) }
  for (const bad of [5, "", "has space", "a".repeat(33), "semi;colon", "esc\u001b[0m", "bidi\u202e"])
    check(!named2(p => { p.keyName = bad }).ok, "rejects keyName " + JSON.stringify(bad))
  check(named2(p => { p.keyName = "a".repeat(32) }).ok, "accepts a 32 character keyName")
  // The name is cleaned like every other text before it is shown.
  eq(m.stateText({state: "touch", keyName: "a\u202eb"}, 0), "Touch a\\u202eb to approve · Escape cancels", "the name is cleaned")
}

// PIN mode: the card's text and its PIN field come only from a fetch the helper verified.
const pinPayload = JSON.parse(fs.readFileSync(path.join(dir, "pin.json"), "utf8"))
function pinVariant(change) { const p = JSON.parse(JSON.stringify(pinPayload)); change(p); return m.parse(p) }
check(!pinVariant(p => { p.pinSocket = "/tmp/x.sock" }).ok, "rejects a PIN socket outside the pin dir")
check(!pinVariant(p => { p.pinSocket = "/run/user/1000/remote-approval/pin/../x.sock" }).ok, "rejects a PIN socket with ..")
check(!pinVariant(p => { delete p.pinSocket }).ok, "the pin state needs a socket")
const HOME = "/home/user"
const HELPER = "/home/user/.local/lib/remote-approval/card-pin"
// forged_helper_never_gets_a_field: any owner process can summon a card, so the program that
// fetches the text and gets the PIN is never one the payload names.
check(!pinVariant(p => { p.pinHelper = "/home/user/evil" }).ok, "a payload naming a helper is refused")
check(!pinVariant(p => { p.pinHelper = HELPER }).ok, "even one naming the real helper")
eq(m.pinHelper(HOME), HELPER, "the helper comes from HOME")
eq([m.pinHelper(""), m.pinHelper("relative"), m.pinHelper("/home/../tmp")], ["", "", ""], "no usable HOME, no helper")
check(m.pinCommand(m.parse(pinPayload).card, "fetch", "") === null, "no helper, no command")
check(!pinVariant(p => { p.pinTries = -1 }).ok, "rejects negative tries")
check(!pinVariant(p => { p.pinTries = 1.5 }).ok, "rejects fractional tries")
eq(pinVariant(p => { delete p.pinTries }).card.pinTries, -1, "missing tries use the unknown count")
eq(pinVariant(p => { p.pinSocket = null; p.pinHelper = null; p.pinTries = -1 }).error,
   "bad pinSocket", "the PIN socket is checked before the helper and tries")
eq(pinVariant(p => { p.pinHelper = null; p.pinTries = -1 }).error,
   "bad pinHelper", "a named helper is rejected before the tries check")
const fetchedText = JSON.stringify({title: "Sign in to b‮", subtitle: "from a", command: "ssh b",
  rows: [{label: "PIN", value: "Wrong PIN, 6 tries left", kind: "warning"}]})

// A missing executable gives Quickshell no exit signal. The command must start
// and report the failed fetch through the same exit path as other failures.
{
  const card = m.parse(pinPayload).card
  const home = fs.mkdtempSync(path.join(require("os").tmpdir(), "auth-cards-"))
  try {
    const [program, ...args] = m.pinCommand(card, "fetch", home)
    const result = spawnSync(program, args, {encoding: "utf8"})
    assert.ifError(result.error)
    check(Number.isInteger(result.status) && result.status !== 0, "missing helper reports a failed exit")
    const [updated] = m.fetched([card], card.requestKey, card.pinSocket, result.status, result.stdout)
    eq(updated.pin, "untrusted", "missing helper leaves checking")
    check(!m.pinField(updated) && m.pinWarning(updated), "missing helper shows a warning with no field")
  } finally {
    fs.rmdirSync(home)
  }
}

// pin_state_shows_field_only_after_verified_fetch
{
  const c = m.parse(pinPayload).card
  eq(m.pinCommand(c, "fetch", HOME), ["/usr/bin/env", "--", HELPER, "fetch", pinPayload.pinSocket], "fetch runs the helper on the socket")
  check(!m.pinField(c), "no field before the fetch")
  check(c.title !== pinPayload.title && c.command === "" && c.rows.length === 0, "the summon's text is not shown")
  let list = m.fetched([c], c.requestKey, "/run/user/1000/remote-approval/pin/other123.sock", 0, fetchedText)
  check(!m.pinField(list[0]), "a fetch for an older socket changes nothing")
  list = m.fetched([c], c.requestKey, c.pinSocket, 0, fetchedText + "\n")
  check(m.pinField(list[0]), "the field shows after a verified fetch")
  eq(list[0].title, "Sign in to b\\u202e", "the fetched title, cleaned")
  eq([list[0].subtitle, list[0].command, list[0].rows[0].value], ["from a", "ssh b", "Wrong PIN, 6 tries left"], "the fetched text")
  eq(m.pinWarning(list[0]), "", "no warning once verified")
  check(m.stateText(list[0], 5).indexOf("7 tries left") !== -1, "the status gives the tries left")
  // state_text_names_the_key, PIN card: the name comes from the service's fetched text, never from the summon.
  check(m.parse(pinPayload).card.keyName === undefined, "a PIN summon's own keyName is not trusted")
  const named = m.fetched([m.parse(pinPayload).card], c.requestKey, c.pinSocket, 0,
    JSON.stringify(Object.assign(JSON.parse(fetchedText), {keyName: "ntw-nano-a"})))[0]
  eq(m.stateText(named, 5), "Enter the PIN for ntw-nano-a (7 tries left) · Escape cancels · 5 s", "PIN entry names the key")
  eq(m.stateText(Object.assign({}, named, {pin: "sent"}), 0), "Checking the PIN for ntw-nano-a…", "PIN sent names the key")
  eq(m.stateText(Object.assign({}, named, {pin: "checking"}), 0), "Checking this card…", "checking is unchanged")
  eq(m.stateText(Object.assign({}, named, {pin: "failed"}), 0), "The PIN could not be sent · Escape cancels", "failed is unchanged")
  eq(m.stateText(list[0], 5), "Enter your security key's PIN (7 tries left) · Escape cancels · 5 s", "PIN entry unchanged without a key name")
  eq(m.stateText(Object.assign({}, list[0], {pin: "sent"}), 0), "Checking the PIN…", "PIN sent unchanged without a key name")
  const badName = m.fetched([m.parse(pinPayload).card], c.requestKey, c.pinSocket, 0,
    JSON.stringify(Object.assign(JSON.parse(fetchedText), {keyName: "bad name"})))[0]
  eq(badName.pin, "untrusted", "a fetched keyName that breaks the rule leaves the card unverified")
  eq(m.submitLabel(list[0]), "Send PIN", "the PIN card's button sends the PIN")
  eq(m.submitLabel(c), "Approve", "a PIN card with no field yet keeps the usual label")
  eq(m.submitLabel(m.parse(good).card), "Approve", "other cards approve")
  // A wrong PIN: a new summon for the same card, with a new socket, starts again.
  const again = m.parse(Object.assign({}, pinPayload, {pinSocket: "/run/user/1000/remote-approval/pin/q1q2q3q4q5q6.sock", pinTries: 6})).card
  list = m.upsert(list, again)
  check(!m.pinField(list[0]) && list[0].rows.length === 0, "a new PIN summon fetches again before the field")
}

// untrusted_fetch_shows_warning_and_no_field
{
  const c = m.parse(pinPayload).card
  for (const [code, out] of [[3, "untrusted\n"], [1, ""], [0, "not json"], [0, "{\"subtitle\":\"no title\"}"]]) {
    const list = m.fetched([c], c.requestKey, c.pinSocket, code, out)
    check(!m.pinField(list[0]), "no field after exit " + code + " " + out)
    eq(m.pinWarning(list[0]), "This card could not be verified", "warning after exit " + code + " " + out)
  }
  eq(m.pinWarning(c), "", "no warning while the fetch runs")
}

// enter_sends_and_clears_field
{
  const c = m.fetched([m.parse(pinPayload).card], "p1p2p3p4p5p6", pinPayload.pinSocket, 0, fetchedText)[0]
  const runs = []
  const input = {text: "0000"}
  check(m.pinSubmit(c, input, HOME, (cmd, stdin) => runs.push({cmd, stdin, field: input.text})), "Enter sends")
  eq(runs, [{cmd: ["/usr/bin/env", "--", HELPER, "send", pinPayload.pinSocket], stdin: "0000\n", field: ""}], "the PIN goes on stdin only, the field already cleared")
  eq(input.text, "", "the field is cleared")
  const before = m.parse(pinPayload).card
  const none = {text: "1111"}
  check(!m.pinSubmit(before, none, HOME, () => runs.push("x")) && runs.length === 1, "nothing is sent before the fetch")
  check(!m.pinSubmit(c, {text: ""}, HOME, () => runs.push("x")) && runs.length === 1, "an empty field sends nothing")
  const sent = m.withPin([c], c.requestKey, c.pinSocket, "sent")[0]
  check(!m.pinField(sent) && m.stateText(sent, 0) === "Checking the PIN…", "after sending, no field until the service answers")
  eq(m.withPin([c], c.requestKey, "/run/user/1000/remote-approval/pin/zzzzzzzz.sock", "sent")[0], c, "another socket's send changes nothing")
  eq(m.pinWarning(m.withPin([c], c.requestKey, c.pinSocket, "untrusted")[0]), "This card could not be verified", "a send refused as untrusted warns")
  // A late second fetch must not bring back a field on a one-PIN channel.
  const late = m.fetched([sent], c.requestKey, c.pinSocket, 0, fetchedText)[0]
  check(!m.pinField(late) && late.pin === "sent", "a fetch after the PIN was sent changes nothing")
  eq(m.fetched([m.withPin([c], c.requestKey, c.pinSocket, "untrusted")[0]], c.requestKey, c.pinSocket, 0, fetchedText)[0].pin,
     "untrusted", "a late fetch does not verify an untrusted card")
  eq(m.fetched([c], c.requestKey, c.pinSocket, 3, "untrusted")[0].pin, "verified", "a late failed fetch does not undo a verified card")
}

// escape_cancels_without_sending
{
  const c = m.fetched([m.parse(pinPayload).card], "p1p2p3p4p5p6", pinPayload.pinSocket, 0, fetchedText)[0]
  const input = {text: "0000"}
  let cancelled = 0
  m.pinCancel(input, () => cancelled++)
  eq([cancelled, input.text], [1, ""], "Escape cancels and clears the field")
}

// pin_card_shows_a_lock_touch_shows_the_key
{
  const c = m.parse(pinPayload).card
  eq(m.iconFor(c), m.LOCK_ICON, "a PIN card shows the lock while the PIN is typed")
  eq(m.iconFor(m.withPin([c], c.requestKey, c.pinSocket, "sent")[0]), m.LOCK_ICON, "and while the PIN is checked")
  // The full state table: the lock only in the pin state, the key in every other state (as before).
  for (const st of ["waiting", "queued", "touch", "busy", "error", "cancelled"])
    eq(m.iconFor(Object.assign({}, c, {state: st})), m.KEY_ICON, "the key in state " + st)
  eq(m.iconFor(Object.assign({}, c, {state: "pin", pin: "checking"})), m.LOCK_ICON, "the lock while checking")
  eq(m.iconFor(Object.assign({}, c, {state: "pin", pin: "verified"})), m.LOCK_ICON, "the lock while typing")
  eq(m.iconFor(null), m.KEY_ICON, "no card: the key")
  // The PIN card's field carries the lock while the PIN is typed (the face icon is hidden then).
  const typed = m.fetched([c], c.requestKey, c.pinSocket, 0, fetchedText)[0]
  eq(m.inputIconFor(typed), m.LOCK_ICON, "the PIN field carries the lock")
  eq([m.inputIconFor(Object.assign({}, typed, {state: "waiting"})), m.inputIconFor(null)], ["", ""], "other cards' fields carry none")
}

// Looks: a remote request never looks like a local root prompt (the polkit accent).
{
  const exs = n => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"))
  eq(exs("touch.json").look, "ssh-login", "the touch example is an ssh login")
  check(/^Log in to /.test(exs("touch.json").title) && /^ssh /.test(exs("touch.json").command), "and reads as a login, not an approval")
  eq(exs("pin.json").look, "ssh-login", "the PIN example is an ssh login")
  eq(exs("approval.json").look, "remote-approval", "the approval example is a remote approval")
  const root = exs("pin-root.json")
  check(root.look === "ssh-login" && root.rootLogin === true, "the root example is a root ssh login")
  check(m.parse(root).ok, "the root example parses")
  eq(m.parse(exs("approval.json")).card.look, "remote-approval", "parse keeps look")
  const nolook = variant(p => { delete p.look })
  check(nolook.card.look === undefined && nolook.card.rootLogin === undefined, "no look, none on the card")
  check(variant(p => { delete p.look }).ok, "look is optional")
  for (const bad of ["polkit", "", 5, null, "SSH-LOGIN"])
    check(!variant(p => { p.look = bad }).ok, "rejects look " + JSON.stringify(bad))
  for (const bad of ["true", 1, null])
    check(!variant(p => { p.rootLogin = bad }).ok, "rejects rootLogin " + JSON.stringify(bad))
  eq(variant(p => { p.look = "ssh-login"; p.rootLogin = true }).card.rootLogin, true, "parse keeps rootLogin")
  eq(variant(p => { p.rootLogin = false }).card.rootLogin, false, "parse keeps rootLogin false")
  // A PIN card keeps its look through the fetch.
  const pc = m.parse(exs("pin-root.json")).card
  const fetchedRoot = m.fetched([pc], pc.requestKey, pc.pinSocket, 0, fetchedText)[0]
  check(fetchedRoot.look === "ssh-login" && fetchedRoot.rootLogin === true, "a fetch keeps look and rootLogin")

  eq(m.requestKindFor({look: "ssh-login"}), "SSH", "an ssh login card is kind SSH")
  eq([m.requestKindFor({look: "remote-approval"}), m.requestKindFor({}), m.requestKindFor(null)], ["", "", ""],
     "other cards have no kind")
  eq(m.rootWarning({look: "ssh-login", rootLogin: true}), "\uf071 SSH ROOT ACCESS REQUESTED", "the root warning: the warning glyph, then the text")
eq(m.WARNING_ICON, "\uf071", "the glyph is the icon font's fa-warning")
  eq([m.rootWarning({look: "remote-approval", rootLogin: true}), m.rootWarning({rootLogin: true})], ["", ""],
     "an approval card, or one with no look, never shows the root box")
  eq([m.rootWarning({look: "ssh-login"}), m.rootWarning({rootLogin: false}), m.rootWarning(null)], ["", "", ""],
     "no warning without rootLogin")
}

// Accent selection, ported from ntw.ssh-askpass and ntw.privilege-seat. Colours are {r,g,b,a}, 0..1.
{
  const hex = c => accent.toHex(c)
  const rgb = h => accent.parseColor(h)
  eq(rgb("#e68e0d"), {r: 0xe6 / 255, g: 0x8e / 255, b: 0x0d / 255, a: 1}, "parseColor reads #rrggbb")
  eq(rgb("#80ff0000").a, 0x80 / 255, "parseColor reads #aarrggbb as Qt does")
  check(rgb("nonsense") === null && rgb("") === null && rgb(undefined) === null, "parseColor refuses what it cannot read")
  eq(hex({r: 1, g: 0, b: 0.5, a: 1}), "#ff0080", "toHex")

  const dark = rgb("#1e1e2e")
  const orange = rgb("#e68e0d")
  const theme = over => Object.assign({polkitAccent: orange, background: dark, sshOverride: "", approvalPreferred: rgb("#e6a23c")}, over)

  // The owner's theme: polkit orange on a dark background. SSH is blue, approval purple.
  const ssh = accent.sshAccent(theme())
  check(ssh.b > ssh.r && ssh.b > ssh.g, "ssh on the orange theme is blue: " + hex(ssh))
  check(accent.contrast(ssh, dark) >= 3 && accent.colorDistance(ssh, orange) >= 0.28, "and readable and apart from the polkit accent")
  eq(accent.approvalAccent(theme()), {r: 0.67, g: 0.40, b: 0.81, a: 1}, "approval on the orange theme is purple")
  eq(accent.accentFor("ssh-login", theme()), ssh, "accentFor ssh-login")
  eq(accent.accentFor("remote-approval", theme()), accent.approvalAccent(theme()), "accentFor remote-approval")
  check(accent.accentFor("", theme()) === null && accent.accentFor(undefined, theme()) === null, "no look: no accent chosen")

  // Opposite hue, lightness held in 0.58..0.72, saturation at most 0.85.
  const hsl = accent.toHsl(accent.preferredSshAccent(theme()))
  check(Math.abs(hsl.h - ((accent.toHsl(orange).h + 0.5) % 1)) < 0.002, "preferred ssh accent is the opposite hue")
  check(hsl.l >= 0.579 && hsl.l <= 0.721 && hsl.s <= 0.851, "within the lightness and saturation bounds")
  // A grey theme gets the fixed blue, and an override wins over the derived hue.
  eq(hex(accent.sshAccent(theme({polkitAccent: rgb("#888888")}))), "#3fa7d6", "grey themes use #3fa7d6")
  eq(hex(accent.sshAccent(theme({sshOverride: rgb("#2ecc71")}))), "#2ecc71", "[ssh-askpass] accent wins when readable")
  // A low-contrast override falls through to the first choice that reads and stays apart.
  eq(hex(accent.sshAccent(theme({sshOverride: rgb("#222233")}))), "#40a6d6", "an unreadable override selects the next choice")
  // An override equal to the polkit accent collides and is replaced.
  check(hex(accent.sshAccent(theme({sshOverride: orange}))) !== hex(orange), "an override colliding with polkit is replaced")
  // The approval accent: its own setting is used when it reads and differs from both.
  eq(hex(accent.approvalAccent(theme({approvalPreferred: rgb("#2ecc71"), polkitAccent: orange}))), "#2ecc71", "[remote-privilege] accent wins when it differs")
  // selectAccent: nothing passes -> the best score, never undefined.
  const best = accent.selectAccent(rgb("#000000"), [rgb("#000000")], rgb("#000000"))
  check(best && typeof best.r === "number", "selectAccent always returns a colour")
  // A polkit accent or background that cannot be read picks nothing (the card keeps its own accent), and never throws.
  check(accent.accentFor("ssh-login", theme({polkitAccent: null})) === null, "no readable polkit accent: no look accent")
  check(accent.accentFor("remote-approval", theme({background: undefined})) === null, "no readable background: no look accent")
  eq(hex(accent.sshAccent(theme({sshOverride: "garbage"}))), hex(accent.sshAccent(theme())), "an unreadable override is ignored")
}

// The service's text arrives already cleaned, with its marker counted on the original; clean keeps
// it as it is, and still bounds anything else.
{
  const marker = n => "\u2026 " + n + " more characters"
  const rust = "x".repeat(512) + marker(59502)
  eq(m.clean(rust), rust, "a cleaned text with its marker is not cut again")
  const escaped = "\\x0a".repeat(100) + "y".repeat(412) + marker(7)
  eq(m.clean(escaped), escaped, "512 kept characters, some of them escapes, are kept")
  eq(m.clean("ssh host"), "ssh host", "a short command is unchanged")
  eq(m.clean("ls" + marker(3)), "ls" + marker(3), "a short text with a marker is unchanged")
  eq(m.clean("a\u001bb" + marker(9)), "a\\x1bb" + marker(9), "anything left raw before the marker is still escaped")
  const forged = m.clean("x".repeat(5000) + marker("9".repeat(30)))
  check(/^x{512}\u2026 \d+ more characters$/.test(forged) && forged.length < 600, "a huge fake marker on a huge text is bounded: " + forged.length)
  const forged2 = m.clean("x".repeat(5000) + marker(5))
  check(/^x{512}\u2026 4\d{3} more characters$/.test(forged2), "a small marker on a long text is counted again, bounded: " + forged2.slice(-30))
  const forged3 = m.clean("x".repeat(512) + marker("9".repeat(30)))
  check(/^x{512}\u2026 \d+ more characters$/.test(forged3) && forged3.length < 600, "a marker with too many digits is not trusted")
  eq(m.clean("x".repeat(4096)), "x".repeat(512) + marker(3584), "plain text over the cap is cut with its count")
  // 86 format characters escape to 516 characters and need no marker. A second pass must not cut one.
  const formats = m.clean("\u200b".repeat(86))
  eq(m.clean(formats), formats, "86 format characters stay whole on the second pass")
  check(formats.indexOf("more characters") === -1, "86 format characters are under the cap")
  eq(m.clean("hello\u2026 5 more characters\n"), "hello\u2026 5 more characters\\x0a", "a trailing newline is not a finished marker")
}

// clean escapes zero-width and format characters and C1 controls too, so nothing is hidden.
eq(m.clean("a\u200bb"), "a\\u200bb", "clean escapes a zero-width space")
eq(m.clean("a\u200cb\u200dc\u200eb\u200f"), "a\\u200cb\\u200dc\\u200eb\\u200f", "clean escapes U+200C to U+200F")
eq(m.clean("\u2060\u2061\u2062\u2063\u2064\u2065\u2066\u2069"), "\\u2060\\u2061\\u2062\\u2063\\u2064\\u2065\\u2066\\u2069", "clean escapes U+2060 to U+2069")
eq(m.clean("a\ufeffb"), "a\\ufeffb", "clean escapes the byte order mark")
eq(m.clean("a\u061cb"), "a\\u061cb", "clean escapes the Arabic letter mark")
eq(m.clean("a\u0080b\u009fc\u0085"), "a\\x80b\\x9fc\\x85", "clean escapes C1 controls as \\xNN")
eq(m.clean("caf\u00e9 \u00a0 \u00ad \u00a1"), "caf\u00e9 \u00a0 \u00ad \u00a1", "clean keeps U+00A0 and other printable characters")

eq(m.REPLY_ON_EXPIRY, "EXPIRED", "a card past its deadline answers EXPIRED, not CANCEL")

console.log(passed + " passed")
