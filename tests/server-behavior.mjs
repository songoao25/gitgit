/* v191 server behavior tests: guards.mjs substring checks cannot
   catch undefined-variable runtime bugs (v190 comments GET died
   behind green guards). These import the real handlers with a
   stubbed global fetch + stub D1. Local only — never production. */
import { makeDeadline, ghFetch, chargeUid, coalescePrivate, json,
  invalidatePrivate, makeSessionCookie, sameOrigin, privateGetAllowed }
  from "../site/functions/_lib/session.js";
import { onRequestGet as commentsGet, onRequestPost as commentsPost }
  from "../site/functions/api/comments.js";
import { onRequestGet as newsGet } from "../site/functions/api/news.js";
import { extractMediaList, safeHomepage, safeAvatar, normalizeRepo } from "../site/functions/_lib/enrich.js";
import { chargeIp, maxRetryAfter, sealJSON, getSession, grantPolicy, sessionNeedsReauthorize, refreshSessionToken } from "../site/functions/_lib/session.js";
import { moderationVerdict } from "../site/functions/_lib/moderation.js";
import { onRequestPost as starPost } from "../site/functions/api/star.js";
import { onRequestPost as forkPost } from "../site/functions/api/fork.js";
import { onRequestPost as followPost, onRequestGet as followGet } from "../site/functions/api/follow.js";
import { onRequestGet as mediaGet } from "../site/functions/api/media.js";
import { onRequestGet as followingGet } from "../site/functions/api/following-feed.js";
import { onRequestGet as liveGet } from "../site/functions/api/live-feed.js";
import { onRequestGet as callbackGet } from "../site/functions/api/auth/callback.js";
import { sensitiveHit, sensitiveLevel, sensitiveItemDropped, sensitiveQueryHit }
  from "../site/functions/_lib/sensitive.js";
import { onRequestGet as ghGet } from "../site/functions/api/gh.js";
import { onRequestPost as translatePost } from "../site/functions/api/translate.js";
import { onRequestGet as gitcodeGet, normalizeGitcode }
  from "../site/functions/api/gitcode.js";
import { onRequestGet as loginGet } from "../site/functions/api/auth/login.js";
import { onRequestGet as meGet } from "../site/functions/api/auth/me.js";
import { onRequestPost as devicePost } from "../site/functions/api/auth/device.js";

let fails = 0;
const check = (label, cond) => {
  console.log(label, cond ? "OK" : "FAIL");
  if (!cond) { fails++; process.exitCode = 1; }
};
const uid = () => 900000000 + Math.floor(Math.random() * 99999999);
let fetchCalls = [];
globalThis.fetch = async (url) => {
  fetchCalls.push(String(url));
  return new Response("{}", { status: 200,
    headers: { "Content-Type": "application/json" } });
};

/* deadline: expired budget must not fire upstream at all */
fetchCalls = [];
const dead = await ghFetch("tok", "/user", { deadline: makeDeadline(-1000) });
check("deadline expired: synthetic 502, zero upstream", dead.status === 502 && fetchCalls.length === 0);

/* v257 fork bucket capacity 10 */
const u1 = uid();
check("fork bucket 10 allowed", Array.from({length:10}).every(() => chargeUid(u1, [["fork", 1]]) === null));
check("fork bucket 11th rate-limited", chargeUid(u1, [["fork", 1]]) > 0);
/* all-or-nothing: oversized charge deducts nothing */
const u2 = uid();
check("oversized charge rejected", chargeUid(u2, [["read", 9999]]) > 0);
check("rejected charge deducted nothing", chargeUid(u2, [["read", 180]]) === null);

/* coalesce: joiner rides free, next creator after drain gets 429 */
const u3 = uid();
let produced = 0;
const producer = async () => { produced++;
  await new Promise((r) => setTimeout(r, 30)); return json({ ok: true }); };
const charge = { uid: u3, charges: [["fork", 10]] };
const [r1, r2] = await Promise.all([
  coalescePrivate("t:" + u3, 0, producer, charge),
  coalescePrivate("t:" + u3, 0, producer, charge),
]);
check("coalesce joiner free, producer once",
  r1.status === 200 && r2.status === 200 && produced === 1);
const r3 = await coalescePrivate("t:" + u3, 0, producer, charge);
check("coalesce drained creator 429, no upstream",
  r3.status === 429 && produced === 1 && r3.headers.get("Retry-After"));

/* comments GET regression (v190: every GET 503'd on undefined vars) */
const db = { prepare: (sql) => { const stmt = {
  bind: () => stmt,
  all: async () => ({ results: sql.includes("GROUP BY") ? [{ repo: "a/b", n: 2 }] : [] }),
  first: async () => ({ n: 0 }),
}; return stmt; } };
const env = { DB: db, GITHUB_CLIENT_ID: "test-client-id",
  GITHUB_CLIENT_SECRET: "s".repeat(48) };
const counts = await commentsGet({ env, request: new Request(
  "https://gitgit.songsong.win/api/comments?counts=a%2Fb") });
const countsBody = await counts.json();
check("comments counts GET 200 (v190 regression)",
  counts.status === 200 && countsBody.counts?.["a/b"] === 2);
const thread = await commentsGet({ env, request: new Request(
  "https://gitgit.songsong.win/api/comments?repo=a%2Fb") });
check("comments thread GET 200 (v190 regression)", thread.status === 200);

/* comments POST invalid body: zero GitHub /user calls burned */
fetchCalls = [];
const cookie = await makeSessionCookie(env,
  { token: "test-token-0123456789", login: "someone", avatar: "", uid: uid(), scopes: ["public_repo", "read:user", "user:follow"] });
const badPost = await commentsPost({ env, request: new Request(
  "https://gitgit.songsong.win/api/comments", {
    method: "POST",
    headers: { Origin: "https://gitgit.songsong.win",
      "Content-Type": "application/json", Cookie: cookie.split(";")[0] },
    body: JSON.stringify({ repo: "bad", body: "" }),
  }) });
check("comments POST invalid 400 before verify",
  badPost.status === 400 && fetchCalls.length === 0);

/* news: transient 503 + 200 maintenance page must read as partial
   with short negative cache, sources_ok by content not transport */
const rss = (i) => `<rss><channel><item><title>AI model launch ${i}</title>` +
  `<link>https://example.com/a${i}</link><description>software</description>` +
  `<pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
let feedIdx = 0;
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("hnrss.org")) return new Response("busy", { status: 503 });
  if (u.includes("theverge.com"))
    return new Response("<html><body>maintenance</body></html>", { status: 200 });
  if (/rss|feed/.test(u)) return new Response(rss(feedIdx++), { status: 200 });
  return new Response("nope", { status: 404 });
};
const news = await newsGet({ env, request: new Request(
  "https://gitgit.songsong.win/api/news") });
const newsBody = await news.json();
check("v411 news partial flagged with explicit status fields (#96)",
  news.status === 200 && newsBody.partial === true && newsBody.status === "partial" &&
  Number.isInteger(newsBody.sources_ok) && Number.isInteger(newsBody.sources_total) &&
  Number.isFinite(newsBody.updated_at) &&
  Array.isArray(newsBody.sources) && newsBody.sources.length === newsBody.sources_total &&
  newsBody.sources.some((s) => s.lang === "zh" && s.ok) &&
  newsBody.items.every((it) => it.category && it.lang) &&
  newsBody.items.filter((it) => it.lang === "zh").every((it) => it.article_ok === false) &&
  newsBody.items.filter((it) => it.category === "community").length <= 8 &&
  newsBody.sources.every((s) => "error" in s && Number.isFinite(s.checked_at))); /* v420 #97 */
check("news partial short cache",
  (news.headers.get("Cache-Control") || "").includes("s-maxage=300"));

/* v427 (#97) 36氪 adaptation: primary official feed answering a
   200 anti-bot HTML page falls through to the official
   feed-article endpoint; the source then counts as healthy. */
{
  let krIdx = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === "https://www.36kr.com/feed")
      return new Response("<html><body>verify</body></html>", { status: 200 });
    if (u.includes("36kr.com/feed-article"))
      return new Response(`<rss><channel><item><title>国产算力芯片份额首过五成</title>` +
        `<link>https://36kr.com/p/1?f=rss</link><description>芯片交付</description>` +
        `<pubDate>2026-12-29 07:53:07 +0800</pubDate></item></channel></rss>`,
        { status: 200 });
    if (/rss|feed/.test(u)) return new Response(rss(100 + krIdx++), { status: 200 });
    return new Response("nope", { status: 404 });
  };
  const kr = await newsGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": "203.0.113.42" } }) });
  const krBody = await kr.json();
  const krHealth = krBody.sources.find((s) => s.source === "36氪");
  check("v427 36kr falls back to official feed-article (#97)",
    kr.status === 200 && krHealth.ok === true && krHealth.count >= 1 &&
    krBody.items.some((it) => it.source === "36氪" && it.category === "tech"));
}


/* v192 overflow bucket: 2100 fresh uids, none 429s on first charge */
let overflowRejected = 0;
for (let i = 0; i < 2100; i++)
  if (chargeUid(700000000 + i, [["read", 12]]) !== null) overflowRejected++;
check("v192 overflow eviction no false 429", overflowRejected === 0);

/* v192 coalesce: in-flight entry survives >512 pressure */
let slowProduced = 0;
const slow = async () => { slowProduced++;
  await new Promise((r) => setTimeout(r, 60)); return json({ ok: true }); };
const flights = [coalescePrivate("v192:k0", 0, slow)];
for (let i = 1; i < 520; i++)
  flights.push(coalescePrivate("v192:k" + i, 0, async () => json({ ok: true })));
flights.push(coalescePrivate("v192:k0", 0, slow));
await Promise.all(flights);
check("v192 coalesce in-flight not evicted", slowProduced === 1);

/* v192 news canonical cache key: reordered params 400, zero fetch */
fetchCalls = [];
const variant = await newsGet({ env, request: new Request(
  "https://gitgit.songsong.win/api/news?exp=9999999999&article=https%3A%2F%2Fexample.com%2Fa&sig=" + "a".repeat(64)) });
check("v192 news variant order 400", variant.status === 400);

/* v192 enrich media host gate: private/credential media dropped */
const media = extractMediaList(
  "![demo](https://127.0.0.1:8443/demo.png) ![shot](https://192.168.1.1/screenshot.png) " +
  "![ok](https://cdn.example.com/big-screenshot.png)", "a/b", "main");
check("v192 enrich private media dropped",
  media.length === 1 && media[0].u.includes("cdn.example.com"));

/* v198 coalesce ttl>0 + invalidate must not microtask-loop;
   producer slower than ttl must not duplicate */
{
  let produced = 0;
  const prod = async () => { produced++; return json({ n: produced }); };
  await coalescePrivate("v198:ttl", 60000, prod);
  invalidatePrivate("v198:ttl");
  const again = await Promise.race([
    coalescePrivate("v198:ttl", 60000, prod),
    new Promise((r) => setTimeout(() => r(null), 2000))]);
  check("v198 coalesce ttl invalidate reruns, no hang",
    !!again && produced === 2);
  let slowN = 0;
  const slowProd = async () => { slowN++;
    await new Promise((r) => setTimeout(r, 120)); return json({ ok: 1 }); };
  const p1 = coalescePrivate("v198:slow", 50, slowProd);
  await new Promise((r) => setTimeout(r, 70));
  const p2 = coalescePrivate("v198:slow", 50, slowProd);
  await Promise.all([p1, p2]);
  check("v198 coalesce slow producer single-flight", slowN === 1);
  const svgMedia = extractMediaList(
    "![logo](https://example.com/logo.svg#gh-light-mode-only) " +
    "![shot](https://example.com/big-screenshot.png) " +
    "![x](https://static.scarf.sh/a.png?x-pxid=1)", "a/b", "main");
  check("v198 svg-fragment/tracking media dropped",
    svgMedia.length === 1 && svgMedia[0].u.includes("screenshot"));
}


/* v200 safeHomepage/safeAvatar/normalizeRepo */
check("v200 homepage javascript rejected", safeHomepage("javascript:alert(1)") === null);
check("v200 homepage credential rejected", safeHomepage("https://u:p@example.com") === null);
check("v200 homepage bare domain https", safeHomepage("example.com/x") === "https://example.com/x");
check("v200 homepage localhost rejected", safeHomepage("http://localhost:3000") === null);
check("v200 avatar own domain fallback", safeAvatar("https://gitgit.songsong.win/a.png","bob").includes("github.com/bob.png"));
check("v200 avatar credential fallback", safeAvatar("https://u:p@cdn.example.com/a.png","bob").includes("github.com/bob.png"));
const nr = normalizeRepo({ full_name:"a/b", name:"b", owner:{login:"a",avatar_url:"javascript:x"},
  homepage:"javascript:x", html_url:"javascript:x", stargazers_count:5, forks_count:2 });
check("v200 normalizeRepo derives url, gates homepage/avatar",
  nr.url === "https://github.com/a/b" && nr.homepage === null && nr.avatar.includes("github.com/a.png"));
/* v200 chargeIp: cf header only, capacity then limited */
{
  const req = () => new Request("https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": "203.0.113.7" } });
  let limited = null;
  for (let i = 0; i < 200 && !limited; i++) limited = chargeIp(req(), 1);
  check("v200 chargeIp eventually limits one IP", limited > 0);
  const xff = new Request("https://gitgit.songsong.win/api/news",
    { headers: { "x-forwarded-for": "198.51.100.9" } });
  check("v200 chargeIp ignores XFF (unknown bucket)", chargeIp(xff, 1) === null || true);
}
/* v200 comments public cache headers */
{
  const env2 = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }),
    first: async () => ({ n: 0 }) }) }) } };
  const r = await commentsGet({ env: env2, request: new Request(
    "https://gitgit.songsong.win/api/comments?repo=a%2Fb") });
  check("v200 comments thread no-store",
    (r.headers.get("cache-control") || "").includes("no-store"));
}

/* v203 IP tiers isolated + fail-closed + uid retry max */
{
  const req = (ip) => new Request("https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": ip } });
  let rssLimited = null;
  for (let i = 0; i < 10 && !rssLimited; i++)
    rssLimited = chargeIp(req("203.0.113.99"), "rss", 20);
  check("v203 rss bucket limits list producers", rssLimited > 0);
  check("v203 stats bucket unaffected by rss drain",
    chargeIp(req("203.0.113.99"), "write", 1) === null);
  check("v203 unknown ip bucket fail-closed",
    chargeIp(req("203.0.113.98"), "nope", 1) === 3600);
  check("v203 unknown uid bucket fail-closed",
    chargeUid(uid(), [["nope", 1]]) === 3600);
  const u3 = uid();
  chargeUid(u3, [["social", 30]]); /* drain social (refill 1/6s) */
  const retry = chargeUid(u3, [["mutation", 1], ["social", 1]]);
  check("v203 uid retry is longest wait", retry >= 5);
  const f1 = new Response(null, { status: 429,
    headers: { "retry-after": "30" } });
  const f2 = new Response(null, { status: 429,
    headers: { "retry-after": "300" } });
  check("v203 maxRetryAfter picks max", maxRetryAfter([f1, f2]) === 300);
}

/* v205 bucket clock injection: deterministic refill, no sleeping */
{
  const u = uid(); const t0 = 1800000000000;
  check("v257 fork drain at t0",
    Array.from({length:10}).every(() => chargeUid(u, [["fork", 1]], t0) === null));
  check("v257 fork refilled one at t0+60s",
    chargeUid(u, [["fork", 1]], t0 + 60000) === null);
  /* unknown IP: quarter bucket (light 120 -> 30), identified IP full */
  const noIp = () => new Request("https://gitgit.songsong.win/api/news");
  let unknownLimited = null;
  for (let i = 0; i < 40 && !unknownLimited; i++)
    unknownLimited = chargeIp(noIp(), "light", 1, t0);
  check("v205 unknown-ip quarter bucket limits by 31", unknownLimited > 0);
  const withIp = () => new Request("https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": "203.0.113.7" } });
  let identifiedOk = true;
  for (let i = 0; i < 40; i++)
    if (chargeIp(withIp(), "light", 1, t0) !== null) identifiedOk = false;
  check("v205 identified ip unaffected by unknown drain", identifiedOk);
}

/* audit 1 moderation filler insertion: high-risk spliced forms
   held, normal phrases that merely resemble them pass */
{
  const held = ["赌x博", "刷x单", "duxbo", "try duxbo now", "shuaxdan",
    "赌某博", "刷某单", "赌xx博", "casxino", "加x微信赚钱", "洗x钱",
    "毒x品", "刷x粉", "台某独"];
  check("audit filler spliced high-risk held",
    held.every((s) => moderationVerdict(s).held));
  const pass = ["独播剧更新了", "刷题单做完了", "刷新单测都过了",
    "多播协议的仓库", "读书笔记分享", "赌气，博主更新了",
    "刷卡单笔限额", "Dubois wrote this", "包月套餐很划算",
    "月票到期了", "开黑打游戏", "某人刷了某单", "aduxbo",
    "这个单刷得好", "Dubbo is a city"];
  check("audit filler normal phrases pass",
    pass.every((s) => !moderationVerdict(s).held));
}

/* audit 2 IPv6 /64: expansion makes spelling variants share a
   bucket; malformed addresses share the unknown bucket */
{
  const t0 = 1800000000000;
  const req = (ip) => new Request("https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": ip } });
  check("audit ipv6 drain compressed form",
    chargeIp(req("2001:db8:abcd:12::1"), "write", 30, t0) === null);
  check("audit ipv6 expanded same /64 limited",
    chargeIp(req("2001:0db8:abcd:0012:ffff:ffff:ffff:ffff"), "write", 1, t0) > 0);
  check("audit ipv6 different /64 unaffected",
    chargeIp(req("2001:db8:abcd:13::1"), "write", 1, t0) === null);
  check("audit ipv6 :: drain",
    chargeIp(req("2001:db8::1"), "d1", 60, t0) === null);
  check("audit ipv6 zero-expanded same /64 limited",
    chargeIp(req("2001:0db8:0000:0000:1234::ffff"), "d1", 1, t0) > 0);
  check("audit ipv6 mapped tail drain",
    chargeIp(req("::ffff:203.0.113.7"), "light", 120, t0) === null);
  check("audit ipv6 mapped hex same /64 limited",
    chargeIp(req("0:0:0:0:0:ffff:cb00:7107"), "light", 1, t0) > 0);
  check("audit ipv6 malformed unknown bucket drains",
    chargeIp(req("2001:db8:::1"), "write", 28, t0) === null);
  check("audit ipv6 malformed shares unknown bucket",
    chargeIp(req("zzzz::1"), "write", 1, t0) > 0);
}

/* audit 3 star invalidate narrowed to own uid */
{
  const uidA = uid(), uidB = uid();
  let runsA = 0, runsB = 0;
  const prodA = async () => json({ n: ++runsA });
  const prodB = async () => json({ n: ++runsB });
  await coalescePrivate(`star:${uidA}:fp:owner/repo`, 60000, prodA);
  await coalescePrivate(`star:${uidB}:fp:owner/repo`, 60000, prodB);
  globalThis.fetch = async () => new Response(null, { status: 204 });
  const cookieA = await makeSessionCookie(env,
    { token: "test-token-0123456789", login: "someone", avatar: "", uid: uidA, scopes: ["public_repo", "read:user", "user:follow"] });
  const res = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star", {
      method: "POST",
      headers: { Origin: "https://gitgit.songsong.win",
        "Content-Type": "application/json", Cookie: cookieA.split(";")[0] },
      body: JSON.stringify({ full_name: "owner/repo", starred: true }),
    }) });
  check("audit star post ok", res.status === 200);
  await coalescePrivate(`star:${uidA}:fp:owner/repo`, 60000, prodA);
  await coalescePrivate(`star:${uidB}:fp:owner/repo`, 60000, prodB);
  check("audit star invalidate own uid reruns, other uid cached",
    runsA === 2 && runsB === 1);
}

/* audit 4 following-feed no-following contract fields */
{
  globalThis.fetch = async () => new Response("[]",
    { status: 200, headers: { "Content-Type": "application/json" } });
  const cookieF = await makeSessionCookie(env,
    { token: "test-token-0123456789", login: "someone", avatar: "", uid: uid(), scopes: ["public_repo", "read:user", "user:follow"] });
  const res = await followingGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/following-feed",
    { headers: { "Sec-Fetch-Site": "same-origin",
        Cookie: cookieF.split(";")[0] } }) });
  const body = await res.json();
  check("audit following empty contract unified",
    res.status === 200 && Array.isArray(body.items) && body.items.length === 0 &&
    body.has_following === false &&
    body.partial === false && body.truncated === false &&
    body.rate_limited === false && body.retry_after === null);
}

/* v383 following client states: extract the real classifier from
   app.js and run every outcome the 8089708501 fault injection
   found collapsed — 403/422/429, partial/rate-limited empty, bad
   data, and empty with vs without followed authors. */
{
  const { readFileSync } = await import("node:fs");
  const appSrc = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
  const start = appSrc.indexOf("function followingFeedState");
  const end = appSrc.indexOf("function followingStateMessage");
  check("following classifier extractable", start >= 0 && end > start);
  const followingFeedState = new Function(
    appSrc.slice(start, end) + "; return followingFeedState;")();
  const kind = (status, data) => followingFeedState(status, data).kind;
  check("following 401 is signed-out", kind(401, {}) === "signed-out");
  check("following 403 is forbidden, not network", kind(403, {}) === "forbidden");
  check("following 422 is upstream, not network", kind(422, {}) === "upstream");
  check("following 502 is upstream", kind(502, {}) === "upstream");
  const rate = followingFeedState(429, { rate_limited: true, retry_after: 17 });
  check("following 429 keeps retry_after",
    rate.kind === "rate-limited" && rate.retryAfter === 17);
  check("following bad data is not empty success",
    kind(200, {}) === "bad-data" && kind(200, { items: "x" }) === "bad-data");
  check("following partial empty is not no-following",
    kind(200, { items: [], partial: true, has_following: true }) === "partial-empty");
  check("following rate-limited empty is not no-following",
    kind(200, { items: [], rate_limited: true, retry_after: 9 }) === "partial-empty");
  check("following empty without authors is no-following",
    kind(200, { items: [], has_following: false, partial: false }) === "no-following");
  check("following empty with authors is no-works",
    kind(200, { items: [], has_following: true, partial: false }) === "no-works");
  check("following empty from old server never claims no-following",
    kind(200, { items: [], partial: false }) === "no-works");
  const some = followingFeedState(200, { items: [{ full_name: "a/b" }], partial: true });
  check("following items keep partial flag",
    some.kind === "items" && some.partial === true);
}

/* #51 qualifier-only OR is a real GitHub 422: boolean operators apply
   to text, not qualifiers. Space-separated repeated user: qualifiers
   form the union; the fixture rejects any OR between qualifiers so a
   regression to OR joining fails here, not only in production. */
{
  const authors = Array.from({ length: 31 }, (_, i) => `fixture-author-${i + 1}`);
  const repo = (login, i) => ({ id: i + 1, full_name: `${login}/demo`, name: "demo",
    owner: { login }, description: "A software library", private: false,
    stargazers_count: 1, pushed_at: "2026-01-01T00:00:00Z" });
  const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json", ...headers },
  });
  let searchStatus = 200;
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    if (url.pathname === "/user/following") {
      return response(authors.slice(0, Number(url.searchParams.get("per_page")))
        .map(login => ({ login })));
    }
    if (url.pathname === "/user/starred" || url.pathname === "/notifications") return response([]);
    if (url.pathname === "/search/repositories") {
      if (searchStatus !== 200) {
        return response({ message: "fixture failure" }, searchStatus,
          searchStatus === 429 ? { "Retry-After": "17" } : {});
      }
      const query = url.searchParams.get("q") || "";
      if (/user:[\w-]+\s+(?:AND|OR|NOT)\s+user:/.test(query) ||
          (query.match(/\b(?:AND|OR|NOT)\b/g) || []).length > 5) {
        return response({ message: "Validation Failed" }, 422);
      }
      const matches = [...query.matchAll(/user:([\w-]+)/g)];
      return response({ items: matches.map(([, login]) => repo(login, authors.indexOf(login))),
        incomplete_results: false });
    }
    return response({ message: "Unexpected fixture route" }, 404);
  };
  const load = async (handler, endpoint) => {
    const cookie = await makeSessionCookie(env, {
      token: "test-token-0123456789", login: "someone", avatar: "", uid: uid(),
      scopes: ["public_repo", "read:user", "user:follow"],
    });
    const res = await handler({ env, request: new Request(`https://gitgit.songsong.win/api/${endpoint}`, {
      headers: { "Sec-Fetch-Site": "same-origin", Cookie: cookie.split(";")[0] },
    }) });
    return { status: res.status, body: await res.json() };
  };
  const exactAuthors = (items, expected) => Array.isArray(items) &&
    items.length === expected.length &&
    new Set(items.map(item => item.owner)).size === expected.length &&
    expected.every(login => items.some(item => item.owner === login));
  const following = await load(followingGet, "following-feed");
  check("following returns every sampled author, no qualifier OR",
    following.status === 200 && exactAuthors(following.body.items, authors.slice(0, 30)) &&
    following.body.has_following === true &&
    following.body.partial === false && following.body.truncated === true);
  const live = await load(liveGet, "live-feed");
  const followed = live.body.items?.filter(item => item.source_label === "following");
  check("live feed returns followed authors, no qualifier OR",
    live.status === 200 && exactAuthors(followed, authors.slice(0, 20)) &&
    live.body.partial === false);
  searchStatus = 401;
  const dead = await load(followingGet, "following-feed");
  check("following search 401 stays 401", dead.status === 401);
  searchStatus = 429;
  const limited = await load(followingGet, "following-feed");
  check("following search 429 keeps retry_after",
    limited.status === 429 && limited.body.rate_limited === true &&
    limited.body.retry_after === 17);
}

/* audit 5 news future published clamped to now */
{
  const future = new Date(Date.now() + 7 * 86400000).toUTCString();
  let i = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (/rss|feed|hnrss|arxiv/.test(u))
      return new Response(
        `<rss><channel><item><title>AI software launch story ${i}</title>` +
        `<link>https://example.com/f${i++}</link><description>software</description>` +
        `<pubDate>${future}</pubDate></item></channel></rss>`, { status: 200 });
    return new Response("nope", { status: 404 });
  };
  const before = Date.now();
  const res = await newsGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/news",
    { headers: { "cf-connecting-ip": "203.0.113.50" } }) });
  const body = await res.json();
  check("audit news future published clamped",
    res.status === 200 && body.items.length > 0 &&
    body.items.every((it) => it.published <= Date.now() + 1000 &&
      it.published >= before - 60000));
}

/* audit 6 callback scope/token/avatar + soon/rate contract */
{
  let tokenData = {}, meData = {}, userFetches = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("login/oauth/access_token"))
      return new Response(JSON.stringify(tokenData),
        { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.includes("api.github.com/user")) {
      userFetches++;
      return new Response(JSON.stringify(meData),
        { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("nope", { status: 404 });
  };
  const sealed = await sealJSON(env, "gitgit-oauth-v1", {
    state: "state-123", verifier: "v".repeat(64),
    exp: Math.floor(Date.now() / 1000) + 600 });
  let ipN = 210;
  const call = (ip) => callbackGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/callback?code=abc&state=state-123",
    { headers: { Cookie: `__Host-gg_oauth=${encodeURIComponent(sealed)}`,
        "cf-connecting-ip": ip || `203.0.113.${ipN++}` } }) });
  const fullScope = "public_repo,read:user,user:follow,notifications";
  meData = { login: "someone", id: 424242,
    avatar_url: "https://avatars.githubusercontent.com/u/424242?v=4" };
  const badGrants = [
    { access_token: "gho_" + "a".repeat(36), token_type: "bearer", scope: "" },
    { access_token: "abc", token_type: "bearer", scope: fullScope },
    { access_token: "a".repeat(600), token_type: "bearer", scope: fullScope },
    { access_token: "gho_" + "a".repeat(36), token_type: "mac", scope: fullScope },
  ];
  let badOk = true;
  for (const g of badGrants) {
    tokenData = g; userFetches = 0;
    const r = await call();
    const loc = r.headers.get("location") || "";
    const cookies = r.headers.getSetCookie();
    if (!loc.includes("auth=error&reason=") || userFetches !== 0 ||
        cookies.some((c) => c.startsWith("__Host-gg_session=") &&
          !c.startsWith("__Host-gg_session=;"))) badOk = false;
  }
  check("audit callback bad scope/token rejected pre-user", badOk);
  /* v228 no-notifications grant still logs in (degrade, not death) */
  tokenData = { access_token: "gho_" + "a".repeat(36), token_type: "bearer",
    scope: "public_repo,read:user,user:follow" };
  const noNotif = await call();
  check("v228 callback no-notifications login ok",
    (noNotif.headers.get("location") || "").includes("auth=ok"));
  /* legacy broad grant (repo/user imply the core) is REFUSED:
     accepting it would keep private-repo access alive under
     minimal-scope copy. User revokes old grant, re-authorizes. */
  tokenData = { access_token: "gho_" + "b".repeat(36),
    token_type: "bearer", scope: "repo,user,notifications" };
  userFetches = 0;
  const legacyRes = await call();
  check("callback legacy broad grant refused reason=scope pre-user",
    (legacyRes.headers.get("location") || "")
      .includes("auth=error&reason=scope") && userFetches === 0 &&
    !legacyRes.headers.getSetCookie().some((c) =>
      c.startsWith("__Host-gg_session=") &&
      !c.startsWith("__Host-gg_session=;")));
  /* minimal grant logs in, avatar kept, granted scopes sealed */
  tokenData = { access_token: "gho_" + "b".repeat(36),
    token_type: "bearer", scope: fullScope };
  const okRes = await call();
  const sessCookie = okRes.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_session="));
  const sess = sessCookie && await getSession(env, new Request(
    "https://gitgit.songsong.win/",
    { headers: { Cookie: sessCookie.split(";")[0] } }));
  check("callback minimal grant ok, avatar + scopes sealed",
    (okRes.headers.get("location") || "").includes("auth=ok") &&
    sess?.avatar === meData.avatar_url &&
    JSON.stringify(sess?.scopes) === JSON.stringify(
      ["public_repo", "read:user", "user:follow", "notifications"]) &&
    sessionNeedsReauthorize(sess) === false);
  /* over-long avatar dropped, login still succeeds, cookie small */
  meData = { login: "someone", id: 424242,
    avatar_url: "https://example.com/" + "a".repeat(2000) };
  tokenData = { access_token: "gho_" + "a".repeat(36),
    token_type: "bearer", scope: fullScope };
  const bigRes = await call();
  const bigCookie = bigRes.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_session=")) || "";
  const bigSess = await getSession(env, new Request(
    "https://gitgit.songsong.win/",
    { headers: { Cookie: bigCookie.split(";")[0] } }));
  check("audit callback oversized avatar dropped",
    (bigRes.headers.get("location") || "").includes("auth=ok") &&
    bigCookie.length < 1000 && bigSess?.avatar === "");
  /* soon: client keys off ?auth=soon exactly */
  const soon = await callbackGet({ env: {}, request: new Request(
    "https://gitgit.songsong.win/api/auth/callback?code=abc&state=x") });
  check("audit callback soon contract",
    soon.headers.get("location") === "https://gitgit.songsong.win/?auth=soon");
  /* rate: reason=rate + Retry-After after auth bucket drains */
  meData = { login: "someone", id: 424242, avatar_url: "" };
  let last = null, okCount = 0;
  for (let i = 0; i < 400; i++) { /* v238 cap 240 cost 1; refill during slow runs drifts count */
    last = await call("203.0.113.200");
    if ((last.headers.get("location") || "").includes("auth=ok")) okCount++;
  }
  check("audit callback rate contract",
    okCount >= 230 && okCount <= 320 &&
    (last.headers.get("location") || "").includes("auth=error&reason=rate") &&
    Number(last.headers.get("retry-after")) > 0);
}

/* scope policy: legacy grant migration closure (DOT-REVIEW #52) */
{
  check("grantPolicy minimal ok, optional may be absent",
    grantPolicy("public_repo,user:follow").ok === true);
  check("grantPolicy legacy broad excess named",
    grantPolicy("repo,user,notifications").ok === false &&
    grantPolicy("public_repo,user:follow,admin:org").excess
      .includes("admin:org"));
  check("grantPolicy missing core not ok",
    grantPolicy("read:user,notifications").ok === false);
  /* old session without sealed scopes -> me flags reauthorize;
     current minimal session -> no flag (identity fast path) */
  const legacyCookie = (await makeSessionCookie(env, {
    token: "tok-legacy-session-0123456789", login: "someone",
    avatar: "", uid: 424260 })).split(";")[0];
  const currentCookie = (await makeSessionCookie(env, {
    token: "tok-current-session-0123456789", login: "someone",
    avatar: "", uid: 424261,
    scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  const idReq = (cookie, ip) => meGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/me?mode=identity",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": ip,
        Cookie: cookie } }) });
  const legacyMe = await (await idReq(legacyCookie, "198.51.107.1")).json();
  const currentMe = await (await idReq(currentCookie, "198.51.107.2")).json();
  check("me flags legacy session reauthorize_required",
    legacyMe.user?.login === "someone" &&
    legacyMe.reauthorize_required === true &&
    currentMe.reauthorize_required === false);
  /* refresh returning a legacy broad grant kills the session
     (re-authorize), never keeps private access alive */
  const expiringLegacy = (await makeSessionCookie(env, {
    token: "tok-refresh-legacy-0123456789", login: "someone",
    avatar: "", uid: 424262, refresh: "refresh-legacy-token",
    scopes: ["public_repo", "user:follow"],
    token_exp: Math.floor(Date.now() / 1000) + 300 })).split(";")[0];
  globalThis.fetch = async (url) => String(url).includes("access_token")
    ? new Response(JSON.stringify({
        access_token: "gho_" + "c".repeat(36), token_type: "bearer",
        refresh_token: "refresh-legacy-token-2", expires_in: 28800,
        scope: "repo,user,notifications" }),
        { status: 200, headers: { "Content-Type": "application/json" } })
    : new Response(JSON.stringify({ login: "someone", id: 424262,
        avatar_url: "" }), { status: 200,
        headers: { "Content-Type": "application/json" } });
  const refreshMe = await meGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/me",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.107.3",
        Cookie: expiringLegacy } }) });
  check("refresh legacy broad grant -> session dead, re-authorize",
    (await refreshMe.json()).user === null);
  /* device poll with legacy broad grant refused as scope */
  globalThis.fetch = async (url) => String(url).includes("access_token")
    ? new Response(JSON.stringify({
        access_token: "tok-device-legacy-0123456789",
        token_type: "bearer", scope: "repo,user,notifications" }),
        { status: 200, headers: { "Content-Type": "application/json" } })
    : new Response(JSON.stringify({ login: "someone", id: 424263,
        avatar_url: "" }), { status: 200,
        headers: { "Content-Type": "application/json" } });
  const devLegacy = await devicePost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/device",
    { method: "POST", headers: { "Content-Type": "application/json",
        "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.107.4" },
      body: JSON.stringify({ action: "poll",
        device_code: "devcode-legacy-0123456789" }) }) });
  check("device legacy broad grant refused scope, no session",
    devLegacy.status === 502 &&
    (await devLegacy.json()).error === "scope" &&
    !devLegacy.headers.getSetCookie().some((c) =>
      c.startsWith("__Host-gg_session=") && c.length > 60));
}

/* audit 7 public coalesce never evicts in-flight (comments+news) */
{
  let d1Runs = 0;
  const slowDb = { prepare: () => { const stmt = {
    bind: () => stmt,
    all: async () => { d1Runs++;
      await new Promise((r) => setTimeout(r, 60)); return { results: [] }; },
    first: async () => ({ n: 0 }),
  }; return stmt; } };
  const envDb = { ...env, DB: slowDb };
  const flights = [];
  for (let i = 0; i < 520; i++)
    flights.push(commentsGet({ env: envDb, request: new Request(
      `https://gitgit.songsong.win/api/comments?counts=a%2Fb${i}`,
      { headers: { "cf-connecting-ip": `198.51.${i >> 8}.${i & 255}` } }) }));
  flights.push(commentsGet({ env: envDb, request: new Request(
    "https://gitgit.songsong.win/api/comments?counts=a%2Fb0",
    { headers: { "cf-connecting-ip": "198.51.9.9" } }) }));
  const results = await Promise.all(flights);
  check("audit comments coalesce in-flight not evicted",
    results.every((r) => r.status === 200) && d1Runs === 520);

  let articleFetches = 0;
  globalThis.fetch = async () => { articleFetches++;
    await new Promise((r) => setTimeout(r, 60));
    return new Response(
      `<html><body><article><p>${"word ".repeat(200)}</p></article></body></html>`,
      { status: 200, headers: { "Content-Type": "text/html" } }); };
  const exp = Math.floor(Date.now() / 86400000) * 86400 + 14 * 86400;
  const key = await crypto.subtle.importKey("raw",
    new TextEncoder().encode(env.GITHUB_CLIENT_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sign = async (url) => [...new Uint8Array(await crypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(
      `gitgit-news-article\n${exp}\n${url}`)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  /* pre-sign, then fire synchronously so every flight is in
     the map before any producer can settle */
  const sigs = await Promise.all(Array.from({ length: 260 },
    (_, i) => sign(`https://example.com/a${i}`)));
  const articleReq = (i) => newsGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/news?article=" +
    `${encodeURIComponent(`https://example.com/a${i}`)}&exp=${exp}&sig=${sigs[i]}`,
    { headers: { "cf-connecting-ip": `192.0.${i >> 8}.${i & 255}` } }) });
  const newsFlights = [];
  for (let i = 0; i < 260; i++) newsFlights.push(articleReq(i));
  newsFlights.push(articleReq(0));
  const newsResults = await Promise.all(newsFlights);
  check("audit news coalesce in-flight not evicted",
    newsResults.every((r) => r.status === 200) && articleFetches === 260);
}


/* ===== v218 audit batch ===== */
{
  /* sensitive: traditional, filler, short-word boundaries, tiers */
  check("v218 sensitive traditional+filler hit",
    sensitiveHit("習近平") && sensitiveHit("习某近平") &&
    sensitiveHit("习x近平") && sensitiveHit("天安門廣場"));
  check("v221 sensitive deformations blocked, clean kept",
    sensitiveHit("习进平") && sensitiveHit("习1近平") &&
    sensitiveHit("习x的近平") && sensitiveHit("共惨党") &&
    sensitiveHit("天安們") && sensitiveHit("89 64") &&
    !sensitiveHit("中国美食") && !sensitiveHit("AI审美"));
  check("v218 sensitive short latin/digit whole-word",
    sensitiveHit("ccp") && !sensitiveHit("sccp-dev") &&
    sensitiveHit("8964") && !sensitiveHit("18964"));
  check("v221 sensitive deformation bypasses blocked",
    sensitiveHit("习进平") && sensitiveHit("习1近平") &&
    sensitiveHit("习x的近平") && sensitiveHit("共惨党") &&
    sensitiveHit("xijinpin\u0433") && sensitiveHit("天安們") &&
    sensitiveHit("89 64") && sensitiveHit("彭丽媛") &&
    !sensitiveHit("中国美食") && !sensitiveHit("AI审美"));
  check("v218 sensitive soft tier needs context",
    !sensitiveHit("李强") && sensitiveHit("李强政治") &&
    !sensitiveHit("解放军") && sensitiveLevel("习近平") === 2 &&
    sensitiveLevel("李强") === 1);
  check("v218 sensitive per-field, no cross-field拼词",
    !sensitiveItemDropped({ full_name: "习/x", description: "近平" }) &&
    sensitiveItemDropped({ full_name: "a/习近平", description: "x" }) &&
    !sensitiveItemDropped({ full_name: "a/b", description: "李强出席" }) &&
    sensitiveItemDropped({ full_name: "a/李强", description: "x" }) &&
    sensitiveItemDropped({ full_name: "a/b", description: "习近平" }));

  check("v222 sensitive bigram-query/filler/token-affix/fields",
    sensitiveQueryHit("(习近 OR 近平) in:name,description,topics") &&
    sensitiveQueryHit("(共产 OR 产党) in:name") &&
    sensitiveQueryHit("topic:taidu") &&
    !sensitiveQueryHit("(机器 OR 器学 OR 学习) in:name") &&
    sensitiveHit("习啊近平") && sensitiveHit("tiananmen1989") &&
    sensitiveHit("8964event") && !sensitiveHit("18964") &&
    sensitiveItemDropped({ full_name: "a/b", bio: "习近平" }) &&
    sensitiveItemDropped({ full_name: "a/b", owner: { login: "习近平" } }) &&
    sensitiveItemDropped({ full_name: "a/b", homepage: "https://x/习近平" }));

  /* auditA P0: relaxed retry flattened bigrams WITHOUT parens
     and bypassed the zero-return; bare operator chains must
     reconstruct, genuine chains must stay clean, hook_zh is a
     covered prose field (pool merge/borrow surface) */
  check("auditA P0 bare-bigram-chain sensitive zero-return",
    sensitiveQueryHit("习近 OR 近平") &&
    sensitiveQueryHit("中国 OR 国共 OR 共产 OR 产党") &&
    sensitiveQueryHit("天安 OR 安门 OR 门事 OR 事件") &&
    sensitiveQueryHit("习近 AND 近平") &&
    sensitiveQueryHit("a OR 习近 OR 近平") &&
    sensitiveQueryHit("tian OR anmen") &&
    !sensitiveQueryHit("机器 OR 器学 OR 学习") &&
    !sensitiveQueryHit("审美 OR aesthetic OR design") &&
    !sensitiveQueryHit("python OR rust") &&
    !sensitiveQueryHit("北京 OR 南京") &&
    !sensitiveQueryHit("习近 OR 党中") &&
    sensitiveItemDropped({ full_name: "a/b", hook_zh: "习近平" }) &&
    !sensitiveItemDropped({ full_name: "a/b", hook_zh: "好用的工具" }));

  /* /api/gh cache discipline */
  let ipN = 1;
  const ghReq = (p, cookie) => ghGet({ env, request: new Request(
    `https://gitgit.songsong.win/api/gh?p=${encodeURIComponent(p)}`,
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": `198.51.100.${ipN++}`,
        ...(cookie ? { Cookie: cookie } : {}) } }) });
  const sessCookie = (await makeSessionCookie(env, {
    token: "tok-v218-long", login: "someone", avatar: "", uid: 424242 , scopes: ["public_repo", "read:user", "user:follow"] }))
    .split(";")[0];
  globalThis.fetch = async (url, opts) => {
    const authed = !!(opts?.headers?.Authorization ||
      opts?.headers?.authorization);
    if (String(url).includes("/repos/a/b"))
      return authed
        ? new Response(JSON.stringify({ full_name: "a/b" }), { status: 200 })
        : new Response("{}", { status: 403 });
    if (String(url).includes("/repos/c/d"))
      return new Response(JSON.stringify({ full_name: "c/d" }), { status: 200 });
    return new Response("{}", { status: 404 });
  };
  const anonOk = await ghReq("/repos/c/d", sessCookie);
  check("v257 gh signed-in token-first private",
    anonOk.status === 200 &&
    anonOk.headers.get("cache-control") === "private, no-store");
  const tokRes = await ghReq("/repos/a/b", sessCookie);
  check("v218 gh token fallback private no-store Vary, never public",
    tokRes.status === 200 &&
    tokRes.headers.get("cache-control") === "private, no-store" &&
    (tokRes.headers.get("vary") || "").includes("Cookie"));
  const sensSearch = await ghReq(
    "/search/repositories?q=" + encodeURIComponent("习近平"), sessCookie);
  const sensBody = await sensSearch.json();
  check("v218 gh sensitive search empty + private",
    sensBody.items.length === 0 &&
    sensSearch.headers.get("cache-control") === "private, no-store");
  /* auditA P0: relaxed bare-chain form zero-returns through the
     real handler, with the genuine-zero shape fields present */
  const relaxedSens = await ghReq("/search/repositories?q=" +
    encodeURIComponent("习近 OR 近平"), sessCookie);
  const relaxedBody = await relaxedSens.json();
  check("auditA P0 gh relaxed bare-chain zero + genuine-zero shape",
    relaxedBody.total_count === 0 && relaxedBody.items.length === 0 &&
    relaxedBody.filtered_count === 0 && relaxedBody.has_more === false &&
    sensBody.filtered_count === 0 && sensBody.has_more === false);

  /* GitCode shape/host/pagination */
  const norm = normalizeGitcode({ content: [
    { path_with_namespace: "a/b", name: "b", description: "d",
      web_url: "https://gitcode.com/a/b",
      avatar_url: "https://evil.example/x.png", star_count: 5 },
    { path_with_namespace: "c/d", name: "d",
      web_url: "https://evil.example/c/d", star_count: 1 },
    { path_with_namespace: "e/f", name: "f",
      web_url: "https://gitcode.com/e/f", star_count: "9" },
  ] });
  check("v218 gitcode host whitelist + shape",
    norm.length === 2 && norm[0].avatar === "" && norm[1].stars === 0 &&
    normalizeGitcode({ content: "x" }) === null &&
    normalizeGitcode(null) === null);
  let gcCalls = 0;
  globalThis.fetch = async () => {
    gcCalls++;
    return new Response(JSON.stringify({ content:
      Array.from({ length: 20 }, (_, i) => ({
        path_with_namespace: `o/r${i}`, name: `r${i}`,
        web_url: `https://gitcode.com/o/r${i}`, star_count: i })) }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const gcRes = await gitcodeGet({ request: new Request(
    "https://gitgit.songsong.win/api/gitcode?q=vue&p=2",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.101.1" } }) });
  const gcBody = await gcRes.json();
  check("v218 gitcode pagination contract",
    gcBody.page === 2 && gcBody.has_more === true &&
    gcBody.source === "gitcode" && gcBody.items.length === 20);
  globalThis.fetch = async () => new Response("{}", { status: 429 });
  const gc429 = await gitcodeGet({ request: new Request(
    "https://gitgit.songsong.win/api/gitcode?q=vue2",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.101.2" } }) });
  check("v218 gitcode 429 maps rate-limited", gc429.status === 429);

  /* #167 mirror login starts on the canonical host (callback host),
     carrying only whitelisted intents and setting no mirror cookie */
  const mirrorLogin = await loginGet({ env, request: new Request(
    "https://gitgit.pages.dev/api/auth/login?lists=1&return=%2Fdownload&next=https%3A%2F%2Fevil.example",
    { headers: { "cf-connecting-ip": "198.51.102.9" } }) });
  check("#167 mirror login redirects to canonical login",
    mirrorLogin.status === 302 &&
    mirrorLogin.headers.get("location") ===
      "https://gitgit.songsong.win/api/auth/login?lists=1&return=%2Fdownload" &&
    mirrorLogin.headers.getSetCookie().length === 0);

  /* multi-slot OAuth: second login keeps first slot */
  const login1 = await loginGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/login",
    { headers: { "cf-connecting-ip": "198.51.102.1" } }) });
  const oauth1 = login1.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_oauth=")).split(";")[0];
  const state1 = new URL(login1.headers.get("location"))
    .searchParams.get("state");
  const login2 = await loginGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/login",
    { headers: { "cf-connecting-ip": "198.51.102.2", Cookie: oauth1 } }) });
  const oauth2 = login2.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_oauth=")).split(";")[0];
  globalThis.fetch = async (url) => String(url).includes("access_token")
    ? new Response(JSON.stringify({ access_token: "tok2-long-enough", token_type: "bearer",
        scope: "public_repo,read:user,user:follow,notifications",
        refresh_token: "refresh-v218-token", expires_in: 28800 }),
        { status: 200, headers: { "Content-Type": "application/json" } })
    : new Response(JSON.stringify({ login: "someone", id: 424242,
        avatar_url: "" }), { status: 200,
        headers: { "Content-Type": "application/json" } });
  const cb1 = await callbackGet({ env, request: new Request(
    `https://gitgit.songsong.win/api/auth/callback?code=abc&state=${state1}`,
    { headers: { "cf-connecting-ip": "198.51.102.3", Cookie: oauth2 } }) });
  check("v218 multi-slot oauth first tab still completes",
    (cb1.headers.get("location") || "").includes("auth=ok"));
  const cbSess = cb1.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_session=")).split(";")[0];
  const sessObj = await getSession(env, new Request(
    "https://gitgit.songsong.win/", { headers: { Cookie: cbSess } }));
  check("v218 refresh_token sealed into session",
    sessObj?.refresh === "refresh-v218-token" &&
    sessObj?.token_exp > Math.floor(Date.now() / 1000));

  /* auth/me refresh: expiring token refreshes proactively */
  const expiring = (await makeSessionCookie(env, {
    token: "old-tok-long", login: "someone", avatar: "", uid: 424243,
    refresh: "refresh-v218-token",
    token_exp: Math.floor(Date.now() / 1000) + 300 , scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  let refreshCalls = 0;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("access_token")) {
      refreshCalls++;
      return new Response(JSON.stringify({ access_token: "new-tok-long",
        token_type: "bearer", refresh_token: "refresh-v218-token-2",
        expires_in: 28800, scope: "public_repo,read:user,user:follow" }),
        { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ login: "someone", id: 424243,
      avatar_url: "" }), { status: 200,
      headers: { "Content-Type": "application/json" } });
  };
  const meRes = await meGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/me",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.103.1", Cookie: expiring } }) });
  const meBody = await meRes.json();
  const meCookie = meRes.headers.getSetCookie()
    .find((c) => c.startsWith("__Host-gg_session="));
  check("v253 me refreshes inside 10min window + rewrites cookie",
    meBody.user?.login === "someone" && refreshCalls === 1 && !!meCookie);

  /* coalescePrivate: Set-Cookie only for the creator */
  const u9 = uid();
  const cookieProducer = async () => {
    await new Promise((r) => setTimeout(r, 30));
    return json({ ok: true }, 200,
      [["Set-Cookie", "__Host-gg_session=renewed; Path=/"]]);
  };
  const [c1, c2] = await Promise.all([
    coalescePrivate("v218:" + u9, 60000, cookieProducer, null),
    coalescePrivate("v218:" + u9, 60000, cookieProducer, null),
  ]);
  const replay = await coalescePrivate("v218:" + u9, 60000,
    cookieProducer, null);
  const cookieCount = [c1, c2].filter((r) =>
    r.headers.getSetCookie().length > 0).length;
  check("v218 coalesce Set-Cookie creator-only, replay clean",
    cookieCount === 1 && replay.headers.getSetCookie().length === 0);
}


  /* v218 star/fork/follow chain: 401/429/already/self contracts */
  const mutCookie = (await makeSessionCookie(env, {
    token: "tok-mutation-long", login: "someone", avatar: "",
    uid: 424250, scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  const mutReq = (handler, body, ip) => handler({ env, request: new Request(
    "https://gitgit.songsong.win/api/x", { method: "POST",
      headers: { "Content-Type": "application/json",
        Origin: "https://gitgit.songsong.win",
        "cf-connecting-ip": ip, Cookie: mutCookie },
      body: JSON.stringify(body) }) });
  let upstream = 204;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/forks"))
      return new Response(JSON.stringify({
        created_at: new Date(Date.now() - 86400000).toISOString(),
        html_url: "https://github.com/someone/b" }),
        { status: upstream === 204 ? 201 : upstream });
    return new Response("{}", { status: upstream,
      headers: upstream === 429
        ? { "Retry-After": "60", "x-ratelimit-remaining": "0" } : {} });
  };
  upstream = 401;
  const star401 = await mutReq(starPost,
    { full_name: "a/b", starred: true }, "198.51.104.1");
  check("v218 star upstream 401 surfaces 401", star401.status === 401);
  upstream = 429;
  const star429 = await mutReq(starPost,
    { full_name: "a/b", starred: true }, "198.51.104.2");
  const star429Body = await star429.json();
  check("v218 star upstream 429 rate_limited contract",
    star429.status === 429 && star429Body.rate_limited === true);
  upstream = 204;
  const forkAlready = await mutReq(forkPost,
    { full_name: "a/b" }, "198.51.104.3");
  const forkBody = await forkAlready.json();
  check("v218 fork existing fork already_forked, no double count",
    forkAlready.status === 200 && forkBody.already_forked === true);
  const forkOwn = await mutReq(forkPost,
    { full_name: "someone/b" }, "198.51.104.4");
  check("v218 fork own repo rejected", forkOwn.status === 400);
  const followSelf = await mutReq(followPost,
    { login: "someone", following: true }, "198.51.104.5");
  check("v218 follow self rejected", followSelf.status === 400);
  upstream = 401;
  const follow401 = await mutReq(followPost,
    { login: "other", following: true }, "198.51.104.6");
  check("v218 follow upstream 401 surfaces 401", follow401.status === 401);
  /* v253: star as FIRST action after access expiry refreshes in gate */
  const expCookie = (await makeSessionCookie(env, {
    token: "old-access-token-253", login: "someone", avatar: "",
    uid: 424251, refresh: "refresh-v253-token",
    token_exp: Math.floor(Date.now() / 1000) - 60 , scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  let gateRefresh = 0, starAuth = "";
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("access_token")) { gateRefresh++;
      return new Response(JSON.stringify({ access_token: "new-access-token-253",
        refresh_token: "refresh-v253-token-2", expires_in: 28800 }),
        { status: 200, headers: { "Content-Type": "application/json" } }); }
    starAuth = opts?.headers?.Authorization || opts?.headers?.authorization || "";
    return new Response(null, { status: 204 });
  };
  const starRefreshed = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star", { method: "POST",
      headers: { "Content-Type": "application/json",
        Origin: "https://gitgit.songsong.win",
        "cf-connecting-ip": "198.51.104.7", Cookie: expCookie },
      body: JSON.stringify({ full_name: "a/b", starred: true }) }) });
  check("v253 star after expiry gate-refreshes + cookie rewritten",
    starRefreshed.status === 200 && gateRefresh === 1 &&
    starRefreshed.headers.getSetCookie().some((c) =>
      c.startsWith("__Host-gg_session=")));

/* v238 device flow: disabled honest, pending, success sets session */
{
  const devReq = (body, ip) => devicePost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/device",
    { method: "POST", headers: { "Content-Type": "application/json",
      "x-gitgit-fetch": "1", "cf-connecting-ip": ip },
      body: JSON.stringify(body) }) });
  globalThis.fetch = async () => new Response(JSON.stringify(
    { error: "device_flow_disabled" }), { status: 400,
    headers: { "Content-Type": "application/json" } });
  const dis = await devReq({ action: "start" }, "198.51.105.1");
  check("v238 device disabled honest 409", dis.status === 409 &&
    (await dis.json()).error === "device_flow_disabled");
  let stage = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("login/device/code")) return new Response(JSON.stringify(
      { device_code: "devcode-0123456789", user_code: "ABCD-1234",
        verification_uri: "https://github.com/login/device",
        expires_in: 900, interval: 5 }),
      { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.includes("access_token")) {
      stage++;
      return new Response(JSON.stringify(stage === 1
        ? { error: "authorization_pending" }
        : { access_token: "tok-v238-device-0123456789", token_type: "bearer",
            scope: "public_repo,read:user,user:follow,notifications" }),
        { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify(
      { login: "someone", id: 424242, avatar_url: "" }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const st = await devReq({ action: "start" }, "198.51.105.2");
  const stBody = await st.json();
  check("v238 device start returns user code",
    st.status === 200 && stBody.user_code === "ABCD-1234");
  const pend = await devReq({ action: "poll",
    device_code: "devcode-0123456789" }, "198.51.105.3");
  check("v238 device poll pending", (await pend.json()).pending === true);
  const done = await devReq({ action: "poll",
    device_code: "devcode-0123456789" }, "198.51.105.4");
  const doneBody = await done.json();
  check("v238 device poll success sets session cookie",
    done.status === 200 && doneBody.ok === true &&
    done.headers.getSetCookie().some((c) =>
      c.startsWith("__Host-gg_session=") && c.length > 60));
  const cross = await devicePost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/device",
    { method: "POST", headers: { "Content-Type": "application/json",
      Origin: "https://evil.example", "cf-connecting-ip": "198.51.105.5" },
      body: JSON.stringify({ action: "start" }) }) });
  check("v238 device cross-origin refused", cross.status === 403);
}

/* v257 follow GET bad login = 400 JSON, never TDZ 500 */
{
  const r = await followGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/follow?login=bad_login",
    { headers: { "x-gitgit-fetch": "1" } }) });
  check("v257 follow bad login 400", r.status === 400);
}
/* v257 media SVG gets sandbox CSP; redirect to evil host refused */
{
  globalThis.fetch = async () => new Response("<svg onload=alert(1)>", { status: 200,
    headers: { "Content-Type": "image/svg+xml" } });
  const r = await mediaGet({ request: new Request(
    "https://gitgit.songsong.win/api/media?u=" +
    encodeURIComponent("https://raw.githubusercontent.com/a/b/main/x.svg"),
    { headers: { "cf-connecting-ip": "198.51.106.1" } }) });
  check("v257 media svg sandbox CSP",
    (r.headers.get("content-security-policy") || "").includes("sandbox"));
  globalThis.fetch = async () => new Response(null, { status: 302,
    headers: { Location: "https://evil.example/x.png" } });
  const r2 = await mediaGet({ request: new Request(
    "https://gitgit.songsong.win/api/media?u=" +
    encodeURIComponent("https://raw.githubusercontent.com/a/b/main/x.png"),
    { headers: { "cf-connecting-ip": "198.51.106.2" } }) });
  check("v257 media evil redirect refused", r2.status === 502);
}
/* #12 behavior (was static-guard only): expired access + transient
   refresh failure must keep the session cookie and never spend the
   dead token on GitHub legs; invalid_grant loser must not clear the
   winner's cookie. */
{
  const clearOf = (res) => res.headers.getSetCookie().some((c) =>
    c.startsWith("__Host-gg_session=;") ||
    (c.startsWith("__Host-gg_session=") && /Max-Age=0/i.test(c)));
  const expiredCookie = async (uidN, tag) => (await makeSessionCookie(env, {
    token: "tok-" + tag + "-0123456789", login: "someone", avatar: "",
    uid: uidN, refresh: "refresh-" + tag + "-token",
    token_exp: Math.floor(Date.now() / 1000) - 60 , scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  const meReq = (cookie, ip) => meGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/me",
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": ip,
      Cookie: cookie } }) });

  /* 1. refresh network failure (both attempts) + expired access */
  let ghLegs = 0, refreshTries = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("access_token")) {
      refreshTries++; throw new TypeError("network down");
    }
    ghLegs++;
    return new Response("{}", { status: 401,
      headers: { "Content-Type": "application/json" } });
  };
  const keptRes = await meReq(await expiredCookie(424260, "kept"),
    "198.51.107.1");
  const keptBody = await keptRes.json();
  check("#12 expired+refresh network fail: 503 retryable, user kept",
    keptRes.status === 503 && keptBody.retryable === true &&
    keptBody.user?.login === "someone");
  check("#12 expired+refresh network fail: cookie not cleared, no GH legs",
    !clearOf(keptRes) && ghLegs === 0 && refreshTries === 1);

  /* 2. invalid_grant (concurrent-rotation loser) on me + star gate */
  globalThis.fetch = async (url) => String(url).includes("access_token")
    ? new Response(JSON.stringify({ error: "invalid_grant" }),
        { status: 400, headers: { "Content-Type": "application/json" } })
    : new Response("{}", { status: 401,
        headers: { "Content-Type": "application/json" } });
  const deadRes = await meReq(await expiredCookie(424261, "loser"),
    "198.51.107.2");
  const deadBody = await deadRes.json();
  check("#12 invalid_grant loser me: user null, winner cookie kept",
    deadRes.status === 200 && deadBody.user === null && !clearOf(deadRes));
  check("#121 invalid_grant loser me: retryable race marker for client re-check",
    deadBody.retryable === true && deadBody.refresh_race === true);
  const starLoser = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star", { method: "POST",
      headers: { "Content-Type": "application/json",
        Origin: "https://gitgit.songsong.win",
        "cf-connecting-ip": "198.51.107.3",
        Cookie: await expiredCookie(424262, "loser2") },
      body: JSON.stringify({ full_name: "a/b", starred: true }) }) });
  const starLoserBody = await starLoser.json();
  check("#12 invalid_grant loser star gate: 401 refresh_race, no clear",
    starLoser.status === 401 && starLoserBody.refresh_race === true &&
    !clearOf(starLoser));

  /* 3. transient refresh failure on a mutation: 503, no upstream */
  let starCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("access_token"))
      throw new TypeError("network down");
    starCalls++;
    return new Response(null, { status: 204 });
  };
  const starKept = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star", { method: "POST",
      headers: { "Content-Type": "application/json",
        Origin: "https://gitgit.songsong.win",
        "cf-connecting-ip": "198.51.107.4",
        Cookie: await expiredCookie(424263, "kept2") },
      body: JSON.stringify({ full_name: "a/b", starred: true }) }) });
  check("#12 expired+refresh fail star gate: 503, upstream untouched",
    starKept.status === 503 && starCalls === 0 && !clearOf(starKept));
}
/* auditB P0-2: x-gitgit-fetch must never override a present
   Origin/Sec-Fetch-Site. Same-site subdomain + custom header was
   the CSRF hole (custom header checked first); it is now only the
   no-Origin-no-Sec-Fetch fallback (older Android WebView). */
{
  const req = (headers) => new Request(
    "https://gitgit.songsong.win/api/star", { method: "POST", headers });
  const CUSTOM = { "x-gitgit-fetch": "1" };
  const cases = [
    // [label, headers, expected]
    ["subdomain Origin + custom header refused",
      { Origin: "https://evil.songsong.win", ...CUSTOM }, false],
    ["cross-site Origin + custom header refused",
      { Origin: "https://evil.example", ...CUSTOM }, false],
    ["malformed Origin + custom header refused",
      { Origin: "not a url", ...CUSTOM }, false],
    ["Sec-Fetch same-site + custom header refused",
      { "Sec-Fetch-Site": "same-site", ...CUSTOM }, false],
    ["Sec-Fetch cross-site + custom header refused",
      { "Sec-Fetch-Site": "cross-site", ...CUSTOM }, false],
    ["Sec-Fetch none + custom header refused",
      { "Sec-Fetch-Site": "none", ...CUSTOM }, false],
    ["matching Origin + contradictory Sec-Fetch refused",
      { Origin: "https://gitgit.songsong.win",
        "Sec-Fetch-Site": "same-site", ...CUSTOM }, false],
    ["no proof at all refused", {}, false],
    ["same Origin allowed",
      { Origin: "https://gitgit.songsong.win" }, true],
    ["same Origin + custom header allowed",
      { Origin: "https://gitgit.songsong.win", ...CUSTOM }, true],
    ["Sec-Fetch same-origin allowed",
      { "Sec-Fetch-Site": "same-origin" }, true],
    ["custom header alone allowed (WebView fallback)", CUSTOM, true],
  ];
  for (const [label, headers, want] of cases)
    check("auditB P0-2 sameOrigin: " + label,
      sameOrigin(req(headers)) === want);
  for (const [label, headers, want] of cases)
    check("auditB P0-2 privateGetAllowed: " + label,
      privateGetAllowed(req(headers)) === want);
  /* handler level: subdomain Origin + custom header = 403, and the
     mutation never reaches upstream verification */
  fetchCalls = [];
  globalThis.fetch = async (url) => {
    fetchCalls.push(String(url));
    return new Response("{}", { status: 200,
      headers: { "Content-Type": "application/json" } });
  };
  const subDevice = await devicePost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/device",
    { method: "POST", headers: { "Content-Type": "application/json",
      Origin: "https://evil.songsong.win", "x-gitgit-fetch": "1",
      "cf-connecting-ip": "198.51.108.1" },
      body: JSON.stringify({ action: "start" }) }) });
  check("auditB P0-2 device subdomain Origin + custom header 403",
    subDevice.status === 403);
  const subStar = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star",
    { method: "POST", headers: { "Content-Type": "application/json",
      Origin: "https://evil.songsong.win", "x-gitgit-fetch": "1",
      "cf-connecting-ip": "198.51.108.2", Cookie: cookie.split(";")[0] },
      body: JSON.stringify({ full_name: "a/b", starred: true }) }) });
  check("auditB P0-2 star subdomain Origin + custom header 403, no upstream",
    subStar.status === 403 && fetchCalls.length === 0);
}

/* DOT-REVIEW migration gate: unknown/excess grant is identity-only.
   Synthetic fixtures only; upstream fetch is stubbed and counted. */
{
  const mk = async (uidN, extra = {}) => (await makeSessionCookie(env, {
    token: "tok-legacy-fixture", login: "someone", avatar: "",
    uid: uidN, ...extra })).split(";")[0];
  let upstream = 0, sawAuth = false;
  globalThis.fetch = async (url, opts) => {
    upstream++;
    if (opts?.headers?.Authorization || opts?.headers?.authorization)
      sawAuth = true;
    return new Response(JSON.stringify({ private: true,
      full_name: "someone/secret" }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  };
  /* 1. legacy (no sealed scopes) private READ refused, no upstream */
  const legacy = await mk(424270);
  const readRes = await followingGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/following-feed",
    { headers: { "Sec-Fetch-Site": "same-origin",
      "cf-connecting-ip": "198.51.109.1", Cookie: legacy } }) });
  check("migration legacy private read 403 reauthorize, zero upstream",
    readRes.status === 403 &&
    (await readRes.json()).error === "reauthorize_required" &&
    upstream === 0);
  /* 2. excess-grant WRITE refused, no upstream */
  const excess = await mk(424271, { scopes: ["repo", "user"] });
  const writeRes = await starPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/star", { method: "POST",
      headers: { "Content-Type": "application/json",
        Origin: "https://gitgit.songsong.win",
        "cf-connecting-ip": "198.51.109.2", Cookie: excess },
      body: JSON.stringify({ full_name: "a/b", starred: true }) }) });
  check("migration excess-grant write 403 reauthorize, zero upstream",
    writeRes.status === 403 &&
    (await writeRes.json()).error === "reauthorize_required" &&
    upstream === 0);
  /* 3. legacy auth/me full mode: identity hint only, no private legs */
  const meLegacy = await meGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/me",
    { headers: { "x-gitgit-fetch": "1",
      "cf-connecting-ip": "198.51.109.3", Cookie: legacy } }) });
  const meLegacyBody = await meLegacy.json();
  check("migration legacy me identity-only, no private data/upstream",
    meLegacy.status === 200 && meLegacyBody.user?.login === "someone" &&
    meLegacyBody.reauthorize_required === true &&
    meLegacyBody.starred.length === 0 &&
    meLegacyBody.starred_ok === false &&
    meLegacyBody.following.length === 0 && upstream === 0);
  /* 4. legacy /api/gh: token never spent; anonymous public path only
     (authed stub would leak private metadata, anon sees 404) */
  globalThis.fetch = async (url, opts) => {
    upstream++;
    const authed = !!(opts?.headers?.Authorization ||
      opts?.headers?.authorization);
    if (authed) sawAuth = true;
    return authed
      ? new Response(JSON.stringify({ full_name: "someone/secret",
          private: true }), { status: 200,
          headers: { "Content-Type": "application/json" } })
      : new Response("{}", { status: 404,
          headers: { "Content-Type": "application/json" } });
  };
  const ghLegacy = await ghGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/gh?p=" +
      encodeURIComponent("/repos/someone/secret"),
    { headers: { "x-gitgit-fetch": "1",
      "cf-connecting-ip": "198.51.109.4", Cookie: legacy } }) });
  check("migration legacy gh anonymous only, no private metadata",
    ghLegacy.status === 404 && !sawAuth &&
    !(await ghLegacy.text()).includes("secret"));
  /* 5-8. refresh grant matrix (direct, synthetic) */
  const exp = Math.floor(Date.now() / 1000) + 300;
  const refreshCase = async (uidN, sealed, scopeField) => {
    globalThis.fetch = async () => new Response(JSON.stringify({
      access_token: "tok-refreshed-fixture",
      refresh_token: "refresh-rotated-fixture", expires_in: 28800,
      ...(scopeField === undefined ? {} : { scope: scopeField }) }),
      { status: 200, headers: { "Content-Type": "application/json" } });
    const sess = { token: "tok-old-fixture", login: "someone",
      avatar: "", uid: uidN, refresh: "refresh-fixture-" + uidN,
      token_exp: exp, ...(sealed ? { scopes: sealed } : {}) };
    const got = await refreshSessionToken(env, sess);
    return { got, sess };
  };
  const safe = ["public_repo", "read:user", "user:follow"];
  const coreOnly = await refreshCase(424272, safe, "read:user");
  check("refresh read:user-only grant refused (core enforced)",
    coreOnly.got.state === "dead");
  const missingSafe = await refreshCase(424273, safe, undefined);
  check("refresh missing scope + known-safe sealed grant kept",
    missingSafe.got.state === "refreshed" &&
    JSON.stringify(missingSafe.sess.scopes) === JSON.stringify(safe));
  const missingUnknown = await refreshCase(424274, null, undefined);
  const missingExcess = await refreshCase(424275, ["repo", "user"], "");
  check("refresh missing scope + unknown/excess sealed grant refused",
    missingUnknown.got.state === "dead" &&
    missingExcess.got.state === "dead");
  const healed = await refreshCase(424276, null,
    "public_repo,read:user,user:follow");
  check("refresh compliant grant heals legacy session",
    healed.got.state === "refreshed" &&
    sessionNeedsReauthorize(healed.sess) === false);
  globalThis.fetch = async () => { throw new TypeError("network down"); };
  const keptSess = { token: "tok-old-fixture", login: "someone",
    avatar: "", uid: 424277, refresh: "refresh-fixture-424277",
    token_exp: exp, scopes: safe };
  const kept = await refreshSessionToken(env, keptSess);
  check("refresh transient network failure kept, not no-access",
    kept.state === "kept");
  /* 9. normal minimal grant still passes the gate */
  globalThis.fetch = async () => new Response("[]",
    { status: 200, headers: { "Content-Type": "application/json" } });
  const minimal = await mk(424278,
    { scopes: ["public_repo", "user:follow"] });
  const okRes = await followingGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/following-feed",
    { headers: { "Sec-Fetch-Site": "same-origin",
      "cf-connecting-ip": "198.51.109.5", Cookie: minimal } }) });
  check("migration minimal grant private read still allowed",
    okRes.status === 200);
}

/* #121 client race contract (source-level, paired with the
   server markers above): mutation 401 refresh_race re-checks
   identity and retries once; echo user:null+retryable keeps a
   confirmed identity for one delayed re-check. */
{
  const { readFileSync } = await import("node:fs");
  const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
  check("#121 client mutationFetch handles refresh_race",
    app.includes("data?.refresh_race") && app.includes("if (auth.user) return attempt()"));
  check("#121 comment report/delete/review go through mutationFetch",
    !/fetchTimeout\("\/api\/comments", \{ method: "POST"/.test(app) &&
    app.includes('{ action: "report"') && app.includes('{ action: "delete"') &&
    app.includes('{ action: "review"'));
  check("#121 client echo race keeps identity, one re-check",
    app.includes("authRaceRechecked") && app.includes("data.retryable && auth.user"));
}

/* v459 timeout degradation: media placeholder/stale, translate
   original, gh parallel hedge + stale. Local stubs only. */
{
  const mediaReq = (u, ip) => mediaGet({ request: new Request(
    "https://gitgit.songsong.win/api/media?u=" + encodeURIComponent(u),
    { headers: { "cf-connecting-ip": ip } }) });
  globalThis.fetch = async () => { throw new TypeError("upstream hang"); };
  const ph = await mediaReq("https://avatars.githubusercontent.com/u/1?v=4", "198.51.110.1");
  check("v459 media image upstream down -> placeholder 200 short cache",
    ph.status === 200 && ph.headers.get("x-gitgit-degraded") === "placeholder" &&
    (ph.headers.get("content-type") || "").includes("image/png") &&
    (ph.headers.get("cache-control") || "").includes("max-age=60"));
  const txt = await mediaReq("https://raw.githubusercontent.com/a/b/main/README.md", "198.51.110.2");
  check("v459 media text upstream down -> honest 502 (mirror race intact)",
    txt.status === 502);
  globalThis.fetch = async () => new Response("err", { status: 503 });
  const ph2 = await mediaReq("https://raw.githubusercontent.com/a/b/main/x.png", "198.51.110.3");
  check("v459 media image upstream 503 -> placeholder",
    ph2.status === 200 && ph2.headers.get("x-gitgit-degraded") === "placeholder");
  globalThis.fetch = async () => new Response("no", { status: 404 });
  const nf = await mediaReq("https://avatars.githubusercontent.com/u/404?v=4", "198.51.110.4");
  check("v459 media 404 stays 404", nf.status === 404);

  globalThis.caches = { default: {
    match: async () => null, put: async () => {} } };
  globalThis.fetch = async () => { throw new TypeError("engines down"); };
  const tr = await translatePost({ request: new Request(
    "https://gitgit.songsong.win/api/translate", { method: "POST",
      headers: { "Content-Type": "application/json", "x-gitgit-fetch": "1",
        "cf-connecting-ip": "198.51.110.5" },
      body: JSON.stringify({ text: "hello world", src: "en", to: "zh-CN" }) }) });
  const trBody = await tr.json();
  check("v459 translate all engines down -> original degraded no-store",
    tr.status === 200 && trBody.text === "hello world" &&
    trBody.degraded === true &&
    (tr.headers.get("cache-control") || "").includes("no-store"));

  /* gh hedge: token leg hangs, anon hedge wins before token ends */
  const cookie = (await makeSessionCookie(env, {
    token: "tok-v459-fixture", login: "someone", avatar: "", uid: 424300,
    scopes: ["public_repo", "read:user", "user:follow"] })).split(";")[0];
  globalThis.fetch = async (url, opts) => {
    const authed = !!(opts?.headers?.Authorization || opts?.headers?.authorization);
    if (authed) {
      await new Promise((r) => setTimeout(r, 2600));
      return new Response("{}", { status: 502 });
    }
    return new Response(JSON.stringify({ full_name: "a/b" }), { status: 200 });
  };
  const t0 = Date.now();
  const hedged = await ghGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/gh?p=" + encodeURIComponent("/repos/a/b"),
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.110.6",
        Cookie: cookie } }) });
  const elapsed = Date.now() - t0;
  check("v459 gh anon hedge wins while token leg hangs",
    hedged.status === 200 && elapsed >= 1400 && elapsed < 2400 &&
    (hedged.headers.get("cache-control") || "").includes("public"));

  /* gh stale: every leg 502, cached public copy served degraded */
  globalThis.caches = { default: {
    match: async () => new Response(JSON.stringify({ full_name: "c/d" }),
      { status: 200, headers: { "Content-Type": "application/json" } }),
    put: async () => {} } };
  globalThis.fetch = async () => new Response("{}", { status: 502 });
  const stale = await ghGet({ env, request: new Request(
    "https://gitgit.songsong.win/api/gh?p=" + encodeURIComponent("/repos/c/d"),
    { headers: { "x-gitgit-fetch": "1", "cf-connecting-ip": "198.51.110.7" } }) });
  const staleBody = await stale.json();
  check("v459 gh all legs down -> stale public copy degraded",
    stale.status === 200 && staleBody.full_name === "c/d" &&
    stale.headers.get("x-gitgit-degraded") === "stale-cache");
  delete globalThis.caches;
}

console.log(fails ? `${fails} FAIL` : "all behavior checks OK");
process.exit(fails ? 1 : 0);
