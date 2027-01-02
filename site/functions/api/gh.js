/* GET /api/gh?p=<path> — v212 CN mirror backup: browser-direct
   api.github.com is unstable on mainland networks. Allowlisted
   read-only public paths are fetched server-side via Cloudflare.
   v218 cache discipline: a response fetched WITH the user's token
   must never enter a public/shared cache (it can carry
   token-scoped visibility/rate state and Vary-less replay leaks
   across users). Anonymous fetch is tried FIRST and only its
   result is public-cacheable; the session token is a fallback
   for anonymous rate-limit/5xx, and that result is
   private, no-store, Vary: Cookie.
   v459 parallel hedge + stale fallback: the fallback chain was
   serial (token 5s -> anon -> anon -> token), so one hanging leg
   ate the whole 8.5s deadline before the next line even started.
   Now the second line joins after a short hedge delay and the
   first definitive answer wins; if every line fails upstream, a
   previously cached public copy is served degraded instead of a
   bare 502. Token-fetched data still never enters that cache. */
import { json, ghFetch, strictQuery, privateGetAllowed, getSession, chargeIp, rateLimitedResponse, makeDeadline, refreshSessionToken, attachGate, githubError, sessionNeedsReauthorize } from "../_lib/session.js";
import { sensitiveQueryHit, filterSensitiveItems, sensitiveItemDropped } from "../_lib/sensitive.js";

const ALLOW = [
  /^\/repos\/[\w.-]+\/[\w.-]+$/,
  /^\/users\/[\w-]+$/,
  /^\/users\/[\w-]+\/(repos|starred|followers|following)(\?[^#]*)?$/, /* v287 A04 people lists */
  /^\/search\/(repositories|users)(\?[^#]*)?$/,
];
const PUBLIC_CACHE = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
const PRIVATE_CACHE = "private, no-store";

/* v394 quota transparency (issue #80): the client's serial gate can
   only honour remaining/limit/reset and ETag conditional requests
   for headers it can actually read. Forward exactly those four
   upstream headers (validated shapes only) on success and 304;
   everything else upstream stays server-side. Boundary: endpoints
   other than this proxy (live/fresh/following) still return only
   their JSON contract + retry_after, so the gate learns rate state
   from direct reads and this proxy, not from those payloads. */
function rateHeaderPairs(r) {
  const pairs = [];
  const etag = r.headers?.get?.("etag") || "";
  if (/^(W\/)?"[^"\r\n]{1,200}"$/.test(etag)) pairs.push(["ETag", etag]);
  for (const name of ["x-ratelimit-remaining", "x-ratelimit-limit",
      "x-ratelimit-reset"]) {
    const v = r.headers?.get?.(name) || "";
    if (/^\d{1,12}$/.test(v)) pairs.push([name, v]);
  }
  return pairs;
}
function conditionalHeaders(request) {
  const inm = request.headers.get("if-none-match") || "";
  return /^(W\/)?"[^"\r\n]{1,200}"$/.test(inm)
    ? { "If-None-Match": inm } : {};
}
function notModified(r, cacheControl, varyCookie) {
  const headers = new Headers({ "Cache-Control": cacheControl });
  for (const [k, v] of rateHeaderPairs(r)) headers.set(k, v);
  if (varyCookie) headers.set("Vary", "Cookie");
  return new Response(null, { status: 304, headers });
}

function shapeFilter(p, data) {
  if (p.startsWith("/search/") && Array.isArray(data?.items)) {
    const rawCount = data.items.length;
    data.items = filterSensitiveItems(data.items);
    /* v219: never rewrite upstream total (client paging died);
       report filtered/has_more separately */
    data.filtered_count = rawCount - data.items.length;
    data.has_more = rawCount >= 30;
    return data;
  }
  if (Array.isArray(data)) return filterSensitiveItems(data);
  if (data && typeof data === "object" &&
      (data.full_name || data.login) && sensitiveItemDropped(data))
    return null; /* single repo/user: sensitive identity = not found */
  return data;
}


/* v459 stale public copy: only anonymous-fetched, shape-filtered
   data is stored, so serving it to anyone leaks nothing. */
async function ghCacheKey(p) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(p));
  const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return new Request(`https://gitgit.songsong.win/api/gh-cache/${hash}`);
}
function storePublic(p, res, waitUntil) {
  if (typeof caches === "undefined" || !waitUntil) return;
  const stored = new Response(res.clone().body, res);
  stored.headers.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
  waitUntil(ghCacheKey(p).then((k) => caches.default.put(k, stored)).catch(() => {}));
}
async function stalePublic(p) {
  if (typeof caches === "undefined") return null;
  const hit = await caches.default.match(await ghCacheKey(p)).catch(() => null);
  if (!hit) return null;
  const stale = new Response(hit.body, hit);
  stale.headers.set("Cache-Control", PRIVATE_CACHE);
  stale.headers.set("X-GitGit-Degraded", "stale-cache");
  return stale;
}
/* v459 hedged legs: leg 2 starts when leg 1 settles
   non-definitively OR after hedgeMs, whichever first; first
   definitive result wins, losers finish under their own timeout.
   Each leg resolves {id, res, data} and never throws (ghFetch
   already maps network failure to a synthetic 502). */
function hedgeLegs(legs, hedgeMs, isDefinitive) {
  return new Promise((resolve) => {
    const settled = [];
    let started = 0, done = false;
    const finish = (winner) => { if (!done) { done = true; resolve({ winner, settled }); } };
    const startNext = () => {
      if (done || started >= legs.length) return;
      const leg = legs[started++];
      leg.run().then((r) => {
        settled.push(r);
        if (isDefinitive(r)) return finish(r);
        if (settled.length >= legs.length) return finish(null);
        startNext(); /* fast failure: next line now, no hedge wait */
      }, () => {
        settled.push({ id: leg.id, res: null, data: null });
        if (settled.length >= legs.length) return finish(null);
        startNext();
      });
      if (started < legs.length)
        setTimeout(startNext, hedgeMs); /* hang: hedge joins */
    };
    startNext();
  });
}
async function legResult(id, token, p, deadline, cond) {
  const res = await ghFetch(token, p, { timeoutMs: 4500, deadline, headers: cond });
  const data = res.ok ? await res.json().catch(() => null) : null;
  return { id, res, data };
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request).catch(() => null);
  const q = strictQuery(request, { p: {} });
  const p = q?.get("p") || "";
  if (!q || p.length > 600 || p.includes("..") || !ALLOW.some((re) => re.test(p)))
    return json({ error: "bad path" }, 400);
  /* search限流 heavier than plain reads (v214, kept v218) */
  const retry = chargeIp(request, "light", p.startsWith("/search/") ? 6 : 2);
  if (retry !== null) return rateLimitedResponse(retry);
  if (p.startsWith("/search/")) {
    let sq = "";
    try { sq = new URL("https://x" + p).searchParams.get("q") || ""; } catch {}
    /* v293 A17 intentional: a sensitive query returns the exact
       no-results shape — indistinguishable by design, do not add
       a flag or a distinct empty-state copy. auditA P0: include
       filtered_count/has_more exactly as shapeFilter stamps a
       genuine zero, or the missing fields distinguish it. */
    if (sensitiveQueryHit(sq))
      return json({ total_count: 0, incomplete_results: false, items: [],
        filtered_count: 0, has_more: false }, 200,
        [["Cache-Control", "private, no-store"], ["Vary", "Cookie"]]);
  }
  const deadline = makeDeadline(8500);
  const cond = conditionalHeaders(request);
  /* v257: signed-in goes straight to token (anonymous CF pool is
     ~always rate-limited: anon-first was a pure latency tax and
     starved the fallback); refresh first so expiry self-heals,
     rotated cookie attached to every token-path response.
     Migration: unknown/excess grant never spends its token here
     either — allowlisted paths can still expose non-public repo
     metadata under a legacy broad grant. Such sessions fall
     through to the anonymous public path below. Refresh runs
     first so a compliant refreshed grant heals the session. */
  let tokenUsable = !!sess?.token;
  let refreshed = null;
  if (sess?.token) {
    refreshed = await refreshSessionToken(env, sess);
    if (sessionNeedsReauthorize(sess)) tokenUsable = false;
    else if (refreshed.state === "kept" && sess.token_exp &&
        sess.token_exp <= Math.floor(Date.now() / 1000))
      return json({ error: "refresh_unavailable", retryable: true }, 503,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
    if (refreshed.state === "dead") tokenUsable = false;
  }
  const gate = (res) => refreshed ? attachGate(res, refreshed) : res;
  const anonWin = (r) => {
    if (r.res.status === 304) return gate(notModified(r.res, PRIVATE_CACHE, true));
    if (r.res.status === 404)
      return gate(json({ error: "github" }, 404,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]));
    if (!r.res.ok || r.data === null)
      return gate(json({ error: "github" }, 502,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]));
    const out = shapeFilter(p, r.data);
    if (out === null) return gate(json({ error: "github" }, 404,
      [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]));
    const res = json(out, 200, [["Cache-Control", PUBLIC_CACHE],
      ...rateHeaderPairs(r.res)]); /* v257 no Vary fragmentation */
    storePublic(p, res, waitUntil);
    return gate(res);
  };
  if (tokenUsable) {
    /* token primary, anonymous hedge joins at 1.5s: a hanging
       token leg no longer starves the public line. Definitive
       token answers (incl. 401/403/429/404) keep v257 semantics;
       only 5xx/bad-body hands over. */
    const { winner, settled } = await hedgeLegs([
      { id: "token", run: () => legResult("token", sess.token, p, deadline, cond) },
      { id: "anon", run: () => legResult("anon", null, p, deadline, cond) },
    ], 1500, (r) => r.id === "token"
      ? r.res.status < 500 && !(r.res.ok && r.data === null)
      : (r.res.ok && r.data !== null) || r.res.status === 304 || r.res.status === 404);
    if (winner?.id === "token") {
      const r = winner;
      if (r.res.status === 304)
        return attachGate(notModified(r.res, PRIVATE_CACHE, true), refreshed);
      if (r.res.ok) {
        const out = shapeFilter(p, r.data);
        if (out === null) return attachGate(json({ error: "github" }, 404,
          [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]), refreshed);
        return attachGate(json(out, 200,
          [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"],
           ...rateHeaderPairs(r.res)]), refreshed);
      }
      if (r.res.status === 404)
        return attachGate(json({ error: "github" }, 404,
          [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]), refreshed);
      return attachGate(githubError(r.res), refreshed); /* 401/403/429 */
    }
    if (winner) return anonWin(winner);
    const stale = await stalePublic(p);
    if (stale) return gate(stale);
    const limited = settled.some((r) => r.res && (r.res.status === 403 || r.res.status === 429));
    return gate(json({ error: limited ? "rate_limited" : "github_unreachable" },
      limited ? 429 : 502, [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]));
  }
  /* anonymous: public-cacheable, spends no user quota. Second
     attempt hedges in at 2.5s if the first hangs instead of
     waiting out its full timeout serially. */
  const { winner, settled } = await hedgeLegs([
    { id: "anon", run: () => legResult("anon", null, p, deadline, cond) },
    { id: "anon2", run: () => legResult("anon2", null, p, deadline, cond) },
  ], 2500, (r) => (r.res.ok && r.data !== null) || r.res.status === 304 ||
    r.res.status === 404 ||
    (r.res.status >= 400 && r.res.status < 500 &&
     r.res.status !== 403 && r.res.status !== 429));
  if (winner) return anonWin(winner);
  const stale = await stalePublic(p);
  if (stale) return gate(stale);
  const limited = settled.some((r) => r.res && (r.res.status === 403 || r.res.status === 429));
  return gate(json({ error: limited ? "rate_limited" : "github_unreachable" },
    limited ? 429 : 502, [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]));
}
