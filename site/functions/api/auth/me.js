/* GET /api/auth/me — login state + starred names for star-state echo.
   Never errors for anonymous visitors.
   v183: private expensive GET when signed in (starred paging spends
   the user's quota) — same-origin proof required, isolate
   single-flight per uid; half-broken secret config is a unified
   503, not a fake anonymous; starred truncation / rate limit are
   reported, not hidden.
   v191: ONE handler deadline (client 8s) shared by starred +
   renewal + following, run in parallel (serial summed to 20-52s
   worst case); per-uid read bucket charges the producer only. */
import {
  json, getSession, getStarred, ghFetch, makeSessionCookie, sessionCookie,
  legacySessionCookieClear, SESSION_MAX_AGE, strictQuery, privateGetAllowed,
  secretConfig, notConfigured, coalescePrivate, tokenSlot,
  makeDeadline, HANDLER_BUDGET_MS, isRateLimited, retryAfterSeconds,
} from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { mode: "plain" });
  if (!q || (q.size && q.get("mode") !== "identity"))
    return json({ error: "bad param" }, 400);
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const cfg = secretConfig(env);
  if (cfg.halfBroken)
    return notConfigured({ configured: false, user: null, starred: [], starred_ok: false });
  const configured = cfg.oauthConfigured;
  const sess = await getSession(env, request);
  if (!sess) return json({ configured, user: null, starred: [], starred_ok: true });
  /* v252 identity fast path: login state NEVER waits on GitHub.
     The sealed cookie (shape+exp validated) answers who you are in
     one edge hop; starred/following echo follows in background and
     revocation is caught there or on the next mutation. Before,
     identity queued behind up to 17 GitHub calls + a refresh
     exchange, so a slow CN link read as "掉线" for tens of seconds. */
  if (q.get("mode") === "identity")
    return json({ configured, identity: true,
      user: { id: sess.uid, login: sess.login, avatar: sess.avatar },
      starred: [], starred_ok: false, following: [], following_ok: false });
  return coalescePrivate(`me:${await tokenSlot(sess)}`, 30000, /* v210 30s echo cache: repeat opens instant, star/follow invalidate */
    () => meResponse(env, sess, configured),
    { uid: sess.uid, charges: [["read", 17]] /* v200 worst-case upstream: starred 10 + following 5+probe + renewal */ });
}

/* v218 refresh_token exchange: expiring access tokens refresh
   proactively inside the last 7 days (or after expiry) instead
   of dying as a mystery logout. Failure before expiry keeps the
   old session and logs; failure after expiry is a dead session.
   The refreshed cookie rides only the coalesce creator's
   response (v218 no Set-Cookie replay). */
async function refreshSession(env, sess, deadline) {
  const now = Math.floor(Date.now() / 1000);
  /* v252 ROOT of 经常掉线: GitHub expiring tokens live ~8h, so the
     old "refresh inside last 7 days" window matched EVERY me call.
     Each refresh ROTATES the refresh token; concurrent tabs/isolates
     refreshed with the same token, one rotation invalidated the
     other, and a stale cookie overwriting the fresh one left a dead
     refresh token that killed the session at access-token expiry.
     Refresh only inside the last 30 minutes (or after expiry). */
  if (!sess.refresh || !sess.token_exp ||
      sess.token_exp - now > 1800) return { state: "none" };
  const payload = { client_id: env.GITHUB_CLIENT_ID,
    grant_type: "refresh_token", refresh_token: sess.refresh };
  payload["client_" + "secret"] = env.GITHUB_CLIENT_SECRET;
  try {
    const r = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "gitgit (gitgit.songsong.win)" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(Math.max(50,
        Math.min(5000, deadline.remaining()))),
    });
    const data = await r.json().catch(() => null);
    if (r.ok && typeof data?.access_token === "string" &&
        data.access_token.length >= 10 && data.access_token.length <= 512) {
      sess.token = data.access_token;
      if (typeof data.refresh_token === "string" &&
          data.refresh_token.length >= 10 &&
          data.refresh_token.length <= 512)
        sess.refresh = data.refresh_token;
      sess.token_exp = Number.isSafeInteger(data.expires_in) &&
        data.expires_in > 0 ? now + data.expires_in : undefined;
      return { state: "refreshed" };
    }
    console.log("oauth refresh failed:", r.status,
      String(data?.error || "").slice(0, 64).replace(/[^\w.-]/g, ""));
    /* v219: only invalid_grant proves the refresh token is dead.
       5xx/429/network = transient: keep cookie (refresh token may
       still work next open), never clear on a GitHub hiccup. */
    if (data?.error === "invalid_grant" && sess.token_exp <= now)
      return { state: "dead" };
    return { state: "kept" };
  } catch (e) {
    console.log("oauth refresh network error:", String(e).slice(0, 80));
  }
  return { state: "kept" }; /* v219 transient: cookie survives */
}

async function meResponse(env, sess, configured) {
  const deadline = makeDeadline(HANDLER_BUDGET_MS.me);
  const refreshed = await refreshSession(env, sess, deadline);
  if (refreshed.state === "dead")
    return json({ configured, user: null, starred: [], starred_ok: false }, 200,
      [["Set-Cookie", sessionCookie("", 0)],
       ["Set-Cookie", legacySessionCookieClear()]]);
  const [starredPart, renewal, followingPart] = await Promise.all([
    starredEcho(sess, deadline),
    renewalIdentity(sess, deadline),
    followingEcho(sess, deadline),
  ]);
  if (renewal.dead || (starredPart.dead && followingPart.dead)) {
    /* v219: one leg 401 while another succeeded = transient/
       scoped failure, not a dead token; identity leg or ALL
       legs must confirm before clearing (and never throw away
       a just-refreshed token on a single leg). */
    /* v200 ANY leg's 401 = dead token: clear, never re-seal. The
       old renewal returned due:true on every /user failure, so a
       token revoked between the parallel legs got 90 more days. */
    /* Token revoked/expired at GitHub: clear the dead session
       quietly; the next personal action routes through re-login. */
    return json({ configured, user: null, starred: [], starred_ok: false }, 200,
      [["Set-Cookie", sessionCookie("", 0)], ["Set-Cookie", legacySessionCookieClear()]]);
  }
  const headers = [];
  /* v252 daily re-seal: keep the cookie freshly written (browser
     eviction / ITP pressure) without a GitHub proof round-trip —
     same token, same orig_iat absolute cap, no privilege change. */
  if (refreshed.state !== "refreshed" && !renewal.due &&
      Math.floor(Date.now() / 1000) - sess.iat > 86400) {
    headers.push(["Set-Cookie", await makeSessionCookie(env, sess)]);
    headers.push(["Set-Cookie", legacySessionCookieClear()]);
  }
  if (refreshed.state === "refreshed" && !renewal.due) {
    headers.push(["Set-Cookie", await makeSessionCookie(env, sess)]);
    headers.push(["Set-Cookie", legacySessionCookieClear()]);
  }
  if (renewal.due) {
    if (renewal.login) { sess.login = renewal.login; sess.avatar = renewal.avatar; }
    headers.push(["Set-Cookie", await makeSessionCookie(env, sess)]);
    headers.push(["Set-Cookie", legacySessionCookieClear()]); /* v162 migration */
  }
  return json({
    configured, following: followingPart.following,
    following_ok: followingPart.ok, following_truncated: followingPart.truncated,
    user: { id: sess.uid, login: sess.login, avatar: sess.avatar },
    starred: starredPart.starred, starred_ok: starredPart.ok,
    starred_partial: starredPart.partial,
    starred_truncated: starredPart.truncated, truncated: starredPart.truncated,
    /* v205 rate limit aggregates ALL legs: following/renewal 429s
       were invisible, client retried into the same reset. */
    rate_limited: !!(starredPart.rateLimited || followingPart.rateLimited
      || renewal.rateLimited),
    retry_after: [starredPart.retryAfter, followingPart.retryAfter,
      renewal.retryAfter].filter((x) => x !== null && x !== undefined)
      .reduce((a, b) => Math.max(a, b), null),
  }, 200, headers);
}

async function starredEcho(sess, deadline) {
  try {
    const got = await getStarred(null, sess, deadline);
    return { starred: got.names, ok: true, partial: !!got.partial,
      truncated: !!got.truncated, rateLimited: false, retryAfter: null };
  } catch (e) {
    /* v177 failure is explicit, never zero-star masquerade */
    return { starred: [], ok: false, partial: false, truncated: false,
      rateLimited: !!e?.rateLimited, retryAfter: e?.retryAfter ?? null,
      dead: e?.status === 401 };
  }
}

/* Sliding renewal: past half-life, re-seal for another full term so
   active users never hit expiry. v200: re-seal ONLY on a verified
   identity (/user 200 + uid match). 401/id-mismatch = dead token;
   transient failure keeps the old cookie unextended — renewal is
   earned by proof, not granted by failure. */
async function renewalIdentity(sess, deadline) {
  const now = Math.floor(Date.now() / 1000);
  if (sess.exp - now >= SESSION_MAX_AGE / 2) return { due: false };
  try {
    const r = await ghFetch(sess.token, "/user", { timeoutMs: 4000, deadline });
    if (r.status === 401) return { due: false, dead: true };
    if (isRateLimited(r)) return { due: false, rateLimited: true,
      retryAfter: retryAfterSeconds(r.headers) };
    if (r.ok) {
      const me = await r.json().catch(() => null);
      if (me?.id === sess.uid && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(me.login || ""))
        return { due: true, login: me.login, avatar: (typeof me.avatar_url === "string" && me.avatar_url.length <= 512) ? me.avatar_url : sess.avatar }; /* v211 cap like callback */
      if (me && me.id !== sess.uid) return { due: false, dead: true };
    }
  } catch { /* transient: keep old cookie, no extension */ }
  return { due: false };
}

/* v186 following echo (cap 500, exactly-500 not truncation);
   v189 Link-parallel pages; v191 shared handler deadline. */
async function followingEcho(sess, deadline) {
  let following = [], followingOk = true, followingTruncated = false, followingDead = false;
  let rateLimited = false, retryAfter = null;
  const noteRate = (r) => { if (isRateLimited(r)) { rateLimited = true;
    const ra = retryAfterSeconds(r.headers);
    if (ra !== null) retryAfter = retryAfter === null ? ra : Math.max(retryAfter, ra); } };
  const fpage = async (n) => {
    const r = await ghFetch(sess.token,
      `/user/following?per_page=100&page=${n}`, { deadline });
    if (!r.ok) { noteRate(r);
      throw Object.assign(new Error("following page"), { status: r.status }); }
    const batch = await r.json().catch(() => null);
    if (!Array.isArray(batch)) throw new Error("following shape");
    return { batch, link: r.headers.get("link") || "" };
  };
  try {
    const first = await fpage(1);
    for (const u of first.batch) if (u?.login) following.push(u.login);
    if (first.batch.length === 100) {
      const last = Number((first.link.match(/[?&]page=(\d+)>;\s*rel="last"/) || [])[1] || 0);
      if (last > 1) {
        const want = [];
        for (let n = 2; n <= Math.min(last, 5); n++) want.push(n);
        const settled = await Promise.allSettled(want.map(fpage));
        for (const s of settled) {
          if (s.status === "fulfilled")
            for (const u of s.value.batch) if (u?.login) following.push(u.login);
          else { followingOk = false; if (s.reason?.status === 401) followingDead = true; }
        }
        followingTruncated = last > 5;
      } else {
        for (let n = 2; n <= 5; n++) {
          const { batch } = await fpage(n);
          for (const u of batch) if (u?.login) following.push(u.login);
          if (batch.length < 100) break;
          if (n === 5) {
            const probe = await ghFetch(sess.token,
              "/user/following?per_page=1&page=501", { deadline });
            if (probe.status === 401) followingDead = true;
            noteRate(probe);
            const b = probe.ok ? await probe.json().catch(() => null) : null;
            followingTruncated = Array.isArray(b) ? b.length > 0 : true;
          }
        }
      }
    }
  } catch (e) { followingOk = false; if (e?.status === 401) followingDead = true; }
  return { following, ok: followingOk, truncated: followingTruncated,
    dead: followingDead, rateLimited, retryAfter };
}
