/* POST /api/auth/logout — clear the session cookie and best-effort revoke
   the GitHub grant so the token stops working everywhere. */
import { getSession, sessionCookie, oauthCookie } from "../../_lib/session.js";

export async function onRequestPost({ request, env }) {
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
      });
    } catch { /* cookie cleared regardless */ }
  }
  if (sess?.login && env.GITGIT_KV) {
    try { await env.GITGIT_KV.delete(`starred:${sess.login}`); } catch { /* ignore */ }
  }
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", sessionCookie("", 0));
  headers.append("Set-Cookie", oauthCookie("", 0));
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
