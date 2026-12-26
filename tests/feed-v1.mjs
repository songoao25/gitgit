// Feed v1 Worker contract + failure semantics (isolated D1/KV/upstream mocks).
// Run: node tests/feed-v1.mjs
import worker, { sync, parseSince, parseMore, parseLive, hashStr, makeFreshItems, harvestStep, harvestQueriesFor } from "../feed-worker/src/index.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  console.log((ok ? "PASS " : "FAIL ") + name + (ok || !extra ? "" : "  [" + extra + "]"));
  if (ok) pass++; else fail++;
};

function makeEnv() {
  const kv = new Map();
  const meta = { row: null };
  const fresh = new Map();
  const tombs = new Map();
  const discovery = [];
  const harvest = new Map();
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const db = {
    prepare(sql) {
      const q = norm(sql);
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async first() {
          if (q.startsWith("SELECT * FROM feed_v1_meta")) return meta.row ? { ...meta.row } : null;
          if (q.startsWith("SELECT value FROM feed_v1_harvest")) {
            const v = harvest.get(String(args[0] || "cursor"));
            return v == null ? null : { value: v };
          }
          if (q.startsWith("SELECT count(*) AS n FROM feed_v1_discovery")) return { n: discovery.length };
          return null;
        },
        async all() {
          if (q.startsWith("SELECT id, full_name, changed_revision, body FROM feed_v1_fresh"))
            return { results: [...fresh.values()].map((r) => ({ ...r })) };
          if (q.startsWith("SELECT body FROM feed_v1_fresh WHERE changed_revision > ?")) {
            const since = Number(args[0]);
            return { results: [...fresh.values()].filter((r) => r.changed_revision > since)
              .sort((a, b) => a.changed_revision - b.changed_revision || String(a.id).localeCompare(String(b.id)))
              .map((r) => ({ body: r.body })) };
          }
          if (q.startsWith("SELECT id FROM feed_v1_discovery WHERE id IN")) {
            const ids = new Set(args.map(String));
            return { results: discovery.filter((d) => ids.has(String(d.id))).map((d) => ({ id: d.id })) };
          }
          if (q.startsWith("SELECT seq, id, body FROM feed_v1_discovery")) {
            let before = null, like = null, lim = 100;
            if (args.length === 3) { before = Number(args[0]); like = String(args[1]); lim = Number(args[2]); }
            else { like = String(args[0]); lim = Number(args[1]); }
            const needle = like.slice(1, -1);
            return { results: discovery
              .filter((d) => (before == null || d.seq < before) && (!like || d.channels.includes(needle)))
              .sort((a, b) => b.seq - a.seq).slice(0, lim)
              .map((d) => ({ seq: d.seq, id: d.id, body: d.body })) };
          }
          if (q.startsWith("SELECT id FROM feed_v1_tombstones WHERE revision > ?")) {
            const since = Number(args[0]);
            return { results: [...tombs.values()].filter((r) => r.revision > since) };
          }
          return { results: [] };
        },
        async run() {
          if (q.startsWith("INSERT INTO feed_v1_meta")) {
            const cols = ["revision", "generated_at", "checked_at", "stale", "min_delta_since", "pool_etag",
              "pool_hash", "pool_generated_at", "pool_ids", "pool_checked_at", "fresh_hash",
              "fresh_generated_at", "fresh_checked_at", "last_error"];
            const row = { id: 1 };
            cols.forEach((c, i) => { row[c] = args[i]; });
            meta.row = row;
            return { success: true };
          }
          if (q.startsWith("INSERT INTO feed_v1_fresh")) {
            fresh.set(String(args[0]), { id: String(args[0]), full_name: args[1], changed_revision: args[2], body: args[3] });
            return { success: true };
          }
          if (q.startsWith("DELETE FROM feed_v1_fresh")) { fresh.delete(String(args[0])); return { success: true }; }
          if (q.startsWith("INSERT INTO feed_v1_tombstones")) {
            tombs.set(String(args[0]), { id: String(args[0]), full_name: args[1], revision: args[2] });
            return { success: true };
          }
          if (q.startsWith("DELETE FROM feed_v1_tombstones")) {
            const cut = Number(args[0]);
            for (const [k, v] of tombs) if (v.revision <= cut) tombs.delete(k);
            return { success: true };
          }
          if (q.startsWith("INSERT OR IGNORE INTO feed_v1_discovery")) {
            if (discovery.some((d) => String(d.id) === String(args[0]))) return { success: true, meta: { changes: 0 } };
            const seq = discovery.reduce((m, d) => Math.max(m, d.seq), 0) + 1;
            discovery.push({ seq, id: String(args[0]), full_name: args[1], channels: String(args[2]), body: String(args[3]), discovered_at: args[4] });
            return { success: true, meta: { changes: 1 } };
          }
          if (q.startsWith("INSERT INTO feed_v1_harvest")) {
            harvest.set("cursor", String(args[0]));
            return { success: true };
          }
          return { success: true };
        },
      };
      return st;
    },
    async batch(stmts) { const out = []; for (const s of stmts) out.push(await s.run()); return out; },
  };
  return {
    FEED_ADMIN_KEY: "test-admin",
    FEED_KV: {
      async get(k) { return kv.has(k) ? kv.get(k) : null; },
      async put(k, v) { kv.set(k, String(v)); },
      _kv: kv,
    },
    DB: db,
    _meta: meta, _fresh: fresh, _tombs: tombs, _discovery: discovery, _harvest: harvest,
  };
}

function poolFeed(ids, generatedAt) {
  return {
    generated_at: generatedAt,
    items: ids.map((id) => ({
      id, full_name: "pool" + id + "/repo" + id, name: "repo" + id, owner: "pool" + id,
      avatar: "https://avatars.githubusercontent.com/u/" + (100 + id) + "?v=4",
      description: "pool repo " + id, stars: 1000 - id, forks: 10, language: "Go",
      topics: ["tools"], license: "MIT", created_at: "2025-01-01T00:00:00Z",
      pushed_at: "2026-12-25T00:00:00Z", default_branch: "main",
      homepage: "https://example.com/" + id, channels: ["recommend", "tools"], hook: "Pool hook " + id,
      media_list: [], score: 50, install: "go install example.com/" + id + "@latest",
      source_label: null,
    })),
  };
}
function rawRepo(id, desc = "fresh repo " + id) {
  return {
    id, full_name: "fresh" + id + "/project" + id, name: "project" + id,
    owner: { login: "fresh" + id, avatar_url: "https://avatars.githubusercontent.com/u/" + (500 + id) + "?v=4" },
    description: desc, stargazers_count: 60 + id, forks_count: 3, language: "TypeScript",
    topics: ["ai"], license: { spdx_id: "MIT" }, created_at: "2026-12-25T01:00:00Z",
    pushed_at: "2026-12-26T01:00:00Z", default_branch: "main", homepage: "",
  };
}

const POOL_IDS = Array.from({ length: 60 }, (_, i) => 1000 + i);
const state = {
  created: [rawRepo(2), rawRepo(1)],
  pushed: [rawRepo(1), rawRepo(3)],
  pool: poolFeed(POOL_IDS, "2026-12-26T04:00:00Z"),
  rawEtag: '"pool-1"', rawNotModified: false, failRaw: false, failSearch: false, partial: false,
  searchCalls: 0, rawCalls: 0,
};
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith("https://api.github.com/search/repositories")) {
    state.searchCalls++;
    if (state.failSearch) return new Response("rate limited", { status: 429 });
    const q = new URL(u).searchParams.get("q") || "";
    if (state.partial && q.startsWith("pushed:")) return new Response("bad gateway", { status: 502 });
    const list = q.startsWith("created:") ? state.created : state.pushed;
    return new Response(JSON.stringify({ items: list }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (u.includes("raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json")) {
    state.rawCalls++;
    if (state.failRaw) throw new TypeError("network down");
    if (state.rawNotModified && opts.headers && opts.headers["If-None-Match"] === state.rawEtag) {
      return new Response(null, { status: 304 });
    }
    return new Response(JSON.stringify(state.pool), { status: 200, headers: { etag: state.rawEtag } });
  }
  throw new Error("unexpected fetch: " + u);
};

const env = makeEnv();
let t = Date.parse("2026-12-26T05:00:00Z");
const getV1 = async (qs = "") => {
  const res = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1" + qs), env);
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
};

/* 1. bootstrap */
let r = await sync(env, { now: t });
check("bootstrap sync ok revision 1", r.ok && r.revision === 1 && r.initialized === true, JSON.stringify(r));
check("bootstrap stores pool KV", JSON.parse(env.FEED_KV._kv.get("feed.json")).items.length === 60);
check("bootstrap fresh rows = 3 fresh-only", env._fresh.size === 3, "got " + env._fresh.size);
let v = await getV1();
check("snapshot: 200 schema/revision/base", v.status === 200 && v.body.schema === 1 && v.body.revision === 1 && v.body.base_revision === null, JSON.stringify(v.body?.schema));
check("snapshot merges pool + fresh-only (63)", v.body.items.length === 63, "got " + v.body.items?.length);
check("snapshot fresh item has source_label fresh", v.body.items.some((it) => it.id === 1 && it.source_label === "fresh"));
let d = await getV1("?since=1");
check("same revision => empty delta", d.status === 200 && d.body.base_revision === 1 && d.body.items.length === 0 && d.body.removed_ids.length === 0, JSON.stringify(d.body));
check("bad since rejected 400", (await getV1("?since=abc")).status === 400);
check("unknown param rejected 400", (await getV1("?foo=1")).status === 400);
check("future since => snapshot (base null)", (await getV1("?since=999")).body.base_revision === null);

/* 2. no-change tick */
let calls = state.searchCalls;
t += 60000;
r = await sync(env, { now: t });
check("no-change tick keeps revision 1", r.revision === 1 && r.freshChanged === false, JSON.stringify(r));
check("no-change tick makes exactly 2 fresh searches (no discovery harvest)", state.searchCalls - calls === 2, "calls " + (state.searchCalls - calls));
check("no-change tick refreshes checked_at", env._meta.row.checked_at === new Date(t).toISOString());

/* 3. N -> N+1 fresh */
state.created = [rawRepo(4), ...state.created];
t += 60000;
r = await sync(env, { now: t });
check("new fresh item bumps revision to 2", r.revision === 2 && r.freshChanged === true, JSON.stringify(r));
d = await getV1("?since=1");
check("delta since 1 carries new item id 4", d.body.base_revision === 1 && d.body.revision === 2 && d.body.items.some((it) => it.id === 4));
check("delta items have no internal changed_revision", d.body.items.every((it) => !("changed_revision" in it)));
check("delta since 2 empty", (await getV1("?since=2")).body.items.length === 0);
v = await getV1();
check("snapshot now 64 items", v.body.items.length === 64, "got " + v.body.items.length);
check("GET /api/fresh serves fresh-only no-store", await (async () => {
  const res = await worker.fetch(new Request("https://gitgit.songsong.win/api/fresh"), env);
  const b = await res.json();
  return res.status === 200 && res.headers.get("cache-control") === "no-store" && b.items.length === 4;
})());

/* 4. 429 failure keeps N, stale flag, no timestamp forgery */
const revBefore = env._meta.row.revision, genBefore = env._meta.row.generated_at, checkedBefore = env._meta.row.checked_at;
state.failSearch = true;
t += 60000;
r = await sync(env, { now: t });
check("429 keeps revision N", r.revision === revBefore && env._meta.row.revision === revBefore);
check("429 marks stale", r.stale === true && Number(env._meta.row.stale) === 1);
check("429 keeps generated_at/checked_at", env._meta.row.generated_at === genBefore && env._meta.row.checked_at === checkedBefore);
check("429 leaves fresh rows intact", env._fresh.size === 4);
v = await getV1("?since=2");
check("429 response still serves old delta", v.body.revision === revBefore && v.body.items.length === 0);
state.failSearch = false;

/* 5. partial (one search fails) must not delete/tombstone or bump */
const rowsBefore = env._fresh.size;
state.partial = true;
t += 60000;
r = await sync(env, { now: t });
check("partial failure keeps revision", r.revision === revBefore && r.stale === true, JSON.stringify(r));
check("partial failure leaves rows/tombstones", env._fresh.size === rowsBefore && env._tombs.size === 0);
state.partial = false;

/* 6. recovery with N+1 */
state.created = [rawRepo(5), ...state.created];
t += 60000;
r = await sync(env, { now: t });
check("recovery bumps to N+1 (rev 3) and clears stale", r.revision === 3 && r.stale === false, JSON.stringify(r));
d = await getV1("?since=2");
check("recovery delta since 2 includes id 5", d.body.items.some((it) => it.id === 5) && d.body.removed_ids.length === 0);

/* 7. tombstones on complete fresh removal */
state.created = state.created.filter((x) => x.id !== 4);
state.pushed = state.pushed.filter((x) => x.id !== 4);
t += 60000;
r = await sync(env, { now: t });
check("removed fresh item bumps revision 4", r.revision === 4, JSON.stringify(r));
check("removed fresh row deleted + tombstone", !env._fresh.has("4") && env._tombs.has("4"));
d = await getV1("?since=3");
check("delta since 3 tombstone removed_ids [4]", d.body.removed_ids.includes(4), JSON.stringify(d.body.removed_ids));
check("snapshot no longer has id 4", (await getV1()).body.items.every((it) => it.id !== 4));

/* 8. raw pool ETag 304 avoids parsing */
state.rawNotModified = true;
const rawCallsBefore = state.rawCalls;
t += 60000;
r = await sync(env, { now: t });
check("304 pool tick ok no revision bump", r.ok && r.revision === 4 && r.poolChanged === false);
check("pool conditional request sent", state.rawCalls === rawCallsBefore + 1);

/* 9. pool update forces snapshot for old cursors; fresh item joining pool dedupes */
state.rawNotModified = false;
state.pool = poolFeed([1, ...POOL_IDS], "2026-12-26T05:06:00Z");
state.rawEtag = '"pool-2"';
t += 60000;
r = await sync(env, { now: t });
check("pool update bumps revision", r.poolChanged === true && r.revision >= 5, JSON.stringify(r));
check("fresh row that joined pool is removed", !env._fresh.has("1"));
const oldCursor = await getV1("?since=3");
check("old cursor < pool-change revision => snapshot", oldCursor.body.base_revision === null, "base=" + oldCursor.body.base_revision);
const snapNow = await getV1();
check("snapshot dedupes joined item (id 1 once, from pool)", snapNow.body.items.filter((it) => it.id === 1).length === 1 && snapNow.body.items.find((it) => it.id === 1).full_name.startsWith("pool1/"));
check("same-revision cursor => empty delta", (await getV1("?since=" + r.revision)).body.items.length === 0);

/* 10. raw failure falls back to KV pool and marks stale without revision change */
const revNow = env._meta.row.revision;
state.failRaw = true;
state.failSearch = true;
t += 60000;
r = await sync(env, { now: t });
check("both upstreams down => stale, same revision", r.stale === true && r.revision === revNow && env._meta.row.revision === revNow);
check("feed.json still served from KV", await (async () => {
  const res = await worker.fetch(new Request("https://gitgit.songsong.win/feed.json"), env);
  const b = await res.json();
  return res.status === 200 && res.headers.get("x-feed-source") === "kv" && b.items.length === 61;
})());
state.failRaw = false;
state.failSearch = false;

/* 11. /feed.json ETag 304 */
const feedRes = await worker.fetch(new Request("https://gitgit.songsong.win/feed.json"), env);
const etag = feedRes.headers.get("etag");
check("feed.json has etag", !!etag, String(etag));
const notMod = await worker.fetch(new Request("https://gitgit.songsong.win/feed.json", { headers: { "If-None-Match": etag } }), env);
check("feed.json If-None-Match => 304", notMod.status === 304);

/* 12. /api/feed/v1 caching + unknown path 404 */
check("v1 response no-store not forced; has json type", (await getV1()).headers.get("content-type").includes("application/json"));
check("unknown path 404", (await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1x"), env)).status === 404);

/* 13. pure helper checks */
check("parseSince accepts only digits", parseSince(new URL("https://x/?since=0")).since === 0 && !parseSince(new URL("https://x/?since=-1")).ok);
check("hashStr stable/distinct", hashStr("a") !== hashStr("b") && hashStr("a") === hashStr("a"));
const reused = makeFreshItems([[rawRepo(9)]], [{ id: 9, full_name: "fresh9/project9", description: "fresh repo 9", topics: ["ai"], owner: "fresh9", name: "project9", language: "TypeScript", license: "MIT", stars: 1, channels: ["recommend"] }], new Set());
check("fresh cache reuse keeps item and updates stars", reused.items.length === 1 && reused.items[0].stars === 69, JSON.stringify(reused.items[0]?.stars));
const dropped = makeFreshItems([[{ ...rawRepo(9), description: "falun dafa" }]], [], new Set());
check("sensitive filter drops new item", dropped.items.length === 0, "got " + dropped.items.length);

/* 14. discovery harvest + ?more= paging + admin import */
state.failSearch = false; state.failRaw = false; state.partial = false;
check("parseMore validates params", parseMore(new URL("https://x/?more=1&channel=recommend&limit=5&before=99")).ok && !parseMore(new URL("https://x/?more=0")).ok && !parseMore(new URL("https://x/?more=1&since=2")).ok && !parseMore(new URL("https://x/?more=1&channel=BAD!")).ok);
check("harvest queries cover channels and are dated", harvestQueriesFor(Date.parse("2026-12-26T05:00:00Z")).length >= 20 && harvestQueriesFor(Date.parse("2026-12-26T05:00:00Z"))[0].q.includes("created:>2026-12-24"));
// isolate a clean discovery corpus, then put a never-seen repo at the top
env._discovery.length = 0;
state.created = [{ ...rawRepo(999), forks_count: 25, description: "a brand new discovery repo for pull refresh" }];
env._harvest.set("cursor", JSON.stringify({ qi: 0, page: 1 }));
const hres = await harvestStep(env, { pool_ids: JSON.stringify(POOL_IDS) }, [], t);
check("harvest appends unseen repo to discovery", hres.added === 1 && env._discovery.some((d) => d.id === "999"), JSON.stringify(hres));
const more1 = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1?more=1&channel=recommend&limit=2"), env);
const mb1 = await more1.json();
check("?more returns newest discovery item + cursor", more1.status === 200 && mb1.schema === 1 && mb1.items.length === 1 && mb1.items[0].id === 999 && mb1.items[0].source_label === "fresh" && mb1.next_before === null, JSON.stringify({ st: more1.status, items: mb1.items?.map((i) => i.id), next: mb1.next_before }));
check("?more rejects bad param and channel filtering works", (await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1?more=1&bad=1"), env)).status === 400 && (await (await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1?more=1&channel=games"), env)).json()).items.length === 0);
const imp = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1/discovery-import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: [] }) }), env);
check("discovery import requires admin secret", imp.status === 404);
const item2 = makeFreshItems([[rawRepo(998)]], [], new Set()).items[0];
const imp2 = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1/discovery-import", { method: "POST", headers: { "content-type": "application/json", "x-feed-admin": env.FEED_ADMIN_KEY }, body: JSON.stringify({ items: [item2] }) }), env);
const impb = await imp2.json();
check("discovery import inserts normalized item", imp2.status === 200 && impb.ok && impb.inserted === 1 && env._discovery.length === 2, JSON.stringify(impb));
const more2 = await (await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1?more=1&channel=recommend&limit=1&before=999"), env)).json();
check("?more&before pages to older discovery", more2.items.length === 1 && more2.items[0].id === 998, JSON.stringify(more2.items?.map((i) => i.id)));

/* 15. on-demand live GitHub proxy (internet mode fallback / per-user pulls) */
check("parseLive validates query params", parseLive(new URL("https://x/?q=stars:%3E10&sort=updated&page=2&per_page=100")).ok && !parseLive(new URL("https://x/?q=")).ok && !parseLive(new URL("https://x/?q=x&page=11")).ok && !parseLive(new URL("https://x/?q=x&bad=1")).ok && !parseLive(new URL("https://x/?q=x&sort=wat")).ok);
state.failSearch = false; state.created = [{ ...rawRepo(777), forks_count: 20 }];
const liveRes = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1/live?q=created%3A%3E2026-12-25%20stars%3A%3E10&per_page=5&page=1"), env);
const liveBody = await liveRes.json();
check("live proxy fetches GitHub on demand", liveRes.status === 200 && Array.isArray(liveBody.items) && liveBody.items.some((x) => x.id === 777) && liveRes.headers.get("cache-control") === "no-store", JSON.stringify({ st: liveRes.status, n: liveBody.items?.length }));
check("live proxy rejects missing/bad q with 400", (await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1/live?per_page=5"), env)).status === 400);
state.failSearch = true;
const live429 = await worker.fetch(new Request("https://gitgit.songsong.win/api/feed/v1/live?q=stars%3A%3E10"), env);
const live429b = await live429.json();
check("live proxy relays GitHub 429 without masking", live429.status === 429 && live429b.error === "rate_limited", JSON.stringify({ st: live429.status, b: live429b }));
state.failSearch = false;

console.log((fail ? "feed-v1: " + fail + " FAIL, " : "feed-v1: ") + pass + " PASS");
process.exit(fail ? 1 : 0);
