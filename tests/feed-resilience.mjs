/* #28/#30 regression tests: feed failure taxonomy, card
   preservation, last-good pool, refresh-notice timer order and
   preview/production environment isolation.
   Run: node tests/feed-resilience.mjs (also in guards CI).
   The classifier is extracted from site/app.js and executed, not
   substring-matched; structural assertions cover the DOM paths
   that need a browser (labelled as such in the PR). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import { appEnvironment, oauthRedirectUri, authLandingOrigin,
  envCacheKey } from "../site/functions/_lib/session.js";

const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("PASS", name); };

/* --- classifier: execute the shipped code --- */
const start = app.indexOf("function feedErrorKind(e)");
const end = app.indexOf("let refreshNoticeTimer");
assert.ok(start > 0 && end > start, "classifier block present");
const T = { loadFail: "net", loadFailRate: "rate", loadFailServer: "server",
  loadFailData: "data", loadFailRender: "render" };
const { feedErrorKind, feedErrorText, taggedFeedError, pickFeedError } =
  new Function(
  "T", "navigator",
  app.slice(start, end) +
  "\nreturn { feedErrorKind, feedErrorText, taggedFeedError, pickFeedError };")(
  T, { onLine: true });

ok("429 is rate, never network copy", () => {
  assert.equal(feedErrorKind(taggedFeedError("rate", "feed 429", 429)), "rate");
  assert.equal(feedErrorText({ status: 429 }), "rate");
});
ok("503 is server", () => {
  assert.equal(feedErrorKind(taggedFeedError("server", "feed 503", 503)), "server");
  assert.equal(feedErrorText({ status: 503 }), "server");
});
ok("invalid/old pool is data", () => {
  assert.equal(feedErrorKind(new Error("feed invalid item")), "data");
  assert.equal(feedErrorKind(taggedFeedError("data", "pool exhausted")), "data");
});
ok("fetch TypeError and abort are network", () => {
  assert.equal(feedErrorKind(new TypeError("Failed to fetch")), "network");
  const a = new Error("aborted"); a.name = "AbortError";
  assert.equal(feedErrorKind(a), "network");
});
ok("unknown JS fault is render, not network", () => {
  assert.equal(feedErrorKind(new ReferenceError("x is not defined")), "render");
  assert.equal(feedErrorText(taggedFeedError("render", "card render failed")), "render");
});
ok("all-lines failure keeps most specific cause, any order", () => {
  const net = new TypeError("Failed to fetch");
  const rate = taggedFeedError("rate", "feed 429", 429);
  const server = taggedFeedError("server", "feed 503", 503);
  const data = taggedFeedError("data", "feed invalid json");
  assert.equal(pickFeedError([rate, net]), rate);
  assert.equal(pickFeedError([net, rate]), rate);
  assert.equal(pickFeedError([net, server]), server);
  assert.equal(pickFeedError([net, data]), data);
  assert.equal(pickFeedError([net]), net);
  assert.equal(pickFeedError([]), null);
  assert.doesNotMatch(app, /e\?\.kind \? e/);
});

/* --- fault injection: run the shipped hedgeRace itself --- */
const raceStart = app.indexOf("function hedgeRace(entries");
const raceEnd = app.indexOf("/* Idle health probe");
assert.ok(raceStart > 0 && raceEnd > raceStart, "hedgeRace block present");
const hedgeRace = new Function("routeRecord",
  app.slice(raceStart, raceEnd) + "\nreturn hedgeRace;")(() => {});
const feedFallback = (rej, errors) => {
  const pools = rej.filter((x) => x.value?.items);
  if (!pools.length)
    throw pickFeedError(errors) || taggedFeedError("network", "feed failed");
  return pools[0];
};
const raceFail = async (errs) => {
  try {
    await hedgeRace(errs.map((e, i) => ({ id: "l" + i,
      run: async () => { throw e; } })),
      { hedgeMs: 1, budgetMs: 5000, fallbackOnError: true,
        fallback: feedFallback });
  } catch (e) { return e; }
  throw new Error("race should have rejected");
};
{
  const net = new TypeError("Failed to fetch");
  const rate = taggedFeedError("rate", "feed 429", 429);
  const server = taggedFeedError("server", "feed 503", 503);
  assert.equal(feedErrorKind(await raceFail([rate, net])), "rate");
  assert.equal(feedErrorKind(await raceFail([net, server])), "server");
  assert.equal(feedErrorKind(await raceFail([net, net])), "network");
  n++; console.log("PASS hedgeRace all-lines failure classification");
}

/* --- structural: preservation / atomicity / last-good / TDZ --- */
ok("reset preserves existing cards until replacement renders", () => {
  assert.match(app, /const keepCards = reset && !!feedEl\.querySelector\("\.card\[data-full\]"\);/);
  assert.doesNotMatch(app, /opts\.keep && feedEl\.querySelector/);
});
ok("cards built before old feed is cleared (atomic swap)", () => {
  const build = app.indexOf("const built = items.map");
  const clear = app.indexOf("if (reset && keepCards) { resetFeedWindow(); clearFeedCards(); }", build);
  assert.ok(build > 0 && clear > build, "build precedes clear");
});
ok("failure with cards kept toasts classified reason, no error card", () => {
  assert.match(app, /else if \(reset\) toast\(feedErrorText\(err\)\)/);
  assert.match(app, /feedEl\.appendChild\(feedErrorCard\(err\)\)/);
});
ok("last-good pool persisted and read back with age cap", () => {
  assert.match(app, /persistLastGood\(data, feedLine\)/);
  assert.match(app, /const lastGood = await readLastGood\(\);/);
  assert.match(app, /FEED_POOL_MAX_AGE_MS = 7 \* 24 \* 3600000/);
  assert.match(app, /pool\.fromLastGood = true/);
});
/* --- cache boundary: execute the shipped trust/monotonic helpers --- */
const trustStart = app.indexOf("const THIRD_PARTY_FEED_LINES");
const trustEnd = app.indexOf("function validPoolBranch");
assert.ok(trustStart > 0 && trustEnd > trustStart, "trust block present");
const { THIRD_PARTY_FEED_LINES, feedLineUntrusted, feedPoolShouldReplace,
  lastGoodShouldReplace } = new Function(
  app.slice(trustStart, trustEnd) +
  "\nreturn { THIRD_PARTY_FEED_LINES, feedLineUntrusted," +
  " feedPoolShouldReplace, lastGoodShouldReplace };")();
/* --- one pool contract, byte-identical in app.js and sw.js --- */
const contractOf = (src, label) => {
  const a = src.indexOf("/* FEED-POOL-CONTRACT-BEGIN");
  const b = src.indexOf("/* FEED-POOL-CONTRACT-END */");
  assert.ok(a >= 0 && b > a, `${label} carries the pool contract block`);
  return src.slice(a, b);
};
const swSrcForContract = readFileSync(
  new URL("../site/sw.js", import.meta.url), "utf8");
const appContract = contractOf(app, "app.js");
assert.equal(contractOf(swSrcForContract, "sw.js"), appContract,
  "app and SW pool contract blocks are byte-identical");
const { FEED_POOL_MAX_AGE_MS, feedPoolAgeOk, feedPoolValidGen } =
  new Function(appContract +
    "\nreturn { FEED_POOL_MAX_AGE_MS, feedPoolAgeOk, feedPoolValidGen };")();
ok("unknown/tampered last-good source renders downgraded", () => {
  for (const id of ["feed-site", "feed-mirror", "feed-raw"])
    assert.equal(feedLineUntrusted(id), false, id);
  for (const id of ["feed-ghproxy", "feed-jsd", "unknown", "", null, undefined])
    assert.equal(feedLineUntrusted(id), true, String(id));
  assert.match(app, /const untrustedMirror = feedLineUntrusted\(feedLine\);/);
});
ok("last-good never regresses to an older pool", () => {
  assert.equal(lastGoodShouldReplace(2000, "feed-jsd", 1000, "feed-raw"), true);
  assert.equal(lastGoodShouldReplace(1000, "feed-raw", 2000, "feed-jsd"), false);
  assert.equal(lastGoodShouldReplace(1000, "feed-raw", 1000, "feed-jsd"), true);
  assert.equal(lastGoodShouldReplace(1000, "feed-jsd", 1000, "feed-raw"), false);
  assert.equal(lastGoodShouldReplace(1000, "feed-raw", NaN, null), true);
  assert.match(app, /if \(!lastGoodShouldReplace\(Date\.parse\(data\.generated_at\), source,/);
  assert.match(app, /persistLastGood\(raw, "feed-raw"\);/);
});
ok("in-memory pool is monotonic: generation, then source trust", () => {
  /* newer wins whatever the line; older never regresses memory */
  assert.equal(feedPoolShouldReplace(2000, "feed-jsd", 1000, "feed-raw"), true);
  assert.equal(feedPoolShouldReplace(1000, "feed-raw", 2000, "feed-jsd"), false);
  /* equal generation: trusted may upgrade downgraded bytes, never
     the reverse, and same-trust replays are no-ops */
  assert.equal(feedPoolShouldReplace(1000, "feed-raw", 1000, "feed-jsd"), true);
  assert.equal(feedPoolShouldReplace(1000, "feed-jsd", 1000, "feed-raw"), false);
  assert.equal(feedPoolShouldReplace(1000, "feed-site", 1000, "feed-raw"), false);
  assert.equal(feedPoolShouldReplace(1000, "feed-jsd", 1000, "feed-ghproxy"), false);
  /* unknown/absent current source counts as downgraded */
  assert.equal(feedPoolShouldReplace(1000, "feed-raw", 1000, undefined), true);
  assert.equal(feedPoolShouldReplace(1000, "feed-jsd", 1000, undefined), false);
  /* no usable current pool (absent/expired/invalid) always yields;
     an invalid incoming generation never replaces anything */
  assert.equal(feedPoolShouldReplace(1000, "feed-jsd", NaN, null), true);
  assert.equal(feedPoolShouldReplace(NaN, "feed-raw", 1000, "feed-jsd"), false);
  assert.equal(feedPoolShouldReplace(NaN, "feed-raw", NaN, null), false);
  /* delayed out-of-order arrivals, simulated through the same
     verdict applyPool consults: round-2 pool lands first, then
     round-1's slow raw upgrade and an equal-age mirror replay */
  let cur = { gen: 3000, source: "feed-site" };
  const arrive = (gen, source) => {
    if (feedPoolShouldReplace(gen, source, cur.gen, cur.source))
      cur = { gen, source };
  };
  arrive(2000, "feed-raw"); /* stale raw upgrade: rejected */
  assert.deepEqual(cur, { gen: 3000, source: "feed-site" });
  arrive(3000, "feed-jsd"); /* equal-age downgrade: rejected */
  assert.deepEqual(cur, { gen: 3000, source: "feed-site" });
  arrive(4000, "feed-jsd"); /* genuinely newer: accepted */
  assert.deepEqual(cur, { gen: 4000, source: "feed-jsd" });
  arrive(4000, "feed-raw"); /* equal-age trusted upgrade: accepted */
  assert.deepEqual(cur, { gen: 4000, source: "feed-raw" });
  /* one verdict everywhere: applyPool guards on the CURRENT pool
     before sanitizing, records its source, and no caller keeps a
     private comparison (closure pool / bare > / bare >=) */
  assert.match(app, /if \(feedPool && !feedPoolShouldReplace\(newGen, feedLine,/);
  assert.match(app, /source: feedLine,/);
  assert.doesNotMatch(app, /Date\.parse\(raw\.generated_at\) > Date\.parse\(pool\.generated_at\)/);
  assert.doesNotMatch(app, /a degraded race winner must not regress us/);
  assert.doesNotMatch(app, /older last-good never regresses memory/);
});
ok("pool age cap is by generated_at: expired/future/invalid rejected", () => {
  const now = Date.parse("2026-12-26T00:00:00Z");
  assert.equal(FEED_POOL_MAX_AGE_MS, 7 * 24 * 3600000);
  assert.equal(feedPoolAgeOk(now - 3600000, now), true);
  assert.equal(feedPoolAgeOk(now - FEED_POOL_MAX_AGE_MS, now), true);
  assert.equal(feedPoolAgeOk(now - FEED_POOL_MAX_AGE_MS - 1, now), false);
  assert.equal(feedPoolAgeOk(now - 8 * 24 * 3600000, now), false);
  assert.equal(feedPoolAgeOk(now + 3600000, now), true); /* clock skew */
  assert.equal(feedPoolAgeOk(now + 3600001, now), false);
  assert.equal(feedPoolAgeOk(NaN, now), false);
  /* every entry point consults the same cap, not write time */
  assert.match(app, /feedPoolValidGen\(data\)/); /* network validate */
  assert.match(app, /feedPool && !force &&\s+feedPoolAgeOk/); /* memory */
  assert.match(app, /x\.value\?\.items &&\s+feedPoolAgeOk/); /* fallback */
  assert.match(app, /navigator\.locks\.request\("gitgit-last-good"/);
});
ok("SW feed cache stamped with same 7-day cap, legacy entries dropped", () => {
  const sw = readFileSync(new URL("../site/sw.js", import.meta.url), "utf8");
  assert.match(sw, /X-GitGit-Cached-At/);
  assert.match(sw, /FEED_POOL_MAX_AGE_MS = 7 \* 24 \* 3600000/);
  assert.match(sw, /await cache\.delete\("\/feed\.json"\)/);
  assert.doesNotMatch(sw, /cache\.put\("\/feed\.json", res\.clone\(\)\)/);
});
ok("refresh notice timers declared before loadFeed (no TDZ)", () => {
  assert.ok(app.indexOf("let refreshNoticeTimer") <
            app.indexOf("async function loadFeed("));
  assert.equal(app.match(/let refreshNoticeTimer/g).length, 1);
});

/* --- #30 environment isolation: execute session helpers --- */
ok("preview has no production OAuth redirect by default", () => {
  assert.equal(appEnvironment({ APP_ENV: "preview" }), "preview");
  assert.equal(oauthRedirectUri({ APP_ENV: "preview" }), null);
  assert.equal(oauthRedirectUri({ APP_ENV: "production" }),
    "https://gitgit.songsong.win/api/auth/callback");
  assert.equal(oauthRedirectUri({}), null); /* unknown env fails closed */
});
ok("preview with its own OAuth app uses its own redirect", () => {
  assert.equal(oauthRedirectUri({ APP_ENV: "preview",
    OAUTH_REDIRECT_URI: "https://staging.gitgit.pages.dev/api/auth/callback" }),
    "https://staging.gitgit.pages.dev/api/auth/callback");
  assert.equal(oauthRedirectUri({ APP_ENV: "preview",
    OAUTH_REDIRECT_URI: "https://evil.example/phish" }), null);
});
ok("auth landing stays on preview origin, production canonical", () => {
  const req = { url: "https://abc123.gitgit.pages.dev/api/auth/callback" };
  assert.equal(authLandingOrigin({ APP_ENV: "preview" }, req),
    "https://abc123.gitgit.pages.dev");
  assert.equal(authLandingOrigin({ APP_ENV: "production" }, req),
    "https://gitgit.songsong.win");
});
ok("edge cache keys namespaced outside production", () => {
  assert.equal(envCacheKey({ APP_ENV: "production" }, "/api/fresh?v300"),
    "https://gitgit.songsong.win/api/fresh?v300");
  assert.equal(envCacheKey({ APP_ENV: "preview" }, "/api/fresh?v300"),
    "https://gitgit.songsong.win/__env/preview/api/fresh?v300");
});
ok("wrangler environment gate passes", () => {
  const r = spawnSync("python3", ["scripts/env-isolation-check.py"],
    { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});


/* --- SW fixture: execute shipped sw.js against a mock Cache API --- */
{
  const swSrc = readFileSync(new URL("../site/sw.js", import.meta.url), "utf8");
  const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
  const validItems = (tag = "o") => Array.from({ length: 20 }, (_, i) => ({
    full_name: `${tag}${i}/r${i}`, owner: `${tag}${i}`, name: `r${i}`,
    stars: 1, forks: 0 }));
  const poolRes = (genIso, stampIso, items = validItems()) => {
    const r = new Response(JSON.stringify({ generated_at: genIso, items }),
      { headers: { "Content-Type": "application/json",
        ...(stampIso ? { "X-GitGit-Cached-At": stampIso } : {}) } });
    Object.defineProperty(r, "type", { value: "basic" });
    return r;
  };
  const runSw = async ({ cached, network, cacheMode = "default",
    store = new Map() }) => {
    if (cached) store.set("/feed.json", cached);
    const cache = {
      match: async (k) => store.get(k)?.clone() || null,
      put: async (k, r) => { store.set(k, r); },
      delete: async (k) => store.delete(k),
    };
    const handlers = {};
    const ctx = vm.createContext({
      console, URL, Headers, Response, Date, setTimeout, Promise,
      location: { origin: "https://gitgit.songsong.win" },
      navigator: { language: "en" },
      caches: { open: async () => cache, match: async () => null,
        keys: async () => [], delete: async () => true },
      fetch: async () => { if (network instanceof Error) throw network;
        return network; },
      self: { addEventListener: (t, fn) => { handlers[t] = fn; },
        skipWaiting() {}, clients: { claim() {} } },
    });
    vm.runInContext(swSrc, ctx);
    let responded; const waits = [];
    handlers.fetch({
      request: { url: "https://gitgit.songsong.win/feed.json", method: "GET",
        mode: "cors", cache: cacheMode, headers: new Headers() },
      respondWith(p) { responded = p; },
      waitUntil(p) { waits.push(p); },
    });
    const res = await responded;
    await Promise.allSettled(waits);
    const stored = store.get("/feed.json");
    const storedBody = stored ? await stored.clone().json() : null;
    return { body: await res.clone().json(), store,
      storedGen: storedBody?.generated_at ?? null,
      storedItems: storedBody?.items?.length ?? null };
  };
  const H = 3600000, D = 24 * H;
  /* legacy SW entry: stamped now, generated 8d ago -> never served */
  let r = await runSw({ cached: poolRes(iso(8 * D), iso(0)),
    network: poolRes(iso(H)) });
  assert.ok(Date.now() - Date.parse(r.body.generated_at) < 2 * H,
    "expired-generated cached pool not served");
  assert.equal(r.storedGen, r.body.generated_at);
  /* older network pool must not overwrite a fresher cached pool */
  const freshGen = iso(H);
  r = await runSw({ cached: poolRes(freshGen, iso(0)),
    network: poolRes(iso(2 * D)), cacheMode: "reload" });
  assert.equal(r.storedGen, freshGen, "older write does not regress cache");
  /* expired / future / invalid network pools are never cached */
  for (const gen of [iso(8 * D), iso(-2 * H), "not-a-date"]) {
    r = await runSw({ cached: null, network: poolRes(gen) });
    assert.equal(r.storedGen, null, `pool gen=${gen} not cached`);
  }
  /* P0 counterexample: a newer malformed pool (items=[]) must not
     overwrite the good cached pool nor block a later valid pool,
     and the good pool must still be served offline afterwards. */
  const goodGen = iso(2 * H);
  r = await runSw({ cached: poolRes(goodGen, iso(0)),
    network: poolRes(iso(H), null, []) });
  assert.equal(r.body.items.length, 20, "good cached pool served");
  assert.equal(r.storedGen, goodGen, "malformed newer pool not stored");
  assert.equal(r.storedItems, 20);
  r = await runSw({ store: r.store, network: poolRes(iso(90 * 60000),
    null, validItems("n")) });
  assert.equal(r.storedItems, 20, "later valid pool still lands");
  assert.notEqual(r.storedGen, goodGen);
  const landedGen = r.storedGen;
  r = await runSw({ store: r.store,
    network: new TypeError("Failed to fetch") });
  assert.equal(r.body.generated_at, landedGen, "offline serves good pool");
  assert.equal(r.body.items.length, 20);
  /* a bad cached entry (newer empty / future-dated) must not block
     an older valid pool from replacing it */
  for (const badGen of [iso(H), iso(-2 * H)]) {
    r = await runSw({ cached: poolRes(badGen, iso(0), []),
      network: poolRes(iso(2 * H)), cacheMode: "reload" });
    assert.equal(r.storedItems, 20, `bad cache gen=${badGen} replaced`);
    assert.ok(Date.now() - Date.parse(r.storedGen) >= 2 * H - 5000);
  }
  /* malformed item shapes are not cached either */
  for (const items of [validItems().slice(0, 19),
      [{ full_name: "x" }, ...validItems().slice(1)],
      [...validItems(), validItems()[0]]]) {
    r = await runSw({ cached: null, network: poolRes(iso(H), null, items) });
    assert.equal(r.storedGen, null, "malformed items not cached");
  }
  /* P0 counterexample: newer pool with one multi-slash full_name
     (x/r0/extra) or credential/port media URL must not overwrite
     the good cached pool nor block a later valid pool; a bad
     cached entry of that shape is replaceable, never compared. */
  for (const badItems of [
      [{ full_name: "x/r0/extra", owner: "x", name: "r0",
         stars: 1, forks: 0 }, ...validItems().slice(1)],
      validItems().map((i, k) => k ? i : { ...i, media_list:
        [{ t: "img", u: "https://user:pass@cdn.example.com/a.png" }] }),
      validItems().map((i, k) => k ? i : { ...i, media_list:
        [{ t: "img", u: "https://cdn.example.com:8443/a.png" }] })]) {
    r = await runSw({ cached: poolRes(goodGen, iso(0)),
      network: poolRes(iso(H), null, badItems) });
    assert.equal(r.storedGen, goodGen, "contract-bad newer pool not stored");
    assert.equal(r.body.items.length, 20, "good cached pool still served");
    r = await runSw({ cached: poolRes(iso(H), iso(0), badItems),
      network: poolRes(iso(2 * H)), cacheMode: "reload" });
    assert.equal(r.storedItems, 20, "bad cached pool replaced by valid");
    assert.ok(Date.now() - Date.parse(r.storedGen) >= 2 * H - 5000);
  }
  n++; console.log("PASS SW generated_at cap + monotonic write (fixture)");
}

/* --- contract matrix: same inputs, one verdict (both sides share
   the byte-identical block asserted above) --- */
{
  const now = Date.parse("2026-12-26T00:00:00Z");
  const item = (k, over = {}) => ({ full_name: `o${k}/r${k}`,
    owner: `o${k}`, name: `r${k}`, stars: 1, forks: 0, ...over });
  const pool = (over = {}, gen = now - 3600000) => ({
    generated_at: new Date(gen).toISOString(),
    items: Array.from({ length: 20 }, (_, k) =>
      item(k, k === 0 ? over : {})), ...over.__pool });
  const good = (p) => Number.isFinite(feedPoolValidGen(p, now));
  assert.equal(good(pool()), true, "valid pool");
  assert.equal(good(pool({ media_list: [{ t: "img",
    u: "https://raw.githubusercontent.com/o0/r0/main/a.png" }] })), true);
  assert.equal(good(pool({ media_list: [{ t: "img",
    u: "@docs/a.png" }] })), true, "relative media");
  assert.equal(good(pool({}, now + 3600000)), true, "future within skew");
  const bad = [
    ["multi-slash full_name", pool({ full_name: "x/r0/extra",
      owner: "x", name: "r0" })],
    ["owner mismatch", pool({ owner: "other" })],
    ["name mismatch", pool({ name: "other" })],
    ["illegal owner underscore", pool({ full_name: "o_0/r0",
      owner: "o_0" })],
    ["illegal owner edge hyphen", pool({ full_name: "-o0/r0",
      owner: "-o0" })],
    ["illegal owner too long", pool({
      full_name: `${"o".repeat(40)}/r0`, owner: "o".repeat(40) })],
    ["illegal repo dotdot", pool({ full_name: "o0/..", name: ".." })],
    ["illegal repo char", pool({ full_name: "o0/r 0", name: "r 0" })],
    ["illegal repo too long", pool({
      full_name: `o0/${"r".repeat(101)}`, name: "r".repeat(101) })],
    ["duplicate case-insensitive", { generated_at:
      new Date(now - 3600000).toISOString(), items: [
      ...Array.from({ length: 19 }, (_, k) => item(k)),
      item(0, { full_name: "O0/R0", owner: "O0", name: "R0" })] }],
    ["media credentials", pool({ media_list: [{ t: "img",
      u: "https://user:pass@cdn.example.com/a.png" }] })],
    ["media odd port", pool({ media_list: [{ t: "img",
      u: "https://cdn.example.com:8443/a.png" }] })],
    ["media http", pool({ media_list: [{ t: "img",
      u: "http://cdn.example.com/a.png" }] })],
    ["media IP literal", pool({ media_list: [{ t: "img",
      u: "https://203.0.113.7/a.png" }] })],
    ["media localhost", pool({ media_list: [{ t: "img",
      u: "https://localhost/a.png" }] })],
    ["media private suffix", pool({ media_list: [{ t: "img",
      u: "https://cdn.example.local/a.png" }] })],
    ["media own-domain suffix", pool({ media_list: [{ t: "img",
      u: "https://x.songsong.win/a.png" }] })],
    ["media javascript scheme", pool({ media_list: [{ t: "img",
      u: "javascript:alert(1)" }] })],
    ["future beyond skew", pool({}, now + 3600001)],
    ["expired", pool({}, now - FEED_POOL_MAX_AGE_MS - 1)],
    ["too few items", { generated_at:
      new Date(now - 3600000).toISOString(),
      items: Array.from({ length: 19 }, (_, k) => item(k)) }],
    ["negative stars", pool({ stars: -1 })],
    ["topics non-string", pool({ topics: [1] })],
    ["bad media type", pool({ media_list: [{ t: "audio",
      u: "@a.mp3" }] })],
  ];
  for (const [label, p] of bad)
    assert.equal(good(p), false, label);
  /* app validateFeed and SW poolGen both route through the contract */
  assert.match(app, /feedPoolValidGen\(data\)/);
  assert.match(swSrcForContract, /feedPoolValidGen\(await res\.clone\(\)\.json\(\)\)/);
  n++; console.log("PASS pool contract matrix (app/SW identical block)");
}

/* --- degraded refresh: execute the shipped loadFeedPool itself.
   A healthy pool already in memory must survive a forced refresh
   where every line fails and Cache API / last-good is unavailable:
   return that pool as an explicit degraded result (real
   generated_at, classified failure), never throw it away and
   never report the failure as a fresh success. --- */
{
  const poolStart = app.indexOf("async function loadFeedPool");
  const poolEnd = app.indexOf("function hashNum", poolStart);
  assert.ok(poolStart > 0 && poolEnd > poolStart, "loadFeedPool present");
  const items = (tag) => Array.from({ length: 20 }, (_, k) => ({
    full_name: `${tag}${k}/r${k}`, owner: `${tag}${k}`, name: `r${k}`,
    stars: 1, forks: 0 }));
  const genB = new Date(Date.now() - 10 * 60000).toISOString();
  let mode = "ok";
  const fetchTimeout = async () => {
    if (mode === "down") throw new TypeError("Failed to fetch");
    if (mode === "rate")
      return { ok: false, status: 429, json: async () => ({}) };
    return { ok: true, status: 200,
      json: async () => ({ generated_at: genB, items: items("b") }) };
  };
  const makeLoader = () => new Function(
    "feedPoolAgeOk", "feedPoolValidGen", "feedPoolShouldReplace",
    "lastGoodShouldReplace", "feedLineUntrusted", "THIRD_PARTY_FEED_LINES",
    "taggedFeedError", "pickFeedError", "feedErrorKind", "hedgeRace",
    "fetchTimeout", "sanitizePoolItem", "netRoutePref", "routeRank",
    "weakNet", "FEED_URLS", "MIRROR_PREFIXES", "caches", "navigator",
    "let feedPool = null, feedPoolPromise = null," +
    " feedPoolForceQueued = false;\n" +
    app.slice(poolStart, poolEnd) +
    "\nreturn loadFeedPool;")(
    feedPoolAgeOk, feedPoolValidGen, feedPoolShouldReplace,
    lastGoodShouldReplace, feedLineUntrusted, THIRD_PARTY_FEED_LINES,
    taggedFeedError, pickFeedError, feedErrorKind, hedgeRace,
    fetchTimeout, () => {}, () => "cn", (ids) => ids, () => false,
    ["/feed.json", "https://gitgit.pages.dev/feed.json",
     "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json"],
    ["https://gh-proxy.com/"], undefined, { onLine: true });
  const loadFeedPool = makeLoader();
  const healthy = await loadFeedPool();
  assert.equal(healthy.generated_at, genB);
  assert.equal(healthy.refreshFailed, undefined, "success is not degraded");
  mode = "down";
  const degraded = await loadFeedPool(true);
  assert.equal(degraded, healthy, "memory pool retained, not thrown away");
  assert.equal(degraded.generated_at, genB, "real generated_at kept");
  assert.equal(degraded.items[0].full_name, "b0/r0");
  assert.equal(degraded.refreshFailed?.kind, "network",
    "failure classification preserved");
  assert.ok(Math.abs(Date.now() - degraded.refreshFailed.at) < 60000,
    "failure time is the real attempt time");
  mode = "rate";
  const degradedRate = await loadFeedPool(true);
  assert.equal(degradedRate, healthy);
  assert.equal(degradedRate.refreshFailed?.kind, "rate",
    "429 stays rate, not network");
  mode = "ok";
  const recovered = await loadFeedPool(true);
  assert.equal(recovered.refreshFailed, undefined,
    "next success clears the degraded mark");
  /* cold start, nothing in memory, no last-good: still throws,
     classified — degraded retention must not invent a pool */
  mode = "down";
  await assert.rejects(makeLoader()(true),
    (e) => feedErrorKind(e) === "network");
  n++; console.log("PASS forced refresh failure keeps healthy memory pool degraded");
}

console.log(`feed-resilience: ${n}/${n} PASS`);
