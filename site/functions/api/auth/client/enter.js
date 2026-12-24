/* GET /api/auth/client/enter?ticket=... — #18 handoff landing.
   Consumes the ticket exactly once, sets the normal sealed
   session cookie (carrying grant_id so logout revokes the
   grant) and 303s to the validated in-site next path.
   Invalid / replayed / expired tickets land on the home page
   logged-out instead of an error wall: the Host mints a fresh
   ticket on next mount. */
import {
  makeSessionCookie, legacySessionCookieClear, secretConfig,
} from "../../../_lib/session.js";
import { consumeClientTicket } from "../../../_lib/client-grant.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const home = new Response(null, {
    status: 303,
    headers: { Location: "/", "Cache-Control": "no-store" },
  });
  const cfg = secretConfig(env);
  if (cfg.halfBroken || !cfg.sessionMaterialOk || !env.DB) return home;
  let identity = null;
  try {
    identity = await consumeClientTicket(env,
      url.searchParams.get("ticket") || "");
  } catch { return home; }
  if (!identity) return home;
  const headers = new Headers({
    Location: identity.next_path,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  headers.append("Set-Cookie", await makeSessionCookie(env, identity));
  headers.append("Set-Cookie", legacySessionCookieClear());
  return new Response(null, { status: 303, headers });
}
