/* POST /api/auth/logout — clear the session cookie and best-effort revoke
   the GitHub grant so the token stops working everywhere. */
import { getSession, sessionCookie, oauthCookie, legacySessionCookieClear, legacyOauthCookieClear, sameOrigin } from "../../_lib/session.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return new Response(JSON.stringify({ error: "cross-origin" }), { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const sess = await getSession(env, request);
  if (sess?.token && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    try {
      const basic = btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`);
      await fetch(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/grant`, {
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
    } catch { /* cookie cleared regardless */ }
  }
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", sessionCookie("", 0));
  headers.append("Set-Cookie", legacySessionCookieClear());
  headers.append("Set-Cookie", oauthCookie("", 0));
  headers.append("Set-Cookie", legacyOauthCookieClear());
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
