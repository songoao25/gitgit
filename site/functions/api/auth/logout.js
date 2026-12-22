/* POST /api/auth/logout — clear the session cookie and revoke the
   GitHub grant so the token stops working everywhere.
   v183: revocation outcome is reported honestly — ok:true means
   the local cookie is cleared; revoke_failed:true means the
   GitHub grant may still be live (network error, non-204/404,
   missing/half-broken config, unreadable session). The old code
   swallowed every failure behind a bare {ok:true}. */
import {
  getSession, readSessionCookie, sessionCookie, oauthCookie,
  legacySessionCookieClear, legacyOauthCookieClear, sameOrigin,
  secretConfig, invalidatePrivate,
} from "../../_lib/session.js";

/* v200 revocation is exempt from the mutation bucket: a security
   action must never be blocked because the user starred 30 repos
   first. It is cookie-possession-proof and idempotent (204/404
   both terminal); abuse is braked only AFTER a success — replaying
   the same uid within 60s reports the terminal state without
   another upstream DELETE. First revocation is never blocked. */
const revokedAt = new Map(); /* uid -> ts of successful revoke */

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return new Response(JSON.stringify({ error: "cross-origin" }), { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const sess = await getSession(env, request);
  let revoked = false;
  let revokeFailed = false;
  if (sess?.token) {
    if (!secretConfig(env).oauthConfigured) {
      revokeFailed = true; /* cannot authenticate the revoke call */
    } else if (Date.now() - (revokedAt.get(sess.uid) || 0) < 60000) {
      revoked = true; /* v200 terminal state already reached */
    } else {
      try {
        const basic = btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`);
        const res = await fetch(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/grant`, {
          method: "DELETE",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Basic ${basic}`,
            "Content-Type": "application/json",
            "User-Agent": "gitgit (gitgit.songsong.win)",
          },
          body: JSON.stringify({ access_token: sess.token }),
          signal: AbortSignal.timeout(5000),
        });
        /* 204 = grant deleted; 404 = token/grant already gone,
           which is the same end state */
        revoked = res.status === 204 || res.status === 404;
        revokeFailed = !revoked;
        if (revoked) {
          if (revokedAt.size >= 2048) revokedAt.delete(revokedAt.keys().next().value);
          revokedAt.set(sess.uid, Date.now());
        }
      } catch { revokeFailed = true; }
    }
    invalidatePrivate(`live:${sess.uid}:`);
    invalidatePrivate(`following:${sess.uid}:`);
    invalidatePrivate(`profile:${sess.uid}:`);
    invalidatePrivate(`notifications:${sess.uid}:`);
    invalidatePrivate(`me:${sess.uid}:`);
    invalidatePrivate(`follow:${sess.uid}:`); /* v189 */
  } else if (readSessionCookie(request)) {
    /* A session cookie existed but could not be read (half-broken
       secret / corruption): its token was never revoked. */
    revokeFailed = true;
  }
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", sessionCookie("", 0));
  headers.append("Set-Cookie", legacySessionCookieClear());
  headers.append("Set-Cookie", oauthCookie("", 0));
  headers.append("Set-Cookie", legacyOauthCookieClear());
  return new Response(
    JSON.stringify({ ok: true, revoked, revoke_failed: revokeFailed }),
    { status: 200, headers });
}
