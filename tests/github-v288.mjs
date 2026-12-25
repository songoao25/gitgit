// v288 guard: smart-card in-app-browser repair + B1/B2/P2
// follow-ups. Semantic, not substring theatre: the half-line
// clip, right-edge meta guillotine and accent-square copy chip
// must each stay dead, and re-introducing the old shape in a
// mutation must go red.
function fail(msg) { throw new Error("github-v288: " + msg); }
const count = (src, re) => (src.match(re) || []).length;
function sliceFn(src, startMark, endMark) {
  const a = src.indexOf(startMark);
  if (a < 0) return "";
  const b = endMark ? src.indexOf(endMark, a + startMark.length) : -1;
  return src.slice(a, b < 0 ? undefined : b);
}
// last declaration block for a selector (cascade winner for
// equal specificity — the v288 block sits at the file tail)
function lastBlock(css, sel) {
  const re = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
    "\\s*\\{([^{}]*)\\}", "g");
  let m, last = "";
  while ((m = re.exec(css))) last = m[1];
  return last;
}

export function checkGithubV288(inp) {
  const { app, css, update } = inp;
  const appNC = app.replace(/\/\*[\s\S]*?\*\//g, "");
  const v288 = css.slice(css.indexOf("v288 smart-card"));
  if (!v288) fail("v288 css block missing");

  // --- smart card: no half-line clip, no right-edge guillotine
  if (!/\.info-slide > \* \{ flex: none; \}/.test(v288))
    fail("smart children must never flex-shrink (half-line clip)");
  // cascade winner among exact .smart-meta rules must wrap
  const metaRules = [...css.matchAll(/(?:^|\n)\.smart-meta \{([^{}]*)\}/g)];
  const metaWin = metaRules.at(-1)?.[1] || "";
  if (/nowrap/.test(metaWin) || !/flex-wrap: wrap/.test(metaWin))
    fail("smart-meta must wrap, never nowrap-clip");
  // every short tier keeps meta wrapping (old tiers forced nowrap)
  for (const tier of ["max-height: 460px", "max-height: 340px",
      "max-height: 260px"]) {
    const at = v288.indexOf(tier);
    if (at < 0) fail("short tier missing: " + tier);
  }
  if (/\.smart-meta[^{}]*\{[^{}]*flex-wrap: nowrap/.test(v288) ||
      /\.smart-meta[^{}]*\{[^{}]*overflow: hidden/.test(v288))
    fail("v288 tier reintroduced meta guillotine");
  if (!/\.smart-meta span:nth-child\(n\+5\) \{ display: none; \}/.test(v288))
    fail("short tier must drop low-priority meta whole");
  const does = lastBlock(css, ".info-smart .smart-does");
  if (!/-webkit-line-clamp: 4/.test(css) ||
      !/text-overflow: ellipsis/.test(v288))
    fail("smart-does must clamp with ellipsis");
  if (!/@container \(max-height: 340px\) \{[\s\S]{0,400}-webkit-line-clamp: 2/.test(v288))
    fail("340 tier does budget must be 2 lines");

  // --- command bar + copy chip (card, detail sheet, rail)
  const bar = sliceFn(v288, ".info-slide.info-smart .install-cmd", "\n}");
  if (!/display: flex/.test(bar) || !/align-items: center/.test(bar) ||
      !/padding: var\(--sp-8\) var\(--sp-8\) var\(--sp-8\) var\(--sp-16\)/.test(bar))
    fail("command bar must be one inset flex row");
  const chip = sliceFn(v288, ".copy-btn.install-copy {", "\n}");
  if (!/min-height: 44px/.test(chip) || !/min-width: 44px/.test(chip))
    fail("copy chip touch target must be >=44");
  if (!/background: var\(--card-2\)/.test(chip) ||
      /accent/.test(chip))
    fail("copy chip must be Primer-neutral, never accent blue");
  if (!/border-radius: calc\(var\(--r-lg\) - var\(--sp-8\)\)/.test(chip))
    fail("copy chip radius must be concentric with the bar");
  if (!/position: static/.test(chip))
    fail("copy chip must sit in flow, not absolute at the edge");
  if (!/\.copy-btn\.install-copy:active \{[^}]*transform: scale\(\.96\)/.test(v288))
    fail("copy chip pressed feedback missing");
  if (!/\.copy-btn\.install-copy\.copied/.test(v288))
    fail("copy success state missing");
  const code = sliceFn(v288, ".install-cmd code, .install-row code {", "\n}");
  if (!/-webkit-line-clamp: 2/.test(code) ||
      !/text-overflow: ellipsis/.test(code) ||
      !/min-width: 0/.test(code))
    fail("long command must ellipsize, never squeeze the button");
  // one component, three surfaces, success feedback wired
  if (count(app, /copyBtnHTML\(/g) < 4)
    fail("copyBtnHTML must serve card + sheet + rail");
  if (!/ICONS\.copy\}<span>\$\{T\.copy\}/.test(app) ||
      !/ICONS\.check\}<span>\$\{T\.copied\}/.test(app))
    fail("copy chip icon+label and copied state missing");
  if (count(app, /copyWithFeedback\(/g) < 4)
    fail("all copy surfaces must use copyWithFeedback");
  if (/<button class="copy-btn" id="(?:drCopy|copyInstall)">/.test(appNC))
    fail("bare old copy button is back");

  // --- P2: library tabs replace, notif retry, lightbox dedup,
  // badge exclusion, linked README images, manual update feedback
  if (!/renderLibrary\(b\.dataset\.ltab, undefined, 30, true\)/.test(app) ||
      !/function replaceRoute\(path\)/.test(app))
    fail("P2 library tab switch must replace the route");
  if (!/openNotifDetail\(item, tok, true\)/.test(app) ||
      !/retry && sheetOpen/.test(app))
    fail("P2 notif retry must reuse the open sheet");
  const wire = sliceFn(app, "function wireGalleryImages", "\nfunction renderDetail");
  if (!/srcs\.indexOf\(img\.currentSrc \|\| img\.src\)/.test(wire) ||
      !/BADGE_SRC_RE\.test\(img\.currentSrc/.test(wire))
    fail("P2 lightbox dedup index / badge filter missing");
  if (!/if \(!BADGE_SRC_RE\.test\(src\)\) return imgHtml\(alt, src, false\);/.test(app))
    fail("P2 linked README screenshot must open lightbox, not jump out");
  if (count(app, /BADGE_SRC_RE\.test/g) < 6)
    fail("P2 badge exclusion must cover every README image path");
  if (!/if \(manual && cb != null\) cb\.onChecking\(\);/.test(update))
    fail("P2 manual update tap during auto-check must answer");
}

export function checkGithubV288Mutations(inp) {
  const cases = [
    ["half-line shrink returns", { css: inp.css.replace(
      ".info-slide > * { flex: none; }",
      ".info-slide > * { flex: 0 1 auto; }") }],
    ["meta nowrap guillotine returns", { css: inp.css +
      "\n.smart-meta { flex-wrap: nowrap; overflow: hidden; }\n" }],
    ["meta drop rule deleted", { css: inp.css.replace(
      ".smart-meta span:nth-child(n+5) { display: none; }", "") }],
    ["copy chip accent blue", { css: inp.css.replace(
      "padding: 0 var(--sp-14); font-size: 14px; font-weight: 600;\n  color: var(--text); background: var(--card-2);",
      "padding: 0 var(--sp-14); font-size: 14px; font-weight: 600;\n  color: #fff; background: var(--accent);") }],
    ["copy chip shrinks under 44", { css: inp.css.replace(
      "gap: var(--sp-6); min-width: 44px; min-height: 44px;",
      "gap: var(--sp-6); min-width: 36px; min-height: 36px;") }],
    ["copy chip absolute at edge", { css: inp.css.replace(
      "position: static; transform: none; flex: none;",
      "position: absolute; right: 0; flex: none;") }],
    ["command squeezes button", { css: inp.css.replace(
      "flex: 1; min-width: 0; font-size: 15px;",
      "flex: 1; font-size: 15px;") }],
    ["copied state deleted", { app: inp.app.replace(
      "${ICONS.check}<span>${T.copied}</span>",
      "${ICONS.copy}<span>${T.copy}</span>") }],
    ["library tab stacks again", { app: inp.app.replace(
      "renderLibrary(b.dataset.ltab, undefined, 30, true)",
      "renderLibrary(b.dataset.ltab)") }],
    ["notif retry restacks", { app: inp.app.replace(
      "openNotifDetail(item, tok, true)", "openNotifDetail(item, tok)") }],
    ["lightbox raw index", { app: inp.app.replace(
      "srcs.indexOf(img.currentSrc || img.src)", "0") }],
    ["manual update swallowed", { update: inp.update.replace(
      "if (manual && cb != null) cb.onChecking();", "") }],
  ];
  for (const [name, over] of cases) {
    let threw = false;
    try { checkGithubV288({ ...inp, ...over }); } catch { threw = true; }
    if (!threw) throw new Error("github-v288 mutation stayed green: " + name);
  }
  return cases.length;
}
