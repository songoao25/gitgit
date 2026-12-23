/* AI/tech news from high-quality public RSS sources, edge-cached
   30 minutes. No API key, no quota: public feeds only, fetched at
   most a few times per hour thanks to s-maxage. */
import { json, strictQuery, makeDeadline, HANDLER_BUDGET_MS, chargeIp, rateLimitedResponse } from "../_lib/session.js";
import { filterSensitiveNews, sensitiveLevel } from "../_lib/sensitive.js";

const FEEDS = [
  { source: "Hacker News", url: "https://hnrss.org/frontpage?points=100", filter: true },
  { source: "The Verge AI", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { source: "TechCrunch AI", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { source: "OpenAI", url: "https://openai.com/news/rss.xml" },
  { source: "Hugging Face", url: "https://huggingface.co/blog/feed.xml" },
  { source: "GitHub Blog", url: "https://github.blog/feed/" },
  { source: "arXiv cs.AI", url: "https://rss.arxiv.org/rss/cs.AI" },
];
const TECH_RE = /\b(ai|llm|gpt|claude|gemini|model|agent|openai|anthropic|google|meta|microsoft|apple|nvidia|chip|gpu|robot|software|developer|programming|open.?source|github|startup|tech|computer|data|security|cloud|app)\b/i;

const codePoint = (n) =>
  Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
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
function decode(s) {
  /* v174: same entity system as app.js/enrich.js — hex + full named
     map + double-encoded loop. Old news-only decoder had no hex and
     almost no named entities, so RSS titles/summaries could leak
     raw "&#x2019;" / "&rsquo;", and decode order double-decoded
     "&amp;#39;" while leaving "&amp;lt;" half-decoded. */
  /* v177 linear CDATA unwrap (lazy regex was quadratic on many
     unclosed CDATA opens in attacker-controlled feeds/articles) */
  let t = String(s || "");
  if (t.includes("<![CDATA[")) {
    let out = "", pos = 0;
    while (pos < t.length) {
      const a = t.indexOf("<![CDATA[", pos);
      if (a < 0) { out += t.slice(pos); break; }
      const b = t.indexOf("]]>", a + 9);
      if (b < 0) { out += t.slice(pos); break; }
      out += t.slice(pos, a) + t.slice(a + 9, b);
      pos = b + 3;
    }
    t = out;
  }
  for (let i = 0; i < 3; i++) {
    const next = t.replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => codePoint(+d))
      .replace(/&([a-z]+);/gi, (m, n) => ENT_MAP[n.toLowerCase()] ?? m);
    if (next === t) break;
    t = next;
  }
  return t;
}
function tag(block, name) {
  const b = extractBlocks(block, name, 1)[0];
  return b ? decode(b.inner).trim() : "";
}
/* v177 linear HTML extraction system: article/feed HTML is
   attacker-controlled (any HN submission URL), and lazy
   [\s\S]*? block regexes are quadratic on unclosed tags —
   144KB of unclosed <article> measured 1353ms CPU, repeatable
   unauthenticated. Every block extraction below is an indexOf/
   exec scan that only moves forward: first close wins (same
   semantics as the old lazy regex), a missing close ends the
   scan after one pass, never a rescan per open tag. */
function extractBlocks(html, name, maxBlocks = 100) {
  const openRe = new RegExp(`<${name}(?=[\\s>/])`, "gi");
  const closeRe = new RegExp(`</${name}\\s*>`, "gi");
  const blocks = [];
  let m;
  while (blocks.length < maxBlocks && (m = openRe.exec(html))) {
    const start = m.index;
    const gt = html.indexOf(">", start);
    if (gt < 0) break;
    if (html[gt - 1] === "/") { openRe.lastIndex = gt + 1; continue; }
    closeRe.lastIndex = gt + 1;
    const cm = closeRe.exec(html);
    if (!cm) break; /* no close anywhere after here: one pass, done */
    const end = cm.index + cm[0].length;
    blocks.push({ start, end, open: html.slice(start, gt + 1),
      inner: html.slice(gt + 1, cm.index), outer: html.slice(start, end) });
    openRe.lastIndex = end;
  }
  return blocks;
}
function stripBlocks(html) {
  const re = /<!--|<(script|style|nav|header|footer|aside|form|button|svg|noscript|iframe)(?=[\s>])/gi;
  const failed = new Set(); /* one full close-scan per unclosed type */
  let out = "", copied = 0, m;
  while ((m = re.exec(html))) {
    const isComment = m[0] === "<!--";
    const name = isComment ? "!--" : m[1].toLowerCase();
    if (failed.has(name)) continue;
    const gt = isComment ? m.index + 3 : html.indexOf(">", m.index);
    if (gt < 0) { failed.add(name); continue; }
    let closeEnd = -1;
    if (isComment) {
      const c = html.indexOf("-->", gt);
      if (c >= 0) closeEnd = c + 3;
    } else {
      const closeRe = new RegExp(`</${name}\\s*>`, "gi");
      closeRe.lastIndex = gt + 1;
      const cm = closeRe.exec(html);
      if (cm) closeEnd = cm.index + cm[0].length;
    }
    if (closeEnd < 0) { failed.add(name); continue; }
    out += html.slice(copied, m.index) + " ";
    copied = closeEnd;
    re.lastIndex = closeEnd;
  }
  return out + html.slice(copied);
}
function stripTags(s) {
  let out = "", pos = 0;
  while (pos < s.length) {
    const lt = s.indexOf("<", pos);
    if (lt < 0) { out += s.slice(pos); break; }
    const gt = s.indexOf(">", lt);
    if (gt < 0) { out += s.slice(pos); break; }
    out += s.slice(pos, lt) + " ";
    pos = gt + 1;
  }
  return out;
}
function stripHtml(s) {
  return stripTags(decode(s)).replace(/\s+/g, " ").trim();
}
/* v156 public-HTTPS fetch ONE system (SSRF): RSS item URLs are
   upstream/user-controlled (HN submissions), and a public URL can
   redirect inward — so EVERY hop is validated, not just the first.
   Only https, no credentials, port 443 only, no IP literals, no
   localhost/.local/.internal/metadata hosts, max 4 redirects.
   DNS-rebinding to a public name cannot be fully excluded from a
   Worker; this closes literal/redirect/credential/port routes. */
function safePublicHttpsUrl(raw, base) {
  let u;
  try { u = new URL(raw, base); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password ||
      (u.port && u.port !== "443") || !host.includes(".") ||
      host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" ||
      host === "songsong.win" || host.endsWith(".songsong.win") || /* v192 own domains never, every hop */
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
  return u;
}
/* v183 item-link gate: an RSS entry URL is handed to every
   visitor's browser (and signed for article fetch), so it gets
   the same host rules as the fetch gate — http/https only, no
   credentials, no non-default ports, no IP literals, no
   localhost/.local/.internal/metadata hosts, bounded length.
   The old check was a bare /^https?:/ prefix. */
function safePublicHttpUrl(raw) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^https?:$/.test(u.protocol) || u.username || u.password ||
      (u.port && u.port !== (u.protocol === "https:" ? "443" : "80")) ||
      !host.includes(".") || host === "localhost" ||
      host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host === "metadata.google.internal" ||
      host === "songsong.win" || host.endsWith(".songsong.win") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
  return u;
}
async function fetchPublicHttps(raw, init = {}, maxRedirects = 4) {
  let u = safePublicHttpsUrl(raw);
  if (!u) return null;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    /* v161: network/timeout failure is null (source skipped), never
       a throw — same upstream-failure system as ghFetch */
    let res;
    try { res = await fetch(u.href, { ...init, redirect: "manual" }); }
    catch { return null; }
    if (![301, 302, 303, 307, 308].includes(res.status))
      return { res, url: u.href };
    const loc = res.headers.get("location");
    try { await res.body?.cancel(); } catch { /* already closed */ }
    if (!loc || hop === maxRedirects) return null;
    u = safePublicHttpsUrl(loc, u.href);
    if (!u) return null;
  }
  return null;
}
async function readBoundedText(res, maxChars) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  while (text.length < maxChars) {
    const { done, value } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  try { await reader.cancel(); } catch { /* done */ }
  return text.slice(0, maxChars);
}
/* Original-article cover: many RSS items carry no image at all
   (HN/OpenAI/TechCrunch/HF measured 9/48 with one). For those, fetch
   the article page itself and take its og:image / twitter:image —
   the picture the publisher chose for sharing. Bounded: only items
   that survive the caps, concurrency-limited, 6s timeout, edge
   cached a day; logos/trackers rejected, failure keeps the item. */
const BAD_NEWS_IMG = /(logo|favicon|avatar|sprite|pixel|tracker|tracking|1x1|placeholder|default[-_]?(og|share|image)|icon|badge|generic|social[-_]?(card|default)|thumb(nail)?[-_]?(small|tiny))/i;
function cleanNewsImg(raw, base) {
  if (!raw || String(raw).length > 2048) return ""; /* v183 output cap */
  try {
    const u = new URL(decode(raw).trim(), base);
    if (u.href.length > 2048) return "";
    if (!/^https?:$/.test(u.protocol)) return "";
    /* v179: same host rules as the fetch SSRF gate — an og:image
       pointing at 127.0.0.1/metadata/credential URLs must never be
       handed to every visitor's browser to load. */
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (u.username || u.password || (u.port && !["80", "443"].includes(u.port)) ||
        !host.includes(".") || host === "localhost" ||
        host.endsWith(".localhost") || host.endsWith(".local") ||
        host.endsWith(".internal") || host === "metadata.google.internal" ||
        host === "songsong.win" || host.endsWith(".songsong.win") || /* v200 own domains */
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return "";
    if (BAD_NEWS_IMG.test(u.pathname)) return "";
    if (/\.svg($|\?)/i.test(u.pathname)) return "";
    /* quality gate: explicit tiny dimensions in path/query are
       thumbnails/icons, not article covers */
    const dim = u.pathname.match(/(\d{2,4})x(\d{2,4})/);
    if (dim && (+dim[1] < 600 || +dim[2] < 300)) return "";
    const w = +(u.searchParams.get("w") || u.searchParams.get("width") || 0);
    if (w && w < 600) return "";
    return u.href;
  } catch { return ""; }
}
function metaImage(html, base) {
  /* v177 bounded forward scan, not /<meta[^>]+>/ over the whole doc */
  const metas = [];
  const metaRe = /<meta(?=[\s>])/gi;
  let mm;
  while (metas.length < 200 && (mm = metaRe.exec(html))) {
    const gt = html.indexOf(">", mm.index);
    if (gt < 0) break;
    if (gt - mm.index <= 4096) metas.push(html.slice(mm.index, gt + 1));
    metaRe.lastIndex = gt + 1;
  }
  const want = ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"];
  for (const key of want) {
    for (const tag of metas) {
      const k = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
      if (!k || k[1].toLowerCase() !== key) continue;
      const c = tag.match(/content\s*=\s*["']([^"']+)["']/i);
      const img = c && cleanNewsImg(c[1], base);
      if (img) return img;
    }
  }
  return "";
}
async function fetchArticleImage(url, timeoutMs = 3000) {
  try {
    const got = await fetchPublicHttps(url, {
      signal: AbortSignal.timeout(Math.max(250, timeoutMs)),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gitgit/1.0; +https://gitgit.songsong.win)",
        Accept: "text/html" },
      /* v191 status-gated: bare cacheTtl pinned transient 403s for
         a day (cover missing across regenerations) */
      cf: { cacheTtlByStatus: { "200-299": 3600, "300-599": 0 }, cacheEverything: true },
    });
    if (!got) return "";
    const { res, url: finalUrl } = got;
    if (!res.ok || !/text\/html/i.test(res.headers.get("content-type") || "")) return "";
    /* og tags live in <head>; read a bounded prefix only */
    const html = await readBoundedText(res, 262144);
    return metaImage(html, finalUrl);
  } catch { return ""; }
}
async function fillArticleImages(items, budgetMs = 3500) {
  /* v178 total deadline: 48 missing covers at concurrency 6 with a
     6s per-image timeout could block the list ~48s (client gives up
     at 10s, work is wasted and never edge-cached). Covers are
     decoration — after the budget, items return imageless and the
     typographic cover renders; per-image timeout shrinks to the
     remaining budget so no worker overruns the deadline. */
  const deadline = Date.now() + budgetMs;
  /* v185: HN links are arbitrary user submissions — auto-fetching
     them server-side bypasses the signed-article gate and can hit
     one-shot/state-changing GETs or our own services. Only known
     publisher feeds get cover auto-fetch; own domains never. */
  const missing = items.filter((it) => !it.image &&
    it.source !== "Hacker News" &&
    !/(^|\.)songsong\.win$/i.test((() => { try { return new URL(it.url).hostname; } catch { return ""; } })()));
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, missing.length) }, async () => {
    while (i < missing.length) {
      const remain = deadline - Date.now();
      if (remain <= 250) return;
      const it = missing[i++];
      it.image = await fetchArticleImage(it.url, Math.min(3000, remain));
    }
  }));
  return items;
}
function parseFeed(xml, source, filter) {
  const items = [];
  const rawBlocks = [...extractBlocks(xml, "item", 25),
    ...extractBlocks(xml, "entry", 25)];
  const blocks = rawBlocks
    .sort((a, b) => a.start - b.start).slice(0, 25).map((b) => b.outer);
  for (const b of blocks) {
    /* v183 output caps: title/link bounded before they reach
       every visitor (a feed could ship a 100KB title) */
    const title = stripHtml(tag(b, "title")).slice(0, 240);
    let link = stripHtml(tag(b, "link"));
    if (!link || !/^https?:/.test(link)) {
      const m = b.match(/<link[^>]+href="([^"]+)"/i);
      link = m ? decode(m[1]).trim() : "";
    }
    const safeLink = safePublicHttpUrl(link);
    if (!title || title.length < 12 || !safeLink) continue;
    link = safeLink.href;
    const summary = stripHtml(tag(b, "description") || tag(b, "summary") || tag(b, "content"))
      .replace(/Article URL:\s*\S+/gi, " ").replace(/Comments URL:\s*\S+/gi, " ")
      .replace(/#?\s*Comments:\s*\d+/gi, " ").replace(/Points:\s*\d+/gi, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\s*\[(?:\.\.\.|…)\]\s*$/, "").replace(/\s+/g, " ").trim().slice(0, 420);
    if (filter && !TECH_RE.test(title + " " + summary)) continue;
    /* RSS-carried image first (media/enclosure/content img, largest
       srcset candidate); article og:image fills the rest later. */
    const raw = decode(b);
    let img = (b.match(/<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i) ||
      b.match(/<enclosure[^>]+url="([^"]+)"[^>]+type="image/i) ||
      b.match(/<enclosure[^>]+type="image[^"]*"[^>]+url="([^"]+)"/i) || [])[1] || "";
    if (!img) {
      const tagImg = raw.match(/<img[^>]+>/i)?.[0] || "";
      const srcset = tagImg.match(/srcset="([^"]+)"/i)?.[1] || "";
      const cands = srcset.split(",").map((s) => s.trim().split(/\s+/))
        .filter((p) => p[0]).sort((a, b2) =>
          (parseInt(b2[1]) || 0) - (parseInt(a[1]) || 0));
      img = cands[0]?.[0] || tagImg.match(/src="([^"]+)"/i)?.[1] || "";
    }
    img = cleanNewsImg(img, link);
    /* audit: clamp feed-claimed dates to [0, now] — a future
       pubDate (clock skew, embargo typo, year-2999 spam) sorted
       to the top of every list until real time caught up and
       rendered as a future timestamp. */
    const rawDate = Date.parse(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated"));
    const date = Number.isFinite(rawDate)
      ? Math.min(Math.max(rawDate, 0), Date.now()) : 0;
    items.push({ title, url: link, summary, image: img, source, published: date });
  }
  /* v191 rawBlocks distinguishes a healthy feed whose items all
     filtered out (HN) from a 200 maintenance page with no entries
     at all — the latter must not count as a working source. */
  return { items, rawBlocks: rawBlocks.length };
}


/* ---- full article text (站内看完) ----
   RSS descriptions are excerpts ending in [...] — the detail sheet
   fetches the original page through here and extracts the body:
   JSON-LD articleBody first, else <article>/<main> paragraphs with
   boilerplate filtered. Edge-cached 6h; SSRF-guarded (https only,
   no IP literals / localhost / credentials / odd ports). */
function decodeAll(s) { return decode(s); } /* v174: one decoder */
const BOILER = /(subscribe|sign up|sign in|cookie|advertisement|read more|related (stories|articles)|all rights reserved|follow us|share this|newsletter|terms of (use|service)|privacy policy|skip to (content|main)|enable javascript|your browser)/i;
function parasFromHtml(html) {
  const arts = extractBlocks(html, "article", 20);
  let scope = arts.length
    ? arts.sort((a, b) => b.outer.length - a.outer.length)[0].inner
    : (extractBlocks(html, "main", 1)[0]?.inner ?? html);
  scope = stripBlocks(scope);
  const seen = new Set(); const out = []; let total = 0;
  for (const b of extractBlocks(scope, "p", 1000)) {
    const t = decodeAll(stripTags(b.inner.replace(/<br\s*\/?>/gi, " ")))
      .replace(/\s+/g, " ").trim();
    if (t.length < 40 || BOILER.test(t) || seen.has(t)) continue;
    seen.add(t); out.push(t); total += t.length;
    if (out.length >= 40 || total > 14000) break;
  }
  return out;
}
function articleImages(html, base, cover) {
  const out = cover ? [cover] : [];
  const scope = extractBlocks(html, "article", 1)[0]?.inner ?? html;
  /* v177 bounded forward img scan (was /<img[^>]+>/ over the doc) */
  const imgRe = /<img(?=[\s>])/gi;
  let m, scanned = 0;
  while (out.length < 4 && scanned < 200 && (m = imgRe.exec(scope))) {
    scanned++;
    const gt = scope.indexOf(">", m.index);
    if (gt < 0) break;
    imgRe.lastIndex = gt + 1;
    if (gt - m.index > 8192) continue;
    const tagStr = scope.slice(m.index, gt + 1);
    const srcset = tagStr.match(/srcset="([^"]+)"/i)?.[1] || "";
    const cands = srcset.split(",").map((x) => x.trim().split(/\s+/))
      .filter((x) => x[0]).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0));
    const img = cleanNewsImg(cands[0]?.[0] || tagStr.match(/(?:data-src|src)="([^"]+)"/i)?.[1] || "", base);
    if (img && !out.includes(img)) out.push(img);
  }
  return out;
}
async function fetchArticle(rawUrl, deadline) {
  try {
    const got = await fetchPublicHttps(rawUrl, {
      /* v191 handler deadline; NO cf subrequest cache — bare
         cacheTtl pinned a transient bot-wall 403 for 6h, fully
         defeating the response layer's 300s negative cache. The
         signed article URL's s-maxage already shields origin. */
      signal: AbortSignal.timeout(Math.max(50,
        Math.min(6500, deadline ? deadline.remaining() : 6500))),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gitgit/1.0; +https://gitgit.songsong.win)",
        Accept: "text/html" },
    });
    if (!got) return null;
    const { res, url: base } = got;
    if (!res.ok || !/text\/html/i.test(res.headers.get("content-type") || "")) return null;
    const html = await readBoundedText(res, 1500000);
    let paras = [];
    for (const blk of extractBlocks(html, "script", 200)
      .filter((b) => /type\s*=\s*["']application\/ld\+json["']/i.test(b.open))) {
      const m = [null, blk.inner];
      try {
        const walk = (x) => {
          if (!x || typeof x !== "object" || paras.length) return;
          if (typeof x.articleBody === "string" && x.articleBody.length > 300) {
            paras = x.articleBody.split(/\n{2,}|\r\n\r\n/).map((t) =>
              decodeAll(t).replace(/\s+/g, " ").trim()).filter((t) => t.length >= 40);
            return;
          }
          for (const v of Object.values(x)) walk(v);
        };
        walk(JSON.parse(decodeAll(m[1])));
      } catch { /* not json-ld we can use */ }
      if (paras.length) break;
    }
    if (paras.join(" ").length < 600) {
      const fromHtml = parasFromHtml(html);
      if (fromHtml.join(" ").length > paras.join(" ").length) paras = fromHtml;
    }
    paras = paras.flatMap((t) => {
      if (t.length <= 700) return [t];
      const parts = []; let rest = t;
      while (rest.length > 700) {
        let cut = rest.lastIndexOf(". ", 700);
        if (cut < 300) cut = rest.indexOf(". ", 700);
        if (cut < 0) break;
        parts.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 2).trim();
      }
      if (rest) parts.push(rest);
      return parts;
    });
    /* v183 paragraph output cap: <=40 paragraphs, <=1000 chars
       each, <=16000 chars total, whatever the source page held */
    const cappedParas = [];
    let paraTotal = 0;
    for (const t of paras) {
      if (cappedParas.length >= 40 || paraTotal >= 16000) break;
      const cut = t.slice(0, Math.min(1000, 16000 - paraTotal));
      cappedParas.push(cut);
      paraTotal += cut.length;
    }
    const cover = metaImage(html, base);
    return { paragraphs: cappedParas, image: cover,
      images: articleImages(html, base, cover) };
  } catch { return null; }
}

/* v178 signed article URLs: ?article= used to be an unauthenticated
   arbitrary-URL fetch proxy (any public https page, random query to
   bust every cache, no rate limit). The list now HMAC-signs each
   item URL (14-day expiry, key = the OAuth client secret already in
   env, never exposed); the article endpoint verifies before fetching.
   A tampered/randomised URL fails the signature by construction. */
const ARTICLE_SIG_TTL = 14 * 86400;
async function articleSig(secret, url, exp) {
  const key = await crypto.subtle.importKey("raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key,
    new TextEncoder().encode(`gitgit-news-article\n${exp}\n${url}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/* v183: signing key falls back to SESSION_SECRET so a half-broken
   OAuth config does not silently kill in-site reading; with no
   usable key items carry article_ok:false instead of a dead
   exp/sig pair the client cannot distinguish. */
function articleSecret(env) {
  const gh = typeof env?.GITHUB_CLIENT_SECRET === "string" ? env.GITHUB_CLIENT_SECRET : "";
  const sess = typeof env?.SESSION_SECRET === "string" ? env.SESSION_SECRET : "";
  return gh.length >= 16 ? gh : sess.length >= 16 ? sess : "";
}
async function signNewsItems(env, items) {
  const secret = articleSecret(env);
  /* v179: exp bucketed to the UTC day — second-precision exp made
     every 30-min list regeneration change all article URLs and
     bypass the 6h article edge cache wholesale. */
  const exp = Math.floor(Date.now() / 86400000) * 86400 + ARTICLE_SIG_TTL;
  for (const it of items) {
    /* only https items can pass the article fetch gate */
    it.article_ok = !!secret && !!safePublicHttpsUrl(it.url); /* v192 own-domain excluded too */
    if (it.article_ok) {
      it.exp = exp;
      it.sig = await articleSig(secret, it.url, exp);
    }
  }
  return items;
}
async function verifyArticleSig(env, url, expRaw, sig) {
  const secret = articleSecret(env);
  const exp = Number(expRaw);
  if (secret.length < 16 || !Number.isSafeInteger(exp) ||
      exp < Math.floor(Date.now() / 1000) ||
      exp > Math.floor(Date.now() / 1000) + ARTICLE_SIG_TTL + 3600 ||
      !/^[0-9a-f]{64}$/.test(sig || "")) return false;
  const want = await articleSig(secret, url, exp);
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/* v200 list/article single-flight + per-IP brake: expiry used to
   let every concurrent colo/request rerun 7 RSS fetches + up to
   48 cover fetches (stampede); distinct signed articles each
   fetched 1.5MB unbounded. Twins share one producer; enumeration
   is braked per IP (cf-connecting-ip only). */
const newsFlights = new Map();
function coalesceNews(key, producer) {
  let p = newsFlights.get(key);
  if (!p) {
    p = (async () => producer())().finally(() => {
      if (newsFlights.get(key) === p) newsFlights.delete(key);
    });
    /* audit: never evict an in-flight entry (see comments
       coalescePublic) — evicting the oldest flight under a
       distinct-article flood let its twin rerun the 1.5MB
       article fetch the coalesce exists to prevent. */
    newsFlights.set(key, p);
  }
  return p.then((r) => r.clone());
}
export async function onRequestGet(ctx) {
  /* v218 rate charge OUTSIDE the coalesce producer, per request:
     charging inside billed only the flight creator's IP and
     handed its 429 to joiners from other IPs. Tier by cheap
     shape here (invalid light/1, article rss/4, list rss/20);
     full validation still runs in the producer, charge-free. */
  const { request } = ctx;
  const q = strictQuery(request, { article: "encode", exp: "plain", sig: "plain" });
  let bucket = "light", cost = 1;
  if (q && q.size === 0) { bucket = "rss"; cost = 20; }
  else if (q && q.size === 3) { bucket = "rss"; cost = 4; }
  const retry = chargeIp(request, bucket, cost);
  if (retry !== null) return rateLimitedResponse(retry);
  const key = new URL(request.url).search || "list";
  return coalesceNews(key, () => newsGet(ctx, true));
}
function badParam(request, precharged = false) {
  if (precharged) return json({ error: "bad param" }, 400);
  const retry = chargeIp(request, "light", 1);
  return retry !== null ? rateLimitedResponse(retry)
    : json({ error: "bad param" }, 400);
}
async function newsGet({ request, env }, precharged = false) {
  /* v183 strict query: list mode takes NO params; article mode
     takes exactly article+exp+sig, canonical encoding, no
     duplicates, no empty values (empty article= used to fall
     through into a full list regeneration). */
  const q = strictQuery(request, { article: "encode", exp: "plain", sig: "plain" });
  if (!q || (q.size !== 0 && q.size !== 3))
    return badParam(request, precharged); /* v203 */
  if (q.size === 3) {
    /* v192 canonical cache key: parameter order + exp spelling are
       part of the edge cache key; 18 variants of one signed URL
       each re-fetched the article. Only article,exp,sig order and
       no-leading-zero exp are accepted. */
    const rawQuery = new URL(request.url).search.slice(1);
    if (!/^article=[^&]+&exp=\d+&sig=[0-9a-f]{64}$/.test(rawQuery) ||
        q.get("exp") !== String(Number(q.get("exp"))))
      return badParam(request, precharged);
    const articleUrl = q.get("article");
    if (articleUrl.length > 2048 || !/^\d{1,12}$/.test(q.get("exp")) ||
        !/^[0-9a-f]{64}$/.test(q.get("sig")) || !safePublicHttpsUrl(articleUrl))
      return badParam(request, precharged);
    if (!(await verifyArticleSig(env, articleUrl, q.get("exp"), q.get("sig")))) {
      if (!precharged) {
        const sigRetry = chargeIp(request, "light", 1);
        if (sigRetry !== null) return rateLimitedResponse(sigRetry);
      }
      return json({ error: "bad signature" }, 403);
    }
    if (!precharged) {
      const artRetry = chargeIp(request, "rss", 4);
      if (artRetry !== null) return rateLimitedResponse(artRetry);
    }
    const art = await fetchArticle(articleUrl,
      makeDeadline(HANDLER_BUDGET_MS.newsArticle)); /* v191 */
    if (!art || !art.paragraphs.length)
      return json({ paragraphs: [], image: "", images: [], article_ok: false }, 200,
        { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300" }); /* v166: negative cache short, transient upstream failure must not pin empty article 15min at edge */
    /* v191 SWR 86400 -> 3600: a paywall-excerpt mis-extraction must
       not pin for a day; s-maxage 21600 already shields origin. */
    art.paragraphs = art.paragraphs.filter(
      (t) => sensitiveLevel(t) < 2); /* v218 sensitive guard */
    if (!art.paragraphs.length)
      return json({ paragraphs: [], image: "", images: [], article_ok: false }, 200,
        { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300" });
    return json({ ...art, article_ok: true }, 200, { "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=3600" });
  }
  if (!precharged) {
    const listRetry = chargeIp(request, "rss", 20);
    if (listRetry !== null) return rateLimitedResponse(listRetry);
  }
  const deadline = makeDeadline(HANDLER_BUDGET_MS.newsList); /* v191 client 10s */
  const settled = await Promise.allSettled(FEEDS.map(async (f) => {
    /* v191 NO cf subrequest cache: bare cacheTtl pinned transient
       RSS 403/503 for 30min under the handler's 300s negative
       cache. The parameterless list URL's s-maxage already
       shields origin; regeneration fetches 7 feeds per colo. */
    const got = await fetchPublicHttps(f.url, {
      signal: AbortSignal.timeout(Math.max(50, Math.min(5000, deadline.remaining()))),
      headers: { "User-Agent": "gitgit (gitgit.songsong.win)", Accept: "application/rss+xml, application/atom+xml, text/xml" },
    });
    if (!got || !got.res.ok) throw new Error(String(got?.res.status || "blocked"));
    return parseFeed(await readBoundedText(got.res, 2000000), f.source, f.filter);
  }));
  const seen = new Set();
  const items = settled
    .flatMap((r) => (r.status === "fulfilled" ? r.value.items : []))
    .filter((it) => {
      const k = it.url.split("?")[0];
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.published - a.published);
  const perSource = {};
  const cleanItems = filterSensitiveNews(items); /* v218 per-field */
  const capped = cleanItems.filter((it) => {
    perSource[it.source] = (perSource[it.source] || 0) + 1;
    return perSource[it.source] <= 8;
  }).slice(0, 48);
  /* v191 cover budget = remaining handler budget minus signing/
     serialize headroom, not a fixed 3.5s after an 8s RSS stage */
  await fillArticleImages(capped, Math.max(0, deadline.remaining() - 500));
  await signNewsItems(env, capped); /* v178 */
  /* v177: all-sources-failed empty list gets the short negative
     cache like the article endpoint — the old code pinned an empty
     news list at the edge for 30 minutes on a transient outage.
     v191 sourcesOk by CONTENT: a 200 maintenance page parses to
     zero raw blocks and must not count as a working source. */
  const sourcesOk = settled.filter((r) =>
    r.status === "fulfilled" && r.value.rawBlocks > 0).length;
  const partial = sourcesOk < FEEDS.length;
  /* v200 sources/sources_ok had no consumer and counted a source
     whose items all filtered out as ok — removed; partial is the
     one true signal, and cache tier keys off it alone (6/7 used
     to pin partial at the long tier). */
  return json({ items: capped, partial }, 200, {
    "Cache-Control": capped.length && !partial
      ? "public, max-age=900, s-maxage=1800, stale-while-revalidate=3600"
      : "public, max-age=60, s-maxage=300, stale-while-revalidate=300",
  });
}
