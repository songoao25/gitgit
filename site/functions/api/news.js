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
    const img = (b.match(/<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i) ||
      b.match(/<enclosure[^>]+url="([^"]+)"[^>]+type="image/i) ||
      decode(b).match(/<img[^>]+src="([^"]+)"/i) || [])[1] || "";
    const date = Date.parse(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated")) || 0;
    items.push({ title, url: link, summary, image: decode(img), source, published: date });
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
  return json({ items: capped, sources: FEEDS.map((f) => f.source) }, 200, {
    "Cache-Control": "public, max-age=900, s-maxage=1800",
  });
}
