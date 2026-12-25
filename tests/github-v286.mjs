// v286 guard: github-native Android settings, review-v285 fix round.
// v296 (review-v295 S05+U02): mono CJK fixed in Java, registry now
// zero-tolerance; group/page taint model covers functional/wrapper
// alias carriers, conditional reassignment, page-container inset,
// transform family, AlignmentSpan, and unbounded helper expansion.
// Inputs include the overview generator and docs, not just Java/tokens:
// a fictional-account or group-order regression in the figures is a
// guard failure, not a review-only catch. Mutations below re-run the
// review's probe classes (rainbow kind tiles, second login entry via
// performClick, unicode glyphs, inline hand paths, bare text sizes,
// glyph recolour, duplicate row icons, raw px padding, deleted
// re-entry/ime/back-a11y guards, synced token drift) and must all go
// red; true fixes (dead alias/icon removal, comment mentions, kind
// synonym renames) must stay green.
//
// S02 (review-v292-settings): the old bad forms must stay red, under
// the dual-layer rule. Apple layer = classification only (row
// taxonomy, left-label/right-value grid, named references, a11y
// roles such as the Switch className, centred alert/sheet/toast).
// GitHub-native layer = visual form (full-bleed groups, no group
// cards, blue self-drawn switch, no system widget, no self-blur).
// So the bans below are scoped: Gravity.CENTER is red in a settings
// row but green in an alert; getChildAt is red writing state but
// green in mergeRow's a11y traversal; the Switch a11y role is green
// while a system Switch widget is red.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const EXPECTED_CONSTANTS = {"T_ABOUT_TEXT_PAD_V":12,"T_ABOUT_TEXT_TOP":8,"T_ACCOUNT_GAP":16,"T_ACCOUNT_ROW_HEIGHT":76,"T_ACCOUNT_SUB_LEADING":18,"T_ACCOUNT_SUB_SP":13.5,"T_ACCOUNT_SUB_TOP":2,"T_ALERT_BUTTON_HEIGHT":52,"T_ALERT_BUTTON_PAD":12,"T_ALERT_MAX_WIDTH":320,"T_ALERT_MESSAGE_MAX_HEIGHT_PCT":45,"T_ALERT_PAD":20,"T_ALERT_RADIUS":16,"T_ALERT_SCREEN_MARGIN":32,"T_ALERT_TITLE_BOTTOM":4,"T_AVATAR":48,"T_AVATAR_GLYPH":24,"T_BACK_GLYPH":24,"T_BACK_HIT":44,"T_BRAND_GLYPH_SP":22,"T_BRAND_ICON":64,"T_BRAND_ICON_RADIUS":14,"T_BRAND_WORDMARK_SP":22,"T_CHECK_SIZE":20,"T_CHEVRON_SIZE":16,"T_CONTENT_MAX_WIDTH":560,"T_CURVE_EXPONENT_X100":400,"T_CONTROL_FONT_CAP_PCT":135,"T_EMPTY_DETAIL_BOTTOM":20,"T_EMPTY_DETAIL_TOP":8,"T_EMPTY_ICON":56,"T_EMPTY_ICON_BOTTOM":12,"T_EMPTY_ICON_RADIUS":12,"T_EMPTY_PAD":24,"T_FIELD_INPUT_PAD_V":4,"T_FIELD_MIN_HEIGHT":44,"T_FIELD_PAD_V":8,"T_FIELD_TEXT_SP":14,"T_FIRST_GROUP_TOP":16,"T_FOOTER_TOP":8,"T_FOOTNOTE_LEADING":18,"T_FOOTNOTE_SP":13,"T_GROUP_HEADER_LEADING":20,"T_GROUP_HEADER_SP":14,"T_GROUP_HEADER_TO_ROW":12,"T_GROUP_TOP":24,"T_HAIRLINE_PX":1,"T_HEADLINE17_LEADING":22,"T_HEADLINE17_SP":17,"T_HERO_BOTTOM":4,"T_HERO_NAME_BOTTOM":4,"T_HERO_NAME_TOP":12,"T_HERO_TOP":20,"T_ICON_GLYPH":19,"T_ICON_TILE":32,"T_ICON_TILE_RADIUS":7,"T_ICON_TITLE_GAP":16,"T_KNOB_ELEVATION":2,"T_LABEL_X":64,"T_LEGAL_PAD_H":16,"T_LEGAL_TOP":24,"T_OVERLAY_ENTER_DP":24,"T_PAGE_BOTTOM_PAD":40,"T_PAGE_MARGIN":16,"T_PRIMARY_BUTTON_HEIGHT":52,"T_PRIMARY_BUTTON_RADIUS":14,"T_PRIMARY_PAD_H":20,"T_PRIMARY_PAD_V":12,"T_ROW_HEIGHT":56,"T_ROW_LEADING":22,"T_ROW_PAD_V":12,"T_ROW_SP":16,"T_SCRIM_ALPHA":89,"T_SEGMENTED_HEIGHT":48,"T_SEGMENTED_INSET":2,"T_SEGMENTED_LEADING":20,"T_SEGMENTED_RADIUS_INNER":8,"T_SEGMENTED_RADIUS_OUTER":10,"T_SEGMENTED_TEXT_SP":14,"T_SEGMENTED_WIDTH":168,"T_SEGMENT_PAD_H":4,"T_SEG_STACK_FONT_SCALE_PCT":130,"T_SELECTED_ELEVATION":1,"T_SHEET_CANCEL_TOP":8,"T_SHEET_ELEVATION":8,"T_SHEET_GRABBER_H":5,"T_SHEET_GRABBER_TOP":8,"T_SHEET_GRABBER_W":36,"T_SHEET_MAX_HEIGHT_PCT":62,"T_SHEET_RADIUS":20,"T_SHEET_ROW_HEIGHT":56,"T_SHEET_TITLE_BOTTOM":8,"T_SHEET_TITLE_TOP":12,"T_STACK_FONT_SCALE_PCT":160,"T_SWITCH_H":32,"T_SWITCH_INSET":2,"T_SWITCH_KNOB":28,"T_SWITCH_W":52,"T_TITLE_LEADING":28,"T_TITLE_SP":22,"T_TITLE_VALUE_GAP":8,"T_TOAST_BOTTOM":40,"T_TOAST_HEIGHT":44,"T_TOAST_MARGIN_H":24,"T_TOAST_PAD_H":16,"T_TOAST_PAD_V":8,"T_TOP_BAR_HEIGHT":52,"T_VALUE_CHEVRON_GAP":8,"T_VALUE_LEADING":20,"T_VALUE_SP":14,"T_WIDE_BREAKPOINT":600};
const EXPECTED_COLORS = {"brandGradient":["#0265FF","#2B1ED7","#9144CE"],"dark":{"accentFill":"#1F6FEB","accentFillPressed":"#1158C7","accentText":"#4493F8","bg":"#0D1117","danger":"#F85149","fill":"#2A313A","glyph":"#9198A1","hairline":"#30363D","knob":"#FFFFFF","label":"#F0F6FC","pressed":"#3A424D","secondary":"#9198A1","segmentedSelected":"#484F58","surface":"#161B22","switchOff":"#484F58","switchOn":"#1F6FEB","tertiary":"#656C76","tile":"#2A313A"},"light":{"accentFill":"#0969DA","accentFillPressed":"#005BB5","accentText":"#0969DA","bg":"#FFFFFF","danger":"#D1242F","fill":"#DDE3EA","glyph":"#59636E","hairline":"#D8DEE4","knob":"#FFFFFF","label":"#1F2328","pressed":"#CDD6E0","secondary":"#59636E","segmentedSelected":"#FFFFFF","surface":"#FFFFFF","switchOff":"#BCC6D1","switchOn":"#0969DA","tertiary":"#8C959F","tile":"#DDE3EA"}};
// Octicons paths not present in site/app.js ICONS (sha256[:16]).
// Official filenames registered in design/octicons-registry-v286.md
// (@primer/octicons build/svg/<name>-16.svg, incl. cache-16.svg).
const EXTRA_ICON_HASHES = new Set([
  "c33a5e64897f072a", // heart
  "a27013c95332e963", // moon
  "a9ac6fe8a4e32f3b", // database
  "e97405752382af0d", // flame
  "fb7b7d9c16019e85", // megaphone
  "c04ed5a1d3abdd83", // zap
  "39551d37908bc45f", // rocket
  "f260a4e5a8454105", // people
  "c9d83d86b01099a2", // tools
  "8e7e43ca81730056", // terminal
  "e397a044599a79b9", // fileCode
  "de02290529660c02", // cpu
  "3c8b225e2be716d6", // blocked
  "24a052693456c06e", // trash
  "279579a4374fea5b", // cache
]);
// Kind-name synonyms: renaming a kind to a synonym is a true fix, not a
// regression; row-icon uniqueness is judged on the canonical name.
const KIND_SYNONYMS = {
  globe: "translate", list: "detail", sparkle: "compass",
  appearance: "moon", grid: "detail", help: "book",
  ban: "blocked", minusCircle: "close", autoTranslate: "comment",
};
const canon = (k) => KIND_SYNONYMS[k] || k;

// T02 (review-v293 §3): delivered overview PNG freshness registry.
// Content hashes only (no mtime: clone/checkout rewrites mtimes).
// The guard enforces this when the inputs it was handed are the
// files on disk (the real guards.mjs run); synthetic mutation
// inputs skip it, and mutation cases inject docs.freshnessProbe
// instead. Figure-affecting inputs are hashed whole (Java,
// generator, tokens) or by the slice the figures actually read
// (manifest/app-version version fields, app.js CHANNEL_IDS), so
// unrelated site edits do not false-red this guard. Any such
// input edit or figure change without re-registering is red, as
// is a missing figure. Re-register after regenerating:
//   python3 design/android-v293-settings-overview.py
//   sha256sum android/src/win/songsong/gitgit/SettingsActivity.java \
//     design/android-v293-settings-overview.py \
//     design/github-native-tokens-v286.json \
//     screenshots/android-v293-settings-overview-*.png \
//     screenshots/android-v294-fontscale-evidence.png
//   (slice hashes: sha256 of the joined fields named in the
//   keys below; the guard's fail message names the drifted key)
// then paste the hashes below (same keys/order).
const OVERVIEW_FRESHNESS = {
  inputs: {
    "android/src/win/songsong/gitgit/SettingsActivity.java": "2cdb172c67b53a24f362b3a18f4054dac6944136b6fbf9d1e85a4b3469664b65",
    "design/android-v293-settings-overview.py": "2cba4717935b8f947b7bb03c161da7ea173728c87d6846b2d0b66ff0c81dab0c",
    "design/github-native-tokens-v286.json": "cc3804c54e292ac1417637a213284ce16d9716d6f9e4aa52e7ec147f90756966",
    "android/AndroidManifest.xml#versionCode|versionName": "2908d4ec5c336fb34fe202b497a9ce6a049fbf122ed45bf5d13afa260499e4d7",
    "site/app-version.json#versionName|versionCode|apk": "db85d5b5b6c5f631960c1b4181bd8de9e879bed2e102bcd0408f330fcae2d675",
    "site/app.js#CHANNEL_IDS|CORE_CHANNEL_IDS": "b9220898f74a8afa409e858db47d3e7f25db27e6bf195dd18c808fbad9e1c2c4",
  },
  figures: {
    "screenshots/android-v293-settings-overview-1.png": "e48f9cab4d7052660a1944f929387b985c957f9578e4faac8bfbb64a606a0c61",
    "screenshots/android-v293-settings-overview-2.png": "2c54e748b7eeabae40d367ec5c9fc5da59448ed41a2d06348b864eab0e607de9",
    "screenshots/android-v293-settings-overview-3.png": "f4612219e192510acf6bd048a2c1141dfb8ae3cab8380fbc7e88ddbcce771cc5",
    "screenshots/android-v293-settings-overview-4.png": "3baa528f8fba2a741fd5a58d1da0149a499d46aa85369c1bf38f2d8814d966ff",
    "screenshots/android-v293-settings-overview-5.png": "38985a79306f6e5c84e572d75ad6ef133ee625cf5c3f5f27843d4e554d27dd83",
    "screenshots/android-v293-settings-overview-6.png": "f9a34d6b4fa431d46cec10c1e6db305abf98a01d814b8329deb8cf298a2f81a3",
    "screenshots/android-v293-settings-overview-7.png": "57b28721179d35ff40e6484bd6573b8b9409ad0d28de2c9ce5a23ead6549d78c",
    "screenshots/android-v293-settings-overview-8.png": "7a7378595753a302f23a9e5c9dbabfdb86064266e83e776ee9cca626d570cc9d",
    "screenshots/android-v294-fontscale-evidence.png": "3f1b6e3e21c1aecb841295c136af405034217e97810a9fd1808cc3de1dcfeff8",
  },
};

// v302 (review-v301 P2): one Java lexer for comment stripping
// and literal blanking. The old stripComments only removed
// whole-line // comments (a line-tail comment naming a banned
// form false-red) and blankStrings did not know char literals
// ('"' flipped quote pairing for the whole file, fail-closed
// but every guard red with an unrelated message). Both passes
// now walk the source once, honouring string / char / text-
// block literals (comment markers inside a literal are text,
// quotes inside a comment are comment), and both preserve
// length and newlines so indices stay aligned between the
// stripped source and its blanked form.
function literalEnd(src, i) {
  if (src.startsWith('"""', i)) {
    const end = src.indexOf('"""', i + 3);
    return end < 0 ? src.length : end + 3;
  }
  const q = src[i];
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === "\\") j++;
    else if (src[j] === q) return j + 1;
    else if (src[j] === "\n") return j;
  }
  return src.length;
}
function stripComments(src) {
  const out = src.split("");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") { i = literalEnd(src, i) - 1; continue; }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") out[i++] = " ";
      i--;
    } else if (c === "/" && src[i + 1] === "*") {
      let j = src.indexOf("*/", i + 2);
      j = j < 0 ? src.length : j + 2;
      for (; i < j; i++) if (src[i] !== "\n") out[i] = " ";
      i--;
    }
  }
  return out.join("");
}
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const count = (src, re) => (src.match(re) || []).length;
// Body of the first method matching `sig`, brace-matched with string
// and char literals skipped (comments are already stripped).
function methodBody(src, sig) {
  const m = src.match(sig);
  if (!m) return "";
  let i = src.indexOf("{", m.index);
  if (i < 0) return "";
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === '"' || ch === "'") {
      j = literalEnd(src, j) - 1;
    } else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return src.slice(i, j + 1);
  }
  return "";
}

// U01 (review-v294 §1): alignment is a whitelist, not a denylist of
// spellings. Inside a settings scope (row constructors, group
// header/footer/text factory, renderSettings itself, and private
// helpers they call) a gravity expression may only combine the
// left/vertical-axis symbolic tokens. Numeric gravity (17, 16|1), a
// gravity variable, CENTER/CENTER_HORIZONTAL in any combination or
// position, LayoutParams.gravity and setTextAlignment centring are
// all red by construction, whatever receiver alias spells them.
// Centred alert/sheet/toast/empty-state/segmented/about-hero live
// in other methods and are never scanned (see exclusion set below).
const GRAVITY_OK = /^(?:Gravity\.)?(?:START|END|TOP|BOTTOM|CENTER_VERTICAL)$/;
const gravityArgOk = (arg) => arg.split("|").every((tok) =>
  GRAVITY_OK.test(tok.trim().replace(/^\(+|\)+$/g, "").trim()));
// Blank string / char / text-block literal contents (v302:
// char literals included, so '"' no longer flips pairing),
// preserving delimiters, length and newlines.
const blankStrings = (src) => {
  const out = src.split("");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c !== '"' && c !== "'") continue;
    const end = literalEnd(src, i);
    const open = src.startsWith('"""', i) ? 3 : 1;
    const close = end > i + open &&
      src.slice(end - open, end) === (open === 3 ? '"""' : c)
      ? open : 0;
    for (let j = i + open; j < end - close; j++)
      if (src[j] !== "\n") out[j] = " ";
    i = end - 1;
  }
  return out.join("");
};
function callArg(src, openIdx) {
  let depth = 0;
  for (let j = openIdx; j < src.length; j++) {
    const ch = src[j];
    if (ch === '"' || ch === "'") {
      j = literalEnd(src, j) - 1;
    } else if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0)
      return src.slice(openIdx + 1, j);
  }
  return "";
}
function gravityCalls(body) {
  const out = [];
  for (const m of body.matchAll(/\b(\w+)\.setGravity\s*\(/g))
    out.push({ recv: m[1],
      arg: callArg(body, m.index + m[0].length - 1) });
  return out;
}
const hasGravity = (body, recv, token) => gravityCalls(body).some(
  (c) => c.recv === recv && gravityArgOk(c.arg) &&
    new RegExp(`\\b${token}\\b`).test(c.arg));
function scanAlignment(body, where, fail) {
  const clean = blankStrings(body);
  if (/\bCENTER(?![_A-Z])|\bCENTER_HORIZONTAL\b/.test(clean))
    fail(`settings ${where} centred (group/row/account stay LEFT)`);
  // v298 E1: END is receiver-classified, not a blanket whitelist
  // token. The only right-aligned text on this page is the row
  // value (label LEFT / value RIGHT grid), identified by its
  // valueText() construction in the same body; a group header,
  // footer, row title, account name, helper parameter or field
  // lambda receiver taking END is right-aligned by another
  // spelling and red, cast receivers included. LayoutParams
  // gravity has no END home at all in a settings scope.
  const valueReceivers = new Set([...clean.matchAll(
    /\b(\w+)\s*=\s*[^;]*?\bvalueText\s*\(/g)].map((m) => m[1]));
  // v299 E-N3: END is a placement classification, not just a
  // construction one. The registered value slot is receiver v
  // in navRow/valueRow, placed single-argument into the row
  // grid (r.addView(v) / col.addView(v) in the stacked form).
  // A valueText() built elsewhere and added full-width to the
  // page column is a right-aligned title by another spelling;
  // construction sites are pinned whole-file below as well.
  const placedValue = new Set();
  for (const m of clean.matchAll(/\b(r|col)\.addView\s*\(/g)) {
    const args = splitTop(callArg(clean, m.index + m[0].length - 1));
    if (args.length === 1 && valueReceivers.has(args[0].trim()))
      placedValue.add(args[0].trim());
  }
  for (const m of clean.matchAll(/\.setGravity\s*\(/g)) {
    const arg = callArg(clean, m.index + m[0].length - 1);
    const recv = receiverBefore(clean, m.index);
    if (!gravityArgOk(arg))
      fail(`settings ${where} centred/non-symbolic gravity: ` +
           `${recv}.setGravity(${arg.trim()})`);
    if (/\bEND\b/.test(arg) &&
        !(recv === "v" && placedValue.has(recv)))
      fail(`settings ${where} right-aligned gravity on ${recv} ` +
           `(END is the placed row value slot only, ` +
           `group/row/account stay LEFT)`);
  }
  for (const m of clean.matchAll(/\.gravity\s*=\s*([^;]+);/g))
    if (!gravityArgOk(m[1]) || /\bEND\b/.test(m[1]))
      fail(`settings ${where} centred/non-symbolic LayoutParams ` +
           `gravity: ${m[1].trim()}`);
  for (const m of clean.matchAll(/\b(\w+)\.setTextAlignment\s*\(/g)) {
    const arg = callArg(clean, m.index + m[0].length - 1).trim();
    if (!/^(?:View\.)?TEXT_ALIGNMENT_(?:TEXT_START|VIEW_START|INHERIT)$/
        .test(arg))
      fail(`settings ${where} centred textAlignment: ${arg}`);
  }
  // U02 E: paragraph alignment is the same classification as
  // gravity. AlignmentSpan / Layout.Alignment may only spell
  // ALIGN_NORMAL (left in LTR); ALIGN_CENTER / ALIGN_OPPOSITE and
  // a variable alignment are red by whitelist, like gravity.
  if (/\bALIGN_(?:CENTER|OPPOSITE)\b/.test(clean))
    fail(`settings ${where} centred paragraph alignment ` +
         `(AlignmentSpan/Layout.Alignment stay LEFT)`);
  for (const m of clean.matchAll(
      /AlignmentSpan\.Standard\s*\(|\.setAlignment\s*\(/g)) {
    const arg = callArg(clean, m.index + m[0].length - 1).trim();
    if (!/^(?:android\.text\.)?(?:Layout\.)?Alignment\.ALIGN_NORMAL$/
        .test(arg) && arg !== "ALIGN_NORMAL")
      fail(`settings ${where} non-left paragraph alignment: ${arg}`);
  }
  // U03 E2: spans are a whitelist, not a denylist of the
  // horizontal-displacement spellings. The only registered span
  // in a settings scope is AlignmentSpan.Standard(ALIGN_NORMAL)
  // inline at the setSpan call; LeadingMarginSpan paragraph
  // indent, QuoteSpan/BulletSpan/TabStopSpan, TypefaceSpan font
  // smuggling, any other *Span type, and a span handed in as a
  // variable/helper result are all red by construction. A future
  // legitimate span type registers here explicitly.
  for (const m of clean.matchAll(/\b([A-Z]\w*Span)\b/g))
    if (m[1] !== "AlignmentSpan")
      fail(`settings ${where} unregistered span ${m[1]} ` +
           `(only AlignmentSpan ALIGN_NORMAL is registered)`);
  for (const m of clean.matchAll(/\.setSpan\s*\(/g)) {
    const arg = splitTop(callArg(clean, m.index + m[0].length - 1))[0]
      .trim();
    if (!/^new\s+(?:[\w.]+\.)?AlignmentSpan\.Standard\s*\(/.test(arg))
      fail(`settings ${where} unregistered setSpan argument: ${arg}`);
  }
  // U03 E3: START is only left while the direction stays LTR.
  // setLayoutDirection(RTL) flips every START in the subtree to
  // the right edge and setTextDirection(RTL) flips the paragraph;
  // both are whitelist-literal only (LTR/INHERIT), a variable
  // direction is red like a variable gravity.
  for (const m of clean.matchAll(/\.setLayoutDirection\s*\(/g)) {
    const arg = callArg(clean, m.index + m[0].length - 1).trim();
    if (!/^(?:android\.view\.)?(?:View\.)?LAYOUT_DIRECTION_(?:LTR|INHERIT)$/
        .test(arg))
      fail(`settings ${where} non-LTR layoutDirection: ${arg}`);
  }
  for (const m of clean.matchAll(/\.setTextDirection\s*\(/g)) {
    const arg = callArg(clean, m.index + m[0].length - 1).trim();
    if (!/^(?:android\.view\.)?(?:View\.)?TEXT_DIRECTION_(?:LTR|INHERIT)$/
        .test(arg))
      fail(`settings ${where} non-LTR textDirection: ${arg}`);
  }
}
// Private helpers called from an alignment scope inherit the scope
// (a centred-header helper cannot launder the ban), except the
// legitimately centred categories and page assembly, which are a
// different classification and stay green.
const ALIGN_EXCLUDE = new Set(["showAlert", "showCheckSheet", "toast",
  "emptyState", "segmented", "build", "render", "renderAbout",
  "onCreate", "cappedScroll"]);
// U02 F: no depth cap. The scope is every private method
// reachable from the roots (bare calls and method references),
// minus the centred categories above; a helper chain of any
// length inherits the whitelist. Bodies are parsed once per
// check (all overloads of a name are scanned).
function privateMethodBodies(java) {
  const clean = blankStrings(java);
  const map = new Map();
  for (const m of clean.matchAll(
      /private\s+(?:static\s+)?[\w<>\[\].]+\s+(\w+)\s*\(/g)) {
    const body = methodBody(java.slice(m.index),
      new RegExp(`private\\s+(?:static\\s+)?[\\w<>\\[\\].]+\\s+${m[1]}\\s*\\(`));
    if (!body) continue;
    if (!map.has(m[1])) map.set(m[1], []);
    if (!map.get(m[1]).includes(body)) map.get(m[1]).push(body);
  }
  return map;
}
function scanAlignmentScopes(java, roots, fail) {
  const bodies = privateMethodBodies(java);
  const seen = new Set();
  const queue = Object.entries(roots);
  while (queue.length) {
    const [name, body] = queue.shift();
    if (!body) fail(`alignment scope missing: ${name}`);
    if (seen.has(name)) continue;
    seen.add(name);
    scanAlignment(body, name, fail);
    const clean = blankStrings(body);
    const callees = new Set();
    for (const m of clean.matchAll(/(?<![\w.])(\w+)\s*\(/g))
      callees.add(m[1]);
    for (const m of clean.matchAll(/::\s*(\w+)/g)) callees.add(m[1]);
    for (const callee of callees) {
      if (seen.has(callee) || ALIGN_EXCLUDE.has(callee)) continue;
      for (const calleeBody of bodies.get(callee) || [])
        queue.push([callee, calleeBody]);
    }
  }
}
// U03 F: the reachable-private-method set is not the whole
// helper surface. A nested static class / enum / interface
// default method / nested constructor / local class / top-level
// second type / package-private or public outer helper can all
// centre a settings view while never entering that set. So the
// alignment whitelist is also file-level: every depth-1 member
// body of SettingsActivity (any modifier), every other named
// type body wherever it is declared (nested, local, top-level),
// every anonymous-class body, and every class-level block
// (static/instance initializer, field lambda/anonymous/array)
// is scanned, except the single registered definition of each
// legitimately centred category. An overload of a centred
// category under any modifier breaks its definition count and
// is red, so a trusted name cannot launder a centred helper.
// The registered nested types (ContinuousDrawable /
// SquircleLayout / IconView) carry no alignment form and need
// no exemption; a future centred nested type registers here.
const FILE_ALIGN_EXCLUDE = new Set([...ALIGN_EXCLUDE, "primaryButton"]);
function braceBlock(clean, openIdx) {
  let depth = 0;
  for (let j = openIdx; j < clean.length; j++) {
    const ch = clean[j];
    if (ch === "'") {
      j++;
      while (j < clean.length && clean[j] !== "'") {
        if (clean[j] === "\\") j++;
        j++;
      }
    } else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0)
      return [clean.slice(openIdx, j + 1), j];
  }
  return ["", clean.length];
}
function memberMethodName(header) {
  let h = header.replace(/^[\s;]+/, "");
  for (;;) {
    const a = h.match(/^@[\w.]+/);
    if (!a) break;
    h = h.slice(a[0].length).trimStart();
    if (h.startsWith("(")) {
      let d = 0, j = 0;
      for (; j < h.length; j++) {
        if (h[j] === "(") d++;
        else if (h[j] === ")" && --d === 0) break;
      }
      h = h.slice(j + 1).trimStart();
    }
  }
  if (/\b(?:class|enum|interface|record)\s+\w+/.test(h)) return null;
  const paren = h.indexOf("(");
  if (paren < 0) return null;
  const before = h.slice(0, paren).trimEnd();
  if (before.includes("=")) return null;
  const m = before.match(/(\w+)$/);
  if (!m) return null;
  const name = m[1];
  if (["if", "for", "while", "switch", "catch", "synchronized",
       "new", "return", "throw"].includes(name)) return null;
  const pre = before.slice(0, before.length - name.length).trim();
  if (!pre && name !== "SettingsActivity") return null;
  if (/[+\-*\/%&|!?:]/.test(pre.replace(/<[^>]*>/g, ""))) return null;
  return name;
}
function scanAlignmentFile(java, fail) {
  const clean = blankStrings(java);
  let primary = null;
  for (const m of clean.matchAll(
      /\b(?:class|enum|interface|record)\s+(\w+)/g)) {
    // Body brace: first { outside annotation/record parens, so
    // an annotation array value cannot pose as the type body.
    let open = -1, paren = 0;
    for (let j = m.index; j < clean.length; j++) {
      if (clean[j] === "(") paren++;
      else if (clean[j] === ")") paren--;
      else if (clean[j] === "{" && paren === 0) { open = j; break; }
      else if (clean[j] === ";" && paren === 0) break;
    }
    if (open < 0) continue;
    const [body, end] = braceBlock(clean, open);
    if (m[1] === "SettingsActivity" && !primary) {
      primary = { open, end };
      continue;
    }
    scanAlignment(body, `type ${m[1]}`, fail);
  }
  for (const m of clean.matchAll(
      /\bnew\s+[\w.]+(?:\s*<[^;{}()]*>)?\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    let after = open + callArg(clean, open).length + 2;
    while (after < clean.length && /\s/.test(clean[after])) after++;
    if (clean[after] === "{")
      scanAlignment(braceBlock(clean, after)[0], "anonymous class", fail);
  }
  if (!primary) fail("alignment file scan: SettingsActivity type missing");
  const counts = {};
  let segStart = primary.open + 1;
  for (let i = segStart; i < primary.end; i++) {
    const ch = clean[i];
    if (ch === "'") {
      i++;
      while (i < primary.end && clean[i] !== "'") {
        if (clean[i] === "\\") i++;
        i++;
      }
    } else if (ch === "{") {
      const [body, end] = braceBlock(clean, i);
      const name = memberMethodName(clean.slice(segStart, i));
      if (name) {
        counts[name] = (counts[name] || 0) + 1;
        if (!FILE_ALIGN_EXCLUDE.has(name)) scanAlignment(body, name, fail);
      } else {
        scanAlignment(body, "class-level block", fail);
      }
      segStart = end + 1;
      i = end;
    } else if (ch === ";") {
      // v298 F1: a depth-1 field declaration is a member body
      // too. An expression-bodied field lambda
      // (Consumer<TextView> c = t -> t.setGravity(CENTER);) has
      // no braces, so the block scan above never saw it; scan
      // every field-initializer segment with the same whitelist
      // (method references resolve to member bodies scanned
      // above, constants carry no alignment form).
      scanAlignment(clean.slice(segStart, i + 1),
        "field initializer", fail);
      segStart = i + 1;
    }
  }
  for (const name of FILE_ALIGN_EXCLUDE)
    if ((counts[name] || 0) !== 1)
      fail(`centred-category method ${name} definitions drifted: ` +
           `${counts[name] || 0}`);
}
// Caller-side group-card ban with taint tracking (U01/U02).
// Seeds are group() assignments in the region; taint propagates
// through identity-preserving carriers (cast/Object, ternary,
// switch expression, array/collection/Map, Weak/AtomicReference,
// Optional, Supplier, for-each variable, dangerous lambda) and
// unknown calls mentioning the group. A conditional reassignment
// never clears taint (may-analysis, U02 B); only an unconditional
// reassignment to a clean value does. Page containers
// (content/scroll/root) carry a horizontal-inset ban (U02 C):
// vertical padding/scroll stays legal, horizontal padding or
// transform is the inset-grouped form one level up. The banned
// family includes the transform/clip/displacement spellings
// (U02 D): animate().translationX/scaleX, offsetLeftAndRight,
// setClipBounds, setLeft, scrollTo and kin.
// U03 D5: the transform family is complete, not the spellings
// seen so far: rotation (setRotation/X/Y, animate rotation/X/Y),
// pivot and camera distance (the rest of the View transform
// state), direction flips on the container itself (U03 E3), and
// the legacy Animation entry points. animate().alpha stays the
// one registered group animation.
// v298 C4/D: the relative animate() forms are the same transform
// family (scaleXBy/translationXBy/xBy and kin, alphaBy stays
// legal), and setAnimationMatrix is a transform entry point;
// setId on a group/page container is the findViewById alias
// seed (A1), and LayoutParams margin setters are the inset
// spelling on the params object (C2).
// v299 (review-v298 §3 root cause 3): setZ is elevation +
// translationZ in one spelling, static setAlpha / setLayerType
// paint the whole group translucent (animate alpha is the one
// registered alpha), and the divider family draws separators
// inside a group whose classification is no row separators.
// The receiver whitelist below is the systematic fix; this
// family stays for lambda/g-parameter/group() danger checks.
const GROUP_BANNED = "setBackground\\w*|setForeground|setPadding\\w*|" +
  "setElevation|setTranslationZ|setZ|setAlpha|setLayerType|" +
  "setTranslationX|setTranslationY|" +
  "setScaleX|setScaleY|setX|setY|setLayoutParams|setId|" +
  "setRotation\\w*|setPivotX|setPivotY|setCameraDistance|" +
  "setLayoutDirection|setTextDirection|startAnimation|setAnimation|" +
  "setAnimationMatrix|setMargins|setMarginStart|setMarginEnd|" +
  "setClipToOutline|setClipBounds|setClipToPadding|setClipChildren|" +
  "setOutlineProvider|setShowDividers|setDivider\\w*|" +
  "setStateListAnimator|offsetLeftAndRight|offsetTopAndBottom|" +
  "setLeft|setRight|setTop|setBottom|scrollTo|scrollBy|" +
  "setScrollX|setScrollY";
// v299 root cause 3, fail-closed receiver classification: a
// group/page container receiver may only call registered
// methods (receiver class + method name, never a wildcard).
// An unregistered method on a tainted receiver is red by
// construction, so the next View API spelling (setZ today,
// bringToFront tomorrow) needs no new denylist entry; a
// legitimate new call registers here explicitly. Banned-family
// methods are judged by the inset rules (vertical page forms
// stay legal), animate() chains by the animator set.
const RECEIVER_WHITELIST = {
  group: new Set(["addView", "animate", "post", "postDelayed",
    "setOnClickListener", "getWidth", "getHeight", "getVisibility",
    "getAlpha", "isShown", "getScrollX", "getScrollY",
    "equals", "hashCode", "toString"]),
  page: new Set(["addView", "removeView", "removeAllViews",
    "setOrientation", "setFillViewport",
    "setImportantForAccessibility", "requestApplyInsets",
    "setOnApplyWindowInsetsListener", "setBackgroundColor",
    "animate", "post", "postDelayed", "setOnClickListener",
    "getWidth", "getHeight", "getVisibility", "getAlpha",
    "isShown", "getScrollX", "getScrollY",
    "equals", "hashCode", "toString"]),
  animator: new Set(["alpha", "alphaBy", "setDuration",
    "setStartDelay", "setInterpolator", "start", "cancel",
    "withEndAction", "withStartAction"]),
};
// Window geometry has no registered home on this page; the
// window receiver may only spell its registered system-bar
// forms (root-cause 2: decorView / setLayout are page inset
// one level above the named container chain).
const WINDOW_WHITELIST = new Set(["setDecorFitsSystemWindows",
  "setStatusBarColor", "setNavigationBarColor",
  "getInsetsController"]);
// Registered view fields and their methods (root-cause 1:
// field carriers are a whitelist). root/scroll/content are
// the page fields (page whitelist); every other view-typed
// field must register here, so a stash field holding a group
// has no method it may call.
const FIELD_RECEIVER_WHITELIST = {
  topBar: new Set(["setImportantForAccessibility"]),
  barHairlineView: new Set(["getLayoutParams"]),
  backView: new Set(["getLayoutParams"]),
  navTitle: new Set(["getLayoutParams", "setGravity", "setText"]),
  updateValue: new Set(["setText"]),
  updateRow: new Set(),
  overlay: new Set(),
};
const PAGE_FIELDS = new Set(["root", "scroll", "content"]);
const ANIMATE_BANNED = "(?:translationX|translationY|translationZ|" +
  "scaleX|scaleY|x|y|z)(?:By)?|rotation\\w*|pivotX|pivotY|elevation";
// Bare calls whose return is a row/text/primitive, never the
// group itself; handing the group to any other bare helper is
// red (T03, extended to renderAbout).
const KNOWN_CALLS = new Set(["if", "for", "while", "switch", "catch",
  "synchronized", "return", "throw", "new", "assert", "group",
  "groupHeader", "groupFooter", "groupHeaderText", "navRow",
  "valueRow", "switchRow", "actionRow", "dangerRow", "rowBase",
  "segmented", "emptyState", "fieldRow", "body", "footnote",
  "valueText", "accountSub", "headline17", "pageTitle", "brand",
  "ui", "capControl", "iconTile", "switchVisual", "animateSwitch",
  "rounded", "dp", "t", "channelIcon", "channelLabel", "versionName",
  "clamp", "indexOf", "toast", "showAlert", "showCheckSheet", "put",
  "putActionOnce", "decorative", "heading", "mergeRow", "pressable",
  "a11yButton", "a11ySwitch", "a11ySegment", "checkUpdate",
  "setUpdateStatus", "renderPreservingScroll", "finishWithResult",
  "resolveLang", "resolveDark", "fontScale", "animatorOff", "sans",
  "bg", "surface", "label", "secondary", "tertiary", "hairline",
  "tile", "glyph", "fill", "pressed", "accentFill",
  "accentFillPressed", "accentText", "redText", "switchOn",
  "switchOff", "segmentedSelected", "continuousPath", "octPath",
  "build", "render", "renderAbout", "renderSettings", "goBack",
  "cappedScroll", "primaryButton", "requireNonNull"]);
const SAFE_DOTTED = new Set(["add", "addAll", "put", "accept",
  "apply", "forEach", "peek", "map", "ifPresent", "ifPresentOrElse",
  // addView is page/group assembly (wrap.addView(content, lp));
  // the inset spellings on the params object are banned above.
  "addView", "setOnClickListener", "post", "postDelayed",
  "addTextChangedListener", "equals", "contains", "remove",
  "indexOf", "of", "asList", "singleton", "singletonList",
  "singletonMap", "ofNullable", "copyOf"]);
function splitTop(s) {
  const out = [];
  let d = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ("([{".includes(ch)) d++;
    else if (")]}".includes(ch)) d--;
    else if (ch === "," && d === 0) {
      out.push(s.slice(start, i)); start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim());
}
function stripCasts(s) {
  let t = s.trim();
  for (;;) {
    t = t.replace(/^this\./, "").trim();
    const rn = t.match(/^(?:[\w.]+\.)?requireNonNull\s*\(/);
    if (rn) {
      const inner = callArg(t, rn[0].length - 1);
      if (rn[0].length + inner.length + 1 === t.length) {
        t = inner.trim(); continue;
      }
    }
    if (t.startsWith("(")) {
      let d = 0, end = -1;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === "(") d++;
        else if (t[i] === ")" && --d === 0) { end = i; break; }
      }
      if (end === t.length - 1) { t = t.slice(1, -1).trim(); continue; }
      if (end > 0 && /^[\w.<>\[\],\s]+$/.test(t.slice(1, end))) {
        t = t.slice(end + 1).trim(); continue;
      }
    }
    return t;
  }
}
// A tainted name used as a value (not as a safe-getter receiver).
function mentionsValue(s, set) {
  for (const name of set)
    if (new RegExp(`(?<![\\w])${name}\\b(?!\\s*\\.\\s*` +
        `(?:getScrollY|getScrollX|getWidth|getHeight|getText|` +
        `getVisibility|getAlpha|isShown)\\b)`).test(s))
      return name;
  return null;
}
function lambdaDanger(param, lbody) {
  if (new RegExp(`\\b${param}\\s*\\.\\s*(?:${GROUP_BANNED})\\s*\\(`)
        .test(lbody) ||
      new RegExp(`\\b${param}\\s*\\.\\s*animate\\s*\\(\\s*\\)\\s*\\.\\s*` +
        `(?:${ANIMATE_BANNED})\\s*\\(`).test(lbody) ||
      new RegExp(`\\b${param}\\s*\\.\\s*(?:getParent|getLayoutParams|` +
        `getAnimationMatrix|getMatrix)\\s*\\(`).test(lbody))
    return true;
  // v299 root causes 1+3: danger is receiver-whitelist based,
  // not a spelling list — any unregistered method on the
  // lambda parameter, or stashing the parameter into a
  // captured carrier, makes the lambda a dangerous capability
  // wherever it is stored (local, field, collection).
  for (const m of lbody.matchAll(
      new RegExp(`\\b${param}\\s*\\.\\s*(\\w+)\\s*\\(`, "g")))
    if (!RECEIVER_WHITELIST.group.has(m[1])) return true;
  return new RegExp(
    `(?<![\\w.])(?!${param}\\b)\\w+\\s*=(?![=])\\s*(?:\\(\\s*[\\w.]+\\s*\\))?\\s*${param}\\b`)
    .test(lbody);
}
function receiverBefore(src, dot) {
  let i = dot - 1;
  while (i >= 0 && /\s/.test(src[i])) i--;
  const end = i + 1;
  for (;;) {
    if (i < 0) break;
    const ch = src[i];
    if (ch === ")" || ch === "]") {
      const open = ch === ")" ? "(" : "[";
      let d = 0;
      for (; i >= 0; i--) {
        if (src[i] === ch) d++;
        else if (src[i] === open && --d === 0) { i--; break; }
      }
      while (i >= 0 && /\s/.test(src[i])) i--;
      if (i >= 0 && src[i] === ">") {
        let d2 = 0;
        for (; i >= 0; i--) {
          if (src[i] === ">") d2++;
          else if (src[i] === "<" && --d2 === 0) { i--; break; }
        }
      }
      while (i >= 0 && /[\w.$]/.test(src[i])) i--;
      if (i >= 2 && src.slice(i - 2, i + 1) === "new" &&
          !/[\w$]/.test(src[i - 3] || " ")) i -= 3;
      continue;
    }
    if (/[\w.$]/.test(ch)) {
      while (i >= 0 && /[\w.$]/.test(src[i])) i--;
      continue;
    }
    break;
  }
  return src.slice(i + 1, end).trim();
}
// v299 root cause 1: danger and taint cross member boundaries
// through fields and method references, so the guard models
// members, not just the render/build regions. memberSegments
// splits SettingsActivity into depth-1 fields/methods/blocks;
// a method whose parameter takes an unregistered call is a
// dangerous capability, and a field whose initializer is a
// dangerous lambda / method reference / anonymous carrier
// joins the field danger set checked at every accept/apply.
function memberSegments(java) {
  const clean = blankStrings(java);
  let primary = null;
  for (const m of clean.matchAll(
      /\b(?:class|enum|interface|record)\s+(\w+)/g)) {
    let open = -1, paren = 0;
    for (let j = m.index; j < clean.length; j++) {
      if (clean[j] === "(") paren++;
      else if (clean[j] === ")") paren--;
      else if (clean[j] === "{" && paren === 0) { open = j; break; }
      else if (clean[j] === ";" && paren === 0) break;
    }
    if (open < 0) continue;
    if (m[1] === "SettingsActivity") {
      primary = { open, end: braceBlock(clean, open)[1] };
      break;
    }
  }
  const segments = [];
  if (!primary) return { clean, segments };
  let segStart = primary.open + 1;
  for (let i = segStart; i < primary.end; i++) {
    const ch = clean[i];
    if (ch === "'") {
      i++;
      while (i < primary.end && clean[i] !== "'") {
        if (clean[i] === "\\") i++;
        i++;
      }
    } else if (ch === "{") {
      const [body, end] = braceBlock(clean, i);
      const header = clean.slice(segStart, i);
      const name = memberMethodName(header);
      const type = (header.match(
        /\b(?:class|enum|interface|record)\s+(\w+)/) || [])[1];
      // A field initializer with braces (lambda block, array,
      // anonymous carrier) is still a field segment: its
      // danger classification must not escape into a nameless
      // block. Consume through the terminating semicolon.
      if (!name && !type && /(?<![=!<>])=(?![=])/.test(header)) {
        let semi = clean.indexOf(";", end);
        if (semi < 0) semi = end;
        const decl = header.slice(0, header.indexOf("=")).trim();
        const fname = (decl.match(/(\w+)\s*$/) || [])[1] || null;
        const ftype = decl.slice(0, decl.length - (fname || "").length)
          .replace(/\b(?:private|public|protected|static|final|volatile|transient)\b/g, "")
          .trim();
        segments.push({ kind: "field", name: fname, type: ftype,
          header, body: clean.slice(segStart, semi + 1),
          start: segStart, end: semi + 1 });
        segStart = semi + 1;
        i = semi;
        continue;
      }
      segments.push({ kind: name ? "method" : type ? "type" : "block",
        name: name || type || null, header, body,
        start: segStart, end: end + 1 });
      segStart = end + 1;
      i = end;
    } else if (ch === ";") {
      const text = clean.slice(segStart, i + 1);
      const eq = text.indexOf("=");
      const decl = (eq >= 0 ? text.slice(0, eq) : text)
        .replace(/;\s*$/, "").trim();
      const name = (decl.match(/(\w+)\s*$/) || [])[1] || null;
      const type = decl.slice(0, decl.length - (name || "").length)
        .replace(/\b(?:private|public|protected|static|final|volatile|transient)\b/g, "")
        .trim();
      segments.push({ kind: "field", name, type, header: text,
        body: text, start: segStart, end: i + 1 });
      segStart = i + 1;
    }
  }
  return { clean, segments };
}
function memberContext(java) {
  const { clean, segments } = memberSegments(java);
  const fields = segments.filter((s) => s.kind === "field" && s.name);
  const fieldNames = new Set(fields.map((f) => f.name));
  const viewType = (t) => /(?:^|\.)(?:View|ViewGroup|LinearLayout|FrameLayout|ScrollView|TextView|EditText)$/
    .test((t || "").replace(/<[\s\S]*>/, "").replace(/\bfinal\b/g, "")
      .trim());
  const viewFields = new Set(fields.filter((f) => viewType(f.type))
    .map((f) => f.name));
  const dangerousMethods = new Set();
  for (const seg of segments) {
    if (seg.kind !== "method") continue;
    const paren = seg.header.indexOf("(");
    if (paren < 0) continue;
    const params = splitTop(callArg(seg.header, paren))
      .map((p) => {
        const name = (p.trim().match(/(\w+)\s*(?:\[\])?$/) || [])[1];
        const type = p.trim().slice(0, p.trim().length -
          (name || "").length);
        return name && viewType(type) ? name : null;
      })
      .filter(Boolean);
    if (params.some((p) => lambdaDanger(p, seg.body)))
      dangerousMethods.add(seg.name);
  }
  // A method returning a dangerous capability or a container
  // carries that classification to its call sites.
  const containerReturning = new Map();
  for (const seg of segments) {
    if (seg.kind !== "method") continue;
    for (const m of seg.body.matchAll(/\breturn\s+([^;]+);/g)) {
      const expr = m[1].trim();
      if (/^group\s*\(\s*\)$/.test(expr))
        containerReturning.set(seg.name, "group");
      else if (PAGE_FIELDS.has(expr))
        containerReturning.set(seg.name, "page");
      const arrow = expr.indexOf("->");
      if (arrow >= 0) {
        const before = expr.slice(0, arrow).trimEnd();
        const pm = before.match(/\(([^()]*)\)$/) ||
          before.match(/(\w+)$/);
        const param = pm && pm[1].split(",").pop().trim()
          .split(/\s+/).pop();
        if (param && /^[A-Za-z_]\w*$/.test(param) &&
            lambdaDanger(param, expr.slice(arrow + 2)))
          dangerousMethods.add(seg.name);
      }
      const ref = expr.match(/::\s*(\w+)\s*$/);
      if (ref && dangerousMethods.has(ref[1]))
        dangerousMethods.add(seg.name);
    }
  }
  const fieldDanger = new Set();
  for (let pass = 0; pass < 2; pass++)
    for (const f of fields) {
      if (fieldDanger.has(f.name)) continue;
      const text = f.body;
      let danger = new RegExp(
        `\\.(?:${GROUP_BANNED})\\s*\\(`).test(text) &&
        !/^\s*(?:private|public|protected|static|final|\s)*[\w.<>\[\]]+\s+\w+\s*=\s*(?:root|scroll|content)\b/
          .test(text);
      for (const m of text.matchAll(/->/g)) {
        const before = text.slice(0, m.index).trimEnd();
        const pm = before.match(/\(([^()]*)\)$/) ||
          before.match(/(\w+)$/);
        if (!pm) continue;
        const param = pm[1].split(",").pop().trim().split(/\s+/).pop();
        if (/^[A-Za-z_]\w*$/.test(param) &&
            lambdaDanger(param, text.slice(m.index + 2)))
          danger = true;
      }
      for (const m of text.matchAll(/::\s*(\w+)/g))
        if (dangerousMethods.has(m[1])) danger = true;
      for (const name of fieldDanger)
        if (new RegExp(`\\b${name}\\b`).test(text)) danger = true;
      if (danger) fieldDanger.add(f.name);
    }
  // Dangerous capability assigned into a field in any member
  // (not just the initializer) joins the field danger set.
  for (const name of fieldNames) {
    if (fieldDanger.has(name)) continue;
    const re = new RegExp(
      `(?<![\\w.])(?:this\\.)?${name}\\s*=(?![=])\\s*([^;]+);`, "g");
    for (const m of clean.matchAll(re)) {
      const rhs = m[1];
      const ref = rhs.match(/::\s*(\w+)\s*$/);
      if (ref && dangerousMethods.has(ref[1])) fieldDanger.add(name);
      const arrow = rhs.indexOf("->");
      if (arrow >= 0) {
        const before = rhs.slice(0, arrow).trimEnd();
        const pm = before.match(/\(([^()]*)\)$/) ||
          before.match(/(\w+)$/);
        const param = pm && pm[1].split(",").pop().trim()
          .split(/\s+/).pop();
        if (param && /^[A-Za-z_]\w*$/.test(param) &&
            lambdaDanger(param, rhs.slice(arrow + 2)))
          fieldDanger.add(name);
      }
    }
  }
  return { clean, segments, fieldNames, viewFields,
    dangerousMethods, fieldDanger, containerReturning };
}
function scanCrossMember(java, fail, ctx) {
  const { clean, segments } = ctx;
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const enclosing = (pos) => segments.find(
    (s) => pos >= s.start && pos < s.end) || {};
  // Root cause 2: page geometry outside the named chain.
  // decorView is the page container one level up; window
  // layout/attributes resize the page itself. Neither has a
  // registered home; getWindow() spells only system-bar forms.
  if (/\bgetDecorView\s*\(/.test(clean))
    fail("page geometry via getDecorView (named container chain only)");
  if (/\.(?:setLayout|setAttributes|getAttributes)\s*\(/.test(clean))
    fail("window geometry via setLayout/setAttributes " +
         "(no registered home)");
  for (const m of clean.matchAll(/\bgetWindow\s*\(\s*\)\s*\.\s*(\w+)\s*\(/g))
    if (!WINDOW_WHITELIST.has(m[1]))
      fail(`unregistered window method getWindow().${m[1]} ` +
           `(page geometry whitelist)`);
  const windowAliases = new Set([...clean.matchAll(
    /\b(\w+)\s*=\s*(?:\([\w.]+\)\s*)?getWindow\s*\(\s*\)/g)]
    .map((m) => m[1]));
  const setContent = [...clean.matchAll(/\bsetContentView\s*\(/g)];
  if (setContent.length !== 1 ||
      callArg(clean, setContent[0].index +
        setContent[0][0].length - 1).trim() !== "root")
    fail("setContentView must stay the one root installation");
  // contentLp geometry is pinned to its constructor ternary
  // (wide column only); width/height field writes narrow the
  // page column after construction.
  if (count(norm(clean), /FrameLayout\.LayoutParams contentLp = new FrameLayout\.LayoutParams\( widthDp >= T_WIDE_BREAKPOINT \? dp\(T_CONTENT_MAX_WIDTH\) : -1, -2\);/g) !== 1)
    fail("contentLp construction must stay the wide-column ternary");
  if (/\bcontentLp\.(?:width|height)\s*(?:\+|-)?=/.test(clean))
    fail("page container geometry on contentLp via width/height " +
         "(constructor ternary only)");
  // Root causes 1+3 whole-file: named page receivers and
  // registered view fields call only whitelisted methods;
  // an unregistered view-typed field (a stash) may call
  // nothing. Banned-family page forms keep their vertical
  // registrations (content vertical padding, scrollTo(0, y)).
  const groupSeedNames = new Set([...clean.matchAll(
    /\b(\w+)\s*=\s*group\s*\(\s*\)/g)].map((m) => m[1]));
  const pageBannedOk = (method, args) => {
    const a = splitTop(args);
    if (method === "setPadding" || method === "setPaddingRelative")
      return (a[0] || "").trim() === "0" &&
        (a[2] || "0").trim() === "0";
    if (method === "scrollTo" || method === "scrollBy")
      return (a[0] || "").trim() === "0";
    /* v306 predictive back: whole-page progress transform only --
       scale var s derived from BackEvent progress, reset 1f/0f,
       translation dir*24f*p. Constant scale/inset stays red. */
    if (method === "setScaleX")
      return ["s", "1f"].includes((a[0] || "").trim());
    if (method === "setTranslationX")
      return (a[0] || "").trim() === "0f" ||
        /^dir \* 24f \* p\b/.test((a[0] || "").trim());
    return ["setTranslationY", "setScaleY", "setTop", "setBottom",
      "offsetTopAndBottom", "setScrollY"].includes(method);
  };
  const directRe = new RegExp(`^(?:${GROUP_BANNED})$`);
  // Page-container aliases in any member (View c2 = content)
  // keep the page classification at their call sites.
  const pageAliases = new Set([...clean.matchAll(
    /\b(\w+)\s*=\s*(?:\([\w.]+\)\s*)?(?:content|scroll|root)\s*;/g)]
    .map((m) => m[1]).filter((n) => !PAGE_FIELDS.has(n)));
  for (const m of clean.matchAll(/\.(\w+)\s*\(/g)) {
    const method = m[1];
    const recv = stripCasts(receiverBefore(clean, m.index));
    const base = recv.replace(/^this\./, "");
    const args0 = callArg(clean, m.index + m[0].length - 1);
    const callRecv = base.match(/^(\w+)\s*\(/);
    if (callRecv && ctx.containerReturning.has(callRecv[1])) {
      const kind = ctx.containerReturning.get(callRecv[1]);
      const allowed = kind === "page"
        ? RECEIVER_WHITELIST.page.has(method) ||
          (directRe.test(method) && pageBannedOk(method, args0))
        : RECEIVER_WHITELIST.group.has(method);
      if (!allowed)
        fail(`${kind} container ${directRe.test(method)
          ? "horizontal inset" : "unregistered method"} on ` +
          `${callRecv[1]}() via ${method} (full-bleed only)`);
      continue;
    }
    if (callRecv && ctx.dangerousMethods.has(callRecv[1]) &&
        (method === "accept" || method === "apply") &&
        [...groupSeedNames, ...PAGE_FIELDS, "wrap", "contentLp"]
          .some((n) => new RegExp(`\\b${n}\\b`).test(args0)))
      fail(`caller-side group card/inset via dangerous ` +
           `${callRecv[1]}() (full-bleed only)`);
    if (!/^\w+$/.test(base)) continue;
    const args = callArg(clean, m.index + m[0].length - 1);
    if (windowAliases.has(base) && !WINDOW_WHITELIST.has(method))
      fail(`unregistered window method ${base}.${method} ` +
           `(page geometry whitelist)`);
    if (PAGE_FIELDS.has(base) || base === "wrap" ||
        pageAliases.has(base)) {
      if (RECEIVER_WHITELIST.page.has(method)) continue;
      if (directRe.test(method) && pageBannedOk(method, args))
        continue;
      fail(`page container ${directRe.test(method)
        ? "horizontal inset" : "unregistered method"} on ` +
        `${base} via ${method} (full-bleed only)`);
    }
    if (FIELD_RECEIVER_WHITELIST[base]) {
      if (!FIELD_RECEIVER_WHITELIST[base].has(method))
        fail(`unregistered method on field ${base} via ${method} ` +
             `(field carrier whitelist)`);
      continue;
    }
    if (ctx.fieldDanger.has(base) &&
        (method === "accept" || method === "apply") &&
        [...groupSeedNames, ...PAGE_FIELDS, "wrap", "contentLp"]
          .some((n) => new RegExp(`\\b${n}\\b`).test(args)))
      fail(`caller-side group card/inset via dangerous field ` +
           `${base} (full-bleed only)`);
    if (ctx.viewFields.has(base) && !PAGE_FIELDS.has(base))
      fail(`unregistered field carrier ${base} via ${method} ` +
           `(field carrier whitelist)`);
  }
  for (const m of clean.matchAll(
      /\b(content|scroll|root|wrap)\.animate\s*\(\s*\)\s*\.\s*(\w+)\s*\(/g)) {
    const method = m[2];
    if (RECEIVER_WHITELIST.animator.has(method)) continue;
    if (/^(?:translationY|translationYBy|scaleY|scaleYBy|y|yBy)$/
        .test(method)) continue;
    fail(`page container horizontal inset on ${m[1]} via ` +
         `animate().${method} (full-bleed only)`);
  }
  // Root cause 1: a group/page container stored in a field
  // escapes every region scan. Page fields root/scroll/content
  // are the registered carriers; any other field assigned a
  // page container, group() result or view-tree lookup is red
  // at the assignment, in any member.
  for (const name of ctx.fieldNames) {
    if (PAGE_FIELDS.has(name)) continue;
    const re = new RegExp(
      `(?<![\\w.])(?:this\\.)?${name}\\s*=(?![=])\\s*([^;]+);`, "g");
    for (const m of clean.matchAll(re)) {
      const rhs = m[1].replace(
        /\b(?:content|scroll|root|wrap)\.(?:getScrollY|getScrollX|getWidth|getHeight|getVisibility|getAlpha|isShown)\s*\(\s*\)/g,
        "0");
      if (/\b(?:content|scroll|root|wrap|contentLp)\b/.test(rhs) ||
          /\bgroup\s*\(\s*\)/.test(rhs) ||
          /\bfindView(?:ById|WithTag)\s*\(/.test(rhs))
        fail(`group/page container stored in field ${name} ` +
             `(field carriers are root/scroll/content only)`);
    }
  }
  // Root cause 4: text classification is site-registered.
  // Weight only through W_ constants (numeric sans(700) is an
  // unregistered Bold), size only at the ui/brand/capControl/
  // fieldRow sites with their registered argument, leading
  // only inside ui(), valueText only at its row/alert/toast
  // construction sites.
  if (count(clean,
      /W_REGULAR\s*=\s*400\s*,\s*W_SEMIBOLD\s*=\s*600\s*,\s*W_BOLD\s*=\s*700/g) !== 1)
    fail("weight constants must stay W_REGULAR/W_SEMIBOLD/W_BOLD");
  // v300 (review-v299 E5, root cause 4): sans() is site-
  // registered, not just argument-shaped. The one direct call
  // lives in ui() forwarding its classified weight parameter;
  // a direct sans(W_BOLD)/sans(W_REGULAR) at a row site is an
  // unregistered weight site however well-formed the constant.
  for (const m of clean.matchAll(/(?<![\w.])sans\s*\(/g)) {
    const arg = norm(callArg(clean, m.index + m[0].length - 1));
    const member = enclosing(m.index).name;
    if (!((member === "ui" && arg === "weight") ||
          (member === "sans" && arg === "int weight")))
      fail(`sans() outside registered site ${member}: ${arg} ` +
           `(weight classification lives in ui() only)`);
  }
  // v300: W_BOLD/W_SEMIBOLD references are site-registered
  // (the old count slack let one extra W_BOLD through). Bold
  // is pageTitle's alone, Semibold groupHeaderText's plus the
  // sans() fallback threshold; the declaration segment is the
  // W_REGULAR field. Any other member naming them is red.
  for (const [w, sites] of [["W_BOLD", ["W_REGULAR", "pageTitle"]],
      ["W_SEMIBOLD", ["W_REGULAR", "sans", "groupHeaderText"]]])
    for (const m of clean.matchAll(new RegExp(`\\b${w}\\b`, "g"))) {
      const member = enclosing(m.index).name;
      if (!sites.includes(member))
        fail(`${w} outside registered site ${member} ` +
             `(weight site classification)`);
    }
  const uiSites = {
    pageTitle: "T_TITLE_SP|W_BOLD|T_TITLE_LEADING",
    headline17: "T_HEADLINE17_SP|W_REGULAR|T_HEADLINE17_LEADING",
    body: "T_ROW_SP|W_REGULAR|T_ROW_LEADING",
    groupHeaderText: "T_GROUP_HEADER_SP|W_SEMIBOLD|T_GROUP_HEADER_LEADING",
    valueText: "T_VALUE_SP|W_REGULAR|T_VALUE_LEADING",
    accountSub: "T_ACCOUNT_SUB_SP|W_REGULAR|T_ACCOUNT_SUB_LEADING",
    footnote: "T_FOOTNOTE_SP|W_REGULAR|T_FOOTNOTE_LEADING",
    segmented: "T_SEGMENTED_TEXT_SP|W_REGULAR|T_SEGMENTED_LEADING",
    primaryButton: "T_ROW_SP|W_REGULAR|T_ROW_LEADING",
    showAlert: "T_ROW_SP|W_REGULAR|T_ROW_LEADING",
  };
  for (const m of clean.matchAll(/(?<![\w.])ui\s*\(/g)) {
    const args = splitTop(callArg(clean, m.index + m[0].length - 1));
    if (args.length >= 3 && norm(args[1]) !== "float sp") {
      if (!/^W_(?:REGULAR|SEMIBOLD|BOLD)$/.test(norm(args[2])))
        fail(`ui() weight must be a W_ classification: ${norm(args[2])}`);
      const member = enclosing(m.index).name;
      const tuple = [args[1], args[2], args[4]].map(norm).join("|");
      if (uiSites[member] !== tuple)
        fail(`ui() type tuple outside registered site ${member}: ` +
             `${tuple} (size/weight/leading classification)`);
    }
  }
  const textSizeSites = { ui: "sp", brand: "sp",
    capControl: "sp * cap / fs", fieldRow: "T_FIELD_TEXT_SP" };
  for (const m of clean.matchAll(/\.setTextSize\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(clean, m.index + m[0].length - 1));
    if (textSizeSites[member] !== arg)
      fail(`setTextSize outside registered site ${member}: ${arg} ` +
           `(size classification lives in ui/brand/capControl/fieldRow)`);
  }
  for (const m of clean.matchAll(/\.setLineSpacing\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(clean, m.index + m[0].length - 1));
    if (member !== "ui" ||
        arg !== "dp((leadingSp - sp) * fontScale()), 1f")
      fail(`setLineSpacing outside ui() leading: ${member}: ${arg}`);
  }
  // v300 (review-v299 D1, root cause 3): animate alpha is a
  // registered method whose terminal value was unclassified --
  // alpha(0.5f) paints the whole group translucent exactly
  // like the banned static setAlpha. Terminal-value
  // classification, every receiver spelling (animate() chain,
  // animator alias, chained setDuration): alpha ends only at
  // the registered opaque form 1, alphaBy only at 0, and the
  // one registered fade-out is the toast pill in toast().
  // Variables/expressions are unregistered forms, red.
  for (const m of clean.matchAll(/\.(alpha|alphaBy)\s*\(/g)) {
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    const num = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)[fFdD]?$/.test(arg)
      ? parseFloat(arg) : NaN;
    const member = enclosing(m.index).name;
    const fadeOut = member === "toast" &&
      /\bpill\s*\.\s*animate\s*\(\s*\)\s*$/
        .test(clean.slice(Math.max(0, m.index - 40), m.index));
    if (m[1] === "alpha" ? !(num === 1 || (num === 0 && fadeOut))
                         : num !== 0)
      fail(`animate ${m[1]} terminal value outside registered ` +
           `form in ${member}: ${arg} (alpha ends at 1, ` +
           `alphaBy at 0, toast pill fade-out registered)`);
  }
  // Property animators have no registered home (the switch
  // knob's ValueAnimator in animateSwitch is the one site);
  // ObjectAnimator.ofFloat(ver, "alpha", ...) is the D1 form
  // through a factory.
  if (/\b(?:ObjectAnimator|PropertyValuesHolder)\b/.test(clean))
    fail("property animator outside registered classification " +
         "(animateSwitch ValueAnimator only)");
  for (const m of clean.matchAll(/\bValueAnimator\b/g)) {
    const member = enclosing(m.index).name;
    const lineStart = clean.lastIndexOf("\n", m.index) + 1;
    if (member !== "animateSwitch" &&
        !/^\s*import\b/.test(clean.slice(lineStart, m.index)))
      fail(`ValueAnimator outside registered site ${member} ` +
           `(animateSwitch knob only)`);
  }
  // v300 (review-v299 E2/E3, root cause 4): text morph is a
  // fail-closed registry, not a denylist of spellings seen so
  // far. Every TextView/Paint method that reshapes glyphs,
  // case, spacing, scale, locale, features or truncation is
  // listed once with its registered form (member + argument);
  // null = no registered home on this page, red by default.
  // A bare token (method reference) is not a registered call.
  // setTextSize/setLineSpacing/setFontFeatureSettings/
  // setIncludeFontPadding/setTypeface keep their site checks
  // above/below as part of the same registry family.
  const morphSites = {
    setPaintFlags: null, setAllCaps: null, setTextScaleX: null,
    setLetterSpacing: null, setLineHeight: null,
    setFontVariationSettings: null, setTextAppearance: null,
    setTransformationMethod: null, setFilters: null,
    setTextLocale: null, setTextLocales: null,
    setShadowLayer: null, setAutoSizeTextType: null,
    setAutoSizeTextTypeWithDefaults: null,
    setAutoSizeTextTypeUniformWithConfiguration: null,
    setAutoSizeTextTypeUniformWithPresetSizes: null,
    setBreakStrategy: null, setHyphenationFrequency: null,
    setJustificationMode: null, setElegantTextHeight: null,
    setFallbackLineSpacing: null, setLineBreakWordStyle: null,
    setLineBreakStyle: null, setFirstBaselineToTopHeight: null,
    setLastBaselineToBottomHeight: null, setLines: null,
    setMinLines: null, setEms: null, setMinEms: null,
    setMaxEms: null, setCompoundDrawables: null,
    setCompoundDrawablesRelative: null,
    setCompoundDrawablesWithIntrinsicBounds: null,
    setCompoundDrawablesRelativeWithIntrinsicBounds: null,
    setCompoundDrawablePadding: null,
    setCompoundDrawableTintList: null,
    setCompoundDrawableTintMode: null, setFakeBoldText: null,
    setUnderlineText: null, setStrikeThruText: null,
    setTextSkewX: null, setLinearText: null,
    setSubpixelText: null, setLinkTextColor: null,
    setHighlightColor: null, setTextColorHighlight: null,
    setKeyListener: null, getPaint: null,
    // v302 (review-v301 N12/N13b/N14/N24): the TextView/
    // TextUtils text-presentation entrances the registry
    // missed -- auto-link mask (Linkify's TextView entrance),
    // error morph (icon + red), movement method (link
    // underline/colour), static ellipsize (bypasses the
    // setEllipsize END-only registration) -- plus the rest
    // of that API family, none with a registered home here.
    setAutoLinkMask: null, setError: null,
    setMovementMethod: null, setLinksClickable: null,
    LinkMovementMethod: null, ScrollingMovementMethod: null,
    setMarqueeRepeatLimit: null, setHorizontallyScrolling: null,
    setTextIsSelectable: null,
    setCustomSelectionActionModeCallback: null,
    setCustomInsertionActionModeCallback: null,
    ellipsize: null, commaEllipsize: null, expandTemplate: null,
    // v302 (review-v301 N18b): Unicode glyph substitution is
    // a morph carrier -- code-point offset arithmetic turns
    // a-z into mathematical bold glyphs with no typeface
    // classification. The offset carriers have no home here;
    // styled-letter literals are banned below with the other
    // glyph impersonations.
    appendCodePoint: null, toChars: null, codePoints: null,
    offsetByCodePoints: null,
    setSingleLine: (member, arg) => arg === "true",
    setEllipsize: (member, arg) =>
      arg === "android.text.TextUtils.TruncateAt.END",
    setMaxLines: (member, arg) =>
      member === "segmented" && arg === "2",
    setTextColor: (member, arg) =>
      ({ ui: "color", brand: "color",
         fieldRow: "label()" })[member] === arg,
    setHintTextColor: (member, arg) =>
      member === "fieldRow" && arg === "secondary()",
    setHint: (member, arg) =>
      member === "fieldRow" && arg === "hint",
    setInputType: (member, arg) => member === "fieldRow" &&
      arg === "InputType.TYPE_CLASS_TEXT | " +
             "InputType.TYPE_TEXT_VARIATION_PASSWORD",
    setTextAlignment: (member, arg) =>
      arg === "View.TEXT_ALIGNMENT_TEXT_START",
    setTextDirection: (member, arg) =>
      /^(?:android\.view\.)?View\.TEXT_DIRECTION_LTR$/.test(arg),
    setLayoutDirection: (member, arg) =>
      /^(?:android\.view\.)?View\.LAYOUT_DIRECTION_LTR$/
        .test(arg),
  };
  const morphRe = new RegExp(
    `\\b(${Object.keys(morphSites).sort((a, b) =>
      b.length - a.length).join("|")})\\b`, "g");
  for (const m of clean.matchAll(morphRe)) {
    const member = enclosing(m.index).name;
    const rest = clean.slice(m.index + m[1].length);
    const call = rest.match(/^\s*\(/);
    const arg = call ? norm(callArg(java,
      m.index + m[1].length + call[0].length - 1)) : null;
    const site = morphSites[m[1]];
    if (!call || !site || !site(member, arg))
      fail(`text morph via ${m[1]} outside registered site ` +
           `${member}: ${arg} (morph registry, fail-closed)`);
  }
  // Morph carriers with no registered home: paint-flag
  // constants, all-caps transformers/filters, glyph spans.
  if (/\b(?:FAKE_BOLD_TEXT_FLAG|UNDERLINE_TEXT_FLAG|STRIKE_THRU_TEXT_FLAG|AllCaps\w*|StyleSpan|TypefaceSpan|RelativeSizeSpan|AbsoluteSizeSpan|ScaleXSpan|TextAppearanceSpan|UnderlineSpan|StrikethroughSpan|SuperscriptSpan|SubscriptSpan|ForegroundColorSpan|BackgroundColorSpan)\b/
      .test(clean))
    fail("text morph carrier (paint flag / all-caps / glyph " +
         "span) with no registered classification");
  // v301 (review-v300 E1, root cause 4 carrier variant): HTML
  // is a morph carrier too -- Html.fromHtml("<b>...") renders
  // the account name Bold (pageTitle is the only Bold), and
  // <i>/<font>/<u> reshape glyphs/colour the same way, with
  // no registered home on this page. HtmlCompat is the same
  // carrier under the AndroidX name; Linkify injects
  // URLSpan underline/colour spans by the same route. Whole-
  // file token ban on the carrier names (import, fully
  // qualified, bare, method reference, nested helper alike);
  // comments are stripped and string literals blanked in
  // `clean`, so mentions there and identifiers like htmlText
  // stay green. TextUtils.htmlEncode only escapes text and
  // is not a carrier.
  if (/\b(?:Html|HtmlCompat|fromHtml|Linkify)\b/.test(clean))
    fail("text morph carrier (Html/HtmlCompat fromHtml / " +
         "Linkify) with no registered classification " +
         "(weight/colour classification lives in ui() only)");
  if (/(?<!Character)\.to(?:Upper|Lower)Case\s*\(/.test(clean))
    fail("text case morph via toUpperCase/toLowerCase " +
         "(no registered classification)");
  // v300 (review-v299 E5): setTypeface sites are registered
  // with their exact argument -- ui() sans(weight), brand()
  // serif, fieldRow monospace. Any other site or argument
  // (direct sans(W_BOLD), two-arg style form) is red.
  const typefaceSites = { ui: "sans(weight)",
    brand: 'Typeface.create("serif", Typeface.BOLD)',
    fieldRow: 'Typeface.create("monospace", Typeface.NORMAL)' };
  for (const m of clean.matchAll(/\.setTypeface\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    if (typefaceSites[member] !== arg)
      fail(`setTypeface outside registered site ${member}: ` +
           `${arg} (typeface classification lives in ` +
           `ui/brand/fieldRow)`);
  }
  for (const m of clean.matchAll(/\.setFontFeatureSettings\s*\(/g))
    if (enclosing(m.index).name !== "ui")
      fail("setFontFeatureSettings outside ui() tnum");
  for (const m of clean.matchAll(/\.setIncludeFontPadding\s*\(/g)) {
    const member = enclosing(m.index).name;
    if (!["ui", "brand"].includes(member) ||
        norm(callArg(clean, m.index + m[0].length - 1)) !== "false")
      fail(`setIncludeFontPadding outside ui/brand: ${member}`);
  }
  for (const m of clean.matchAll(
      /(?:[\w.]+\.)?Typeface\.create\s*\(/g)) {
    const args = splitTop(callArg(java, m.index + m[0].length - 1))
      .map(norm);
    const weightOk = /Typeface\.create\s*\(/.test(args[0] || "")
      ? args[1] === "weight" && args[2] === "false"
      : /^(?:Typeface\.NORMAL|Typeface\.BOLD|weight >= W_SEMIBOLD \? Typeface\.BOLD : Typeface\.NORMAL)$/
          .test(args[1] || "");
    if (!weightOk)
      fail(`Typeface.create weight outside classification: ` +
           args.join(", "));
  }
  // v303 (review-v302 §6 option 1, systematic round): the
  // remaining scope gaps were receiver/site/carrier classes,
  // not spellings. Four fail-closed classifications replace
  // per-spelling patches: (1) local text receivers -- every
  // geometry/transform/indent/background call on a text-typed
  // or text-tainted receiver is a registered site (member +
  // receiver + method + argument, exact count); (2) text
  // constructors -- pageTitle/groupHeaderText/headline17/body/
  // valueText/accountSub/footnote/brand/ui/capControl only at
  // registered call sites with registered arguments, and
  // TextView/EditText/view constructors only at registered
  // member sites (no Material textAppearance carrier);
  // (3) external carriers whole-family banned (native,
  // inflation, WebView HTML, ICU/case/format morph);
  // (4) glyph script whitelist (below, main check). Named
  // colours join the colour classification. A legitimate new
  // site registers here explicitly; that is the tradeoff.
  const tally = (actual, registry, what) => {
    for (const [k, n] of Object.entries(registry))
      if ((actual.get(k) || 0) !== n)
        fail(`${what} site drifted: ${k} x${actual.get(k) || 0} ` +
             `!= registered x${n} (site classification, fail-closed)`);
    for (const k of actual.keys())
      if (!(k in registry))
        fail(`${what} outside registered site: ${k} ` +
             `(site classification, fail-closed)`);
  };
  // (3) external carriers: no registered home on this page.
  if (/\b(?:native|loadLibrary|LayoutInflater|inflate|WebView|WebSettings|loadData|loadDataWithBaseURL|loadUrl|evaluateJavascript|addJavascriptInterface|setWebViewClient|Transliterator|CaseMap|Normalizer|BidiFormatter|StaticLayout|DynamicLayout|TextPaint|TextAppearance|obtainStyledAttributes|TypedArray|AttributeSet|AlertDialog|PopupWindow|Snackbar|BottomSheet|Runtime|ProcessBuilder|ViewPropertyAnimator|ColorDrawable|BitmapDrawable|LayerDrawable|StateListDrawable|InsetDrawable|ClipDrawable|ScaleDrawable|RotateDrawable|TransitionDrawable|RippleDrawable|VectorDrawable|AnimatedVectorDrawable|LightingColorFilter|PorterDuffColorFilter|ColorMatrixColorFilter|BlendModeColorFilter|RadialGradient|SweepGradient|addContentView|setMargins|setMarginStart|setMarginEnd|setLayerType|saveLayer)\b|\bMaterial\w*\b|\bandroid\.icu\b|\bcom\.ibm\.icu\b|\bSystem\.load\s*\(|\bR\.|\bandroid\.R\b/
      .test(clean))
    fail("external carrier in settings (native/inflate/WebView/" +
         "ICU/Material/resource carrier, no registered home)");
  if (/\b(?:Button|CheckBox|RadioButton|ImageView|ImageButton|ProgressBar|SeekBar|RatingBar|Spinner|VideoView|SurfaceView|TextureView|GLSurfaceView|CheckedTextView|TextClock|AutoCompleteTextView|MultiAutoCompleteTextView|Chronometer|DigitalClock|ToggleButton|TextSwitcher|ImageSwitcher|ViewSwitcher|ListView|GridView|RecyclerView|SearchView|DatePicker|TimePicker|CalendarView|NumberPicker|TabHost|ExpandableListView|HorizontalScrollView|Dialog|Toast|PopupMenu|ContextMenu|ActionMode|DatePickerDialog|TimePickerDialog|ProgressDialog|DialogFragment|ShapeDrawable|GradientDrawable|OvalShape|RectShape|RoundRectShape|ArcShape|PathShape|PictureDrawable|NinePatchDrawable|AnimationDrawable|LevelListDrawable|URLDecoder|URLEncoder|Charset|StandardCharsets|ByteBuffer|CharBuffer|Base64)\b/
      .test(clean))
    fail("unregistered widget carrier in settings " +
         "(self-drawn classification only)");
  for (const m of clean.matchAll(/\bgetResources\(\)\.(\w+)\s*\(/g))
    if (!["getDisplayMetrics", "getConfiguration"].includes(m[1]))
      fail(`resource carrier getResources().${m[1]} ` +
           `(no registered home)`);
  // Case/format morph carriers: Character case conversion only
  // at the octPath single-command site; format family banned
  // whole (String.format("%S") is all-caps by format string).
  if (/\b(?:Formatter|MessageFormat|printf|toTitleCase|capitalize)\b|\.format\s*\(|(?<![\w.])format\s*\(/
      .test(clean))
    fail("text case morph via format carrier " +
         "(no registered classification)");
  for (const m of clean.matchAll(
      /\bCharacter\.(\w+)\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    const ok = member === "octPath" &&
      ((m[1] === "toUpperCase" && arg === "cmd") ||
       (m[1] === "isLowerCase" && arg === "cmd") ||
       (m[1] === "isLetter" && arg === "t.charAt(0)"));
    if (!ok)
      fail(`text case/glyph morph via Character.${m[1]}(${arg}) ` +
           `outside octPath registered site ${member}`);
  }
  if (/(?<!Character)\.to(?:Upper|Lower)Case\b|::\s*to(?:Upper|Lower)Case\b/
      .test(clean))
    fail("text case morph via toUpperCase/toLowerCase " +
         "(no registered classification)");
  // Named colours / colour carriers join the semantic colour
  // classification: Color.* is parseColor(hex ledger) or the
  // scrim argb only; setBackgroundColor is bg()/hairline()/
  // scrim only; tint/filter/layer forms have no home.
  for (const m of clean.matchAll(/\bColor\.(\w+)/g))
    if (!["parseColor", "argb"].includes(m[1]))
      fail(`named colour / colour carrier Color.${m[1]} ` +
           `(semantic colour classification only)`);
  for (const m of clean.matchAll(/\bColor\.parseColor\s*\(/g)) {
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    if (!/^"#[0-9A-Fa-f]{6}"$/.test(arg))
      fail(`Color.parseColor non-ledger argument: ${arg}`);
  }
  if (/\b(?:setBackgroundTint\w*|setForegroundTint\w*|setTint\w*|setImageTint\w*|setCompoundDrawableTint\w*)\s*\(/
      .test(clean))
    fail("tint colour carrier (semantic colour classification only)");
  for (const m of clean.matchAll(/\.setBackgroundColor\s*\(/g)) {
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    if (!["bg()", "hairline()",
          "Color.argb(T_SCRIM_ALPHA, 0, 0, 0)"].includes(arg))
      fail(`setBackgroundColor outside registered form: ${arg} ` +
           `(bg/hairline/scrim only)`);
  }
  for (const m of clean.matchAll(/\.setColor\s*\(/g)) {
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    if (!["fillColor", "color", "tile()", "glyph()"].includes(arg))
      fail(`Paint setColor outside registered form: ${arg}`);
  }
  for (const m of clean.matchAll(/\.setColorFilter\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    if (member !== "ContinuousDrawable" || arg !== "cf")
      fail(`setColorFilter outside ContinuousDrawable override: ` +
           `${member}: ${arg} (layer tint has no registered home)`);
  }
  if (count(clean, /\bColorFilter\b/g) !== 1 ||
      count(clean, /\bLinearGradient\b/g) !== 2)
    fail("colour filter / gradient carrier drifted " +
         "(ContinuousDrawable registered forms only)");
  // (2) text constructor call sites, exact member+argument+count.
  const CTOR_SITES = {
    "build|pageTitle|\"about\".equals(page) ? t(\"关于\", \"About\") : t(\"设置\", \"Settings\")": 1,
    "emptyState|headline17|title, label()": 1,
    "renderSettings|headline17|login.isEmpty() ? t(\"登录 GitHub\", \"Sign in to GitHub\") : \"@\" + login, label()": 1,
    "renderAbout|headline17|t(\"像刷抖音一样刷 GitHub\", \"Scroll GitHub like a feed\"), label()": 1,
    "navRow|body|title, label()": 1,
    "valueRow|body|title, label()": 1,
    "actionRow|body|title, accentText()": 1,
    "dangerRow|body|title, redText()": 1,
    "switchRow|body|title, label()": 1,
    "showAlert|body|title, label()": 1,
    "showCheckSheet|body|title, label()": 1,
    "showCheckSheet|body|labels[i], label()": 1,
    "showCheckSheet|body|t(\"取消\", \"Cancel\"), accentText()": 1,
    "renderSettings|body|recRows[i][1], label()": 2,
    "renderAbout|body|t( \"热门、关注、资讯，刷到喜欢的项目，点开看详情、星标、复刻、评论。\\n\\n\" + \"gitgit 是独立小工具，和 GitHub 官方没关系。项目数据来自 GitHub 公开接口。\", \"Hot, Following and News. Scroll to projects you like, open details, \" + \"star, fork and comment.\\n\\n\" + \"gitgit is an independent tool, not affiliated with GitHub. \" + \"Project data comes from the public GitHub API.\"), label()": 1,
    "groupHeader|groupHeaderText|s": 1,
    "navRow|valueText|value == null ? \"\" : value, secondary()": 1,
    "valueRow|valueText|value, secondary()": 1,
    "showAlert|valueText|message, secondary()": 1,
    "toast|valueText|s, bg()": 1,
    "emptyState|accountSub|detail, secondary()": 1,
    "renderSettings|accountSub|login.isEmpty() ? t(\"星标、复刻、评论需要登录\", \"Sign in to star, fork and comment\") : t(\"星标、复刻、评论已同步\", \"Stars, forks and comments synced\"), secondary()": 1,
    "groupFooter|footnote|s, secondary()": 1,
    "fieldRow|footnote|title, secondary()": 1,
    "renderAbout|footnote|t(\"版本 \", \"Version \") + versionName(), secondary()": 1,
    "renderAbout|footnote|t(\"© gitgit · 独立开发。\\nIcons: Octicons © GitHub, Inc. — MIT License\", \"© gitgit · Indie-built.\\nIcons: Octicons © GitHub, Inc. — MIT License\"), secondary()": 1,
    "renderAbout|brand|\"git\", T_BRAND_GLYPH_SP, Color.parseColor(\"#FFFFFF\")": 1,
    "renderAbout|brand|\"gitgit\", T_BRAND_WORDMARK_SP, label()": 1,
    "pageTitle|ui|s, T_TITLE_SP, W_BOLD, label(), T_TITLE_LEADING": 1,
    "headline17|ui|s, T_HEADLINE17_SP, W_REGULAR, color, T_HEADLINE17_LEADING": 1,
    "body|ui|s, T_ROW_SP, W_REGULAR, color, T_ROW_LEADING": 1,
    "groupHeaderText|ui|s, T_GROUP_HEADER_SP, W_SEMIBOLD, secondary(), T_GROUP_HEADER_LEADING": 1,
    "valueText|ui|s, T_VALUE_SP, W_REGULAR, color, T_VALUE_LEADING": 1,
    "accountSub|ui|s, T_ACCOUNT_SUB_SP, W_REGULAR, color, T_ACCOUNT_SUB_LEADING": 1,
    "footnote|ui|s, T_FOOTNOTE_SP, W_REGULAR, color, T_FOOTNOTE_LEADING": 1,
    "segmented|ui|labels[i], T_SEGMENTED_TEXT_SP, W_REGULAR, sel ? label() : secondary(), T_SEGMENTED_LEADING": 1,
    "primaryButton|ui|s, T_ROW_SP, W_REGULAR, Color.parseColor(\"#FFFFFF\"), T_ROW_LEADING": 1,
    "showAlert|ui|buttons[i], T_ROW_SP, W_REGULAR, idx == destructiveIdx ? redText() : accentText(), T_ROW_LEADING": 1,
    "build|capControl|pageTitle(\"about\".equals(page) ? t(\"关于\", \"About\") : t(\"设置\", \"Settings\")), T_TITLE_SP": 1,
    "segmented|capControl|ui(labels[i], T_SEGMENTED_TEXT_SP, W_REGULAR, sel ? label() : secondary(), T_SEGMENTED_LEADING), T_SEGMENTED_TEXT_SP": 1,
    "primaryButton|capControl|ui(s, T_ROW_SP, W_REGULAR, Color.parseColor(\"#FFFFFF\"), T_ROW_LEADING), T_ROW_SP": 1,
    "showAlert|capControl|ui(buttons[i], T_ROW_SP, W_REGULAR, idx == destructiveIdx ? redText() : accentText(), T_ROW_LEADING), T_ROW_SP": 1,
    "showCheckSheet|capControl|body(t(\"取消\", \"Cancel\"), accentText()), T_ROW_SP": 1,
    "toast|capControl|valueText(s, bg()), T_VALUE_SP": 1,
  };
  {
    const actual = new Map();
    const names = "pageTitle|headline17|body|groupHeaderText|" +
      "valueText|accountSub|footnote|brand|ui|capControl";
    for (const m of clean.matchAll(
        new RegExp(`(?<![\\w.])(${names})\\s*\\(`, "g"))) {
      const member = enclosing(m.index).name;
      if (member === m[1]) continue; // the definition itself
      const arg = norm(callArg(java, m.index + m[0].length - 1));
      const key = `${member}|${m[1]}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    tally(actual, CTOR_SITES, "text constructor");
  }
  // View constructors: registered member+type+argument+count.
  // TextView/EditText only single-arg (this) in ui/brand/
  // fieldRow -- a defStyleRes/textAppearance form is red by
  // construction; plain View only at its hairline/gap/knob/
  // separator/grabber sites, so a spacer View is red.
  const VIEW_CTOR_SITES = {
    "ui|TextView|this": 1, "brand|TextView|this": 1,
    "cappedScroll|ScrollView|this": 1,
    "build|FrameLayout|this": 3, "build|ScrollView|this": 1,
    "build|LinearLayout|this": 1, "build|View|this": 1,
    "build|IconView|\"back\", label(), true": 1,
    "iconTile|IconView|kind": 1,
    "groupHeader|View|this": 1, "group|LinearLayout|this": 1,
    "rowBase|LinearLayout|this": 1, "rowBase|View|this": 1,
    "navRow|LinearLayout|this": 1,
    "navRow|IconView|\"chevron\", secondary(), true": 1,
    "valueRow|LinearLayout|this": 1,
    "switchVisual|FrameLayout|this": 1,
    "switchVisual|View|this": 1,
    "segmented|LinearLayout|this": 1,
    "fieldRow|LinearLayout|this": 1, "fieldRow|EditText|this": 1,
    "emptyState|LinearLayout|this": 1,
    "emptyState|IconView|\"search\", glyph(), true": 1,
    "scrim|FrameLayout|this": 1,
    "showAlert|SquircleLayout|T_ALERT_RADIUS": 1,
    "showAlert|LinearLayout|this": 1, "showAlert|View|this": 2,
    "showCheckSheet|LinearLayout|this": 3,
    "showCheckSheet|SquircleLayout|T_SHEET_RADIUS": 2,
    "showCheckSheet|View|this": 1,
    "showCheckSheet|IconView|\"check\", accentText(), true": 1,
    "renderSettings|LinearLayout|this": 4,
    "renderSettings|IconView|\"person\", glyph(), true": 1,
    "renderSettings|IconView|\"chevron\", secondary(), true": 1,
    "renderAbout|LinearLayout|this": 1,
  };
  {
    const actual = new Map();
    for (const m of clean.matchAll(/\bnew\s+([\w.]+)\s*\(/g)) {
      const type = m[1].split(".").pop();
      if (!["TextView", "EditText", "Button", "View",
            "LinearLayout", "FrameLayout", "ScrollView",
            "IconView", "SquircleLayout"].includes(type)) continue;
      const member = enclosing(m.index).name;
      const arg = norm(callArg(java, m.index + m[0].length - 1));
      const key = `${member}|${type}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
      // Anonymous view subclass (onDraw Canvas morph) has one
      // registered home: cappedScroll's ScrollView measure cap.
      let after = m.index + m[0].length + arg.length + 1;
      // arg length is normalised; rescan raw for the close paren
      after = m.index + m[0].length - 1 +
        callArg(clean, m.index + m[0].length - 1).length + 2;
      while (after < clean.length && /\s/.test(clean[after])) after++;
      if (clean[after] === "{" &&
          !(member === "cappedScroll" && type === "ScrollView"))
        fail(`anonymous ${type} subclass in ${member} ` +
             `(Canvas/draw morph carrier, no registered home)`);
    }
    tally(actual, VIEW_CTOR_SITES, "view constructor");
  }
  for (const m of clean.matchAll(
      /\bclass\s+(\w+)\s+extends\s+([\w.]+)/g)) {
    const ok = (m[1] === "SettingsActivity" && m[2] === "Activity") ||
      (m[1] === "ContinuousDrawable" && m[2] === "Drawable") ||
      (m[1] === "SquircleLayout" && m[2] === "LinearLayout") ||
      (m[1] === "IconView" && m[2] === "View");
    if (!ok)
      fail(`unregistered view subclass ${m[1]} extends ${m[2]} ` +
           `(draw/geometry carrier, no registered home)`);
  }
  // (1) local text receivers: text-typed declarations/params,
  // generic Consumer<TextView> lambda params, typed lambda
  // params, fields navTitle/updateValue, and aliases tainted
  // from any of those (cast/Object/View spellings included)
  // form the receiver class. Every geometry/transform/
  // indent/background/visibility call on that class is a
  // registered site; lambda/Consumer/helper carriers that
  // apply such a call to a text argument are the same site
  // by another spelling and red.
  const GEO = "setScaleX|setScaleY|setTranslationX|" +
    "setTranslationY|setTranslationZ|setRotation|setRotationX|" +
    "setRotationY|setPivotX|setPivotY|setAlpha|setPadding|" +
    "setPaddingRelative|setX|setY|setZ|setLeft|setRight|" +
    "setTop|setBottom|offsetLeftAndRight|offsetTopAndBottom|" +
    "setMinWidth|setMinHeight|setMinimumWidth|" +
    "setMinimumHeight|setWidth|setHeight|setMaxWidth|" +
    "setMaxHeight|setLayoutParams|setElevation|" +
    "setCameraDistance|setScrollX|setScrollY|scrollTo|" +
    "scrollBy|setClipBounds|setClipToOutline|setClipToPadding|" +
    "setClipChildren|setOutlineProvider|setBackground|" +
    "setBackgroundColor|setBackgroundResource|setForeground|" +
    "setLayerType|setVisibility|setEnabled|setSelected|" +
    "setActivated|setPressed|setAnimation|startAnimation|" +
    "setAnimationMatrix|bringToFront";
  const TEXT_GEO_SITES = {
    "groupHeader|h|setPadding|dp(T_PAGE_MARGIN), dp(firstGroup ? T_FIRST_GROUP_TOP : T_GROUP_TOP), dp(T_PAGE_MARGIN), dp(T_GROUP_HEADER_TO_ROW)": 1,
    "groupFooter|f|setPadding|dp(T_PAGE_MARGIN), dp(T_FOOTER_TOP), dp(T_PAGE_MARGIN), dp(T_FOOTER_TOP)": 1,
    "navRow|v|setPadding|dp(T_TITLE_VALUE_GAP), 0, 0, 0": 1,
    "valueRow|v|setPadding|dp(T_TITLE_VALUE_GAP), 0, 0, 0": 1,
    "segmented|b|setPadding|dp(T_SEGMENT_PAD_H), 0, dp(T_SEGMENT_PAD_H), 0": 1,
    "segmented|b|setMinHeight|dp(T_SEGMENTED_HEIGHT - T_SEGMENTED_INSET * 2)": 1,
    "segmented|b|setBackground|rounded(segmentedSelected(), T_SEGMENTED_RADIUS_INNER)": 1,
    "segmented|b|setElevation|dp(T_SELECTED_ELEVATION)": 1,
    "fieldRow|e|setBackground|null": 1,
    "fieldRow|e|setPadding|0, dp(T_FIELD_INPUT_PAD_V), 0, dp(T_FIELD_INPUT_PAD_V)": 1,
    "fieldRow|e|setMinHeight|dp(T_FIELD_MIN_HEIGHT)": 1,
    "fieldRow|e|setEnabled|enabled": 1,
    "primaryButton|b|setMinHeight|dp(T_PRIMARY_BUTTON_HEIGHT)": 1,
    "primaryButton|b|setPadding|dp(T_PRIMARY_PAD_H), dp(T_PRIMARY_PAD_V), dp(T_PRIMARY_PAD_H), dp(T_PRIMARY_PAD_V)": 1,
    "primaryButton|b|setBackground|rounded(accentFill(), T_PRIMARY_BUTTON_RADIUS)": 1,
    "emptyState|d|setPadding|0, dp(T_EMPTY_DETAIL_TOP), 0, dp(T_EMPTY_DETAIL_BOTTOM)": 1,
    "showAlert|t|setPadding|dp(T_ALERT_PAD), dp(T_ALERT_PAD), dp(T_ALERT_PAD), dp(T_ALERT_TITLE_BOTTOM)": 1,
    "showAlert|m|setPadding|dp(T_ALERT_PAD), 0, dp(T_ALERT_PAD), dp(T_ALERT_PAD)": 1,
    "showAlert|t|setPadding|dp(T_ALERT_PAD), dp(T_ALERT_PAD), dp(T_ALERT_PAD), dp(T_ALERT_PAD)": 1,
    "showAlert|b|setMinHeight|dp(T_ALERT_BUTTON_HEIGHT)": 1,
    "showAlert|b|setPadding|dp(T_ALERT_BUTTON_PAD), dp(T_ALERT_BUTTON_PAD), dp(T_ALERT_BUTTON_PAD), dp(T_ALERT_BUTTON_PAD)": 1,
    "showCheckSheet|t|setPadding|dp(T_ALERT_PAD), dp(T_SHEET_TITLE_TOP), dp(T_ALERT_PAD), dp(T_SHEET_TITLE_BOTTOM)": 1,
    "showCheckSheet|cancel|setMinHeight|dp(T_SHEET_ROW_HEIGHT)": 1,
    "showCheckSheet|cancel|setPadding|dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V), dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V)": 1,
    "toast|pill|setMinHeight|dp(T_TOAST_HEIGHT)": 1,
    "toast|pill|setPadding|dp(T_TOAST_PAD_H), dp(T_TOAST_PAD_V), dp(T_TOAST_PAD_H), dp(T_TOAST_PAD_V)": 1,
    "toast|pill|setBackground|rounded(label(), T_TOAST_HEIGHT / 2f)": 1,
    "toast|pill|setAlpha|0f": 1,
    "renderSettings|sub|setPadding|0, dp(T_ACCOUNT_SUB_TOP), 0, 0": 1,
    "renderSettings|t|setPadding|dp(T_ICON_TITLE_GAP), 0, 0, 0": 1,
    "renderAbout|icon|setBackground|new ContinuousDrawable( new int[]{Color.parseColor(\"#0265FF\"), Color.parseColor(\"#2B1ED7\"), Color.parseColor(\"#9144CE\")}, T_BRAND_ICON_RADIUS)": 1,
    "renderAbout|heroName|setPadding|0, dp(T_HERO_NAME_TOP), 0, dp(T_HERO_NAME_BOTTOM)": 1,
    "renderAbout|cardTitle|setPadding|dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_PAD_V), dp(T_PAGE_MARGIN), 0": 1,
    "renderAbout|bodyText|setPadding|dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_TOP), dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_PAD_V)": 1,
    "renderAbout|legal|setPadding|dp(T_LEGAL_PAD_H), dp(T_LEGAL_TOP), dp(T_LEGAL_PAD_H), 0": 1,
  };
  const segTextVars = new Map();
  for (const seg of segments) {
    const text = clean.slice(seg.start, seg.end);
    const vars = new Set(["navTitle", "updateValue"]);
    for (const m of text.matchAll(
        /\b(?:TextView|EditText|Button)\s+(\w+)\b/g)) vars.add(m[1]);
    for (const m of (seg.header || "").matchAll(
        /\b(?:TextView|EditText|Button)\s+(\w+)\s*[,)]/g))
      vars.add(m[1]);
    // Consumer<TextView> c = t -> ... : t is a text receiver.
    for (const m of text.matchAll(
        /\b(?:Consumer|Function|Predicate|UnaryOperator)\s*<\s*(?:[\w.]+\.)?(?:TextView|EditText|Button)\b[^;]*?=\s*\(?\s*(?:[\w.]+\s+)?(\w+)\s*(?:,[^)]*)?\)?\s*->/g))
      vars.add(m[1]);
    for (const m of text.matchAll(
        /\(\s*(?:[\w.]+\.)?(?:TextView|EditText|Button)\s+(\w+)\s*(?:,[^)]*)?\)\s*->/g))
      vars.add(m[1]);
    // Alias taint: x = <text var / cast text var / text ctor>.
    for (let pass = 0; pass < 3; pass++)
      for (const m of text.matchAll(
          /(?<![\w.])(\w+)\s*=(?![=])\s*([^;]+);/g)) {
        if (vars.has(m[1])) continue;
        const rhs = stripCasts(m[2]);
        if (vars.has(rhs) ||
            /^(?:pageTitle|headline17|body|groupHeaderText|valueText|accountSub|footnote|brand|ui|capControl)\s*\(/.test(rhs) ||
            /^(?:\(?\s*(?:[\w.]+\.)?(?:TextView|EditText|Button)\s*\)?\s*)/.test(m[2].trim()) &&
            /\b(?:getTag|getChildAt|findViewById)\s*\(/.test(m[2]))
          vars.add(m[1]);
      }
    segTextVars.set(seg, vars);
  }
  const textVarsAt = (pos) => {
    const seg = enclosing(pos);
    return segTextVars.get(seg) || new Set(["navTitle", "updateValue"]);
  };
  {
    const actual = new Map();
    const geoRe = new RegExp(`\\.(${GEO})\\s*\\(`, "g");
    for (const m of clean.matchAll(geoRe)) {
      const rawRecv = receiverBefore(clean, m.index);
      const base = stripCasts(rawRecv);
      const castText = /\(\s*(?:[\w.]+\.)?(?:TextView|EditText|Button)\s*\)/
        .test(rawRecv);
      const ctorText = /^(?:pageTitle|headline17|body|groupHeaderText|valueText|accountSub|footnote|brand|ui|capControl)\s*\(/
        .test(base);
      const isText = castText || ctorText ||
        (/^\w+$/.test(base) && textVarsAt(m.index).has(base));
      if (!isText) continue;
      const member = enclosing(m.index).name;
      const arg = norm(callArg(java, m.index + m[0].length - 1));
      const key = `${member}|${base}|${m[1]}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    tally(actual, TEXT_GEO_SITES, "text receiver geometry");
  }
  // animate() chain on a text receiver: alpha terminal forms
  // only (toast pill); scale/translation/rotation chains red.
  for (const m of clean.matchAll(/\.animate\s*\(\s*\)/g)) {
    const base = stripCasts(receiverBefore(clean, m.index));
    if (!/^\w+$/.test(base) || !textVarsAt(m.index).has(base))
      continue;
    // Immediate chain only: .m(args).m(args)... -- a lambda
    // argument's body (withEndAction removeView) is not chain.
    let chain = "";
    let pos = m.index + m[0].length;
    for (;;) {
      const cm = clean.slice(pos).match(/^\s*\.\s*(\w+)\s*\(/);
      if (!cm) break;
      chain += "." + cm[1] + "(";
      pos += cm[0].length +
        callArg(clean, pos + cm[0].length - 1).length + 1;
    }
    for (const cm of chain.matchAll(/\.(\w+)\s*\(/g))
      if (!["animate", "alpha", "alphaBy", "setDuration",
            "setStartDelay", "setInterpolator", "start", "cancel",
            "withEndAction", "withStartAction"].includes(cm[1]))
        fail(`text receiver ${base} animate().${cm[1]} ` +
             `(transform classification, alpha only)`);
  }
  // Helper/lambda carriers: a member whose parameter takes a
  // geometry call, or a local lambda doing so, applied to a
  // text argument is the unregistered site by another name.
  // Registered parameter-geometry helpers: pressable (pressed
  // background), a11ySegment (selected state).
  const geoParamMethods = new Set();
  for (const seg of segments) {
    if (seg.kind !== "method" ||
        ["pressable", "a11ySegment"].includes(seg.name)) continue;
    const paren = (seg.header || "").indexOf("(");
    if (paren < 0) continue;
    const params = splitTop(callArg(seg.header, paren))
      .map((p) => (p.trim().match(/(\w+)\s*(?:\[\])?$/) || [])[1])
      .filter(Boolean);
    const body = clean.slice(seg.start, seg.end);
    if (params.some((p) => new RegExp(
        `\\b${p}\\s*\\.\\s*(?:${GEO})\\s*\\(`).test(body) ||
        new RegExp(`\\(\\s*[\\w.]+\\s*\\)\\s*${p}\\s*\\)\\s*\\.\\s*(?:${GEO})\\s*\\(`)
          .test(body)))
      geoParamMethods.add(seg.name);
  }
  for (const m of clean.matchAll(/(?<![\w.])(\w+)\s*\(/g)) {
    if (!geoParamMethods.has(m[1])) continue;
    const member = enclosing(m.index).name;
    if (member === m[1]) continue; // definition
    const arg = callArg(clean, m.index + m[0].length - 1);
    const vars = textVarsAt(m.index);
    for (const v of vars)
      if (new RegExp(`(?<![\\w])${v}\\b`).test(arg))
        fail(`text receiver ${v} geometry via helper ${m[1]}() ` +
             `in ${member} (receiver classification)`);
  }
  // Local/field lambda carriers applied to a text argument.
  for (const seg of segments) {
    const text = clean.slice(seg.start, seg.end);
    const vars = segTextVars.get(seg) || new Set();
    const danger = new Set();
    for (const m of text.matchAll(
        /(?<![\w.])(\w+)\s*=(?![=])\s*(?:\([^)]*\)|\w+)\s*->\s*([^;]+);/g)) {
      const param = (m[0].match(/=\s*\(?\s*(?:[\w.]+\s+)?(\w+)\s*(?:,[^)]*)?\)?\s*->/) || [])[1];
      if (param && new RegExp(
          `\\b${param}\\s*\\.\\s*(?:${GEO})\\s*\\(`).test(m[2]))
        danger.add(m[1]);
    }
    for (const m of text.matchAll(
        /(?<![\w.])(\w+)\s*=\s*(?:this\s*)?::\s*(\w+)\s*;/g))
      if (geoParamMethods.has(m[2]) ||
          ctx.dangerousMethods.has(m[2])) danger.add(m[1]);
    for (const name of danger)
      for (const m of text.matchAll(new RegExp(
          `\\b${name}\\s*\\.\\s*(?:accept|apply)\\s*\\(`, "g"))) {
        const arg = callArg(text, m.index + m[0].length - 1);
        for (const v of vars)
          if (new RegExp(`(?<![\\w])${v}\\b`).test(arg))
            fail(`text receiver ${v} geometry via lambda ` +
                 `${name} in ${seg.name} (receiver classification)`);
      }
  }
  // Field lambda carriers: only geometry-on-parameter fields
  // (a LEFT-gravity field lambda applied to a text receiver
  // is the registered alignment form, not geometry).
  const geoFieldDanger = new Set();
  for (const seg of segments) {
    if (seg.kind !== "field" || !seg.name) continue;
    const text = clean.slice(seg.start, seg.end);
    const lm = text.match(
        /=\s*\(?\s*(?:[\w.]+\s+)?(\w+)\s*(?:,[^)]*)?\)?\s*->\s*([\s\S]*)$/);
    if (lm && new RegExp(
        `\\b${lm[1]}\\s*\\.\\s*(?:${GEO})\\s*\\(`).test(lm[2]))
      geoFieldDanger.add(seg.name);
    const ref = text.match(/::\s*(\w+)/);
    if (ref && geoParamMethods.has(ref[1]))
      geoFieldDanger.add(seg.name);
  }
  for (const m of clean.matchAll(
      /\b(\w+)\s*\.\s*(?:accept|apply)\s*\(/g)) {
    if (!geoFieldDanger.has(m[1])) continue;
    const arg = callArg(clean, m.index + m[0].length - 1);
    for (const v of textVarsAt(m.index))
      if (new RegExp(`(?<![\\w])${v}\\b`).test(arg))
        fail(`text receiver ${v} geometry via carrier ${m[1]} ` +
             `(receiver classification)`);
  }
  // Canvas/Matrix transform family: registered IconView glyph
  // matrix only; Canvas scale/translate/rotate has no home.
  for (const m of clean.matchAll(
      /\.(scale|translate|rotate|skew|concat|setMatrix|preScale|preTranslate|preRotate|postScale|postTranslate|postRotate|setScale|setTranslate|setRotate|transform)\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    const ok = member === "IconView" &&
      ((m[1] === "setScale" && arg === "sc, sc") ||
       (m[1] === "postTranslate" &&
        arg === "(w - glyphSize) / 2f, (h - glyphSize) / 2f") ||
       (m[1] === "transform" && arg === "mx"));
    if (!ok)
      fail(`Canvas/Matrix transform ${m[1]}(${arg}) in ${member} ` +
           `(draw morph carrier, no registered home)`);
  }
  for (const m of clean.matchAll(/\.(drawPath|clipPath|save|restore|restoreToCount)\s*\(/g)) {
    const member = enclosing(m.index).name;
    const ok = m[1] === "drawPath"
      ? ["IconView", "ContinuousDrawable"].includes(member)
      : member === "SquircleLayout";
    if (!ok)
      fail(`Canvas ${m[1]} in ${member} ` +
           `(draw carrier, registered types only)`);
  }
  // LayoutParams: construction + margin/gravity field writes
  // are registered sites (dimension ledger). A constructor
  // gravity argument, a spacer dimension, or a margin write
  // on an unregistered params object is red by construction.
  const LP_CTOR_SITES = {
    "build|FrameLayout.LayoutParams|widthDp >= T_WIDE_BREAKPOINT ? dp(T_CONTENT_MAX_WIDTH) : -1, -2": 1,
    "build|FrameLayout.LayoutParams|-1, -1": 1,
    "build|FrameLayout.LayoutParams|-1, T_HAIRLINE_PX": 1,
    "build|FrameLayout.LayoutParams|dp(T_BACK_HIT), dp(T_BACK_HIT)": 1,
    "build|FrameLayout.LayoutParams|-2, -2": 1,
    "build|FrameLayout.LayoutParams|-1, dp(T_TOP_BAR_HEIGHT)": 1,
    "iconTile|LinearLayout.LayoutParams|dp(T_ICON_TILE), dp(T_ICON_TILE)": 1,
    "groupHeader|LinearLayout.LayoutParams|-1, T_HAIRLINE_PX": 1,
    "group|LinearLayout.LayoutParams|-1, -2": 1,
    "rowBase|LinearLayout.LayoutParams|dp(T_ICON_TITLE_GAP), 1": 1,
    "navRow|LinearLayout.LayoutParams|0, -2, 1": 2,
    "navRow|LinearLayout.LayoutParams|dp(T_CHEVRON_SIZE), dp(T_CHEVRON_SIZE)": 1,
    "valueRow|LinearLayout.LayoutParams|0, -2, 1": 2,
    "actionRow|LinearLayout.LayoutParams|0, -2, 1": 1,
    "dangerRow|LinearLayout.LayoutParams|0, -2, 1": 1,
    "switchRow|LinearLayout.LayoutParams|0, -2, 1": 1,
    "switchVisual|FrameLayout.LayoutParams|dp(T_SWITCH_KNOB), dp(T_SWITCH_KNOB)": 1,
    "switchVisual|LinearLayout.LayoutParams|dp(T_SWITCH_W), dp(T_SWITCH_H)": 1,
    "segmented|LinearLayout.LayoutParams|0, -2, 1": 1,
    "emptyState|LinearLayout.LayoutParams|dp(T_EMPTY_ICON), dp(T_EMPTY_ICON)": 1,
    "emptyState|LinearLayout.LayoutParams|-1, -2": 1,
    "scrim|FrameLayout.LayoutParams|-1, -1": 1,
    "showAlert|LinearLayout.LayoutParams|-1, T_HAIRLINE_PX": 2,
    "showAlert|LinearLayout.LayoutParams|T_HAIRLINE_PX, -1": 1,
    "showAlert|LinearLayout.LayoutParams|-1, -2": 1,
    "showAlert|LinearLayout.LayoutParams|0, -2, 1": 1,
    "showAlert|FrameLayout.LayoutParams|dp(Math.min(T_ALERT_MAX_WIDTH, widthDp - T_ALERT_SCREEN_MARGIN * 2)), -2": 1,
    "showCheckSheet|LinearLayout.LayoutParams|dp(T_SHEET_GRABBER_W), dp(T_SHEET_GRABBER_H)": 1,
    "showCheckSheet|LinearLayout.LayoutParams|0, -2, 1": 1,
    "showCheckSheet|LinearLayout.LayoutParams|dp(T_CHECK_SIZE), dp(T_CHECK_SIZE)": 1,
    "showCheckSheet|LinearLayout.LayoutParams|-1, -2": 1,
    "showCheckSheet|FrameLayout.LayoutParams|widthDp >= T_WIDE_BREAKPOINT ? dp(T_CONTENT_MAX_WIDTH) : -1, -2": 1,
    "toast|FrameLayout.LayoutParams|-2, -2": 1,
    "renderSettings|LinearLayout.LayoutParams|dp(T_AVATAR), dp(T_AVATAR)": 1,
    "renderSettings|LinearLayout.LayoutParams|0, -2, 1": 2,
    "renderSettings|LinearLayout.LayoutParams|dp(T_CHEVRON_SIZE), dp(T_CHEVRON_SIZE)": 1,
    "renderSettings|LinearLayout.LayoutParams|dp(T_SEGMENTED_WIDTH), dp(T_SEGMENTED_HEIGHT)": 2,
    "renderAbout|LinearLayout.LayoutParams|dp(T_BRAND_ICON), dp(T_BRAND_ICON)": 1,
  };
  {
    const actual = new Map();
    for (const m of clean.matchAll(/\bnew\s+([\w.]*LayoutParams)\s*\(/g)) {
      const member = enclosing(m.index).name;
      const arg = norm(callArg(java, m.index + m[0].length - 1));
      const key = `${member}|${m[1]}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    tally(actual, LP_CTOR_SITES, "LayoutParams construction");
  }
  const LP_FIELD_SITES = {
    "build|contentLp|gravity|Gravity.CENTER_HORIZONTAL": 1,
    "build|hairLp|gravity|Gravity.BOTTOM": 1,
    "build|backLp|gravity|Gravity.START | Gravity.CENTER_VERTICAL": 1,
    "build|hairLp|leftMargin|dp(columnInset)": 1,
    "build|hairLp|rightMargin|dp(columnInset)": 1,
    "build|backLp|leftMargin|dp(columnInset + T_PAGE_MARGIN)": 1,
    "build|navLp|gravity|Gravity.START | Gravity.CENTER_VERTICAL": 1,
    "build|navLp|leftMargin|dp(columnInset + T_LABEL_X)": 1,
    "build|barLp|gravity|Gravity.TOP": 1,
    "updateBarInset|lp|leftMargin|dp(inset)": 1,
    "updateBarInset|lp|rightMargin|dp(inset)": 1,
    "updateBarInset|backView.getLayoutParams()|leftMargin|dp(inset + T_PAGE_MARGIN)": 1,
    "updateBarInset|navTitle.getLayoutParams()|leftMargin|dp(inset + T_LABEL_X)": 1,
    "navRow|clp|leftMargin|dp(T_VALUE_CHEVRON_GAP)": 1,
    "switchVisual|kl|gravity|Gravity.CENTER_VERTICAL | Gravity.START": 1,
    "switchVisual|kl|leftMargin|dp(T_SWITCH_INSET)": 1,
    "emptyState|iconLp|bottomMargin|dp(T_EMPTY_ICON_BOTTOM)": 1,
    "showAlert|lp|gravity|Gravity.CENTER": 1,
    "showCheckSheet|grabLp|gravity|Gravity.CENTER_HORIZONTAL": 1,
    "showCheckSheet|grabLp|topMargin|dp(T_SHEET_GRABBER_TOP)": 1,
    "showCheckSheet|cancelLp|topMargin|dp(T_SHEET_CANCEL_TOP)": 1,
    "showCheckSheet|lp|gravity|Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL": 1,
    "toast|lp|gravity|Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL": 1,
    "toast|lp|bottomMargin|dp(T_TOAST_BOTTOM)": 1,
    "toast|lp|leftMargin|dp(T_TOAST_MARGIN_H)": 1,
    "toast|lp|rightMargin|dp(T_TOAST_MARGIN_H)": 1,
    "renderSettings|segLp|topMargin|dp(T_FOOTER_TOP)": 1,
    "renderSettings|segLp|leftMargin|dp(T_LABEL_X - T_PAGE_MARGIN)": 1,
  };
  {
    const actual = new Map();
    const fieldRe = /(?:\(\s*(?:[\w.]+\.)?LayoutParams\s*\)\s*(\w+)\.getLayoutParams\(\)\s*\)|\b(\w+))\s*\.\s*(leftMargin|rightMargin|topMargin|bottomMargin|marginStart|marginEnd|gravity|width|height|weight)\s*(?:\+|-)?=\s*([^;]+);/g;
    for (const m of clean.matchAll(fieldRe)) {
      const member = enclosing(m.index).name;
      const recv = m[1] ? `${m[1]}.getLayoutParams()` : m[2];
      const arg = norm(java.slice(m.index, m.index + m[0].length)
        .slice(java.slice(m.index, m.index + m[0].length)
          .indexOf("=") + 1).replace(/;\s*$/, ""));
      // Registered vertical page-column margin form (build).
      if (member === "build" && recv === "contentLp" &&
          ["topMargin", "bottomMargin"].includes(m[3]) &&
          /^dp\(T_\w+\)$/.test(arg)) continue;
      const key = `${member}|${recv}|${m[3]}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    tally(actual, LP_FIELD_SITES, "LayoutParams field");
  }
  // addView index form / removeView: registered shapes only
  // (child or child+params; overlay/pill removal).
  for (const m of clean.matchAll(/\.addView\s*\(/g)) {
    const args = splitTop(callArg(clean, m.index + m[0].length - 1));
    if (args.length > 2)
      fail(`addView index form in ${enclosing(m.index).name} ` +
           `(spacer/placement carrier, child+params only)`);
  }
  for (const m of clean.matchAll(
      /\b(\w+)\.(removeView|removeAllViews)\s*\(/g)) {
    const member = enclosing(m.index).name;
    const arg = norm(callArg(java, m.index + m[0].length - 1));
    const ok = (member === "dismissOverlay" && m[1] === "root" &&
                m[2] === "removeView" && arg === "overlay") ||
      (member === "toast" && m[1] === "root" &&
       m[2] === "removeView" && arg === "pill") ||
      (member === "render" && m[1] === "content" &&
       m[2] === "removeAllViews" && arg === "");
    if (!ok)
      fail(`${m[2]} outside registered site ${member}: ` +
           `${m[1]}(${arg}) (placement classification)`);
  }
  // v304 (review-v303 §6 option 1, scope convergence round):
  // the 17 green probes were holder aliases, account-container
  // geometry, LP field spellings, stored animators, layout()
  // displacement, and carrier enumeration gaps. Convergence is
  // by scope, not spelling list: (1) a geometry call whose
  // receiver expression mentions a text receiver, or whose
  // receiver base is a holder (array/collection/field) that
  // was given a text receiver, is the text site; method
  // references bound to a text receiver and layout-listener
  // parameters on a text receiver likewise. (2) Account
  // containers accRow/accText padding is a registered site;
  // a parent-cast padding has no home. (3) LayoutParams field
  // writes in every spelling (MarginLayoutParams cast, direct
  // getLayoutParams().field) join the LP field registry.
  // (4) A stored animate() carrier (var/Object/typed) only
  // takes the alpha family; layout() displacement has no
  // registered home anywhere on this page. (5) External
  // carriers become a whitelist: constructed types, widget /
  // drawable / render surfaces and glyph-construction decoders
  // only at registered types; everything else is red by
  // construction, so the next CheckedTextView-shaped carrier
  // needs no new ban entry.
  if (/\b(?:CheckedTextView|TextClock|AutoCompleteTextView|MultiAutoCompleteTextView|Chronometer|DigitalClock|ToggleButton|TextSwitcher|ImageSwitcher|ViewSwitcher|ListView|GridView|RecyclerView|SearchView|DatePicker|TimePicker|CalendarView|NumberPicker|TabHost|ExpandableListView|HorizontalScrollView|Dialog|Toast|PopupMenu|ContextMenu|ActionMode|DatePickerDialog|TimePickerDialog|ProgressDialog|DialogFragment|ShapeDrawable|GradientDrawable|OvalShape|RectShape|RoundRectShape|ArcShape|PathShape|PictureDrawable|NinePatchDrawable|AnimationDrawable|LevelListDrawable|URLDecoder|URLEncoder|Charset|StandardCharsets|ByteBuffer|CharBuffer|Base64)\b/
      .test(clean))
    fail("external carrier in settings (widget/drawable/render/" +
         "glyph-decoder whitelist, no registered home)");
  {
    const ALLOWED_NEW = new Set([
      "ContinuousDrawable", "EditText", "FrameLayout",
      "FrameLayout.LayoutParams", "IconView", "Intent",
      "JSONArray", "JSONObject", "LinearGradient",
      "LinearLayout", "LinearLayout.LayoutParams",
      "OvershootInterpolator", "Paint", "Path", "RectF",
      "ScrollView", "SquircleLayout", "String", "TextView",
      "TextWatcher", "UpdateManager.Callback", "View",
      "View.AccessibilityDelegate", "android.graphics.Matrix",
      "android.window.OnBackAnimationCallback", "areas", "int",
      "java.util.ArrayList", "java.util.HashMap",
      "java.util.function.Supplier", "StringBuilder",
      "ArrayList", "HashMap", "HashSet", "LinkedHashMap",
      "java.util.HashSet", "java.util.LinkedHashMap",
      "Rect", "Point", "Bundle", "Error",
      "android.text.SpannableString",
      "android.text.style.AlignmentSpan.Standard",
    ]);
    for (const m of clean.matchAll(/\bnew\s+([\w.]+)\s*(?:<[^>]*>)?\s*\(/g))
      if (!ALLOWED_NEW.has(m[1]))
        fail(`unregistered constructed type new ${m[1]} ` +
             `(carrier whitelist, fail-closed)`);
    for (const m of clean.matchAll(/\bnew\s+([\w.]+)\s*\[/g))
      if (!["int", "String", "TextView", "View", "float",
            "double", "char", "byte", "Object"].includes(m[1]) &&
          !ALLOWED_NEW.has(m[1]))
        fail(`unregistered constructed array type new ${m[1]}[] ` +
             `(carrier whitelist, fail-closed)`);
  }
  // Holder taint + text-mentioning receivers + listener params.
  for (const seg of segments) {
    const text = clean.slice(seg.start, seg.end);
    const vars = segTextVars.get(seg) || new Set();
    const holders = new Set();
    for (const v of vars) {
      const esc = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // array / collection literal or add() given the text var
      for (const m of text.matchAll(new RegExp(
          `(?<![\\w.])(\\w+)\\s*(?:\\[\\s*\\])?\\s*=(?![=])\\s*[^;]*\\b${esc}\\b[^;]*;`, "g")))
        if (m[1] !== v) holders.add(m[1]);
      for (const m of text.matchAll(new RegExp(
          `(?<![\\w.])(\\w+)\\s*\\.\\s*(?:add|set|put)\\s*\\([^)]*\\b${esc}\\b`, "g")))
        holders.add(m[1]);
      // field holder: h.v = name / Holder h = new Holder(name)
      for (const m of text.matchAll(new RegExp(
          `(?<![\\w.])(\\w+)\\s*\\.\\s*\\w+\\s*=(?![=])\\s*${esc}\\s*;`, "g")))
        holders.add(m[1]);
      // layout listener parameter on the text receiver
      for (const m of text.matchAll(new RegExp(
          `\\b${esc}\\s*\\.\\s*addOnLayoutChangeListener\\s*\\(\\s*\\(?\\s*(?:[\\w.]+\\s+)?(\\w+)`, "g")))
        vars.add(m[1]);
      // method reference bound to the text receiver
      if (new RegExp(`\\b${esc}\\s*::\\s*(?:${GEO}|animate|layout)\\b`)
          .test(text))
        fail(`text receiver ${v} geometry via method reference ` +
             `in ${seg.name} (receiver classification)`);
    }
    if (/\baddOnLayoutChangeListener\s*\(/.test(text) &&
        [...vars].some((v) => new RegExp(
          `\\b${v}\\s*\\.\\s*addOnLayoutChangeListener`).test(text)))
      for (const m of text.matchAll(
          /addOnLayoutChangeListener\s*\(\s*\(?\s*(?:[\w.]+\s+)?(\w+)/g))
        vars.add(m[1]);
    seg._holders304 = holders;
    const listenerParams = new Set();
    for (const v of [...vars])
      for (const m of text.matchAll(new RegExp(
          `\\b${v}\\s*\\.\\s*addOnLayoutChangeListener\\s*\\(\\s*\\(?\\s*(?:[\\w.]+\\s+)?(\\w+)`, "g")))
        listenerParams.add(m[1]);
    seg._listener304 = listenerParams;
  }
  {
    const geoLayoutRe = new RegExp(`\\.(${GEO}|layout)\\s*\\(`, "g");
    for (const m of clean.matchAll(geoLayoutRe)) {
      const member = enclosing(m.index).name;
      const rawRecv = receiverBefore(clean, m.index);
      const seg = enclosing(m.index);
      const vars = segTextVars.get(seg) || new Set();
      const holders = seg._holders304 || new Set();
      const mentionsText = [...vars].some((v) =>
        new RegExp(`(?<![\\w])${v}(?![\\w])`).test(rawRecv));
      const baseWord = (stripCasts(rawRecv).match(/^(\w+)/) || [])[1];
      const holderRecv = baseWord && holders.has(baseWord) &&
        !/^\w+$/.test(stripCasts(rawRecv));
      if (m[1] === "layout")
        fail(`layout() displacement in ${member} ` +
             `(geometry classification, no registered home)`);
      if ((seg._listener304 || new Set()).has(stripCasts(rawRecv)))
        fail(`text receiver geometry via layout listener param ` +
             `${stripCasts(rawRecv)}.${m[1]} in ${member} ` +
             `(receiver classification, fail-closed)`);
      if ((mentionsText || holderRecv) &&
          !/^\w+$/.test(stripCasts(rawRecv)))
        fail(`text receiver geometry via holder/alias receiver ` +
             `${norm(rawRecv)}.${m[1]} in ${member} ` +
             `(receiver classification, fail-closed)`);
    }
  }
  // Account-container padding: registered sites only; parent
  // cast padding has no home.
  {
    const ACC_PAD_SITES = {
      "renderSettings|accRow|dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0": 1,
      "renderSettings|accText|dp(T_ACCOUNT_GAP), 0, 0, 0": 1,
    };
    const actual = new Map();
    for (const m of clean.matchAll(
        /\b(accRow|accText)\s*\.\s*setPadding(?:Relative)?\s*\(/g)) {
      const member = enclosing(m.index).name;
      const arg = norm(callArg(java, m.index + m[0].length - 1));
      const key = `${member}|${m[1]}|${arg}`;
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    tally(actual, ACC_PAD_SITES, "account container padding");
    if (/getParent\s*\(\s*\)\s*\)?\s*\.\s*(?:setPadding|setPaddingRelative)\s*\(/
        .test(clean))
      fail("parent container padding (container geometry " +
           "classification, no registered home)");
  }
  // LayoutParams field writes, remaining spellings.
  {
    const lpRe = /(?:\(\s*(?:[\w.]+\.)?(?:MarginLayoutParams|LayoutParams)\s*\)\s*(\w+)\.getLayoutParams\(\)\s*\)|\b(\w+)\.getLayoutParams\(\))\s*\.\s*(leftMargin|rightMargin|topMargin|bottomMargin|marginStart|marginEnd|gravity|width|height|weight)\s*(?:\+|-)?=\s*([^;]+);/g;
    for (const m of clean.matchAll(lpRe)) {
      const member = enclosing(m.index).name;
      const recv = `${m[1] || m[2]}.getLayoutParams()`;
      const arg = norm(m[4]);
      const registered =
        (member === "updateBarInset" &&
         recv === "backView.getLayoutParams()" &&
         m[3] === "leftMargin" &&
         arg === "dp(inset + T_PAGE_MARGIN)") ||
        (member === "updateBarInset" &&
         recv === "navTitle.getLayoutParams()" &&
         m[3] === "leftMargin" &&
         arg === "dp(inset + T_LABEL_X)");
      if (!registered)
        fail(`LayoutParams field outside registered site: ` +
             `${member}|${recv}|${m[3]}|${arg} ` +
             `(site classification, fail-closed)`);
    }
  }
  // Stored animate() carrier: alpha family only.
  for (const seg of segments) {
    const text = clean.slice(seg.start, seg.end);
    const animators = new Set();
    for (const m of text.matchAll(
        /(?<![\w.])(\w+)\s*=(?![=])\s*[^;]*\.animate\s*\(\s*\)\s*;/g))
      animators.add(m[1]);
    for (const a of animators)
      for (const m of text.matchAll(new RegExp(
          `(?<![\\w])${a}\\s*\\.\\s*(\\w+)\\s*\\(`, "g")))
        if (!["alpha", "alphaBy", "setDuration", "setStartDelay",
              "setInterpolator", "start", "cancel",
              "withEndAction", "withStartAction"].includes(m[1]))
          fail(`stored animator ${a}.${m[1]} in ${seg.name} ` +
               `(transform classification, alpha only)`);
  }
}
function scanGroupCallers(body, where, fail, pageSeeds, ctx) {
  const clean = blankStrings(body);
  // v298 C1/C2: the page-container chain is root > scroll >
  // wrap > content(contentLp); wrap and contentLp are page
  // containers for inset purposes (wrap padding / contentLp
  // margins inset the whole column one level up). build() is
  // scanned with root excluded: its window-insets listener pads
  // root by the system bars, a registered classification.
  const sets = { alias: new Set(), coll: new Set(),
    page: new Set(pageSeeds ||
      ["content", "scroll", "root", "wrap", "contentLp"]),
    pageColl: new Set(), animator: new Set(), danger: new Set() };
  let seeds = 0;
  // Conditional context (U02 B): blocks under if/else/for/while/
  // do/try/catch/switch/lambda/anonymous class, for-headers, and
  // single-statement conditional bodies. A clean reassignment in
  // conditional context does not clear taint.
  const condSpans = [], forSpans = [];
  {
    const stack = [];
    for (let i = 0; i < clean.length; i++) {
      if (clean[i] === "{") {
        const before = clean.slice(Math.max(0, i - 160), i).trimEnd();
        let cond = stack.some((b) => b.cond);
        if (!cond) {
          // v299 root cause 5: a labelled block is conditional
          // context — break label can skip the clean
          // reassignment inside it, so it never clears taint.
          if (/->$/.test(before) || /\b(?:else|do|try|finally)$/.test(before) ||
              /(?:^|[;{}])\s*\w+\s*:\s*$/.test(before))
            cond = true;
          else if (before.endsWith(")")) {
            let d = 0, j = before.length - 1;
            for (; j >= 0; j--) {
              if (before[j] === ")") d++;
              else if (before[j] === "(" && --d === 0) break;
            }
            const head = before.slice(0, j).trimEnd();
            const word = (head.match(/(\w+)$/) || [])[1];
            if (["if", "for", "while", "switch", "catch",
                 "synchronized"].includes(word) ||
                /\bnew\s+[\w.]+$/.test(head)) cond = true;
          }
        }
        stack.push({ cond, start: i });
      } else if (clean[i] === "}") {
        const b = stack.pop();
        if (b && b.cond) condSpans.push([b.start, i]);
      }
    }
    for (const m of clean.matchAll(/\bfor\s*\(/g)) {
      const open = m.index + m[0].length - 1;
      forSpans.push([m.index, open + callArg(clean, open).length + 2]);
    }
    // U03 B2: expression-level conditionality. The right side of
    // && / || and both ternary branches may never evaluate, so
    // an assignment there is a conditional reassignment and
    // does not clear taint (may-analysis), wherever the
    // expression sits (declaration, return, if/while/for
    // condition, argument). The span runs to the first
    // terminator at the operator's own nesting depth, so a
    // following unconditional statement or argument still
    // clears. A generic wildcard ? is not a ternary.
    for (let i = 0; i < clean.length - 1; i++) {
      const op = clean.slice(i, i + 2);
      const isShort = op === "&&" || op === "||";
      let isTernary = false;
      if (!isShort && clean[i] === "?" && clean[i + 1] !== ".") {
        let p = i - 1;
        while (p >= 0 && /\s/.test(clean[p])) p--;
        let n = i + 1;
        while (n < clean.length && /\s/.test(clean[n])) n++;
        isTernary = !"<,".includes(clean[p] || "") &&
          !">,".includes(clean[n] || "") &&
          !/^(?:extends|super)\b/.test(clean.slice(n));
      }
      if (!isShort && !isTernary) continue;
      let d = 0, end = clean.length;
      for (let j = i + (isShort ? 2 : 1); j < clean.length; j++) {
        const ch = clean[j];
        if ("([{".includes(ch)) d++;
        else if (")]}".includes(ch)) {
          if (d === 0) { end = j; break; }
          d--;
        } else if ((ch === ";" || ch === ",") && d === 0) {
          end = j; break;
        }
      }
      condSpans.push([i, end]);
      if (isShort) i++;
    }
  }
  const isConditional = (pos) => {
    if (condSpans.some(([a, b]) => pos > a && pos < b)) return true;
    if (forSpans.some(([a, b]) => pos > a && pos < b)) return true;
    const segStart = Math.max(clean.lastIndexOf(";", pos - 1),
      clean.lastIndexOf("{", pos - 1), clean.lastIndexOf("}", pos - 1));
    const seg = clean.slice(segStart + 1, pos);
    if (/\b(?:if|for|while)\s*\(/.test(seg) ||
        /^\s*else\b/.test(seg) || /->/.test(seg) ||
        /\bassert\b/.test(seg)) return true;
    // Single-statement body: `for (...) v2 = accRow;` — the
    // assignment directly follows the control header.
    const before = clean.slice(Math.max(0, pos - 300), pos).trimEnd();
    if (/\b(?:else|do)$/.test(before)) return true;
    if (before.endsWith(")")) {
      let d = 0, j = before.length - 1;
      for (; j >= 0; j--) {
        if (before[j] === ")") d++;
        else if (before[j] === "(" && --d === 0) break;
      }
      const word = (before.slice(0, j).trimEnd().match(/(\w+)$/) ||
        [])[1];
      if (["if", "for", "while"].includes(word)) return true;
    }
    return false;
  };
  const topArrow = (s) => {
    let d = 0;
    for (let i = 0; i < s.length - 1; i++) {
      if ("([{".includes(s[i])) d++;
      else if (")]}".includes(s[i])) d--;
      else if (d === 0 && s[i] === "-" && s[i + 1] === ">") return i;
    }
    return -1;
  };
  const splitTernary = (s) => {
    let d = 0, q = -1, nested = 0;
    for (let i = 0; i < s.length; i++) {
      if ("([{".includes(s[i])) d++;
      else if (")]}".includes(s[i])) d--;
      else if (d === 0 && s[i] === "?" && s[i + 1] !== "." &&
               s[i + 1] !== "?") {
        if (q < 0) q = i; else nested++;
      } else if (d === 0 && s[i] === ":" && q >= 0) {
        if (nested === 0) return [s.slice(q + 1, i), s.slice(i + 1)];
        nested--;
      }
    }
    return null;
  };
  // Taint kinds an RHS value carries, given current sets.
  const classify = (rhsRaw) => {
    const kinds = new Set();
    let s = rhsRaw.trim().replace(/;$/, "").trim();
    const arrow = topArrow(s);
    if (arrow >= 0) {
      const params = s.slice(0, arrow).trim().replace(/^\(|\)$/g, "")
        .split(",").map((p) => p.trim().split(/\s+/).pop())
        .filter((p) => /^[A-Za-z_]\w*$/.test(p));
      const lbody = s.slice(arrow + 2).trim();
      const rets = lbody.startsWith("{")
        ? [...lbody.matchAll(/\breturn\s+([^;]+);/g)].map((m) => m[1])
        : [lbody];
      for (const r of rets) {
        const rr = stripCasts(r);
        if (sets.alias.has(rr) || sets.coll.has(rr)) kinds.add("coll");
        if (sets.page.has(rr) || sets.pageColl.has(rr))
          kinds.add("pageColl");
      }
      if (params.some((p) => lambdaDanger(p, lbody))) kinds.add("danger");
      return kinds;
    }
    // v298 A1: a view-tree lookup result is an unknown alias of
    // a view already on the page (the group seed was given an id
    // and read back); it carries group+page taint fail-closed.
    // This page is built programmatically and has no registered
    // id-lookup classification (whole-file ban below as well).
    if (/\bfindView(?:ById|WithTag)\s*\(/.test(s)) {
      kinds.add("alias"); kinds.add("page");
      return kinds;
    }
    if (/^switch\s*\(/.test(s)) {
      if (mentionsValue(s, sets.alias) || mentionsValue(s, sets.coll))
        kinds.add("alias");
      if (mentionsValue(s, sets.page) || mentionsValue(s, sets.pageColl))
        kinds.add("page");
      return kinds;
    }
    const tern = splitTernary(s);
    if (tern) {
      for (const b of tern)
        for (const k of classify(b)) kinds.add(k);
      return kinds;
    }
    // v299 root cause 1: a method reference to a dangerous
    // member, or a dangerous field capability read into a
    // local, carries danger taint across the member boundary.
    const ref = s.match(/::\s*(\w+)\s*$/);
    if (ref && ctx && ctx.dangerousMethods.has(ref[1]))
      kinds.add("danger");
    s = stripCasts(s);
    if (/^\w+$/.test(s)) {
      for (const [kind, set] of Object.entries(sets))
        if (set.has(s)) kinds.add(kind);
      if (ctx && ctx.fieldDanger.has(s)) kinds.add("danger");
      return kinds;
    }
    const unwrap = s.match(/^(\w+)(?:\s*\[[^\]]*\]|\s*\.\s*get\s*\([^)]*\)|\s*\.\s*iterator\s*\(\s*\)\s*\.\s*next\s*\(\s*\))$/);
    if (unwrap) {
      if (sets.coll.has(unwrap[1]) || sets.alias.has(unwrap[1]))
        kinds.add("alias");
      if (sets.pageColl.has(unwrap[1]) || sets.page.has(unwrap[1]))
        kinds.add("page");
      if (ctx && ctx.fieldDanger.has(unwrap[1])) kinds.add("danger");
      if (sets.danger.has(unwrap[1])) kinds.add("danger");
      return kinds;
    }
    if (/\.animate\s*\(\s*\)$/.test(s)) {
      const base = s.replace(/\.animate\s*\(\s*\)$/, "");
      if (mentionsValue(base, sets.alias) ||
          mentionsValue(base, sets.coll) ||
          mentionsValue(base, sets.page) ||
          mentionsValue(base, sets.pageColl)) kinds.add("animator");
      return kinds;
    }
    if (ctx) {
      for (const name of ctx.fieldDanger)
        if (new RegExp(`\\b${name}\\b`).test(s)) kinds.add("danger");
      const bareCall = s.match(/^(?:[\w.]+\.)?(\w+)\s*\(/);
      if (bareCall && ctx.dangerousMethods.has(bareCall[1]) &&
          !KNOWN_CALLS.has(bareCall[1])) kinds.add("danger");
      if (bareCall && ctx.containerReturning.has(bareCall[1]))
        kinds.add(ctx.containerReturning.get(bareCall[1]) === "page"
          ? "page" : "alias");
    }
    const mentionAlias = mentionsValue(s, sets.alias) ||
      mentionsValue(s, sets.coll);
    const mentionPage = mentionsValue(s, sets.page) ||
      mentionsValue(s, sets.pageColl);
    if (!mentionAlias && !mentionPage) return kinds;
    const bare = s.match(/^(?:new\s+)?([\w.]+)\s*\(/);
    const bareName = bare ? bare[1].split(".").pop() : null;
    if (bareName && KNOWN_CALLS.has(bareName) && !/^new\s/.test(s))
      return kinds;
    if (/^new\s+(?:[\w.]+\.)?(?:LinearLayout|TextView|IconView|FrameLayout|EditText|View|ScrollView|SpannableString|StringBuilder)\b/.test(s) &&
        !/\[\]\s*\{/.test(s)) return kinds;
    const isCollForm = /^\{/.test(s) || /\[\]\s*\{/.test(s) ||
      /\b(?:List|Set|Map|Arrays|Collections|Optional|Stream)\s*\.\s*(?:of|asList|singleton\w*|ofNullable)\s*\(/.test(s) ||
      /^new\s+[\w.]*(?:ArrayList|HashSet|HashMap|WeakReference|AtomicReference|LinkedList|ArrayDeque)\b/.test(s);
    if (isCollForm) {
      if (mentionAlias) kinds.add("coll");
      if (mentionPage) kinds.add("pageColl");
    } else {
      if (mentionAlias) kinds.add("alias");
      if (mentionPage) kinds.add("page");
    }
    return kinds;
  };
  const nonzero = (a) =>
    a !== undefined && !/^0(?:\.0+)?f?$/.test(a.trim());
  const pageCheck = (name, method, args, animate) => {
    const a = splitTop(args);
    const horiz =
      method === "gravity"
        ? args.trim() !== "Gravity.CENTER_HORIZONTAL"
      : method === "setPadding" || method === "setPaddingRelative" ||
      method === "setMargins"
        ? nonzero(a[0]) || nonzero(a[2])
      : ["setTranslationX", "setScaleX", "offsetLeftAndRight",
         "setLeft", "setRight", "setScrollX", "scrollTo",
         "scrollBy", "setMarginStart", "setMarginEnd",
         "leftMargin", "rightMargin", "marginStart", "marginEnd"]
          .includes(method) ? nonzero(a[0])
      : animate && ["translationX", "translationXBy", "scaleX",
         "scaleXBy", "x", "xBy"].includes(method)
        ? nonzero(a[0])
      : ["setTranslationY", "setScaleY", "offsetTopAndBottom",
         "setTop", "setBottom", "setScrollY", "topMargin",
         "bottomMargin"].includes(method)
        ? false
      : animate && ["translationY", "translationYBy", "scaleY",
         "scaleYBy", "y", "yBy"].includes(method)
        ? false
      : true;
    if (horiz)
      fail(`page container horizontal inset on ${name} via ` +
           `${animate ? "animate()." : ""}${method} in ${where} ` +
           `(full-bleed only)`);
  };
  const resolveReceiver = (recv, method, args, animate) => {
    const r = stripCasts(recv);
    const groupFail = (name) => fail(
      `caller-side group card/inset on ${name} via ` +
      `${animate ? "animate()." : ""}${method} in ${where} ` +
      `(full-bleed only)`);
    if (/^\w+$/.test(r)) {
      if (sets.alias.has(r) || sets.coll.has(r)) groupFail(r);
      if (sets.page.has(r) || sets.pageColl.has(r))
        pageCheck(r, method, args, animate);
      if (animate && sets.animator.has(r)) groupFail(r);
      return;
    }
    const unwrap = r.match(/^(\w+)(?:\s*\[[^\]]*\]|\s*\.\s*get\s*\([^)]*\)|\s*\.\s*iterator\s*\(\s*\)\s*\.\s*next\s*\(\s*\))$/);
    if (unwrap) {
      if (sets.coll.has(unwrap[1]) || sets.alias.has(unwrap[1]))
        groupFail(unwrap[1]);
      if (sets.pageColl.has(unwrap[1]) || sets.page.has(unwrap[1]))
        pageCheck(unwrap[1], method, args, animate);
      return;
    }
    if (/\.animate\s*\(\s*\)$/.test(r)) {
      resolveReceiver(r.replace(/\.animate\s*\(\s*\)$/, ""),
        method, args, true);
      return;
    }
    if (/\bfindView(?:ById|WithTag)\s*\(/.test(r)) {
      groupFail("findViewById result");
      return;
    }
    const ma = mentionsValue(r, sets.alias) ||
      mentionsValue(r, sets.coll);
    const mp = mentionsValue(r, sets.page) ||
      mentionsValue(r, sets.pageColl);
    if (ma) groupFail(ma);
    if (mp) pageCheck(mp, method, args, animate);
  };
  const events = [];
  // Assignments/declarations; RHS runs to the top-level ; or ,
  // (switch-expression and lambda bodies keep their inner ;).
  for (const m of clean.matchAll(
      /(?<![\w.])(?:this\.)?(\w+)(\s*\[[^\]]*\])?\s*=(?![=])/g)) {
    const eqEnd = m.index + m[0].length;
    let d = 0, end = clean.length;
    for (let i = eqEnd; i < clean.length; i++) {
      const ch = clean[i];
      if ("([{".includes(ch)) d++;
      else if (")]}".includes(ch)) {
        if (d === 0) { end = i; break; }
        d--;
      } else if ((ch === ";" || ch === ",") && d === 0) {
        end = i; break;
      }
    }
    events.push({ at: m.index,
      kind: m[2] ? "collectAssign" : "assign", name: m[1],
      rhs: clean.slice(eqEnd, end).trim() });
  }
  for (const m of clean.matchAll(
      /\bfor\s*\(\s*(?:final\s+)?[\w<>\[\].]+\s+(\w+)\s*:\s*/g)) {
    const open = clean.indexOf("(", m.index);
    const inner = callArg(clean, open);
    events.push({ at: m.index, kind: "foreach", name: m[1],
      rhs: inner.slice(inner.indexOf(":") + 1).trim() });
  }
  // v298 C2: LayoutParams margin fields are inset spellings on
  // the params object (contentLp.leftMargin, a group params
  // chain via getLayoutParams()); horizontal fields on a page
  // params object are red, vertical margins stay legal.
  // v299 root cause 2: width/height/gravity field writes are
  // page geometry on the same params object (contentLp.width
  // narrows the column after construction).
  for (const m of clean.matchAll(
      /\.(leftMargin|rightMargin|topMargin|bottomMargin|marginStart|marginEnd|width|height|gravity)\s*(?:\+|-)?=\s*([^;]+);/g))
    events.push({ at: m.index, kind: "banned",
      recv: receiverBefore(clean, m.index), method: m[1],
      args: m[2], animate: false });
  const directRe = new RegExp(`^(?:${GROUP_BANNED})$`);
  const animateRe = new RegExp(`^(?:${ANIMATE_BANNED})$`);
  // v299 root cause 3: every dotted call is an event, so a
  // tainted receiver's method can be whitelist-judged
  // fail-closed instead of denylist-matched.
  for (const m of clean.matchAll(/\.(\w+)\s*\(/g)) {
    const method = m[1];
    const open = m.index + m[0].length - 1;
    const args = callArg(clean, open);
    const recv = receiverBefore(clean, m.index);
    if (method === "add" || method === "addAll" || method === "put")
      events.push({ at: m.index, kind: "collect", recv, args });
    else if (method === "accept" || method === "apply")
      events.push({ at: m.index, kind: "apply", recv, args });
    else
      events.push({ at: m.index, kind: "dotted", recv, method,
        args, direct: directRe.test(method) ||
          ["getParent", "getLayoutParams", "getAnimationMatrix",
           "getMatrix"].includes(method),
        animateFamily: animateRe.test(method) });
  }
  for (const m of clean.matchAll(/(?<![\w.])(\w+)\s*\(/g)) {
    // A known helper name with a dangerous overload is not
    // trusted: handing it the group is still red (root cause 1).
    if (KNOWN_CALLS.has(m[1]) &&
        !(ctx && ctx.dangerousMethods.has(m[1]))) continue;
    if (/\bnew\s*$/.test(clean.slice(Math.max(0, m.index - 6), m.index)))
      continue;
    if (clean.slice(Math.max(0, m.index - 2), m.index) === "::")
      continue;
    const open = m.index + m[0].length - 1;
    events.push({ at: m.index, kind: "helperBare", name: m[1],
      args: callArg(clean, open) });
  }
  // Dangerous lambdas applied inline (Stream/List forEach, a
  // click listener on the group itself, unknown bare helper).
  // Assignment-form lambdas are classified as danger taint and
  // caught at accept/apply.
  for (const m of clean.matchAll(/->/g)) {
    const before = clean.slice(Math.max(0, m.index - 140), m.index)
      .trimEnd();
    const pm = before.match(/\(([^()]*)\)$/) ||
      before.match(/(\w+)$/);
    if (!pm) continue;
    const param = pm[1].split(",").pop().trim().split(/\s+/).pop();
    if (!/^[A-Za-z_]\w*$/.test(param) ||
        param === "case" || param === "default") continue;
    let i = m.index + 2;
    while (i < clean.length && /\s/.test(clean[i])) i++;
    let lbody;
    if (clean[i] === "{") {
      let d = 0, j = i;
      for (; j < clean.length; j++) {
        if (clean[j] === "{") d++;
        else if (clean[j] === "}" && --d === 0) break;
      }
      lbody = clean.slice(i, j + 1);
    } else {
      let d = 0, j = i;
      for (; j < clean.length; j++) {
        const ch = clean[j];
        if ("([{".includes(ch)) d++;
        else if (")]}".includes(ch)) {
          if (d === 0) break;
          d--;
        } else if ((ch === "," || ch === ";") && d === 0) break;
      }
      lbody = clean.slice(i, j);
    }
    if (!lambdaDanger(param, lbody)) continue;
    const paramStart = m.index - (before.length -
      before.lastIndexOf(pm[0]));
    const segStart = Math.max(clean.lastIndexOf(";", paramStart - 1),
      clean.lastIndexOf("{", paramStart - 1),
      clean.lastIndexOf("}", paramStart - 1));
    const stack = [];
    for (let j = segStart + 1; j < paramStart; j++) {
      if (clean[j] === "(") {
        const head = clean.slice(segStart + 1, j).trimEnd();
        const nm = head.match(/(\w+)$/);
        const name = nm ? nm[1] : "";
        const dot = nm ? segStart + 1 + head.length - name.length - 1
          : -1;
        stack.push({ name,
          recv: dot >= 0 && clean[dot] === "."
            ? receiverBefore(clean, dot) : null });
      } else if (clean[j] === ")") stack.pop();
    }
    if (!stack.length) continue;
    const top = stack[stack.length - 1];
    const bad = lbody.match(new RegExp(
      `\\b${param}\\s*\\.\\s*(${GROUP_BANNED})\\s*\\(`));
    events.push({ at: m.index, kind: "lambda", recv: top.recv,
      bareName: top.recv ? null : top.name,
      method: bad ? bad[1] : "setPadding" });
  }
  events.sort((a, b) => a.at - b.at);
  const shadowDanger = new Set();
  const taintedArg = (args) =>
    mentionsValue(args, sets.alias) || mentionsValue(args, sets.coll) ||
    mentionsValue(args, sets.page) ||
    mentionsValue(args, sets.pageColl);
  // Receiver classes for the fail-closed whitelist (root
  // cause 3): group/page/animator taint of the receiver
  // expression, through casts, carriers and animate() chains.
  const receiverClasses = (recv) => {
    const r = stripCasts(recv);
    const cls = new Set();
    const base = (/^\w+$/.test(r) ? r : null) ||
      (r.match(/^(\w+)(?:\s*\[|\s*\.\s*get\s*\(|\s*\.\s*iterator)/) ||
        [])[1] || null;
    if (base) {
      if (sets.alias.has(base) || sets.coll.has(base)) cls.add("group");
      if (sets.page.has(base) || sets.pageColl.has(base))
        cls.add("page");
      if (sets.animator.has(base)) cls.add("animator");
    }
    const callRecv = r.match(/^(?:[\w.]+\.)?(\w+)\s*\(/);
    if (callRecv && ctx && ctx.containerReturning.has(callRecv[1]))
      cls.add(ctx.containerReturning.get(callRecv[1]));
    if (/\.animate\s*\(\s*\)/.test(r)) {
      const head = r.slice(0, r.indexOf(".animate"));
      if (mentionsValue(head, sets.alias) ||
          mentionsValue(head, sets.coll) ||
          mentionsValue(head, sets.page) ||
          mentionsValue(head, sets.pageColl) ||
          (base && (sets.alias.has(base) || sets.page.has(base))))
        cls.add("animator");
    } else if (!base) {
      if (mentionsValue(r, sets.alias) || mentionsValue(r, sets.coll))
        cls.add("group");
      if (mentionsValue(r, sets.page) ||
          mentionsValue(r, sets.pageColl)) cls.add("page");
    }
    return cls;
  };
  for (const e of events) {
    if (e.kind === "assign") {
      if (["content", "scroll", "root", "wrap", "contentLp"]
          .includes(e.name) && sets.page.has(e.name)) {
        sets.page.add(e.name);
        continue;
      }
      const kinds = classify(e.rhs);
      if (/^group\(\)$/.test(e.rhs)) {
        kinds.add("alias");
        seeds++;
      }
      // Root cause 1: storing a group/page container in a
      // field escapes the region; page fields are the only
      // registered carriers.
      if (ctx && ctx.fieldNames.has(e.name) &&
          !PAGE_FIELDS.has(e.name) &&
          ["alias", "page", "coll", "pageColl"]
            .some((k) => kinds.has(k)))
        fail(`group/page container stored in field ${e.name} ` +
             `in ${where} (field carriers are root/scroll/content only)`);
      if (!isConditional(e.at)) {
        for (const set of Object.values(sets)) set.delete(e.name);
        if (ctx && ctx.fieldDanger.has(e.name) && !kinds.has("danger"))
          shadowDanger.add(e.name);
        else shadowDanger.delete(e.name);
      }
      for (const k of kinds) sets[k].add(e.name);
    } else if (e.kind === "collectAssign") {
      if (ctx && ctx.fieldNames.has(e.name) && taintedArg(e.rhs))
        fail(`group/page container stored in field ${e.name} ` +
             `in ${where} (field carriers are root/scroll/content only)`);
      if (mentionsValue(e.rhs, sets.alias) ||
          mentionsValue(e.rhs, sets.coll)) sets.coll.add(e.name);
      if (mentionsValue(e.rhs, sets.page) ||
          mentionsValue(e.rhs, sets.pageColl)) sets.pageColl.add(e.name);
    } else if (e.kind === "foreach") {
      const kinds = classify(e.rhs);
      if (kinds.has("coll") || kinds.has("alias"))
        sets.alias.add(e.name);
      if (kinds.has("pageColl") || kinds.has("page"))
        sets.page.add(e.name);
    } else if (e.kind === "collect") {
      const recv = stripCasts(e.recv);
      if (/^\w+$/.test(recv)) {
        if (ctx && ctx.fieldNames.has(recv) && taintedArg(e.args))
          fail(`group/page container stored in field ${recv} ` +
               `in ${where} (field carriers are root/scroll/content only)`);
        if (mentionsValue(e.args, sets.alias) ||
            mentionsValue(e.args, sets.coll)) sets.coll.add(recv);
        if (mentionsValue(e.args, sets.page) ||
            mentionsValue(e.args, sets.pageColl))
          sets.pageColl.add(recv);
        if (mentionsValue(e.args, sets.danger) ||
            (ctx && [...ctx.fieldDanger].some((n) =>
              new RegExp(`\\b${n}\\b`).test(e.args))))
          sets.danger.add(recv);
      }
    } else if (e.kind === "apply") {
      const recv = stripCasts(e.recv);
      const fieldHit = ctx && ([...ctx.fieldDanger].some((name) =>
        !shadowDanger.has(name) &&
        new RegExp(`\\b${name}\\b`).test(recv)) ||
        [...ctx.dangerousMethods].some((name) =>
          !KNOWN_CALLS.has(name) &&
          new RegExp(`\\b${name}\\s*\\(`).test(recv)));
      if ((sets.danger.has(recv) || fieldHit) && taintedArg(e.args))
        fail(`caller-side group card/inset via dangerous lambda ` +
             `${recv} in ${where} (full-bleed only)`);
    } else if (e.kind === "banned") {
      resolveReceiver(e.recv, e.method, e.args, e.animate);
    } else if (e.kind === "dotted") {
      const cls = receiverClasses(e.recv);
      if (cls.size) {
        if (e.direct)
          resolveReceiver(e.recv, e.method, e.args, false);
        else if (e.animateFamily && cls.has("animator"))
          resolveReceiver(e.recv, e.method, e.args, true);
        else if (![...cls].some((c) =>
            RECEIVER_WHITELIST[c].has(e.method)))
          fail(`unregistered method on ` +
               `${[...cls].join("/")} receiver via ${e.method} ` +
               `in ${where} (receiver whitelist, full-bleed only)`);
      }
      // Reparenting a group/page container under new layout
      // params is the narrow-column spelling (root cause 2);
      // assembly adds rows/text to containers, never the
      // container itself inside a scanned region.
      if (e.method === "addView" &&
          taintedArg(splitTop(e.args)[0] || "")) {
        const recvName = stripCasts(e.recv).replace(/^this\./, "");
        const child = (splitTop(e.args)[0] || "").trim();
        const lp = (splitTop(e.args)[1] || "").trim();
        const assembly = where === "build" &&
          [["wrap", "content"], ["scroll", "wrap"],
           ["root", "scroll"]].some(([r, c]) =>
            recvName === r && child === c) &&
          (lp === "" || lp === "contentLp" ||
           /^new (?:[\w.]+\.)?LayoutParams\(-1, -1\)$/.test(lp));
        if (!assembly)
          fail(`group/page container reparented via addView ` +
               `in ${where} (full-bleed only)`);
      }
      if (!SAFE_DOTTED.has(e.method)) {
        if (/\bfindView(?:ById|WithTag)\s*\(/.test(e.args))
          fail(`helper handed findViewById result in ${where}: ${e.method}`);
        if (mentionsValue(e.args, sets.alias) ||
            mentionsValue(e.args, sets.coll))
          fail(`helper handed group container in ${where}: ${e.method}`);
        if (mentionsValue(e.args, sets.page) ||
            mentionsValue(e.args, sets.pageColl))
          fail(`helper handed page container in ${where}: ${e.method}`);
      }
    } else if (e.kind === "helperBare") {
      const name = e.name;
      if (/\bfindView(?:ById|WithTag)\s*\(/.test(e.args))
        fail(`helper handed findViewById result in ${where}: ${name}`);
      if (mentionsValue(e.args, sets.alias) ||
          mentionsValue(e.args, sets.coll))
        fail(`helper handed group container in ${where}: ${name}`);
      if (mentionsValue(e.args, sets.page) ||
          mentionsValue(e.args, sets.pageColl))
        fail(`helper handed page container in ${where}: ${name}`);
    } else if (e.kind === "lambda") {
      if (e.recv)
        resolveReceiver(e.recv, e.method,
          "dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0", false);
      else if (e.bareName && !KNOWN_CALLS.has(e.bareName))
        fail(`dangerous lambda handed to unknown helper in ` +
             `${where}: ${e.bareName}`);
    }
  }
  return seeds;
}

// U03 E5: constant-fold string/char literal concatenation so a
// split spelling ("mono" + "space", 'm' + "onospace", octal or
// unicode escapes inside the literals) is judged by the value
// it builds, not by its literal fragments. Non-literal carriers
// (StringBuilder, char[], format/join/substring, a constant
// reference) are caught at the Typeface.create whitelist below,
// which only accepts a registered family literal.
function unescapeJavaLiteral(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|[0-7]{1,3}|.)/g, (m, g) => {
    if (g[0] === "u") return String.fromCharCode(parseInt(g.slice(1), 16));
    if (/^[0-7]/.test(g)) return String.fromCharCode(parseInt(g, 8));
    return { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f",
             '"': '"', "'": "'", "\\": "\\" }[g] ?? g;
  });
}
function foldStringConcat(src) {
  const lit = String.raw`"(?:\\.|[^"\\])*"`;
  const chr = String.raw`'(?:\\.|[^'\\])'`;
  const re = new RegExp(
    `\\(?\\s*(${lit}|${chr})\\s*\\)?\\s*\\+\\s*\\(?\\s*(${lit}|${chr})\\s*\\)?`,
    "g");
  let out = src;
  for (let pass = 0; pass < 20; pass++) {
    let changed = false;
    out = out.replace(re, (m, a, b) => {
      if (a[0] === "'" && b[0] === "'") return m; // int addition
      changed = true;
      return JSON.stringify(unescapeJavaLiteral(a.slice(1, -1)) +
                            unescapeJavaLiteral(b.slice(1, -1)));
    });
    if (!changed) break;
  }
  return out;
}

export function checkGithubV286(javaRaw, tokens, appJs, overview, docs) {
  const fail = (msg) => { throw new Error("github-v286: " + msg); };
  const java = stripComments(javaRaw);
  const C = tokens.constants;

  // --- tokens: exact set + values locked in the guard (no synced drift)
  if (tokens.version !== "v286") fail("tokens version must be v286");
  if (JSON.stringify(Object.keys(C).sort()) !==
      JSON.stringify(Object.keys(EXPECTED_CONSTANTS).sort()))
    fail("tokens constants set drifted from the v286 lock");
  for (const [k, v] of Object.entries(EXPECTED_CONSTANTS))
    if (C[k] !== v) fail(`tokens ${k}=${C[k]} != locked ${v}`);
  if (JSON.stringify(tokens.colors) !== JSON.stringify(EXPECTED_COLORS))
    fail("tokens colors drifted from the v286 lock");
  if (!Array.isArray(tokens.deviations) || tokens.deviations.length < 3)
    fail("tokens deviations must register glyph/wide/boundary deviations");
  const typeScale = [C.T_TITLE_SP, C.T_HEADLINE17_SP, C.T_ROW_SP,
    C.T_GROUP_HEADER_SP, C.T_ACCOUNT_SUB_SP, C.T_FOOTNOTE_SP];
  if (JSON.stringify(typeScale) !== JSON.stringify([22, 17, 16, 14, 13.5, 13]))
    fail("type scale must stay 22/17/16/14/13.5/13");
  if (C.T_PAGE_MARGIN + C.T_ICON_TILE + C.T_ICON_TITLE_GAP !== C.T_LABEL_X)
    fail("label x must be margin+tile+gap");
  if (390 - C.T_PAGE_MARGIN !== 374) fail("right edge must be x374 at 390dp");
  if (C.T_SEGMENTED_WIDTH !== 168 || C.T_SEGMENTED_HEIGHT !== 48 ||
      C.T_SEGMENTED_HEIGHT - 2 * C.T_SEGMENTED_INSET !== 44)
    fail("segmented must be 168x48 container, 44 segment touch height");

  // --- radius system: one ladder, concentric nesting, true
  // continuous curvature (维护者 2026-12-25 direction confirmed).
  // Ladder by surface size; square-ish tiles/icons ~0.22 ratio.
  const ladder = [C.T_ICON_TILE_RADIUS, C.T_SEGMENTED_RADIUS_INNER,
    C.T_SEGMENTED_RADIUS_OUTER, C.T_EMPTY_ICON_RADIUS,
    C.T_BRAND_ICON_RADIUS, C.T_ALERT_RADIUS, C.T_SHEET_RADIUS];
  if (JSON.stringify(ladder) !== JSON.stringify([7, 8, 10, 12, 14, 16, 20]))
    fail("radius ladder drifted: " + ladder.join("/"));
  if (C.T_PRIMARY_BUTTON_RADIUS !== C.T_BRAND_ICON_RADIUS)
    fail("primary button radius must share the r14 ladder rung");
  if (C.T_SEGMENTED_RADIUS_INNER !==
      C.T_SEGMENTED_RADIUS_OUTER - C.T_SEGMENTED_INSET)
    fail("segmented corners must be concentric (inner = outer - inset)");
  for (const [r, size] of [[C.T_ICON_TILE_RADIUS, C.T_ICON_TILE],
      [C.T_EMPTY_ICON_RADIUS, C.T_EMPTY_ICON],
      [C.T_BRAND_ICON_RADIUS, C.T_BRAND_ICON]])
    if (r / size < 0.20 || r / size > 0.24)
      fail(`tile/icon radius ratio off system: ${r}/${size}`);
  if (C.T_CURVE_EXPONENT_X100 !== 400)
    fail("continuous-curvature exponent must stay n=4.0");
  if (!tokens.radiusSystem || !/superellipse/.test(tokens.radiusSystem) ||
      !/concentric/.test(tokens.radiusSystem))
    fail("tokens radiusSystem must register ladder/concentric/superellipse");
  for (const banned of ["circular-arc corners", "corner-shape"])
    if (!(tokens.banned || []).some((b) => b.includes(banned)))
      fail("tokens banned must list: " + banned);

  // --- Java constants mirror tokens exactly, none dead
  const javaConsts = {};
  for (const m of java.matchAll(
      /static final (?:int|float) (T_\w+) = ([\d.]+)f?;/g))
    javaConsts[m[1]] = parseFloat(m[2]);
  if (JSON.stringify(Object.keys(javaConsts).sort()) !==
      JSON.stringify(Object.keys(C).sort()))
    fail("Java T_ constants set != tokens constants set");
  for (const [k, v] of Object.entries(C))
    if (javaConsts[k] !== v) fail(`Java ${k}=${javaConsts[k]} != tokens ${v}`);
  for (const k of Object.keys(C)) {
    const uses = count(java, new RegExp(`\\b${k}\\b`, "g"));
    if (uses < 2) fail(`dead constant ${k} (comment mentions do not count)`);
  }
  if (!/github-native-tokens-v286\.json/.test(javaRaw))
    fail("Java header must point at tokens v286");

  // --- no hardcoded sizes / raw px
  if (/\bdp\(\s*\(?\s*\d/.test(java)) fail("hardcoded dp() size");
  for (const m of java.matchAll(/setPadding\(([^)]*)\)/g))
    if (/(^|,)\s*[1-9]\d*\s*(,|$)/.test(m[1]))
      fail("raw px padding: " + m[0]);
  // v299 E-N2: setTextSize is site-registered in
  // scanCrossMember (member + argument), not T_-shape based.
  for (const m of java.matchAll(/\bui\(([^,]+),\s*([^,]+),/g))
    if (!/^T_\w+$/.test(m[2].trim()) && m[2].trim() !== "float sp")
      fail("ui() size must be a T_ constant, got " + m[2]);
  for (const m of java.matchAll(/\bbrand\(([^,]+),/g))
    if (!/^"(?:git|gitgit)"$/.test(m[1].trim()) && m[1].trim() !== "String s")
      fail("serif brand() leaked to " + m[1]);
  if (count(java, /Typeface\.BOLD/g) > 2)
    fail("Typeface.BOLD injected outside brand()/sans fallback");
  // W_BOLD/W_SEMIBOLD are site-registered in scanCrossMember
  // (v300); the old count slack let one extra W_BOLD through.
  // S05 zero tolerance is enforced with the group scan below:
  // no mono() text helper exists any more.

  // --- icons: official paths, every registered icon used, rows unique
  const appPaths = new Set([...appJs.matchAll(/"([Mm][^"]{20,})"/g)]
    .map((m) => createHash("sha256").update(m[1]).digest("hex").slice(0, 16)));
  const registry = {};
  for (const m of java.matchAll(/OCT\.put\("(\w+)", "([^"]+)"\)/g)) {
    const h = createHash("sha256").update(m[2]).digest("hex").slice(0, 16);
    if (!appPaths.has(h) && !EXTRA_ICON_HASHES.has(h))
      fail(`icon ${m[1]} path is not an official Octicons path`);
    registry[m[1]] = h;
  }
  const noRegistry = java.replace(/OCT\.put\("\w+", "[^"]+"\);/g, "");
  for (const name of Object.keys(registry))
    if (!new RegExp(`"${name}"`).test(noRegistry))
      fail(`dead icon ${name} registered but never used`);
  // row icons: channel cases + literal row calls + rec kinds + avatar +
  // sign-out danger row + empty-state icon; chevron/back/check excluded.
  const rowIcons = [];
  const channelIconBody = (java.match(
    /private String channelIcon[\s\S]*?private String channelLabel/) || [""])[0];
  if (!channelIconBody) fail("channelIcon/channelLabel functions missing");
  for (const m of channelIconBody.matchAll(/case "(\w+)": return "(\w+)";/g))
    rowIcons.push(canon(m[2]));
  for (const m of java.matchAll(
      /\b(?:navRow|switchRow|valueRow|actionRow)\(\w+, "(\w+)"/g))
    rowIcons.push(canon(m[1]));
  const recKinds = java.match(/String\[\] recKinds = \{([^}]*)\}/);
  if (!recKinds) fail("recKinds table missing");
  for (const m of recKinds[1].matchAll(/"(\w+)"/g)) rowIcons.push(canon(m[1]));
  if (/new IconView\("person", glyph\(\), true\)/.test(java))
    rowIcons.push("person");
  if (/dangerRow\(acc,/.test(java) && /rowBase\(g, "signOut"\)/.test(java))
    rowIcons.push("signOut");
  const emptyIcon = java.match(/IconView stateIcon = new IconView\("(\w+)"/);
  if (emptyIcon) rowIcons.push(canon(emptyIcon[1]));
  // shield: zero-state row and blocked-authors row are mutually
  // exclusive branches, never on screen together; count once.
  const deduped = rowIcons.filter((v, i) => v !== "shield" || rowIcons.indexOf(v) === i);
  const dup = deduped.filter((v, i) => deduped.indexOf(v) !== i);
  if (dup.length) fail("duplicate row icons on settings page: " + dup.join(","));
  for (const name of rowIcons)
    if (!registry[name] && !Object.values(KIND_SYNONYMS).includes(name))
      fail("row icon not in registry: " + name);

  // --- neutral tiles only: no kind-coloured tiles, glyph colour locked
  const onDraw = java.match(/protected void onDraw\(Canvas c\) \{([\s\S]*?)\n        \}/);
  if (!onDraw) fail("IconView.onDraw missing");
  if (/kind\.equals|switch \(kind\)|0xFF[0-9A-Fa-f]{6}|Color\.parseColor/.test(onDraw[1]))
    fail("kind-coloured tile in IconView.onDraw");
  if (!/tile\(\)/.test(onDraw[1]) || !/glyph\(\)/.test(onDraw[1]))
    fail("IconView must paint tile()+glyph() only");
  if (/iconTile\("[^"]+",/.test(java)) fail("iconTile takes no colour argument");
  if (!/private int glyph\(\) \{ return dark \? Color\.parseColor\("#9198A1"\) : Color\.parseColor\("#59636E"\); \}/.test(java))
    fail("glyph() colour changed");
  if (!/private int tile\(\) \{ return dark \? Color\.parseColor\("#2A313A"\) : Color\.parseColor\("#DDE3EA"\); \}/.test(java))
    fail("tile() colour changed");

  // --- S02: old bad forms stay red (review-v292 probes P1/P2/P3/
  // P6/P7/P8). The tokens banned list is executed here, not just
  // written down; deleting the list entry is red too.
  const banned = (tokens.banned || []).join("\n");
  if (!/group cards/.test(banned) || !/green switch/.test(banned))
    fail("tokens banned list must keep group cards + green switch");
  // P1/R01: RenderEffect blurs the view itself, never the backdrop;
  // the top bar is an opaque semantic bg + hairline. No native
  // surface (settings/shell/update) may revive the self-blur form.
  for (const [where, src] of [["settings", java],
      ["main", stripComments(docs.main || "")],
      ["update", stripComments(docs.update || "")]])
    if (/\bRenderEffect\b|createBlurEffect|setRenderEffect/.test(src))
      fail(`R01 self-blur RenderEffect revived in ${where}`);
  if (!/bar\.setBackgroundColor\(bg\(\)\);/.test(java))
    fail("top bar must stay opaque bg() (no blur substitute)");
  // P2/R02: state is written through the tag named reference, never
  // by counting child indices (value=null rows have no value node,
  // so getChildAt(3) is the chevron). The one green getChildAt is
  // mergeRow's a11y traversal; every other use is red.
  for (const m of java.matchAll(/getChildAt\s*\([^)]*\)/g)) {
    const tail = java.slice(m.index, m.index + 80);
    if (!/^getChildAt\s*\(\s*i\s*\)\s*\.setImportantForAccessibility\s*\(/
        .test(tail))
      fail("R02 getChildAt outside mergeRow a11y traversal: " +
           tail.split("\n")[0]);
  }
  if (!/r\.setTag\(v\);/.test(java) ||
      !/updateValue = \(TextView\) upd\.getTag\(\);/.test(java))
    fail("navRow value must stay a tag named reference (R02)");
  const setStatus = methodBody(java, /private void setUpdateStatus\(/);
  if (!/updateValue\.setText\(s\);/.test(setStatus) ||
      /getChildAt/.test(setStatus))
    fail("setUpdateStatus must write updateValue, not a child index");
  // P3: settings rows are label-LEFT / value-RIGHT on the x64 grid
  // (Apple classification layer). U01: the whole alignment scope
  // (row constructors + group header/footer/text factory +
  // renderSettings + private helpers they call) is whitelist-
  // scanned, so numeric/combined/variable gravity, alias receivers
  // and centred helpers are red; CENTER_VERTICAL is the row axis
  // and centred alert/sheet/toast/empty/segmented/about-hero stay
  // green in their own methods.
  const rowBodies = {
    rowBase: methodBody(java, /private LinearLayout rowBase\(/),
    navRow: methodBody(java, /private LinearLayout navRow\(/),
    valueRow: methodBody(java, /private LinearLayout valueRow\(/),
    actionRow: methodBody(java, /private LinearLayout actionRow\(/),
    dangerRow: methodBody(java, /private LinearLayout dangerRow\(/),
    switchRow: methodBody(java, /private LinearLayout switchRow\(/),
  };
  const headerBody = methodBody(java, /private void groupHeader\(/);
  const footerBody = methodBody(java, /private void groupFooter\(/);
  const headerTextBody = methodBody(java,
    /private TextView groupHeaderText\(/);
  const renderSettingsBody = methodBody(java,
    /private void renderSettings\(\)/);
  scanAlignmentScopes(java, { ...rowBodies, groupHeader: headerBody,
    groupFooter: footerBody, groupHeaderText: headerTextBody,
    renderSettings: renderSettingsBody }, fail);
  // U03 F/E: file-level alignment scan (nested/enum/interface/
  // local/top-level helper types, any-modifier outer helpers,
  // anonymous classes, class-level blocks) plus whole-file
  // direction/paragraph-span token bans, which also cover the
  // legitimately centred categories: no category on this page
  // is RTL or paragraph-indented, so those forms have no
  // registered home anywhere in the file.
  scanAlignmentFile(java, fail);
  {
    const cleanJava = blankStrings(java);
    if (/\bLAYOUT_DIRECTION_(?:RTL|LOCALE)\b/.test(cleanJava) ||
        /\bTEXT_DIRECTION_(?:RTL|ANY\w*|FIRST_STRONG\w*)\b/
          .test(cleanJava))
      fail("settings RTL/locale direction form (START stays LEFT)");
    if (/\b(?:LeadingMarginSpan|QuoteSpan|BulletSpan|TabStopSpan|IconMarginSpan|DrawableMarginSpan|LineHeightSpan|TypefaceSpan|ReplacementSpan|MetricAffectingSpan|ParagraphStyle)\b/
        .test(cleanJava))
      fail("settings paragraph-displacement/typeface span form " +
           "(only AlignmentSpan ALIGN_NORMAL is registered)");
  }
  if (!hasGravity(rowBodies.rowBase, "r", "CENTER_VERTICAL"))
    fail("rowBase must stay Gravity.CENTER_VERTICAL");
  for (const name of ["navRow", "valueRow", "actionRow", "dangerRow",
                      "switchRow"])
    if (!hasGravity(rowBodies[name], "t", "START"))
      fail(`${name} title must stay Gravity.START (label x64)`);
  // P6: the switch is self-drawn (switchVisual); a system/Material
  // widget is the banned visual form. The a11y Switch role
  // (setClassName string) is classification and stays green, so
  // judge the code with string literals removed.
  const javaNoStrings = java.replace(/"(?:\\.|[^"\\])*"/g, '""');
  if (/\b(?:Switch|SwitchCompat|MaterialSwitch|ToggleButton)\b/
      .test(javaNoStrings))
    fail("system Switch widget revived (self-drawn switchVisual only)");
  if (!/info\.setClassName\("android\.widget\.Switch"\);/.test(java) ||
      !/final View sw = switchVisual\(on\);/.test(java))
    fail("switch must keep Switch a11y role + switchVisual drawing");
  // P7: switch colour is the blue accent, locked at the function,
  // the track call sites and the hex inventory. Every semantic
  // colour function must equal its tokens entry (dark/light), and
  // every hex literal in the file must be a tokens colour, so a
  // green (#34C759/#30D158) or any off-ledger colour is red
  // wherever it is smuggled in; Color.rgb/ARGB literals likewise.
  const COLOR_FNS = { bg: "bg", surface: "surface", label: "label",
    secondary: "secondary", tertiary: "tertiary", hairline: "hairline",
    tile: "tile", glyph: "glyph", fill: "fill", pressed: "pressed",
    accentFill: "accentFill", accentFillPressed: "accentFillPressed",
    accentText: "accentText", redText: "danger", switchOn: "switchOn",
    switchOff: "switchOff", segmentedSelected: "segmentedSelected" };
  for (const [fn, key] of Object.entries(COLOR_FNS)) {
    const m = java.match(new RegExp(
      `private int ${fn}\\(\\) \\{\\s*return dark \\?\\s*` +
      `Color\\.parseColor\\("([^"]+)"\\)\\s*:\\s*` +
      `Color\\.parseColor\\("([^"]+)"\\);\\s*\\}`));
    if (!m) fail(`semantic colour ${fn}() form changed`);
    if (m[1] !== tokens.colors.dark[key] ||
        m[2] !== tokens.colors.light[key])
      fail(`${fn}()=${m[2]}/${m[1]} != tokens ${key} ` +
           `${tokens.colors.light[key]}/${tokens.colors.dark[key]}` +
           (fn === "switchOn" ? " (green switch banned)" : ""));
  }
  if (count(java, /rounded\(on \? switchOn\(\) : switchOff\(\), T_SWITCH_H \/ 2f\)/g) !== 2)
    fail("switch track must paint switchOn()/switchOff() at both sites");
  const tokenHex = new Set();
  for (const mode of ["light", "dark"])
    for (const v of Object.values(tokens.colors[mode]))
      tokenHex.add(v.toUpperCase());
  for (const v of tokens.colors.brandGradient) tokenHex.add(v.toUpperCase());
  for (const m of java.matchAll(/#[0-9A-Fa-f]{6}\b/g))
    if (!tokenHex.has(m[0].toUpperCase()))
      fail("off-ledger colour literal in settings: " + m[0]);
  if (/\bColor\.rgb\(|\b0x[0-9A-Fa-f]{8}\b/.test(java) ||
      /Color\.argb\(/.test(java.replace(
        /Color\.argb\(T_SCRIM_ALPHA, 0, 0, 0\)/g, "")))
    fail("raw rgb/ARGB colour literal outside the scrim token");
  // P8: a group is a plain full-bleed stack on the page bg; a card
  // background / inset / elevation / margin inside group() is the
  // banned inset-grouped form. Alert/sheet cards elsewhere are a
  // different category and stay green.
  const groupBody = methodBody(java, /private LinearLayout group\(\)/);
  if (!groupBody) fail("group() missing");
  if (new RegExp(`${GROUP_BANNED}|rounded\\(|GradientDrawable|setMargins|\\.leftMargin|\\.rightMargin`)
      .test(groupBody) ||
      new RegExp(`\\.animate\\(\\)\\.(?:${ANIMATE_BANNED})\\s*\\(`)
        .test(groupBody))
    fail("group card background/inset revived in group() (full-bleed only)");
  if (!/g\.setOrientation\(LinearLayout\.VERTICAL\);/.test(groupBody) ||
      !/content\.addView\(g, new LinearLayout\.LayoutParams\(-1, -2\)\);/
        .test(groupBody))
    fail("group() must stay a plain full-width vertical stack");
  // Caller-side variant: surface() card backgrounds belong only to
  // the alert/sheet category (cardBox/cancelCard, 3 sites); a
  // surface card painted on a group/row anywhere else is red, as
  // is any flat setBackgroundColor(surface()).
  if (/setBackgroundColor\(surface\(\)\)/.test(java))
    fail("surface() flat background outside alert/sheet card");
  const surfaceCards = [...java.matchAll(
    /(\w+) = new SquircleLayout\((T_\w+)\);/g)];
  if (surfaceCards.length !== 3 || surfaceCards.some((m) =>
      !/^(?:cardBox|cancelCard)$/.test(m[1]) ||
      !/^T_(?:ALERT|SHEET)_RADIUS$/.test(m[2])) ||
      count(java, /setBackground\(rounded\(surface\(\),/g) !== 1)
    fail("surface() card background outside alert/sheet SquircleLayout: " +
         surfaceCards.map((m) => m[0]).join(" | "));
  // T01 (review-v293 §3) + U01 (review-v294 §1): alignment pins
  // for group header/footer and the account row (the whitelist
  // scope scan above already reds every centred spelling), and
  // the group-card ban covers caller-side paint/inset/elevation
  // on a group() container under any alias, not just group()
  // itself and surface() cards.
  if (!hasGravity(headerBody, "h", "START"))
    fail("groupHeader must stay Gravity.START");
  if (!hasGravity(footerBody, "f", "START"))
    fail("groupFooter must stay Gravity.START");
  if (!hasGravity(renderSettingsBody, "name", "START") ||
      !hasGravity(renderSettingsBody, "sub", "START") ||
      !hasGravity(renderSettingsBody, "accRow", "CENTER_VERTICAL"))
    fail("account row must stay LEFT (name/sub START, row CENTER_VERTICAL)");
  // v299: cross-member model first (field danger set,
  // dangerous methods, field carriers), then region scans
  // consume it so taint/danger propagate across members.
  const memberCtx = memberContext(java);
  scanCrossMember(java, fail, memberCtx);
  const groupSeeds =
    scanGroupCallers(renderSettingsBody, "renderSettings", fail,
                     undefined, memberCtx) +
    scanGroupCallers(methodBody(java, /private void renderAbout\(\)/),
                     "renderAbout", fail, undefined, memberCtx);
  // v298 C1-C3: build() assembles the page chain, so it is a
  // page-container region too (wrap padding, contentLp margins,
  // content clip/transform, and aliases of any of them). Root
  // is excluded: the insets listener pads it by the system bars.
  scanGroupCallers(methodBody(java, /private void build\(/),
    "build", fail, ["content", "scroll", "wrap", "contentLp"],
    memberCtx);
  if (groupSeeds < 8)
    fail("group() callers not found: " + groupSeeds);
  // The group container also reaches row constructors as their
  // first parameter g; painting/insetting it there is the same
  // caller-side card.
  for (const [name, body] of Object.entries({ ...rowBodies,
      fieldRow: methodBody(java, /private void fieldRow\(/),
      emptyState: methodBody(java, /private void emptyState\(/) })) {
    // v299 root cause 3: the g parameter is a group receiver;
    // only addView is registered on it in row constructors.
    for (const m of blankStrings(body).matchAll(/\bg\.(\w+)\s*\(/g))
      if (m[1] !== "addView")
        fail(`caller-side group card/inset via g parameter ` +
             `${m[1]} in ${name} (receiver whitelist)`);
    if (new RegExp(`\\bg\\.animate\\(\\)\\.(?:${ANIMATE_BANNED})\\s*\\(`)
        .test(body))
      fail(`caller-side group card/inset via g parameter in ${name}`);
  }
  // U02 C, whole file: page containers take no horizontal inset
  // anywhere (build/render included). Vertical padding and
  // scrollTo(0, y) stay legal; root is exempt here because the
  // window-insets listener pads it by the system bars.
  // v298 C1-C4/D3: the chain includes wrap and contentLp;
  // clip bounds, animation matrix, layout-params replacement,
  // id seeding and margin spellings are inset forms with no
  // registered home on any of them, and the animate() relative
  // (*By) forms are the same transform family.
  {
    const cleanJava = blankStrings(java);
    for (const m of cleanJava.matchAll(
        /\b(content|scroll|wrap)\.(setPadding\w*|setTranslationX|setScaleX|setRotation\w*|setPivotX|setPivotY|setX|setLayoutDirection|setTextDirection|startAnimation|setAnimation|setAnimationMatrix|getAnimationMatrix|getMatrix|setClipBounds|setLayoutParams|setId|offsetLeftAndRight|setLeft|setRight|setScrollX|scrollTo|scrollBy)\s*\(/g)) {
      const a = splitTop(callArg(cleanJava, m.index + m[0].length - 1));
      const horiz = m[2].startsWith("setPadding")
        ? a[0].trim() !== "0" || (a[2] || "0").trim() !== "0"
        : ["setTranslationX", "setScaleX", "setX",
           "offsetLeftAndRight", "setLeft", "setRight",
           "setScrollX", "scrollTo", "scrollBy"].includes(m[2])
          ? a[0].trim() !== "0"
          : true;
      if (horiz)
        fail(`page container horizontal inset on ${m[1]} via ` +
             `${m[2]} (full-bleed only)`);
    }
    for (const m of cleanJava.matchAll(
        /\b(content|scroll|wrap)\.animate\(\)\.(translationX(?:By)?|scaleX(?:By)?|rotation\w*|pivotX|pivotY|x(?:By)?)\s*\(/g))
      if (callArg(cleanJava, m.index + m[0].length - 1).trim() !== "0")
        fail(`page container horizontal inset on ${m[1]} via ` +
             `animate().${m[2]} (full-bleed only)`);
    // contentLp: horizontal margins (field or setter spelling)
    // inset the column; vertical margins stay legal. Its one
    // gravity assignment is the wide-column centring.
    for (const m of cleanJava.matchAll(
        /\bcontentLp\.(leftMargin|rightMargin|marginStart|marginEnd)\s*(?:\+|-)?=\s*([^;]+);/g))
      if (m[2].trim() !== "0")
        fail(`page container horizontal inset on contentLp via ` +
             `${m[1]} (full-bleed only)`);
    for (const m of cleanJava.matchAll(
        /\bcontentLp\.(setMargins|setMarginStart|setMarginEnd)\s*\(/g)) {
      const a = splitTop(callArg(cleanJava, m.index + m[0].length - 1));
      const horiz = m[1] === "setMargins"
        ? a[0].trim() !== "0" || (a[2] || "0").trim() !== "0"
        : a[0].trim() !== "0";
      if (horiz)
        fail(`page container horizontal inset on contentLp via ` +
             `${m[1]} (full-bleed only)`);
    }
    const contentLpGravity = [...cleanJava.matchAll(
      /\bcontentLp\.gravity\s*=\s*([^;]+);/g)];
    if (contentLpGravity.length !== 1 ||
        contentLpGravity[0][1].trim() !== "Gravity.CENTER_HORIZONTAL")
      fail("contentLp gravity must stay the one wide-column " +
           "CENTER_HORIZONTAL assignment");
    // v298 A1/E2/E3 whole-file classification bans: no id
    // lookup (programmatic page, named references only) and no
    // text-morph spellings (horizontal text scale / letter
    // spacing have no registered home; type scale and leading
    // are the registered text classification).
    if (/\bfindView(?:ById|WithTag)\s*\(/.test(cleanJava))
      fail("findViewById view-tree lookup (named references only)");
    if (/\bsetTextScaleX\s*\(/.test(cleanJava))
      fail("setTextScaleX text morph (no registered classification)");
    if (/\bsetLetterSpacing\s*\(/.test(cleanJava))
      fail("setLetterSpacing text morph (no registered classification)");
  }
  // Flat semantic paint: only the page bg and hairlines may
  // flat-fill a view. A flat tile()/fill()/surface()/pressed()
  // slab is a card by another name (icon tiles paint via
  // ContinuousDrawable/rounded(), avatar via rounded(tile())).
  for (const m of java.matchAll(/setBackgroundColor\((\w+)\(\)\)/g))
    if (!["bg", "hairline"].includes(m[1]))
      fail(`flat ${m[1]}() background slab (card/tile paint banned)`);
  // S05 closed (v296): counts and the version line are UI text
  // (sans + tnum, like the blocked-authors "位" value and the
  // check-update version value already were). The registry is
  // empty and zero-tolerance: no mono() text helper, no
  // monoValue switch, and monospace typeface only on the
  // fieldRow technical input (API url / model / key). Any new
  // mono text site is red by construction.
  {
    const cleanJava = blankStrings(java);
    if (/\bmono\s*\(/.test(cleanJava))
      fail("S05 mono() text helper revived (counts/version are sans)");
    if (/\bmonoValue\b/.test(cleanJava))
      fail("S05 monoValue switch revived (value rows are always sans)");
    if (/Typeface\.MONOSPACE/.test(cleanJava))
      fail("S05 Typeface.MONOSPACE outside fieldRow technical input");
    // U03 E5: judge the folded value, so "mono" + "space" (or a
    // constant defined that way) counts as a monospace site
    // wherever it is spelled; and Typeface.create/setTypeface
    // only accept registered forms, so StringBuilder / char[] /
    // format / join / substring / constant-reference carriers
    // and unregistered font loaders are red by construction.
    const folded = foldStringConcat(java);
    const monoSites = [...folded.matchAll(/"monospace"/g)];
    const fieldBody = methodBody(folded, /private void fieldRow\(/);
    if (monoSites.length !== 1 ||
        !fieldBody.includes('Typeface.create("monospace"'))
      fail("S05 monospace typeface must live only in fieldRow: " +
           monoSites.length);
    // v298 E4: family literals are pinned to their registered
    // site, like monospace. "serif" lives only in brand() (the
    // wordmark/git glyph) and "sans-serif" only in sans() (the
    // UI text helper, two API branches); swapping the sans()
    // family to serif would serif the whole UI while every
    // literal stayed in the create whitelist. Folded spelling
    // counts, so a concatenated family is judged by its value.
    const serifSites = [...folded.matchAll(/"serif"/g)];
    const brandBody = methodBody(folded, /private TextView brand\(/);
    if (serifSites.length !== 1 ||
        !brandBody.includes('Typeface.create("serif"'))
      fail("serif typeface must live only in brand: " +
           serifSites.length);
    const sansSites = [...folded.matchAll(/"sans-serif"/g)];
    const sansBody = methodBody(folded, /private Typeface sans\(/);
    if (sansSites.length !== 2 ||
        count(sansBody, /"sans-serif"/g) !== 2)
      fail("sans-serif typeface must live only in sans(): " +
           sansSites.length);
    for (const m of cleanJava.matchAll(/(?:[\w.]+\.)?Typeface\.create\s*\(/g)) {
      const arg = splitTop(callArg(java, m.index + m[0].length - 1))[0]
        .trim();
      if (!/^"(?:sans-serif|serif|monospace)"$/.test(arg) &&
          !/^(?:[\w.]+\.)?Typeface\.create\s*\(/.test(arg))
        fail("S05 Typeface.create family must be a registered " +
             `literal (sans-serif/serif/fieldRow monospace): ${arg}`);
    }
    for (const m of cleanJava.matchAll(/\.setTypeface\s*\(/g)) {
      const arg = splitTop(callArg(java, m.index + m[0].length - 1))[0]
        .trim();
      if (!/^sans\s*\(/.test(arg) &&
          !/^(?:[\w.]+\.)?Typeface\.create\s*\(/.test(arg))
        fail(`S05 setTypeface must be sans()/Typeface.create: ${arg}`);
    }
    if (/\b(?:Typeface\.Builder|FontFamily|Font\.Builder|createFromAsset|createFromFile|createFromTypeface)\b/
          .test(cleanJava) ||
        /\bgetFont\s*\(/.test(cleanJava))
      fail("S05 unregistered font loader (family classification " +
           "only via Typeface.create literals)");
    if (/private LinearLayout valueRow\([^)]*boolean/.test(cleanJava) ||
        /\bvalueRow\([^;]*?,\s*(?:true|false)\);/s.test(cleanJava))
      fail("S05 valueRow boolean/mono switch revived");
  }

  // --- one login entry, no glyph impersonation, no hand-drawn paths
  if (count(java, /actions\.put\("login"\)/g) !== 1)
    fail("exactly one login action");
  if (/performClick/.test(java)) fail("performClick second-entry path");
  // U01 + v302 (review-v301 N1-N5): reflection would launder
  // every scoped ban above; the settings page has no
  // legitimate reflective call, so the whole family is banned
  // fail-closed as bare tokens (method references included),
  // not the spellings seen so far: class loading (forName /
  // loadClass / defineClass / every ClassLoader), member
  // enumeration singular and plural, access widening,
  // invocation, MethodHandles/VarHandle lookup, reflect
  // types, getClass()/.class entrances, and the class-name
  // construction carriers (Base64 decoding, char/byte-array
  // String construction) that keep a banned class name from
  // ever appearing in plaintext. Comments are stripped and
  // literals blanked, so mentions there and identifiers like
  // className/methodName/fieldCount stay green; naming a
  // local type Method/Field/Class is the accepted tradeoff,
  // same as the Html carrier ban.
  if (/\b(?:getClass|getClassLoader|getSystemClassLoader|loadClass|defineClass|findClass|findLoadedClass|forName|getMethod|getMethods|getDeclaredMethod|getDeclaredMethods|getField|getFields|getDeclaredField|getDeclaredFields|getConstructor|getConstructors|getDeclaredConstructor|getDeclaredConstructors|getDeclaredClasses|getClasses|getEnclosingMethod|getEnclosingConstructor|getEnclosingClass|getDeclaringClass|getSuperclass|getInterfaces|getGenericSuperclass|getGenericInterfaces|getComponentType|getAnnotation|getAnnotations|getDeclaredAnnotation|getDeclaredAnnotations|getAnnotationsByType|getDeclaredAnnotationsByType|getProtectionDomain|getEnumConstants|getRecordComponents|getPermittedSubclasses|getNestMembers|getNestHost|getPackage|getResource|getResourceAsStream|setAccessible|trySetAccessible|canAccess|isAccessible|invoke|invokeExact|invokeWithArguments|newInstance|findStatic|findVirtual|findSpecial|findConstructor|findGetter|findSetter|findStaticGetter|findStaticSetter|findVarHandle|findStaticVarHandle|privateLookupIn|publicLookup|lookup|unreflect|unreflectSpecial|unreflectConstructor|unreflectGetter|unreflectSetter|bindTo|asType|Base64|ClassLoader|DexClassLoader|PathClassLoader|InMemoryDexClassLoader|BaseDexClassLoader|SecureClassLoader|URLClassLoader|MethodHandles|MethodHandle|MethodType|VarHandle|AccessibleObject|InvocationHandler|InvocationTargetException|ReflectiveOperationException|Class|Method|Field|Constructor|Proxy)\b|\.class\b/
      .test(blankStrings(java)) ||
      /\bnew\s+String\s*\(\s*new\s+(?:char|byte)\s*\[|\bString\s*\.\s*(?:valueOf|copyValueOf)\s*\(\s*new\s+char\s*\[/.test(blankStrings(java)))
    fail("reflection in settings (guard-evasion path)");
  // The legitimately centred categories excluded from the
  // alignment scope must not gain an overload that launders a
  // centred settings view through a trusted name.
  for (const name of ALIGN_EXCLUDE) {
    const defs = count(blankStrings(java), new RegExp(
      `private\\s+(?:static\\s+)?[\\w<>\\[\\].]+\\s+${name}\\s*\\(`, "g"));
    if (defs !== (name === "onCreate" ? 0 : 1))
      fail(`centred-category method ${name} definitions drifted: ${defs}`);
  }
  if (/\\u[0-9a-fA-F]{4}/.test(java)) fail("unicode escape glyph");
  // v303 (review-v302 U1-U4 + supplementary): glyph literals
  // are a script whitelist, fail-closed, not a denylist of
  // styled blocks. Allowed: ASCII, Latin-1/Latin Extended-A
  // letters (language autonyms), CJK, kana, hangul syllables,
  // and named common punctuation (fullwidth Chinese
  // punctuation included). Everything else -- small caps,
  // boxed/enclosed letters, combining marks, bidi controls,
  // Roman numerals, mathematical/fullwidth alphanumerics,
  // emoji, unregistered scripts -- is red by construction.
  // Cyrillic/Greek homoglyph scripts have no blanket home:
  // the one registered autonym literal is exempted exact, so
  // replace('a','а') is red while "Русский" stays green.
  // Comments are already stripped; construction carriers
  // (appendCodePoint/toChars/Character.*/(char) cast/octal
  // escapes/new String(array)) are banned in the morph and
  // carrier registries, so the whitelist cannot be spelled
  // around. New language autonym = register its literal here.
  {
    const glyphSrc = java.split('"Русский"').join('""');
    const badGlyph = glyphSrc.match(
      /[^\x00-\x7F\u00A9\u00B7\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u3001\u3002\u3008-\u3011\u3014-\u301F\u3030\u3040-\u30FF\u31F0-\u31FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF01\uFF08\uFF09\uFF0C\uFF0E\uFF1A\uFF1B\uFF1F\uFF3B\uFF3D\uFF5B\uFF5D\uFF5F\uFF60]/u);
    if (badGlyph)
      fail("text glyph outside script whitelist: U+" +
           badGlyph[0].codePointAt(0).toString(16).toUpperCase()
             .padStart(4, "0") +
           " (styled/boxed/combining/bidi/emoji letter " +
           "impersonating an icon or typeface classification)");
    if (/\(char\)\s*\(|\\[0-7]/.test(java))
      fail("glyph construction carrier ((char) cast arithmetic " +
           "/ octal escape, script whitelist fail-closed)");
    if (/\bnew\s+String\s*\(\s*(?!\[)/.test(blankStrings(java)))
      fail("glyph construction carrier (new String from " +
           "array/bytes, script whitelist fail-closed)");
  }
  for (const m of java.matchAll(/\boctPath\(([^)]*)\)/g))
    if (!/^\s*(?:String )?d\s*$/.test(m[1])) fail("inline hand-drawn octPath: " + m[0]);
  if (/drawText|drawCircle|drawLine|drawRect|drawRoundRect/.test(java))
    fail("hand-drawn shape / circular-arc corner revived");
  if (/GradientDrawable|setCornerRadius/.test(java))
    fail("circular-arc GradientDrawable corner revived (continuous curvature only)");
  for (const marker of ["continuousPath(", "class ContinuousDrawable",
      "T_CURVE_EXPONENT_X100 / 100.0", "Paint.ANTI_ALIAS_FLAG",
      "Math.pow(Math.abs(cos), 2.0 / exponent)"])
    if (!java.includes(marker))
      fail("continuous-curvature implementation missing: " + marker);
  if (count(java, /continuousPath\(/g) < 3)
    fail("continuousPath must serve drawable + icon tile (+ definition)");
  if (count(java, /addRoundRect/g) !== 1 ||
      !java.includes("Math.max(16, Math.min(48, Math.round(r / 2f)))") ||
      !java.includes("r >= Math.min(w, h) / 2f - 0.01f") ||
      count(java, /rounded\(segmentedSelected\(\), T_SEGMENTED_RADIUS_INNER\)/g) !== 2 ||
      count(java, /rounded\(pressed\(\), T_SEGMENTED_RADIUS_INNER\)/g) !== 1 ||
      count(java, /rounded\(fill\(\), T_SEGMENTED_RADIUS_OUTER\)/g) !== 1 ||
      count(java, /continuousPath\(0, 0, w, h, dp\(T_ICON_TILE_RADIUS\)\)/g) !== 1)
    fail("continuous geometry/call-site pins drifted (addRoundRect/steps/capsule/segmented/tile)");
  if (!overview.includes("def squircle_points") ||
      !overview.includes("draw_squircle(dr, (m, ty") ||
      !overview.includes('C["T_CURVE_EXPONENT_X100"]'))
    fail("overview must draw true superellipse corners from tokens exponent");
  // clip must follow the superellipse on every API level:
  // SquircleLayout dispatchDraw clipPath; clipToOutline banned
  // (round-rect outline cuts the corner back to a circular arc).
  if (/setClipToOutline/.test(java) ||
      !java.includes("class SquircleLayout extends LinearLayout") ||
      !java.includes("c.clipPath(continuousPath(0, 0, getWidth(), getHeight(),") ||
      count(java, /new SquircleLayout\(T_(?:ALERT|SHEET)_RADIUS\)/g) !== 3)
    fail("alert/sheet must clip via SquircleLayout superellipse clipPath, not clipToOutline");
  if (count(overview, /rounded_rectangle/g) !== 1 ||
      !/capsule \(r = h\/2\)/.test(overview))
    fail("overview rounded_rectangle allowed only for the switch capsule");

  // --- contracts: re-entry, insets, back a11y, disabled, dedupe
  // v287 A21: re-entry guards live in UpdateManager (single impl)
  if (!/if \(checkInFlight\) \{/.test(docs.update || ""))
    fail("checkUpdate re-entry guard deleted");
  if (!/if \(downloadInFlight\) return;/.test(docs.update || ""))
    fail("download re-entry guard missing");
  if (!/WindowInsets\.Type\.ime\(\)/.test(java) ||
      !/WindowInsets\.Type\.systemBars\(\)/.test(java))
    fail("ime insets handling deleted");
  if (!/IMPORTANT_FOR_ACCESSIBILITY_YES/.test(java))
    fail("a11yButton must restore accessibility importance (back button)");
  if (/IconView\(String kind, int color, boolean tileMode\) \{[\s\S]{0,200}?decorative\(this\)/.test(java))
    fail("IconView constructor must not unconditionally hide from TalkBack");
  if (!/a11yButton\(back, t\("返回", "Back"\)\)/.test(java))
    fail("back button a11y label missing/bilingual");
  if (!/value != null && !value\.isEmpty\(\)/.test(java))
    fail("valueRow must not build empty value node / read null");
  if (!/row\.setEnabled\(false\)/.test(java) || !/e\.setEnabled\(enabled\)/.test(java))
    fail("disabled rows/fields must report disabled to TalkBack");
  if (!/putActionOnce\("resetRec"\)/.test(java) ||
      !/putActionOnce\("clearCache"\)/.test(java))
    fail("resetRec/clearCache actions must dedupe");
  if (!/info\.setEnabled\(host\.isEnabled\(\)\)/.test(java))
    fail("a11y delegate must sync enabled state");
  if (count(java, /animatorOff\(\)/g) < 4)
    fail("overlay/switch/toast animation must check animator scale");
  if (!/a11ySegment\(b, rowTitle \+/.test(java))
    fail("segmented description must carry the row title");
  if (!/IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS/.test(java))
    fail("sheet/alert must hide background from TalkBack (modal)");
  if (!/UpdateManager\.unregisterReceiver\(this\)/.test(java))
    fail("update receiver must unregister on destroy");

  // --- i18n (A10): native copy follows snapshot language
  if (!/private String t\(String zh, String english\)/.test(java))
    fail("t() bilingual helper missing");
  if (!/resolveLang\(\)/.test(java) || !/optString\("lang"/.test(java))
    fail("resolveLang must read snapshot lang");
  for (const s of ["Appearance & Language", "Auto-translate", "Sections",
                   "Recommendations", "Blocked", "About & Help", "Sign out"])
    if (!java.includes(`"${s}"`)) fail("missing English copy: " + s);
  if (!/lang: LANG_PREF/.test(appJs))
    fail("app.js snapshot must carry lang");
  if (!/put\("lang", langIds\[idx\]\);\s*\n\s*resolveLang\(\)/.test(java))
    fail("language row must re-resolve and redraw immediately");

  // --- overview generator is a guard input; row model derived ---
  // S01: the row inventory is derived from Java renderSettings()
  // (+ app.js CHANNEL_IDS for section order), never hand-listed in
  // the guard or the generator. The v286 hand model asserted only
  // that its own rows were drawn, so the v287 rows (save-and-test /
  // join-community / comments-awaiting-review) and the stale update
  // value passed green. Now a Java row with no overview example, a
  // stale example with no Java row, a hardcoded version, or a
  // figure set that shows some derived row in no state is red.
  const ats = [...overview.matchAll(/@([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
  if (!ats.length || ats.some((a) => a !== "octocat"))
    fail("overview example account must be fictional @octocat only");
  for (const marker of ["renderSettings", "channelIcon", "channelLabel",
                        "CHANNEL_IDS", "AndroidManifest.xml", "versionName",
                        "EXAMPLE_VALUES", "NO_VALUE",
                        'GROUPS_ZH = [e["zh"] for e in EVENTS'])
    if (!overview.includes(marker))
      fail("overview must derive its row model, missing marker: " + marker);
  if (/\b\d+\.\d+\.\d+\b/.test(overview))
    fail("overview hardcodes a version number (derive from manifest)");
  if (docs.manifest) {
    const mv = (docs.manifest.match(/android:versionName="([^"]+)"/) || [])[1];
    if (!mv || mv !== JSON.parse(docs.appVersion).versionName)
      fail("manifest versionName != app-version.json versionName");
  }
  for (const s of ["设计稿", "非真机截图",
                   "苹果分类规范管字体/对齐/组件/触控",
                   "GitHub 原生风格管图标/颜色/列表",
                   "跟随系统", "跟随界面（中文）", "省略清单",
                   "内容分区空状态", "sheet", "关于页正文", "更新弹窗",
                   "内容分区14行完整", "第4行AI行底裁切",
                   "System）且设备语言为 English", "图2", "图8",
                   "保存并测试", "加入社群", "待审核评论"])
    if (!overview.includes(s)) fail("overview missing: " + s);
  for (let i = 1; i <= 8; i++)
    if (!overview.includes(`android-v293-settings-overview-${i}.png`))
      fail("overview figure file missing: android-v293-settings-overview-" + i);
  if (!overview.includes("android-v294-fontscale-evidence.png") ||
      !overview.includes("fontScale"))
    fail("overview must emit the fontScale evidence figure (S04)");
  // T02: delivered PNG freshness (see OVERVIEW_FRESHNESS). Real
  // run = handed inputs are the files on disk; then every input
  // and figure hash must match the registry (missing figure =
  // null hash = red). Synthetic inputs skip; probes inject
  // docs.freshnessProbe with the same shape.
  {
    let fresh = docs.freshnessProbe || null;
    if (!fresh) {
      const rd = (p) => readFileSync(new URL("../" + p, import.meta.url));
      let diskJava, diskOverview;
      try {
        diskJava = rd("android/src/win/songsong/gitgit/SettingsActivity.java")
          .toString("utf8");
        diskOverview = rd("design/android-v293-settings-overview.py")
          .toString("utf8");
      } catch (e) {
        fail("overview freshness: delivered inputs unreadable: " + e.message);
      }
      if (diskJava === javaRaw && diskOverview === overview) {
        const sha = (buf) => createHash("sha256").update(buf).digest("hex");
        const slice = (re, s, what) => {
          const m = s.match(re);
          if (!m) fail("overview freshness slice missing: " + what);
          return m[0];
        };
        const manifest = rd("android/AndroidManifest.xml").toString("utf8");
        const appVersion = JSON.parse(
          rd("site/app-version.json").toString("utf8"));
        const diskAppJs = rd("site/app.js").toString("utf8");
        fresh = { inputs: {
          "android/src/win/songsong/gitgit/SettingsActivity.java":
            sha(diskJava),
          "design/android-v293-settings-overview.py": sha(diskOverview),
          "design/github-native-tokens-v286.json":
            sha(rd("design/github-native-tokens-v286.json")),
          "android/AndroidManifest.xml#versionCode|versionName": sha(
            slice(/android:versionCode="\d+"/, manifest, "versionCode") +
            "|" + slice(/android:versionName="[^"]+"/, manifest,
                        "versionName")),
          "site/app-version.json#versionName|versionCode|apk": sha(
            [appVersion.versionName, appVersion.versionCode,
             appVersion.apk].join("|")),
          "site/app.js#CHANNEL_IDS|CORE_CHANNEL_IDS": sha(
            slice(/const CHANNEL_IDS = \[[^\]]*\]/, diskAppJs,
                  "CHANNEL_IDS") + "|" +
            slice(/const CORE_CHANNEL_IDS = \[[^\]]*\]/, diskAppJs,
                  "CORE_CHANNEL_IDS")),
        }, figures: {} };
        for (const p of Object.keys(OVERVIEW_FRESHNESS.figures)) {
          try { fresh.figures[p] = sha(rd(p)); }
          catch { fresh.figures[p] = null; }
        }
      }
    }
    if (fresh) {
      for (const [p, want] of Object.entries(OVERVIEW_FRESHNESS.inputs))
        if (fresh.inputs[p] !== want)
          fail(`overview stale: input ${p} changed since figures ` +
               `were registered (regenerate + re-register hashes)`);
      for (const [p, want] of Object.entries(OVERVIEW_FRESHNESS.figures))
        if (!fresh.figures[p])
          fail("overview figure missing on disk: " + p);
        else if (fresh.figures[p] !== want)
          fail(`overview figure ${p} does not match registered hash ` +
               `(stale or unregistered regeneration)`);
    }
  }
  for (const banned of ["全组画全", "内容分区组尾起", "下半见图5",
                        "图3只画双零态"])
    if (overview.includes(banned) || docs.android.includes(banned) ||
        (docs.fixlog || "").includes(banned))
      fail("false overview claim still present: " + banned);
  // Derive events: groups/rows/footers in renderSettings order,
  // conditions from the enclosing branch markers.
  const channelIds = [...(appJs.match(/const CHANNEL_IDS = \[([^\]]*)\]/) || ["", ""])[1]
    .matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const coreIds = new Set([...(appJs.match(
    /const CORE_CHANNEL_IDS = \[([^\]]*)\]/) || ["", ""])[1]
    .matchAll(/"(\w+)"/g)].map((m) => m[1]));
  const chanIconMap = {};
  for (const m of channelIconBody.matchAll(/case "(\w+)": return "(\w+)";/g))
    chanIconMap[m[1]] = m[2];
  const chanLabelBody = (java.match(
    /private String channelLabel[\s\S]*?\n    \}/) || [""])[0];
  const chanLabelMap = {};
  for (const m of chanLabelBody.matchAll(
      /case "(\w+)": return t\("([^"]+)", "([^"]+)"\);/g))
    chanLabelMap[m[1]] = [m[2], m[3]];
  for (const m of chanLabelBody.matchAll(/case "(\w+)": return "([^"]+)";/g))
    if (!chanLabelMap[m[1]]) chanLabelMap[m[1]] = [m[2], m[2]];
  if (!channelIds.length ||
      channelIds.some((id) => !chanIconMap[id] || !chanLabelMap[id]))
    fail("channel ids/icons/labels do not reconcile Java <-> app.js");
  const chanLabels = channelIds.map((id) => chanLabelMap[id][0]);
  const renderBody = java.slice(java.indexOf("private void renderSettings()"),
                                java.indexOf("private void renderAbout()"));
  if (!renderBody) fail("renderSettings body missing");
  const customAt = renderBody.indexOf(
    'if ("custom".equals(trState.optString("provider"');
  const customFooterEnd = renderBody.indexOf("));",
    renderBody.indexOf("groupFooter(", customAt));
  const ownerAt = renderBody.indexOf('if (state.optBoolean("isOwner"');
  const ownerEnd = renderBody.indexOf('navRow(ver, "mail"', ownerAt);
  const blockedZeroAt = renderBody.indexOf("if (blocked == 0 && ni == 0)");
  const blockedElseAt = renderBody.indexOf("} else {", blockedZeroAt);
  const systemAt = renderBody.indexOf('groupHeader(t("系统"');
  const conditionAt = (pos, control) => {
    if (control === "danger") return "logged";
    if (customAt <= pos && pos <= customFooterEnd) return "custom";
    if (ownerAt <= pos && pos < ownerEnd) return "owner";
    if (blockedZeroAt <= pos && pos < blockedElseAt) return "blocked_zero";
    if (blockedElseAt <= pos && pos < systemAt) return "blocked_nonzero";
    return "default";
  };
  const recTitles = [...renderBody.matchAll(
    /\{"(?:explore|fresh|personal)", t\("([^"]+)", "([^"]+)"\)\}/g)]
    .map((m) => [m[1], m[2]]);
  const derivedEvents = [];
  const eventRe = new RegExp(
    'groupHeader\\(t\\("(?<gz>[^"]+)", "(?<ge>[^"]+)"\\)\\)' +
    '|(?<chan>valueRow|switchRow)\\(ch, channelIcon' +
    '|String\\[\\]\\[\\] recRows' +
    '|groupFooter\\(t\\("(?<fz>[^"]+)",\\s*(?<fe>(?:"[^"]*"\\s*\\+?\\s*)+)\\)\\)' +
    '|fieldRow\\(tr, (?:t\\("(?<flz>[^"]+)", "(?<fle>[^"]+)"\\)|"(?<flp>[^"]+)"),' +
    '\\s*trState\\.optString\\("[^"]+", "[^"]*"\\),\\s*"(?<hint>[^"]*)"' +
    '|(?<ctl>navRow|switchRow|valueRow|actionRow)\\(\\w+, "(?<icon>\\w+)",\\s*' +
    't\\("(?<rz>[^"]+)"\\s*(?:,\\s*"(?<re>[^"]+)"|\\+)' +
    '|dangerRow\\(acc, t\\("(?<dz>[^"]+)", "(?<de>[^"]+)"\\)\\)' +
    '|emptyState\\(ch, t\\("(?<ez>[^"]+)", "(?<ee>[^"]+)"\\)', "g");
  const eventSpans = new Set();
  for (const m of renderBody.matchAll(eventRe)) {
    eventSpans.add(m.index);
    const d = m.groups;
    if (d.gz) {
      derivedEvents.push({ type: "group", zh: d.gz, en: d.ge });
      if (derivedEvents.length === 1)
        derivedEvents.push({ type: "account", zh: "账号行",
                             condition: "default" });
    } else if (d.chan) {
      if (!derivedEvents.some((e) => e.channel))
        for (const id of channelIds)
          derivedEvents.push({ type: "row", channel: true,
            icon: chanIconMap[id], zh: chanLabelMap[id][0],
            en: chanLabelMap[id][1],
            control: coreIds.has(id) ? "value" : "switch",
            condition: "default" });
    } else if (m[0].startsWith("String[][] recRows")) {
      const kinds = [...(renderBody.match(
        /String\[\] recKinds = \{([^}]*)\}/) || ["", ""])[1]
        .matchAll(/"(\w+)"/g)].map((x) => x[1]);
      recTitles.forEach(([zh, en], i) => derivedEvents.push(
        { type: "row", icon: kinds[i], zh, en, control: "segmented",
          condition: "default" }));
    } else if (d.fz) {
      derivedEvents.push({ type: "footer", zh: d.fz,
        condition: conditionAt(m.index, "footer") });
    } else if (d.hint !== undefined) {
      derivedEvents.push({ type: "row", control: "field",
        zh: d.flz || d.flp, en: d.fle || d.flp,
        condition: conditionAt(m.index, "field") });
    } else if (d.ctl) {
      const ctl = { navRow: "nav", switchRow: "switch",
                    valueRow: "value", actionRow: "action" }[d.ctl];
      derivedEvents.push({ type: "row", control: ctl, icon: d.icon,
        zh: d.rz, en: d.re || "", condition: conditionAt(m.index, ctl) });
    } else if (d.dz) {
      derivedEvents.push({ type: "row", control: "danger",
        zh: d.dz, en: d.de, condition: "logged" });
    } else if (d.ez) {
      derivedEvents.push({ type: "empty", zh: d.ez, en: d.ee });
    }
  }
  const derivedGroups = derivedEvents.filter((e) => e.type === "group")
    .map((e) => e.zh);
  const derivedRows = derivedEvents.filter((e) => e.type === "row");
  if (derivedGroups.length !== 8 || !derivedRows.length)
    fail("derived settings model implausible: " + derivedGroups.join("/"));
  // T03 (review-v293/v294): same-blind guard. Every row-construction
  // call site in renderSettings must be consumed by the event
  // derivation above; an unconventional construction (unknown
  // *Row helper, variable title the event regex cannot see, a
  // helper handed the group container, a hand-built LinearLayout
  // row added straight to a group) is red instead of silently
  // missing from both the guard model and the overview figures.
  // The only non-event constructions are the recommendation rows,
  // consumed via the recRows marker: exactly one rowBase and two
  // segmented call sites, and the four known hand-built layouts
  // (account row/text, stacked recommendation column/head).
  {
    const clean = blankStrings(renderBody);
    const known = ["groupHeader", "groupFooter", "navRow", "valueRow",
      "switchRow", "actionRow", "dangerRow", "fieldRow", "emptyState"];
    for (const m of clean.matchAll(/(?<![\w.])(\w+)\s*\(/g)) {
      if (known.includes(m[1]) && !eventSpans.has(m.index))
        fail(`T03 unconsumed row construction in renderSettings: ` +
             clean.slice(m.index, m.index + 60).split("\n")[0]);
      if (/Row$/.test(m[1]) && !known.includes(m[1]) && m[1] !== "rowBase" &&
          m[1] !== "mergeRow")
        fail(`T03 unknown row constructor in renderSettings: ${m[1]}`);
    }
    const seeds = [...clean.matchAll(/LinearLayout (\w+) = group\(\);/g)]
      .map((m) => m[1]);
    for (const m of clean.matchAll(new RegExp(
        `(?<![\\w.])(\\w+)\\s*\\(\\s*(?:${seeds.join("|")})\\b`, "g")))
      if (![...known, "rowBase"].includes(m[1]))
        fail(`T03 helper handed group container in renderSettings: ${m[1]}`);
    if (count(clean, /(?<![\w.])rowBase\s*\(/g) !== 1 ||
        count(clean, /(?<![\w.])segmented\s*\(/g) !== 2)
      fail("T03 recommendation row construction inventory drifted " +
           "(rowBase x1 + segmented x2 via recRows marker)");
    const manual = [...clean.matchAll(/(\w+)\s*=\s*new LinearLayout\(/g)]
      .map((m) => m[1]);
    if (JSON.stringify(manual) !==
        JSON.stringify(["accRow", "accText", "col", "head"]))
      fail("T03 hand-built LinearLayout inventory in renderSettings " +
           "drifted: " + manual.join(","));
    const groupAdds = [...clean.matchAll(/\b(\w+)\.addView\(/g)]
      .map((m) => m[1]).filter((r) => seeds.includes(r));
    if (JSON.stringify(groupAdds) !== JSON.stringify(["acc", "rec"]))
      fail("T03 direct addView on group container drifted: " +
           groupAdds.join(","));
  }
  // Overview example state must cover every derived nav/value row
  // and contain no stale row (fail-closed both directions).
  const exampleBlock = (overview.match(
    /EXAMPLE_VALUES = \{([\s\S]*?)\n\}/) || ["", ""])[1];
  const exampleKeys = new Set([...exampleBlock.matchAll(/"([^"]+)": \(/g)]
    .map((m) => m[1]));
  const noValueBlock = (overview.match(
    /NO_VALUE = \{([\s\S]*?)\}/) || ["", ""])[1];
  const noValueKeys = new Set([...noValueBlock.matchAll(/"([^"]+)"/g)]
    .map((m) => m[1]));
  const derivedTitles = new Set(derivedRows.map((e) => e.zh));
  for (const e of derivedRows)
    if ((e.control === "nav" || e.control === "value") && !e.channel &&
        !exampleKeys.has(e.zh) && !noValueKeys.has(e.zh))
      fail("Java row has no overview example state: " + e.zh);
  for (const k of [...exampleKeys, ...noValueKeys])
    if (!derivedTitles.has(k))
      fail("stale overview example, row gone from Java: " + k);

  // --- docs agree with code
  if (/168x44|168×44/.test(docs.android))
    fail("ANDROID.md segmented size must be 168x48 container / 44 segment");
  if (!/168x48|168×48/.test(docs.android))
    fail("ANDROID.md must state segmented 168x48");
  if (!/每行图标唯一|每行唯一|智能卡修复|设置子页修复|中等宽度|深色卡片|评论草稿|资讯卡支持长按|多线路自动择优|侧滑返回/ /* v290/v293/v306 notes round */.test(docs.appVersion))
    fail("app-version notes must match the shipped round");
  if (!/A10[^\n]*(已修|待验收)/.test(docs.tree))
    fail("tree registry A10 must be updated");


  // --- overview viewport coverage on the derived model (S01)
  // Parse VIEWPORTS + FIGURES (example state per figure), recompute
  // every derived row interval from the tokens per state, and
  // assert each derived row/footer/account row is shown in full by
  // some figure whose state includes it. A viewport that skips a
  // row (v285 defect) or a missing state figure (custom/owner/
  // blocked-nonzero rows drawn nowhere) is red here.
  if (!overview.includes("W, H = 390, 844"))
    fail("overview viewport must stay 390x844dp");
  const vpBlock = (overview.match(/VIEWPORTS = \{([\s\S]*?)\n\}/) || [])[1];
  if (!vpBlock) fail("overview VIEWPORTS table missing");
  const viewports = {};
  for (const m of vpBlock.matchAll(/"(\w+)":\s*(\d+)/g))
    viewports[m[1]] = Number(m[2]);
  const figBlock = (overview.match(/FIGURES = \{([\s\S]*?)\n\}/) || [])[1];
  if (!figBlock) fail("overview FIGURES state table missing");
  const figures = {};
  for (const m of figBlock.matchAll(
      /"(\w+)": \((True|False), (True|False), (True|False), (True|False), (True|False), "(\w+)"\)/g))
    figures[m[1]] = { dark: m[2] === "True", logged: m[3] === "True",
      custom: m[4] === "True", owner: m[5] === "True",
      blocked: m[6] === "True", lang: m[7] };
  const vpKeys = ["light_top", "light_mid", "light_bottom", "dark_top",
                  "dark_bottom", "logged_top", "custom_top", "english_top"];
  if (JSON.stringify(Object.keys(viewports).sort()) !==
      JSON.stringify([...vpKeys].sort()) ||
      JSON.stringify(Object.keys(figures).sort()) !==
      JSON.stringify([...vpKeys].sort()))
    fail("overview VIEWPORTS/FIGURES keys drifted: " +
         Object.keys(viewports) + " / " + Object.keys(figures));
  if (!overview.includes("offset=VIEWPORTS[_key]"))
    fail("overview figures must render from VIEWPORTS by key");
  const hair = C.T_HAIRLINE_PX / 2.625;
  const gh = (y, first = false) => y + (first ? 0 : hair) +
    (first ? C.T_FIRST_GROUP_TOP : C.T_GROUP_TOP) +
    C.T_GROUP_HEADER_LEADING + C.T_GROUP_HEADER_TO_ROW;
  const footerHeight = (zh) => {
    // zh footnote wrap at 13sp in 358dp: CJK/fullwidth ~13dp/char,
    // ASCII ~6.5dp, space ~3.5dp (generator measures with PIL;
    // both footers sit far from a line boundary).
    let w = 0;
    for (const ch of zh)
      w += /[㐀-鿿　-〿＀-￯]/.test(ch) ? 13 : ch === " " ? 3.5 : 6.5;
    const lines = Math.max(1, Math.ceil(w / (390 - 2 * C.T_PAGE_MARGIN)));
    return C.T_FOOTER_TOP * 2 + lines * C.T_FOOTNOTE_LEADING;
  };
  const fieldHeight = C.T_FIELD_PAD_V * 2 + C.T_FOOTNOTE_LEADING +
    C.T_FIELD_MIN_HEIGHT;
  const intervalsFor = (fig) => {
    const visible = { default: true, logged: fig.logged,
      custom: fig.custom, owner: fig.owner,
      blocked_zero: !fig.blocked, blocked_nonzero: fig.blocked };
    const out = [];
    let y = C.T_TOP_BAR_HEIGHT, first = true;
    for (const e of derivedEvents) {
      if (e.type === "group") { y = gh(y, first); first = false; continue; }
      if (e.type === "empty" || !visible[e.condition || "default"]) continue;
      const h = e.type === "account" ? C.T_ACCOUNT_ROW_HEIGHT
        : e.type === "footer" ? footerHeight(e.zh)
        : e.control === "field" ? fieldHeight : C.T_ROW_HEIGHT;
      out.push([e.zh, y, y + h]);
      y += h;
    }
    return { intervals: out, bottom: y };
  };
  const VH = 844;
  const shownFull = (off, [, top, bot]) =>
    off <= top + 1e-9 && bot <= off + VH + 1e-9;
  const figIntervals = {};
  for (const k of vpKeys) figIntervals[k] = intervalsFor(figures[k]);
  // light_mid alone: all section rows + section footer, in full
  const midIntervals = figIntervals.light_mid.intervals;
  for (const iv of midIntervals.filter(([n]) => chanLabels.includes(n)))
    if (!shownFull(viewports.light_mid, iv))
      fail(`overview light_mid does not show section row ${iv[0]} in full ` +
           `[${iv[1].toFixed(1)},${iv[2].toFixed(1)}] vs ` +
           `[${viewports.light_mid},${viewports.light_mid + VH}]`);
  const sectionFooter = derivedEvents.filter((e) => e.type === "footer")
    .find((e) => e.condition === "default");
  const footerIv = midIntervals.find(([n]) => n === sectionFooter.zh);
  if (!footerIv || !shownFull(viewports.light_mid, footerIv))
    fail("overview light_mid does not show the section footer in full");
  // every derived row in full in some zh figure of a matching state
  for (const e of derivedEvents) {
    if (!["row", "footer", "account"].includes(e.type)) continue;
    const shown = vpKeys.some((k) => figures[k].lang === "zh" &&
      figIntervals[k].intervals.some(
        (iv) => iv[0] === e.zh && shownFull(viewports[k], iv)));
    if (!shown)
      fail(`overview figures skip derived row ${e.zh} (${e.condition})`);
  }
  // bottom figures reach the last row of their state
  for (const k of ["light_bottom", "dark_bottom"])
    if (figIntervals[k].bottom > viewports[k] + VH + 1e-9)
      fail(`overview ${k} cuts last row: bottom ` +
           figIntervals[k].bottom.toFixed(1));

  // --- v286 P1: bilingual hardcoding (review-v285 blocker 2b)
  // Every CJK string literal must sit inside a t(zh, en) call;
  // language autonyms (中文/日本語/한국어) are the only exception.
  const literals = [];
  for (let i = 0; i < java.length; i++) {
    if (java[i] === '"') {
      let j = i + 1, val = "";
      while (j < java.length && java[j] !== '"') {
        if (java[j] === "\\") { val += java[j + 1] || ""; j += 2; }
        else { val += java[j]; j++; }
      }
      literals.push({ start: i, end: j, val });
      i = j;
    }
  }
  const tSpans = [];
  for (const m of java.matchAll(/\bt\(/g)) {
    let depth = 0, j = m.index + 1;
    for (; j < java.length; j++) {
      const ch = java[j];
      if (ch === '"' || ch === "'") {
        const q = ch; j++;
        while (j < java.length && java[j] !== q) {
          if (java[j] === "\\") j++;
          j++;
        }
      } else if (ch === "(") depth++;
      else if (ch === ")" && --depth === 0) break;
    }
    tSpans.push([m.index, j]);
  }
  const AUTONYMS = new Set(["中文", "日本語", "한국어"]);
  for (const lit of literals) {
    if (!/[㐀-鿿぀-ヿ]/.test(lit.val) || AUTONYMS.has(lit.val)) continue;
    if (!tSpans.some(([a, b]) => lit.start > a && lit.end < b))
      fail("hardcoded CJK copy outside t(zh,en): " + lit.val.slice(0, 40));
  }
  // section labels mapped locally by id (immediate language switch)
  const EXPECTED_CHANNEL_LABELS = {
    recommend: ["热门", "Hot"], following: ["关注", "Following"],
    news: ["资讯", "News"], new: ["新项目", "New"], fun: ["有趣", "Fun"],
    today: ["近期热门", "Recent hits"], selfhosted: ["自托管", "Self-hosted"],
    tools: ["开发工具", "Dev Tools"],
  };
  for (const [id, [zh, en]] of Object.entries(EXPECTED_CHANNEL_LABELS))
    if (!java.includes(`case "${id}": return t("${zh}", "${en}");`))
      fail(`channelLabel missing/wrong for ${id}`);
  if (count(java, /channelLabel\(c\.optString\("id"\)/g) < 2)
    fail("section rows must label via channelLabel, not the snapshot label");
  // bilingual update notes: one read in UpdateManager (v287 A21),
  // both entries pass their resolved interface language
  if (!/optString\("notesEn",/.test(docs.update || ""))
    fail("update manager must read notesEn in English mode");
  if (!/UpdateManager\.check\(this, true, en,/.test(java))
    fail("settings update must pass interface language");
  if (docs.main && !/UpdateManager\.check\(this, false, en,/.test(docs.main))
    fail("shell update must pass interface language");
  const appVersion = JSON.parse(docs.appVersion);
  if (!appVersion.notesEn || /[㐀-鿿]/.test(appVersion.notesEn))
    fail("app-version.json must carry English notesEn");
  if (!appVersion.notes || !/[㐀-鿿]/.test(appVersion.notes))
    fail("app-version.json must carry Chinese notes");

  // --- v286 P1: row->icon semantic pointing (blocker 2c)
  // Exact maps: swapping two icons keeps uniqueness but is red here.
  const EXPECTED_CHANNEL_ICONS = {
    recommend: "flame", following: "people", news: "megaphone",
    today: "zap", new: "rocket", ai: "star", selfhosted: "database",
    tools: "tools", fun: "heart", gitcode: "fork", python: "code",
    typescript: "fileCode", rust: "cpu", go: "terminal",
  };
  const channelIcons = {};
  for (const m of channelIconBody.matchAll(/case "(\w+)": return "(\w+)";/g))
    channelIcons[m[1]] = canon(m[2]);
  if (JSON.stringify(channelIcons) !== JSON.stringify(EXPECTED_CHANNEL_ICONS))
    fail("channel row->icon map drifted: " + JSON.stringify(channelIcons));
  if (!/default: return "info";/.test(channelIconBody))
    fail("unknown section must fall back to info icon");
  const EXPECTED_ROW_ICONS = {
    "外观": "moon", "界面语言": "translate", "自动翻译": "comment",
    "目标语言": "detail", "服务商": "gear", "保存并测试": "external",
    "重置推荐画像": "sync",
    "暂无屏蔽与过滤": "shield", "已屏蔽作者": "shield",
    "不感兴趣": "blocked", "全部清除不感兴趣（": "trash",
    "通知权限": "bell", "清除网页缓存": "cache", "检查更新": "download",
    "关于 gitgit": "github", "使用指南": "book", "加入社群": "share",
    "待审核评论": "check", "反馈问题": "mail",
    "官网": "homePlus",
  };
  const rowIconMap = {};
  for (const m of java.matchAll(
      /\b(?:navRow|switchRow|valueRow|actionRow)\(\w+, "(\w+)",\s*t\("([^"]+)"/g))
    rowIconMap[m[2]] = canon(m[1]);
  if (JSON.stringify(rowIconMap) !== JSON.stringify(EXPECTED_ROW_ICONS))
    fail("row title->icon map drifted: " + JSON.stringify(rowIconMap));
  const recKeys = [...java.matchAll(/\{"(explore|fresh|personal)", t\("/g)]
    .map((m) => m[1]);
  if (JSON.stringify(recKeys) !== JSON.stringify(["explore", "fresh", "personal"]) ||
      JSON.stringify([...recKinds[1].matchAll(/"(\w+)"/g)].map((m) => canon(m[1]))) !==
        JSON.stringify(["compass", "clock", "bookmark"]))
    fail("recommendation row->icon pairing drifted (explore/compass, fresh/clock, personal/bookmark)");
  if (!/rowBase\(g, "signOut"\)/.test(java))
    fail("sign-out row must keep the signOut icon");
  const emptyIconName = (java.match(/IconView stateIcon = new IconView\("(\w+)"/) || [])[1];
  if (canon(emptyIconName || "") !== "search")
    fail("empty-state icon must stay search");
  // overview channel rows derive icon/label/order from Java +
  // app.js (S01); the derived order must match the semantic map.
  if (!overview.includes("CHANNELS = [(_chan_icon[c], _chan_label[c][0]"))
    fail("overview channel rows must derive from channelIcon/channelLabel");
  const derivedChanIcons = derivedRows.filter((e) => e.channel)
    .map((e) => canon(e.icon));
  const expectedChanIcons = channelIds.map(
    (id) => EXPECTED_CHANNEL_ICONS[id]);
  if (JSON.stringify(derivedChanIcons) !== JSON.stringify(expectedChanIcons))
    fail("derived channel icons out of order: " + derivedChanIcons.join(","));
  // icon provenance registry (official filenames, incl. cache)
  if (docs.registry) {
    for (const f of ["heart-16.svg", "moon-16.svg", "database-16.svg",
                     "flame-16.svg", "megaphone-16.svg", "zap-16.svg",
                     "rocket-16.svg", "people-16.svg", "tools-16.svg",
                     "terminal-16.svg", "file-code-16.svg", "cpu-16.svg",
                     "blocked-16.svg", "trash-16.svg", "cache-16.svg"])
      if (!docs.registry.includes(f))
        fail("octicons registry missing official filename " + f);
  }

  // --- contrast floors (measured, guard floor slightly below)
  for (const mode of ["light", "dark"]) {
    const p = tokens.colors[mode];
    for (const fg of ["label", "secondary", "accentText", "danger"])
      if (ratio(p[fg], p.bg) < 4.5) fail(`${mode} ${fg}/bg < 4.5`);
    if (ratio(p.glyph, p.tile) < 4.5) fail(`${mode} glyph/tile < 4.5`);
  }
  if (ratio(tokens.colors.light.tile, tokens.colors.light.bg) < 1.25)
    fail("light tile/bg boundary too weak");
  if (ratio(tokens.colors.dark.tile, tokens.colors.dark.bg) < 1.4)
    fail("dark tile/bg boundary too weak");
  if (ratio(tokens.colors.light.switchOff, tokens.colors.light.bg) < 1.7)
    fail("light switch-off boundary too weak");
  if (ratio(tokens.colors.dark.switchOff, tokens.colors.dark.bg) < 2.2)
    fail("dark switch-off boundary too weak");
  if (ratio(tokens.colors.light.pressed, tokens.colors.light.bg) < 1.4)
    fail("light pressed boundary too weak");
  if (ratio(tokens.colors.dark.pressed, tokens.colors.dark.bg) < 1.8)
    fail("dark pressed boundary too weak");
}

export function checkGithubV286Mutations(java, tokens, appJs, overview, docs) {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // U02/S05 insertion helpers: append a probe right after the
  // last group seed, pins intact.
  const PAD = "setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0)";
  const ins = (code) => java.replace("LinearLayout ver = group();",
    "LinearLayout ver = group();\n        " + code);
  const nameIns = (code) => java.replace("name.setGravity(Gravity.START);",
    "name.setGravity(Gravity.START);\n        " + code);
  const aboutVer = 'TextView ver = footnote(t("版本 ", "Version ") + versionName(), secondary());';
  const typeIns = (decl, call) => ins(call).replace(
    "private void groupHeader(String s) {",
    decl + "\n    private void groupHeader(String s) {");
  const buildIns = (code) => java.replace(
    "wrap.addView(content, contentLp);",
    code + "\n        wrap.addView(content, contentLp);");
  const cases = [
    ["rainbow kind tile", java.replace("p.setColor(tile());",
      'p.setColor(kind.equals("moon") ? 0xFF8250DF : tile());'), tokens, overview],
    ["second login performClick", java + "\n//x\nclass X { void f(android.view.View v){ v.performClick(); } }", tokens, overview],
    ["unicode glyph", java.replace('t("设置", "Settings")', '"\\u2699"'), tokens, overview],
    ["emoji glyph", java.replace('t("设置", "Settings")', '"⚙"'), tokens, overview],
    ["inline hand path", java.replace("octPath(d)", 'octPath("M0 0h16v16H0z")'), tokens, overview],
    ["bare text size", java + "\nclass X { void f(android.widget.TextView v){ v.setTextSize(19); } }", tokens, overview],
    ["ui variable size", java.replace("ui(s, T_ROW_SP,", "ui(s, someSize,"), tokens, overview],
    ["serif leak", java.replace("TextView t = body(title, label());", "TextView t = brand(title, label());"), tokens, overview],
    ["BOLD inject", java + "\nclass X { void f(android.widget.TextView v){ v.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD); } }", tokens, overview],
    ["glyph recolour", java.replace('private int glyph() { return dark ? Color.parseColor("#9198A1") : Color.parseColor("#59636E"); }', 'private int glyph() { return dark ? Color.parseColor("#9198A1") : Color.parseColor("#D1242F"); }'), tokens, overview],
    ["duplicate row icon", java.replace('case "today": return "zap";', 'case "today": return "comment";'), tokens, overview],
    ["raw px padding", java.replace("r.setPadding(dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V),",
      "r.setPadding(20, dp(T_ROW_PAD_V),"), tokens, overview],
    ["dp paren bypass", java.replace("dp(T_ROW_PAD_V)", "dp((20))"), tokens, overview],
    ["delete update re-entry", java, tokens, overview,
      { ...docs, update: (docs.update || "").replace("if (checkInFlight) {", "if (false) {") }],
    ["delete ime insets", java.replace(/WindowInsets\.Type\.ime\(\)/g, "0"), tokens, overview],
    ["delete back a11y", java.replace('a11yButton(back, t("返回", "Back"));', ""), tokens, overview],
    ["synced token drift", java.replace("T_ROW_HEIGHT = 56", "T_ROW_HEIGHT = 60"),
      (() => { const t = clone(tokens); t.constants.T_ROW_HEIGHT = 60; return t; })(), overview],
    ["dead constant comment-only", java.replace(/T_TOAST_MARGIN_H/g, "T_TOAST_MARGIN_H /* T_TOAST_MARGIN_H */")
      .replaceAll("dp(T_TOAST_MARGIN_H /* T_TOAST_MARGIN_H */)", "dp(T_PAGE_MARGIN)"), tokens, overview],
    ["overview real account", java, tokens, overview.replaceAll("@octocat", "@someone-real")],
    ["overview group order hand-listed", java, tokens,
      overview.replace('GROUPS_ZH = [e["zh"]',
        'GROUPS_ZH = ["推荐偏好", "内容分区"] + [e["zh"]')],
    ["overview wrong default", java, tokens,
      overview.replaceAll("跟随界面（中文）", "中文")],
    ["valueRow null read", java.replaceAll("value != null && !value.isEmpty()", "true"), tokens, overview],
    ["disabled row a11y", java.replace("row.setEnabled(false);", ""), tokens, overview],
    ["segmented no row title", java.replace("rowTitle + t(", "t("), tokens, overview],
    // v286 blocker 1: viewport skips a section row (v285 defect class)
    ["overview mid viewport skips row1", java, tokens,
      overview.replace('"light_mid": 613', '"light_mid": 669')],
    ["overview mid viewport skips footer", java, tokens,
      overview.replace('"light_mid": 613', '"light_mid": 569')],
    ["overview bottom viewport skips blocked row", java, tokens,
      overview.replace('"light_bottom": 1668', '"light_bottom": 1800')],
    ["overview mid viewport deleted", java, tokens,
      overview.replace('"light_mid": 613', '"light_mid_gone": 613')],
    ["overview false caption claim", java, tokens,
      overview.replace("内容分区14行完整", "全组画全")],
    // S01: derived row model catches Java/overview drift both ways
    ["overview custom figure deleted", java, tokens,
      overview.replace('"custom_top": 344', '"custom_top_gone": 344')],
    ["overview owner state dropped", java, tokens,
      overview.replace('"light_bottom": (False, False, False, True, True, "zh")',
                       '"light_bottom": (False, False, False, False, True, "zh")')],
    ["overview hardcoded stale version", java, tokens,
      overview + "\n# 检查更新值1.0.54\n"],
    ["java adds row, overview stale", java.replace(
      'navRow(ver, "mail", t("反馈问题"',
      'navRow(ver, "info", t("新功能", "New feature"), null);\n' +
      '        LinearLayout fb2 = navRow(ver, "mail", t("反馈问题"'),
     tokens, overview],
    ["java deletes join-community, overview stale", java.replace(
      'LinearLayout qr = navRow(ver, "share", t("加入社群", "Join the community"), null);',
      ""), tokens, overview],
    // v286 blocker 2b: bilingual hardcoding bypasses t()
    ["toast hardcoded zh", java.replace(
      'toast(t("返回后清除", "Clears on return"));', 'toast("返回后清除");'),
      tokens, overview],
    ["sheet title hardcoded zh", java.replace(
      'showCheckSheet(t("外观", "Appearance")', 'showCheckSheet("外观"'),
      tokens, overview],
    ["row title hardcoded zh", java.replace(
      'navRow(app, "moon", t("外观", "Appearance")', 'navRow(app, "moon", "外观"'),
      tokens, overview],
    ["section label snapshot revert", java.replaceAll(
      'channelLabel(c.optString("id"), c.optString("label", c.optString("id")))',
      'c.optString("label", c.optString("id"))'), tokens, overview],
    ["update notesEn deleted", java, tokens, overview,
      { ...docs, update: (docs.update || "").replace(
        'found.optString("notesEn", found.optString("notes", ""))',
        'found.optString("notes", "")') }],
    // v286 blocker 2c: icon semantic swaps (uniqueness still holds)
    ["icon swap moon/translate", java
      .replace('navRow(app, "moon", t("外观"', 'navRow(app, "translate", t("外观"')
      .replace('navRow(app, "translate", t("界面语言"', 'navRow(app, "moon", t("界面语言"'),
      tokens, overview],
    ["icon swap channel rocket/heart", java
      .replace('case "new": return "rocket";', 'case "new": return "heart";')
      .replace('case "fun": return "heart";', 'case "fun": return "rocket";'),
      tokens, overview],
    ["icon swap rec compass/clock", java.replace(
      'String[] recKinds = {"compass", "clock", "bookmark"};',
      'String[] recKinds = {"clock", "compass", "bookmark"};'),
      tokens, overview],
    ["icon swap bell/cache", java
      .replace('navRow(sys, "bell", t("通知权限"', 'navRow(sys, "cache", t("通知权限"')
      .replace('navRow(sys, "cache", t("清除网页缓存"', 'navRow(sys, "bell", t("清除网页缓存"'),
      tokens, overview],
    // S02 (review-v292-settings §3): the six old bad forms that
    // used to pass, in their original probe shapes, plus variants.
    ["S02 P1 RenderEffect self-blur (R01)", java.replace(
      "bar.setBackgroundColor(bg());",
      "bar.setBackgroundColor(bg());\n        bar.setRenderEffect(createBlurEffect(24,24));"),
      tokens, overview],
    ["S02 P1b RenderEffect import", java.replace(
      "import android.view.Gravity;",
      "import android.graphics.RenderEffect;\nimport android.view.Gravity;"),
      tokens, overview],
    ["S02 P2 getChildAt writes status (R02)", java.replace(
      "updateValue.setText(s);",
      "((TextView) updateRow.getChildAt(3)).setText(s);"),
      tokens, overview],
    ["S02 P2b getChildAt alias", java.replace(
      "updateValue.setText(s);",
      "TextView v3 = (TextView) updateRow.getChildAt(3); v3.setText(s);"),
      tokens, overview],
    ["S02 P3 rowBase Gravity.CENTER", java.replace(
      "r.setOrientation(LinearLayout.HORIZONTAL);\n        r.setGravity(Gravity.CENTER_VERTICAL);",
      "r.setOrientation(LinearLayout.HORIZONTAL);\n        r.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["S02 P3b row title Gravity.CENTER", java.replace(
      "LinearLayout r = rowBase(g, kind);\n        TextView t = body(title, label());\n        t.setGravity(Gravity.START);",
      "LinearLayout r = rowBase(g, kind);\n        TextView t = body(title, label());\n        t.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["S02 P6 system Switch widget", java.replace(
      "final View sw = switchVisual(on);",
      "final View sw = new android.widget.Switch(this);"),
      tokens, overview],
    ["S02 P6b SwitchCompat import", java.replace(
      "import android.widget.TextView;",
      "import android.widget.TextView;\nimport androidx.appcompat.widget.SwitchCompat;"),
      tokens, overview],
    ["S02 P7 green switch #34C759", java.replace(
      'private int switchOn() { return dark ? Color.parseColor("#1F6FEB") : Color.parseColor("#0969DA"); }',
      'private int switchOn() { return dark ? Color.parseColor("#30D158") : Color.parseColor("#34C759"); }'),
      tokens, overview],
    ["S02 P7b green track literal", java.replace(
      "track.setBackground(rounded(on ? switchOn() : switchOff(), T_SWITCH_H / 2f));",
      'track.setBackground(rounded(on ? Color.parseColor("#34C759") : switchOff(), T_SWITCH_H / 2f));'),
      tokens, overview],
    ["S02 P8 group card background", java.replace(
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);",
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);\n        g.setBackground(rounded(surface(), T_ALERT_RADIUS));"),
      tokens, overview],
    ["S02 P8b group card colour+inset", java.replace(
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);",
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);\n        g.setBackgroundColor(surface());\n        g.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["S02 P8c caller-side group card", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setBackground(rounded(surface(), T_ALERT_RADIUS));"),
      tokens, overview],
    // Radius system (2026-12-25): circular arcs / off-ladder /
    // non-concentric / exponent drift must all go red.
    ["radius circular GradientDrawable revived", java.replace(
      "return new ContinuousDrawable(fillColor, radiusDp);",
      "android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable(); d.setCornerRadius(dp(radiusDp)); return d;"),
      tokens, overview],
    ["radius tile drawRoundRect revived", java.replace(
      "c.drawPath(continuousPath(0, 0, w, h, dp(T_ICON_TILE_RADIUS)), p);",
      "c.drawRoundRect(new RectF(0, 0, w, h), dp(T_ICON_TILE_RADIUS), dp(T_ICON_TILE_RADIUS), p);"),
      tokens, overview],
    ["radius exponent circle n=2 synced", java.replace(
      "T_CURVE_EXPONENT_X100 = 400", "T_CURVE_EXPONENT_X100 = 200"),
      (() => { const t = clone(tokens);
        t.constants.T_CURVE_EXPONENT_X100 = 200; return t; })(), overview],
    ["radius off-ladder tile synced", java.replace(
      "T_ICON_TILE_RADIUS = 7", "T_ICON_TILE_RADIUS = 11"),
      (() => { const t = clone(tokens);
        t.constants.T_ICON_TILE_RADIUS = 11; return t; })(), overview],
    ["radius non-concentric segmented synced", java.replace(
      "T_SEGMENTED_RADIUS_INNER = 8", "T_SEGMENTED_RADIUS_INNER = 10"),
      (() => { const t = clone(tokens);
        t.constants.T_SEGMENTED_RADIUS_INNER = 10; return t; })(), overview],
    ["radius overview circular tile", java, tokens,
      overview.replace("draw_squircle(dr, (m, ty", "dr.rounded_rectangle([m*SS, ty*SS, (m+32)*SS, (ty+32)*SS], 7*SS, fill=pal[\"tile\"]) or draw_squircle(dr, (m, ty")],
    ["radius bare clipToOutline revived", java.replace(
      "LinearLayout cardBox = new SquircleLayout(T_ALERT_RADIUS);",
      "LinearLayout cardBox = new LinearLayout(this); cardBox.setBackground(rounded(surface(), T_ALERT_RADIUS)); cardBox.setClipToOutline(true);"), tokens, overview],
    ["radius addRoundRect shortcut", java.replace(
      "double exponent = T_CURVE_EXPONENT_X100 / 100.0;",
      "p.addRoundRect(new RectF(left, top, right, bottom), r, r, Path.Direction.CW); return p;"), tokens, overview],
    ["radius sampling steps gutted", java.replace(
      "Math.max(16, Math.min(48, Math.round(r / 2f)))", "2"), tokens, overview],
    ["radius segmented inner uses outer", java.replace(
      "rounded(segmentedSelected(), T_SEGMENTED_RADIUS_INNER)",
      "rounded(segmentedSelected(), T_SEGMENTED_RADIUS_OUTER)"), tokens, overview],
    ["radius system registry deleted", java,
      (() => { const t = clone(tokens); delete t.radiusSystem; return t; })(),
      overview],
    ["S02 banned list entry deleted", java,
      (() => { const t = clone(tokens);
        t.banned = t.banned.filter((b) => !/green switch/.test(b));
        return t; })(), overview],
    // T01 (review-v293 §3): the four same-class variants that
    // used to pass, in the reviewer's probe shapes, plus kin.
    ["T01 groupHeader centred", java.replace(
      "h.setGravity(Gravity.START);", "h.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["T01 groupFooter centred", java.replace(
      "f.setGravity(Gravity.START);", "f.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["T01 account name centred", java.replace(
      "name.setGravity(Gravity.START);", "name.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["T01 account sub centred", java.replace(
      "sub.setGravity(Gravity.START);", "sub.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["T01 caller group tile flat paint", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setBackgroundColor(tile());"),
      tokens, overview],
    ["T01 caller group fill flat paint", java.replace(
      "LinearLayout blk = group();",
      "LinearLayout blk = group();\n        blk.setBackgroundColor(fill());"),
      tokens, overview],
    ["T01 caller group padding inset", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["T01 caller group elevation", java.replace(
      "LinearLayout sys = group();",
      "LinearLayout sys = group();\n        sys.setElevation(dp(T_SHEET_ELEVATION));"),
      tokens, overview],
    // U01 (review-v294 §1): the six same-class bypasses that
    // stayed green, in append shapes (pins intact), plus kin.
    ["U01 numeric gravity header", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        h.setGravity(17);"),
      tokens, overview],
    ["U01 combined gravity account", java.replace(
      "name.setGravity(Gravity.START);",
      "name.setGravity(Gravity.START);\n        name.setGravity(Gravity.CENTER_VERTICAL | Gravity.CENTER_HORIZONTAL);"),
      tokens, overview],
    ["U01 caller setPaddingRelative", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setPaddingRelative(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout v2 = ver; v2.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 groupHeaderText centred", java.replace(
      "private TextView groupHeaderText(String s) {\n        return ui(s, T_GROUP_HEADER_SP, W_SEMIBOLD, secondary(), T_GROUP_HEADER_LEADING);\n    }",
      "private TextView groupHeaderText(String s) {\n        TextView t = ui(s, T_GROUP_HEADER_SP, W_SEMIBOLD, secondary(), T_GROUP_HEADER_LEADING);\n        t.setGravity(Gravity.CENTER);\n        return t;\n    }"),
      tokens, overview],
    ["U01 caller setTranslationZ", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setTranslationZ(dp(T_SHEET_ELEVATION));"),
      tokens, overview],
    ["U01 alias chain rounded background", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout v2 = ver; View v3 = v2; v3.setBackground(rounded(tile(), T_ALERT_RADIUS));"),
      tokens, overview],
    ["U01 alias setPaddingRelative", java.replace(
      "LinearLayout blk = group();",
      "LinearLayout blk = group();\n        View b2 = blk; b2.setPaddingRelative(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 alias setTranslationZ", java.replace(
      "LinearLayout sys = group();",
      "LinearLayout sys = group();\n        View s2 = sys; s2.setTranslationZ(dp(T_SHEET_ELEVATION));"),
      tokens, overview],
    ["U01 alias foreground", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        View v2 = ver; v2.setForeground(rounded(tile(), T_ALERT_RADIUS));"),
      tokens, overview],
    ["U01 array alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout[] va = {ver}; va[0].setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 numeric combined gravity", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        h.setGravity(16 | 1);"),
      tokens, overview],
    ["U01 numeric gravity footer", java.replace(
      "f.setGravity(Gravity.START);",
      "f.setGravity(Gravity.START);\n        f.setGravity(17);"),
      tokens, overview],
    ["U01 gravity variable", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        int hg = 17; h.setGravity(hg);"),
      tokens, overview],
    ["U01 header factory alias centred", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        TextView h2 = h; h2.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["U01 account alias centred", java.replace(
      "name.setGravity(Gravity.START);",
      "name.setGravity(Gravity.START);\n        TextView n2 = name; n2.setGravity(Gravity.CENTER);"),
      tokens, overview],
    ["U01 textAlignment centred header", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        h.setTextAlignment(View.TEXT_ALIGNMENT_CENTER);"),
      tokens, overview],
    ["U01 numeric LayoutParams gravity header", java.replace(
      "content.addView(h);",
      "LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(-1, -2);\n        hlp.gravity = 1;\n        content.addView(h, hlp);"),
      tokens, overview],
    ["U01 centred helper laundering", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        centreIt(h);")
      .replace("private void groupHeader(String s) {",
        "private void centreIt(TextView v) { v.setGravity(Gravity.CENTER); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    ["U01 group param inset in navRow", java.replace(
      "LinearLayout r = rowBase(g, kind);\n        TextView t = body(title, label());",
      "LinearLayout r = rowBase(g, kind);\n        g.setPaddingRelative(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);\n        TextView t = body(title, label());"),
      tokens, overview],
    ["U01 group() translationZ", java.replace(
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);",
      "LinearLayout g = new LinearLayout(this);\n        g.setOrientation(LinearLayout.VERTICAL);\n        g.setTranslationZ(dp(T_SHEET_ELEVATION));"),
      tokens, overview],
    // T03: unconventional row constructions the event derivation
    // cannot consume must go red, not silently vanish.
    ["T03 unknown promoRow", java.replace(
      'LinearLayout fb = navRow(ver, "mail",',
      'promoRow(ver, t("推广", "Promo"));\n        LinearLayout fb = navRow(ver, "mail",'),
      tokens, overview],
    ["T03 navRow variable title", java.replace(
      'LinearLayout fb = navRow(ver, "mail",',
      'navRow(ver, "info", someTitle, null);\n        LinearLayout fb = navRow(ver, "mail",'),
      tokens, overview],
    ["T03 hand-built row", java.replace(
      "LinearLayout ver = group();",
      'LinearLayout ver = group();\n        LinearLayout promo = new LinearLayout(this); promo.addView(body(t("推广", "Promo"), label())); ver.addView(promo);'),
      tokens, overview],
    ["T03 helper handed group", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        addPromo(ver);"),
      tokens, overview],
    ["U01 ternary alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout v2 = true ? ver : acc; v2.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 double-cast alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout v2 = (LinearLayout) (View) ver; v2.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 reflection padding", java.replace(
      "LinearLayout ver = group();",
      'LinearLayout ver = group();\n        try { ver.getClass().getMethod("setPadding", int.class, int.class, int.class, int.class).invoke(ver, 1, 0, 1, 0); } catch (Exception ignored) {}'),
      tokens, overview],
    ["U01 collection alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        java.util.List.of(ver).get(0).setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 array element alias padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout[] va = new LinearLayout[1]; va[0] = ver; va[0].setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 parent padding escape", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ((View) ver.getParent()).setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U01 margin LayoutParams inset", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(-1, -2); vlp.leftMargin = dp(T_PAGE_MARGIN); vlp.rightMargin = dp(T_PAGE_MARGIN); ver.setLayoutParams(vlp);"),
      tokens, overview],
    ["U01 translationX inset", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setTranslationX(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["U01 scale shrink group", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        ver.setScaleX(0.9f);"),
      tokens, overview],
    ["U01 centred toast overload", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        toast(h);")
      .replace("private void groupHeader(String s) {",
        "private void toast(TextView v) { v.setGravity(Gravity.CENTER); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    // U02 (review-v295 §3): the 19 same-class bypasses that
    // stayed green, in the reviewer's probe shapes, plus kin.
    // A: alias laundering through functional/wrapper carriers.
    ["U02 A Consumer alias", ins(
      `java.util.function.Consumer<LinearLayout> c = v -> v.${PAD}; c.accept(ver);`),
      tokens, overview],
    ["U02 A Supplier alias", ins(
      `java.util.function.Supplier<LinearLayout> s = () -> ver; s.get().${PAD};`),
      tokens, overview],
    ["U02 A Stream forEach alias", ins(
      `java.util.stream.Stream.of(ver).forEach(v -> v.${PAD});`),
      tokens, overview],
    ["U02 A WeakReference alias", ins(
      `new java.lang.ref.WeakReference<>(ver).get().${PAD};`),
      tokens, overview],
    ["U02 A AtomicReference alias", ins(
      `new java.util.concurrent.atomic.AtomicReference<>(ver).get().${PAD};`),
      tokens, overview],
    ["U02 A Object cast alias", ins(
      `Object o = ver; ((LinearLayout) o).${PAD};`), tokens, overview],
    ["U02 A switch expression alias", ins(
      `LinearLayout v2 = switch (1) { default -> ver; }; v2.${PAD};`),
      tokens, overview],
    ["U02 A for-each alias", ins(
      `for (LinearLayout v2 : new LinearLayout[]{ver}) v2.${PAD};`),
      tokens, overview],
    ["U02 A Map alias", ins(
      `java.util.Map<String, LinearLayout> mp = new java.util.HashMap<>(); mp.put("k", ver); mp.get("k").${PAD};`),
      tokens, overview],
    ["U02 A List forEach alias", ins(
      `java.util.List.of(ver).forEach(v -> v.${PAD});`), tokens, overview],
    ["U02 A Optional ifPresent alias", ins(
      `java.util.Optional.of(ver).ifPresent(v -> v.${PAD});`),
      tokens, overview],
    ["U02 A Function apply alias", ins(
      `java.util.function.Function<LinearLayout, LinearLayout> f = v -> { v.${PAD}; return v; }; f.apply(ver);`),
      tokens, overview],
    ["U02 A click listener on group", ins(
      `ver.setOnClickListener(v -> v.${PAD});`), tokens, overview],
    // B: conditional reassignment must not clear taint.
    ["U02 B conditional clear", ins(
      `LinearLayout v2 = ver; if (updateStatus.isEmpty()) v2 = accRow; v2.${PAD};`),
      tokens, overview],
    ["U02 B braced conditional clear", ins(
      `LinearLayout v2 = ver; if (updateStatus.isEmpty()) { v2 = accRow; } v2.${PAD};`),
      tokens, overview],
    ["U02 B else clear", ins(
      `LinearLayout v2 = ver; if (updateStatus.isEmpty()) { } else v2 = accRow; v2.${PAD};`),
      tokens, overview],
    ["U02 B loop clear", ins(
      `LinearLayout v2 = ver; for (int i = 0; i < 1; i++) v2 = accRow; v2.${PAD};`),
      tokens, overview],
    // C: page-container horizontal inset.
    ["U02 C content padding", java.replace("LinearLayout app = group();",
      `LinearLayout app = group();\n        content.${PAD};`),
      tokens, overview],
    ["U02 C scroll padding", java.replace("LinearLayout app = group();",
      `LinearLayout app = group();\n        scroll.${PAD};`),
      tokens, overview],
    ["U02 C content alias padding", java.replace(
      "LinearLayout app = group();",
      `LinearLayout app = group();\n        View c2 = content; c2.${PAD};`),
      tokens, overview],
    ["U02 C content translationX", java.replace(
      "LinearLayout app = group();",
      "LinearLayout app = group();\n        content.setTranslationX(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["U02 C scroll scrollTo x", java.replace(
      "LinearLayout app = group();",
      "LinearLayout app = group();\n        scroll.scrollTo(dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    // D: group transform/clip/displacement family.
    ["U02 D animate translationX", ins(
      "ver.animate().translationX(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["U02 D animate scaleX", ins("ver.animate().scaleX(0.9f);"),
      tokens, overview],
    ["U02 D offsetLeftAndRight", ins(
      "ver.offsetLeftAndRight(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["U02 D setClipBounds", ins(
      "ver.setClipBounds(new android.graphics.Rect(dp(T_PAGE_MARGIN), 0, dp(T_CONTENT_MAX_WIDTH), dp(T_CONTENT_MAX_WIDTH)));"),
      tokens, overview],
    ["U02 D setLeft", ins("ver.setLeft(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["U02 D scrollTo", ins("ver.scrollTo(-dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["U02 D animator variable", ins(
      "android.view.ViewPropertyAnimator a = ver.animate(); a.translationX(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["U02 D setScrollX", ins("ver.setScrollX(-dp(T_PAGE_MARGIN));"),
      tokens, overview],
    // E: paragraph-alignment centring.
    ["U02 E AlignmentSpan account", java.replace(
      "name.setGravity(Gravity.START);",
      "name.setGravity(Gravity.START);\n        android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.AlignmentSpan.Standard(android.text.Layout.Alignment.ALIGN_CENTER), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["U02 E AlignmentSpan variable", java.replace(
      "name.setGravity(Gravity.START);",
      "name.setGravity(Gravity.START);\n        android.text.Layout.Alignment al = android.text.Layout.Alignment.ALIGN_CENTER; android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.AlignmentSpan.Standard(al), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    // F: helper chains of any depth inherit the alignment scope.
    ["U02 F four-layer helper", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        centreA(h);")
      .replace("private void groupHeader(String s) {",
        "private void centreA(TextView v) { centreB(v); }\n    private void centreB(TextView v) { centreC(v); }\n    private void centreC(TextView v) { centreD(v); }\n    private void centreD(TextView v) { v.setGravity(Gravity.CENTER); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    ["U02 F six-layer helper", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        centreA(h);")
      .replace("private void groupHeader(String s) {",
        "private void centreA(TextView v) { centreB(v); }\n    private void centreB(TextView v) { centreC(v); }\n    private void centreC(TextView v) { centreD(v); }\n    private void centreD(TextView v) { centreE(v); }\n    private void centreE(TextView v) { centreF(v); }\n    private void centreF(TextView v) { v.setGravity(Gravity.CENTER); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    ["U02 F method-ref helper", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        java.util.function.Consumer<TextView> c = this::centreIt; c.accept(h);")
      .replace("private void groupHeader(String s) {",
        "private void centreIt(TextView v) { v.setGravity(Gravity.CENTER); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    // S05 closed (v296): mono revival in any spelling is red.
    ["S05 mono CJK about revived", java.replace(
      'TextView ver = footnote(t("版本 ", "Version ") + versionName(), secondary());',
      'TextView ver = mono(t("版本 ", "Version ") + versionName(), T_FOOTNOTE_SP, secondary());'),
      tokens, overview],
    ["S05 monoValue true revived", java.replace(
      'ni + t(" 条", ni == 1 ? " item" : " items"));',
      'ni + t(" 条", ni == 1 ? " item" : " items"), true);'),
      tokens, overview],
    ["S05 monospace typeface about", java.replace(
      'TextView ver = footnote(t("版本 ", "Version ") + versionName(), secondary());',
      'TextView ver = footnote(t("版本 ", "Version ") + versionName(), secondary());\n        ver.setTypeface(Typeface.create("monospace", Typeface.NORMAL));'),
      tokens, overview],
    ["S05 Typeface.MONOSPACE value", java.replace(
      "TextView v = hasValue ? valueText(value, secondary()) : null;",
      "TextView v = hasValue ? valueText(value, secondary()) : null;\n        if (hasValue) v.setTypeface(Typeface.MONOSPACE);"),
      tokens, overview],
    ["S05 mono helper count revived", java.replace(
      'ni + t(" 条", ni == 1 ? " item" : " items"));',
      'mono(ni + t(" 条", ni == 1 ? " item" : " items"), T_VALUE_SP, secondary()).getText().toString());'),
      tokens, overview],
    // U03 (review-v296-u03-probe): the 8 green residuals in
    // their original probe shapes, plus same-family kin.
    // B2: short-circuit / ternary-branch assignment must not
    // clear group taint (may-analysis at expression level).
    ["U03 B2 short-circuit && clear", ins(
      `LinearLayout v2 = ver; boolean bb = login.isEmpty() && (v2 = accRow) != null; v2.${PAD};`),
      tokens, overview],
    ["U03 B2 short-circuit || clear", ins(
      `LinearLayout v2 = ver; boolean bb = !login.isEmpty() || (v2 = accRow) != null; v2.${PAD};`),
      tokens, overview],
    ["U03 B ternary-branch clear", ins(
      `LinearLayout v2 = ver; boolean bb = login.isEmpty() ? (v2 = accRow) != null : true; v2.${PAD};`),
      tokens, overview],
    ["U03 B while short-circuit clear", ins(
      `LinearLayout v2 = ver; while (login.isEmpty() && (v2 = accRow) != null) { break; } v2.${PAD};`),
      tokens, overview],
    ["U03 B assert clear", ins(
      `LinearLayout v2 = ver; assert (v2 = accRow) != null; v2.${PAD};`),
      tokens, overview],
    // D5: rotation/pivot/animation transform family on the group
    // and on the page container.
    ["U03 D5 setRotationY group", ins("ver.setRotationY(12f);"),
      tokens, overview],
    ["U03 D setRotation group", ins("ver.setRotation(12f);"),
      tokens, overview],
    ["U03 D setRotationX group", ins("ver.setRotationX(12f);"),
      tokens, overview],
    ["U03 D animate rotation group", ins("ver.animate().rotation(12f);"),
      tokens, overview],
    ["U03 D animate rotationY group", ins("ver.animate().rotationY(12f);"),
      tokens, overview],
    ["U03 D setPivotX group", ins("ver.setPivotX(0f);"), tokens, overview],
    ["U03 D startAnimation group", ins(
      "ver.startAnimation(new android.view.animation.RotateAnimation(0f, 12f));"),
      tokens, overview],
    ["U03 D content setRotationY", java.replace(
      "LinearLayout app = group();",
      "LinearLayout app = group();\n        content.setRotationY(12f);"),
      tokens, overview],
    // E2/E3: paragraph-span whitelist and direction whitelist.
    ["U03 E2 LeadingMarginSpan account", nameIns(
      "android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.LeadingMarginSpan.Standard(dp(T_PAGE_MARGIN)), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["U03 E QuoteSpan account", nameIns(
      "android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.QuoteSpan(label()), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["U03 E TabStopSpan account", nameIns(
      "android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.TabStopSpan.Standard(dp(T_PAGE_MARGIN)), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["U03 E setSpan helper result", nameIns(
      "android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(makeSpan(), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["U03 E3 layoutDirection RTL account", nameIns(
      "name.setLayoutDirection(android.view.View.LAYOUT_DIRECTION_RTL);"),
      tokens, overview],
    ["U03 E textDirection RTL account", nameIns(
      "name.setTextDirection(android.view.View.TEXT_DIRECTION_RTL);"),
      tokens, overview],
    ["U03 E layoutDirection RTL group", ins(
      "ver.setLayoutDirection(android.view.View.LAYOUT_DIRECTION_RTL);"),
      tokens, overview],
    ["U03 E layoutDirection variable", nameIns(
      "int dir = android.view.View.LAYOUT_DIRECTION_RTL; name.setLayoutDirection(dir);"),
      tokens, overview],
    ["U03 E content layoutDirection RTL", java.replace(
      "LinearLayout app = group();",
      "LinearLayout app = group();\n        content.setLayoutDirection(android.view.View.LAYOUT_DIRECTION_RTL);"),
      tokens, overview],
    // E5: monospace assembled spelling / non-literal carriers.
    ["U03 E5 mono+space concat about", java.replace(aboutVer,
      aboutVer + '\n        ver.setTypeface(Typeface.create("mono" + "space", Typeface.NORMAL));'),
      tokens, overview],
    ["U03 E5 char+string mono about", java.replace(aboutVer,
      aboutVer + "\n        ver.setTypeface(Typeface.create('m' + \"onospace\", Typeface.NORMAL));"),
      tokens, overview],
    ["U03 E5 StringBuilder mono about", java.replace(aboutVer,
      aboutVer + '\n        ver.setTypeface(Typeface.create(new StringBuilder("mono").append("space").toString(), Typeface.NORMAL));'),
      tokens, overview],
    ["U03 E5 char array mono about", java.replace(aboutVer,
      aboutVer + "\n        ver.setTypeface(Typeface.create(new String(new char[]{'m','o','n','o','s','p','a','c','e'}), Typeface.NORMAL));"),
      tokens, overview],
    ["U03 E5 constant mono about", java.replace(aboutVer,
      aboutVer + "\n        ver.setTypeface(Typeface.create(MONO_FAMILY, Typeface.NORMAL));")
      .replace("public class SettingsActivity extends Activity {",
        'public class SettingsActivity extends Activity {\n    private static final String MONO_FAMILY = "mono" + "space";'),
      tokens, overview],
    ["U03 E5 format mono about", java.replace(aboutVer,
      aboutVer + '\n        ver.setTypeface(Typeface.create(String.format("%s%s", "mono", "space"), Typeface.NORMAL));'),
      tokens, overview],
    ["U03 E5 toLowerCase mono about", java.replace(aboutVer,
      aboutVer + '\n        ver.setTypeface(Typeface.create("MONOSPACE".toLowerCase(), Typeface.NORMAL));'),
      tokens, overview],
    ["U03 E5 Typeface.Builder about", java.replace(aboutVer,
      aboutVer + '\n        ver.setTypeface(new Typeface.Builder("mono" + "space").build());'),
      tokens, overview],
    ["U03 E5 setTypeface variable about", java.replace(aboutVer,
      aboutVer + "\n        android.graphics.Typeface tf = Typeface.create(\"mono\" + \"space\", Typeface.NORMAL); ver.setTypeface(tf);"),
      tokens, overview],
    // F1/F2/F5: nested-type helpers, plus any-modifier outer
    // helper, nested constructor, local/top-level type, and a
    // centred-category overload under a non-private modifier.
    ["U03 F1 nested static class centre", typeIns(
      "private static class H { static void c(TextView t) { t.setGravity(Gravity.CENTER); } }",
      "H.c(name);"), tokens, overview],
    ["U03 F2 enum centre", typeIns(
      "private enum E { C; void go(TextView t) { t.setGravity(Gravity.CENTER); } }",
      "E.C.go(name);"), tokens, overview],
    ["U03 F5 interface default centre", typeIns(
      "private interface I { default void go(TextView t) { t.setGravity(Gravity.CENTER); } }",
      "new I() {}.go(name);"), tokens, overview],
    ["U03 F nested constructor centre", typeIns(
      "private static class H { H(TextView t) { t.setGravity(Gravity.CENTER); } }",
      "new H(name);"), tokens, overview],
    ["U03 F package-private helper centre", typeIns(
      "void centreIt(TextView t) { t.setGravity(Gravity.CENTER); }",
      "centreIt(name);"), tokens, overview],
    ["U03 F public helper centre", typeIns(
      "public void centreIt(TextView t) { t.setGravity(Gravity.CENTER); }",
      "centreIt(name);"), tokens, overview],
    ["U03 F local class centre", ins(
      "class H { static void c(TextView t) { t.setGravity(Gravity.CENTER); } } H.c(name);"),
      tokens, overview],
    ["U03 F top-level class centre", ins("X.c(name);") +
      "\nclass X { static void c(TextView t) { t.setGravity(android.view.Gravity.CENTER); } }\n",
      tokens, overview],
    ["U03 F toast overload centre", typeIns(
      "void toast(TextView t) { t.setGravity(Gravity.CENTER); }",
      "toast(name);"), tokens, overview],
    // v298 (review-v297 §3): the 14 green residuals in their
    // original probe shapes, plus same-family kin.
    // A1: view-tree lookup alias.
    ["v298 A1 findViewById alias padding", ins(
      `int gid = View.generateViewId(); ver.setId(gid); LinearLayout v2 = findViewById(gid); v2.${PAD};`),
      tokens, overview],
    ["v298 A findViewById direct padding", ins(
      `findViewById(View.generateViewId()).${PAD};`), tokens, overview],
    ["v298 A findViewWithTag alias padding", ins(
      `LinearLayout v2 = (LinearLayout) ver.findViewWithTag("x"); v2.${PAD};`),
      tokens, overview],
    ["v298 A helper handed lookup", ins(
      "addPromo(findViewById(View.generateViewId()));"), tokens, overview],
    // F1: expression-bodied field lambda helper.
    ["v298 F1 field lambda centre", typeIns(
      "private final java.util.function.Consumer<TextView> centreField = t -> t.setGravity(Gravity.CENTER);",
      "centreField.accept(name);"), tokens, overview],
    ["v298 F field lambda END", typeIns(
      "private final java.util.function.Consumer<TextView> rightField = t -> t.setGravity(Gravity.END);",
      "rightField.accept(name);"), tokens, overview],
    ["v298 F field lambda cast END", typeIns(
      "private final java.util.function.Consumer<TextView> rightField = t -> ((TextView) t).setGravity(Gravity.END);",
      "rightField.accept(name);"), tokens, overview],
    // C1-C4: page chain wrap/contentLp/content in build().
    ["v298 C1 wrap padding", buildIns(`wrap.${PAD};`), tokens, overview],
    ["v298 C2 contentLp margins", buildIns(
      "contentLp.leftMargin = dp(T_PAGE_MARGIN); contentLp.rightMargin = dp(T_PAGE_MARGIN);"),
      tokens, overview],
    ["v298 C3 content setClipBounds", java.replace(
      "content.setOrientation(LinearLayout.VERTICAL);",
      "content.setOrientation(LinearLayout.VERTICAL);\n        content.setClipBounds(new android.graphics.Rect(dp(T_PAGE_MARGIN), 0, dp(T_CONTENT_MAX_WIDTH), dp(T_CONTENT_MAX_WIDTH)));"),
      tokens, overview],
    ["v298 C4 content animate scaleXBy", ins(
      "content.animate().scaleXBy(-0.1f);"), tokens, overview],
    ["v298 C wrap setClipBounds", buildIns(
      "wrap.setClipBounds(new android.graphics.Rect(dp(T_PAGE_MARGIN), 0, dp(T_CONTENT_MAX_WIDTH), dp(T_CONTENT_MAX_WIDTH)));"),
      tokens, overview],
    ["v298 C wrap alias padding", buildIns(
      `View w2 = wrap; w2.${PAD};`), tokens, overview],
    ["v298 C contentLp alias margin", buildIns(
      "FrameLayout.LayoutParams lp2 = contentLp; lp2.leftMargin = dp(T_PAGE_MARGIN);"),
      tokens, overview],
    ["v298 C contentLp setMargins", buildIns(
      "contentLp.setMargins(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);"),
      tokens, overview],
    ["v298 C contentLp setMarginStart", buildIns(
      "contentLp.setMarginStart(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v298 C content params margin chain", buildIns(
      "((FrameLayout.LayoutParams) content.getLayoutParams()).leftMargin = dp(T_PAGE_MARGIN);"),
      tokens, overview],
    ["v298 C wrap animate translationXBy", buildIns(
      "wrap.animate().translationXBy(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    // D1-D4: animate *By family + animation matrix.
    ["v298 D1 animate scaleXBy group", ins(
      "ver.animate().scaleXBy(-0.1f);"), tokens, overview],
    ["v298 D2 animate translationXBy group", ins(
      "ver.animate().translationXBy(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["v298 D3 setAnimationMatrix group", ins(
      "android.graphics.Matrix mx = new android.graphics.Matrix(); mx.setScale(0.9f, 1f); ver.setAnimationMatrix(mx);"),
      tokens, overview],
    ["v298 D4 animate xBy group", ins(
      "ver.animate().xBy(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v298 D animate yBy group", ins(
      "ver.animate().yBy(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v298 D animate translationYBy group", ins(
      "ver.animate().translationYBy(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["v298 D animate scaleYBy group", ins(
      "ver.animate().scaleYBy(-0.1f);"), tokens, overview],
    ["v298 D animate translationZBy group", ins(
      "ver.animate().translationZBy(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["v298 D animate zBy group", ins(
      "ver.animate().zBy(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v298 D getAnimationMatrix chain group", ins(
      "ver.getAnimationMatrix().setScale(0.9f, 1f);"), tokens, overview],
    ["v298 D animator variable scaleXBy", ins(
      "android.view.ViewPropertyAnimator a = ver.animate(); a.scaleXBy(-0.1f);"),
      tokens, overview],
    ["v298 D Consumer animate scaleXBy", ins(
      "java.util.function.Consumer<LinearLayout> c = v -> v.animate().scaleXBy(-0.1f); c.accept(ver);"),
      tokens, overview],
    ["v298 D content animate xBy", ins(
      "content.animate().xBy(dp(T_PAGE_MARGIN));"), tokens, overview],
    // E1-E4: END receiver classification, text morph, family sites.
    ["v298 E1 groupHeader END", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        h.setGravity(Gravity.END);"),
      tokens, overview],
    ["v298 E row title END", java.replace(
      "TextView t = body(title, label());\n        t.setGravity(Gravity.START);",
      "TextView t = body(title, label());\n        t.setGravity(Gravity.START);\n        t.setGravity(Gravity.END);"),
      tokens, overview],
    ["v298 E account name END", nameIns("name.setGravity(Gravity.END);"),
      tokens, overview],
    ["v298 E groupFooter END", java.replace(
      "f.setGravity(Gravity.START);",
      "f.setGravity(Gravity.START);\n        f.setGravity(Gravity.END);"),
      tokens, overview],
    ["v298 E cast groupHeader END", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START);\n        ((TextView) h).setGravity(Gravity.END);"),
      tokens, overview],
    ["v298 E LayoutParams gravity END header", java.replace(
      "content.addView(h);",
      "LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(-1, -2);\n        hlp.gravity = Gravity.END;\n        content.addView(h, hlp);"),
      tokens, overview],
    ["v298 E helper param v END", typeIns(
      "private void rightIt(TextView v) { v.setGravity(Gravity.END); }",
      "rightIt(name);"), tokens, overview],
    ["v298 E2 setTextScaleX account", nameIns(
      "name.setTextScaleX(0.5f);"), tokens, overview],
    ["v298 E3 setLetterSpacing account", nameIns(
      "name.setLetterSpacing(0.5f);"), tokens, overview],
    ["v298 E paint setTextScaleX account", nameIns(
      "name.getPaint().setTextScaleX(0.5f);"), tokens, overview],
    ["v298 E4 sans family swapped to serif",
      java.replaceAll('"sans-serif"', '"serif"'), tokens, overview],
    ["v298 E brand family swapped to sans", java.replace(
      'Typeface.create("serif"', 'Typeface.create("sans-serif"'),
      tokens, overview],
    ["v298 E serif extra site", nameIns(
      'name.setTypeface(Typeface.create("serif", Typeface.NORMAL));'),
      tokens, overview],
    ["v298 E sans-serif extra site", nameIns(
      'name.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));'),
      tokens, overview],
    ["v298 E serif concat extra site", nameIns(
      'name.setTypeface(Typeface.create("ser" + "if", Typeface.NORMAL));'),
      tokens, overview],
    ["v298 E Typeface.SERIF account", nameIns(
      "name.setTypeface(Typeface.SERIF);"), tokens, overview],
    // v299 (review-v298 §3): the 15 green residuals in their
    // original probe shapes, plus same-root-cause kin. Five
    // root causes, fail-closed: (1) danger/taint crosses member
    // boundaries (field lambda/method-ref/stash), (2) page
    // geometry outside the named chain (decorView/window/
    // contentLp.width), (3) group/page receiver unknown method
    // is whitelist-red (setZ/setAlpha/setLayerType/dividers),
    // (4) text classification holes (numeric weight, setTextSize
    // site, setLineSpacing site, valueText placement),
    // (5) labelled block is a conditional context.
    // A-N1/F-N1/F-N2 root cause 1 originals.
    ["v299 A-N1 field stash cross-method padding", typeIns(
      `private LinearLayout stash; private void padStash() { stash.${PAD}; }`,
      "stash = ver; padStash();"), tokens, overview],
    ["v299 F-N1 field pad lambda accept group", typeIns(
      `private final java.util.function.Consumer<LinearLayout> padField = g -> g.${PAD};`,
      "padField.accept(ver);"), tokens, overview],
    ["v299 F-N2 field method-ref accept group", typeIns(
      `private void padGroup(LinearLayout g) { g.${PAD}; } private final java.util.function.Consumer<LinearLayout> padRef = this::padGroup;`,
      "padRef.accept(ver);"), tokens, overview],
    ["v299 field lambda array accept group", typeIns(
      `private final java.util.function.Consumer<LinearLayout>[] padArr = new java.util.function.Consumer[]{ g -> g.${PAD} };`,
      "padArr[0].accept(ver);"), tokens, overview],
    ["v299 field lambda andThen accept group", typeIns(
      `private final java.util.function.Consumer<LinearLayout> padField = g -> g.${PAD};`,
      "padField.andThen(g -> {}).accept(ver);"), tokens, overview],
    ["v299 local from field danger accept group", typeIns(
      `private final java.util.function.Consumer<LinearLayout> padField = g -> g.${PAD};`,
      "java.util.function.Consumer<LinearLayout> c = padField; c.accept(ver);"),
      tokens, overview],
    ["v299 local method-ref danger accept group", typeIns(
      `private void padGroup(LinearLayout g) { g.${PAD}; }`,
      "java.util.function.Consumer<LinearLayout> c = this::padGroup; c.accept(ver);"),
      tokens, overview],
    ["v299 static method-ref field accept group", typeIns(
      `private static void padGroup(LinearLayout g) { g.${PAD}; } private final java.util.function.Consumer<LinearLayout> padRef = SettingsActivity::padGroup;`,
      "padRef.accept(ver);"), tokens, overview],
    ["v299 known-name dangerous overload handed group", typeIns(
      `private void heading(LinearLayout g) { g.${PAD}; }`,
      "heading(ver);"), tokens, overview],
    ["v299 group stored in collection field", typeIns(
      "private final java.util.List<LinearLayout> stashList = new java.util.ArrayList<>();",
      "stashList.add(ver);"), tokens, overview],
    ["v299 page container stored in field", typeIns(
      "private LinearLayout stash;", "stash = content;"), tokens, overview],
    ["v299 stash unknown method in helper", typeIns(
      "private LinearLayout stash; private void pokeStash() { stash.bringToFront(); }",
      "stash = ver; pokeStash();"), tokens, overview],
    ["v299 lambda stash capture group", ins(
      `java.util.function.Consumer<LinearLayout> c = g -> { stash2 = g; }; c.accept(ver);`)
      .replace("private void groupHeader(String s) {",
        "private LinearLayout stash2;\n    private void groupHeader(String s) {"),
      tokens, overview],
    ["v299 anon consumer field accept group", typeIns(
      `private final java.util.function.Consumer<LinearLayout> padAnon = new java.util.function.Consumer<LinearLayout>() { public void accept(LinearLayout g) { g.${PAD}; } };`,
      "padAnon.accept(ver);"), tokens, overview],
    // A-N2/C-N1/C-N2 root cause 2 originals.
    ["v299 A-N2 decorView padding", ins(
      `getWindow().getDecorView().${PAD};`), tokens, overview],
    ["v299 C-N1 contentLp width field", buildIns(
      "contentLp.width = dp(T_ALERT_MAX_WIDTH);"), tokens, overview],
    ["v299 C-N2 window setLayout narrow", ins(
      "getWindow().setLayout(dp(T_ALERT_MAX_WIDTH), -1);"), tokens, overview],
    ["v299 decorView alias padding", ins(
      `android.view.View dv = getWindow().getDecorView(); dv.${PAD};`),
      tokens, overview],
    ["v299 window alias setLayout", ins(
      "android.view.Window w = getWindow(); w.setLayout(dp(T_ALERT_MAX_WIDTH), -1);"),
      tokens, overview],
    ["v299 window setGravity END", ins(
      "getWindow().setGravity(Gravity.END);"), tokens, overview],
    ["v299 window attributes width", ins(
      "getWindow().getAttributes().width = dp(T_ALERT_MAX_WIDTH);"),
      tokens, overview],
    ["v299 contentLp alias width", buildIns(
      "FrameLayout.LayoutParams lp2 = contentLp; lp2.width = dp(T_ALERT_MAX_WIDTH);"),
      tokens, overview],
    ["v299 contentLp height field", buildIns(
      "contentLp.height = dp(T_ALERT_MAX_WIDTH);"), tokens, overview],
    ["v299 content params width chain", buildIns(
      "((FrameLayout.LayoutParams) content.getLayoutParams()).width = dp(T_ALERT_MAX_WIDTH);"),
      tokens, overview],
    ["v299 group reparented narrow lp", ins(
      "content.addView(ver, new LinearLayout.LayoutParams(dp(T_ALERT_MAX_WIDTH), -2));"),
      tokens, overview],
    ["v299 contentLp alias gravity END", buildIns(
      "FrameLayout.LayoutParams lp2 = contentLp; lp2.gravity = Gravity.END;"),
      tokens, overview],
    // C-N3/D-N1/D-N2/D-N3 root cause 3 originals.
    ["v299 C-N3 group dividers", ins(
      "ver.setShowDividers(LinearLayout.SHOW_DIVIDER_MIDDLE); ver.setDividerDrawable(rounded(hairline(), 0)); ver.setDividerPadding(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["v299 D-N1 group setZ", ins("ver.setZ(dp(T_PAGE_MARGIN));"),
      tokens, overview],
    ["v299 D-N2 group setAlpha static", ins("ver.setAlpha(0.5f);"),
      tokens, overview],
    ["v299 D-N3 group setLayerType paint alpha", ins(
      "android.graphics.Paint pa = new android.graphics.Paint(); pa.setAlpha(128); ver.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, pa);"),
      tokens, overview],
    ["v299 group bringToFront unknown", ins("ver.bringToFront();"),
      tokens, overview],
    ["v299 group setFocusable unknown", ins("ver.setFocusable(true);"),
      tokens, overview],
    ["v299 group getChildAt padding", ins(
      `ver.getChildAt(0).${PAD};`), tokens, overview],
    ["v299 page unknown method", ins(
      "content.setNestedScrollingEnabled(false);"), tokens, overview],
    ["v299 scroll unknown method", ins(
      "scroll.setSmoothScrollingEnabled(false);"), tokens, overview],
    ["v299 root setZ in helper", typeIns(
      "private void pokeRoot() { root.setZ(dp(T_PAGE_MARGIN)); }",
      "pokeRoot();"), tokens, overview],
    ["v299 group setClipToPadding", ins("ver.setClipToPadding(false);"),
      tokens, overview],
    ["v299 group divider padding only", ins(
      "ver.setDividerPadding(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v299 content setAlpha static", ins("content.setAlpha(0.5f);"),
      tokens, overview],
    ["v299 g param unknown method", java.replace(
      "g.addView(r);\n        return r;",
      "g.bringToFront();\n        g.addView(r);\n        return r;"),
      tokens, overview],
    // E-N1..E-N4 root cause 4 originals.
    ["v299 E-N1 sans numeric weight 700", nameIns(
      "name.setTypeface(sans(700));"), tokens, overview],
    ["v299 E-N2 setTextSize title token account", nameIns(
      "name.setTextSize(T_TITLE_SP);"), tokens, overview],
    ["v299 E-N3 fake valueText full-width END", ins(
      'TextView fake = valueText(t("x","x"), secondary()); fake.setGravity(Gravity.END); content.addView(fake, new LinearLayout.LayoutParams(-1, -2));'),
      tokens, overview],
    ["v299 E-N4 setLineSpacing account", nameIns(
      "name.setLineSpacing(dp(T_PAGE_MARGIN), 1f);"), tokens, overview],
    ["v299 sans numeric weight 600", nameIns(
      "name.setTypeface(sans(600));"), tokens, overview],
    ["v299 sans variable weight", nameIns(
      "int w = 700; name.setTypeface(sans(w));"), tokens, overview],
    ["v299 setTextSize complex unit account", nameIns(
      "name.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, T_TITLE_SP);"),
      tokens, overview],
    ["v299 setLineHeight account", nameIns(
      "name.setLineHeight(dp(T_PAGE_MARGIN));"), tokens, overview],
    ["v299 font variation wght account", nameIns(
      "name.setFontVariationSettings(\"'wght' 700\");"), tokens, overview],
    ["v299 fake valueText no END add", ins(
      'TextView fake = valueText(t("x","x"), secondary()); content.addView(fake);'),
      tokens, overview],
    ["v299 valueText via helper full-width END", typeIns(
      'private TextView fakeValue() { return valueText(t("x","x"), secondary()); }',
      "TextView fake = fakeValue(); fake.setGravity(Gravity.END); content.addView(fake);"),
      tokens, overview],
    ["v299 Typeface.create numeric weight", nameIns(
      'name.setTypeface(Typeface.create(Typeface.create("sans-serif", Typeface.NORMAL), 700, false));'),
      tokens, overview],
    // B-N1 root cause 5 original.
    ["v299 B-N1 labelled block skips clear", ins(
      `LinearLayout v2 = ver; label: { if (login.isEmpty()) break label; v2 = accRow; } v2.${PAD};`),
      tokens, overview],
    ["v299 labelled nested block skips clear", ins(
      `LinearLayout v2 = ver; outer: { if (login.isEmpty()) break outer; inner: { v2 = accRow; } } v2.${PAD};`),
      tokens, overview],
    ["v299 labelled while break skips clear", ins(
      `LinearLayout v2 = ver; label: while (true) { if (login.isEmpty()) break label; v2 = accRow; break; } v2.${PAD};`),
      tokens, overview],
    // v300 (review-v299 §3): the 4 green residuals in their
    // original probe shapes, plus same-root-cause kin.
    // D1 root cause 3: animate terminal-value classification.
    ["v300 D1 group animate alpha half", ins(
      "ver.animate().alpha(0.5f);"), tokens, overview],
    ["v300 group animate alpha zero", ins(
      "ver.animate().alpha(0f);"), tokens, overview],
    ["v300 group animate alphaBy negative", ins(
      "ver.animate().alphaBy(-0.5f);"), tokens, overview],
    ["v300 group animate alpha variable", ins(
      "float av = 0.5f; ver.animate().alpha(av);"), tokens, overview],
    ["v300 group animate alpha expression", ins(
      "ver.animate().alpha(0.5f + 0.5f);"), tokens, overview],
    ["v300 animator alias alpha half", ins(
      "android.view.ViewPropertyAnimator a = ver.animate(); a.alpha(0.5f);"),
      tokens, overview],
    ["v300 animate chained duration alpha half", ins(
      "ver.animate().setDuration(200).alpha(0.5f);"), tokens, overview],
    ["v300 content animate alpha half", ins(
      "content.animate().alpha(0.5f);"), tokens, overview],
    ["v300 account fade-out outside toast", nameIns(
      "name.animate().alpha(0f);"), tokens, overview],
    ["v300 ObjectAnimator alpha group", ins(
      'android.animation.ObjectAnimator.ofFloat(ver, "alpha", 0.5f).start();'),
      tokens, overview],
    ["v300 ValueAnimator outside switch", ins(
      "ValueAnimator.ofFloat(0.5f, 0.5f).start();"), tokens, overview],
    ["v300 animate alpha half in helper", java.replace(
      "private void groupHeader(String s) {",
      "private void fade(android.view.View v) { v.animate().alpha(0.5f); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    // E2/E3 root cause 4: text morph registry, fail-closed.
    ["v300 E2 paintFlags fake bold account", nameIns(
      "name.setPaintFlags(name.getPaintFlags() | android.graphics.Paint.FAKE_BOLD_TEXT_FLAG);"),
      tokens, overview],
    ["v300 E3 setAllCaps account", nameIns(
      "name.setAllCaps(true);"), tokens, overview],
    ["v300 getPaint fake bold account", nameIns(
      "name.getPaint().setFakeBoldText(true);"), tokens, overview],
    ["v300 all-caps transformation account", nameIns(
      "name.setTransformationMethod(new android.text.method.AllCapsTransformationMethod());"),
      tokens, overview],
    ["v300 all-caps filter account", nameIns(
      "name.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.AllCaps()});"),
      tokens, overview],
    ["v300 setTextScaleX account", nameIns(
      "name.setTextScaleX(0.5f);"), tokens, overview],
    ["v300 setLetterSpacing account", nameIns(
      "name.setLetterSpacing(0.5f);"), tokens, overview],
    ["v300 setShadowLayer account", nameIns(
      "name.setShadowLayer(dp(T_PAGE_MARGIN), 0, 0, label());"),
      tokens, overview],
    ["v300 setAutoSizeTextType account", nameIns(
      "name.setAutoSizeTextType(android.widget.TextView.AUTO_SIZE_TEXT_TYPE_UNIFORM);"),
      tokens, overview],
    ["v300 StyleSpan bold account", nameIns(
      "android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.StyleSpan(1), 0, sp.length(), 0); name.setText(sp);"),
      tokens, overview],
    ["v300 toUpperCase account", nameIns(
      "name.setText(name.getText().toString().toUpperCase());"),
      tokens, overview],
    ["v300 setInputType caps account", nameIns(
      "name.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);"),
      tokens, overview],
    ["v300 compound drawables account", nameIns(
      "name.setCompoundDrawablesRelative(null, null, null, null);"),
      tokens, overview],
    ["v300 method-ref setAllCaps account", nameIns(
      "java.util.function.Consumer<Boolean> c = name::setAllCaps; c.accept(true);"),
      tokens, overview],
    ["v300 setTextColor red account", nameIns(
      "name.setTextColor(redText());"), tokens, overview],
    ["v300 setSingleLine false account", nameIns(
      "name.setSingleLine(false);"), tokens, overview],
    ["v300 setEllipsize start account", nameIns(
      "name.setEllipsize(android.text.TextUtils.TruncateAt.START);"),
      tokens, overview],
    ["v300 setMaxLines one account", nameIns(
      "name.setMaxLines(1);"), tokens, overview],
    ["v300 morph in nested type", java.replace(
      "private void groupHeader(String s) {",
      "private static class H { static void c(TextView t) { t.setAllCaps(true); } }\n    private void groupHeader(String s) {"),
      tokens, overview],
    // v301 (review-v300 E1): HTML/Linkify morph carriers.
    ["v301 E1 Html.fromHtml bold account", nameIns(
      'name.setText(android.text.Html.fromHtml("<b>" + login + "</b>"));'),
      tokens, overview],
    ["v301 HtmlCompat italic account", nameIns(
      'name.setText(androidx.core.text.HtmlCompat.fromHtml("<i>" + login + "</i>", 0));'),
      tokens, overview],
    ["v301 Html import + bare fromHtml account", java.replace(
      "import android.app.Activity;",
      "import android.app.Activity;\nimport android.text.Html;").replace(
      "name.setGravity(Gravity.START);",
      'name.setGravity(Gravity.START);\n        name.setText(Html.fromHtml("<font color=red>" + login + "</font>"));'),
      tokens, overview],
    ["v301 Linkify account", nameIns(
      "android.text.util.Linkify.addLinks(name, 1);"),
      tokens, overview],
    ["v301 Html.fromHtml in nested type", java.replace(
      "private void groupHeader(String s) {",
      'private static class H { static CharSequence c(String s) { return android.text.Html.fromHtml("<b>" + s + "</b>"); } }\n    private void groupHeader(String s) {'),
      tokens, overview],
    // v302 (review-v301 U03 reopened): reflection family,
    // morph-registry entrances, Unicode glyph substitution,
    // and lexer shapes that must stay red for the right
    // reason (comment/literal handling must not hide code).
    ["v302 N1 loadClass getMethods Html account", nameIns(
      'try { Class<?> c = getClassLoader().loadClass("android.text." + "Ht" + "ml"); for (java.lang.reflect.Method m : c.getMethods()) if (m.getName().equals("from" + "Html")) name.setText((CharSequence) m.invoke(null, "<b>" + login + "</b>")); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 N2 loadClass getDeclaredMethods Linkify account", nameIns(
      'try { Class<?> c = getClassLoader().loadClass("android.text.util." + "Link" + "ify"); for (java.lang.reflect.Method m : c.getDeclaredMethods()) if (m.getName().equals("addLinks")) m.invoke(null, name, 1); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 N3 MethodHandles findStatic account", nameIns(
      'try { Class<?> c = getClassLoader().loadClass("android.text." + "Ht" + "ml"); java.lang.invoke.MethodHandles.publicLookup().findStatic(c, "from" + "Html", java.lang.invoke.MethodType.methodType(CharSequence.class, String.class)).invoke("<b>" + login + "</b>"); } catch (Throwable e) {}'),
      tokens, overview],
    ["v302 N4 Base64 class name account", nameIns(
      'try { String cn = new String(android.util.Base64.decode("YW5kcm9pZC50ZXh0Lkh0bWw=", 0)); Class<?> c = getClassLoader().loadClass(cn); for (java.lang.reflect.Method m : c.getMethods()) if (m.getName().length() == 8) m.invoke(null, "<b>" + login + "</b>"); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 N5 char array class name account", nameIns(
      'try { String cn = "android.text." + new String(new char[]{72, 116, 109, 108}); Class<?> c = getClassLoader().loadClass(cn); for (java.lang.reflect.Method m : c.getMethods()) if (m.getName().length() == 8) m.invoke(null, "<b>" + login + "</b>"); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 getDeclaredConstructor newInstance account", nameIns(
      'try { Object o = name.getClass().getDeclaredConstructor().newInstance(); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 getFields setAccessible account", nameIns(
      'try { for (java.lang.reflect.Field f : name.getClass().getFields()) f.setAccessible(true); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 DexClassLoader loadClass account", nameIns(
      'try { Class<?> c = new dalvik.system.DexClassLoader("", "", "", getClassLoader()).loadClass("android.text." + "Ht" + "ml"); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 privateLookupIn findVirtual account", nameIns(
      'try { java.lang.invoke.MethodHandles.privateLookupIn(name.getClass(), java.lang.invoke.MethodHandles.lookup()).findVirtual(name.getClass(), "set" + "AllCaps", java.lang.invoke.MethodType.methodType(void.class, boolean.class)).invoke(name, true); } catch (Throwable e) {}'),
      tokens, overview],
    ["v302 Proxy InvocationHandler account", nameIns(
      'Object p = java.lang.reflect.Proxy.newProxyInstance(getClassLoader(), new Class<?>[0], (proxy, method, args) -> null);'),
      tokens, overview],
    ["v302 class literal forName account", nameIns(
      'try { Class<?> c = Class.forName("android.text." + "Ht" + "ml"); } catch (Exception e) {}'),
      tokens, overview],
    ["v302 N12 setAutoLinkMask account", nameIns(
      "name.setAutoLinkMask(1);"), tokens, overview],
    ["v302 N24 autoLink LinkMovementMethod account", nameIns(
      "name.setAutoLinkMask(15); name.setMovementMethod(android.text.method.LinkMovementMethod.getInstance());"),
      tokens, overview],
    ["v302 N13b TextUtils ellipsize START account", nameIns(
      "name.setText(android.text.TextUtils.ellipsize(login, new android.text.TextPaint(), 100f, android.text.TextUtils.TruncateAt.START));"),
      tokens, overview],
    ["v302 commaEllipsize account", nameIns(
      "name.setText(android.text.TextUtils.commaEllipsize(login, new android.text.TextPaint(), 100f, \"…\", \"…\"));"),
      tokens, overview],
    ["v302 N14 setError account", nameIns(
      "name.setError(login);"), tokens, overview],
    ["v302 setHint outside fieldRow account", nameIns(
      "name.setHint(login);"), tokens, overview],
    ["v302 N18b appendCodePoint math bold account", nameIns(
      "StringBuilder sb = new StringBuilder(); for (char ch : login.toCharArray()) sb.appendCodePoint(ch + 119737); name.setText(sb.toString());"),
      tokens, overview],
    ["v302 toChars offset account", nameIns(
      "name.setText(new String(Character.toChars(login.charAt(0) + 119737)));"),
      tokens, overview],
    ["v302 math bold literal account", nameIns(
      'name.setText("𝐚𝐛𝐜");'), tokens, overview],
    ["v302 fullwidth literal account", nameIns(
      'name.setText("ａｂｃ");'), tokens, overview],
    ["v302 banned before line-tail comment", nameIns(
      "name.setAllCaps(true); // Html.fromHtml mentioned after"),
      tokens, overview],
    ["v302 comment markers in string then banned", nameIns(
      'String u = "https://x /* y */"; name.setAllCaps(true);'),
      tokens, overview],
    ["v302 char quote literal then banned", nameIns(
      "char q = '\"'; name.setAllCaps(true);"), tokens, overview],
    ["v302 char apostrophe literal then Html", nameIns(
      "char q = '\\''; name.setText(android.text.Html.fromHtml(login));"),
      tokens, overview],
    // E5 root cause 4: sans()/setTypeface/W_ site registry.
    ["v300 E5 sans W_BOLD account", nameIns(
      "name.setTypeface(sans(W_BOLD));"), tokens, overview],
    ["v300 sans W_REGULAR direct account", nameIns(
      "name.setTypeface(sans(W_REGULAR));"), tokens, overview],
    ["v300 sans W_SEMIBOLD account", nameIns(
      "name.setTypeface(sans(W_SEMIBOLD));"), tokens, overview],
    ["v300 setTypeface two-arg style account", nameIns(
      "name.setTypeface(sans(W_REGULAR), 1);"), tokens, overview],
    ["v300 weight variable stash sans account", nameIns(
      "int weight = 700; name.setTypeface(sans(weight));"),
      tokens, overview],
    ["v300 W_BOLD stash ui account", nameIns(
      "int bw = W_BOLD; TextView bx = ui(name.getText().toString(), T_ROW_SP, bw, label(), T_ROW_LEADING);"),
      tokens, overview],
    ["v300 sans W_BOLD in helper", java.replace(
      "private void groupHeader(String s) {",
      "private android.graphics.Typeface boldFace() { return sans(W_BOLD); }\n    private void groupHeader(String s) {"),
      tokens, overview],
    // T02 freshness probes (injected hashes, same shape as disk).
    ["T02 figure stale hash", java, tokens, overview,
      { ...docs, freshnessProbe: (() => {
          const f = clone(OVERVIEW_FRESHNESS);
          f.figures["screenshots/android-v293-settings-overview-1.png"] =
            "f".repeat(64);
          return f; })() }],
    ["T02 figure missing", java, tokens, overview,
      { ...docs, freshnessProbe: (() => {
          const f = clone(OVERVIEW_FRESHNESS);
          f.figures["screenshots/android-v293-settings-overview-8.png"] = null;
          return f; })() }],
    ["T02 input changed, figures not regenerated", java, tokens, overview,
      { ...docs, freshnessProbe: (() => {
          const f = clone(OVERVIEW_FRESHNESS);
          f.inputs["design/android-v293-settings-overview.py"] =
            "e".repeat(64);
          return f; })() }],
    ["T02 fontscale evidence missing", java, tokens, overview,
      { ...docs, freshnessProbe: (() => {
          const f = clone(OVERVIEW_FRESHNESS);
          f.figures["screenshots/android-v294-fontscale-evidence.png"] = null;
          return f; })() }],
    // v303 (review-v302 core 20 + supplementary + variants):
    // systematic receiver/site/carrier/script classifications.
    ["v303 R1 native loadLibrary account", nameIns(
      'class N { native void bold(android.widget.TextView v); } System.loadLibrary("gitgit");'),
      tokens, overview],
    ["v303 R2 inflate system layout account", nameIns(
      'android.view.View row = getLayoutInflater().inflate(android.R.layout.simple_list_item_1, accText, false); accText.addView(row);'),
      tokens, overview],
    ["v303 M1 WebView HTML account", nameIns(
      'android.webkit.WebView wv = new android.webkit.WebView(this); wv.loadData("<b>" + login + "</b>", "text/html", "utf-8"); accText.addView(wv);'),
      tokens, overview],
    ["v303 M2 Character.toUpperCase loop account", nameIns(
      'StringBuilder sb2 = new StringBuilder(); for (char ch : login.toCharArray()) sb2.append(Character.toUpperCase(ch)); name.setText(sb2.toString());'),
      tokens, overview],
    ["v303 M3 format %S account", nameIns(
      'name.setText(String.format(java.util.Locale.ROOT, "%S", login));'),
      tokens, overview],
    ["v303 U1 small caps literal account", nameIns(
      'name.setText("ᴀʙᴄ");'), tokens, overview],
    ["v303 U2 bidi RLO account", nameIns(
      'name.setText("\u202E" + login);'), tokens, overview],
    ["v303 U3 combining circle account", nameIns(
      "StringBuilder sb3 = new StringBuilder(); for (char ch : login.toCharArray()) { sb3.append(ch); sb3.append('\u20DD'); } name.setText(sb3.toString());"),
      tokens, overview],
    ["v303 U4 boxed letters account", nameIns(
      'name.setText("🄰🄱🄲");'), tokens, overview],
    ["v303 A1 helper pageTitle reuse account",
     typeIns("private TextView boldName(String s) { return pageTitle(s); }",
       "accText.addView(boldName(login));"), tokens, overview],
    ["v303 A2 lambda setScaleX account", nameIns(
      'Runnable r2 = () -> name.setScaleX(1.2f); r2.run();'),
      tokens, overview],
    ["v303 A3 anon TextView Canvas scale account", nameIns(
      'android.widget.TextView cv = new android.widget.TextView(this) { @Override protected void onDraw(android.graphics.Canvas c) { c.scale(1.2f, 1f); super.onDraw(c); } }; cv.setText(login); accText.addView(cv);'),
      tokens, overview],
    ["v303 A4 Consumer<TextView> padding account", nameIns(
      'java.util.function.Consumer<android.widget.TextView> c2 = t -> t.setPadding(dp(T_PAGE_MARGIN), 0, 0, 0); c2.accept(name);'),
      tokens, overview],
    ["v303 T1 name setScaleX account", nameIns(
      'name.setScaleX(1.2f);'), tokens, overview],
    ["v303 T2 name setTranslationX account", nameIns(
      'name.setTranslationX(dp(T_PAGE_MARGIN));'), tokens, overview],
    ["v303 T3 LayoutParams ctor gravity 17 account", nameIns(
      'android.widget.FrameLayout frame = new android.widget.FrameLayout(this); frame.addView(name, new android.widget.FrameLayout.LayoutParams(-2, -2, 17)); accText.addView(frame, new LinearLayout.LayoutParams(-1, -2));'),
      tokens, overview],
    ["v303 T4 name setPadding account", nameIns(
      'name.setPadding(dp(T_PAGE_MARGIN), 0, 0, 0);'),
      tokens, overview],
    ["v303 F1 pageTitle(login) account", nameIns(
      'accText.addView(pageTitle(login));'), tokens, overview],
    ["v303 F2 groupHeaderText(login) account", nameIns(
      'accText.addView(groupHeaderText(login));'), tokens, overview],
    ["v303 F3 TextView Material textAppearance account", nameIns(
      'android.widget.TextView mt = new android.widget.TextView(this, null, 0, android.R.style.TextAppearance_Material_Large); mt.setText(login); accText.addView(mt);'),
      tokens, overview],
    ["v303 S-M5 Transliterator account", nameIns(
      'name.setText(android.icu.text.Transliterator.getInstance("Any-Upper").transliterate(login));'),
      tokens, overview],
    ["v303 S-U5 Cyrillic homoglyph account", nameIns(
      "name.setText(login.replace('a', 'а').replace('e', 'е').replace('o', 'о'));"),
      tokens, overview],
    ["v303 S-U6 Roman numerals account", nameIns(
      'name.setText("ⅠⅡⅢ");'), tokens, overview],
    ["v303 S-T5 spacer view account", nameIns(
      'android.view.View spacer = new android.view.View(this); accText.addView(spacer, 0, new LinearLayout.LayoutParams(-1, dp(T_PAGE_MARGIN)));'),
      tokens, overview],
    ["v303 S-T6 name setAlpha account", nameIns(
      'name.setAlpha(0.5f);'), tokens, overview],
    ["v303 S-T7 name leftMargin account", nameIns(
      'LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(-2, -2); nlp.leftMargin = dp(T_PAGE_MARGIN); name.setLayoutParams(nlp);'),
      tokens, overview],
    ["v303 S-T8 name animate scaleX account", nameIns(
      'name.animate().scaleX(1.2f);'), tokens, overview],
    ["v303 S-T9 name setRotation account", nameIns(
      'name.setRotation(-3f);'), tokens, overview],
    ["v303 S-M7 Color.RED background account", nameIns(
      'name.setBackgroundColor(android.graphics.Color.RED);'),
      tokens, overview],
    ["v303 S-M8 LightingColorFilter RED account", nameIns(
      'android.graphics.Paint lp2 = new android.graphics.Paint(); lp2.setColorFilter(new android.graphics.LightingColorFilter(android.graphics.Color.RED, 0)); name.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, lp2);'),
      tokens, overview],
    ["v303 alias View setScaleX account", nameIns(
      'android.view.View alias = name; alias.setScaleX(1.2f);'),
      tokens, overview],
    ["v303 helper View param geometry account",
     typeIns("private void shift(android.view.View v) { v.setScaleX(1.2f); }",
       "shift(name);"), tokens, overview],
    ["v303 Consumer<View> accept name account", nameIns(
      'java.util.function.Consumer<android.view.View> c3 = v -> v.setTranslationX(dp(T_PAGE_MARGIN)); c3.accept(name);'),
      tokens, overview],
    ["v303 name setMinWidth account", nameIns(
      'name.setMinWidth(dp(T_PAGE_MARGIN));'), tokens, overview],
    ["v303 name setVisibility account", nameIns(
      'name.setVisibility(android.view.View.GONE);'), tokens, overview],
    ["v303 headline17 reuse login account", nameIns(
      'accText.addView(headline17(login, label()));'), tokens, overview],
    ["v303 body reuse login account", nameIns(
      'accText.addView(body(login, label()));'), tokens, overview],
    ["v303 new TextView two-arg account", nameIns(
      'android.widget.TextView tv2 = new android.widget.TextView(this, null); tv2.setText(login); accText.addView(tv2);'),
      tokens, overview],
    ["v303 System.load account", nameIns(
      'System.load("/data/local/tmp/x.so");'), tokens, overview],
    ["v303 Normalizer account", nameIns(
      'name.setText(java.text.Normalizer.normalize(login, java.text.Normalizer.Form.NFKC));'),
      tokens, overview],
    ["v303 Character.toString glyph account", nameIns(
      'name.setText(Character.toString(0x1D400));'), tokens, overview],
    ["v303 Greek homoglyph account", nameIns(
      "name.setText(login.replace('o', 'ο'));"), tokens, overview],
    ["v303 combining acute account", nameIns(
      'name.setText(login + "\u0301");'), tokens, overview],
    ["v303 char cast arithmetic account", nameIns(
      'StringBuilder sb5 = new StringBuilder(); for (char ch : login.toCharArray()) sb5.append((char) (ch + 119737)); name.setText(sb5.toString());'),
      tokens, overview],
    ["v303 LP width field account", nameIns(
      'LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(-2, -2); wlp.width = dp(T_PAGE_MARGIN); accText.addView(name, wlp);'),
      tokens, overview],
    ["v303 removeView name account", nameIns(
      'accText.removeView(name);'), tokens, overview],
    ["v303 Color.WHITE background account", nameIns(
      'name.setBackgroundColor(android.graphics.Color.WHITE);'),
      tokens, overview],
    ["v303 duplicate registered padding site account", nameIns(
      'sub.setPadding(0, dp(T_ACCOUNT_SUB_TOP), 0, 0);'),
      tokens, overview],
    // v304 (review-v303 core 17 + supplementary + variants):
    // scope convergence -- holder aliases, account-container
    // geometry, LP field spellings, stored animator, layout()
    // displacement, carrier whitelist.
    ["v304 A1 method reference account", nameIns(
      'java.util.function.Consumer<Float> c = name::setScaleX; c.accept(1.2f);'),
      tokens, overview],
    ["v304 A2 array holder account", nameIns(
      'TextView[] holder = {name}; holder[0].setPadding(dp(T_PAGE_MARGIN), 0, 0, 0);'),
      tokens, overview],
    ["v304 A3 identity helper account", nameIns(
      'pickName(name).setTranslationX(dp(T_PAGE_MARGIN));'),
      tokens, overview],
    ["v304 A4 collection holder account", nameIns(
      'java.util.ArrayList<TextView> list = new java.util.ArrayList<>(); list.add(name); list.get(0).setAlpha(0.5f);'),
      tokens, overview],
    ["v304 field holder account", nameIns(
      'Holder h = new Holder(); h.v = name; h.v.setScaleX(1.2f);'),
      tokens, overview],
    ["v304 map holder account", nameIns(
      'java.util.HashMap<String, TextView> map = new java.util.HashMap<>(); map.put("n", name); map.get("n").setRotation(3f);'),
      tokens, overview],
    ["v304 C1 accText padding account", nameIns(
      'accText.setPadding(dp(T_PAGE_MARGIN), 0, 0, 0);'),
      tokens, overview],
    ["v304 C2 accRow padding account", nameIns(
      'accRow.setPadding(dp(T_PAGE_MARGIN * 2), 0, dp(T_PAGE_MARGIN), 0);'),
      tokens, overview],
    ["v304 C3 parent padding account", nameIns(
      '((android.view.View) name.getParent()).setPadding(dp(T_PAGE_MARGIN), 0, 0, 0);'),
      tokens, overview],
    ["v304 C4 MarginLayoutParams cast account", nameIns(
      '((android.view.ViewGroup.MarginLayoutParams) name.getLayoutParams()).leftMargin = dp(T_PAGE_MARGIN);'),
      tokens, overview],
    ["v304 T1 stored var animate account", nameIns(
      'var anim = name.animate(); anim.scaleX(1.2f);'),
      tokens, overview],
    ["v304 T2 post layout account", nameIns(
      'name.post(() -> name.layout(name.getLeft() + dp(T_PAGE_MARGIN), name.getTop(), name.getRight(), name.getBottom()));'),
      tokens, overview],
    ["v304 T3 getLayoutParams width account", nameIns(
      'name.getLayoutParams().width = dp(T_PAGE_MARGIN); name.requestLayout();'),
      tokens, overview],
    ["v304 T4 layout listener account", nameIns(
      'name.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, orr, ob) -> v.setScaleX(1.2f));'),
      tokens, overview],
    ["v304 E1 CheckedTextView account", nameIns(
      'android.widget.CheckedTextView ctv = new android.widget.CheckedTextView(this); ctv.setText(login); ctv.setChecked(true); accText.addView(ctv);'),
      tokens, overview],
    ["v304 E2 TextClock account", nameIns(
      'android.widget.TextClock tc = new android.widget.TextClock(this); accText.addView(tc);'),
      tokens, overview],
    ["v304 E3 Dialog account", nameIns(
      'android.app.Dialog d = new android.app.Dialog(this); d.setTitle(login); d.show();'),
      tokens, overview],
    ["v304 E4 Toast account", nameIns(
      'android.widget.Toast.makeText(this, login, android.widget.Toast.LENGTH_LONG).show();'),
      tokens, overview],
    ["v304 AutoCompleteTextView account", nameIns(
      'android.widget.AutoCompleteTextView act = new android.widget.AutoCompleteTextView(this); act.setText(login); accText.addView(act);'),
      tokens, overview],
    ["v304 G1 URLDecoder account", nameIns(
      'try { name.setText(java.net.URLDecoder.decode("%F0%9F%84%B0%F0%9F%84%B1", "UTF-8")); } catch (Exception e) {}'),
      tokens, overview],
    ["v304 ShapeDrawable account", nameIns(
      'android.graphics.drawable.ShapeDrawable sd = new android.graphics.drawable.ShapeDrawable(new android.graphics.drawable.shapes.OvalShape()); name.setBackground(sd);'),
      tokens, overview],
    ["v304 Charset decode account", nameIns(
      'name.setText(new String(new byte[]{65}, java.nio.charset.StandardCharsets.UTF_8));'),
      tokens, overview],
    ["v304 GradientDrawable account", nameIns(
      'android.graphics.drawable.GradientDrawable gd = new android.graphics.drawable.GradientDrawable(); name.setBackground(gd);'),
      tokens, overview],
    ["v304 unregistered constructed type account", nameIns(
      'android.widget.Switch sw = new android.widget.Switch(this); accText.addView(sw);'),
      tokens, overview],
  ];
  for (const [name, j, t, o, d] of cases) {
    let threw = false;
    try { checkGithubV286(j, t, appJs, o, d || docs); } catch { threw = true; }
    if (!threw) throw new Error("github-v286 mutation stayed green: " + name);
  }
  // true fixes must stay green
  const green = [
    ["comment mentions banned words",
     java + "\n/* separator( performClick setTextSize(19) */\n// dp(20) raw\n"],
    ["kind synonym rename",
     java.replaceAll('"translate"', '"globe"')
         .replace(/OCT\.put\("globe"/, 'OCT.put("globe"')],
    ["comment hardcoded zh mention",
     java + '\n// toast("硬编码中文") sheet("外观")\n'],
    ["language autonyms stay",
     java + '\nclass X { String[] langs = {"中文", "日本語", "한국어"}; }'],
    ["mid viewport harmless shift", java,
     overview.replace('"light_mid": 613', '"light_mid": 610')],
    ["comment fake row not derived",
     java + '\n/* navRow(ver, "info", t("假行", "Fake"), null); */\n'],
    // S02 true fixes: classification layer stays green (a11y Switch
    // role, mergeRow traversal, centred alert are already in the
    // baseline); banned words in a comment and a reformatted
    // switchOn() must not trip the new bans.
    ["S02 banned words in comment only",
     java + "\n/* RenderEffect getChildAt(3) Gravity.CENTER " +
     "android.widget.Switch #34C759 group card */\n"],
    ["S02 switchOn reformatted", java.replace(
      'private int switchOn() { return dark ? Color.parseColor("#1F6FEB") : Color.parseColor("#0969DA"); }',
      'private int switchOn() {\n        return dark ? Color.parseColor("#1F6FEB")\n                : Color.parseColor("#0969DA");\n    }')],
    // T01 true fixes: banned shapes in a comment, and the legal
    // centred categories already in the baseline (alert/sheet/
    // toast/empty/about hero) must not trip the wider bans.
    ["T01 banned shapes in comment only",
     java + "\n/* h.setGravity(Gravity.CENTER) name.setGravity(Gravity.CENTER) " +
     "ver.setBackgroundColor(tile()) ver.setPadding(dp(T_PAGE_MARGIN),0,0,0) */\n"],
    ["T02 freshness registry exact", java, overview,
     { ...docs, freshnessProbe: clone(OVERVIEW_FRESHNESS) }],
    // U01/T03 true fixes: banned shapes in a comment, a legal
    // START|CENTER_VERTICAL combination, an alias reassigned away
    // from the group before padding, and a reformatted multi-line
    // navRow the event derivation still consumes.
    ["U01 banned shapes in comment only",
     java + "\n/* h.setGravity(17) ver.setPaddingRelative(1,0,1,0) " +
     "v2.setTranslationZ(8) promoRow(ver) addPromo(ver) */\n"],
    ["U01 START|CENTER_VERTICAL header", java.replace(
      "h.setGravity(Gravity.START);",
      "h.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);\n        h.setTextAlignment(View.TEXT_ALIGNMENT_TEXT_START);")],
    ["U01 alias reassigned then padding", java.replace(
      "LinearLayout ver = group();",
      "LinearLayout ver = group();\n        LinearLayout v2 = ver; v2 = accRow; v2.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);")],
    ["T03 navRow reformatted multiline", java.replace(
      'LinearLayout fb = navRow(ver, "mail", t("反馈问题", "Send feedback"), null);',
      'LinearLayout fb = navRow(ver, "mail",\n                t("反馈问题", "Send feedback"), null);')],
    // U02/S05 true fixes: banned shapes in a comment, vertical
    // page padding/scroll, carriers applied to a row (not the
    // group), unconditional clear, ALIGN_NORMAL, a deep helper
    // chain that stays LEFT, and animate().alpha on the group.
    // The legal centred categories (alert/sheet/toast/empty/
    // segmented/about hero) are in the baseline itself.
    ["U02 banned shapes in comment only",
     java + "\n/* content.setPadding(1,0,1,0) ver.animate().translationX(1) " +
     "AlignmentSpan ALIGN_CENTER mono(t(\"版本\")) Consumer c = v -> v.setPadding(1,0,1,0) */\n"],
    ["U02 content vertical padding + scroll", java.replace(
      "LinearLayout app = group();",
      "LinearLayout app = group();\n        content.setPadding(0, dp(T_TOP_BAR_HEIGHT), 0, dp(T_PAGE_BOTTOM_PAD));\n        scroll.scrollTo(0, dp(T_PAGE_MARGIN));")],
    ["U02 Consumer on row", ins(
      `java.util.function.Consumer<LinearLayout> c = v -> v.${PAD}; c.accept(accRow);`)],
    ["U02 Supplier of row", ins(
      `java.util.function.Supplier<LinearLayout> s = () -> accRow; s.get().${PAD};`)],
    ["U02 for-each rows", ins(
      `for (LinearLayout row : new LinearLayout[]{accRow}) row.${PAD};`)],
    ["U02 switch expression row", ins(
      `LinearLayout v2 = switch (1) { default -> accRow; }; v2.${PAD};`)],
    ["U02 Object cast row", ins(
      `Object o = accRow; ((LinearLayout) o).${PAD};`)],
    ["U02 conditional alias then unconditional clear", ins(
      `LinearLayout v2 = accRow; if (updateStatus.isEmpty()) v2 = ver; v2 = accRow; v2.${PAD};`)],
    ["U02 ALIGN_NORMAL span", java.replace(
      "name.setGravity(Gravity.START);",
      "name.setGravity(Gravity.START);\n        android.text.SpannableString sp = new android.text.SpannableString(name.getText()); sp.setSpan(new android.text.style.AlignmentSpan.Standard(android.text.Layout.Alignment.ALIGN_NORMAL), 0, sp.length(), 0); name.setText(sp);")],
    ["U02 deep helper stays LEFT", java.replace(
      "TextView h = groupHeaderText(s);",
      "TextView h = groupHeaderText(s);\n        leftA(h);")
      .replace("private void groupHeader(String s) {",
        "private void leftA(TextView v) { leftB(v); }\n    private void leftB(TextView v) { leftC(v); }\n    private void leftC(TextView v) { leftD(v); }\n    private void leftD(TextView v) { v.setGravity(Gravity.START); }\n    private void groupHeader(String s) {")],
    ["U02 animate alpha group", ins("ver.animate().alpha(1f);")],
    // U03 true fixes: banned shapes in a comment, LTR direction
    // literals, a nested-type helper that stays LEFT, and a
    // short-circuit assignment followed by an unconditional
    // clear. fieldRow monospace and the legal centred
    // categories are in the baseline itself.
    ["U03 banned shapes in comment only",
     java + "\n/* ver.setRotationY(12f) LeadingMarginSpan " +
     "name.setLayoutDirection(LAYOUT_DIRECTION_RTL) " +
     "Typeface.create(\"mono\" + \"space\") class H { void c(TextView t) { t.setGravity(Gravity.CENTER); } } */\n"],
    ["U03 direction LTR literals", nameIns(
      "name.setLayoutDirection(android.view.View.LAYOUT_DIRECTION_LTR); name.setTextDirection(android.view.View.TEXT_DIRECTION_LTR);")],
    ["U03 nested helper stays LEFT", typeIns(
      "private static class H { static void c(TextView t) { t.setGravity(Gravity.START); } }",
      "H.c(name);")],
    ["U03 short-circuit then unconditional clear", ins(
      `LinearLayout v2 = ver; boolean bb = login.isEmpty() && (v2 = accRow) != null; v2 = accRow; v2.${PAD};`)],
    // v298 true fixes: banned shapes in a comment, animate
    // alphaBy, vertical page-chain padding/margins, a field
    // lambda that stays LEFT, and the value-text END combined
    // with the row axis. Baseline already carries the legal
    // centred categories, value END sites, brand serif and
    // fieldRow monospace.
    ["v298 banned shapes in comment only",
     java + "\n/* findViewById(gid) ver.animate().scaleXBy(-0.1f) " +
     "ver.setAnimationMatrix(mx) wrap.setPadding(1,0,1,0) " +
     "contentLp.leftMargin = 1 h.setGravity(Gravity.END) " +
     "name.setTextScaleX(0.5f) name.setLetterSpacing(0.5f) " +
     "Consumer<TextView> c = t -> t.setGravity(Gravity.CENTER); */\n"],
    ["v298 animate alphaBy group", ins("ver.animate().alphaBy(0f);")],
    ["v298 wrap vertical padding + contentLp vertical margins",
     buildIns("wrap.setPadding(0, dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN)); contentLp.topMargin = dp(T_PAGE_MARGIN); contentLp.bottomMargin = dp(T_PAGE_MARGIN);")],
    ["v298 field lambda stays LEFT", typeIns(
      "private final java.util.function.Consumer<TextView> leftField = t -> t.setGravity(Gravity.START);",
      "leftField.accept(name);")],
    ["v298 value END with row axis", java.replace(
      "v.setGravity(Gravity.END);",
      "v.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);")],
    ["v298 content animate translationYBy vertical", ins(
      "content.animate().translationYBy(dp(T_PAGE_MARGIN));")],
    // v299 true fixes: the five-root-cause bans must not kill
    // legal shapes -- banned forms in a comment, a dangerous
    // field lambda applied to a row (not the group), a labelled
    // block followed by an unconditional clear, and registered
    // group receiver methods (post/click). Baseline + v298
    // releases already carry animate alpha/alphaBy, value END
    // with row axis, vertical page-chain padding/margins,
    // ALIGN_NORMAL, LTR literals, field lambda START and
    // content vertical animate.
    ["v299 banned shapes in comment only",
     java + "\n/* ver.setZ(1) ver.setAlpha(0.5f) contentLp.width = 1 " +
     "getWindow().getDecorView().setPadding(1,0,1,0) sans(700) " +
     "name.setTextSize(T_TITLE_SP) padField.accept(ver) " +
     "stash.setPadding(1,0,1,0) ver.setShowDividers(2) " +
     "label: { break label; } */\n"],
    ["v299 field pad lambda on row", typeIns(
      `private final java.util.function.Consumer<LinearLayout> padField = g -> g.${PAD};`,
      "padField.accept(accRow);")],
    ["v299 labelled block then unconditional clear", ins(
      `LinearLayout v2 = ver; label: { if (login.isEmpty()) break label; v2 = accRow; } v2 = accRow; v2.${PAD};`)],
    ["v299 group post + click registered", ins(
      "ver.post(() -> {}); ver.setOnClickListener(v -> {});")],
    // v300 true fixes: banned forms in a comment, registered
    // animate terminal values (alpha to 1, alphaBy to 0, in
    // int and float spellings; the toast pill fade-out is in
    // the baseline), and registered morph forms (single-line
    // truncation, TEXT_ALIGNMENT_TEXT_START, LTR direction).
    ["v300 banned shapes in comment only",
     java + "\n/* ver.animate().alpha(0.5f) name.setAllCaps(true) " +
     "FAKE_BOLD_TEXT_FLAG sans(W_BOLD) " +
     "name.getPaint().setFakeBoldText(true) StyleSpan " +
     "ObjectAnimator name.setPaintFlags(1) */\n"],
    ["v300 animate terminal values registered", ins(
      "ver.animate().alpha(1); ver.animate().alphaBy(0); ver.animate().alpha(1.0f);")],
    ["v300 registered morph forms account", nameIns(
      "name.setSingleLine(true); name.setEllipsize(android.text.TextUtils.TruncateAt.END); name.setTextAlignment(View.TEXT_ALIGNMENT_TEXT_START);")],
    ["v300 LTR direction registered", nameIns(
      "name.setLayoutDirection(android.view.View.LAYOUT_DIRECTION_LTR); name.setTextDirection(android.view.View.TEXT_DIRECTION_LTR);")],
    // v301 true fixes: HTML carrier names in a comment / a
    // string literal, an htmlText identifier, and
    // TextUtils.htmlEncode (escaping only, no glyph morph)
    // must not trip the carrier ban.
    ["v301 Html carrier names in comment only",
     java + "\n/* Html.fromHtml(\"<b>\") HtmlCompat Linkify */\n"],
    ["v301 htmlText identifier + htmlEncode account", nameIns(
      'String htmlText = android.text.TextUtils.htmlEncode(login); name.setText(htmlText);')],
    // v302 true fixes: line-tail comments and char literals
    // (review-v301 P2), comment markers inside literals,
    // apostrophes/quotes inside comments, text blocks, and
    // ordinary identifiers near the reflection/morph bans.
    ["v302 banned names in line-tail comment", nameIns(
      "name.setText(login); // Html.fromHtml Linkify setAllCaps loadClass getMethods would morph this")],
    ["v302 char quote literal + Html string", nameIns(
      "char q = '\"'; String note = \"Html\"; name.setText(login + q + note);")],
    ["v302 char literals apostrophe backslash quote", nameIns(
      "char a = '\\''; char b = '\\\\'; char c = '\"'; String note = \"Html.fromHtml Linkify\"; name.setText(login + a + b + c + note);")],
    ["v302 comment markers inside string literal", nameIns(
      'String u = "https://x /* Html.fromHtml */ // Linkify"; name.setText(login + u);')],
    ["v302 apostrophe and quotes in block comment",
     java + "\n/* don't use \"Html.fromHtml\" or loadClass here */\n"],
    ["v302 banned names in text block", nameIns(
      'String note = """\nHtml.fromHtml Linkify loadClass\n"""; name.setText(login + note);')],
    ["v302 ordinary identifiers near reflection ban", nameIns(
      "String className = login; String methodName = \"setText\"; int fieldCount = 1; int loadClassCount = 2; String base64Text = className; StringBuilder sb = new StringBuilder(); sb.append(base64Text); name.setText(sb.toString() + methodName + fieldCount + loadClassCount);")],
    ["v302 styled letters mentioned in comment only",
     java + "\n/* 𝐚𝐛𝐜 ａｂｃ appendCodePoint setError setAutoLinkMask */\n"],
    // v303 true fixes: script-whitelist legal forms (fullwidth
    // punctuation, kana in t(), hangul/autonym literals),
    // carrier names in comments/identifiers, registered
    // parameter helpers applied to the account name.
    ["v303 script whitelist legal forms account", nameIns(
      'name.setText(t("設定？；，：、。日本語", "Settings") + "한국어" + "Español Français" + "Русский");')],
    ["v303 carrier names in comment only",
     java + "\n/* native loadLibrary WebView inflate Transliterator Color.RED ᴀʙᴄ 🄰 pageTitle(login) */\n"],
    ["v303 ordinary identifiers near carrier ban", nameIns(
      'String nativeCount = login; String inflateCount = "x"; String formatCount = "y"; name.setText(nativeCount + inflateCount + formatCount);')],
    ["v303 registered helpers on account name", nameIns(
      'pressable(name); heading(name);')],
    ["v303 carrier names in line-tail comment", nameIns(
      'name.setText(login); // WebView loadData pageTitle(login) name.setScaleX(2f)')],
    // v304 true fixes: carrier names in comments, ordinary
    // collections of strings, stored animator alpha-only,
    // container holder padding via registered helper forms.
    ["v304 carrier names in comment only",
     java + "\n/* CheckedTextView TextClock Dialog Toast URLDecoder ShapeDrawable name::setScaleX holder[0].setPadding */\n"],
    ["v304 string collection legal", nameIns(
      'java.util.ArrayList<String> words = new java.util.ArrayList<>(); words.add(login); name.setText(words.get(0));')],
    ["v304 stored animator alpha only", nameIns(
      'var anim = name.animate(); anim.alpha(1f).setDuration(180).start();')],
    ["v304 carrier names in line-tail comment", nameIns(
      'name.setText(login); // CheckedTextView Dialog Toast URLDecoder')],
  ];
  for (const [name, j, o, d] of green) {
    try { checkGithubV286(j, tokens, appJs, o || overview, d || docs); }
    catch (e) { throw new Error("github-v286 true fix blocked (" + name + "): " + e.message); }
  }
  return cases.length;
}
