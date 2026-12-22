/* AI/tech news from high-quality public RSS sources, edge-cached
   30 minutes. No API key, no quota: public feeds only, fetched at
   most a few times per hour thanks to s-maxage. */
import { json } from "../_lib/session.js";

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
  let t = String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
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
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]).trim() : "";
}
function stripHtml(s) {
  return decode(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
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
  if (!raw) return "";
  try {
    const u = new URL(decode(raw).trim(), base);
    if (!/^https?:$/.test(u.protocol)) return "";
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
  const metas = html.match(/<meta[^>]+>/gi) || [];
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
async function fetchArticleImage(url) {
  try {
    const got = await fetchPublicHttps(url, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gitgit/1.0; +https://gitgit.songsong.win)",
        Accept: "text/html" },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (!got) return "";
    const { res, url: finalUrl } = got;
    if (!res.ok || !/text\/html/i.test(res.headers.get("content-type") || "")) return "";
    /* og tags live in <head>; read a bounded prefix only */
    const html = await readBoundedText(res, 262144);
    return metaImage(html, finalUrl);
  } catch { return ""; }
}
async function fillArticleImages(items) {
  const missing = items.filter((it) => !it.image);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, missing.length) }, async () => {
    while (i < missing.length) {
      const it = missing[i++];
      it.image = await fetchArticleImage(it.url);
    }
  }));
  return items;
}
function parseFeed(xml, source, filter) {
  const items = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  for (const b of blocks.slice(0, 25)) {
    const title = stripHtml(tag(b, "title"));
    let link = stripHtml(tag(b, "link"));
    if (!link || !/^https?:/.test(link)) {
      const m = b.match(/<link[^>]+href="([^"]+)"/i);
      link = m ? decode(m[1]) : "";
    }
    if (!title || title.length < 12 || !/^https?:/.test(link)) continue;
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
    const date = Date.parse(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated")) || 0;
    items.push({ title, url: link, summary, image: img, source, published: date });
  }
  return items;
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
  let scope = html;
  const arts = [...html.matchAll(/<article[\s>][\s\S]*?<\/article>/gi)].map((m) => m[0]);
  if (arts.length) scope = arts.sort((a, b) => b.length - a.length)[0];
  else {
    const main = html.match(/<main[\s>][\s\S]*?<\/main>/i);
    if (main) scope = main[0];
  }
  scope = scope
    .replace(/<(script|style|nav|header|footer|aside|form|button|svg|noscript|iframe)[\s>][\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const seen = new Set(); const out = []; let total = 0;
  for (const m of scope.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = decodeAll(m[1].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ").trim();
    if (t.length < 40 || BOILER.test(t) || seen.has(t)) continue;
    seen.add(t); out.push(t); total += t.length;
    if (out.length >= 40 || total > 14000) break;
  }
  return out;
}
function articleImages(html, base, cover) {
  const out = cover ? [cover] : [];
  const scope = (html.match(/<article[\s>][\s\S]*?<\/article>/i) || [html])[0];
  for (const m of scope.matchAll(/<img[^>]+>/gi)) {
    const srcset = m[0].match(/srcset="([^"]+)"/i)?.[1] || "";
    const cands = srcset.split(",").map((x) => x.trim().split(/\s+/))
      .filter((x) => x[0]).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0));
    const img = cleanNewsImg(cands[0]?.[0] || m[0].match(/(?:data-src|src)="([^"]+)"/i)?.[1] || "", base);
    if (img && !out.includes(img)) out.push(img);
    if (out.length >= 4) break;
  }
  return out;
}
async function fetchArticle(rawUrl) {
  try {
    const got = await fetchPublicHttps(rawUrl, {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gitgit/1.0; +https://gitgit.songsong.win)",
        Accept: "text/html" },
      cf: { cacheTtl: 21600, cacheEverything: true },
    });
    if (!got) return null;
    const { res, url: base } = got;
    if (!res.ok || !/text\/html/i.test(res.headers.get("content-type") || "")) return null;
    const html = await readBoundedText(res, 1500000);
    let paras = [];
    for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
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
    const cover = metaImage(html, base);
    return { paragraphs: paras.slice(0, 40), image: cover,
      images: articleImages(html, base, cover) };
  } catch { return null; }
}

export async function onRequestGet({ request }) {
  const articleUrl = new URL(request.url).searchParams.get("article");
  if (articleUrl) {
    const art = await fetchArticle(articleUrl);
    if (!art || !art.paragraphs.length)
      return json({ paragraphs: [], image: "", images: [] }, 200,
        { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300" }); /* v166: negative cache short, transient upstream failure must not pin empty article 15min at edge */
    return json(art, 200, { "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" }); /* v166 */
  }
  const settled = await Promise.allSettled(FEEDS.map(async (f) => {
    const got = await fetchPublicHttps(f.url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "gitgit (gitgit.songsong.win)", Accept: "application/rss+xml, application/atom+xml, text/xml" },
      cf: { cacheTtl: 1800, cacheEverything: true },
    });
    if (!got || !got.res.ok) throw new Error(String(got?.res.status || "blocked"));
    return parseFeed(await readBoundedText(got.res, 2000000), f.source, f.filter);
  }));
  const seen = new Set();
  const items = settled
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((it) => {
      const k = it.url.split("?")[0];
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.published - a.published);
  const perSource = {};
  const capped = items.filter((it) => {
    perSource[it.source] = (perSource[it.source] || 0) + 1;
    return perSource[it.source] <= 8;
  }).slice(0, 48);
  await fillArticleImages(capped);
  return json({ items: capped, sources: FEEDS.map((f) => f.source) }, 200, {
    "Cache-Control": "public, max-age=900, s-maxage=1800, stale-while-revalidate=3600", /* v166 */
  });
}
