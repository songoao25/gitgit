/* POST /api/stats — anonymous visit counter. Body is ignored except
   the fixed event name; nothing identifying is read or stored. */
import { json } from "../_lib/session.js";
import { countEvent } from "../_lib/stats.js";

export async function onRequestPost({ env }) {
  countEvent(env, "visit");
  return json({ ok: true });
}
