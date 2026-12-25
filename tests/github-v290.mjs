// v290 guard: DSH audit local equivalents (PR #19/#20 not
// merged — logic re-implemented locally, see COLLABORATION-
// DSH.md §10) + P2 copy. Behaviour where it matters:
//   - hasDetailRail/isDesktop evaluated at 1023/1024/1279/1280;
//     openDetail/openNewsPost executed at 1100 (sheet path) and
//     1280 (rail path) — reverting a call site to isDesktop()
//     goes red, as does moving the rail breakpoint to 1024.
//   - dark .card::before surface cascade-merged over every
//     matching rule: paint-only property set, pointer-events
//     none, no light-theme surface. Geometry truth is the
//     Chromium gate (scripts/shot-v290.mjs dark==light rects).
//   - review/topics copy keys exist in both languages and the
//     detail/rail topics sections carry the search-tab wording.
// v291 (v290 review blockers, probes that stayed green):
//   - PR19 guard now BINDS the JS predicate to the CSS cascade:
//     #detailRail display is cascade-computed (media/container
//     conditions, specificity, order, !important) at widths
//     across every band incl. 1281/1439/1440, home and off-home,
//     and must be visible exactly where hasDetailRail() is true.
//     A CSS rule hiding the rail at 1281–1439 goes red.
//   - off-home execution: at 1280/1440 with currentView != home
//     both openDetail and openNewsPost must take the sheet path
//     (dropping the currentView check goes red).
//   - PR20 surface VALUES pinned: opacity, border alpha (36%
//     text mix), inset var(--sp-8), gradient stops — an
//     invisible-but-present surface goes red.
//   - review/topics copy VALUES pinned exactly in both
//     languages; a bare ✓ empty state or a trailing space in
//     the title goes red.
// v292 (v291 review blockers, probes that stayed green):
//   - rail visibility is not display alone: visibility,
//     opacity, pointer-events, transform and width are
//     cascade-computed in the rail band (a visibility:hidden /
//     opacity:0 / translateX(110%) / width:0 rail painted
//     nothing while JS thought it visible). Shot gate asserts
//     the computed values + rect inside the viewport.
//   - off-home enumeration derives from VIEW_ELS, so
//     notifications (missed in v291's hand list) is covered.
//   - surface border-style / z-index values pinned
//     (border-style:none / z-index:-1 erased the surface).
//   - review template must render via T.* — hardcoding the
//     zh strings in the template stayed green.
// v293 (v292 review blockers, probes that stayed green):
//   - rail clip-path / height / max-height cascade-computed
//     in the band (clip-path:inset(0 0 90% 0) or height:0
//     painted a sliver while every v292 value stayed green);
//     inset shorthand expanded so bottom:auto cannot hide
//     behind the pinned top/bottom. Shot asserts computed
//     clip-path none + height == viewport height.

function fail(msg) { throw new Error("github-v290: " + msg); }
function eq(got, want, msg) {
  if (got !== want) fail(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function matchBrace(src, openIdx) {
  let depth = 0, mode = "code";
  const tpl = [];
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (mode === "code") {
      if (c === "/" && n === "/") { const e = src.indexOf("\n", i); if (e < 0) break; i = e; continue; }
      if (c === "/" && n === "*") { const e = src.indexOf("*/", i); if (e < 0) break; i = e + 1; continue; }
      if (c === "'") mode = "sq";
      else if (c === '"') mode = "dq";
      else if (c === "`") mode = "tpl";
      else if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (tpl.length && depth === tpl[tpl.length - 1]) { tpl.pop(); mode = "tpl"; }
        if (depth === 0) return i;
      }
    } else if (mode === "sq" || mode === "dq") {
      if (c === "\\") i++;
      else if (c === (mode === "sq" ? "'" : '"')) mode = "code";
    } else if (mode === "tpl") {
      if (c === "\\") i++;
      else if (c === "`") mode = "code";
      else if (c === "$" && n === "{") { tpl.push(depth); depth++; mode = "code"; i++; }
    }
  }
  return -1;
}
function extractFn(src, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`);
  const m = re.exec(src);
  if (!m) fail(`function ${name} not found (fail closed)`);
  let paren = 0, open = -1;
  for (let i = src.indexOf("(", m.index); i < src.length; i++) {
    if (src[i] === "(") paren++;
    else if (src[i] === ")" && --paren === 0) { open = src.indexOf("{", i); break; }
  }
  const close = matchBrace(src, open);
  if (close < 0) fail(`function ${name} unbalanced`);
  return src.slice(m.index, close + 1);
}

export async function checkGithubV290(inp) {
  const { app, css } = inp;

  /* PR19: breakpoint predicates evaluated, not pinned */
  const pred = (name, width) => {
    const m = app.match(new RegExp(`const ${name} = \\(\\) => matchMedia\\("([^"]+)"\\)\\.matches;`));
    if (!m) fail(`${name} predicate missing (fail closed)`);
    const mm = m[1].match(/min-width:\s*(\d+)px/);
    if (!mm) fail(`${name} query shape unrecognised: ${m[1]}`);
    return width >= Number(mm[1]);
  };
  for (const [w, desk, rail] of [[1023, false, false], [1024, true, false],
      [1100, true, false], [1279, true, false], [1280, true, true], [1440, true, true]]) {
    eq(pred("isDesktop", w), desk, `isDesktop at ${w}`);
    eq(pred("hasDetailRail", w), rail, `PR19 hasDetailRail at ${w}`);
  }

  /* PR19 v291: bind the predicate to the CSS cascade. The JS
     breakpoint alone proves nothing if a stylesheet rule hides
     #detailRail inside the band where JS paints it (probe:
     1281–1439 display:none stayed green). Cascade-compute
     display for aside#detailRail under html>body[data-view]
     across every band, home and off-home. */
  {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = [];
    let order = 0;
    const splitTop = (s, sep) => {
      const out = []; let depth = 0, cur = "";
      for (const c of s) {
        if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth--;
        if (c === sep && depth === 0) { out.push(cur.trim()); cur = ""; }
        else cur += c;
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    };
    (function parseBlock(text, conds) {
      let i = 0;
      while (i < text.length) {
        while (i < text.length && /\s/.test(text[i])) i++;
        if (i >= text.length) break;
        let j = i, depth = 0;
        while (j < text.length) {
          const c = text[j];
          if (c === "(" || c === "[") depth++;
          else if (c === ")" || c === "]") depth--;
          else if (depth === 0 && (c === "{" || c === ";")) break;
          j++;
        }
        const prelude = text.slice(i, j).trim();
        if (j >= text.length) break;
        if (text[j] === ";") { i = j + 1; continue; }
        const close = matchBrace(text, j);
        if (close < 0) break;
        const body = text.slice(j + 1, close);
        if (/^@(media|container|supports)\b/.test(prelude))
          parseBlock(body, [...conds, prelude]);
        else if (!prelude.startsWith("@") && prelude) {
          const decls = [];
          for (const part of splitTop(body, ";")) {
            const at = part.indexOf(":");
            if (at < 0) continue;
            const prop = part.slice(0, at).trim().toLowerCase();
            let value = part.slice(at + 1).trim();
            const important = /!important\s*$/.test(value);
            if (important) value = value.replace(/!important\s*$/, "").trim();
            /* v292: every property, not display alone — the
               visibility verdict below reads them all */
            if (prop) decls.push({ prop, value, important });
            /* v293: inset shorthand must reach top/right/
               bottom/left or `inset: 0 0 auto 0` unpins the
               rail bottom while top/bottom stay green */
            if (prop === "inset") {
              const v = value.trim().split(/\s+/);
              const [t, r = t, b = t, l = r] = v;
              decls.push({ prop: "top", value: t, important },
                { prop: "right", value: r, important },
                { prop: "bottom", value: b, important },
                { prop: "left", value: l, important });
            }
          }
          if (decls.length)
            rules.push({ selectors: splitTop(prelude, ","), decls, conds, order: order++ });
        }
        i = close + 1;
      }
    })(clean, []);
    const condOk = (cond, w, h) => {
      if (/^@supports\b/.test(cond)) return true;
      if (/\bprint\b/.test(cond)) return false;
      for (const [, feat, val] of cond.matchAll(/\(([\w-]+)(?::\s*([^)]+))?\)/g)) {
        const px = parseFloat(val);
        if (feat === "max-width" && !(w <= px)) return false;
        else if (feat === "min-width" && !(w >= px)) return false;
        else if (feat === "max-height" && !(h <= px)) return false;
        else if (feat === "min-height" && !(h >= px)) return false;
        else if (!["max-width", "min-width", "max-height", "min-height"].includes(feat))
          return false; /* hover/forced-colors/reduced-motion: not resting display */
      }
      return true;
    };
    /* selector match for html > body[data-view=V] > aside#detailRail.
       Compounds: tag/#id/.class/[attr]/[attr="v"]/:not(compound). */
    const matchCompound = (comp, el) => {
      if (/::/.test(comp)) return false;
      for (const [, inner] of comp.matchAll(/:not\(([^()]*)\)/g))
        if (matchCompound(inner, el)) return false;
      const rest = comp.replace(/:not\([^()]*\)/g, " ");
      if (/:(hover|active|focus|nth|first|last|empty|root|has|is|where)\b/.test(rest))
        return false;
      for (const [, name, val] of rest.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
        if (el.attrs[name] === undefined) return false;
        if (val !== undefined && el.attrs[name] !== val) return false;
      }
      for (const [, cls] of rest.matchAll(/\.([\w-]+)/g))
        if (!el.classes.includes(cls)) return false;
      for (const [, id] of rest.matchAll(/#([\w-]+)/g))
        if (el.id !== id) return false;
      const tag = rest.replace(/\.[\w-]+|#[\w-]+|\[[^\]]*\]/g, " ").trim();
      if (tag && tag !== "*" && tag.toLowerCase() !== el.tag) return false;
      return true;
    };
    /* v292: selector matching depends only on view, not on
       w/h — cache matched rules per view or every mutation
       re-matches the whole stylesheet 182 times */
    const matchedByView = new Map();
    const railComputed = (w, h, view) => {
      const chain = [
        { tag: "html", id: "", classes: [], attrs: { "data-theme": "dark" } },
        { tag: "body", id: "", classes: [], attrs: { "data-view": view } },
        { tag: "aside", id: "detailRail", classes: [], attrs: {} },
      ];
      const matchSel = (sel) => {
        const parts = sel.split(/\s*>\s*|\s+/).filter(Boolean);
        if (!parts.length || !matchCompound(parts[parts.length - 1], chain[2]))
          return false;
        let ai = 1;
        for (let pi = parts.length - 2; pi >= 0; pi--) {
          let found = false;
          while (ai >= 0) {
            if (matchCompound(parts[pi], chain[ai])) { found = true; ai--; break; }
            ai--;
          }
          if (!found) return false;
        }
        return true;
      };
      const spec = (sel) => [
        (sel.match(/#[\w-]+/g) || []).length,
        (sel.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length,
        (sel.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(\([^)]*\))?/g, " ")
          .match(/(?:^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length,
      ];
      let matched = matchedByView.get(view);
      if (!matched) {
        matched = [];
        for (const rule of rules) {
          let best = null;
          for (const sel of rule.selectors) {
            if (!matchSel(sel)) continue;
            const sp = spec(sel);
            if (!best || sp.some((v, i) => v !== best[i] &&
                sp.slice(0, i).every((u, j) => u === best[j]) && v > best[i])) best = sp;
          }
          if (best) matched.push({ rule, best });
        }
        matchedByView.set(view, matched);
      }
      const win = new Map();
      for (const { rule, best } of matched) {
        if (!rule.conds.every((c) => condOk(c, w, h))) continue;
        for (const d of rule.decls) {
          const key = [d.important ? 1 : 0, ...best, rule.order];
          const cur = win.get(d.prop);
          if (!cur || key.some((v, i) => v !== cur.key[i] &&
              key.slice(0, i).every((u, j) => u === cur.key[j]) && v > cur.key[i]))
            win.set(d.prop, { value: d.value, key });
        }
      }
      const out = {};
      for (const [k, v] of win) out[k] = v.value;
      return out;
    };
    /* v292 off-home enumeration from the single source:
       VIEW_ELS keys minus home (v291's hand list missed
       notifications, a real currentView value). */
    const viewEls = app.match(/const VIEW_ELS = \{([^}]*)\}/);
    if (!viewEls) fail("VIEW_ELS missing (fail closed)");
    const allViews = [...viewEls[1].matchAll(/(\w+):/g)].map((m) => m[1]);
    if (!allViews.includes("home") || !allViews.includes("notifications"))
      fail(`VIEW_ELS enumeration unexpected: ${allViews.join(",")}`);
    const offViews = allViews.filter((v) => v !== "home");
    let sawDisplay = false;
    for (const w of [390, 1023, 1024, 1100, 1279, 1280, 1281, 1366, 1439, 1440, 1599, 1600, 1920])
      for (const h of [500, 800]) {
        const home = railComputed(w, h, "home");
        if (home.display !== undefined) sawDisplay = true;
        eq(home.display !== undefined && home.display !== "none",
          pred("hasDetailRail", w),
          `PR19 CSS rail visibility must equal hasDetailRail at ${w}x${h} home (display=${home.display})`);
        if (pred("hasDetailRail", w)) {
          /* v292: display:block is not visible — each of
             these hid the rail while v291 stayed green */
          const at = `at ${w}x${h} home`;
          if (home.visibility !== undefined && home.visibility !== "visible")
            fail(`PR19 rail visibility must be visible ${at}, got ${home.visibility}`);
          if (home.opacity !== undefined && home.opacity !== "1")
            fail(`PR19 rail opacity must be 1 ${at}, got ${home.opacity}`);
          if (home["pointer-events"] !== undefined &&
              home["pointer-events"] !== "auto")
            fail(`PR19 rail pointer-events must be auto ${at}, got ${home["pointer-events"]}`);
          if (home.transform !== undefined && home.transform !== "none")
            fail(`PR19 rail transform must be none ${at}, got ${home.transform}`);
          for (const p of ["translate", "scale", "rotate"])
            if (home[p] !== undefined && home[p] !== "none")
              fail(`PR19 rail ${p} must be none ${at}, got ${home[p]}`);
          eq(home.width,
            w >= 1600 ? "var(--sp-440)" : w >= 1440 ? "var(--sp-400)" : "var(--sp-360)",
            `PR19 rail width band ${at}`);
          eq(home.position, "fixed", `PR19 rail position ${at}`);
          eq(home.right, "0", `PR19 rail right edge ${at}`);
          /* v293: clip-path / height hid the rail while
             every v292 value stayed green. The rail is
             top:0+bottom:0 stretched, so height must stay
             auto (or full-viewport) and unclipped. */
          eq(home.top, "0", `PR19 rail top edge ${at}`);
          eq(home.bottom, "0", `PR19 rail bottom edge ${at}`);
          if (home["clip-path"] !== undefined &&
              home["clip-path"] !== "none")
            fail(`PR19 rail clip-path must be none ${at}, got ${home["clip-path"]}`);
          if (home.height !== undefined &&
              !["auto", "100%", "100vh", "100dvh"].includes(home.height))
            fail(`PR19 rail height must stay auto/full ${at}, got ${home.height}`);
          if (home["max-height"] !== undefined &&
              home["max-height"] !== "none")
            fail(`PR19 rail max-height must be none ${at}, got ${home["max-height"]}`);
        }
        for (const view of offViews) {
          const off = railComputed(w, h, view);
          eq(off.display, "none",
            `PR19 CSS rail must hide off-home ${view} at ${w}x${h} (display=${off.display})`);
        }
      }
    if (!sawDisplay) fail("PR19 no #detailRail display rule found (fail closed)");
  }

  /* PR19: openDetail/openNewsPost executed at 1100 vs 1280.
     Sheet path is proven by a sentinel throw from renderDetail/
     openSheet; rail path must return without touching them. */
  async function detailCase(width, view = "home") {
    const seen = { rail: 0, sheet: 0, news: 0 };
    const sentinel = () => { seen.sheet++; throw new Error("SHEET_PATH"); };
    const stubs = {
      hasDetailRail: () => pred("hasDetailRail", width),
      isDesktop: () => pred("isDesktop", width),
      currentView: view, reducedMotion: true,
      renderDetailRail: () => { seen.rail++; },
      $: () => ({ scrollTo: () => {} }),
      openNewsPost: () => { seen.news++; },
      isGitcode: (it) => it?.source === "gitcode", /* v304 */
      openGitcodeOriginal: () => {},
      learnTaste: () => {}, renderDetail: sentinel,
      tuneNewsRatio: () => {}, openSheet: sentinel,
      T: new Proxy({}, { get: (o, k) => typeof k === "string" ? k : undefined }),
      LANG: "zh", esc: (s) => String(s ?? ""), mediaSrc: (s) => s,
      relTime: () => "", trToggleHTML: () => "",
      ICONS: new Proxy({}, { get: () => "I" }),
      laterLabel: () => "later", safeHref: (u) => u || "",
    };
    const names = Object.keys(stubs);
    const factory = new Function(...names, `
      let detailToken = 0;
      ${extractFn(app, "openDetail")}
      ${extractFn(app, "openNewsPost")}
      return { openDetail, openNewsPost };`);
    const api = factory(...names.map((k) => stubs[k]));
    const repo = { kind: "repo", full_name: "octocat/Hello-World" };
    const news = { kind: "news", title: "n", source: "s", image: "",
      summary: "", published: 0 };
    let repoPath = "rail", newsPath = "rail";
    try { await api.openDetail(repo); } catch (e) {
      if (e.message !== "SHEET_PATH") throw e; repoPath = "sheet"; }
    try { api.openNewsPost(news); } catch (e) {
      if (e.message !== "SHEET_PATH") throw e; newsPath = "sheet"; }
    return { repoPath, newsPath, seen };
  }
  let d = await detailCase(1100);
  eq(d.repoPath, "sheet", "PR19 1100 repo click must open sheet");
  eq(d.newsPath, "sheet", "PR19 1100 news click must open sheet");
  d = await detailCase(1279);
  eq(d.repoPath, "sheet", "PR19 1279 repo click must open sheet");
  d = await detailCase(1280);
  eq(d.repoPath, "rail", "PR19 1280 repo click must paint rail");
  eq(d.newsPath, "rail", "PR19 1280 news click must paint rail");
  eq(d.seen.sheet, 0, "PR19 1280 must not open a sheet");
  eq(d.seen.rail, 2, "PR19 1280 both clicks must paint the rail");
  /* v291 off-home: rail is display:none off-home at every
     width, so clicks there must open the sheet even inside
     the rail band — dropping the currentView check paints a
     hidden rail and the click does nothing. */
  /* v292: enumerate from VIEW_ELS (notifications was the
     missed sixth off-home view in v291's hand list) */
  const offHomeViews = [...(app.match(/const VIEW_ELS = \{([^}]*)\}/)?.[1] || "")
    .matchAll(/(\w+):/g)].map((m) => m[1]).filter((v) => v !== "home");
  if (!offHomeViews.includes("notifications"))
    fail("off-home enumeration must include notifications (fail closed)");
  for (const view of offHomeViews)
    for (const w of [1280, 1440]) {
      d = await detailCase(w, view);
      eq(d.repoPath, "sheet", `PR19 off-home ${view} ${w} repo click must open sheet`);
      eq(d.newsPath, "sheet", `PR19 off-home ${view} ${w} news click must open sheet`);
      eq(d.seen.rail, 0, `PR19 off-home ${view} ${w} must never paint the hidden rail`);
    }

  /* PR20: dark card surface, paint-only, cascade-merged */
  {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const merged = { dark: {}, light: {} };
    /* v291: merge in cascade order (specificity, then source
       order) so a higher-specificity override cannot hide
       behind a later plainer rule in the merge. */
    const surfaceRules = [];
    let sOrder = 0;
    for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim();
      if (!/\.card::before\s*$/.test(sel)) continue;
      const theme = sel.includes('[data-theme="dark"]') ? "dark"
        : sel.includes('[data-theme="light"]') ? "light" : "both";
      const decls = {};
      for (const part of m[2].split(";")) {
        const at = part.indexOf(":");
        if (at > 0) decls[part.slice(0, at).trim()] =
          part.slice(at + 1).trim().replace(/\s*!important$/, "");
      }
      const spec = [(sel.match(/#[\w-]+/g) || []).length,
        (sel.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length,
        (sel.match(/(?:^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length];
      surfaceRules.push({ theme, decls, spec, order: sOrder++ });
    }
    surfaceRules.sort((a, b) =>
      a.spec[0] - b.spec[0] || a.spec[1] - b.spec[1] ||
      a.spec[2] - b.spec[2] || a.order - b.order);
    for (const { theme, decls } of surfaceRules) {
      if (theme !== "light") Object.assign(merged.dark, decls);
      if (theme !== "dark") Object.assign(merged.light, decls);
    }
    const paintOnly = new Set(["content", "position", "inset", "top", "right",
      "bottom", "left", "border", "border-width", "border-style",
      "border-color", "border-radius", "corner-shape", "background",
      "background-color", "box-shadow", "pointer-events", "opacity",
      "z-index"]);
    for (const prop of Object.keys(merged.dark))
      if (!paintOnly.has(prop))
        fail(`PR20 dark card surface must be paint-only, found ${prop}`);
    /* v295 frameless restore (维护者 order): PR20 dark card frame removed.
       Assert no visible frame: content none or border none/0. */
    if (!(merged.dark.content === "none" || !merged.dark.border || merged.dark.border.startsWith("none") || merged.dark["border-width"] === "0"))
      fail("v295 frameless: dark card frame must be removed");
  }

  /* P2 copy: review action/empty + topics wording, both languages */
  {
    const zh = app.slice(app.indexOf("zh: {"), app.indexOf("en: {"));
    const en = app.slice(app.indexOf("en: {"));
    const val = (src, key) => (src.match(new RegExp(`${key}: "([^"]*)"`)) || [])[1];
    /* v291 values pinned exactly: non-empty/different let a
       bare "✓" empty state and a trailing-space title through. */
    const pinned = {
      zh: { reviewTitle: "待审核评论", reviewLoad: "加载待审核",
        reviewEmpty: "没有待审核评论", searchTopics: "话题" },
      en: { reviewTitle: "Comments awaiting review", reviewLoad: "Load queue",
        reviewEmpty: "No comments awaiting review", searchTopics: "Topics" },
    };
    for (const [src, lang] of [[zh, "zh"], [en, "en"]])
      for (const [key, want] of Object.entries(pinned[lang])) {
        const got = val(src, key);
        eq(got, want, `P2 ${lang} ${key} value pinned`);
        if (got !== got.trim())
          fail(`P2 ${lang} ${key} has leading/trailing space: ${JSON.stringify(got)}`);
        if (/[✓✔]/.test(got))
          fail(`P2 ${lang} ${key} must say it in words, not a bare check`);
      }
    if (!app.includes("<h4>${T.searchTopics}</h4>"))
      fail("P2 detail rail topics label missing");
    if (!app.includes('<p class="sheet-label">${T.searchTopics}</p>'))
      fail("P2 detail sheet topics label missing");
    if (app.includes('id="settingsReview">${T.reviewTitle}'))
      fail("P2 review button repeats the title again");
    /* v292: the template must render through T.* — pinning
       dictionary values alone let a hardcoded zh template
       pass (en UI would show zh, shot gate runs zh) */
    for (const [frag, what] of [
      ['<h3 class="settings-title" data-sec="review">${T.reviewTitle}</h3>',
        "review section title"],
      ['id="settingsReview">${T.reviewLoad}</button>', "review load button"],
      ["<span>${T.reviewEmpty}</span>", "review empty row"],
      [': sec === "review" ? T.reviewTitle', "review page head"],
    ])
      if (!app.includes(frag))
        fail(`P2 ${what} must render via T.* (missing ${frag})`);
    for (const lang of ["zh", "en"])
      for (const key of ["reviewTitle", "reviewLoad", "reviewEmpty"])
        if (app.includes(`>${pinned[lang][key]}<`))
          fail(`P2 ${lang} ${key} hardcoded in template, must use T.${key}`);
  }
}

export async function checkGithubV290Mutations(inp) {
  const cases = [
    ["PR19 rail breakpoint back to 1024", { app: inp.app.replace(
      'const hasDetailRail = () => matchMedia("(min-width: 1280px)").matches;',
      'const hasDetailRail = () => matchMedia("(min-width: 1024px)").matches;') }],
    ["PR19 openDetail back to isDesktop", { app: inp.app.replace(
      "if (hasDetailRail() && currentView === \"home\") { renderDetailRail(it); /* v260 no forced rebuild */",
      "if (isDesktop() && currentView === \"home\") { renderDetailRail(it); /* v260 no forced rebuild */") }],
    ["PR19 openNewsPost back to isDesktop", { app: inp.app.replace(
      "if (hasDetailRail() && currentView === \"home\") { renderDetailRail(it); /* v260 */",
      "if (isDesktop() && currentView === \"home\") { renderDetailRail(it); /* v260 */") }],
    ["v295 frame restored", { css: inp.css + '\nhtml[data-theme="dark"] .card::before{content:"";border:1px solid red}\n' }],
    ["P2 rail topics label removed", { app: inp.app.replace(
      "<h4>${T.searchTopics}</h4>", "") }],
    ["P2 review button title again", { app: inp.app.replace(
      'id="settingsReview">${T.reviewLoad}', 'id="settingsReview">${T.reviewTitle}') }],
    /* v291 probes: each stayed green under the v290 guard */
    ["PR19 CSS hides rail 1281-1439", { css: inp.css +
      "\n@media (min-width: 1281px) and (max-width: 1439px) { #detailRail { display: none; } }\n" }],
    ["PR19 CSS hides rail off-home rule dropped", { css: inp.css.replace(
      'body:not([data-view="home"]) #detailRail { display: none !important; }', "") }],
    ["PR19 openDetail drops off-home check", { app: inp.app.replace(
      "if (hasDetailRail() && currentView === \"home\") { renderDetailRail(it); /* v260 no forced rebuild */",
      "if (hasDetailRail()) { renderDetailRail(it); /* v260 no forced rebuild */") }],
    ["PR19 openNewsPost drops off-home check", { app: inp.app.replace(
      "if (hasDetailRail() && currentView === \"home\") { renderDetailRail(it); /* v260 */",
      "if (hasDetailRail()) { renderDetailRail(it); /* v260 */") }],
    ["P2 reviewEmpty bare check zh", { app: inp.app.replace(
      'reviewEmpty: "没有待审核评论"', 'reviewEmpty: "✓"') }],
    ["P2 reviewTitle trailing space zh", { app: inp.app.replace(
      'reviewTitle: "待审核评论"', 'reviewTitle: "待审核评论 "') }],
    ["P2 reviewEmpty bare check en", { app: inp.app.replace(
      'reviewEmpty: "No comments awaiting review"', 'reviewEmpty: "✓"') }],
    /* v292 probes: each stayed green under the v291 guard */
    ["PR19 rail visibility hidden in band", { css: inp.css +
      "\n@media (min-width: 1281px) and (max-width: 1439px) { #detailRail { visibility: hidden; } }\n" }],
    ["PR19 rail opacity zero in band", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { opacity: 0; } }\n" }],
    ["PR19 rail pointer-events none in band", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { pointer-events: none; } }\n" }],
    ["PR19 rail transform offscreen in band", { css: inp.css +
      "\n@media (min-width: 1281px) and (max-width: 1439px) { #detailRail { transform: translateX(110%); } }\n" }],
    ["PR19 rail width zero in band", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { width: 0; } }\n" }],
    ["PR19 rail width wrong at 1440", { css: inp.css +
      "\n@media (min-width: 1440px) { #detailRail { width: var(--sp-200); } }\n" }],
    ["PR19 rail translate property offscreen", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { translate: 110% 0; } }\n" }],
    ["P2 review title hardcoded zh", { app: inp.app.replace(
      '<h3 class="settings-title" data-sec="review">${T.reviewTitle}</h3>',
      '<h3 class="settings-title" data-sec="review">待审核评论</h3>') }],
    ["P2 review load hardcoded zh", { app: inp.app.replace(
      'id="settingsReview">${T.reviewLoad}</button>',
      'id="settingsReview">加载待审核</button>') }],
    ["P2 review empty hardcoded zh", { app: inp.app.replace(
      "<span>${T.reviewEmpty}</span>", "<span>没有待审核评论</span>") }],
    /* v293 probes: each stayed green under the v292 guard */
    ["PR19 rail clip-path inset in band", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { clip-path: inset(0 0 90% 0); } }\n" }],
    ["PR19 rail height zero in band", { css: inp.css +
      "\n@media (min-width: 1281px) and (max-width: 1439px) { #detailRail { height: 0; } }\n" }],
    ["PR19 rail max-height sliver in band", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { max-height: 10px; } }\n" }],
    ["PR19 rail inset unpins bottom", { css: inp.css +
      "\n@media (min-width: 1280px) { #detailRail { inset: 0 0 auto auto; } }\n" }],
  ];
  for (const [name, over] of cases) {
    for (const [k, v] of Object.entries(over))
      if (v === inp[k]) throw new Error("github-v290 mutation did not apply: " + name);
    let threw = false;
    try { await checkGithubV290({ ...inp, ...over }); } catch { threw = true; }
    if (!threw) throw new Error("github-v290 mutation stayed green: " + name);
  }
  return cases.length;
}
