#!/usr/bin/env node
/* Build site/feed.json — the static recommendation pool.
   Run hourly by GitHub Actions (.github/workflows/feed.yml) on the
   workflow's own GITHUB_TOKEN quota (free for public repos), so the
   feed costs zero Cloudflare quota: browsers download feed.json from
   GitHub raw and rank/shuffle/personalize locally.
   Local run: node scripts/build-feed.mjs (token optional). */
import { readFile, writeFile } from "node:fs/promises";
import { parseReadme, cleanDescription, scoreRepo, channelTags, normalizeRepo }
  from "../site/functions/_lib/enrich.js";

const OUT = new URL("../site/feed.json", import.meta.url);
const TOKEN = process.env.GITHUB_TOKEN || "";
const HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitgit-feed-builder (gitgit.songsong.win)",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};
const DAY = 86400000;
const iso = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Query pool per channel: [channel, query, sort]. Rotates hourly so the
   pool composition turns over instead of freezing on one list. */
function queries() {
  const rot = Math.floor(Date.now() / 3600000);
  const pick = (arr) => arr[rot % arr.length];
  return [
    ["recommend", `stars:>500 pushed:>${iso(14)}`, "stars"],
    ["recommend", `created:>${iso(60)} stars:>100`, "stars"],
    ["recommend", `topic:${pick(["ai-agent", "llm", "cli", "self-hosted"])} stars:>200 pushed:>${iso(30)}`, "updated"],
    ["today", `pushed:>${iso(7)} stars:>200 created:>${iso(365)}`, "updated"],
    ["today", `created:>${iso(30)} stars:>50`, "stars"],
    ["new", `created:>${iso(30)} stars:>20`, "stars"],
    ["new", `created:>${iso(14)} stars:>10`, "updated"],
    ["ai", `topic:${pick(["llm", "ai-agent", "machine-learning", "mcp"])} stars:>100 pushed:>${iso(60)}`, "stars"],
    ["ai", `topic:${pick(["rag", "ollama", "generative-ai", "chatgpt"])} stars:>50 pushed:>${iso(60)}`, "updated"],
    ["selfhosted", `topic:self-hosted stars:>100 pushed:>${iso(90)}`, "stars"],
    ["tools", `topic:${pick(["developer-tools", "cli", "terminal"])} stars:>100 pushed:>${iso(60)}`, "stars"],
    ["tools", `topic:${pick(["productivity", "devops", "automation"])} stars:>100 pushed:>${iso(90)}`, "updated"],
    ["fun", `topic:${pick(["game", "creative-coding", "emulator", "generative-art"])} stars:>100 pushed:>${iso(90)}`, "stars"],
    ["python", `language:Python stars:>300 pushed:>${iso(30)}`, "stars"],
    ["typescript", `language:TypeScript stars:>300 pushed:>${iso(30)}`, "stars"],
    ["rust", `language:Rust stars:>200 pushed:>${iso(30)}`, "stars"],
    ["go", `language:Go stars:>200 pushed:>${iso(30)}`, "stars"],
  ];
}

async function searchRepos(q, sort) {
  const params = new URLSearchParams({ q, per_page: "50", sort, order: "desc" });
  for (let attempt = 0; attempt < 3; attempt++) {
    /* v179: a hung search must not stall the whole build to the
       15-min workflow timeout and block the concurrency queue */
    const res = await fetch(`https://api.github.com/search/repositories?${params}`,
      { headers: HEADERS, signal: AbortSignal.timeout(20000) });
    if (res.ok) {
      const data = await res.json();
      if (data.incomplete_results && attempt < 2) { await sleep(3000); continue; } /* v181 */
      return data.items || [];
    }
    if ((res.status === 403 || res.status === 429 || res.status >= 500) && attempt < 2) {
      const retryAfter = Number(res.headers.get("retry-after") || 0) * 1000;
      const reset = Number(res.headers.get("x-ratelimit-reset") || 0) * 1000;
      const wait = Math.min(20000, Math.max(3000, retryAfter || reset - Date.now() + 1000));
      if (reset - Date.now() > 120000 && !retryAfter) throw new Error(`search ${res.status} reset far`);
      console.log(`search rate-limited, waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    throw new Error(`search ${res.status}`);
  }
  return [];
}

async function readCapped(res, cap = 300000) { /* v181 bounded download */
  const reader = res.body?.getReader();
  if (!reader) return (await res.text()).slice(0, cap);
  const dec = new TextDecoder(); let out = "";
  while (out.length < cap) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
  }
  try { await reader.cancel(); } catch {}
  return out.slice(0, cap);
}
async function enrichOne(item) {
  const url = `https://raw.githubusercontent.com/${item.full_name}/${item.default_branch}/README.md`;
  /* v179: stamp only on a definitive answer. A transient failure
     (network/timeout/5xx) used to stamp enriched_at anyway, locking
     stale/no media in for 7 days; now it back-dates the stamp so
     the item goes stale again in ~6h instead. 404 is definitive
     for README.md and stamps normally. */
  let definitive = false;
  try {
    const res = await fetch(url, { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(10000) });
    if (res.ok || res.status === 404) definitive = true;
    if (res.status === 404) { /* v181 README gone: old enrich must not renew forever */
      item.summary = null; item.media = null; item.media_list = [];
      item.install = null; item.deploy = []; item.hook = cleanDescription(item.description);
    }
    if (res.ok) {
      const md = await readCapped(res);
      const parsed = parseReadme(md, item.full_name, item.default_branch, item.description);
      item.hook = parsed.hook || cleanDescription(item.description);
      item.summary = parsed.summary;
      item.media = parsed.media;
      item.media_list = parsed.media_list;
      item.install = parsed.install;
      const deploy = [];
      const deployRe = /https:\/\/(?:deploy\.workers\.cloudflare\.com|vercel\.com\/new|app\.netlify\.com\/start)[^\s)"'<>]*/g;
      for (const m of md.matchAll(deployRe)) {
        const label = m[0].includes("cloudflare") ? "Deploy to Cloudflare"
          : m[0].includes("vercel") ? "Deploy to Vercel" : "Deploy to Netlify";
        if (!deploy.some((d) => d.label === label)) deploy.push({ label, url: m[0] });
      }
      item.deploy = deploy;
    }
  } catch { /* metadata-only fallback */ }
  /* Chinese README variant for zh-system detail sheets (parallel probe).
     v179 negative cache: repos with no zh README were re-probed with
     6 doomed 404s every refresh cycle (~2124 requests/cycle); probe
     at most monthly when absent, weekly refresh when present (the
     old code froze summary_zh forever once found). */
  const zhAge = Date.now() - Date.parse(item.zh_checked_at || 0);
  const zhDue = !item.summary_zh ? zhAge > 30 * DAY : zhAge > 7 * DAY;
  if (zhDue && !process.env.SKIP_ZH) {
    const names = ["README.zh-CN.md", "README_CN.md", "README-zh-CN.md",
                   "README.zh.md", "README_zh-CN.md", "README-zh.md"];
    let zhDefinitive = true, zhFound = false;
    const texts = await Promise.all(names.map(async (name) => {
      try {
        const r = await fetch(
          `https://raw.githubusercontent.com/${item.full_name}/${item.default_branch}/${name}`,
          { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(8000) });
        if (r.ok) return await readCapped(r);
        if (r.status !== 404) zhDefinitive = false; /* v181 transient != absent */
        return null;
      } catch { zhDefinitive = false; return null; }
    }));
    for (const text of texts) {
      if (!text) continue;
      const parsed = parseReadme(text, item.full_name, item.default_branch, item.description);
      if (parsed.summary) { item.summary_zh = parsed.summary; zhFound = true; break; }
    }
    if (zhDefinitive && !zhFound) item.summary_zh = null; /* zh README deleted */
    item.zh_checked_at = new Date(zhDefinitive || zhFound ? Date.now()
      : Date.now() - 29 * DAY).toISOString(); /* transient: retry in ~1d, not 30 */
  }
  if (!item.hook) item.hook = cleanDescription(item.description);
  item.enriched_at = new Date(definitive ? Date.now()
    : Date.now() - 7 * DAY + 6 * 3600000).toISOString();
}

/* v125 pool slimming: 762KB -> target <520KB raw. Summary is the
   biggest field (490B/item avg): 700->420 chars (detail re-fetches
   README anyway). Topics 8->6, media 6->5, drop derivable url
   (github.com/<full_name>), enriched_at/last_seen (build-internal),
   null/empty fields. Frontend derives url when absent.
   v176: enriched_at/last_seen are NOT derivable — they are the next
   build's refresh/eviction state. Slimming them away (v125) froze
   289/420 enriched items forever, re-enriched 131 no-media items
   hourly, and disabled 14-day eviction entirely. Keep both. */
function slimPool(items) {
  for (const it of items) {
    if (it.summary && it.summary.length > 420) it.summary = it.summary.slice(0, 420);
    if (it.summary_zh && it.summary_zh.length > 420) it.summary_zh = it.summary_zh.slice(0, 420);
    if (it.topics?.length > 6 && !it.topics_all) it.topics_all = it.topics; /* v181 state */
    if (it.topics) it.topics = it.topics.slice(0, 6);
    if (it.media_list) it.media_list = it.media_list.slice(0, 5);
    if (it.media && (it.media_list || []).some((m) => m.u === it.media)) delete it.media;
    /* media URLs: strip derivable raw.githubusercontent prefix -> "@path" */
    const pre = `https://raw.githubusercontent.com/${it.full_name}/${it.default_branch || "main"}/`;
    for (const m of it.media_list || []) if (m.u?.startsWith(pre)) m.u = "@" + m.u.slice(pre.length);
    if (it.media?.startsWith(pre)) it.media = "@" + it.media.slice(pre.length);
    if (it.avatar) it.avatar = it.avatar.replace(/\?v=\d+$/, "");
    if (it.description && it.description === it.hook) delete it.description;
    delete it.url; /* v176 keep enriched_at/last_seen: next-build state */
    for (const k of Object.keys(it))
      if (it[k] === null || it[k] === "" || (Array.isArray(it[k]) && !it[k].length)) delete it[k];
  }
}
async function main() {
  const now = Date.now();
  let prev = { items: [] };
  try { prev = JSON.parse(await readFile(OUT, "utf8")); } catch { /* first build */ }
  /* v181 fresh pool: duplicate dispatch/schedule must not re-run the
     full search+enrich burn; --force overrides for manual rebuilds */
  const prevAge = now - (Date.parse(prev.generated_at || "") || 0);
  if (!process.argv.includes("--force") && (prev.items || []).length >= 200 &&
      prevAge > 0 && prevAge < 50 * 60000) {
    console.log(`pool fresh (${Math.round(prevAge / 60000)}min); skipping rebuild`);
    return;
  }
  const byName = new Map();
  /* v176 migration: pools slimmed by v125 lost enriched_at/last_seen.
     Seed last_seen from the pool's own generated_at (eviction resumes
     from last known sighting, not from now) and enriched_at staggered
     by name hash over the past 7 days so the 7-day refresh does not
     stampede all 420 items in one build. */
  const prevGen = Date.parse(prev.generated_at || "") || now;
  for (const it of prev.items || []) {
    if (!it.last_seen) it.last_seen = prevGen;
    if (!it.enriched_at && (it.summary || (it.media_list || []).length)) {
      let h = 0; for (const c of it.full_name || "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
      it.enriched_at = new Date(prevGen - (h % 7) * DAY).toISOString();
    }
    byName.set(it.full_name, it);
  }

  const errors = [];
  let searchOk = 0;
  for (const [channel, q, sort] of queries()) {
    try {
      const repos = await searchRepos(q, sort);
      searchOk++;
      for (const r of repos) {
        if (r.fork || r.archived) continue;
        const fresh = normalizeRepo(r, channel);
        if (fresh.id) for (const [k, v] of byName) /* v181 renamed repo: drop old name */
          if (v.id === fresh.id && k !== fresh.full_name) byName.delete(k);
        const old = byName.get(fresh.full_name);
        if (old) {
          const keep = {
            hook: old.hook, media: old.media, media_list: old.media_list, install: old.install,
            summary: old.summary, summary_zh: old.summary_zh, deploy: old.deploy, enriched_at: old.enriched_at,
            zh_checked_at: old.zh_checked_at, topics_all: old.topics_all, id: old.id,
          };
          /* v178: fresh.channels=[channel] would overwrite old.channels
             in the assign, making the union below dead code — the
             `today` tag (not re-derivable by channelTags) was washed
             out by every later query that also matched the repo. */
          const prevChannels = old.channels || [];
          Object.assign(old, fresh, keep);
          old.channels = [...new Set([...prevChannels, channel])];
          old.last_seen = now;
        } else {
          fresh.last_seen = now;
          byName.set(fresh.full_name, fresh);
        }
      }
      console.log(channel, "ok, pool", byName.size);
    } catch (e) {
      errors.push(`${channel}: ${e.message}`);
      console.log(channel, "failed:", e.message);
    }
    if (!TOKEN) await sleep(1500); // unauthenticated search is 10/min
  }
  if (!searchOk && !(prev.items || []).length) {
    throw new Error("all searches failed and no previous feed to keep");
  }

  /* v182 stock verification: search only proves repos it returns.
     A repo deleted / archived / made private / turned fork after
     entering the pool simply stops appearing in search and used to
     ride the pool for the full 14-day eviction window, serving
     dead cards (README 404 enrich cleared media but kept the item).
     Probe the oldest unseen stock directly (bounded 80/build,
     weekly per item via verified_at state): 404/410 or
     archived/disabled/private/fork = evict now; renamed = rekey
     with enrich preserved; alive = stamp verified_at WITHOUT
     touching last_seen (14-day unseen eviction still applies);
     transient failure retries in ~1 day, never evicts. */
  let verifiedRemoved = 0;
  const probe = [...byName.values()]
    .filter((it) => now - (it.last_seen || now) > 2 * DAY &&
      now - (Date.parse(it.verified_at || "") || 0) > 7 * DAY)
    .sort((a, b) => (a.last_seen || 0) - (b.last_seen || 0))
    .slice(0, 80);
  const probeQueue = [...probe];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (probeQueue.length) {
      const it = probeQueue.shift();
      try {
        const res = await fetch(`https://api.github.com/repos/${it.full_name}`,
          { headers: HEADERS, signal: AbortSignal.timeout(10000) });
        if (res.status === 404 || res.status === 410) {
          byName.delete(it.full_name); verifiedRemoved++; continue;
        }
        if (!res.ok) throw new Error(`verify ${res.status}`);
        const r = await res.json();
        if (r.archived || r.disabled || r.private || r.fork) {
          byName.delete(it.full_name); verifiedRemoved++; continue;
        }
        it.verified_at = new Date(now).toISOString();
        if (r.full_name && r.full_name !== it.full_name) {
          const fresh = normalizeRepo(r, (it.channels || [])[0] || "recommend");
          const keep = {
            hook: it.hook, media: it.media, media_list: it.media_list, install: it.install,
            summary: it.summary, summary_zh: it.summary_zh, deploy: it.deploy,
            enriched_at: it.enriched_at, zh_checked_at: it.zh_checked_at,
            topics_all: it.topics_all, channels: it.channels, last_seen: it.last_seen,
            verified_at: it.verified_at,
          };
          byName.delete(it.full_name);
          for (const [k, v] of byName) if (v.id && v.id === fresh.id) byName.delete(k);
          byName.set(fresh.full_name, Object.assign(fresh, keep));
        }
      } catch {
        it.verified_at = new Date(now - 6 * DAY).toISOString(); /* retry ~1d */
      }
    }
  }));
  if (probe.length) console.log(`stock verify: probed ${probe.length}, evicted ${verifiedRemoved}`);

  let items = [...byName.values()].filter((it) => now - (it.last_seen || now) < 14 * DAY);
  for (const it of items) { it.score = scoreRepo(it, now); it.channels = channelTags(it); }
  items.sort((a, b) => b.score - a.score);
  /* v179 small-channel quota: pure global score truncation starved
     low-star channels (new/fun) out of the pool entirely. Reserve
     seats per Discover channel first, then fill by score. */
  const QUOTA = { today: 40, new: 30, ai: 40, selfhosted: 25, tools: 25, fun: 20,
    python: 20, typescript: 20, rust: 15, go: 15 };
  const picked = new Set();
  for (const [chan, quota] of Object.entries(QUOTA)) {
    let n = 0;
    for (const it of items) {
      if (n >= quota) break;
      if ((it.channels || []).includes(chan)) { picked.add(it); n++; }
    }
  }
  for (const it of items) {
    if (picked.size >= 420) break;
    picked.add(it);
  }
  items = [...picked].sort((a, b) => b.score - a.score).slice(0, 420);

  /* v176 gates before enrich: a doomed build must not burn up to 360
     README fetches before discovering it will keep the previous feed. */
  if (searchOk < 12) { console.error(`search_ok=${searchOk} below gate; keeping previous feed.json`); process.exit(1); }
  if (items.length < 200 && (prev.items || []).length >= 200) {
    console.error(`pool collapsed to ${items.length}; keeping previous feed.json`);
    process.exit(1);
  }
  /* Enrich stale/missing README data, highest score first, bounded.
     v176: staleness is enriched_at only — slimPool deletes empty
     media_list, so "!Array.isArray(media_list)" re-enriched every
     no-media item every hour. enrichOne always stamps enriched_at. */
  const stale = (it) => !it.enriched_at || now - Date.parse(it.enriched_at) > 7 * DAY;
  const candidates = items.filter(stale).slice(0, 360);
  let done = 0;
  const queue = [...candidates];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const it = queue.shift();
      await enrichOne(it);
      if (++done % 60 === 0) console.log("enriched", done, "/", candidates.length);
    }
  }));

  for (const it of items) {
    it.score = scoreRepo(it, now);
    it.channels = channelTags(it);
  }
  items.sort((a, b) => b.score - a.score);

  slimPool(items);
  const feed = {
    generated_at: new Date().toISOString(), /* v181 completion, not start */
    source: "github-actions",
    count: items.length,
    enriched_count: items.filter((i) => i.summary || (i.media_list || []).length).length,
    with_media: items.filter((i) => (i.media_list || []).length).length,
    with_demo: items.filter((i) => (i.media_list || []).some((x) => x.t !== "img")).length,
    search_ok: searchOk,
    verified_removed: verifiedRemoved,
    errors,
    items,
  };
  /* v179 publish quality gate: a fresh-but-degraded pool (enrich
     outage, whole channels missing) used to overwrite a good pool
     and serve silently for an hour — patrol only checks age and
     guards never read feed.json. Keep the previous pool instead. */
  const chanCount = (c) => items.filter((i) => (i.channels || []).includes(c)).length;
  const qualityBad =
    feed.enriched_count < items.length * 0.7 ||
    feed.with_media < items.length * 0.35 ||
    ["today", "new", "ai", "fun"].some((c) => chanCount(c) < 5);
  if (qualityBad && (prev.items || []).length >= 200) {
    console.error(`quality gate: enriched=${feed.enriched_count} media=${feed.with_media} ` +
      `today=${chanCount("today")} new=${chanCount("new")} fun=${chanCount("fun")}; keeping previous feed.json`);
    process.exit(1);
  }
  await writeFile(OUT, JSON.stringify(feed));
  console.log(`feed.json: ${feed.count} repos, ${feed.enriched_count} enriched, ${feed.with_media} with media, search_ok=${searchOk}`);
  if (feed.count < 300) console.log("WARNING: pool below 300");
}

async function enrichOnly() {
  const prev = JSON.parse(await readFile(OUT, "utf8"));
  const items = prev.items || [];
  const queue = [...items];
  let done = 0;
  await Promise.all(Array.from({ length: 24 }, async () => {
    while (queue.length) {
      const it = queue.shift();
      await enrichOne(it);
      if (++done % 60 === 0) {
        console.log("enriched", done, "/", items.length);
        await writeFile(OUT, JSON.stringify({ ...prev, items })).catch(() => {});
      }
    }
  }));
  const now = Date.now();
  for (const it of items) it.score = scoreRepo(it, now);
  slimPool(items);
  items.sort((a, b) => b.score - a.score);
  const feed = { ...prev, generated_at: new Date(now).toISOString(),
    count: items.length,
    enriched_count: items.filter((i) => i.summary || (i.media_list || []).length).length,
    with_media: items.filter((i) => (i.media_list || []).length).length,
    with_demo: items.filter((i) => (i.media_list || []).some((x) => x.t !== "img")).length,
    items };
  await writeFile(OUT, JSON.stringify(feed));
  console.log(`enrich-only: ${feed.count} repos, ${feed.with_media} with media, ${feed.with_demo} with demo gif/video`);
}
if (process.argv.includes("--enrich-only")) enrichOnly().catch((e) => { console.error(e); process.exit(1); });
else main().catch((e) => { console.error(e); process.exit(1); });
