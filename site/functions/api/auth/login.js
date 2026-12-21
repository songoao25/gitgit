/* GET /api/auth/login — start GitHub OAuth. Env GITHUB_CLIENT_ID /
   GITHUB_CLIENT_SECRET are injected as Pages secrets; until then this
   returns not_configured and the UI shows 登录即将开放. */
import { json } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return json({ error: "not_configured", message: "GitHub 登录即将开放" }, 503);
  }
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  if (env.GITGIT_KV) await env.GITGIT_KV.put(`oauth-state:${state}`, "1", { expirationTtl: 600 });
  const origin = new URL(request.url).origin;
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/callback`,
    scope: "public_repo read:user user:follow",
    state,
    allow_signup: "true",
  });
  return Response.redirect(`https://github.com/login/oauth/authorize?${params}`, 302);
}
