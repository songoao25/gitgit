/* gitgit-feed Worker: builds the daily recommendation snapshot.
   Cron every 6h (Beijing 02:00/08:00/14:00/20:00). Fetches GitHub Search
   across intent channels, enriches repos from their README (hook sentence,
   demo media, install command), scores them, stores the snapshot in KV.
   Pages /api/feed reads the snapshot. No GitHub token: unauthenticated
   search + raw README fetches, budgeted under the 50-subrequest limit
   (6 searches + <=34 README fetches per run; enrichment accumulates
   across runs via the merged snapshot). */
import { parseReadme, cleanDescription, scoreRepo, channelTags, normalizeRepo } from "./enrich.js";

const DAY = 86400000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const beijingDate = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const GH_HEADERS = { Accept: "application/vnd.github+json", "User-Agent": "gitgit-feed (gitgit.songsong.win)" };

function queries() {
  const rot = Math.floor(Date.now() / (6 * 3600000));
  const pick = (arr) => arr[rot % arr.length];
  return [
    ["recommend", `stars:>300 pushed:>${iso(21)} created:>${iso(730)}`],
    ["new", `created:>${iso(14)} stars:>20`],
    ["ai", `topic:${pick(["llm", "ai-agent", "machine-learning", "mcp"])} stars:>200 pushed:>${iso(60)}`],
    ["selfhosted", `topic:self-hosted stars:>200 pushed:>${iso(90)}`],
    ["tools", `topic:${pick(["developer-tools", "cli", "terminal"])} stars:>200 pushed:>${iso(60)}`],
    ["fun", `topic:${pick(["game", "creative-coding", "emulator", "generative-art"])} stars:>200 pushed:>${iso(90)}`],
  ];
}

async function searchRepos(q) {
  const res = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`,
    { headers: GH_HEADERS }
  );
  if (!res.ok) throw new Error(`search ${res.status}`);
  const data = await res.json();
  return data.items || [];
}

async function enrichOne(item) {
  const url = `https://raw.githubusercontent.com/${item.full_name}/${item.default_branch}/README.md`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": GH_HEADERS["User-Agent"] } });
    if (res.ok) {
      const md = (await res.text()).slice(0, 300000);
      const parsed = parseReadme(md, item.full_name, item.default_branch);
      item.hook = parsed.hook || cleanDescription(item.description);
      item.summary = parsed.summary;
      item.media = parsed.media;
      item.install = parsed.install;
    }
  } catch { /* keep metadata-only */ }
  if (!item.hook) item.hook = cleanDescription(item.description);
  item.enriched_at = new Date().toISOString();
  item.enrich_v = 3;
}

export async function buildSnapshot(env) {
  const now = Date.now();
  const prevRaw = await env.GITGIT_KV.get("snapshot:v2");
  const prev = prevRaw ? JSON.parse(prevRaw) : { items: [] };
  const byName = new Map();
  for (const it of prev.items || []) byName.set(it.full_name, it);

  const errors = [];
  let searchOk = 0;
  for (const [channel, q] of queries()) {
    try {
      const repos = await searchRepos(q);
      searchOk++;
      for (const r of repos) {
        const fresh = normalizeRepo(r, channel);
        const old = byName.get(fresh.full_name);
        if (old) {
          const keep = { hook: old.hook, media: old.media, install: old.install, summary: old.summary, enriched_at: old.enriched_at };
          Object.assign(old, fresh, keep);
          old.channels = [...new Set([...(old.channels || []), channel])];
          old.last_seen = now;
        } else {
          fresh.last_seen = now;
          byName.set(fresh.full_name, fresh);
        }
      }
    } catch (e) {
      errors.push(`${channel}: ${e.message}`);
    }
  }

  let items = [...byName.values()].filter((it) => now - (it.last_seen || now) < 21 * DAY);
  for (const it of items) it.score = scoreRepo(it, now);

  // Enrich the highest-value repos that lack fresh README data.
  const stale = (it) => !it.enriched_at || it.enrich_v !== 3 || now - Date.parse(it.enriched_at) > 7 * DAY;
  const candidates = items.filter(stale).sort((a, b) => b.score - a.score).slice(0, 34);
  let enrichedNow = 0;
  for (const it of candidates) {
    await enrichOne(it);
    enrichedNow++;
  }

  for (const it of items) {
    it.score = scoreRepo(it, now);
    it.channels = channelTags(it);
  }
  items.sort((a, b) => b.score - a.score);
  items = items.slice(0, 260);

  const snapshot = {
    generated_at: new Date(now).toISOString(),
    date: beijingDate(),
    count: items.length,
    enriched_count: items.filter((i) => i.enriched_at).length,
    with_media: items.filter((i) => i.media).length,
    search_ok: searchOk,
    errors,
    items,
  };
  await env.GITGIT_KV.put("snapshot:v2", JSON.stringify(snapshot));
  await env.GITGIT_KV.put("meta:last_run", JSON.stringify({
    generated_at: snapshot.generated_at, date: snapshot.date,
    count: snapshot.count, enriched_count: snapshot.enriched_count,
    with_media: snapshot.with_media, search_ok: searchOk, errors,
  }));
  return snapshot;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(buildSnapshot(env));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/refresh" && request.method === "POST") {
      const token = request.headers.get("x-refresh-token") || "";
      if (!env.REFRESH_TOKEN || token !== env.REFRESH_TOKEN) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const snap = await buildSnapshot(env);
      return Response.json({
        ok: true, generated_at: snap.generated_at, date: snap.date,
        count: snap.count, enriched_count: snap.enriched_count,
        with_media: snap.with_media, search_ok: snap.search_ok, errors: snap.errors,
      });
    }
    const meta = await env.GITGIT_KV.get("meta:last_run");
    return Response.json({
      service: "gitgit-feed",
      cron_utc: "0 18,0,6,12 * * *",
      cron_beijing: "02:00 / 08:00 / 14:00 / 20:00",
      last_run: meta ? JSON.parse(meta) : null,
    });
  },
};
