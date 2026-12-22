/* GET /api/auth/me — login state + starred names for star-state echo.
   Never errors for anonymous visitors.
   v183: private expensive GET when signed in (starred paging spends
   the user's quota) — same-origin proof required, isolate
   single-flight per uid; half-broken secret config is a unified
   503, not a fake anonymous; starred truncation / rate limit are
   reported, not hidden. */
import {
  json, getSession, getStarred, ghFetch, makeSessionCookie, sessionCookie,
  legacySessionCookieClear, SESSION_MAX_AGE, strictQuery, privateGetAllowed,
  secretConfig, notConfigured, coalescePrivate, tokenSlot,
} from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, {});
  if (!q || q.size) return json({ error: "bad param" }, 400);
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const cfg = secretConfig(env);
  if (cfg.halfBroken)
    return notConfigured({ configured: false, user: null, starred: [], starred_ok: false });
  const configured = cfg.oauthConfigured;
  const sess = await getSession(env, request);
  if (!sess) return json({ configured, user: null, starred: [], starred_ok: true });
  return coalescePrivate(`me:${await tokenSlot(sess)}`, 0, () => meResponse(env, sess, configured));
}

async function meResponse(env, sess, configured) {
  let starred = [], starredOk = true, starredPartial = false;
  let starredTruncated = false, rateLimited = false, retryAfter = null;
  try {
    const got = await getStarred(env, sess);
    starred = got.names;
    starredPartial = !!got.partial; /* v177 partial echo, not zero stars */
    starredTruncated = !!got.truncated; /* v183: >1000 stars, echo is capped */
  } catch (e) {
    starredOk = false; /* v177 failure is explicit, never zero-star masquerade */
    rateLimited = !!e?.rateLimited;
    retryAfter = e?.retryAfter ?? null;
    /* Token revoked/expired at GitHub: clear the dead session quietly;
       the next personal action routes through unified re-login.
       Transient failures keep the session (best-effort echo). */
    if (e?.status === 401) {
      return json({ configured, user: null, starred: [], starred_ok: false }, 200,
        [["Set-Cookie", sessionCookie("", 0)], ["Set-Cookie", legacySessionCookieClear()]]);
    }
  }
  /* Sliding renewal: past half-life, re-seal for another full term so
     active users never hit expiry. */
  const headers = [];
  const now = Math.floor(Date.now() / 1000);
  if (sess.exp - now < SESSION_MAX_AGE / 2) {
    /* v181 renewal refreshes login/avatar (rename-safe); uid is key */
    try {
      const r = await ghFetch(sess.token, "/user", { timeoutMs: 4000 });
      if (r.ok) { const me = await r.json().catch(() => null);
        if (me?.id === sess.uid && typeof me.login === "string") {
          sess.login = me.login; sess.avatar = me.avatar_url || sess.avatar; } }
    } catch { /* keep old identity */ }
    headers.push(["Set-Cookie", await makeSessionCookie(env, sess)]);
    headers.push(["Set-Cookie", legacySessionCookieClear()]); /* v162 migration */
  }
  /* v186 following echo (cap 500) so follow state survives devices */
  let following = [], followingOk = true, followingTruncated = false;
  try {
    for (let n = 1; n <= 5; n++) {
      const r = await ghFetch(sess.token, `/user/following?per_page=100&page=${n}`, { timeoutMs: 4000 });
      if (!r.ok) { followingOk = false; break; }
      const batch = await r.json().catch(() => null);
      if (!Array.isArray(batch)) { followingOk = false; break; }
      for (const u of batch) if (u?.login) following.push(u.login);
      if (batch.length < 100) break;
      if (n === 5) {
        /* v187 exactly-500 is not truncation: Link rel=last decides,
           else one 1-item probe. Misreporting made the client
           distrust a complete echo. */
        const last = Number((r.headers.get("link") || "")
          .match(/[?&]page=(\d+)>;\s*rel="last"/)?.[1] || 0);
        if (last > 5) followingTruncated = true;
        else if (!last) {
          const probe = await ghFetch(sess.token,
            "/user/following?per_page=1&page=501", { timeoutMs: 4000 });
          const b = probe.ok ? await probe.json().catch(() => null) : null;
          followingTruncated = Array.isArray(b) ? b.length > 0 : true;
        }
      }
    }
  } catch { followingOk = false; }
  return json({
    configured, following, following_ok: followingOk, following_truncated: followingTruncated,
    user: { id: sess.uid, login: sess.login, avatar: sess.avatar },
    starred, starred_ok: starredOk, starred_partial: starredPartial,
    starred_truncated: starredTruncated, truncated: starredTruncated,
    rate_limited: rateLimited, retry_after: retryAfter,
  }, 200, headers);
}
