/* POST /api/stats — anonymous visit counter. Body is ignored except
   the fixed event name; nothing identifying is read or stored.
   v160: same-origin only, with positive proof (Origin or
   Sec-Fetch-Site) — cross-site beacons/forms must not inflate the
   counter or burn Analytics Engine writes. The site's own
   sendBeacon/fetch always carries at least one of those headers. */
import { json, sameOrigin } from "../_lib/session.js";
import { countEvent } from "../_lib/stats.js";

export async function onRequestPost({ request, env }) {
  const proof = request.headers.get("origin") ||
    request.headers.get("sec-fetch-site");
  if (!proof || !sameOrigin(request)) {
    return json({ error: "cross-origin" }, 403);
  }
  countEvent(env, "visit");
  return json({ ok: true });
}
