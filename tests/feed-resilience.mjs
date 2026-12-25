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
  assert.match(app, /LAST_GOOD_MAX_AGE_MS = 7 \* 24 \* 3600000/);
  assert.match(app, /pool\.fromLastGood = true/);
});
/* --- cache boundary: execute the shipped trust/monotonic helpers --- */
const trustStart = app.indexOf("const THIRD_PARTY_FEED_LINES");
const trustEnd = app.indexOf("function validPoolBranch");
assert.ok(trustStart > 0 && trustEnd > trustStart, "trust block present");
const { feedLineUntrusted, lastGoodShouldReplace } = new Function(
  app.slice(trustStart, trustEnd) +
  "\nreturn { feedLineUntrusted, lastGoodShouldReplace };")();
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
ok("SW feed cache stamped with same 7-day cap, legacy entries dropped", () => {
  const sw = readFileSync(new URL("../site/sw.js", import.meta.url), "utf8");
  assert.match(sw, /X-GitGit-Cached-At/);
  assert.match(sw, /FEED_MAX_AGE_MS = 7 \* 24 \* 3600000/);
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

console.log(`feed-resilience: ${n}/${n} PASS`);
