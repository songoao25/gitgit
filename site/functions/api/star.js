/* POST /api/star {full_name, starred} — real GitHub star/unstar with the
   user's own token (server-side session). */
import { json, getSession, ghFetch, validFullName, boolField, readJsonBody, sameOrigin } from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  if (!validFullName(body.full_name)) return json({ error: "bad full_name" }, 400);
  const want = boolField(body, "starred"); /* v167 strict boolean */
  if (want === null) return json({ error: "bad starred" }, 400);
  const res = await ghFetch(sess.token, `/user/starred/${body.full_name}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (res.status !== 204) return json({ error: `github ${res.status}` }, 502);
  if (want) await countEventOnce(env, "star", `${sess.uid}:${body.full_name.toLowerCase()}`); /* v182 star/unstar loop counts once/day */
  return json({ ok: true, full_name: body.full_name, starred: want });
}
