/* POST /api/fork {full_name} — real GitHub fork with the user's token.
   UI asks for confirmation first; this endpoint just executes. */
import { json, getSession, ghFetch, validFullName, readJsonBody, sameOrigin } from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  if (!validFullName(body.full_name)) return json({ error: "bad full_name" }, 400);
  if (body.full_name.split("/")[0].toLowerCase() === sess.login.toLowerCase()) {
    return json({ error: "own_repo", message: "这是你自己的仓库" }, 400);
  }
  const res = await ghFetch(sess.token, `/repos/${body.full_name}/forks`, { method: "POST", body: "{}" });
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (res.status !== 202 && res.status !== 201) return json({ error: `github ${res.status}` }, 502);
  await countEventOnce(env, "fork", `${sess.uid}:${body.full_name.toLowerCase()}`); /* v182 */
  const fork = await res.json().catch(() => ({}));
  return json({ ok: true, full_name: body.full_name, fork_url: fork.html_url || `https://github.com/${sess.login}/${body.full_name.split("/")[1]}` });
}
