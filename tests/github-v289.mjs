// v289 guard: BEHAVIOUR, not literals (independent audit of
// v288: equivalent bad forms stayed green under substring pins —
// dead-branch short-circuits, swapped states, cascade overrides,
// broken references). This guard therefore EXECUTES the code:
//   - JS functions are extracted from app.js and run against
//     stub DOM/state with truth tables (back depth, B1 initial
//     state, pagination, lightbox index, copyText, notification
//     main click + A13 same-sheet retry, QR copy derivation).
//   - Java conditions (device whitelist, ignored update,
//     shellEn) are transpiled to JS and evaluated over inputs,
//     so reordering/rewording that keeps semantics stays green
//     and any semantic widening goes red.
//   - CSS is cascade-computed (specificity/order/!important/
//     shorthand expansion/media+container conditions) for the
//     resting-state elements that matter: settings [hidden],
//     smart-card flex, copy chip, chevron font, short-stage
//     dots/topics. A later override rule — however spelled —
//     changes the computed value and goes red.
//   - Manifest deep links are parsed as (scheme,host) pairs;
//     the night splash colour is resolved through the
//     style -> drawable -> color reference chain.
// Honest downgrades (not冒充): the CSS engine covers the
// selector/condition subset used here (tag/class/id/attr,
// descendant/child/sibling, :not/:has/:is, min/max width+height,
// hover/reduced-motion/forced-colors); exotic selectors
// (:nth-*, :hover states) are treated as non-matching resting
// state. Chromium measurement (scripts/shot-v289.mjs) is the
// ground truth for layout. Java extraction fails CLOSED if a
// condition is refactored out of the recognised shape — red,
// never silently green. Overview-image text fit is asserted by
// the generator at build time; here we only pin that it cannot
// truncate lines silently.

function fail(msg) { throw new Error("github-v289: " + msg); }
function eq(got, want, msg) {
  if (got !== want) fail(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

/* ---------- JS extraction + execution ---------- */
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
  /* body brace is after the parameter list — a default
     parameter like opts = {} must not be taken as the body */
  let paren = 0, open = -1;
  for (let i = src.indexOf("(", m.index); i < src.length; i++) {
    if (src[i] === "(") paren++;
    else if (src[i] === ")" && --paren === 0) {
      open = src.indexOf("{", i); break;
    }
  }
  const close = matchBrace(src, open);
  if (close < 0) fail(`function ${name} unbalanced`);
  return src.slice(m.index, close + 1);
}
function runFn(src, name, stubs) {
  const names = Object.keys(stubs);
  const factory = new Function(...names,
    extractFn(src, name) + `\nreturn ${name};`);
  return factory(...names.map((k) => stubs[k]));
}
const escId = (s) => String(s ?? "");

/* ---------- CSS cascade engine (subset, see header) ---------- */
function parseCss(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let order = 0;
  function parseBlock(text, conds) {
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
      if (/^@(media|container|supports)\b/.test(prelude)) {
        parseBlock(body, [...conds, prelude]);
      } else if (prelude.startsWith("@")) {
        /* keyframes/font-face/page: no resting declarations */
      } else if (prelude) {
        rules.push({ selectors: splitTop(prelude, ","),
          decls: parseDecls(body), conds, order: order++ });
      }
      i = close + 1;
    }
  }
  parseBlock(src, []);
  return rules;
}
function splitTop(s, sep) {
  const out = []; let depth = 0, cur = "";
  for (const c of s) {
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (c === sep && depth === 0) { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function parseDecls(body) {
  const decls = [];
  for (const part of splitTop(body, ";")) {
    const at = part.indexOf(":");
    if (at < 0) continue;
    const prop = part.slice(0, at).trim().toLowerCase();
    let value = part.slice(at + 1).trim();
    const important = /!important\s*$/.test(value);
    if (important) value = value.replace(/!important\s*$/, "").trim();
    if (prop) decls.push({ prop, value, important });
  }
  return decls;
}
function expandDecl({ prop, value, important }) {
  const out = [{ prop, value, important }];
  if (prop === "flex") {
    const v = value.trim();
    const parts = v === "none" ? ["0", "0", "auto"]
      : v === "auto" ? ["1", "1", "auto"]
      : v === "initial" ? ["0", "1", "auto"]
      : /^-?[\d.]+$/.test(v) ? [v, "1", "0%"]
      : v.split(/\s+/);
    if (parts.length >= 2) {
      out.push({ prop: "flex-grow", value: parts[0], important });
      out.push({ prop: "flex-shrink", value: parts[1], important });
      if (parts[2]) out.push({ prop: "flex-basis", value: parts[2], important });
    }
  }
  if (prop === "font") {
    const v = value.trim();
    if (v === "inherit") {
      out.push({ prop: "font-size", value: "inherit", important });
      out.push({ prop: "font-weight", value: "inherit", important });
    } else {
      const size = v.match(/(\d+(?:\.\d+)?(?:px|em|rem|%|pt))(?:\/\S+)?/);
      if (size) {
        out.push({ prop: "font-size", value: size[1], important });
        const before = v.slice(0, size.index);
        const w = before.match(/\b([1-9]00|bold|bolder|lighter|normal)\b/);
        out.push({ prop: "font-weight",
          value: w ? (w[1] === "bold" ? "700" : w[1] === "normal" ? "400" : w[1]) : "400",
          important });
      }
    }
  }
  if (prop === "inset") {
    const v = value.trim().split(/\s+/);
    const [t, r = t, b = t, l = r] = v;
    out.push({ prop: "top", value: t, important });
    out.push({ prop: "right", value: r, important });
    out.push({ prop: "bottom", value: b, important });
    out.push({ prop: "left", value: l, important });
  }
  if (prop === "padding" || prop === "margin") {
    /* v291: shorthand must reach padding-top etc. or a later
       `padding: 8px` silently eats the dots clearance */
    const v = splitTop(value.trim(), " ").filter(Boolean);
    const [t, r = t, b = t, l = r] = v;
    out.push({ prop: prop + "-top", value: t, important });
    out.push({ prop: prop + "-right", value: r, important });
    out.push({ prop: prop + "-bottom", value: b, important });
    out.push({ prop: prop + "-left", value: l, important });
  }
  if (prop === "border") {
    const w = value.match(/\b(\d+(?:\.\d+)?px|thin|medium|thick)\b/);
    if (w) out.push({ prop: "border-width", value: w[1], important });
    const st = value.match(/\b(solid|dashed|dotted|none)\b/);
    if (st) out.push({ prop: "border-style", value: st[1], important });
    const c = value.replace(/\b\d+(?:\.\d+)?px\b|\b(solid|dashed|dotted)\b/g, "").trim();
    if (c) out.push({ prop: "border-color", value: c, important });
  }
  if (prop === "overflow") {
    /* v292: shorthand must reach overflow-y or a later
       `overflow-y: hidden` hides behind `overflow: visible` */
    const v = value.trim().split(/\s+/);
    out.push({ prop: "overflow-x", value: v[0], important });
    out.push({ prop: "overflow-y", value: v[1] || v[0], important });
  }
  if (prop === "background") {
    const m = value.match(/var\(--[\w-]+\)|#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|color-mix\([^)]*\)|transparent/);
    if (m) out.push({ prop: "background-color", value: m[0], important });
  }
  return out;
}
function condOk(cond, sc) {
  const kind = cond.match(/^@(\w+)/)[1];
  if (kind === "supports") return true; /* modern Chromium */
  const W = kind === "container" ? sc.cw : sc.vw;
  const H = kind === "container" ? sc.ch : sc.vh;
  for (const [, feat, val] of cond.matchAll(/\(([\w-]+)(?::\s*([^)]+))?\)/g)) {
    const px = parseFloat(val);
    if (feat === "max-width" && !(W <= px)) return false;
    else if (feat === "min-width" && !(W >= px)) return false;
    else if (feat === "max-height" && !(H <= px)) return false;
    else if (feat === "min-height" && !(H >= px)) return false;
    else if (feat === "hover" && (val === "hover") !== !!sc.hover) return false;
    else if (feat === "prefers-reduced-motion" && (val === "reduce") !== !!sc.reducedMotion) return false;
    else if (feat === "forced-colors" && (val === "active") !== !!sc.forcedColors) return false;
    else if (feat === "pointer" && val !== sc.pointer) return false;
    else if (feat === "orientation" && val !== (sc.vw > sc.vh ? "landscape" : "portrait")) return false;
    else if (!["max-width","min-width","max-height","min-height","hover",
      "prefers-reduced-motion","forced-colors","pointer","orientation"].includes(feat))
      return false; /* unknown feature: rule excluded (downgrade) */
  }
  return true;
}
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  const s = sel.replace(/:(not|has|is|where)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g,
    (m, fn, inner) => {
      if (fn !== "where") {
        const innerSpecs = splitTop(inner.replace(/^[>+~]\s*/, ""), ",").map(specificity);
        const best = innerSpecs.sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2])[0] || [0,0,0];
        a += best[0]; b += best[1]; c += best[2];
      }
      return " ";
    });
  a += (s.match(/#[\w-]+/g) || []).length;
  b += (s.match(/\.[\w-]+/g) || []).length;
  b += (s.match(/\[[^\]]*\]/g) || []).length;
  b += (s.match(/:(?!:)[\w-]+/g) || []).length;
  c += (s.match(/::[\w-]+/g) || []).length;
  c += (s.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(\([^)]*\))?/g, " ")
    .match(/(?:^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length;
  return [a, b, c];
}
function matchCompound(comp, el) {
  const pseudo = comp.match(/::([\w-]+)/);
  if (pseudo) {
    if (el.pseudo !== pseudo[1]) return false;
    comp = comp.replace(/::[\w-]+/, "");
  } else if (el.pseudo) return false;
  let rest = comp;
  for (const [, fn, inner] of comp.matchAll(/:(not|has|is|where)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
    if (fn === "not") {
      if (splitTop(inner, ",").some((s) => matchSelector(s, el))) return false;
    } else if (fn === "has") {
      const rel = inner.trim();
      const pool = rel.startsWith(">") ? (el.children || []) : (el.descendants || el.children || []);
      const target = rel.replace(/^[>+~]\s*/, "");
      if (!pool.some((d) => matchCompound(target, d))) return false;
    } else {
      if (!splitTop(inner, ",").some((s) => matchSelector(s, el))) return false;
    }
  }
  rest = rest.replace(/:(not|has|is|where)\([^()]*(?:\([^()]*\)[^()]*)*\)/g, " ");
  if (/:(hover|active|focus|focus-visible|focus-within|visited|disabled|enabled|checked|nth-child|nth-of-type|first-child|last-child|first-of-type|last-of-type|only-child|empty|root|target|link|any-link|placeholder-shown|autofill|valid|invalid|required|read-only)\b/.test(rest))
    return false; /* resting state */
  for (const [, name, op, val] of rest.matchAll(/\[([\w-]+)(?:([*^$~|]?=)"?([^"\]]*)"?)?\]/g)) {
    const actual = el.attrs?.[name];
    if (actual === undefined) return false;
    if (op === "=" && actual !== val) return false;
    if (op === "*=" && !String(actual).includes(val)) return false;
    if (op === "^=" && !String(actual).startsWith(val)) return false;
    if (op === "$=" && !String(actual).endsWith(val)) return false;
  }
  rest = rest.replace(/\[[^\]]*\]/g, " ");
  for (const [, cls] of rest.matchAll(/\.([\w-]+)/g))
    if (!el.classes.includes(cls)) return false;
  for (const [, id] of rest.matchAll(/#([\w-]+)/g))
    if (el.id !== id) return false;
  const tag = rest.replace(/\.[\w-]+|#[\w-]+/g, " ").trim();
  if (tag && tag !== "*" && tag.toLowerCase() !== el.tag) return false;
  return true;
}
function matchSelector(sel, el) {
  const tokens = [];
  let cur = "", depth = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (depth === 0 && (c === ">" || c === "+" || c === "~")) {
      if (cur.trim()) tokens.push(cur.trim());
      tokens.push(c); cur = "";
    } else if (depth === 0 && /\s/.test(c)) {
      if (cur.trim()) { tokens.push(cur.trim()); tokens.push(" "); cur = ""; }
    } else cur += c;
  }
  if (cur.trim()) tokens.push(cur.trim());
  const parts = [];
  let comb = null;
  for (const t of tokens) {
    if ([">", "+", "~", " "].includes(t)) { if (comb === null || t !== " ") comb = t; }
    else { parts.push({ comp: t, comb }); comb = null; }
  }
  function matchFrom(idx, element, ancestors) {
    if (!matchCompound(parts[idx].comp, element)) return false;
    if (idx === 0) return true;
    const c = parts[idx].comb || " ";
    if (c === ">") {
      const parent = ancestors[ancestors.length - 1];
      return !!parent && matchFrom(idx - 1, parent, ancestors.slice(0, -1));
    }
    if (c === "+" || c === "~") {
      const sibs = element.prevSiblings || [];
      const pool = c === "+" ? sibs.slice(-1) : sibs;
      return pool.some((s) => matchFrom(idx - 1, s, ancestors));
    }
    for (let k = ancestors.length - 1; k >= 0; k--)
      if (matchFrom(idx - 1, ancestors[k], ancestors.slice(0, k))) return true;
    return false;
  }
  return matchFrom(parts.length - 1, el, el.ancestors || []);
}
/* v292: matched-rule cache per (rules, element) — the
   all-tier smart-meta matrix reuses elements across 90
   scenarios; selector matching is scenario-independent
   (conds are still evaluated per scenario below). Without
   this the matrix made every mutation re-match ~all rules.
   Cache lives ON the element/decl objects, not in a WeakMap
   keyed by them: short-lived element objects churned through
   a WeakMap gave stale matched sets under GC pressure
   (opacity/height mutations intermittently stayed green). */
function computed(rules, el, sc) {
  let matched = el._matchedRules === rules ? el._matched : null;
  if (!matched) {
    matched = [];
    for (const rule of rules) {
      let best = null;
      for (const sel of rule.selectors) {
        if (matchSelector(sel, el)) {
          const sp = specificity(sel);
          if (!best || sp[0] > best[0] || (sp[0] === best[0] &&
              (sp[1] > best[1] || (sp[1] === best[1] && sp[2] > best[2])))) best = sp;
        }
      }
      if (best) matched.push({ rule, best });
    }
    el._matchedRules = rules;
    el._matched = matched;
  }
  const winners = new Map();
  for (const { rule, best } of matched) {
    if (!rule.conds.every((c) => condOk(c, sc))) continue;
    for (const decl of rule.decls) {
      let expanded = decl._expanded;
      if (!expanded) { expanded = expandDecl(decl); decl._expanded = expanded; }
      for (const d of expanded) {
        const cur = winners.get(d.prop);
        const key = [d.important ? 1 : 0, ...best, rule.order];
        if (!cur || key.some((v, i) => v !== cur.key[i] &&
            key.slice(0, i).every((u, j) => u === cur.key[j]) && v > cur.key[i]))
          winners.set(d.prop, { value: d.value, key });
      }
    }
  }
  const out = {};
  for (const [k, v] of winners) out[k] = v.value;
  return out;
}
const EL = (tag, classes = [], attrs = {}, ancestors = [], extra = {}) =>
  ({ tag, classes, attrs, ancestors, ...extra });
const SC = (over = {}) => ({ vw: 390, vh: 700, cw: 360, ch: 500,
  hover: false, reducedMotion: false, forcedColors: false,
  pointer: "coarse", ...over });

/* ---------- Java condition transpilation ---------- */
function javaBody(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) fail(`java locus missing: ${marker} (fail closed)`);
  const open = src.indexOf("{", at);
  const close = matchBrace(src, open);
  if (close < 0) fail(`java locus unbalanced: ${marker}`);
  return src.slice(open + 1, close);
}
function javaCondToJs(cond) {
  return cond
    .replace(/"([^"]*)"\.equalsIgnoreCase\(u\.get(Scheme|Host|Path)\(\)\)/g,
      (m, v, g) => `(${g.toLowerCase()} != null && ${g.toLowerCase()}.toLowerCase() === "${v.toLowerCase()}")`)
    .replace(/"([^"]*)"\.equals\(u\.get(Scheme|Host|Path)\(\)\)/g,
      (m, v, g) => `${g.toLowerCase()} === "${v}"`)
    .replace(/u\.get(Scheme|Host|Path)\(\)/g, (m, g) => g.toLowerCase())
    .replace(/\.contains\(/g, ".includes(")
    .replace(/\bignoredCode\(activity\)/g, "ignored")
    .replace(/\blocalVersionCode\(activity\)/g, "local");
}
function evalCond(cond, vars) {
  const names = Object.keys(vars);
  return new Function(...names, `return (${javaCondToJs(cond)});`)(
    ...names.map((k) => vars[k]));
}
function findIfCond(src, needle) {
  let i = 0;
  while ((i = src.indexOf("if (", i)) >= 0) {
    let depth = 0, j = i + 3;
    for (; j < src.length; j++) {
      if (src[j] === "(") depth++;
      else if (src[j] === ")") { depth--; if (depth === 0) break; }
    }
    const cond = src.slice(i + 4, j);
    if (cond.includes(needle)) return cond;
    i = j + 1;
  }
  fail(`if condition containing ${needle} not found (fail closed)`);
}

/* ---------- the checks ---------- */
export async function checkGithubV289(inp) {
  const { app, css, main, update, manifest, colorsNight, colors,
    stylesNight, splash, overview } = inp;

  /* B2 cascade: hidden must win; visible card stays flex */
  const rules = parseCss(css);
  const wrapAnc = [EL("html", [], { "data-theme": "dark" }),
    EL("body", [], { "data-view": "settings" }),
    EL("section", [], {}, [], { id: "settings" }),
    EL("div", ["settings-wrap", "page-shell"])];
  const hiddenCard = EL("div", ["settings-card"], { hidden: "", "data-sec": "qr" }, wrapAnc);
  eq(computed(rules, hiddenCard, SC()).display, "none",
    "B2 hidden settings card must compute display:none");
  const hiddenTitle = EL("h3", ["settings-title"], { hidden: "", "data-sec": "qr" }, wrapAnc);
  eq(computed(rules, hiddenTitle, SC()).display, "none",
    "B2 hidden settings title must compute display:none");
  const visCard = EL("div", ["settings-card"], { "data-sec": "qr" }, wrapAnc);
  eq(computed(rules, visCard, SC()).display, "flex",
    "B2 visible settings card must stay flex");
  /* v291: EVERY section, not just qr — a per-section override
     resurrecting e.g. the review card on other sub-pages
     stayed green when only qr was cascade-checked. Sections
     are read from the real template so a new one is covered
     the day it lands. */
  {
    const secs = [...new Set([...app.matchAll(/data-sec="(\w+)"/g)].map((m) => m[1]))];
    for (const want of ["qr", "review", "trTest", "blocked"])
      if (!secs.includes(want)) fail(`settings section ${want} missing from template (fail closed)`);
    for (const sec of secs) {
      eq(computed(rules, EL("div", ["settings-card"],
        { hidden: "", "data-sec": sec }, wrapAnc), SC()).display, "none",
        `B2 hidden settings card[${sec}] must compute display:none`);
      eq(computed(rules, EL("h3", ["settings-title"],
        { hidden: "", "data-sec": sec }, wrapAnc), SC()).display, "none",
        `B2 hidden settings title[${sec}] must compute display:none`);
      const vis = computed(rules, EL("div", ["settings-card"],
        { "data-sec": sec }, wrapAnc), SC());
      eq(vis.display, "flex",
        `B2 visible settings card[${sec}] must stay flex`);
      /* v292: flex is not visible — a per-section opacity:0
         (or visibility:hidden) card stayed green in v291 */
      if (vis.opacity !== undefined && vis.opacity !== "1")
        fail(`B2 visible settings card[${sec}] opacity must be 1, got ${vis.opacity}`);
      if (vis.visibility !== undefined && vis.visibility !== "visible")
        fail(`B2 visible settings card[${sec}] visibility must be visible, got ${vis.visibility}`);
      /* v293: opacity/visibility is not visible either — a
         per-section transform:translateX(110%) (or scale:0)
         card stayed green in v292 */
      for (const p of ["transform", "translate", "scale", "rotate"])
        if (vis[p] !== undefined && vis[p] !== "none")
          fail(`B2 visible settings card[${sec}] ${p} must be none, got ${vis[p]}`);
    }
    /* no-sec cards/titles (full-settings rows) hide too */
    eq(computed(rules, EL("div", ["settings-card"], { hidden: "" }, wrapAnc),
      SC()).display, "none", "B2 hidden no-sec settings card must hide");
    eq(computed(rules, EL("h3", ["settings-title"], { hidden: "" }, wrapAnc),
      SC()).display, "none", "B2 hidden no-sec settings title must hide");
  }

  /* smart-card flex + copy chip + chevron cascade */
  const slideAnc = [EL("body"), EL("div", ["card"]), EL("div", ["media"]),
    EL("div", ["carousel"]), EL("div", ["slide"]),
    EL("div", ["info-slide", "info-smart"], {}, [],
      { children: [EL("div", ["install-cmd"]), EL("div", ["info-topics"])] })];
  for (const child of [EL("div", ["smart-meta"], {}, slideAnc),
                       EL("p", ["smart-does"], {}, slideAnc)]) {
    const c = computed(rules, child, SC({ ch: 200 }));
    eq(c["flex-shrink"], "0", `smart child .${child.classes[0]} must never shrink`);
    eq(c["flex-grow"], "0", `smart child .${child.classes[0]} must never grow`);
  }
  /* v291 smart-meta nowrap cascade: v288 system is meta
     ALWAYS wraps between spans, each span stays whole
     (nowrap), low-priority spans drop whole in short tiers —
     never a nowrap row guillotined at the right edge. The
     v266 landscape roomy rules carried higher specificity
     (.info-slide:not(:has(.install-cmd)) .smart-meta) and
     still forced nowrap+hidden+max-height on wide short
     stages after v288; only flex-shrink was checked, so it
     stayed green. Assert the computed values over the full
     height x width matrix, with and without a command box. */
  {
    /* v292: wrap/visible/max-height is not unclipped — a
       fixed height, overflow-y:hidden or clip-path guillotines
       the wrapped second line while v291 stayed green. And
       span nowrap was only checked at two heights with-cmd;
       now every tier x width x command x density. Shot gate
       adds scrollHeight<=clientHeight on the real layout. */
    const mkAnc = (density, withCmd) => [EL("body"), EL("div", ["card"]),
      EL("div", ["media"]), EL("div", ["carousel"]), EL("div", ["slide"]),
      EL("div", ["info-slide", density], {}, [],
        { children: withCmd
          ? [EL("div", ["install-cmd"]), EL("div", ["info-topics"])]
          : [EL("div", ["info-topics"])] })];
    for (const density of ["info-smart", "info-thin", "info-sparse"])
      for (const withCmd of [true, false]) {
        const anc = mkAnc(density, withCmd);
        const label = `${density}/${withCmd ? "with-cmd" : "no-cmd"}`;
        const meta = EL("div", ["smart-meta"], {}, anc);
        const span = EL("span", [], {}, [...anc, EL("div", ["smart-meta"])]);
        for (const ch of [500, 460, 340, 260, 200])
          for (const cw of [360, 480, 640]) {
            const at = `${label} ch=${ch} cw=${cw}`;
            const c = computed(rules, meta, SC({ ch, cw }));
            /* v305 fact-grid: on wide tall stages the facts are
               a grid (2 col narrow pane, 3 col tablet/desk) —
               same never-clip invariant, different layout.
               Grid is allowed ONLY in those bands; everywhere
               else the wrapping flex row is mandatory. */
            const factGrid = density === "info-smart" &&
              ((cw >= 461 && cw <= 560 && ch >= 461) ||
               (cw >= 561 && ch >= 521));
            eq(c.display, factGrid ? "grid" : "flex",
              `smart-meta display ${at}`);
            if (factGrid) {
              if (!/^1fr 1fr( 1fr)?$/.test(c["grid-template-columns"] || ""))
                fail(`smart-meta fact-grid columns ${at}, got ${c["grid-template-columns"]}`);
            } else eq(c["flex-wrap"], "wrap",
              `smart-meta must wrap, never nowrap-clip, ${at}`);
            eq(c.overflow, "visible", `smart-meta overflow visible ${at}`);
            eq(c["overflow-y"], "visible",
              `smart-meta overflow-y visible (wrapped lines paint) ${at}`);
            eq(c["overflow-x"], "visible",
              `smart-meta overflow-x visible ${at}`);
            eq(c["max-height"], "none",
              `smart-meta no height cap on wrapping row ${at}`);
            if (c.height !== undefined && c.height !== "auto")
              fail(`smart-meta height must stay auto (fixed height clips wrapped lines) ${at}, got ${c.height}`);
            if (c["clip-path"] !== undefined && c["clip-path"] !== "none")
              fail(`smart-meta clip-path must be none ${at}, got ${c["clip-path"]}`);
            eq(computed(rules, span, SC({ ch, cw }))["white-space"],
              factGrid ? "normal" : "nowrap",
              `smart-meta span must stay whole (nowrap) ${at}`);
            /* v293: nowrap at font-size:0 is invisible text —
               span size stayed green in v292. Span inherits
               the meta size; any own size must stay readable,
               and the meta size itself has a 12px floor. */
            const spanFs = computed(rules, span, SC({ ch, cw }))["font-size"];
            if (spanFs !== undefined && spanFs !== "inherit" &&
                !(parseFloat(spanFs) >= 12))
              fail(`smart-meta span font-size must inherit or stay >=12px ${at}, got ${spanFs}`);
            if (!(parseFloat(c["font-size"]) >= 12))
              fail(`smart-meta font-size floor 12px ${at}, got ${c["font-size"]}`);
          }
      }
  }
  const copyBtn = EL("button", ["copy-btn", "install-copy"], {},
    [...slideAnc, EL("div", ["install-cmd"])]);
  const cb = computed(rules, copyBtn, SC({ ch: 200 }));
  eq(cb.position, "static", "copy chip must sit in flow");
  if (parseFloat(cb["min-height"]) < 44 || parseFloat(cb["min-width"]) < 44)
    fail(`copy chip touch target <44: ${cb["min-width"]}x${cb["min-height"]}`);
  eq(cb["background-color"], "var(--card-2)", "copy chip must stay Primer-neutral");
  for (const anc of [[EL("body"), EL("div", ["menu-list"]), EL("button", ["menu-row"])],
                     [EL("body"), EL("div", ["author-line"])],
                     [EL("body"), EL("div", [])]]) {
    const chev = computed(rules, EL("span", ["chev"], {}, anc), SC());
    eq(chev["font-size"], "17px", "chevron font-size must stay 17px in every context");
    eq(String(chev["font-weight"]), "600", "chevron font-weight must stay 600 in every context");
  }
  /* short-stage dots clear the command bar; topics whole or gone */
  const dots = EL("div", ["carousel-dots"], {},
    [EL("body"), EL("div", ["card"]), EL("div", ["media"])]);
  const dotsShort = computed(rules, dots, SC({ ch: 200 }));
  eq(dotsShort.bottom, "auto", "short-stage dots must leave the bottom edge");
  eq(dotsShort.top, "var(--sp-10)",
    "P05 short-stage dots top must compute in cascade (inset shorthand included)");
  /* v291 dot transform cascade: centring is transform-only
     (left:50% + translateX(-50%)); dropping/replacing it in
     the short tier shoves the row off-centre onto the text,
     and the active dot's scale is the only size signal.
     Both stayed green when only top/bottom were checked. */
  /* v292: margin and the individual translate/scale/rotate
     properties move/shrink the row without touching the
     pinned transform — all stayed green in v291 */
  const noShift = (c, what) => {
    for (const p of ["margin-top", "margin-right", "margin-bottom", "margin-left"])
      if (c[p] !== undefined && !["0", "0px"].includes(c[p]))
        fail(`${what} ${p} must be 0, got ${c[p]}`);
    for (const p of ["translate", "scale", "rotate"])
      if (c[p] !== undefined && c[p] !== "none")
        fail(`${what} ${p} property must be none, got ${c[p]}`);
  };
  for (const ch of [500, 460, 340, 200]) {
    const c = computed(rules, dots, SC({ ch }));
    eq(c.left, "50%", `dots left centring anchor at ch=${ch}`);
    eq(c.transform, "translateX(-50%)",
      `dots transform must centre the row at ch=${ch}`);
    noShift(c, `dots at ch=${ch}`);
    /* v293: centred but opacity:0 is no indicator at all —
       dots opacity stayed green in v292 */
    if (c.opacity !== undefined && c.opacity !== "1")
      fail(`dots opacity must be 1 at ch=${ch}, got ${c.opacity}`);
    if (c.visibility !== undefined && c.visibility !== "visible")
      fail(`dots visibility must be visible at ch=${ch}, got ${c.visibility}`);
  }
  {
    const dotAnc = [EL("body"), EL("div", ["card"]), EL("div", ["media"]),
      EL("div", ["carousel-dots"])];
    for (const ch of [500, 460, 200]) {
      const on = computed(rules, EL("span", ["dot", "on"], {}, dotAnc), SC({ ch }));
      eq(on.transform, "scale(1.25)", `active dot scale pinned at ch=${ch}`);
      noShift(on, `active dot at ch=${ch}`);
      if (on.opacity !== undefined && on.opacity !== "1")
        fail(`active dot opacity must be 1 at ch=${ch}, got ${on.opacity}`);
      const off = computed(rules, EL("span", ["dot"], {}, dotAnc), SC({ ch }));
      eq(off.transform, undefined, `inactive dot no transform at ch=${ch}`);
      noShift(off, `inactive dot at ch=${ch}`);
      if (off.opacity !== undefined && off.opacity !== "1")
        fail(`inactive dot opacity must be 1 at ch=${ch}, got ${off.opacity}`);
    }
  }
  /* v293 #17 cascade into the guards gate: tablet-portrait
     bottom clip fix was only string-pinned in guards.mjs
     (a later override reverting .card-inner to flex:none
     stayed green; the shot gate was not run by guards).
     Cascade-compute the budget across the whole band:
     inner flexes 1/1 with min-height 0, media absorbs. */
  {
    const cardAnc = [EL("html"), EL("body", [], { "data-view": "home" }),
      EL("main", [], {}, [], { id: "feed" }), EL("article", ["card"])];
    const inner = EL("div", ["card-inner"], {}, cardAnc);
    const media = EL("div", ["media"], {},
      [...cardAnc, EL("div", ["card-inner"])]);
    for (const vw of [700, 760, 820, 900, 1023]) {
      const sc = SC({ vw, vh: vw + 200, cw: vw, ch: vw + 200 });
      const c = computed(rules, inner, sc);
      eq(c["flex-grow"], "1", `#17 card-inner flex-grow at ${vw} portrait`);
      eq(c["flex-shrink"], "1", `#17 card-inner flex-shrink at ${vw} portrait`);
      if (!["0", "0px"].includes(c["min-height"]))
        fail(`#17 card-inner min-height must be 0 at ${vw} portrait, got ${c["min-height"]}`);
      const m = computed(rules, media, sc);
      if (!["0", "0px"].includes(m["min-height"]))
        fail(`#17 media min-height must be 0 at ${vw} portrait, got ${m["min-height"]}`);
    }
  }
  /* v291 short-stage dots vs text: the top-centre row landed
     ON the first text line (360x600). Text slides reserve
     the row via padding-top in the same container tier. */
  for (const classes of [["info-slide"], ["info-slide", "info-sparse"],
      ["info-slide", "info-thin"], ["info-slide", "info-smart"],
      ["slide-fallback"]]) {
    const slide = EL("div", classes, {},
      [EL("body"), EL("div", ["card"]), EL("div", ["media"]),
       EL("div", ["carousel"]), EL("div", ["slide"])]);
    const label = "." + classes.join(".");
    eq(computed(rules, slide, SC({ ch: 200 }))["padding-top"], "var(--sp-20)",
      `short-stage ${label} must reserve the dots row (padding-top)`);
    eq(computed(rules, slide, SC({ ch: 460 }))["padding-top"], "var(--sp-20)",
      `short-tier edge ${label} must reserve the dots row`);
  }
  /* v291 extreme-short: whole blocks yield (meta at <=135,
     does at <=110), command stays under the dots row */
  {
    const anc = [EL("body"), EL("div", ["card"]), EL("div", ["media"]),
      EL("div", ["carousel"]), EL("div", ["slide"]),
      EL("div", ["info-slide", "info-smart"], {}, [],
        { children: [EL("div", ["install-cmd"])] })];
    eq(computed(rules, EL("div", ["smart-meta"], {}, anc), SC({ ch: 135 })).display,
      "none", "extreme-short smart-meta yields whole at ch=135");
    eq(computed(rules, EL("p", ["smart-does"], {}, anc), SC({ ch: 110 })).display,
      "none", "extreme-short smart-does yields whole at ch=110");
    eq(computed(rules, EL("div", ["install-cmd"], {}, anc), SC({ ch: 110 }))["min-height"],
      "44px", "extreme-short command stays at 44px floor");
  }
  for (const density of ["info-sparse", "info-thin"]) {
    const mkTopics = (withCmd) => EL("div", ["info-topics"], {},
      [EL("body"), EL("div", ["card"]), EL("div", ["media"]),
       EL("div", ["info-slide", density], {}, [],
         { children: withCmd ? [EL("div", ["install-cmd"])] : [] })]);
    const mid = computed(rules, mkTopics(false), SC({ ch: 400 }));
    eq(mid.display, "flex", `${density} topics at 400 must show`);
    eq(mid["flex-wrap"], "wrap", `${density} topics must wrap, never slice a chip`);
    eq(mid["max-height"], "40px", `${density} topics must cap at one whole row`);
    eq(computed(rules, mkTopics(false), SC({ ch: 300 })).display, "none",
      `${density} topics at 300 must yield whole`);
    eq(computed(rules, mkTopics(true), SC({ ch: 400 })).display, "none",
      `${density} topics with command must yield`);
  }

  /* goBackInApp truth table (v305: sheet-marker race states +
     desync heal are rows too, not just depth) */
  for (const [depth, extra, want] of [
      [0, {}, "replace:/,show:home,channels"],
      [1, {}, "back"], [3, {}, "back"],
      /* marker traversing: press is armed, traversal lands it —
         no second history.back(), no replace */
      [2, { sheetMarkerTraversing: true }, ""],
      /* marker pending close: flush starts the traversal */
      [2, { sheetMarkerPendingClose: true }, "flush"],
      /* desync: secondary view over home URL at depth>0 heals
         home instead of exiting the app */
      [2, { currentView: "library", location: { pathname: "/" } },
        "replace:/,show:home,channels"],
    ]) {
    const calls = [];
    const goBack = runFn(app, "goBackInApp", {
      routeDepth: depth,
      sheetMarkerTraversing: false, sheetMarkerPendingClose: false,
      queuedRouteAfterSheet: null, sheetBackRequested: false,
      flushSheetMarkerClose: () => calls.push("flush"),
      currentView: "home", location: { pathname: "/library" },
      history: { back: () => calls.push("back"),
        replaceState: (s, t, u) => calls.push("replace:" + u) },
      feedMode: "author", listBack: {}, authorCtx: {},
      backPill: { hidden: false },
      showView: (v) => calls.push("show:" + v),
      renderChannels: () => calls.push("channels"),
      feedEl: { querySelector: () => ({}) },
      loadFeed: () => calls.push("loadFeed"),
      ...extra,
    });
    goBack();
    eq(calls.join(","), want,
      `goBack depth=${depth} ${JSON.stringify(Object.keys(extra))}`);
  }

  /* B1 initial state + people list states + pagination */
  {
    const profileCtx = { list: "following", login: "octocat", people: null };
    const peopleState = runFn(app, "peopleState", { profileCtx });
    const st = peopleState();
    eq(st.state, "idle", "B1 people initial state");
    eq(st.page, 0, "B1 people initial page");
    const T = { followers: "粉丝", followingCount: "关注", peopleLoadFail: "fail",
      peopleEmptyFollowers: "EMPTY_F", peopleEmptyFollowing: "EMPTY_G",
      back: "back", followingBtn: "ing", follow: "follow", loadMore: "more" };
    const htmlFor = (state, items = []) => runFn(app, "peopleListHTML", {
      peopleState: () => ({ kind: "following", login: "octocat", page: 1,
        items, hasMore: false, state }),
      T, loadingState: () => "LOADING", errorState: () => "ERROR",
      emptyState: (i, t) => "EMPTY:" + t, ICONS: { people: "P", back: "B" },
      auth: { user: null }, followState: () => false,
      esc: escId, mediaSrc: (s) => s,
    })();
    if (!htmlFor("idle").includes("LOADING")) fail("B1 idle must paint loading");
    if (htmlFor("idle").includes("EMPTY")) fail("B1 idle must not paint empty");
    if (!htmlFor("loading").includes("LOADING")) fail("B1 loading must paint loading");
    if (!htmlFor("error").includes("ERROR")) fail("B1 error must paint error");
    if (!htmlFor("ready").includes("EMPTY:EMPTY_G")) fail("B1 ready+0 must paint empty");
    if (!htmlFor("ready", [{ login: "a", avatar: "" }]).includes("@a"))
      fail("B1 ready+items must paint rows");
    /* loadPeople: page numbers, repaint-at-start, dead branch */
    for (const [more, startPage, wantPage] of [[false, 0, 1], [true, 2, 3], [false, 5, 1]]) {
      const st2 = { kind: "followers", login: "octocat", page: startPage,
        items: more ? [{ login: "x", avatar: "" }] : [],
        hasMore: true, state: more ? "ready" : "error" };
      const urls = [], renders = [];
      const loadPeople = runFn(app, "loadPeople", {
        peopleState: () => st2, currentView: "profile",
        profileCtx: { login: "octocat", list: "followers" },
        renderProfile: () => renders.push(st2.state),
        ghDirect: async (u) => { urls.push(u); return [{ login: "y", avatar_url: "" }]; },
        validLogin: () => true, toast: () => {}, T,
      });
      await loadPeople(more);
      eq(urls.length, 1, `loadPeople more=${more} must fetch once`);
      if (!urls[0].includes(`page=${wantPage}`))
        fail(`pagination more=${more} from page ${startPage}: ${urls[0]} want page=${wantPage}`);
      eq(renders[0], "loading", "loadPeople must repaint loading at start");
      eq(st2.state, "ready", "loadPeople must land ready");
      eq(st2.page, wantPage, "loadPeople must record fetched page");
    }
  }

  /* copyText behaviour */
  {
    const T = { copied: "COPIED", copyFail: "FAIL" };
    async function copyCase({ clipboard, secure, execOk }) {
      const seen = { written: null, taValue: null, toast: null, removed: false };
      const ta = { value: "", readOnly: false, style: {},
        select() {}, setSelectionRange() {}, remove() { seen.removed = true; } };
      const copyText = runFn(app, "copyText", {
        navigator: clipboard ? { clipboard: { writeText: async (v) => {
          seen.written = v; if (clipboard === "reject") throw new Error("no"); } } } : {},
        window: { isSecureContext: secure },
        document: { createElement: () => ta,
          body: { appendChild: () => { seen.taValue = ta.value; } },
          execCommand: () => execOk },
        toast: (m) => { seen.toast = m; }, T,
      });
      seen.ok = await copyText("CODE-1234", "OKMSG");
      seen.taFinal = ta.value;
      return seen;
    }
    let s = await copyCase({ clipboard: "ok", secure: true, execOk: false });
    eq(s.written, "CODE-1234", "copyText clipboard payload");
    eq(s.ok, true, "copyText clipboard ok"); eq(s.toast, "OKMSG", "copyText ok toast");
    s = await copyCase({ clipboard: "reject", secure: true, execOk: true });
    eq(s.taFinal, "CODE-1234", "copyText fallback payload");
    eq(s.ok, true, "copyText fallback ok"); eq(s.removed, true, "copyText fallback cleanup");
    s = await copyCase({ clipboard: null, secure: false, execOk: false });
    eq(s.ok, false, "copyText total failure must report false");
    eq(s.toast, "FAIL", "copyText failure toast must be honest");
  }

  /* device code: URL + copy sinks evaluated, not pinned */
  {
    const block = app.slice(app.indexOf("loginDeviceBox"),
      app.indexOf("const deadline", app.indexOf("loginDeviceBox")));
    const urlExpr = (block.match(/const deviceUrl = ([^;]+);/) || [])[1];
    if (!urlExpr) fail("deviceUrl assignment missing (fail closed)");
    const deviceUrl = new Function(`return (${urlExpr});`)();
    eq(deviceUrl, "https://github.com/login/device", "device code URL");
    const openArg = (block.match(/openExternal\(([^)]*)\)/) || [])[1];
    eq(new Function("deviceUrl", `return (${openArg});`)(deviceUrl),
      deviceUrl, "device openExternal must carry deviceUrl");
    const hrefExpr = (block.match(/href="\$\{([^}]*)\}"/) || [])[1];
    eq(new Function("deviceUrl", `return (${hrefExpr});`)(deviceUrl),
      deviceUrl, "device href must carry deviceUrl");
    const copyCall = [...block.matchAll(/copyText\(([^,]+),\s*([^)]+)\)/g)]
      .find((m) => m[2].includes("loginDeviceCopied"));
    if (!copyCall) fail("device copyText call missing");
    for (const code of ["ABCD-1234", "WXYZ-9876"]) {
      const got = new Function("d", "T", `return (${copyCall[1]});`)(
        { user_code: code }, { loginDeviceCopied: "MSG" });
      eq(got, code, "device copy must carry the real user_code");
    }
    eq(new Function("T", `return (${copyCall[2]});`)({ loginDeviceCopied: "MSG" }),
      "MSG", "device copy toast must be the bilingual string");
  }

  /* notification main click + A13 three-stage sequence with the
     REAL openSheet (P07: a stubbed openSheet that deletes the
     marker itself let a missing clear in app.js stay green).
     Stage 1 error sheet -> stage 2 retry reuses it -> real
     openSheet("OTHER") must clear the marker -> stage 3 retry
     opens a NEW sheet instead of painting over OTHER. */
  {
    async function notifCase({ pool = false } = {}) {
      const seen = { opened: [], details: 0, historyPush: 0 };
      const retryBtn = { handler: null,
        addEventListener: (ev, fn) => { retryBtn.handler = fn; } };
      const sheetBodyEl = { innerHTML: "", dataset: {}, childNodes: [],
        scrollTop: 0,
        insertAdjacentHTML: (pos, html) => { sheetBodyEl.innerHTML = html + sheetBodyEl.innerHTML; },
        querySelector: (sel) => sel.includes("notifDetailRetry") ? retryBtn : null };
      const sheetEl = { hidden: true, style: {},
        classList: { toggle() {}, add() {}, remove() {} },
        getAttribute: () => "", setAttribute() {}, contains: () => false };
      const renderNotifList = function () {}; renderNotifList._t = 7;
      const stubs = {
        validFullName: (x) => /^[\w.-]+\/[\w.-]+$/.test(x),
        safeHref: (u) => u,
        window: { open: (u) => seen.opened.push(u) },
        itemByFull: new Map(pool ? [["octocat/Hello-World",
          { full_name: "octocat/Hello-World" }]] : []),
        feedPool: null,
        borrowFromPool: (x) => x, normalizeRepo: (x) => x,
        renderDetail: () => { seen.details++;
          sheetBodyEl.innerHTML = "DETAIL"; delete sheetBodyEl.dataset.notifDetail; },
        notifBannerHTML: (it) => `BANNER:${it.title}`,
        loadingState: () => "LOADING", errorState: () => "ERROR",
        sheetBodyEl, sheetEl, renderNotifList,
        ghDirect: async () => { throw new Error("down"); },
        T: { loadFail: "fail", detailLabel: "detail" },
        bumpAuthIntent: () => {}, pauseVideosOutside: () => {},
        pauseVideosIn: () => {}, syncSheetLabel: () => {},
        setSheetFull: () => {}, syncSheetInert: () => {},
        syncCardInert: () => {}, focusSheet: () => {},
        backdropEl: { hidden: true, style: {} },
        history: { state: null,
          pushState: () => { seen.historyPush++; } },
        location: { href: "http://x/" },
        document: { activeElement: null, body: { classList: { add() {}, remove() {} }, style: { setProperty() {} } } },
        applySheetY: () => {}, sheetHeight: () => 400,
        springSheetTo: () => {},
        requestAnimationFrame: (fn) => fn(), routeDepth: 0,
      };
      const names = Object.keys(stubs);
      const factory = new Function(...names, `
        let sheetGen = 3, sheetOpen = false, sheetMode = "",
          sheetFull = false, sheetReopen = null, sheetState = "closed",
          sheetRestoring = false, sheetHist = false,
          sheetScrollGen = 0, sheetReturnFocus = null,
          sheetMarkerTraversing = false,
          sheetMarkerPendingClose = false; /* v305 marker race */
        const sheetStack = [];
        ${extractFn(app, "openSheet")}
        ${extractFn(app, "openNotifDetail")}
        return { openSheet, openNotifDetail,
          state: () => ({ sheetGen, sheetOpen, stack: sheetStack.length }) };`);
      const api = factory(...names.map((k) => stubs[k]));
      return { seen, sheetBodyEl, retryBtn, ...api };
    }
    const item = { id: 42, repo: "octocat/Hello-World", title: "hi",
      html_url: "https://github.com/octocat/Hello-World/issues/1" };
    /* stage 1: repo item, no pool: in-app sheet, never window.open */
    let c = await notifCase();
    await c.openNotifDetail(item, 7);
    eq(c.seen.opened.length, 0, "notif main click must not jump out");
    eq(c.state().sheetOpen, true, "notif main click must open in-app sheet");
    eq(c.sheetBodyEl.dataset.notifDetail, "42", "A13 marker set on error sheet");
    if (!c.retryBtn.handler) fail("notif error must wire retry");
    /* stage 2: retry on the SAME sheet reuses it (no stack level) */
    const gen1 = c.state().sheetGen;
    await c.retryBtn.handler();
    eq(c.state().sheetGen, gen1, "A13 retry on same sheet must reuse, not restack");
    eq(c.state().stack, 0, "A13 retry on same sheet must not push stack");
    /* real openSheet for another sheet clears the marker (P07) */
    c.openSheet("OTHER SHEET");
    eq(c.sheetBodyEl.dataset.notifDetail, undefined,
      "P07 openSheet must clear the notif marker");
    eq(c.state().stack, 1, "openSheet over open sheet pushes one level");
    /* stage 3: retry after takeover opens a NEW sheet */
    await c.openNotifDetail(item, 7, true);
    eq(c.state().stack, 2, "A13 retry on a different sheet must not paint over it");
    if (c.sheetBodyEl.innerHTML.includes("OTHER")) fail("A13 retry must replace content");
    eq(c.sheetBodyEl.dataset.notifDetail, "42", "A13 marker reset on new sheet");
    /* pool path: banner over detail, marker survives enrich redraw */
    c = await notifCase({ pool: true });
    await c.openNotifDetail(item, 7);
    eq(c.seen.details, 1, "notif pool item renders detail in-app");
    eq(c.sheetBodyEl.dataset.notifDetail, "42", "A13 marker set on pool detail");
    /* no-repo item falls back to external exactly once */
    c = await notifCase();
    await c.openNotifDetail({ id: 1, repo: "", title: "x",
      html_url: "https://github.com/notifications" }, 7);
    eq(c.seen.opened.join(","), "https://github.com/notifications",
      "notif no-repo fallback must open externally");
    eq(c.state().sheetOpen, false, "notif no-repo must not open a sheet");
  }

  /* lightbox index behaviour + gallery wiring dedup index */
  {
    function lightboxCase(srcs, start) {
      const seen = { html: "", scrollSets: [] };
      const track = { clientWidth: 300, _sl: 0, handler: null,
        addEventListener: (ev, fn) => { track.handler = fn; } };
      Object.defineProperty(track, "scrollLeft", {
        get: () => track._sl,
        set: (v) => { track._sl = v; seen.scrollSets.push(v); } });
      const count = { textContent: "" }, orig = { href: "" };
      const openLightbox = runFn(app, "openLightbox", {
        openSheet: (html) => { seen.html = html; },
        setSheetFull: () => {},
        sheetBodyEl: { querySelector: (sel) =>
          sel.includes("Track") ? track : sel.includes("Count") ? count : orig },
        esc: escId, mediaSrc: (s) => s, safeHref: (s) => s,
        T: { gallery: "G", lightboxCount: (i, n) => `${i}/${n}`,
             lightboxOriginal: "orig" },
        ICONS: { external: "E" },
        requestAnimationFrame: (fn) => fn(),
      });
      openLightbox(srcs, start);
      return { seen, track, count, orig };
    }
    let l = lightboxCase(["a.png", "b.png", "c.png"], 1);
    eq(l.track._sl, 300, "lightbox start=1 scrolls to second");
    eq(l.count.textContent, "2/3", "lightbox start=1 count");
    if (!l.seen.html.includes(">2/3<")) fail("lightbox initial html count must be 2/3");
    eq(l.orig.href, "b.png", "lightbox start=1 original");
    l = lightboxCase(["a.png", "b.png", "c.png"], 99);
    eq(l.track._sl, 600, "lightbox start=99 clamps to last");
    eq(l.count.textContent, "3/3", "lightbox clamp count");
    l = lightboxCase(["a.png", "b.png", "c.png"], -5);
    eq(l.track._sl, 0, "lightbox negative start clamps to first");
    eq(l.count.textContent, "1/3", "lightbox negative count");
    l = lightboxCase(["a.png", "b.png", "a.png"], 1);
    eq(l.count.textContent, "2/2", "lightbox dedupes srcs");
    l = lightboxCase(["a.png", "b.png", "c.png"], 0);
    l.track._sl = 450; l.track.handler();
    eq(l.count.textContent, "3/3", "lightbox scroll sync count");
    /* wireGalleryImages: clicked duplicate maps to dedup index */
    const badgeRe = eval((app.match(/const BADGE_SRC_RE = (\/.*\/i);/) || [])[1]);
    const mkImg = (src) => ({ src, currentSrc: src, dataset: {},
      closest: () => null, tabIndex: 0, setAttribute() {},
      handlers: {}, addEventListener(ev, fn) { this.handlers[ev] = fn; } });
    const imgs = [mkImg("a.png"), mkImg("b.png"), mkImg("a.png"),
      mkImg("https://img.shields.io/badge/x.svg")];
    let opened = null;
    const wire = runFn(app, "wireGalleryImages", {
      BADGE_SRC_RE: badgeRe, T: { gallery: "G" },
      openLightbox: (srcs, start) => { opened = { srcs, start }; },
    });
    wire({ querySelectorAll: () => imgs });
    imgs[2].handlers.click({ preventDefault() {} });
    eq(opened.start, 0, "gallery duplicate click must open dedup index");
    eq(opened.srcs.join(","), "a.png,b.png", "gallery srcs deduped, badge excluded");
    if (imgs[3].handlers.click) fail("badge image must not wire lightbox");
  }

  /* BADGE_SRC_RE corpus: services in, screenshots out */
  {
    const re = eval((app.match(/const BADGE_SRC_RE = (\/.*\/i);/) || [])[1]);
    if (!re) fail("BADGE_SRC_RE missing");
    const badges = [
      "https://img.shields.io/badge/build-passing-green.svg",
      "https://github.com/o/r/actions/workflows/ci.yml/badge.svg",
      "https://codecov.io/gh/o/r/branch/main/graph/badge.svg",
      "https://travis-ci.org/o/r.svg?branch=main",
      "https://circleci.com/gh/o/r/tree/main.svg?style=svg",
      "https://ci.appveyor.com/api/projects/status/abc?svg=true",
      "https://opencollective.com/proj/sponsors.svg",
      "https://api.star-history.com/svg?repos=o/r",
      "https://skillicons.dev/icons?i=js",
      "https://readme-typing-svg.demolab.com?lines=hi",
      "https://hits.seeyoufarm.com/api/count/incr/badge.svg?url=x",
      "https://visitor-badge.laobi.icu/badge?page_id=o.r",
      "https://wakatime.com/badge/github/o/r.svg",
      "https://discord.com/api/guilds/123/widget.png",
      "https://www.buymeacoffee.com/button-api/?slug=x",
      "https://colab.research.google.com/assets/colab-badge.svg",
      "https://vercel.com/button", "docs/badge.svg", "assets/badges-ci.png",
      "docs/deploy-to-netlify.svg", "assets/open-in-colab.svg",
      /* v291: platform button assets stay excluded… */
      "docs/deploy-to-vercel.png", "assets/deploy-on-heroku.svg",
      "docs/deploy-to-render.svg", "assets/open-in-kaggle.svg",
      "assets/open-in-vscode.png",
    ];
    for (const u of badges)
      if (!re.test(u)) fail("badge must be excluded: " + u);
    const shots = [
      "docs/badge-editor-screenshot.png", "images/contributor-guide.png",
      "assets/avatar-editor.png", "pixel-art-demo.png",
      "analytics-dashboard.png", "sponsor-page-screenshot.png",
      "tracking-map.png", "favicon-design.png", "my-badge-collection.jpg",
      "workflow-diagram.png", "discord-bot-screenshot.png",
      "patreon-clone-ui.png", "screenshots/codecov-report.png",
      "images/travis-scott-poster.jpg", "docs/visitor-guide.png",
      /* P08: githubusercontent-hosted screenshots are pictures,
         including badge-ish filenames that are screenshots OF
         badge/deploy UI, not badges themselves */
      "https://raw.githubusercontent.com/o/r/main/docs/screenshot.png",
      "https://raw.githubusercontent.com/o/r/main/screenshots/badge-editor.png",
      "https://user-images.githubusercontent.com/123456/7890abcdef-1234.png",
      "https://raw.githubusercontent.com/o/r/main/docs/deploy-button-screenshot.png",
      "https://raw.githubusercontent.com/o/r/main/docs/open-in-colab-screenshot.png",
      "https://raw.githubusercontent.com/o/r/main/docs/visitor-badge-screenshot.png",
      /* v291: …but a screenshot OF deploying to a platform is
         a picture — the platform segment between deploy-to
         and -screenshot used to defeat the exemption */
      "https://raw.githubusercontent.com/o/r/main/docs/deploy-to-netlify-screenshot.png",
      "docs/deploy-to-vercel-screenshot.png",
      "docs/deploy-on-heroku-demo.png",
      "assets/deploy-to-render-preview.png",
      "docs/deploy_to_railway_screenshot.png",
      "assets/open-in-kaggle-screenshot.png",
      "assets/open-in-vscode-editor.png",
      "docs/deploy-to-netlify-screenshot-v2.png",
      /* v292: plural + snapshot spellings are pictures too */
      "docs/deploy-to-netlify-screenshots.png",
      "docs/deploy-to-netlify-snapshot.png",
      "docs/deploy-to-vercel-snapshots.png",
      "assets/open-in-colab-screenshots.png",
      "docs/deploy-on-heroku-snapshots-v2.png",
      "assets/deploy-to-render-previews.png",
    ];
    for (const u of shots)
      if (re.test(u)) fail("screenshot must stay viewable: " + u);
  }

  /* Java: whitelist / shellEn / ignored-update truth tables */
  {
    const body = javaBody(main, "public void openExternal(final String url)");
    /* positive-if shape only; an inverted guard or other shape
       fails closed instead of being misread as the whitelist */
    if (!/if\s*\([\s\S]*?\)\s*\{\s*MainActivity\.this\.openExternal/.test(body))
      fail("whitelist shape unrecognised (fail closed)");
    const decls = [...body.matchAll(/(?:final\s+)?boolean\s+(\w+)\s*=\s*([^;]+);/g)]
      .map((m) => `let ${m[1]} = (${javaCondToJs(m[2])});`).join("\n");
    const wlCond = findIfCond(body, "getScheme");
    const whitelist = new Function("scheme", "host", "path",
      decls + `\nreturn !!(${javaCondToJs(wlCond)});`);
    const cases = [
      ["https", "github.com", "/login/device", true],
      ["http", "github.com", "/login/device", false],
      ["https", "evil.example", "/login/device", false],
      ["https", "github.com.evil.example", "/login/device", false],
      ["https", "github.com", "/login", false],
      ["https", "github.com", "/login/device/extra", false],
      [null, "github.com", "/login/device", false],
      ["https", null, "/login/device", false],
    ];
    for (const [scheme, host, path, want] of cases) {
      let got;
      try { got = whitelist(scheme, host, path); } catch { got = false; }
      eq(got, want, `whitelist ${scheme}://${host}${path}`);
    }
    const shellBody = javaBody(main, "private boolean shellEn()");
    const shellJs = shellBody
      .replace(/"([^"]*)"\.equals\(shellLang\)/g, 'shellLang === "$1"')
      .replace(/shellLang\.equals\("([^"]*)"\)/g, 'shellLang === "$1"')
      .replace(/"([^"]*)"\.equals\(getResources\(\)[\s\S]*?getLanguage\(\)\)/g,
        'systemLang === "$1"')
      .replace(/getResources\(\)[\s\S]*?getLanguage\(\)/g, "systemLang");
    const shellEn = new Function("shellLang", "systemLang", shellJs);
    for (const [lang, sys, want] of [["en", "zh", true], ["zh", "en", false],
        ["system", "en", true], ["system", "zh", false], ["system", "ja", false],
        [null, "en", true]])
      eq(shellEn(lang, sys), want, `shellEn lang=${lang} sys=${sys}`);
    const ignoreCond = findIfCond(update, "ignoredCode");
    for (const [manual, remote, ignored, want] of [
        [false, 58, 58, true], [true, 58, 58, false],
        [false, 59, 58, false], [false, 57, 58, false],
        [false, 58, 0, false]])
      eq(!!evalCond(ignoreCond, { manual, remote, ignored, local: 57 }), want,
        `ignored-update manual=${manual} remote=${remote} ignored=${ignored}`);
    const upCond = findIfCond(update, "localVersionCode");
    for (const [remote, local, want] of [[57, 57, true], [56, 57, true], [58, 57, false]])
      eq(!!evalCond(upCond, { manual: false, remote, ignored: 0, local }), want,
        `up-to-date remote=${remote} local=${local}`);
  }

  /* manifest deep-link pairs */
  {
    const pairs = [];
    for (const [, attrs, inner] of manifest.matchAll(
        /<intent-filter([^>]*)>([\s\S]*?)<\/intent-filter>/g)) {
      if (!inner.includes("android.intent.action.VIEW") ||
          !inner.includes("android.intent.category.BROWSABLE")) continue;
      const data = inner.match(/<data\s+([^/>]*)\/>/);
      if (!data) continue;
      const scheme = (data[1].match(/android:scheme="([^"]*)"/) || [])[1];
      const host = (data[1].match(/android:host="([^"]*)"/) || [])[1];
      pairs.push(`${scheme}://${host}|autoVerify=${/android:autoVerify="true"/.test(attrs)}`);
    }
    eq(pairs.sort().join(" "),
      "https://gitgit.pages.dev|autoVerify=true https://gitgit.songsong.win|autoVerify=true",
      "deep-link (scheme,host,autoVerify) set");
  }

  /* night splash reference chain */
  {
    const colorMap = (xml) => Object.fromEntries(
      [...xml.matchAll(/<color name="([^"]+)">([^<]+)<\/color>/g)]
        .map((m) => [m[1], m[2].trim()]));
    const night = colorMap(colorsNight), day = colorMap(colors);
    const resolve = (v) => {
      if (!v) return null;
      if (v.startsWith("@color/")) {
        const name = v.slice(7);
        return night[name] ?? day[name] ?? null;
      }
      if (v === "@drawable/splash") {
        const item = splash.match(/android:drawable="([^"]+)"/);
        return item ? resolve(item[1]) : null;
      }
      return v;
    };
    const theme = stylesNight.match(
      /<style name="AppTheme"[^>]*>([\s\S]*?)<\/style>/);
    if (!theme) fail("night AppTheme missing");
    const itemVal = (name) => (theme[1].match(new RegExp(
      `<item name="android:${name}">([^<]+)</item>`)) || [])[1];
    eq(resolve(itemVal("windowBackground"))?.toLowerCase(), "#010409",
      "night splash background must resolve to #010409");
    eq(resolve(itemVal("statusBarColor"))?.toLowerCase(), "#010409",
      "night status bar must resolve to #010409");
  }

  /* renderSettings EXECUTED (P01/P02/P03: cascade-only checks
     let a broken visible-set filter, owner gate or title map
     stay green). Fake settingsEl parses the real template's
     top-level titles/cards; visible set = not hidden. */
  {
    const sections = eval((app.match(/const SETTINGS_SECTIONS = (\[[^\]]*\]);/) || [])[1]);
    const ownerUid = Number((app.match(/const OWNER_UID = (\d+);/) || [])[1]);
    if (!sections || !ownerUid) fail("settings sections/owner missing (fail closed)");
    const auth = { state: "ready", user: { id: ownerUid, login: "octocat", avatar: "" } };
    const seen = { title: null, clicks: [] };
    const els = {};
    const mkEl = (sel) => els[sel] ??= { sel, value: "", dataset: {},
      style: {}, disabled: false, innerHTML: "", handler: null,
      addEventListener: (ev, fn) => { els[sel].handler = fn; },
      click: () => { seen.clicks.push(sel);
        return els[sel].handler?.({ currentTarget: els[sel] }); },
      setAttribute() {}, removeAttribute() {},
      querySelectorAll: () => [] };
    const settingsEl = { _html: "", children: [],
      set innerHTML(html) {
        this._html = html; this.children = [];
        const re = /<div class="page-shell-head">|<h3 class="settings-title"(?: data-sec="(\w+)")?>|<div class="settings-card[^"]*"(?: id="(\w+)")?(?: data-sec="(\w+)")?>/g;
        for (const m of html.matchAll(re)) {
          const kind = m[0].includes("page-shell-head") ? "head"
            : m[0].startsWith("<h3") ? "title" : "card";
          const sec = m[1] || m[3] || null;
          const classes = kind === "head" ? ["page-shell-head"]
            : kind === "title" ? ["settings-title"] : ["settings-card"];
          this.children.push({ kind, dataset: { sec }, hidden: false,
            classList: { contains: (c) => classes.includes(c) } });
        }
      },
      get innerHTML() { return this._html; },
      querySelectorAll: (sel) => sel.includes(".settings-wrap > *")
        ? settingsEl.children : [] };
    const T = new Proxy({ channels: {}, qrTitle: "QR_T",
      reviewTitle: "REVIEW_T", blockedManage: "BLOCKED_T",
      trSettings: "TR_T", settings: "SETTINGS_T" },
      { get: (o, k) => typeof k === "string" ? (k in o ? o[k] : k) : undefined });
    const stubs = {
      auth, OWNER_UID: ownerUid, T, LANG: "zh", LANG_PREF: "zh",
      currentView: "settings", settingsEl,
      captureFocus: () => null, restoreFocus: () => {},
      pageShell: ({ title }) => { seen.title = title;
        return `<div class="page-shell-head"><h2>${title}</h2></div>`; },
      themePref: () => "dark",
      trSettings: () => ({ auto: true, target: "zh", provider: "auto",
        customUrl: "", customModel: "", customKey: "" }),
      esc: escId, mediaSrc: (x) => x, qrBlock: () => "QRBLOCK",
      emptyState: (i, t) => "EMPTY:" + t,
      ICONS: new Proxy({}, { get: () => "I" }),
      CHANNEL_IDS: ["recommend"], CORE_CHANNEL_IDS: ["recommend"],
      visibleChannels: () => ["recommend"], recPrefs: {},
      blockedAuthors: new Set(), notInterested: new Set(), blockedKeywords: new Set(), addCappedSet: (set,v)=>{set.add(v);return[];},
      window: {}, applyQrSquircle: () => {}, wireSegmented: () => {},
      loadChangelog: () => {}, /* v298 changelog section loader */
      $: mkEl, localStorage: { setItem() {} }, location: { reload() {} },
      applyTheme: () => {}, goBackInApp: () => {}, savePending: () => {},
      openLoginSheet: () => {}, loadAuth: async () => {},
      store: { set() {}, getArray: () => [] },
      bumpTrEpoch: () => {}, markFeedDirty: () => {},
      customTranslate: async () => "ok", toast: () => {},
      renderChannels: () => {}, persistPrefs: () => {},
      langPref: {}, topicPref: {}, authorPref: {},
      fetchTimeout: async () => ({ json: async () => ({ held: [], held_total: 0 }) }),
      commentCountCache: {}, persistCommentCounts: () => {},
      paintCommentCounts: () => {}, openInstallSheet: () => {},
      apkDownloadHTML: () => "APKDOWNLOAD", /* v308 download entry */
      openGuide: () => {}, clearPending: () => {},
      followingSet: new Set(), repaintAuthControls: () => {},
      renderAuthBtn: () => {},
      document: { querySelectorAll: () => [] },
    };
    const names = Object.keys(stubs);
    const factory = new Function(...names, `
      let settingsSection = null, _trCache = null,
        authEpoch = 0, authFailAt = 0;
      const SETTINGS_SECTIONS = ${JSON.stringify(sections)};
      ${extractFn(app, "renderSettings")}
      return { renderSettings, getSection: () => settingsSection };`);
    const { renderSettings, getSection } = factory(...names.map((k) => stubs[k]));
    const visible = () => settingsEl.children.filter((c) => !c.hidden)
      .map((c) => c.kind === "head" ? "head" : `${c.kind}:${c.dataset.sec}`);
    const titles = { qr: "QR_T", review: "REVIEW_T",
      blocked: "BLOCKED_T", trTest: "TR_T" };
    /* P01+P03: each sub-page shows head + exactly its card,
       head title mapped from that section */
    for (const sec of ["qr", "blocked", "trTest", "review"]) {
      renderSettings(sec);
      eq(visible().join(","), `head,card:${sec}`,
        `P01 settings ${sec} visible set`);
      eq(seen.title, titles[sec], `P03 settings ${sec} title mapping`);
      eq(getSection(), sec, `settings ${sec} section retained`);
    }
    /* review card: action button (not title repeated) + empty
       queue in words after the auto-load lands */
    if (!settingsEl.innerHTML.includes('id="settingsReview">reviewLoad<'))
      fail("P2 review button must be the load action, not the title");
    await new Promise((r) => setTimeout(r, 0));
    if (!els["#reviewCard"].innerHTML.includes("reviewEmpty"))
      fail("P2 review empty queue must say so: " + els["#reviewCard"].innerHTML);
    /* full settings: everything visible, settings title */
    renderSettings(null);
    eq(seen.title, "SETTINGS_T", "P03 full settings title");
    if (settingsEl.children.some((c) => c.hidden))
      fail("P01 full settings must hide nothing");
    if (visible().length < 10) fail("P01 full settings visible set too small");
    /* P02 owner cold deep link: auth unknown keeps the section
       (head only, no card yet), owner landing opens review and
       auto-loads, non-owner landing falls back to full settings */
    auth.state = "loading"; auth.user = null;
    renderSettings("review");
    eq(getSection(), "review", "P02 cold review section kept while auth unknown");
    eq(seen.title, "REVIEW_T", "P02 cold review title while auth unknown");
    eq(visible().join(","), "head", "P02 cold review shows no card before auth");
    auth.state = "ready"; auth.user = { id: ownerUid, login: "octocat", avatar: "" };
    seen.clicks.length = 0;
    renderSettings("review");
    eq(visible().join(","), "head,card:review", "P02 owner landing opens review");
    if (!seen.clicks.includes("#settingsReview"))
      fail("P02 owner landing must auto-load the review queue");
    auth.user = { id: ownerUid + 1, login: "someone", avatar: "" };
    renderSettings("review");
    eq(seen.title, "SETTINGS_T", "P02 non-owner review falls back to full settings");
    if (visible().length < 10) fail("P02 non-owner must see full settings");
    if (visible().includes("card:review"))
      fail("P02 non-owner must never see the review card");
    /* unknown section is full settings, never a blank sub-page */
    auth.user = { id: ownerUid, login: "octocat", avatar: "" };
    renderSettings("nope");
    eq(getSection(), null, "unknown section resets to full settings");
    eq(seen.title, "SETTINGS_T", "unknown section title");
  }

  /* QR group-code copy derivation + expiry behaviour */
  {
    const expExpr = (app.match(/const QR_GROUP_EXPIRES = ([^;]+);/) || [])[1];
    const expires = new Function(`return (${expExpr});`)();
    eq(expires, Date.parse("2027-01-01T00:00:00+08:00"), "QR expiry instant");
    const qrValidSrc = [...app.matchAll(/qrValid: (\(d\) => `[^`]*`)/g)]
      .map((m) => eval(m[1]));
    eq(qrValidSrc.length, 2, "qrValid zh+en must exist");
    const lastDay = new Date(expires - 1);
    if (!qrValidSrc[0](lastDay).includes("12月31"))
      fail("qrValid zh must derive Dec 31: " + qrValidSrc[0](lastDay));
    if (!/Dec 31/.test(qrValidSrc[1](lastDay)))
      fail("qrValid en must derive Dec 31: " + qrValidSrc[1](lastDay));
    const T = { qrTitle: "T", qrSave: "S", qrDouyin: "D", qrWechatGroup: "W",
      qrPersonal: "P", qrExpired: "EXPIRED",
      qrValid: (d) => `VALID:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` };
    const qrAt = (now) => {
      const FakeDate = class extends Date {
        static now() { return now; }
      };
      return runFn(app, "qrBlock", { T, esc: escId,
        QR_GROUP_EXPIRES: expires, Date: FakeDate })(false);
    };
    const live = qrAt(expires - 86400000);
    eq((live.match(/VALID:2026-12-31/g) || []).length, 2,
      "both group codes must carry the derived validity label");
    if (live.includes("EXPIRED")) fail("live codes must not read expired");
    const dead = qrAt(expires + 86400000);
    eq((dead.match(/EXPIRED/g) || []).length, 2,
      "expired group codes must both read expired");
    if (!dead.includes("SongSong0A0")) fail("personal code must stay");
  }

  /* overview generator must not truncate silently (downgrade:
     fit itself is asserted inside the generator at build time) */
  {
    const code = overview.replace(/"""[\s\S]*?"""/g, "").split("\n")
      .filter((l) => !l.trim().startsWith("#")).join("\n");
    if (/\w+\[\s*:\s*\d+\s*\]/.test(code))
      fail("overview generator truncates wrapped lines silently (slice)");
    if (/\bdel\s+\w+\s*\[/.test(code))
      fail("P13 overview generator truncates via del");
    if (/\w+\s*\[[^\]]*:[^\]]*\]\s*=(?!=)/.test(code))
      fail("P13 overview generator truncates via slice assignment");
    if (!/raise|assert/.test(code))
      fail("overview generator must assert text fit at build time");
  }
}

export async function checkGithubV289Mutations(inp) {
  const cases = [
    /* dead-branch / swapped-state JS */
    ["back depth>1 dead for depth1", { app: inp.app.replace(
      "if (routeDepth > 0 && !(currentView",
      "if (routeDepth > 1 && !(currentView") }],
    ["back depth>=0 bounces deep link", { app: inp.app.replace(
      "if (routeDepth > 0 && !(currentView",
      "if (routeDepth >= 0 && !(currentView") }],
    ["back short-circuit false", { app: inp.app.replace(
      "if (routeDepth > 0 && !(currentView",
      "if (routeDepth > 0 && false && !(currentView") }],
    ["back desync heal removed", { app: inp.app.replace(
      'if (routeDepth > 0 && !(currentView !== "home" && location.pathname === "/"))',
      "if (routeDepth > 0)") }],
    ["B1 initial state ready", { app: inp.app.replace(
      'items: [], hasMore: false, state: "idle"',
      'items: [], hasMore: false, state: "ready"') }],
    ["B1 idle paints empty", { app: inp.app.replace(
      '(st.state === "loading" || st.state === "idle")',
      '(st.state === "loading")') }],
    ["pagination swapped", { app: inp.app.replace(
      "const page = more ? st.page + 1 : 1;",
      "const page = more ? 1 : st.page + 1;") }],
    ["loadPeople dead branch", { app: inp.app.replace(
      'if (st.state === "loading") return;',
      "if (true) return;") }],
    ["copyText writes empty", { app: inp.app.replace(
      "await navigator.clipboard.writeText(value);",
      'await navigator.clipboard.writeText("");') }],
    ["copyText fallback empty", { app: inp.app.replace(
      "ta.value = value;", 'ta.value = "";') }],
    ["copyText always success toast", { app: inp.app.replace(
      "if (!ok) toast(T.copyFail); else if (okMsg) toast(okMsg);",
      "toast(okMsg || T.copied);") }], /* v304 anchor follows no-toast copy */
    ["device url drift", { app: inp.app.replace(
      'const deviceUrl = "https://github.com/login/device";',
      'const deviceUrl = "https://github.com/login";') }],
    ["device open carries extra", { app: inp.app.replace(
      "window.GitgitAndroid.openExternal(deviceUrl)",
      'window.GitgitAndroid.openExternal(deviceUrl + "?x=1")') }],
    ["device href hardcoded evil", { app: inp.app.replace(
      'href="${deviceUrl}"', 'href="https://evil.example/login/device"') }],
    ["device copy wrong field", { app: inp.app.replace(
      "copyText(d.user_code, T.loginDeviceCopied)",
      "copyText(d.verification_uri, T.loginDeviceCopied)") }],
    ["notif main click jumps out", { app: inp.app.replace(
      "const pool = itemByFull.get(item.repo)",
      "window.open(item.html_url); const pool = itemByFull.get(item.repo)") }],
    ["A13 retry reuses any sheet", { app: inp.app.replace(
      "sheetBodyEl.dataset.notifDetail === notifKey", "true") }],
    ["A13 marker never set", { app: inp.app.replaceAll(
      "sheetBodyEl.dataset.notifDetail = notifKey;", "void notifKey;") }],
    ["P07 openSheet stops clearing marker", { app: inp.app.replace(
      "delete sheetBodyEl.dataset.notifDetail;", "void sheetBodyEl;") }],
    ["lightbox scroll off by one", { app: inp.app.replace(
      "track.scrollLeft = idx * track.clientWidth",
      "track.scrollLeft = (idx + 1) * track.clientWidth") }],
    ["lightbox clamp removed", { app: inp.app.replace(
      "const idx = Math.min(list.length - 1, Math.max(0, start));",
      "const idx = start;") }],
    ["lightbox count off by one", { app: inp.app.replace(
      "T.lightboxCount(idx + 1, list.length)",
      "T.lightboxCount(idx, list.length)") }],
    ["gallery raw index", { app: inp.app.replace(
      "srcs.indexOf(img.currentSrc || img.src)",
      "imgs.indexOf(img)") }],
    ["badge regex broad again", { app: inp.app.replace(
      /const BADGE_SRC_RE = \/.*\/i;/,
      "const BADGE_SRC_RE = /(badge|contrib|avatar|pixel|sponsor|analytics)/i;") }],
    ["qr validity hardcoded", { app: inp.app.replace(
      "const validLabel = T.qrValid(new Date(QR_GROUP_EXPIRES - 1));",
      'const validLabel = "12月31日前有效";') }],
    ["qr expiry year bumped", { app: inp.app.replace(
      'QR_GROUP_EXPIRES = Date.parse("2027-01-01',
      'QR_GROUP_EXPIRES = Date.parse("2028-01-01') }],
    ["qr expired condition swapped", { app: inp.app.replace(
      "const expired = Date.now() >= QR_GROUP_EXPIRES;",
      "const expired = Date.now() < QR_GROUP_EXPIRES;") }],
    /* cascade overrides (appended rules, however spelled) */
    ["settings hidden flex override", { css: inp.css +
      "\n.settings-wrap > .settings-card[hidden] { display: flex !important; }\n" }],
    ["settings hidden rule deleted", { css: inp.css.replace(
      ".settings-wrap > [hidden] { display: none !important; }", "") }],
    ["P01 visible-set filter inverted", { app: inp.app.replace(
      "if (el.dataset.sec !== sec) el.hidden = true;",
      "if (el.dataset.sec === sec) el.hidden = true;") }],
    ["P01 section title no longer hidden", { app: inp.app.replace(
      'else if (el.classList.contains("settings-title")) el.hidden = true;',
      "else if (false) el.hidden = true;") }],
    ["P02 owner gate inverted", { app: inp.app.replace(
      "auth.user?.id !== OWNER_UID", "auth.user?.id === OWNER_UID") }],
    ["P02 cold section dropped before auth", { app: inp.app.replace(
      'settingsSection === "review" && auth.state === "ready" &&',
      'settingsSection === "review" && auth.state !== "ready" &&') }],
    ["P03 review title mapped to qr", { app: inp.app.replace(
      ': sec === "review" ? T.reviewTitle', ': sec === "review" ? T.qrTitle') }],
    ["P01 trTest section unregistered", { app: inp.app.replace(
      'const SETTINGS_SECTIONS = ["qr", "review", "trTest", "blocked"];',
      'const SETTINGS_SECTIONS = ["qr", "review", "blocked"];') }],
    ["smart flex shrink override", { css: inp.css +
      "\n.card .info-slide > * { flex: 0 1 auto; }\n" }],
    ["copy chip accent override", { css: inp.css +
      "\n.install-cmd .copy-btn.install-copy { background: var(--accent); }\n" }],
    ["copy chip shrinks override", { css: inp.css +
      "\nbutton.copy-btn.install-copy { min-height: 36px; min-width: 36px; }\n" }],
    ["copy chip absolute override", { css: inp.css +
      "\n.install-cmd .copy-btn { position: absolute; }\n" }],
    ["chevron font shorthand override", { css: inp.css +
      "\n.menu-row .chev { font: 700 20px sans-serif; }\n" }],
    ["dots back to bottom override", { css: inp.css +
      "\n@container (max-height: 460px) { .media .carousel-dots { bottom: var(--sp-11); top: auto; } }\n" }],
    ["P05 dots bottom via inset shorthand", { css: inp.css +
      "\n@container (max-height: 460px) { .media .carousel-dots { inset: auto auto var(--sp-11) auto; } }\n" }],
    ["P05 dots top pushed to bottom edge", { css: inp.css +
      "\n@container (max-height: 460px) { .media .carousel-dots { top: calc(100% - var(--sp-20)); } }\n" }],
    ["topics nowrap override", { css: inp.css +
      "\n@container (max-height: 460px) { .card .info-slide.info-sparse .info-topics { flex-wrap: nowrap; } }\n" }],
    ["topics show at 300 override", { css: inp.css +
      "\n@container (max-height: 340px) { .info-slide.info-sparse:not(:has(.install-cmd)) .info-topics { display: flex; } }\n" }],
    /* Java semantic widening */
    ["whitelist true||", { main: inp.main.replace(
      'if ("https".equals(u.getScheme())',
      'if (true || "https".equals(u.getScheme()))') }],
    ["whitelist host prefix", { main: inp.main.replace(
      '"github.com".equals(u.getHost())',
      'u.getHost() != null && u.getHost().startsWith("github")') }],
    ["whitelist path prefix", { main: inp.main.replace(
      '"/login/device".equals(u.getPath())',
      'u.getPath() != null && u.getPath().startsWith("/login")') }],
    ["shellEn en branch flipped", { main: inp.main.replace(
      'if ("en".equals(shellLang)) return true;',
      'if ("en".equals(shellLang)) return false;') }],
    ["shellEn system always en", { main: inp.main.replace(
      'return "en".equals(getResources()',
      'return true || "en".equals(getResources()') }],
    ["ignored silences future", { update: inp.update.replace(
      "remote == ignoredCode(activity)", "ignoredCode(activity) != 0") }],
    ["ignored silences manual too", { update: inp.update.replace(
      "if (!manual && remote == ignoredCode(activity))",
      "if (remote == ignoredCode(activity))") }],
    ["up-to-date equal prompts", { update: inp.update.replace(
      "if (remote <= localVersionCode(activity))",
      "if (remote < localVersionCode(activity))") }],
    /* reference disconnects */
    ["deep link host swapped", { manifest: inp.manifest.replace(
      'android:host="gitgit.pages.dev"', 'android:host="evil.example"') }],
    ["deep link scheme http", { manifest: inp.manifest.replace(
      'android:scheme="https" android:host="gitgit.pages.dev"',
      'android:scheme="http" android:host="gitgit.pages.dev"') }],
    ["night splash drawable repointed", { splash: inp.splash.replace(
      "@color/splash_bg", "@color/ic_launcher_background") }],
    ["night window bg white", { stylesNight: inp.stylesNight.replace(
      '<item name="android:windowBackground">@drawable/splash</item>',
      '<item name="android:windowBackground">#FFFFFF</item>') }],
    ["overview truncates again", { overview: inp.overview.replace(
      "for i, ln in enumerate(result_lines):", "for i, ln in enumerate(result_lines[:2]):") }],
    ["P13 overview truncates via del", { overview: inp.overview.replace(
      "for i, ln in enumerate(result_lines):",
      "del result_lines[2:]\n        for i, ln in enumerate(result_lines):") }],
    ["P13 overview truncates via slice assignment", { overview: inp.overview.replace(
      "for i, ln in enumerate(result_lines):",
      "result_lines[2:] = []\n        for i, ln in enumerate(result_lines):") }],
    ["P08 badge screenshot names excluded again", { app: inp.app.replace(
      "(?![-_.](?:screenshots?|snapshots?|demos?|previews?|editors?))", "").replace(
      "(?:[-_](?!(?:screenshots?|snapshots?|demos?|previews?|editors?)(?:[-_.]|$))[a-z0-9]+)*",
      "[-_a-z]*") }],
    /* v291 probes: each stayed green under the v289/v290 guard */
    ["settings review hidden flex override", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="review"][hidden] { display: flex !important; }\n' }],
    ["settings blocked title hidden block override", { css: inp.css +
      '\n.settings-wrap > .settings-title[data-sec="blocked"][hidden] { display: block !important; }\n' }],
    ["settings trTest hidden flex override", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="trTest"][hidden] { display: flex !important; }\n' }],
    ["smart-meta nowrap at normal height", { css: inp.css +
      "\n.smart-meta { flex-wrap: nowrap; }\n" }],
    ["smart-meta span wraps mid-value", { css: inp.css +
      "\n.smart-meta span { white-space: normal; }\n" }],
    ["smart-meta landscape roomy nowrap again", { css: inp.css +
      "\n@container (max-height: 340px) and (min-width: 400px) { .info-slide:not(:has(.install-cmd)) .smart-meta { flex-wrap: nowrap; overflow: hidden; max-height: 23px; } }\n" }],
    ["dots transform dropped short tier", { css: inp.css +
      "\n@container (max-height: 460px) { .carousel-dots { transform: none; } }\n" }],
    ["dots transform shoved onto text", { css: inp.css +
      "\n@container (max-height: 460px) { .carousel-dots { transform: translate(-50%, 24px); } }\n" }],
    ["active dot scale ballooned", { css: inp.css +
      "\n.carousel-dots .dot.on { transform: scale(3); }\n" }],
    ["short slide dots clearance eaten by shorthand", { css: inp.css +
      "\n@container (max-height: 460px) { .info-slide { padding: var(--sp-8); } }\n" }],
    ["badge deploy-to-platform screenshot excluded again", { app: inp.app.replace(
      "(?:[-_](?!(?:screenshots?|snapshots?|demos?|previews?|editors?)(?:[-_.]|$))[a-z0-9]+)*",
      "[-_a-z]*") }],
    /* v292 probes: each stayed green under the v291 guard */
    ["settings visible review card opacity zero", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="review"] { opacity: 0; }\n' }],
    ["settings visible qr card visibility hidden", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="qr"] { visibility: hidden; }\n' }],
    ["smart-meta fixed height clips wrap", { css: inp.css +
      "\n.smart-meta { height: 22px; }\n" }],
    ["smart-meta overflow-y hidden", { css: inp.css +
      "\n.smart-meta { overflow-y: hidden; }\n" }],
    ["smart-meta clip-path inset", { css: inp.css +
      "\n.smart-meta { clip-path: inset(45% 0 0 0); }\n" }],
    ["smart-meta span wraps in one tier only", { css: inp.css +
      "\n@container (max-height: 340px) and (min-width: 400px) { .smart-meta span { white-space: normal; } }\n" }],
    ["smart-meta span wraps thin density only", { css: inp.css +
      "\n.info-slide.info-thin .smart-meta span { white-space: normal; }\n" }],
    ["dots margin shoves row", { css: inp.css +
      "\n@container (max-height: 460px) { .carousel-dots { margin-left: 120px; } }\n" }],
    ["dots translate property shoves row", { css: inp.css +
      "\n@container (max-height: 460px) { .carousel-dots { translate: 40px 24px; } }\n" }],
    ["dots scale property shrinks row", { css: inp.css +
      "\n.carousel-dots { scale: 0; }\n" }],
    ["active dot scale property balloons", { css: inp.css +
      "\n.carousel-dots .dot.on { scale: 3; }\n" }],
    ["badge plural snapshot exemption dropped", { app: inp.app.replace(
      "screenshots?|snapshots?|demos?|previews?|editors?",
      "screenshot|demo|preview|editor").replace(
      "screenshots?|snapshots?|demos?|previews?|editors?",
      "screenshot|demo|preview|editor") }],
    /* v293 probes: each stayed green under the v292 guard */
    ["settings visible review card transform offscreen", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="review"] { transform: translateX(110%); }\n' }],
    ["settings visible qr card scale property zero", { css: inp.css +
      '\n.settings-wrap > .settings-card[data-sec="qr"] { scale: 0; }\n' }],
    ["dots row opacity zero", { css: inp.css +
      "\n.carousel-dots { opacity: 0; }\n" }],
    ["active dot opacity zero", { css: inp.css +
      "\n.carousel-dots .dot.on { opacity: 0; }\n" }],
    ["smart-meta span font-size zero", { css: inp.css +
      "\n.smart-meta span { font-size: 0; }\n" }],
    ["smart-meta span font shorthand zero", { css: inp.css +
      "\n.smart-meta span { font: 0px/1 sans-serif; }\n" }],
    ["#17 card-inner flex none again in band", { css: inp.css +
      "\n@media (min-width: 700px) and (max-width: 1023px) and (orientation: portrait) { .card-inner { flex: none; } }\n" }],
    ["#17 card-inner min-height floor in band", { css: inp.css +
      "\n@media (min-width: 700px) and (max-width: 1023px) and (orientation: portrait) { .card-inner { min-height: 900px; } }\n" }],
  ];
  for (const [name, over] of cases) {
    for (const [k, v] of Object.entries(over))
      if (v === inp[k]) throw new Error("github-v289 mutation did not apply: " + name);
    let threw = false;
    try { await checkGithubV289({ ...inp, ...over }); } catch { threw = true; }
    if (!threw) throw new Error("github-v289 mutation stayed green: " + name);
  }
  /* equivalent rewrites must stay GREEN (behaviour, not literals) */
  const green = [
    ["back depth !== 0", { app: inp.app.replace(
      "if (routeDepth > 0 && !(currentView",
      "if (routeDepth !== 0 && !(currentView") }],
    ["device url concatenated", { app: inp.app.replace(
      'const deviceUrl = "https://github.com/login/device";',
      'const deviceUrl = "https://github.com" + "/login/device";') }],
    ["chevron equivalent shorthand", { css: inp.css +
      "\n.menu-row .chev { font: 600 17px/1.2 sans-serif; }\n" }],
    ["smart flex equivalent", { css: inp.css +
      "\n.info-slide > * { flex: 0 0 auto; }\n" }],
  ];
  for (const [name, over] of green) {
    for (const [k, v] of Object.entries(over))
      if (v === inp[k]) throw new Error("github-v289 green case did not apply: " + name);
    await checkGithubV289({ ...inp, ...over }); /* must not throw */
  }
  return cases.length;
}
