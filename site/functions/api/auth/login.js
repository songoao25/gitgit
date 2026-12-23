/* GET /api/auth/login — start GitHub OAuth (Authorization Code + PKCE).
   state + code_verifier are sealed into a 10-minute httpOnly cookie;
   nothing is written to KV, so callback verification cannot lose a race
   against KV eventual consistency. */
import {
  json, REDIRECT_URI, OAUTH_SCOPE, oauthCookie,
  sealJSON, randomToken, pkceChallenge, secretConfig,
  chargeIp, rateLimitedResponse,
} from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const retry = chargeIp(request, "auth", 1); /* v203 OAuth brake */
  if (retry !== null) return rateLimitedResponse(retry);
  /* v183: absent OR half-broken secret config is the same 503 —
     sealing with a too-short SESSION_SECRET used to throw a 500 */
  const cfg = secretConfig(env);
  if (!cfg.oauthConfigured || cfg.halfBroken) {
    return json({ error: "not_configured", message: "GitHub 登录即将开放" }, 503);
  }
  const state = randomToken(32);
  const verifier = randomToken(48);
  const challenge = await pkceChallenge(verifier);
  const sealed = await sealJSON(env, "gitgit-oauth-v1", {
    state, verifier, exp: Math.floor(Date.now() / 1000) + 600,
  });
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: OAUTH_SCOPE,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    allow_signup: "true",
  });
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://github.com/login/oauth/authorize?${params}`,
      "Set-Cookie": oauthCookie(sealed, 600),
      "Cache-Control": "no-store",
    },
  });
}
