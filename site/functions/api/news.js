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

function decode(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]).trim() : "";
}
function stripHtml(s) {
  return decode(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
/* Original-article cover: many RSS items carry no image at all
   (HN/OpenAI/TechCrunch/HF measured 9/48 with one). For those, fetch
   the article page itself and take its og:image / twitter:image —
   the picture the publisher chose for sharing. Bounded: only items
   that survive the caps, concurrency-limited, 6s timeout, edge
   cached a day; logos/trackers rejected, failure keeps the item. */
const BAD_NEWS_IMG = /(logo|favicon|avatar|sprite|pixel|tracker|tracking|1x1|placeholder|default[-_]?(og|share|image))/i;
function cleanNewsImg(raw, base) {
  if (!raw) return "";
  try {
    const u = new URL(decode(raw).trim(), base);
    if (!/^https?:$/.test(u.protocol)) return "";
    if (BAD_NEWS_IMG.test(u.pathname)) return "";
    if (/\.svg($|\?)/i.test(u.pathname)) return "";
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
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gitgit/1.0; +https://gitgit.songsong.win)",
        Accept: "text/html" },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (!res.ok || !/text\/html/i.test(res.headers.get("content-type") || "")) return "";
    /* og tags live in <head>; read a bounded prefix only */
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let html = "";
    while (html.length < 262144) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    reader.cancel().catch(() => {});
    return metaImage(html, res.url || url);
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
      .slice(0, 420);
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

export async function onRequestGet() {
  const settled = await Promise.allSettled(FEEDS.map(async (f) => {
    const res = await fetch(f.url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "gitgit (gitgit.songsong.win)", Accept: "application/rss+xml, application/atom+xml, text/xml" },
      cf: { cacheTtl: 1800, cacheEverything: true },
    });
    if (!res.ok) throw new Error(String(res.status));
    return parseFeed(await res.text(), f.source, f.filter);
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
    "Cache-Control": "public, max-age=900, s-maxage=1800",
  });
}
