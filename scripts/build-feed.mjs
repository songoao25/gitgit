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
/* v196 pool logic module: pure merge/select/probe/enrich/slim
   decisions live in feed-logic.mjs with behavior tests; this file
   keeps network + publish side effects only. */
import { DAY, nameKey, dedupeByName, applyChannels, mergeFresh, slimPool,
  trimToBudget, QUOTA, selectPool, probeCandidates, probeStopStatus,
  enrichCandidates, validatePool, publishDecision, POOL_SCHEMA_VERSION,
  recountFeed, quarantineCandidateItems,
  cleanPrevPool, checkpointFeed, pickPoolTopFields }
  from "./feed-logic.mjs";

const OUT = new URL("../site/feed.json", import.meta.url);
const TOKEN = process.env.GITHUB_TOKEN || "";
const HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitgit-feed-builder (gitgit.songsong.win)",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};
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
/* v198 enrich rate-limit stop: probe/search stopped on 403/429,
   enrich kept hammering raw (8 workers x up to 11 names, ~3960
   doomed requests/build). One shared stop flag for main+zh. */
let enrichStopped = 0;
async function enrichOne(item, zhOnly = false) {
  if (enrichStopped) return;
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
    if (found || enrichStopped) break;
    try {
      const res = await fetch(rawRepoUrl(item.full_name, item.default_branch, name),
        { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(10000) });
      if (probeStopStatus(res.status)) { enrichStopped = res.status; sawTransient = true; break; }
      if (res.status === 404) continue;
      if (!res.ok) { sawTransient = true; continue; }
      const md = await readCapped(res);
      const parsed = parseReadme(md, item.full_name, item.default_branch, item.description);
      item.hook = parsed.hook || cleanDescription(item.description);
      delete item.hook_zh; /* v234 hook changed, zh stale */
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
  if (!zhOnly && !found && !sawTransient && !enrichStopped) { /* every candidate 404: README gone */
    definitive = true;
    item.summary = null; item.media = null; item.media_list = [];
    item.install = null; item.deploy = []; item.hook = cleanDescription(item.description);
  }
  /* Chinese README variant for zh-system detail sheets (parallel probe).
     v179 negative cache: repos with no zh README were re-probed with
     6 doomed 404s every refresh cycle (~2124 requests/cycle); probe
     at most monthly when absent, weekly refresh when present (the
     old code froze summary_zh forever once found). */
  const zhStamp = Date.parse(item.zh_checked_at || "");
  const zhAge = Number.isFinite(zhStamp) ? Date.now() - zhStamp : Infinity;
  const zhDue = !item.summary_zh ? zhAge > 30 * DAY : zhAge > 7 * DAY;
  if (zhDue && !process.env.SKIP_ZH && !enrichStopped) {
    const names = ["README.zh-CN.md", "README_CN.md", "README-zh-CN.md",
                   "README.zh.md", "README_zh-CN.md", "README-zh.md"];
    let zhDefinitive = true, zhFound = false;
    /* v183 short-circuit: probe in priority order and stop at the
       first usable zh README instead of firing all 6 requests for
       every repo that has README.zh-CN.md (the common case). */
    for (const name of names) {
      if (zhFound || enrichStopped) break;
      try {
        const r = await fetch(rawRepoUrl(item.full_name, item.default_branch, name),
          { headers: { "User-Agent": HEADERS["User-Agent"] }, signal: AbortSignal.timeout(8000) });
        if (probeStopStatus(r.status)) { enrichStopped = r.status; zhDefinitive = false; break; }
        if (r.ok) {
          const text = await readCapped(r);
          const parsed = parseReadme(text, item.full_name, item.default_branch, item.description);
          if (parsed.summary) { item.summary_zh = parsed.summary; zhFound = true; }
          continue; /* exists but unusable summary: try next name */
        }
        if (r.status !== 404) zhDefinitive = false; /* v181 transient != absent */
      } catch { zhDefinitive = false; }
    }
    /* v234 keep translated summary_zh when no zh README: deleting
       it here erased the pre-generated Chinese detail summary */
    /* v198 backdate by threshold tier: with summary_zh the due bar
       is 7d, so -29d was instantly due again (hourly 6-probe loop).
       Transient retries in ~1d in both tiers; rate-stop leaves the
       stamp untouched so the next build retries the queue. */
    if (!enrichStopped) item.zh_checked_at = new Date(zhDefinitive || zhFound ? Date.now()
      : Date.now() - (item.summary_zh ? 6 : 29) * DAY).toISOString();
  }
  if (!item.hook) item.hook = cleanDescription(item.description);
  /* v192: zh-only probe must not restamp enriched_at (393 missing
     zh stamps would synchronise the whole pool's 7d expiry). */
  if (!zhOnly) item.enriched_at = new Date(definitive ? Date.now()
    : Date.now() - 7 * DAY + 6 * 3600000).toISOString();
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
  /* v200 quarantine BEFORE fresh-skip: a fresh-but-poisoned prev
     must not skip, and one poison item must not freeze the pool.
     cleanPrevPool is the ONE cleaned-prev caliber
     (sanitizePrevItems + name dedupe + untrusted/future-stamp
     age correction) shared with the checker, so both gates
     judge the same baseline. */
  const clean = cleanPrevPool(prev, now);
  const rawPrevCount = clean.rawCount;
  prev.items = clean.items;
  const prevUntrusted = clean.untrusted;
  /* v181 fresh pool: duplicate dispatch/schedule must not re-run the
     full search+enrich burn; --force overrides for manual rebuilds */
  const prevAge = clean.prevAgeMs;
  if (!process.argv.includes("--force") && (prev.items || []).length >= 200 &&
      prevAge > 0 && prevAge < 12 * 60000 /* v300 15min cadence */) {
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
  if (clean.quarantined)
    warnings.push(`prev quarantine: ${clean.quarantined}/${rawPrevCount} dropped (${Object.entries(clean.reasons).map(([k, v]) => `${k}=${v}`).join(", ")})${prevUntrusted ? "; prev untrusted, best-effort rebuild" : ""}`);
  if (staleEscape && (prev.items || []).length)
    warnings.push(`prev pool ${Math.round(prevAge / 3600000)}h old: gates in best-effort mode`);
  /* v196 byName keyed by nameKey (lower): case-variant duplicates
     collapse, case-only renames merge instead of evicting enrich */
  let byName;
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
  }
  byName = dedupeByName(prev.items || []);
  /* Publish-decision baseline is the cleaned prev AS LOADED.
     prev.items objects are the same references search/enrich/
     slim mutate below, so deciding against prev itself compared
     the candidate partly against itself; the checker compares
     against the pre-build snapshot. Clone now, same caliber. */
  const prevForDecision = { generated_at: prev.generated_at,
    items: structuredClone(prev.items || []) };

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
          const victim = byName.get(nameKey(r.full_name)) ||
            [...byName.values()].find((v) => r.id && v.id === r.id);
          if (victim && byName.delete(nameKey(victim.full_name))) searchEvicted++;
          continue;
        }
        const fresh = normalizeRepo(r, channel);
        if (fresh.id) for (const [k, v] of byName) /* v181 renamed repo: drop old name;
             v196 lower key: case-only rename keeps the entry to merge */
          if (v.id === fresh.id && k !== nameKey(fresh.full_name)) byName.delete(k);
        const old = byName.get(nameKey(fresh.full_name));
        if (old) {
          /* v178 channel union + v183 fresh id/topics (mergeFresh) */
          mergeFresh(old, fresh, channel);
          old.last_seen = now;
        } else {
          fresh.last_seen = now;
          fresh._candidate_channels = [channel]; /* v196 candidate metadata */
          if (fresh.topics?.length > 6) fresh.topics_all = fresh.topics;
          byName.set(nameKey(fresh.full_name), fresh);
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
  const pickPool = () => selectPool(byName.values(), now, { scoreRepo, channelTags });
  const provisional = new Set(pickPool());
  const probeBudget = remainingMs() < 180000 ? 0 : remainingMs() < 360000 ? 30 : 80;
  const probe = probeCandidates(provisional, now, probeBudget);
  const probeQueue = [...probe];
  let probeAttempted = 0, probeStopped = 0; /* v196 probe 403 stop queue */
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (probeQueue.length && !probeStopped) {
      const it = probeQueue.shift();
      probeAttempted++;
      try {
        const res = await fetch(`https://api.github.com/repos/${it.full_name}`,
          { headers: HEADERS, signal: AbortSignal.timeout(10000) });
        if (res.status === 404 || res.status === 410) {
          byName.delete(nameKey(it.full_name)); verifiedRemoved++; continue;
        }
        if (probeStopStatus(res.status)) {
          /* v196 rate-limit verdict is about the token: stop the
             whole queue, leave this + queued items unstamped so
             the next build retries instead of back-dating all 80 */
          probeStopped = res.status; probeQueue.length = 0; continue;
        }
        if (!res.ok) throw new Error(`verify ${res.status}`);
        const r = await res.json();
        if (r.archived || r.disabled || r.private || r.fork) {
          byName.delete(nameKey(it.full_name)); verifiedRemoved++; continue;
        }
        it.verified_at = new Date(now).toISOString();
        if (r.id && it.id && r.id !== it.id) {
          /* name was re-registered by a different repo: old enrich
             must not transfer; treat as evict + fresh entry */
          byName.delete(nameKey(it.full_name)); verifiedRemoved++; continue;
        }
        { /* alive: refresh metadata from the probe, keep last_seen
             (unseen eviction still applies) and channels */
          const oldName = it.full_name;
          const fresh = normalizeRepo(r, (it.channels || [])[0] || "recommend");
          const channels = it.channels, lastSeen = it.last_seen;
          mergeFresh(it, fresh, null); /* v183 fresh id/topics win */
          it.channels = channels; it.last_seen = lastSeen;
          it.verified_at = new Date(now).toISOString(); /* v193 after identity strip */
          if (nameKey(fresh.full_name) !== nameKey(oldName)) {
            byName.delete(nameKey(oldName));
            for (const [k, v] of byName) if (v !== it && v.id && v.id === fresh.id) byName.delete(k);
            byName.set(nameKey(fresh.full_name), it);
          }
        }
      } catch {
        if (!probeStopped)
          it.verified_at = new Date(now - 2 * DAY).toISOString(); /* retry ~1d at 3d gate */
      }
    }
  }));
  if (probeStopped) {
    warnings.push(`stock verify stopped: GitHub ${probeStopped} after ${probeAttempted} probes`);
    console.log("WARNING " + warnings[warnings.length - 1]);
  }
  if (probe.length) console.log(`stock verify: probed ${probeAttempted}/${probe.length}, evicted ${verifiedRemoved}`);

  let items = pickPool(); /* v189 re-select backfills probe evictions */
  /* v198 channel warnings come from publishDecision (one source
     with checker) at publish time below. */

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
  const enrichCap = remainingMs() < 180000 ? 60 : remainingMs() < 360000 ? 180 : 360; /* v197 was undefined (v196 extraction dropped it): every non-fresh build crashed here, pool froze */
  const { candidates, zhOnlySet } = enrichCandidates(items, now, enrichCap,
    !!process.env.SKIP_ZH);
  if (enrichCap < 360) console.log(`enrich budget shrunk to ${enrichCap} candidates (deadline)`);
  let done = 0;
  const queue = [...candidates];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length && !enrichStopped) {
      if (remainingMs() < 45000) break; /* publish what we have */
      const it = queue.shift();
      await enrichOne(it, zhOnlySet.has(it));
      if (++done % 60 === 0) console.log("enriched", done, "/", candidates.length);
    }
  }));
  /* v234 pool pre-generated Chinese: detail must open already
     Chinese (最初版体验), not wait on visitor-IP translation
     engines that fail on mainland networks. Fill hook_zh /
     summary_zh (zh README summary still wins when present) for
     EVERY item/build (v242: 160/420 left most cards English on
     first frame when the client proxy hiccuped), highest score
     first; then only new items translate. */
  if (!process.env.SKIP_ZH) {
    const isZh = (t) => /[\u4e00-\u9fff]/.test(t || "");
    const trZh = async (text) => {
      const r = await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=" +
        encodeURIComponent(text.slice(0, 900)), { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error("gtx " + r.status);
      const out = ((await r.json())?.[0] || []).map((x) => x?.[0] || "").join("").trim();
      if (!out || !isZh(out)) throw new Error("gtx empty");
      return out;
    };
    const need = items.filter((it) =>
      (it.hook && !isZh(it.hook) && !it.hook_zh) ||
      (it.summary && !isZh(it.summary) && !it.summary_zh))
      .sort((a, b) => (b.score || 0) - (a.score || 0));
    let filled = 0;
    const tq = [...need];
    await Promise.all(Array.from({ length: 12 }, async () => {
      while (tq.length) {
        if (remainingMs() < 45000) break;
        const it = tq.shift();
        try {
          const trRetry = async (t) => {
            try { return await trZh(t); }
            catch { await new Promise((r) => setTimeout(r, 800)); return trZh(t); }
          };
          if (it.hook && !isZh(it.hook) && !it.hook_zh)
            it.hook_zh = (await trRetry(it.hook)).slice(0, 300);
          if (it.summary && !isZh(it.summary) && !it.summary_zh)
            it.summary_zh = (await trRetry(it.summary)).slice(0, 420);
          filled++;
        } catch { /* next build retries; client proxy covers meanwhile */ }
      }
    }));
    console.log(`zh pre-generated ${filled}/${need.length}`);
  }
  if (enrichStopped) {
    warnings.push(`enrich stopped: GitHub ${enrichStopped} after ${done} candidates`);
    console.log("WARNING " + warnings[warnings.length - 1]);
  }

  for (const it of items) {
    it.score = scoreRepo(it, now);
    applyChannels(it, channelTags); /* v196 candidate metadata union */
  }
  items.sort((a, b) => b.score - a.score);

  slimPool(items);
  const feed = {
    schema_version: POOL_SCHEMA_VERSION, /* v198 */
    build_kind: "full",
    generated_at: new Date().toISOString(), /* v181 completion, not start */
    source: "github-actions",
    count: items.length,
    search_ok: searchOk,
    search_incomplete: searchIncomplete,
    search_evicted: searchEvicted,
    verified_probed: probeAttempted,
    verified_probe_stopped: probeStopped, /* v196 0 = queue ran out */ /* v188 observability: 0 = gate never fired */
    verified_retained: items.filter((i) =>
      now - (Date.parse(i.verified_at || "") || 0) <= 3 * DAY).length, /* v189 retained coverage */
    verified_removed: verifiedRemoved,
    enrich_stopped: enrichStopped, /* v198 0 = ran out */
    errors,
    warnings,
    items,
  };
  recountFeed(feed); /* v200 one counter */
  /* v198 publish decision single source (feed-logic): build and
     checker now reach the same verdict; hard schema invariants
     validatePool always block. */
  /* v205 poison item quarantine before gates (see feed-logic) */
  const quarantined = quarantineCandidateItems(feed, { now: Date.now() });
  if (quarantined.length) { const w = `quarantined ${quarantined.length} poison items: ${quarantined.slice(0, 5).join(",")}`;
    warnings.push(w); console.log("WARNING " + w); }
  const decision = publishDecision(feed, prevForDecision, prevAge);
  for (const w of decision.warn) { warnings.push(w); console.log("WARNING " + w); }
  const schema = validatePool(feed, { now: Date.now() }); /* v202 build-start now rejected >5min builds */
  if (decision.block.length || schema.fail.length) {
    console.error("publish gate: " + [...decision.block, ...schema.fail].join("; ") +
      "; keeping previous feed.json");
    process.exit(1);
  }
  /* v200 trim, then RE-validate what will actually be written;
     the 900k hard line is unconditional (same semantics as
     checker — stale-escape writing over it froze the commit) */
  const { text: finalText, bytes } = trimToBudget(feed, POOL_SOFT_BYTES);
  const postSchema = validatePool(feed, { now: Date.now(), bytes });
  const postDecision = publishDecision(feed, prevForDecision, prevAge);
  if (postSchema.fail.length || postDecision.block.length) {
    console.error("post-trim gate: " +
      [...postDecision.block, ...postSchema.fail].join("; ") +
      "; keeping previous feed.json");
    process.exit(1);
  }
  if (bytes > POOL_HARD_BYTES) {
    console.error(`pool ${bytes}B over hard budget ${POOL_HARD_BYTES}B; keeping previous feed.json`);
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
  /* v200 same quarantine as main: enrich-only must not write
     poison back under a fresh schema_version. Cleaned-prev
     caliber also dedupes by name up front: duplicate-name stock
     used to ride into checkpoints/final, where quarantine then
     dropped BOTH copies. Seed missing last_seen from the pool's
     own generated_at (main's migration caliber), never now. */
  const items = cleanPrevPool(prev).items;
  const prevGen = Date.parse(prev.generated_at || "") || Date.now();
  for (const it of items) if (!it.last_seen) it.last_seen = prevGen;
  const queue = [...items];
  let done = 0, checkpointWarned = false;
  /* v183 intermediate checkpoints are atomic too, and serialized
     through one chain so 24 workers cannot rename over each other
     out of order. */
  let checkpoint = Promise.resolve();
  await Promise.all(Array.from({ length: 8 }, async () => { /* v198 same queue discipline */
    while (queue.length && !enrichStopped && remainingMs() > 45000) {
      const it = queue.shift();
      await enrichOne(it);
      if (++done % 60 === 0) {
        console.log("enriched", done, "/", items.length);
        /* Checkpoint is validated BEFORE it may land
           (checkpointFeed: dedupe, known top fields only, slim,
           recount, poison quarantine, schema + quality floor).
           An invalid snapshot writes nothing — the previous pool
           stays on disk instead of damage the final gate then
           fails on after the fact. */
        const snap = checkpointFeed(prev, items, Date.now(),
          { enrichStopped });
        if (snap.text) {
          if (snap.dropped.length)
            console.log(`WARNING checkpoint quarantined ${snap.dropped.length} poison items`);
          checkpoint = checkpoint.then(() => writeAtomic(OUT, snap.text)).catch(() => {});
        } else if (!checkpointWarned) {
          checkpointWarned = true;
          console.log("WARNING checkpoint skipped (keeping previous pool): " +
            snap.fail.slice(0, 5).join("; "));
        }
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
  /* Known top fields only: unknown fields inherited from prev
     used to fail the final gate (or worse, ride checkpoints).
     enriched_only_at is a declared top field (POOL_TOP_FIELDS),
     stamped here and validated like any other stamp. */
  const feed = { ...pickPoolTopFields(prev),
    schema_version: POOL_SCHEMA_VERSION, build_kind: "enrich-only",
    /* v198 stale observations from the last full build must not
       pose as current: enrich-only did not search or probe. */
    search_ok: null, search_incomplete: null, search_evicted: null,
    verified_probed: null, verified_probe_stopped: null,
    verified_retained: null, verified_removed: null,
    enrich_stopped: enrichStopped,
    enriched_only_at: new Date(now).toISOString(),
    count: items.length,
    items };
  if (!Array.isArray(feed.errors) ||
      feed.errors.some((e) => typeof e !== "string")) feed.errors = [];
  if (feed.warnings != null && (!Array.isArray(feed.warnings) ||
      feed.warnings.some((e) => typeof e !== "string"))) delete feed.warnings;
  recountFeed(feed);
  const quarantined2 = quarantineCandidateItems(feed, { now }); /* v205 */
  if (quarantined2.length) console.log(`WARNING quarantined ${quarantined2.length} poison items (enrich-only)`);
  const { text, bytes } = trimToBudget(feed, POOL_SOFT_BYTES);
  const postSchema = validatePool(feed, { now, bytes }); /* v200 */
  /* Absolute quality floor, same as checkpoint/main: an
     enrich-only run that ends zero-enriched must not overwrite
     the previous pool (trim shedding summaries counts too). */
  const floor = publishDecision(feed, { items: [] }, Infinity);
  if (postSchema.fail.length || floor.block.length) {
    console.error("enrich-only post-trim gate: " +
      [...floor.block, ...postSchema.fail].join("; ") +
      "; keeping previous feed.json");
    process.exit(1);
  }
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
