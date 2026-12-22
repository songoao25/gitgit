#!/usr/bin/env node
/* Build site/feed.json — the static recommendation pool.
   Run hourly by GitHub Actions (.github/workflows/feed.yml) on the
   workflow's own GITHUB_TOKEN quota (free for public repos), so the
   feed costs zero Cloudflare quota: browsers download feed.json from
   GitHub raw and rank/shuffle/personalize locally.
   Local run: node scripts/build-feed.mjs (token optional). */
import { readFile, writeFile, rename, unlink } from "node:fs/promises";
import { parseReadme, cleanDescription, scoreRepo, channelTags, normalizeRepo, rawRepoUrl }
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
/* v183 global deadline: the workflow kills at 15min; a build that
   runs into the kill loses everything and blocks the concurrency
   queue. Budget 10min and SHRINK work as it approaches (fewer
   verify probes / enrich candidates, no new searches) so a partial
   but valid pool still publishes. FEED_DEADLINE_MS overrides (tests). */
const BUILD_START = Date.now();
const DEADLINE_MS = Number(process.env.FEED_DEADLINE_MS || 10 * 60000);
const remainingMs = () => BUILD_START + DEADLINE_MS - Date.now();
/* v183 pool byte budget: browsers download this hourly; growth must
   be a deliberate decision, not drift. Soft-trim to fit, hard-fail
   (keep previous) only if trimming cannot get under the hard cap. */
const POOL_SOFT_BYTES = 700000;
const POOL_HARD_BYTES = 900000;
const byteLen = (s) => new TextEncoder().encode(s).length;
/* v183 atomic publish: write temp in the same dir + rename, so a
   killed/crashed build never leaves a truncated feed.json behind
   (the patrol then had to dispatch on its own wreckage). */
async function writeAtomic(url, text) {
  const tmp = new URL(url.href + `.tmp-${process.pid}`);
  try {
    await writeFile(tmp, text);
    await rename(tmp, url);
  } catch (e) {
    try { await unlink(tmp); } catch {}
    throw e;
  }
}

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
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (remainingMs() < 30000) throw new Error("search skipped: deadline budget");
    try {
      /* v179: a hung search must not stall the whole build to the
         15-min workflow timeout and block the concurrency queue */
      const res = await fetch(`https://api.github.com/search/repositories?${params}`,
        { headers: HEADERS, signal: AbortSignal.timeout(20000) });
      if (res.ok) {
        /* v183: a truncated/invalid JSON body is a transient too —
           retry it instead of failing the whole channel. */
        const data = await res.json();
        if (!data || !Array.isArray(data.items)) throw new Error("search bad payload");
        if (data.incomplete_results && attempt < 2) { await sleep(3000); continue; } /* v181 */
        /* v183 incomplete counts as an error upstream (partial
           results must not pass the search gate as a clean ok) */
        return { items: data.items, incomplete: !!data.incomplete_results };
      }
      if ((res.status === 403 || res.status === 429 || res.status >= 500) && attempt < 2) {
        const retryAfter = Number(res.headers.get("retry-after") || 0) * 1000;
        const reset = Number(res.headers.get("x-ratelimit-reset") || 0) * 1000;
        const wait = Math.min(20000, Math.max(3000, retryAfter || reset - Date.now() + 1000),
          Math.max(0, remainingMs() - 30000));
        if (reset - Date.now() > 120000 && !retryAfter) throw new Error(`search ${res.status} reset far`);
        console.log(`search rate-limited, waiting ${Math.round(wait / 1000)}s`);
        await sleep(wait);
        continue;
      }
      throw new Error(`search ${res.status}`);
    } catch (e) {
      /* v183 network errors (DNS/reset/timeout) retry with backoff;
         HTTP verdicts above already decided retry-or-throw. */
      lastErr = e;
      const retryable = e.name === "TimeoutError" || e.name === "AbortError" ||
        e instanceof TypeError || /bad payload/.test(e.message);
      if (!retryable || attempt >= 2) throw e;
      await sleep(Math.min(3000 * (attempt + 1), Math.max(0, remainingMs() - 30000)));
    }
  }
  throw lastErr || new Error("search failed");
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
async function enrichOne(item, zhOnly = false) {
  /* v179: stamp only on a definitive answer. A transient failure
     (network/timeout/5xx) used to stamp enriched_at anyway, locking
     stale/no media in for 7 days; now it back-dates the stamp so
     the item goes stale again in ~6h instead.
     v183: "definitive" means the body was actually read AND parsed
     (a 200 whose download dies mid-stream is not a verdict), and
     README.md 404 is not definitive while README.markdown /
     README.rst / extension-less README may still exist. Only when
     every candidate 404s is the README gone and old enrich cleared. */
  let definitive = false;
  const readmeNames = ["README.md", "README.markdown", "README.rst", "README", "readme.md"];
  let sawTransient = false, found = false;
  for (const name of zhOnly ? [] : readmeNames) { /* v192 zh-only: no main README refetch */
    if (found) break;
    try {
      const res = await fetch(rawRepoUrl(item.full_name, item.default_branch, name),
        { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(10000) });
      if (res.status === 404) continue;
      if (!res.ok) { sawTransient = true; continue; }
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
      found = true;
      definitive = true; /* only after read+parse succeeded */
    } catch { sawTransient = true; /* try next candidate / retry cycle */ }
  }
  if (!zhOnly && !found && !sawTransient) { /* every candidate 404: README gone */
    definitive = true;
    item.summary = null; item.media = null; item.media_list = [];
    item.install = null; item.deploy = []; item.hook = cleanDescription(item.description);
  }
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
    /* v183 short-circuit: probe in priority order and stop at the
       first usable zh README instead of firing all 6 requests for
       every repo that has README.zh-CN.md (the common case). */
    for (const name of names) {
      if (zhFound) break;
      try {
        const r = await fetch(rawRepoUrl(item.full_name, item.default_branch, name),
          { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(8000) });
        if (r.ok) {
          const text = await readCapped(r);
          const parsed = parseReadme(text, item.full_name, item.default_branch, item.description);
          if (parsed.summary) { item.summary_zh = parsed.summary; zhFound = true; }
          continue; /* exists but unusable summary: try next name */
        }
        if (r.status !== 404) zhDefinitive = false; /* v181 transient != absent */
      } catch { zhDefinitive = false; }
    }
    if (zhDefinitive && !zhFound) item.summary_zh = null; /* zh README deleted */
    item.zh_checked_at = new Date(zhDefinitive || zhFound ? Date.now()
      : Date.now() - 29 * DAY).toISOString(); /* transient: retry in ~1d, not 30 */
  }
  if (!item.hook) item.hook = cleanDescription(item.description);
  /* v192: zh-only probe must not restamp enriched_at (393 missing
     zh stamps would synchronise the whole pool's 7d expiry). */
  if (!zhOnly) item.enriched_at = new Date(definitive ? Date.now()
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
/* v183 byte-budget trim: progressively shed the bulkiest optional
   fields (summary length, gallery depth) until the serialized pool
   fits the soft budget. Returns final byte size; caller hard-fails
   above POOL_HARD_BYTES. State fields (enriched_at/last_seen/
   topics_all/verified_at) are never trimmed — losing them breaks
   the next build (v176 lesson). */
function trimToBudget(feed) {
  let text = JSON.stringify(feed);
  let bytes = byteLen(text);
  const steps = [
    () => { for (const it of feed.items) {
      if (it.summary?.length > 300) it.summary = it.summary.slice(0, 300);
      if (it.summary_zh?.length > 300) it.summary_zh = it.summary_zh.slice(0, 300);
    } },
    () => { for (const it of feed.items) if (it.media_list?.length > 3) it.media_list = it.media_list.slice(0, 3); },
    () => { for (const it of feed.items) {
      if (it.summary?.length > 180) it.summary = it.summary.slice(0, 180);
      if (it.summary_zh?.length > 180) it.summary_zh = it.summary_zh.slice(0, 180);
      delete it.deploy;
    } },
    () => { for (const it of feed.items) if (it.media_list?.length > 2) it.media_list = it.media_list.slice(0, 2); },
  ];
  for (const step of steps) {
    if (bytes <= POOL_SOFT_BYTES) break;
    step();
    text = JSON.stringify(feed);
    bytes = byteLen(text);
  }
  return { text, bytes };
}
/* v183 merge: fresh search data wins for identity/topics; enrich
   state is kept from the old item only when actually present.
   The old keep-object copied id/topics_all from the OLD item (stale
   topics after a repo retopics, old id after re-creation) and
   copied undefined over fresh values. */
function mergeFresh(old, fresh, channel) {
  const prevChannels = old.channels || [];
  /* v193 no-id identity guard: legacy stock without id (16/420)
     merges by NAME only — if the name was deleted and re-registered
     by a different repo, old enrich (media/summary/install) would
     transfer to a stranger. created_at is the identity witness:
     same name + different created_at = different repo, strip all
     enrich state and let it re-enrich as fresh. Missing created_at
     on either side cannot witness identity either: strip too.
     With matching created_at the fresh id is adopted and the blind
     spot heals itself. */
  const identityOk = old.id && fresh.id ? old.id === fresh.id
    : !!(old.created_at && fresh.created_at && old.created_at === fresh.created_at);
  const keep = {};
  if (identityOk) {
    for (const k of ["hook", "media", "media_list", "install", "summary",
                     "summary_zh", "deploy", "enriched_at", "zh_checked_at",
                     "verified_at"])
      if (old[k] !== undefined) keep[k] = old[k];
  } else {
    for (const k of ["hook", "media", "media_list", "install", "summary",
                     "summary_zh", "deploy", "enriched_at", "zh_checked_at",
                     "verified_at", "topics_all"])
      delete old[k];
  }
  Object.assign(old, fresh, keep);
  old.id = identityOk ? (fresh.id || old.id || null) : (fresh.id || null);
  if (fresh.topics?.length > 6) old.topics_all = fresh.topics;
  else if (fresh.topics) delete old.topics_all; /* fresh topics are the truth now */
  else if (old.topics_all) old.topics_all = old.topics_all;
  old.channels = [...new Set([...prevChannels, channel].filter(Boolean))];
  return old;
}
async function main() {
  const now = Date.now();
  let prev = { items: [] };
  try { prev = JSON.parse(await readFile(OUT, "utf8")); } catch { /* first build */ }
  /* v185 shape guard: valid JSON with a bad shape (null/array/items
     non-array/null item) used to crash before stale-escape, and
     patrol dispatched into the same wall hourly. */
  if (!prev || typeof prev !== "object" || Array.isArray(prev) ||
      !Array.isArray(prev.items)) prev = { items: [] };
  prev.items = prev.items.filter((it) => it && typeof it === "object" &&
    typeof it.full_name === "string");
  /* v181 fresh pool: duplicate dispatch/schedule must not re-run the
     full search+enrich burn; --force overrides for manual rebuilds */
  let prevAge = now - (Date.parse(prev.generated_at || "") || 0);
  if (prevAge < 0) prevAge = 24 * 3600000 + 1; /* v185 future stamp = frozen pool, escape */
  if (!process.argv.includes("--force") && (prev.items || []).length >= 200 &&
      prevAge > 0 && prevAge < 50 * 60000) {
    console.log(`pool fresh (${Math.round(prevAge / 60000)}min); skipping rebuild`);
    return;
  }
  /* v183 anti-freeze: gates that keep the previous pool are right
     for one bad hour, wrong forever — if every build keeps failing
     the gate, the pool ages without bound and patrol dispatches
     into the same wall hourly. Once the previous pool is >6h old,
     a best-effort fresh pool (>=100 items) beats a frozen one:
     gates degrade to warnings. >24h lowers the floor to 50. */
  const staleEscape = prevAge > 6 * 3600000 || !(prev.items || []).length;
  const minViable = prevAge > 24 * 3600000 ? 50 : 100;
  const warnings = [];
  if (staleEscape && (prev.items || []).length)
    warnings.push(`prev pool ${Math.round(prevAge / 3600000)}h old: gates in best-effort mode`);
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
  let searchOk = 0, searchIncomplete = 0, searchEvicted = 0;
  for (const [channel, q, sort] of queries()) {
    if (remainingMs() < 90000) { /* v183 budget shrink: keep time to enrich+publish */
      errors.push(`${channel}: skipped (deadline budget)`);
      console.log(channel, "skipped: deadline budget");
      continue;
    }
    try {
      const { items: repos, incomplete } = await searchRepos(q, sort);
      if (incomplete) { /* v183 计错: partial results are used but not a clean ok */
        searchIncomplete++;
        errors.push(`${channel}: incomplete_results`);
      } else searchOk++;
      for (const r of repos) {
        if (r.fork || r.archived || r.disabled || r.private) {
          /* v183: search just proved this pool member is now a
             fork/archived — evict immediately instead of letting
             it ride the 14-day unseen window. Count it. */
          const victim = byName.get(r.full_name) ||
            [...byName.values()].find((v) => r.id && v.id === r.id);
          if (victim && byName.delete(victim.full_name)) searchEvicted++;
          continue;
        }
        const fresh = normalizeRepo(r, channel);
        if (fresh.id) for (const [k, v] of byName) /* v181 renamed repo: drop old name */
          if (v.id === fresh.id && k !== fresh.full_name) byName.delete(k);
        const old = byName.get(fresh.full_name);
        if (old) {
          /* v178 channel union + v183 fresh id/topics (mergeFresh) */
          mergeFresh(old, fresh, channel);
          old.last_seen = now;
        } else {
          fresh.last_seen = now;
          if (fresh.topics?.length > 6) fresh.topics_all = fresh.topics;
          byName.set(fresh.full_name, fresh);
        }
      }
      console.log(channel, incomplete ? "incomplete, pool" : "ok, pool", byName.size);
    } catch (e) {
      errors.push(`${channel}: ${e.message}`);
      console.log(channel, "failed:", e.message);
    }
    if (!TOKEN) await sleep(1500); // unauthenticated search is 10/min
  }
  if (searchEvicted) console.log(`search evicted archived/fork: ${searchEvicted}`);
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
  /* v188 trigger fix — why verified_at stayed 0/420: the old gate
     (unseen >1d, v182/v183) was unreachable. Search hits stamp
     last_seen=now every build, and stock search stops returning
     is truncated out of the 420 pool within a build or two, so no
     pool member ever survives unseen for a day (measured on the
     2026-12-23 05:22 pool: oldest last_seen 2.1h, 0 items >1d).
     The stock actually at risk is what THIS build's search did not
     return yet still sits in byName (last_seen < build start;
     ~97 items that build). Probe those, oldest last_seen first,
     still bounded 80/build, still 3d per-item verified_at gate so
     a repeatedly-unseen survivor is not re-probed hourly. */
  /* v189 select first, probe retained: probing all unseen stock
     spent the 80 budget mostly on items score/quota truncation was
     about to drop anyway (their verified_at vanished with them),
     while retained dead cards outside the budget kept serving.
     Provisional selection -> probe retained unseen -> evict ->
     re-select backfills from the remaining stock. */
  const QUOTA = { today: 40, new: 30, ai: 40, selfhosted: 25, tools: 25, fun: 20,
    python: 20, typescript: 20, rust: 15, go: 15 };
  const selectPool = () => {
    const all = [...byName.values()].filter((it) => now - (it.last_seen || now) < 14 * DAY);
    for (const it of all) { it.score = scoreRepo(it, now); it.channels = channelTags(it); }
    all.sort((a, b) => b.score - a.score);
    const picked = new Set();
    for (const [chan, quota] of Object.entries(QUOTA)) {
      let n = 0;
      for (const it of all) {
        if (n >= quota) break;
        if ((it.channels || []).includes(chan)) { picked.add(it); n++; }
      }
    }
    /* v193 quota was a ceiling in practice: new/fun landed EXACTLY
       on quota (30/20) every pool because the remaining seats filled
       by global score, where small-channel items never win. Quota is
       a floor; reserve the last 60 seats for channel round-robin
       diversity (best remaining per channel, rotating) so small
       channels can exceed quota on merit within their lane. */
    for (const it of all) {
      if (picked.size >= 360) break;
      picked.add(it);
    }
    const lanes = Object.keys(QUOTA);
    let progressed = true;
    while (picked.size < 420 && progressed) {
      progressed = false;
      for (const chan of lanes) {
        if (picked.size >= 420) break;
        const next = all.find((it) => !picked.has(it) &&
          (it.channels || []).includes(chan));
        if (next) { picked.add(next); progressed = true; }
      }
    }
    for (const it of all) {
      if (picked.size >= 420) break;
      picked.add(it);
    }
    return [...picked].sort((a, b) => b.score - a.score).slice(0, 420);
  };
  const provisional = new Set(selectPool());
  const probeBudget = remainingMs() < 180000 ? 0 : remainingMs() < 360000 ? 30 : 80;
  const probe = [...provisional]
    .filter((it) => (it.last_seen || now) < now &&
      /* v193 no-id stock probes first regardless of verified_at:
         identity is unwitnessed until a probe adopts the id */
      (!it.id || now - (Date.parse(it.verified_at || "") || 0) > 3 * DAY))
    .sort((a, b) =>
      (a.id ? 1 : 0) - (b.id ? 1 : 0) ||
      (Date.parse(a.verified_at || "") || 0) - (Date.parse(b.verified_at || "") || 0) ||
      (a.last_seen || 0) - (b.last_seen || 0))
    .slice(0, probeBudget);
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
        if (r.id && it.id && r.id !== it.id) {
          /* name was re-registered by a different repo: old enrich
             must not transfer; treat as evict + fresh entry */
          byName.delete(it.full_name); verifiedRemoved++; continue;
        }
        { /* alive: refresh metadata from the probe, keep last_seen
             (unseen eviction still applies) and channels */
          const oldName = it.full_name;
          const fresh = normalizeRepo(r, (it.channels || [])[0] || "recommend");
          const channels = it.channels, lastSeen = it.last_seen;
          mergeFresh(it, fresh, null); /* v183 fresh id/topics win */
          it.channels = channels; it.last_seen = lastSeen;
          it.verified_at = new Date(now).toISOString(); /* v193 after identity strip */
          if (fresh.full_name !== oldName) {
            byName.delete(oldName);
            for (const [k, v] of byName) if (v !== it && v.id && v.id === fresh.id) byName.delete(k);
            byName.set(fresh.full_name, it);
          }
        }
      } catch {
        it.verified_at = new Date(now - 2 * DAY).toISOString(); /* retry ~1d at 3d gate */
      }
    }
  }));
  if (probe.length) console.log(`stock verify: probed ${probe.length}, evicted ${verifiedRemoved}`);

  let items = selectPool(); /* v189 re-select backfills probe evictions */
  /* v183 small-channel quota warning: quota seats are a floor the
     pool is supposed to meet; when a channel cannot fill even half
     its quota (query rot, topic drift), say so loudly in log+feed
     instead of silently shipping a starved channel. */
  for (const [chan, quota] of Object.entries(QUOTA)) {
    const n = items.filter((i) => (i.channels || []).includes(chan)).length;
    if (n < Math.ceil(quota / 2)) {
      warnings.push(`channel ${chan} ${n}/${quota} quota`);
      console.log(`WARNING channel ${chan} only ${n}/${quota} quota seats filled`);
    }
  }

  /* v176 gates before enrich: a doomed build must not burn up to 360
     README fetches before discovering it will keep the previous feed.
     v183: in stale-escape mode (>6h old prev) these warn instead of
     freezing the pool forever, down to the minViable floor. */
  if (searchOk < 12) {
    if (!staleEscape || items.length < minViable) {
      console.error(`search_ok=${searchOk} below gate; keeping previous feed.json`); process.exit(1);
    }
    warnings.push(`search_ok=${searchOk} below gate, publishing best-effort (stale prev)`);
    console.log(warnings[warnings.length - 1]);
  }
  if (items.length < 200 && (prev.items || []).length >= 200) {
    if (!staleEscape || items.length < minViable) {
      console.error(`pool collapsed to ${items.length}; keeping previous feed.json`);
      process.exit(1);
    }
    warnings.push(`pool shrank to ${items.length}, publishing best-effort (stale prev)`);
    console.log(warnings[warnings.length - 1]);
  }
  /* Enrich stale/missing README data, highest score first, bounded.
     v176: staleness is enriched_at only — slimPool deletes empty
     media_list, so "!Array.isArray(media_list)" re-enriched every
     no-media item every hour. enrichOne always stamps enriched_at. */
  const stale = (it) => !it.enriched_at || now - Date.parse(it.enriched_at) > 7 * DAY;
  /* v183 budget shrink: cap enrich candidates by remaining time
     (~2.5s/item at concurrency 8, keep 60s to publish) */
  const enrichCap = Math.max(0, Math.min(360,
    Math.floor(Math.max(0, remainingMs() - 60000) / 2500) * 8));
  /* v190 zhDue candidate: zh probe transient-failure back-dates
     zh_checked_at for ~1d retry, but stale() only looks at
     enriched_at (7d) so the retry never ran. zh-due items enter
     candidates too (enrichOne skips main README when fresh? it
     re-runs; bounded by enrichCap, correctness over one fetch). */
  const zhDueItem = (it) => {
    if (process.env.SKIP_ZH) return false;
    const age = it.zh_checked_at ? now - Date.parse(it.zh_checked_at) : Infinity;
    return !it.summary_zh ? age > 30 * DAY : age > 7 * DAY;
  };
  /* v192 zh stampede guard: 393/420 legacy items lack zh_checked_at,
     so zhDue alone flooded the 360 cap and starved stale enrich.
     Stale first; zh-only capped 60/build (~7 builds to clear). */
  const staleItems = items.filter(stale);
  const zhOnlyItems = items.filter((it) => !stale(it) && zhDueItem(it)).slice(0, 60);
  const candidates = [...staleItems, ...zhOnlyItems].slice(0, enrichCap);
  const zhOnlySet = new Set(zhOnlyItems);
  if (enrichCap < 360) console.log(`enrich budget shrunk to ${enrichCap} candidates (deadline)`);
  let done = 0;
  const queue = [...candidates];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      if (remainingMs() < 45000) break; /* publish what we have */
      const it = queue.shift();
      await enrichOne(it, zhOnlySet.has(it));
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
    search_incomplete: searchIncomplete,
    search_evicted: searchEvicted,
    verified_probed: probe.length, /* v188 observability: 0 = gate never fired */
    verified_retained: items.filter((i) =>
      now - (Date.parse(i.verified_at || "") || 0) <= 3 * DAY).length, /* v189 retained coverage */
    verified_removed: verifiedRemoved,
    errors,
    warnings,
    items,
  };
  /* v179 publish quality gate: a fresh-but-degraded pool (enrich
     outage, whole channels missing) used to overwrite a good pool
     and serve silently for an hour — patrol only checks age and
     guards never read feed.json. Keep the previous pool instead.
     v183 compare against prev: reject only when materially WORSE
     than what is already serving (absolute thresholds alone froze
     the pool when prev itself was degraded — every fresh build
     failed the same absolute bar), and never in stale-escape mode
     above the viable floor. */
  const chanCount = (c, list = items) => list.filter((i) => (i.channels || []).includes(c)).length;
  const prevItems = prev.items || [];
  const ratio = (n, d) => (d ? n / d : 0);
  const prevEnriched = prevItems.filter((i) => i.summary || (i.media_list || []).length).length;
  const prevMedia = prevItems.filter((i) => (i.media_list || []).length).length;
  const absoluteBad =
    feed.enriched_count < items.length * 0.7 ||
    feed.with_media < items.length * 0.35 ||
    ["today", "new", "ai", "fun"].some((c) => chanCount(c) < 5);
  const worseThanPrev = prevItems.length >= 200 && (
    ratio(feed.enriched_count, items.length) < ratio(prevEnriched, prevItems.length) - 0.15 ||
    ratio(feed.with_media, items.length) < ratio(prevMedia, prevItems.length) - 0.15 ||
    ["today", "new", "ai", "fun"].some((c) => chanCount(c) < 5 && chanCount(c, prevItems) >= 10));
  if (absoluteBad && worseThanPrev && !staleEscape) {
    console.error(`quality gate: enriched=${feed.enriched_count} media=${feed.with_media} ` +
      `today=${chanCount("today")} new=${chanCount("new")} fun=${chanCount("fun")}; keeping previous feed.json`);
    process.exit(1);
  }
  if (absoluteBad) {
    warnings.push(`quality below absolute bar (enriched=${feed.enriched_count}/${items.length} ` +
      `media=${feed.with_media}); publishing: ${staleEscape ? "stale prev" : "not worse than prev"}`);
    console.log("WARNING " + warnings[warnings.length - 1]);
  }
  /* v183 byte budget gate */
  const { text: finalText, bytes } = trimToBudget(feed);
  if (byteLen(finalText) > POOL_HARD_BYTES && prevItems.length >= 200 && !staleEscape) {
    console.error(`pool ${byteLen(finalText)}B over hard budget ${POOL_HARD_BYTES}B; keeping previous feed.json`);
    process.exit(1);
  }
  if (bytes > POOL_SOFT_BYTES) console.log(`WARNING pool ${bytes}B over soft budget ${POOL_SOFT_BYTES}B after trim`);
  await writeAtomic(OUT, finalText);
  console.log(`feed.json: ${feed.count} repos, ${feed.enriched_count} enriched, ${feed.with_media} with media, search_ok=${searchOk}, ${byteLen(finalText)}B`);
  if (feed.count < 300) console.log("WARNING: pool below 300");
}

async function enrichOnly() {
  let prev = JSON.parse(await readFile(OUT, "utf8"));
  if (!prev || typeof prev !== "object" || !Array.isArray(prev.items))
    prev = { items: [] }; /* v185 shape guard */
  const items = prev.items.filter((it) => it && typeof it.full_name === "string");
  const queue = [...items];
  let done = 0;
  /* v183 intermediate checkpoints are atomic too, and serialized
     through one chain so 24 workers cannot rename over each other
     out of order. */
  let checkpoint = Promise.resolve();
  await Promise.all(Array.from({ length: 24 }, async () => {
    while (queue.length) {
      const it = queue.shift();
      await enrichOne(it);
      if (++done % 60 === 0) {
        console.log("enriched", done, "/", items.length);
        /* v185 checkpoint must be a valid slim pool with fresh
           counts — a kill here used to leave bloated stale-count
           feed.json on disk. */
        const snapItems = JSON.parse(JSON.stringify(items));
        slimPool(snapItems);
        const snapshot = JSON.stringify({ ...prev, count: snapItems.length,
          enriched_count: snapItems.filter((i) => i.summary || (i.media_list || []).length).length,
          with_media: snapItems.filter((i) => (i.media_list || []).length).length,
          items: snapItems });
        checkpoint = checkpoint.then(() => writeAtomic(OUT, snapshot)).catch(() => {});
      }
    }
  }));
  await checkpoint;
  const now = Date.now();
  for (const it of items) it.score = scoreRepo(it, now);
  slimPool(items);
  items.sort((a, b) => b.score - a.score);
  /* v183 enrich-only must not launder generated_at: it did not
     re-search the pool, so the pool's age (patrol, fresh-skip,
     stale-escape) must keep reflecting the last real build. */
  const feed = { ...prev,
    enriched_only_at: new Date(now).toISOString(),
    count: items.length,
    enriched_count: items.filter((i) => i.summary || (i.media_list || []).length).length,
    with_media: items.filter((i) => (i.media_list || []).length).length,
    with_demo: items.filter((i) => (i.media_list || []).some((x) => x.t !== "img")).length,
    items };
  const { text, bytes } = trimToBudget(feed);
  if (bytes > POOL_HARD_BYTES) { /* v185 hard gate like main path */
    console.error(`enrich-only pool ${bytes}B over hard budget; keeping previous`);
    process.exit(1);
  }
  if (bytes > POOL_SOFT_BYTES) console.log(`WARNING pool ${bytes}B over soft budget after trim`);
  await writeAtomic(OUT, text);
  console.log(`enrich-only: ${feed.count} repos, ${feed.with_media} with media, ${feed.with_demo} with demo gif/video`);
}
/* v183 strict CLI: a typo'd flag must not silently run a full build */
const KNOWN_ARGS = new Set(["--force", "--enrich-only"]);
const unknownArgs = process.argv.slice(2).filter((a) => !KNOWN_ARGS.has(a));
if (unknownArgs.length) {
  console.error(`unknown argument(s): ${unknownArgs.join(" ")} (known: --force --enrich-only)`);
  process.exit(2);
}
if (process.argv.includes("--enrich-only")) enrichOnly().catch((e) => { console.error(e); process.exit(1); });
else main().catch((e) => { console.error(e); process.exit(1); });
