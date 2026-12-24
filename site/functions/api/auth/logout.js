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
  secretConfig, invalidatePrivate, tokenSlot,
} from "../../_lib/session.js";
import { revokeClientGrantById } from "../../_lib/client-grant.js";

/* v200 revocation is exempt from the mutation bucket: a security
   action must never be blocked because the user starred 30 repos
   first. It is cookie-possession-proof and idempotent (204/404
   both terminal); abuse is braked only AFTER a success — replaying
   the same uid within 60s reports the terminal state without
   another upstream DELETE. First revocation is never blocked. */
const revokedAt = new Map(); /* v202 token fingerprint -> ts (uid key lied after re-login minted a new token) */
const revokeFailAt = new Map(); /* v202 failure brake: no hammering GitHub with Basic creds */

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return new Response(JSON.stringify({ error: "cross-origin" }), { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const sess = await getSession(env, request);
  /* #18: a session minted by a DSH client grant revokes that
     grant on logout, so the Host cannot silently hand off a
     fresh session after the user logged out in the webview. */
  if (sess?.grant_id) await revokeClientGrantById(env, sess.grant_id);
  let revoked = false;
  let revokeFailed = false;
  if (sess?.token) {
    if (!secretConfig(env).oauthConfigured) {
      revokeFailed = true; /* cannot authenticate the revoke call */
    } else if (Date.now() - (revokedAt.get(await tokenSlot(sess)) || 0) < 60000) {
      revoked = true; /* v202 same token already terminal */
    } else if (Date.now() - (revokeFailAt.get(await tokenSlot(sess)) || 0) < 10000) {
      revokeFailed = true; /* v202 recent failure: report, do not hammer */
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
        if (revokeFailed) { /* v203 cap like revokedAt */
          if (revokeFailAt.size >= 2048) revokeFailAt.delete(revokeFailAt.keys().next().value);
          revokeFailAt.set(await tokenSlot(sess), Date.now());
        }
        if (revoked) {
          if (revokedAt.size >= 2048) revokedAt.delete(revokedAt.keys().next().value);
          revokedAt.set(await tokenSlot(sess), Date.now());
        }
      } catch { revokeFailed = true;
        if (revokeFailAt.size >= 2048) revokeFailAt.delete(revokeFailAt.keys().next().value);
        revokeFailAt.set(await tokenSlot(sess), Date.now()); }
    }
    invalidatePrivate(`live:${sess.uid}:`);
    invalidatePrivate(`following:${sess.uid}:`);
    invalidatePrivate(`profile:${sess.uid}:`);
    invalidatePrivate(`notifications:${sess.uid}:`);
    invalidatePrivate(`me:${sess.uid}:`);
    invalidatePrivate(`follow:${sess.uid}:`); /* v189 */
    invalidatePrivate(`star:${sess.uid}:`); /* audit: own uid only, was bare `star:` */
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
