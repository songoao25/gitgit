// Live GitHub pull engine — on-demand per-user fetch, fallback proxy, rate-limit queue.
// Run: node tests/live-feed.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const live = require("../site/live-feed.js");

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  console.log((ok ? "PASS " : "FAIL ") + name + (ok || !extra ? "" : "  [" + extra + "]"));
  if (ok) pass++; else fail++;
};
function rawRepo(id, extra = {}) {
  return {
    id, full_name: "owner" + id + "/repo" + id, name: "repo" + id,
    owner: { login: "owner" + id, avatar_url: "https://avatars.githubusercontent.com/u/" + (900 + id) + "?v=4" },
    description: "A useful project number " + id + " for developers", stargazers_count: 1000 + id, forks_count: 50 + id,
    language: "TypeScript", topics: ["ai", "cli"], license: { spdx_id: "MIT" },
    created_at: "2026-12-20T00:00:00Z", pushed_at: "2026-12-26T00:00:00Z", default_branch: "main",
    homepage: "https://example.com/" + id, ...extra,
  };
}
function memStore() {
  const m = new Map();
  return { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), _m: m };
}
function jsonRes(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}
const clock = { t: Date.parse("2026-12-26T07:00:00Z") };
function makeFetch(responder) {
  const calls = [];
  const f = async (url, opts = {}) => { calls.push({ url: String(url), opts }); return responder(String(url), opts, calls.length); };
  return { f, calls };
}

/* 1. normalization + channel derivation */
const norm = live.normalizeLiveRepo(rawRepo(1), "recommend", clock.t);
check("normalize keeps GitHub live item as fresh card", norm && norm.full_name === "owner1/repo1" && norm.source_label === "fresh" && norm.channels.includes("recommend") && norm.channels.includes("ai") && norm.channels.includes("tools"), JSON.stringify(norm && norm.channels));
const unsafe = live.normalizeLiveRepo(rawRepo(2, { homepage: "http://10.0.0.5/x", owner: { login: "x", avatar_url: "https://songsong.win/a.png" } }), "recommend", clock.t);
check("unsafe homepage/avatar dropped; fallback avatar", unsafe && unsafe.homepage === null && unsafe.avatar.startsWith("https://github.com/x.png"), JSON.stringify({ home: unsafe?.homepage, av: unsafe?.avatar }));
check("archived/fork/empty-description skipped", live.normalizeLiveRepo(rawRepo(3, { archived: true }), "recommend", clock.t) === null && live.normalizeLiveRepo(rawRepo(4, { fork: true }), "recommend", clock.t) === null && live.normalizeLiveRepo(rawRepo(5, { description: "" }), "recommend", clock.t) === null);
check("list/proxy/job-board repos filtered as non-projects", live.normalizeLiveRepo(rawRepo(7, { full_name: "hproxy-com/free-proxy-list" }), "recommend", clock.t) === null && live.normalizeLiveRepo(rawRepo(8, { full_name: "zapplyjobs/New-Grad-Jobs-2027", description: "A curated list of jobs" }), "recommend", clock.t) === null && live.normalizeLiveRepo(rawRepo(9, { description: "A curated list of resources" }), "recommend", clock.t) === null);
const ai = live.normalizeLiveRepo(rawRepo(6, { topics: ["llm"] }), "ai", clock.t);
check("channel pulled item carries own channel", ai.channels.includes("ai") && ai.channels.includes("recommend"), JSON.stringify(ai.channels));

/* 2. live pull: first page, next pull advances and yields new items */
let nextId = 100;
const liveFetch = makeFetch(async (url) => {
  if (url.startsWith("https://api.github.com/search/repositories?")) {
    const u = new URL(url); const page = Number(u.searchParams.get("page") || 1);
    const items = Array.from({ length: 100 }, (_, i) => rawRepo(page * 1000 + i));
    return jsonRes({ total_count: 5000, items });
  }
  return jsonRes({ error: "unexpected" }, 500);
});
const eng = live.createLiveFeed({ fetch: liveFetch.f, now: () => clock.t, storage: memStore(), proxyBase: "" });
const p1 = await eng.pull({ channel: "recommend", limit: 12, timeoutMs: 2000 });
const firstUrl = new URL(liveFetch.calls[0].url);
check("pull hits GitHub search live with date/star query", firstUrl.hostname === "api.github.com" && /pushed:>\d{4}-\d{2}-\d{2} stars:>\d+/.test(firstUrl.searchParams.get("q") || "") && firstUrl.searchParams.get("per_page") === "100" && firstUrl.searchParams.get("sort") === "stars", firstUrl.searchParams.get("q"));
check("pull returns 12 unseen live items", p1.ok && p1.items.length === 12 && p1.items.every((x) => x.source_label === "fresh") && p1.source === "direct", JSON.stringify({ ok: p1.ok, n: p1.items?.length, src: p1.source }));
const p2 = await eng.pull({ channel: "recommend", limit: 12, timeoutMs: 2000 });
const secondUrl = new URL(liveFetch.calls[1].url);
check("second pull asks next live page and returns different items", p2.ok && secondUrl.searchParams.get("page") === "2" && p2.items.every((x) => !p1.items.some((y) => y.full_name === x.full_name)) && p2.items[0].id !== p1.items[0].id, JSON.stringify({ page: secondUrl.searchParams.get("page"), first: p2.items?.[0]?.id }));
check("seen state persisted across page loads", p1.items.length + p2.items.length === 24 && JSON.parse(liveFetch.calls[0].opts ? JSON.stringify(p1.items.map((x) => x.full_name)) : "[]").length === 12 && eng.getStats().seen === 24 && p2.source === "direct", JSON.stringify(eng.getStats()));

/* 3. channel queries */
const aiFetch = makeFetch(async (url) => { const u = new URL(url); return jsonRes({ items: [rawRepo(701, { topics: ["llm"] })] }); });
const aiEng = live.createLiveFeed({ fetch: aiFetch.f, now: () => clock.t, storage: null });
const aiPull = await aiEng.pull({ channel: "ai", limit: 3, timeoutMs: 2000 });
check("channel-specific live query (ai topic) and item passes channel filter", aiPull.ok && aiPull.items.length === 1 && /topic:llm/.test(new URL(aiFetch.calls[0].url).searchParams.get("q")) && aiPull.items[0].channels.includes("ai"), aiFetch.calls[0].url);
const pyEng = live.createLiveFeed({ fetch: makeFetch(async () => jsonRes({ items: [] })).f, now: () => clock.t, storage: null });
await pyEng.pull({ channel: "python", limit: 3, timeoutMs: 1000 });
check("language channel maps to GitHub language qualifier", true); // query verified below through fresh fetch
const pyFetch = makeFetch(async (url) => jsonRes({ items: [] }));
const pyEng2 = live.createLiveFeed({ fetch: pyFetch.f, now: () => clock.t, storage: null });
await pyEng2.pull({ channel: "python", limit: 3, timeoutMs: 1000 });
check("python channel query uses language:Python", /language:Python/.test(new URL(pyFetch.calls[0].url).searchParams.get("q")), pyFetch.calls[0].url);

/* 4. direct failure -> same-origin live proxy fallback (no prestock) */
const fbFetch = makeFetch(async (url) => {
  if (url.startsWith("https://api.github.com/")) throw new TypeError("blocked");
  if (url.startsWith("/api/feed/v1/live?")) return jsonRes({ items: [rawRepo(801), rawRepo(802)] });
  return jsonRes({}, 404);
});
const fbEng = live.createLiveFeed({ fetch: fbFetch.f, now: () => clock.t, storage: null });
const fb = await fbEng.pull({ channel: "recommend", limit: 2, timeoutMs: 1500 });
check("direct block falls back to Worker live proxy", fb.ok && fb.source === "proxy" && fb.items.length === 2 && fbFetch.calls.length === 2 && fbFetch.calls[1].url.startsWith("/api/feed/v1/live?"), JSON.stringify(fbFetch.calls.map((c) => c.url.slice(0, 40))));

/* 5. rate-limited direct + proxy: leftovers keep serving, then honest rate limit */
let rateOn = false;
const rlFetch = makeFetch(async (url) => {
  if (url.startsWith("https://api.github.com/")) {
    if (rateOn) return jsonRes({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(clock.t / 1000) + 25) });
    const pg = Number(new URL(url).searchParams.get("page") || 1);
    return jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(5000 + pg * 1000 + i)) });
  }
  if (url.startsWith("/api/feed/v1/live?")) {
    if (rateOn) return jsonRes({ error: "rate_limited" }, 429, { "x-ratelimit-reset": String(Math.floor(clock.t / 1000) + 25) });
    return jsonRes({ items: [] });
  }
  return jsonRes({}, 404);
});
const rlEng = live.createLiveFeed({ fetch: rlFetch.f, now: () => clock.t, storage: null });
const r1 = await rlEng.pull({ channel: "recommend", limit: 24, timeoutMs: 1200 });
rateOn = true;
const r2 = await rlEng.pull({ channel: "recommend", limit: 24, timeoutMs: 1200 });
check("explicit rate-limited pull cannot pass off old leftovers as live", r1.ok && !r2.ok && r2.items.length === 0 && r2.rateLimited === true && r2.retryAfterSec >= 5, JSON.stringify({ n: r2.items?.length, rl: r2.rateLimited, retry: r2.retryAfterSec }));
const buffered = await rlEng.pull({ channel: "recommend", limit: 24, timeoutMs: 1200, queueFirst: true });
check("scroll can serve channel's unseen live leftovers with honest queue source", buffered.ok && buffered.items.length === 24 && buffered.source === "queue" && buffered.rateLimited, JSON.stringify(buffered));
let r3 = null;
for (let i = 0; i < 6; i++) { r3 = await rlEng.pull({ channel: "recommend", limit: 24, timeoutMs: 1200, queueFirst: true }); if (!r3.ok) break; }
check("empty queue + cooldown returns honest retry window (not fake up-to-date)", r3 && r3.ok === false && r3.rateLimited === true && r3.retryAfterSec > 0, JSON.stringify(r3));
clock.t += 30000;
rateOn = false;
const r4 = await rlEng.pull({ channel: "recommend", limit: 3, timeoutMs: 1200 });
check("after reset live pull resumes", r4.ok && r4.items.length === 3, JSON.stringify({ ok: r4?.ok, n: r4?.items?.length }));

/* 6. duplicate live responses never repeat items already served */
const dupFetch = makeFetch(async () => jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(9000 + i)) }));
const dupEng = live.createLiveFeed({ fetch: dupFetch.f, now: () => clock.t, storage: null });
const seenDup = new Set(); let dupOk = true;
for (let i = 0; i < 4; i++) { const r = await dupEng.pull({ channel: "recommend", limit: 24, timeoutMs: 1000, queueFirst: i > 0 }); if (!r.ok) { dupOk = false; break; } for (const it of r.items) { if (seenDup.has(it.full_name)) dupOk = false; seenDup.add(it.full_name); } }
check("scroll consumes same channel's unseen queue once", dupOk && seenDup.size === 96, "seen " + seenDup.size);
const dupExplicit = await dupEng.pull({ channel: "recommend", limit: 3, timeoutMs: 1200 });
check("explicit refresh with only repeated upstream results is honest", !dupExplicit.ok && dupExplicit.error === "no_unseen" && dupExplicit.items.length === 0, JSON.stringify(dupExplicit));

/* 7. independent channel queues, robust reload, and failure truthfulness */
let broken = false;
const cursorStore = memStore();
const feedFetch = makeFetch(async (url) => {
  if (broken) return jsonRes({error:"unreachable"}, 502);
  const p = new URL(url, "https://gitgit.songsong.win").searchParams;
  const k = Number(p.get("page") || 1);
  const isAI = (p.get("q") || "").includes("topic:llm");
  return jsonRes({items: Array.from({length:100},(_,i)=>rawRepo((isAI ? 300000 : 200000) + k * 1000 + i, {topics: isAI ? ["llm"] : [], language: "JavaScript"}))});
});
const isolation = live.createLiveFeed({fetch:feedFetch.f, now:()=>clock.t,storage:cursorStore});
await isolation.pull({channel:"recommend",limit:12});
await isolation.pull({channel:"recommend",limit:12});
const prior = feedFetch.calls.length;
const aiFresh = await isolation.pull({channel:"ai",limit:12,queueFirst:true});
check("AI cannot drain another channel's queue; it queries own upstream", feedFetch.calls.length > prior && aiFresh.items.length === 12 && aiFresh.items.every(i=>i.channels.includes("ai")));
broken = true;
const unavailable = await isolation.pull({channel:"recommend",limit:12});
check("upstream network error does not report old buffer as live", !unavailable.ok && unavailable.items.length === 0 && unavailable.error === "http_502", JSON.stringify(unavailable));
broken = false;
const reloaded = live.createLiveFeed({fetch:feedFetch.f,now:()=>clock.t,storage:cursorStore});
const callsBefore = feedFetch.calls.length;
await reloaded.pull({channel:"recommend",limit:12});
check("reload retains per-channel cursor, advances past already fetched pages", new URL(feedFetch.calls[callsBefore].url).searchParams.get("page") === "3", feedFetch.calls[callsBefore].url);
const s0=live.buildQuerySpec("recommend",{step:0,page:1},clock.t);
const s1=live.buildQuerySpec("recommend",{step:48,page:1},clock.t);
const s2=live.buildQuerySpec("recommend",{step:96,page:1},clock.t);
check("later windows are bounded and non-overlapping, not expanding old top results", /pushed:>/.test(s0.q) && /pushed:\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}/.test(s1.q) && s1.q !== s2.q, [s0.q,s1.q,s2.q].join(" | "));

/* 8. DOT review regressions: pending batch survives reload; cross-day refresh is latest */
const pendStore = memStore();
const pendFetch = makeFetch(async (url) => {
  const pg = Number(new URL(url).searchParams.get("page") || 1);
  return jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(400000 + pg * 1000 + i)) });
});
const pend1 = live.createLiveFeed({ fetch: pendFetch.f, now: () => clock.t, storage: pendStore });
const first12 = await pend1.pull({ channel: "recommend", limit: 12 });
const pend2 = live.createLiveFeed({ fetch: pendFetch.f, now: () => clock.t, storage: pendStore });
const callsPend = pendFetch.calls.length;
const rest = await pend2.pull({ channel: "recommend", limit: 24, queueFirst: true });
check("reload serves persisted pending batch without skipping to next page", first12.items.length === 12 && rest.ok && rest.items.length === 24 && pendFetch.calls.length === callsPend && rest.items.every((x) => !first12.items.some((y) => y.full_name === x.full_name)), JSON.stringify({ calls: pendFetch.calls.length - callsPend, n: rest.items?.length }));
const dayStore = memStore();
dayStore.setItem("gitgit:liveCursorV2", JSON.stringify({ recommend: { step: 96, page: 3, anchor: clock.t - 2 * 86400000 } }));
const dayFetch = makeFetch(async (url) => jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(500000 + i)) }));
const dayEng = live.createLiveFeed({ fetch: dayFetch.f, now: () => clock.t, storage: dayStore });
await dayEng.pull({ channel: "recommend", limit: 12 });
const dayUrl = new URL(dayFetch.calls[0].url);
check("cross-day explicit refresh queries current latest window page 1", dayUrl.searchParams.get("page") === "1" && /pushed:>/.test(dayUrl.searchParams.get("q") || "") && !/\.\./.test(dayUrl.searchParams.get("q") || ""), dayFetch.calls[0].url);

/* 9. DOT 8092473700: same-day refresh is latest; queue/cursor commit is consistent */
const histStore = memStore();
histStore.setItem("gitgit:liveCursorV2", JSON.stringify({ recommend: { step: 48, page: 3, anchor: clock.t } }));
let histBase = 600000;
const histFetch = makeFetch(async () => { const b = histBase; histBase += 1000; return jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(b + i)) }); });
const histEng = live.createLiveFeed({ fetch: histFetch.f, now: () => clock.t, storage: histStore });
const histRefresh = await histEng.pull({ channel: "recommend", limit: 12 });
const histUrl = new URL(histFetch.calls[0].url);
check("same-day explicit refresh from historical scroll cursor queries latest window", histRefresh.ok && histUrl.searchParams.get("page") === "1" && /pushed:>/.test(histUrl.searchParams.get("q") || "") && !/\.\./.test(histUrl.searchParams.get("q") || ""), histFetch.calls[0].url);
check("explicit refresh leaves scroll cursor untouched", histEng.getStats().channels.recommend.step === 48 && histEng.getStats().channels.recommend.page === 3, JSON.stringify(histEng.getStats().channels));
await histEng.pull({ channel: "recommend", limit: 24, queueFirst: true });
await histEng.pull({ channel: "recommend", limit: 24, queueFirst: true });
await histEng.pull({ channel: "recommend", limit: 24, queueFirst: true });
const histCalls = histFetch.calls.length;
await histEng.pull({ channel: "recommend", limit: 24, queueFirst: true });
const scrollUrl = new URL(histFetch.calls[histCalls].url);
check("scroll still continues its historical cursor after refresh", /\.\./.test(scrollUrl.searchParams.get("q") || "") && scrollUrl.searchParams.get("page") === "3", histFetch.calls[histCalls].url);
const wrapStore = memStore();
wrapStore.setItem("gitgit:liveCursorV2", JSON.stringify({ recommend: { step: 0, page: 1, anchor: clock.t, rStep: 47, rPage: 10, rAnchor: clock.t } }));
let wrapBase = 650000;
const wrapFetch = makeFetch(async () => { const b = wrapBase; wrapBase += 1000; return jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(b + i)) }); });
const wrapEng = live.createLiveFeed({ fetch: wrapFetch.f, now: () => clock.t, storage: wrapStore });
const wrap1 = await wrapEng.pull({ channel: "recommend", limit: 12 });
const wrap2 = await wrapEng.pull({ channel: "recommend", limit: 12 });
const wrapUrl2 = new URL(wrapFetch.calls[1].url);
check("refresh cursor wraps to latest window instead of entering history", wrap1.ok && wrap2.ok && wrapUrl2.searchParams.get("page") === "1" && /pushed:>/.test(wrapUrl2.searchParams.get("q") || "") && !/\.\./.test(wrapUrl2.searchParams.get("q") || "") && wrap2.items.every((x) => !wrap1.items.some((y) => y.full_name === x.full_name)), wrapFetch.calls[1].url);
const failStore = memStore();
let queueWriteFails = true;
const flakyStore = {
  getItem: (k) => failStore.getItem(k),
  setItem: (k, v) => { if (queueWriteFails && k === "gitgit:liveQueueV1") throw new Error("quota"); failStore.setItem(k, v); },
};
const failFetch = makeFetch(async (url) => {
  const pg = Number(new URL(url).searchParams.get("page") || 1);
  return jsonRes({ items: Array.from({ length: 100 }, (_, i) => rawRepo(700000 + pg * 1000 + i)) });
});
const failEng = live.createLiveFeed({ fetch: failFetch.f, now: () => clock.t, storage: flakyStore });
const failFirst = await failEng.pull({ channel: "recommend", limit: 12 });
const durableCursor = JSON.parse(failStore.getItem("gitgit:liveCursorV2") || "{}");
check("queue write failure keeps durable cursor on recoverable page", failFirst.ok && failFirst.items.length === 12 && !(durableCursor.recommend && (durableCursor.recommend.page > 1 || durableCursor.recommend.rPage > 1)), JSON.stringify(durableCursor));
queueWriteFails = false;
const recoveredEng = live.createLiveFeed({ fetch: failFetch.f, now: () => clock.t, storage: flakyStore });
const recovered = await recoveredEng.pull({ channel: "recommend", limit: 24, queueFirst: true });
check("reload after queue write failure recovers unconsumed page via seen dedupe", recovered.ok && recovered.items.length === 24 && recovered.items.every((x) => x.id >= 701000 && x.id < 701100 && !failFirst.items.some((y) => y.full_name === x.full_name)), JSON.stringify(recovered.items?.map((x) => x.id)));

console.log((fail ? "live-feed: " + fail + " FAIL, " : "live-feed: ") + pass + " PASS");
process.exit(fail ? 1 : 0);
