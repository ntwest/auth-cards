// Card accents: the colour each `look` gets from the shell theme. Pure functions, used by
// Card.qml and test-card-model.js. No protocol or card state here; CardModel.js has those.

// Accent selection, ported unchanged from ntw.ssh-askpass and ntw.privilege-seat so a card's
// colour is the one its old prompt had. Colours are {r, g, b, a}, each 0..1, or a #rrggbb /
// #aarrggbb string; a Qt colour object has the same four fields.
function parseColor(value) {
  if (value && typeof value === "object")
    return [value.r, value.g, value.b, value.a].every(function(n) { return typeof n === "number" && isFinite(n) })
      ? {r: value.r, g: value.g, b: value.b, a: value.a} : null
  var match = /^#([0-9a-fA-F]{2})?([0-9a-fA-F]{6})$/.exec(String(value === undefined || value === null ? "" : value))
  if (!match) return null
  var n = parseInt(match[2], 16)
  return {r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255,
          a: match[1] ? parseInt(match[1], 16) / 255 : 1}
}

function toHex(c) {
  function part(v) { return ("0" + Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16)).slice(-2) }
  return "#" + part(c.r) + part(c.g) + part(c.b)
}

// Hue 0..1 (0 for a grey), saturation and lightness 0..1: Qt's hslHue, hslSaturation, hslLightness.
function toHsl(c) {
  var max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b)
  var l = (max + min) / 2
  var d = max - min
  if (d === 0) return {h: 0, s: 0, l: l}
  var s = d / (1 - Math.abs(2 * l - 1))
  var h = max === c.r ? ((c.g - c.b) / d + (c.g < c.b ? 6 : 0))
        : max === c.g ? (c.b - c.r) / d + 2 : (c.r - c.g) / d + 4
  return {h: h / 6, s: s, l: l}
}

function fromHsl(h, s, l, a) {
  var q = l < 0.5 ? l * (1 + s) : l + s - l * s
  var p = 2 * l - q
  function channel(t) {
    t = (t % 1 + 1) % 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return {r: channel(h + 1 / 3), g: channel(h), b: channel(h - 1 / 3), a: a}
}

function linearChannel(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
function luminance(c) { return 0.2126 * linearChannel(c.r) + 0.7152 * linearChannel(c.g) + 0.0722 * linearChannel(c.b) }
function contrast(first, second) {
  var a = luminance(first), b = luminance(second)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
function colorDistance(first, second) {
  return Math.hypot(first.r - second.r, first.g - second.g, first.b - second.b)
}

// The preferred colour if it reads on `background` (contrast 3) and stays 0.28 from every
// exclusion; else the first of the fixed choices that does; else the best-scoring one.
function selectAccent(preferred, exclusions, background) {
  var choices = [preferred, {r: 0.25, g: 0.65, b: 0.84, a: 1}, {r: 0.67, g: 0.40, b: 0.81, a: 1},
                 {r: 0.91, g: 0.63, b: 0.24, a: 1}, {r: 0.13, g: 0.45, b: 0.52, a: 1},
                 {r: 0.39, g: 0.23, b: 0.52, a: 1}]
  var best = choices[0]
  var bestScore = -1
  for (var index = 0; index < choices.length; index++) {
    var candidate = choices[index]
    var readability = contrast(candidate, background)
    var separation = 2
    for (var other = 0; other < exclusions.length; other++)
      separation = Math.min(separation, colorDistance(candidate, exclusions[other]))
    if (candidate.a >= 0.9 && readability >= 3 && separation >= 0.28) return candidate
    var score = Math.min(candidate.a / 0.9, readability / 3, separation / 0.28)
    if (score > bestScore) { best = candidate; bestScore = score }
  }
  return best
}

// theme: {polkitAccent, background, sshOverride ([ssh-askpass] accent, or empty),
// approvalPreferred ([remote-privilege] accent, default #e6a23c)}.
// The ssh login's wish: its override, else the polkit accent's opposite hue (grey themes: #3fa7d6).
function preferredSshAccent(theme) {
  var override = parseColor(theme.sshOverride)
  if (override) return override
  var a = parseColor(theme.polkitAccent)
  var hsl = toHsl(a)
  if (hsl.s < 0.2) return parseColor("#3fa7d6")
  return fromHsl((hsl.h + 0.5) % 1, Math.min(hsl.s, 0.85), Math.min(Math.max(hsl.l, 0.58), 0.72), 1)
}

function sshAccent(theme) {
  return selectAccent(preferredSshAccent(theme), [parseColor(theme.polkitAccent)], parseColor(theme.background))
}

function approvalAccent(theme) {
  var polkit = parseColor(theme.polkitAccent)
  var preferred = parseColor(theme.approvalPreferred) || parseColor("#e6a23c")
  return selectAccent(preferred, [polkit, sshAccent(theme)], parseColor(theme.background))
}

// The accent a look asks for, or null for no look (the caller keeps its own accent).
function accentFor(look, theme) {
  if (!parseColor(theme.polkitAccent) || !parseColor(theme.background)) return null
  if (look === "ssh-login") return sshAccent(theme)
  if (look === "remote-approval") return approvalAccent(theme)
  return null
}

if (typeof module !== "undefined" && module.exports) {
  module.exports.parseColor = parseColor
  module.exports.toHex = toHex
  module.exports.toHsl = toHsl
  module.exports.contrast = contrast
  module.exports.colorDistance = colorDistance
  module.exports.selectAccent = selectAccent
  module.exports.preferredSshAccent = preferredSshAccent
  module.exports.sshAccent = sshAccent
  module.exports.approvalAccent = approvalAccent
  module.exports.accentFor = accentFor
}
