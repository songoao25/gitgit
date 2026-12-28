/* GET /api/gh?p=<path> — v212 CN mirror backup: browser-direct
   api.github.com is unstable on mainland networks. Allowlisted
   read-only public paths are fetched server-side via Cloudflare.
   v218 cache discipline: a response fetched WITH the user's token
   must never enter a public/shared cache (it can carry
   token-scoped visibility/rate state and Vary-less replay leaks
   across users). Anonymous fetch is tried FIRST and only its
   result is public-cacheable; the session token is a fallback
   for anonymous rate-limit/5xx, and that result is
   private, no-store, Vary: Cookie. */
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

export async function onRequestGet({ request, env }) {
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
     rotated cookie attached to every token-path response. */
  /* Migration: unknown/excess grant never spends its token here
     either — allowlisted paths can still expose non-public repo
     metadata under a legacy broad grant. Such sessions fall
     through to the anonymous public path below. Refresh runs
     first so a compliant refreshed grant heals the session. */
  let tokenUsable = !!sess?.token;
  if (sess?.token) {
    const refreshed = await refreshSessionToken(env, sess);
    if (sessionNeedsReauthorize(sess)) tokenUsable = false;
    else if (refreshed.state === "kept" && sess.token_exp &&
        sess.token_exp <= Math.floor(Date.now() / 1000))
      return json({ error: "refresh_unavailable", retryable: true,
        ...(refreshed.race ? { refresh_race: true } : {}) }, 503,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
    if (tokenUsable && refreshed.state !== "dead") {
      const r = await ghFetch(sess.token, p,
        { timeoutMs: 5000, deadline, headers: cond });
      if (r.status === 304)
        return attachGate(notModified(r, PRIVATE_CACHE, true), refreshed);
      if (r.ok) {
        const data = await r.json().catch(() => null);
        if (data !== null) {
          const out = shapeFilter(p, data);
          if (out === null) return attachGate(json({ error: "github" }, 404,
            [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]), refreshed);
          return attachGate(json(out, 200,
            [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"],
             ...rateHeaderPairs(r)]), refreshed);
        }
      } else if (r.status === 404) {
        return attachGate(json({ error: "github" }, 404,
          [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]), refreshed);
      } else if (r.status === 401 || r.status === 403 || r.status === 429) {
        return attachGate(githubError(r), refreshed);
      }
      /* 5xx: fall through to anonymous public path */
    }
  }
  /* anonymous: public-cacheable, spends no user quota */
  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await ghFetch(null, p,
      { timeoutMs: 5000, deadline, headers: cond });
    lastStatus = r.status;
    if (r.status === 304) return notModified(r, PRIVATE_CACHE, true);
    if (r.ok) {
      const data = await r.json().catch(() => null);
      if (data === null) continue;
      const out = shapeFilter(p, data);
      if (out === null) return json({ error: "github" }, 404,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
      return json(out, 200, [["Cache-Control", PUBLIC_CACHE],
        ...rateHeaderPairs(r)]); /* v257 no Vary fragmentation */
    }
    if (r.status === 404)
      return json({ error: "github" }, 404,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
    /* anonymous rate-limited / upstream flaky: token fallback below;
       other 4xx are the caller's fault, token cannot fix them */
    if (!(r.status === 403 || r.status === 429 || r.status >= 500))
      return json({ error: "github" }, 502,
        [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
    if (attempt === 0 && r.status >= 500 && r.status !== 502 && r.status !== 503)
      break;
  }
  if (!tokenUsable)
    return json({ error: lastStatus === 403 || lastStatus === 429
      ? "rate_limited" : "github_unreachable" },
      lastStatus === 403 || lastStatus === 429 ? 429 : 502,
      [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
  const r = await ghFetch(sess.token, p,
    { timeoutMs: 5000, deadline, headers: cond });
  if (r.status === 304) return notModified(r, PRIVATE_CACHE, true);
  if (!r.ok)
    return json({ error: "github" }, r.status === 404 ? 404 : 502,
      [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
  const data = await r.json().catch(() => null);
  if (data === null)
    return json({ error: "github_unreachable" }, 502,
      [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
  const out = shapeFilter(p, data);
  if (out === null) return json({ error: "github" }, 404,
    [["Cache-Control", PRIVATE_CACHE], ["Vary", "Cookie"]]);
  return json(out, 200, [["Cache-Control", PRIVATE_CACHE],
    ["Vary", "Cookie"], ...rateHeaderPairs(r)]);
}
