/* GET /api/auth/me — login state + starred names for star-state echo.
   Never errors for anonymous visitors. */
import { json, getSession, getStarred, ghFetch, makeSessionCookie, sessionCookie, legacySessionCookieClear, SESSION_MAX_AGE } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const configured = !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
  const sess = await getSession(env, request);
  if (!sess) return json({ configured, user: null, starred: [], starred_ok: true });
  let starred = [], starredOk = true, starredPartial = false;
  try {
    const got = await getStarred(env, sess);
    starred = got.names;
    starredPartial = !!got.partial; /* v177 partial echo, not zero stars */
  } catch (e) {
    starredOk = false; /* v177 failure is explicit, never zero-star masquerade */
    /* Token revoked/expired at GitHub: clear the dead session quietly;
       the next personal action routes through unified re-login.
       Transient failures keep the session (best-effort echo). */
    if (e?.status === 401) {
      return json({ configured, user: null, starred: [] }, 200,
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
  return json({ configured, user: { id: sess.uid, login: sess.login, avatar: sess.avatar } /* v163 uid for identity checks */, starred, starred_ok: starredOk, starred_partial: starredPartial }, 200, headers);
}
