/* GET /api/auth/callback — exchange code for token, store token ONLY in
   KV server-side, set opaque httpOnly session cookie, back to feed. */
import { ghFetch, sessionCookie } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origin = url.origin;
  const fail = (why) => Response.redirect(`${origin}/?auth=${why}`, 302);
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return fail("soon");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("error");
  if (env.GITGIT_KV) {
    const ok = await env.GITGIT_KV.get(`oauth-state:${state}`);
    if (!ok) return fail("error");
    await env.GITGIT_KV.delete(`oauth-state:${state}`);
  }

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "gitgit (gitgit.songsong.win)" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${origin}/api/auth/callback`,
    }),
  });
  if (!tokenRes.ok) return fail("error");
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) return fail("error");

  const meRes = await ghFetch(tokenData.access_token, "/user");
  if (!meRes.ok) return fail("error");
  const me = await meRes.json();

  const sessionId = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const maxAge = 30 * 86400;
  if (env.GITGIT_KV) {
    await env.GITGIT_KV.put(`sess:${sessionId}`, JSON.stringify({
      token: tokenData.access_token,
      login: me.login,
      avatar: me.avatar_url,
      created_at: new Date().toISOString(),
    }), { expirationTtl: maxAge });
  }
  return new Response(null, {
    status: 302,
    headers: { Location: `${origin}/?auth=ok`, "Set-Cookie": sessionCookie(sessionId, maxAge) },
  });
}
