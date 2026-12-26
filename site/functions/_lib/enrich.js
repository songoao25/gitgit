/* gitgit shared enrichment: README -> hook sentence, demo media, install
   command, summary; repo scoring; channel tagging. Used by the gitgit-feed
   Worker (snapshot builder) and copied to Pages Functions for /api/repo. */

/* v198: \.svg must match before #fragment too (#gh-light-mode-only
   bypassed it, deep+light logo pair entered the carousel);
   tracking pixels / donation buttons are not project media. */
const BAD_MEDIA = /(shields\.io|badge|codecov|travis|circleci|appveyor|sponsor|opencollective|star-history|contrib|avatar|favicon|\.svg([?#]|$)|actions\/workflows|wakatime|hits\.|visitor|profile-counter|readme-typing|skillicons|devicon|deploy-on|open-btn|open-in|button|scarf\.sh|buymeacoffee|ko-fi|patreon|discord\.com\/api\/guilds|pixel|tracking|analytics)/i;

/* v183: encode each path segment separately — a branch like
   "feature/x" or "fix #1" must stay one logical ref in the raw URL
   (segment-wise %XX), not break into extra path parts / a fragment. */
export function encodePathSegments(path) {
  return String(path || "").split("/").filter(Boolean)
    .map((s) => encodeURIComponent(s)).join("/");
}
export function rawRepoUrl(fullName, branch, path) {
  return `https://raw.githubusercontent.com/${encodePathSegments(fullName)}/` +
    `${encodePathSegments(branch || "main")}/${encodePathSegments(path)}`;
}
function resolveMedia(url, fullName, branch) {
  if (!url) return null;
  url = url.trim().replace(/^<|>$/g, "").split(/\s+/)[0];
  if (!url || url.startsWith("data:")) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith("//")) {
    /* v192 same host gate as news cleanNewsImg: README media is
       handed to every visitor's browser; private/credential/
       odd-port/IP-literal hosts are dropped, not rendered. */
    let u;
    try { u = new URL(url.startsWith("//") ? "https:" + url : url); }
    catch { return null; }
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (u.protocol !== "https:" || u.username || u.password ||
        (u.port && u.port !== "443") || !host.includes(".") ||
        host === "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal") ||
        host === "metadata.google.internal" ||
        host === "songsong.win" || host.endsWith(".songsong.win") || /* v200 own domains, same as news gate */
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":"))
      return null;
    return u.href;
  }
  // relative to repo root README
  const clean = url.replace(/^\.\//, "").replace(/^\//, "");
  const parts = [];
  for (const p of clean.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  /* keep query/fragment suffixes on the file part intact-ish: only
     the repo/branch segments are re-encoded here, file segments keep
     their original spelling (already-encoded %XX must not double). */
  return `https://raw.githubusercontent.com/${encodePathSegments(fullName)}/` +
    `${encodePathSegments(branch || "main")}/${parts.join("/")}`;
}

/* Mine ALL valuable README media, ranked: demo video > demo GIF >
   big screenshot > architecture diagram > other image. Badges, logos,
   sponsor walls, avatars and tiny icons are filtered out. Each entry:
   {t: "video"|"gif"|"img", u: url, k, w?, h?} where k is honest:
   "demo" only on explicit demo evidence, "shot" only on explicit
   screenshot evidence, "arch" diagram, otherwise "image" （配图） —
   never default-label an illustration a screenshot. */
export function mediaKind(hint) {
  const h = String(hint || "").toLowerCase();
  if (/(architecture|diagram|flowchart|pipeline|system[-_ ]?design|架构|流程图|原理图)/.test(h)) return "arch";
  if (/(^|[\/_.\- ])(demo|preview|showcase|walkthrough)([\/_.\- ]|$)|in action|录屏|演示|效果图|实机/.test(h)) return "demo";
  if (/(screenshot|screen[-_ ]?shot|screen[-_ ]?capture|screenshots|界面截图|应用截图|软件截图|(^|[\/_.\- ])screenshots?([\/_.\- ]|$)|(^|[\/_.\- ])(ui|dashboard)([\/_.\- ]|$)|界面|截图)/.test(h)) return "shot";
  return "image";
}
const LOGO_MEDIA = /(^|[\/_-])(logo|icon|favicon|avatar|banner|header|cover|og[-_]?image|social[-_]?preview)([\/_.-]|$)/i;
export function extractMediaList(md, fullName, branch) {
  /* v183: collect in DOCUMENT order (pos = match index), filter
     first, cap last. The old per-type caps (40 md images, then refs,
     then html...) let a badge wall at the top exhaust the budget
     before a demo video further down was even seen, and "earlier"
     meant per-type order, not where it sits in the README.
     srcKind records the embedding context: an extension-less
     user-attachments URL is a video in <video>, an image in <img>,
     and unknowable as a bare link (must not default to img). */
  const found = []; // {url, alt, w, h, pos, srcKind}
  let m;
  const mdImg = /!\[([^\]]*)\]\(([^)\s]+(?:\([^)]*\))?[^)\s]*)(?:\s+"[^"]*")?\)/g; /* v181 paren URLs */
  while ((m = mdImg.exec(md)))
    found.push({ url: m[2], alt: m[1] || "", pos: m.index, srcKind: "img" });
  /* v181 reference-style images ![alt][ref] + [ref]: url */
  const refs = {};
  for (const rm of md.matchAll(/^\s*\[([^\]]+)\]:\s*(\S+)/gm)) refs[rm[1].toLowerCase()] = rm[2];
  const refImg = /!\[([^\]]*)\]\[([^\]]+)\]/g;
  while ((m = refImg.exec(md))) {
    const u = refs[m[2].toLowerCase()];
    if (u) found.push({ url: u, alt: m[1] || "", pos: m.index, srcKind: "img" });
  }
  const htmlImg = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((m = htmlImg.exec(md))) {
    const tag = m[0];
    const w = tag.match(/width=["']?(\d+)(%?)/i);
    const h = tag.match(/height=["']?(\d+)(%?)/i);
    const wPct = w && w[2] === "%", hPct = h && h[2] === "%"; /* v181 width=100% is not 100px */
    const alt = tag.match(/alt=["']([^"']*)["']/i);
    if (w && !wPct && parseInt(w[1], 10) < 240) continue;
    if (h && !hPct && parseInt(h[1], 10) <= 80) continue;
    found.push({ url: m[1], alt: alt?.[1] || "", w: w && !wPct ? +w[1] : null,
      h: h && !hPct ? +h[1] : null, pos: m.index, srcKind: "img" });
  }
  const htmlVideo = /<(?:video|source)[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((m = htmlVideo.exec(md)))
    found.push({ url: m[1], alt: "", pos: m.index, srcKind: "video" });
  /* bare links: video extensions, plus extension-less
     user-attachments assets (GitHub's uploaded-video URLs) — the
     latter stay srcKind "link" so they are not misread as images */
  const mdVideo = /\[[^\]]*\]\(([^)\s]+(?:\.(?:mp4|webm|mov)(?:\?[^)\s]*)?|user-attachments\/assets\/[0-9a-f-]{36}))\)/gi;
  while ((m = mdVideo.exec(md)))
    found.push({ url: m[1], alt: "", pos: m.index, srcKind: "link" });
  found.sort((a, b) => a.pos - b.pos);
  found.forEach((c, i) => { c.rank = i; });

  const seen = new Set();
  const scored = [];
  for (const c of found) {
    const u = resolveMedia(c.url, fullName, branch);
    if (!u || seen.has(u) || BAD_MEDIA.test(u)) continue;
    const extVideo = /\.(mp4|webm|mov)(\?|$)/i.test(u);
    const isGif = /\.gif(\?|$)/i.test(u) && c.srcKind !== "video";
    /* v183 context decides extension-less assets: <video>/bare-link
       user-attachments = video, <img>/md-image = image; a bare
       githubusercontent URL with no extension and no img context
       is unknown and dropped, never guessed as an image. */
    const isVideo = extVideo || c.srcKind === "video" ||
      (c.srcKind === "link" && /user-attachments\/assets\//i.test(u));
    const isImg = !isVideo && !isGif &&
      (/\.(png|jpe?g|webp|avif)(\?|$)/i.test(u) ||
        (c.srcKind === "img" && /user-attachments|githubusercontent/i.test(u)));
    if (!isVideo && !isGif && !isImg) continue;
    const hint = `${c.alt} ${u}`.toLowerCase();
    const kind = mediaKind(hint);
    const isDemo = kind === "demo", isShot = kind === "shot", isArch = kind === "arch";
    if (!isVideo && LOGO_MEDIA.test(u)) continue; /* v198 logo is logo even when alt says screenshot */
    if (c.w && c.h && (c.w / c.h > 4 || c.w / c.h < 0.25)) continue; // banner strip
    /* v183 gif gate: a small/unknown gif (spinner, reaction, badge
       animation) must not outrank a real screenshot. Explicit demo/
       shot gifs and large gifs keep the high tier; the rest need
       demo/shot evidence or width >= 480 to enter at all when the
       README also offers stills — handled by demotion below. */
    if (isGif && c.w && c.w < 240) continue;
    seen.add(u);
    let score = isVideo ? 100
      : isGif ? (isDemo || isShot || (c.w && c.w >= 480) ? 90 : 58)
      : 50;
    if (isDemo) score += 30;
    if (isShot) score += 22;
    if (isArch) score += 8;
    if (c.w && c.w >= 800) score += 10;
    else if (c.w && c.w >= 480) score += 5;
    score += Math.max(0, 12 - c.rank); // earlier in README = more central
    scored.push({
      t: isVideo ? "video" : isGif ? "gif" : "img",
      u, k: kind,
      ...(c.w ? { w: c.w } : {}), ...(c.h ? { h: c.h } : {}),
      _s: score, _p: c.pos,
    });
  }
  scored.sort((a, b) => b._s - a._s || a._p - b._p);
  return scored.slice(0, 8).map(({ _s, _p, ...rest }) => rest); /* cap after filtering */
}
export function extractMedia(md, fullName, branch) {
  const list = extractMediaList(md, fullName, branch);
  return list.length ? list[0].u : null;
}

/* v174 entity system: ONE map, identical in app.js / enrich.js /
   news.js — typographic quotes/dashes, currency, symbols, Greek.
   Missing rsquo/ldquo etc. leaked raw "&rsquo;" into hooks/news. */
const ENT_MAP = { nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", bull: "•", middot: "·",
  rarr: "→", larr: "←", hellip: "…", mdash: "—", ndash: "–", copy: "©", reg: "®",
  trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷", check: "✓", cross: "✗",
  star: "★", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", sbquo: "‚", bdquo: "„",
  prime: "′", dagger: "†", permil: "‰", lsaquo: "‹", rsaquo: "›", euro: "€",
  pound: "£", yen: "¥", cent: "¢", curren: "¤", sect: "§", para: "¶", micro: "µ",
  sup1: "¹", sup2: "²", sup3: "³", frac12: "½", frac14: "¼", frac34: "¾",
  iexcl: "¡", iquest: "¿", szlig: "ß", agrave: "à", aacute: "á", acirc: "â",
  atilde: "ã", auml: "ä", aring: "å", aelig: "æ", ccedil: "ç", egrave: "è",
  eacute: "é", ecirc: "ê", euml: "ë", igrave: "ì", iacute: "í", icirc: "î",
  iuml: "ï", ntilde: "ñ", ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ",
  ouml: "ö", oslash: "ø", ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü",
  yacute: "ý", yuml: "ÿ", alpha: "α", beta: "β", gamma: "γ", delta: "δ",
  epsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  tau: "τ", upsilon: "υ", phi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  infin: "∞", ne: "≠", le: "≤", ge: "≥", approx: "≈", equiv: "≡", minus: "−",
  lowast: "∗", radic: "√", prop: "∝", part: "∂", int: "∫", sum: "∑", prod: "∏",
  tab: "\t", newline: "\n" };
const safeCodePoint = (n) =>
  Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
export function decodeEnt(t) {
  let s = String(t || "");
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/&#x([0-9a-f]+);/gi, (_, h) => safeCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => safeCodePoint(+d))
      .replace(/&([a-z]+);/gi, (m, n) => ENT_MAP[n.toLowerCase()] ?? m);
    if (next === s) break;
    s = next;
  }
  return s;
}
function cleanInline(s) {
  return decodeEnt(s)
    .split(/\r?\n/).map((l) => l.replace(/^\s*(?:>\s?)+/, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s*/, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
      .replace(/^\s*#{1,6}\s+/, "")).join(" ")
    .replace(/(^|\s)(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s+/g, "$1")
    .replace(/\\?\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/gi, " ") /* v228 alert chrome never summary copy */
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*`~>#]/g, "")
    .replace(/(^|\s)_+([^_]+)_+(?=\s|$)/g, "$1$2") /* v181 keep snake_case */
    .replace(/\s+/g, " ")
    .trim();
}

const LICENSE_RE = /(SPDX-License-Identifier|Licensed under the|Apache License|MIT License|GNU (General|Affero|Lesser) Public License|Permission is hereby granted|Copyright \(c\)|All rights reserved|Redistribution and use)/i;
/* v265 README chrome never summary: translation notes (book-to-skill
   summary_zh led with 翻译说明/以英文 README 为准/同步于 commit),
   sponsor/contributing/install paragraphs. Sentence-level strip so
   one chrome sentence cannot poison a real paragraph. */
const PARA_JUNK_RE = /(翻译说明|以(英文|英语|原文)[^。]{0,12}为准|本翻译|翻译(可能)?落后|与(英文|原文)版同步|查看差异|同步于\s*commit|translation note|english (readme|version)[^.]{0,30}(authoritative|prevails|source of truth)|this translation (may|might)|synced (with|to)[^.]{0,30}commit|sponsors?|sponsorship|donat(e|ion)|buy me a coffee|patreon|ko-?fi|赞助|捐赠|打赏|爱发电|contributing|code of conduct|pull request|贡献(指南|政策)|行为准则)/i;
export function stripJunkSentences(t) {
  const sents = String(t || "").match(/[^.!?。！？]+[.!?。！？]?/g) || [];
  if (sents.length < 2) return PARA_JUNK_RE.test(t) ? "" : t;
  return sents.filter((s) => !PARA_JUNK_RE.test(s)).join("").trim();
}
export function extractParagraphs(md) {
  md = md.replace(/<!--[\s\S]*?-->/g, "\n\n");
  const noCode = md.replace(/```[\s\S]*?```/g, "\n\n").replace(/~~~[\s\S]*?~~~/g, "\n\n");
  const paras = [];
  for (const raw of noCode.split(/\n\s*\n/)) {
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every((l) => l.startsWith("#") || l.startsWith("|") || l.startsWith("---") || l.startsWith("[!"))) continue;
    if (lines[0].startsWith("#")) lines.shift();
    const text = stripJunkSentences(cleanInline(lines.join(" ")));
    if (text.length < 40) continue;
    if (LICENSE_RE.test(text)) continue; // license/comment headers never shown
    if (/^(table of contents|contents|license|contributing|installation|usage|features|about|overview|screenshot|demo)$/i.test(text)) continue;
    if ((text.match(/https?:\/\//g) || []).length > 2) continue;
    if ((text.match(/[·|•]/g) || []).length >= 4) continue; // nav / language-switcher rows
    if ((text.match(/[\u{1F1E6}-\u{1F1FF}]/gu) || []).length >= 4) continue; // flag-emoji language rows
    paras.push(text);
    if (paras.length >= 4) break;
  }
  return paras;
}

function truncateSentence(s, max) {
  if (!s) return null;
  s = s.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("。"), cut.lastIndexOf("! "), cut.lastIndexOf("！"));
  if (end > 50) return cut.slice(0, end + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp > 50 ? cut.slice(0, sp) : cut).trim() + "…";
}

const INSTALL_RE = /^(npm|pnpm|yarn|bun|deno|pip|pipx|uv|poetry|brew|cargo|go|docker|podman|git|curl|wget|gem|composer|apt|apt-get|pacman|nix|helm|kubectl|npx|bunx|uvx|rye|conda|mamba|dotnet|mvn|gradle)\b/i;

/* v183 install safety/quality gate: never surface a pipe-to-shell
   one-liner (curl|sh, wget|bash, incl. via sudo), a sudo command,
   or a template placeholder (<pkg>, YOUR_TOKEN, xxx, example.com)
   as the copy-paste install command — skip to the next candidate. */
const UNSAFE_INSTALL = /(\|\s*(sudo\s+)?(ba|z|fi)?sh\b|\|\s*(sudo|python3?|perl|ruby|node|php)\b|^\s*sudo\b|\bsudo\s+(apt|apt-get|pacman|dnf|yum|brew|npm|pip|docker|systemctl|rm|chmod|chown)\b|--privileged\b|-v\s+\/:\/)/i; /* v211 pipe-to-interpreter + privileged mount */
const PLACEHOLDER_INSTALL = /(<[^>\s]+>|\byour[-_ ]|\bYOUR[_-]|XXX+|\btodo\b|example\.(com|org)|\.\.\.|placeholder|\$\{[A-Z_]+\}|\busername\b|\bowner\/repo\b)/i;
export function isSafeInstall(line) {
  return !!line && !UNSAFE_INSTALL.test(line) && !PLACEHOLDER_INSTALL.test(line);
}
export function extractInstall(md) {
  const blocks = [...md.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  let fallback = null;
  for (const block of blocks) {
    for (let line of block.split("\n")) {
      line = line.trim().replace(/^\$\s*/, "");
      if (!line || line.startsWith("#") || line.length > 140) continue;
      if (!isSafeInstall(line)) continue;
      if (INSTALL_RE.test(line) || /^(curl|wget)\b/i.test(line)) {
        if (/\b(install|add|clone|run|get|create|init|up|pull)\b/i.test(line)) return line;
        if (!fallback) fallback = line;
      }
    }
  }
  return fallback;
}

/* Smart hook: pick the sentence that says what it does for whom —
   functional verbs + audience nouns, human length, no bragging/dates. */
export function smartHook(paras, description) {
  const brag = /(trending|#1\b|number one|star(s|red)? (this|us)|join (our|the) (discord|community)|sponsor|donat|🏆|🥇)/i;
  const fn = /\b(build|create|manage|track|search|chat|generate|convert|monitor|deploy|host|sync|edit|write|run|automate|download|play|watch|listen|read|learn|self-host|open[- ]source|alternative|framework|tool|app|platform|engine|library|client|server|dashboard|assistant|agent)\b/i;
  const who = /\b(for|developers?|teams?|users?|creators?|students?|anyone|everyone|your|you)\b/i;
  const cands = [];
  const push = (s, base) => {
    for (const sent of String(s || "").match(/[^.!?。！？]+[.!?。！？]?/g) || []) {
      const t = sent.trim();
      if (t.length < 24 || t.length > 150 || brag.test(t)) continue;
      if ((t.match(/https?:\/\//g) || []).length) continue;
      let score = base;
      if (fn.test(t)) score += 18;
      if (who.test(t)) score += 8;
      if (t.length >= 40 && t.length <= 110) score += 10;
      if (/^(welcome|introduction|about|overview|features?|getting started)\b/i.test(t)) score -= 20;
      cands.push({ t, score });
    }
  };
  push(description, 14);
  paras.forEach((p, i) => push(p, 12 - i * 3));
  cands.sort((a, b) => b.score - a.score);
  return cands.length ? truncateSentence(cands[0].t, 112) : null;
}

export function parseReadme(md, fullName, branch, description) {
  if (!md) return { hook: null, summary: null, media: null, media_list: [], install: null };
  const paras = extractParagraphs(md);
  const mediaList = extractMediaList(md, fullName, branch);
  return {
    hook: smartHook(paras, description) || truncateSentence(paras[0] || null, 112),
    summary: paras.slice(0, 3).map((p) => truncateSentence(p, 420)).filter(Boolean).join("\n\n") || null,
    media: mediaList.length ? mediaList[0].u : null,
    media_list: mediaList,
    install: extractInstall(md),
  };
}

export function cleanDescription(desc) {
  if (!desc) return null;
  const s = cleanInline(desc);
  return s.length >= 12 ? truncateSentence(s, 150) : (s || null);
}

export function scoreRepo(item, now = Date.now()) {
  const ageDays = Math.max(1, (now - Date.parse(item.created_at || now)) / 86400000);
  const pushedDays = Math.max(0, (now - Date.parse(item.pushed_at || now)) / 86400000);
  const velocity = item.stars / ageDays;
  let s = 0;
  s += Math.log10(item.stars + 1) * 18;
  s += Math.min(30, Math.log10(velocity + 1) * 14);
  s += pushedDays < 2 ? 14 : pushedDays < 7 ? 10 : pushedDays < 30 ? 6 : pushedDays < 90 ? 2 : -6;
  s += Math.min(0.3, item.stars ? item.forks / item.stars : 0) * 20;
  const ml = item.media_list || [];
  if (ml.length) s += ml[0].t === "video" ? 16 : ml[0].t === "gif" ? 14 : 10;
  else if (item.media) s += /\.gif(\?|$)/i.test(item.media) ? 14 : 10;
  s += Math.min(6, Math.max(0, ml.length - 1) * 2); // richer gallery ranks up
  if (item.description) s += 5;
  if (item.license) s += 4;
  s += Math.min(5, (item.topics || []).length);
  return Math.round(s * 10) / 10;
}

const AI_TOPICS = new Set(["ai", "llm", "llms", "machine-learning", "deep-learning", "artificial-intelligence", "ai-agent", "ai-agents", "agents", "chatgpt", "openai", "generative-ai", "nlp", "computer-vision", "stable-diffusion", "rag", "mcp", "ollama", "transformers", "neural-network"]);
const SELFHOST_TOPICS = new Set(["self-hosted", "selfhosted", "homelab", "docker", "home-server", "self-hosting", "nas", "media-server"]);
const TOOL_TOPICS = new Set(["developer-tools", "devtools", "cli", "command-line", "terminal", "productivity", "tool", "tools", "devops", "editor", "ide", "git", "automation", "workflow"]);
const FUN_TOPICS = new Set(["game", "games", "gaming", "fun", "creative-coding", "generative-art", "music", "retro", "emulator", "minecraft", "animation", "visualization"]);

export function channelTags(item) {
  const topics = new Set((Array.isArray(item.topics_all) ? item.topics_all : Array.isArray(item.topics) ? item.topics : [])
    .filter((t) => typeof t === "string").map((t) => t.toLowerCase())); /* v181+v189 shape */
  /* v179: tags are RECOMPUTED, not accumulated. Seeding from the old
     channel list made today/new/language/topic tags sticky forever —
     a repo tagged today stayed "today" for its whole pool life.
     Only recommend is seeded; everything else derives from current
     topics/language/dates, so expiry happens by construction. */
  const tags = new Set(["recommend"]);
  const has = (set) => [...topics].some((t) => set.has(t));
  if (has(AI_TOPICS)) tags.add("ai");
  if (has(SELFHOST_TOPICS)) tags.add("selfhosted");
  if (has(TOOL_TOPICS)) tags.add("tools");
  if (has(FUN_TOPICS)) tags.add("fun");
  const now = Date.now();
  const ageDays = (now - Date.parse(item.created_at || now)) / 86400000;
  const pushedDays = (now - Date.parse(item.pushed_at || item.created_at || now)) / 86400000;
  if (ageDays <= 30) tags.add("new");
  /* today = the two build queries' eligibility, recomputed per build */
  if ((pushedDays <= 7 && (item.stars || 0) > 200 && ageDays <= 365) ||
      (ageDays <= 30 && (item.stars || 0) > 50)) tags.add("today");
  if (item.language) tags.add(item.language.toLowerCase());
  return [...tags];
}

/* v200 ONE homepage/avatar/url gate for live, following, profile
   and the static pool: upstream homepage is author-controlled and
   used to pass through raw (javascript:/data:/credential URLs in
   the API contract; only the client's safeHref stood in the way).
   Bare domains get https; credentials/control chars/oversize and
   non-http(s) schemes are null. */
export function safeHomepage(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s || s.length > 2048 || /[\u0000-\u0020\u007f]/.test(s)) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s
    : /^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith("//") ? null
    : "https://" + s;
  if (!withScheme) return null;
  let u;
  try { u = new URL(withScheme); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password ||
      (u.port && u.port !== "443") || host === "songsong.win" ||
      host.endsWith(".songsong.win") || /* v211 align safeAvatar gate */
      !host.includes(".") || host === "localhost" ||
      host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.includes(":") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
  return u.href;
}
export function safeAvatar(raw, login) {
  const fallback = `https://github.com/${login}.png?size=80`;
  if (typeof raw !== "string" || raw.length > 2048) return fallback;
  let u;
  try { u = new URL(raw); } catch { return fallback; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.username || u.password ||
      (u.port && u.port !== "443") || !host.includes(".") ||
      host === "localhost" || host.endsWith(".local") ||
      host.endsWith(".internal") || host === "songsong.win" ||
      host.endsWith(".songsong.win") || host.includes(":") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return fallback;
  return u.href;
}

export function normalizeRepo(r, sourceChannel) {
  const owner = r.owner?.login || r.full_name.split("/")[0];
  return {
    id: r.id || null, /* v181 rename dedupe key */
    full_name: r.full_name,
    name: r.name,
    owner,
    avatar: safeAvatar(r.owner?.avatar_url, owner),
    description: r.description || null,
    stars: r.stargazers_count ?? r.stars ?? 0,
    forks: r.forks_count ?? r.forks ?? 0,
    language: r.language || null,
    topics: r.topics || [],
    license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : null,
    created_at: r.created_at || null,
    pushed_at: r.pushed_at || null,
    default_branch: r.default_branch || "main",
    url: `https://github.com/${r.full_name}`, /* v200 derived, never upstream-supplied */
    homepage: safeHomepage(r.homepage),
    channels: sourceChannel ? [sourceChannel] : [],
    hook: null, media: null, install: null, summary: null,
    enriched_at: null, score: 0,
  };
}

// Discovery content can leave the signed-in view. Require affirmative visibility.
export function isPublicRepository(repo) {
  return repo?.private === false &&
    (repo.visibility === undefined || repo.visibility === "public");
}
