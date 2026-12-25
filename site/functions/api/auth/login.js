/* GET /api/auth/login — start GitHub OAuth (Authorization Code + PKCE).
   state + code_verifier are sealed into a 10-minute httpOnly cookie;
   nothing is written to KV, so callback verification cannot lose a race
   against KV eventual consistency. */
import {
  json, oauthRedirectUri, OAUTH_SCOPE,
  randomToken, pkceChallenge, secretConfig,
  chargeIp, rateLimitedResponse, readOauthSlots, sealOauthSlots,
} from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const retry = chargeIp(request, "auth", 1); /* v203 OAuth brake */
  if (retry !== null) return rateLimitedResponse(retry);
  /* v183: absent OR half-broken secret config is the same 503 —
     sealing with a too-short SESSION_SECRET used to throw a 500 */
  const cfg = secretConfig(env);
  const redirectUri = oauthRedirectUri(env);
  if (!cfg.oauthConfigured || cfg.halfBroken || !redirectUri) {
    return json({ error: "not_configured", message: "GitHub 登录即将开放" }, 503);
  }
  const state = randomToken(32);
  const verifier = randomToken(48);
  const challenge = await pkceChallenge(verifier);
  /* v218 multi-slot: keep other tabs' pending states alive */
  const slots = await readOauthSlots(env, request).catch(() => ({}));
  /* v228 15min state: CN authorize page can crawl; 10min expired
     mid-consent and callback failed as state/token confusion */
  slots[state] = { verifier, exp: Math.floor(Date.now() / 1000) + 900 };
  const cookie = await sealOauthSlots(env, slots);
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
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
      "Set-Cookie": cookie,
      "Cache-Control": "no-store",
    },
  });
}
