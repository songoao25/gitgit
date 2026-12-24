/* POST /api/auth/client/ticket — #18 handoff mint.
   Host presents the grant_token as Bearer; server answers a
   45-second single-use ticket. The webview then loads
   /api/auth/client/enter?ticket=... and receives the normal
   __Host-gg_session cookie. Long-lived credentials never enter
   a URL, page JS or localStorage. */
import {
  json, secretConfig, chargeIp, rateLimitedResponse, readJsonBody,
} from "../../../_lib/session.js";
import { mintClientTicket, bearerToken } from "../../../_lib/client-grant.js";

export async function onRequestPost({ request, env }) {
  const cfg = secretConfig(env);
  if (cfg.halfBroken || !cfg.sessionMaterialOk || !env.DB)
    return json({ error: "not_configured" }, 503);
  const grantToken = bearerToken(request);
  if (!grantToken) return json({ error: "unauthorized" }, 401);
  const retry = chargeIp(request, "auth", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const body = await readJsonBody(request, 2048).catch(() => null);
  let out;
  try {
    out = await mintClientTicket(env, grantToken, body?.next);
  } catch { return json({ error: "grant_store_unavailable" }, 503); }
  if (out.error)
    return json({ error: out.error,
      ...(out.retryable ? { retryable: true } : {}),
      ...(out.refresh_race ? { refresh_race: true } : {}) }, out.status);
  return json({
    ticket: out.ticket,
    expires_in: out.expires_in,
    enter_path: "/api/auth/client/enter?ticket=" +
      encodeURIComponent(out.ticket),
    user: out.user,
  });
}
