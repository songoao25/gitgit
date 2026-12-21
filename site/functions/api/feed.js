/* gitgit /api/feed — reads the daily snapshot built by the gitgit-feed
   Worker (cron every 6h, stored in KV). Ordering: recommendation score
   with a date-seeded shuffle (stable within a day, fresh batch tomorrow),
   diversity pass so the same owner/language never刷屏 consecutively.
   Logged-in users get ranking weighted by their starred languages/topics
   and already-starred repos excluded. Snapshot missing/stale -> realtime
   GitHub Search fallback -> seed data. Response carries source +
   generated_at so freshness is verifiable. */
import { getSession, getStarred, json, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

const DAY = 86400000;
const iso = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
const beijingDate = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const PAGE_SIZE = 12;

const CHANNELS = ["recommend", "today", "new", "ai", "selfhosted", "tools", "fun", "python", "typescript", "rust", "go", "hot"];
const FALLBACK_QUERIES = {
  recommend: () => `stars:>300 pushed:>${iso(21)} created:>${iso(730)}`,
  hot: () => `stars:>300 pushed:>${iso(21)} created:>${iso(730)}`,
  today: () => `created:>${iso(30)} stars:>50`,
  new: () => `created:>${iso(14)} stars:>20`,
  ai: () => `topic:llm stars:>200 pushed:>${iso(60)}`,
  selfhosted: () => `topic:self-hosted stars:>200 pushed:>${iso(90)}`,
  tools: () => `topic:developer-tools stars:>200 pushed:>${iso(60)}`,
  fun: () => `topic:game stars:>200 pushed:>${iso(90)}`,
  python: () => `language:Python stars:>200 pushed:>${iso(60)}`,
  typescript: () => `language:TypeScript stars:>200 pushed:>${iso(60)}`,
  rust: () => `language:Rust stars:>200 pushed:>${iso(60)}`,
  go: () => `language:Go stars:>200 pushed:>${iso(60)}`,
};

const SEED = [
  ["facebook/react", "The library for web and native user interfaces.", 228000, 46000, "JavaScript"],
  ["microsoft/vscode", "Visual Studio Code", 164000, 29000, "TypeScript"],
  ["ollama/ollama", "Get up and running with large language models.", 130000, 10000, "Go"],
  ["immich-app/immich", "High performance self-hosted photo and video management solution.", 60000, 4000, "TypeScript"],
].map(([full, description, stars, forks, language]) => ({
  full_name: full, name: full.split("/")[1], owner: full.split("/")[0],
  avatar: `https://github.com/${full.split("/")[0]}.png?size=80`,
  description, hook: description, media: null, stars, forks, language,
  topics: [], license: null, created_at: null, pushed_at: null,
  url: `https://github.com/${full}`, channels: ["recommend"], score: 50,
}));

function hashRand(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000;
}

function filterChannel(items, channel) {
  const now = Date.now();
  if (channel === "recommend" || channel === "hot") return items;
  if (channel === "today") {
    return items.filter((it) => {
      const age = it.created_at ? (now - Date.parse(it.created_at)) / DAY : 999;
      const pushed = it.pushed_at ? (now - Date.parse(it.pushed_at)) / DAY : 999;
      return age <= 45 || pushed <= 3;
    });
  }
  return items.filter((it) => (it.channels || []).includes(channel));
}

function orderItems(items, channel, dateSeed, personal) {
  const now = Date.now();
  const scored = items.map((it) => {
    let w = (it.score || scoreRepo(it, now)) * (0.72 + 0.56 * hashRand(`${dateSeed}:${channel}:${it.full_name}`));
    if (channel === "today" && it.created_at) {
      const age = Math.max(1, (now - Date.parse(it.created_at)) / DAY);
      w += Math.min(40, Math.log10(it.stars / age + 1) * 18);
    }
    if (personal) {
      const langW = it.language ? (personal.langs[it.language.toLowerCase()] || 0) : 0;
      const topicW = (it.topics || []).reduce((n, t) => n + (personal.topics[t] || 0), 0);
      w *= 1 + Math.min(0.5, langW * 0.04) + Math.min(0.3, topicW * 0.02);
    }
    if (!it.media) w *= 0.92; // demo media刷起来更像内容，轻微优先
    return { it, w };
  }).sort((a, b) => b.w - a.w);

  // diversity: avoid same owner back-to-back, same language 3 in a row
  const out = [];
  const pool = scored.map((s) => s.it);
  while (pool.length) {
    let idx = pool.findIndex((it) => {
      const prev = out[out.length - 1];
      const prev2 = out[out.length - 2];
      if (prev && it.owner === prev.owner) return false;
      if (prev && prev2 && it.language && it.language === prev.language && it.language === prev2.language) return false;
      return true;
    });
    if (idx < 0) idx = 0;
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

function slim(it) {
  const { summary, install, last_seen, default_branch, ...rest } = it;
  return rest;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let channel = url.searchParams.get("channel") || "recommend";
  if (!CHANNELS.includes(channel)) channel = "recommend";
  const page = Math.min(Math.max(parseInt(url.searchParams.get("page") || "1", 10) || 1, 1), 20);

  let items = null;
  let source = "seed";
  let generatedAt = null;

  if (env.GITGIT_KV) {
    try {
      const raw = await env.GITGIT_KV.get("snapshot:v2");
      if (raw) {
        const snap = JSON.parse(raw);
        const ageH = (Date.now() - Date.parse(snap.generated_at)) / 3600000;
        const filtered = filterChannel(snap.items || [], channel);
        if (filtered.length >= 8 && ageH < 48) {
          items = filtered;
          source = "snapshot";
          generatedAt = snap.generated_at;
        }
      }
    } catch { /* fall through */ }
  }

  if (!items) {
    try {
      const q = encodeURIComponent(FALLBACK_QUERIES[channel]());
      const gh = await fetch(
        `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=30`,
        { headers: GH_HEADERS }
      );
      if (gh.ok) {
        const data = await gh.json();
        items = (data.items || []).map((r) => {
          const it = normalizeRepo(r, channel);
          it.hook = cleanDescription(it.description);
          it.score = scoreRepo(it);
          it.channels = channelTags(it);
          return it;
        });
        if (items.length) { source = "github-live"; generatedAt = new Date().toISOString(); }
      }
    } catch { /* seed below */ }
  }
  if (!items || !items.length) { items = SEED; source = "seed"; }

  let personal = null;
  const sess = await getSession(env, request);
  if (sess) {
    try {
      personal = await getStarred(env, sess);
      const starredSet = new Set(personal.names);
      const unstarred = items.filter((it) => !starredSet.has(it.full_name));
      if (unstarred.length >= 8) items = unstarred;
    } catch { personal = null; }
  }

  const ordered = orderItems(items, channel, beijingDate(), personal);
  const start = (page - 1) * PAGE_SIZE;
  const pageItems = ordered.slice(start, start + PAGE_SIZE).map(slim);

  return json({
    channel, page, source,
    generated_at: generatedAt,
    date: beijingDate(),
    personalized: !!personal,
    total: ordered.length,
    has_more: start + PAGE_SIZE < ordered.length,
    items: pageItems,
  }, 200, { "Cache-Control": sess ? "private, no-store" : "public, max-age=300" });
}
