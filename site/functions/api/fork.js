/* POST /api/fork {full_name} — real GitHub fork with the user's token.
   UI asks for confirmation first; this endpoint just executes.
   v183: unified GitHub error contract (422 stays 422); stats via
   waitUntil. */
import {
  json, ghFetch, validFullName, readJsonBody, sameOrigin,
  sessionGate, githubError, invalidatePrivate,
  chargeUid, rateLimitedResponse,
} from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  if (Object.keys(body).some((k) => k !== "full_name"))
    return json({ error: "bad field" }, 400);
  if (!validFullName(body.full_name)) return json({ error: "bad full_name" }, 400);
  if (body.full_name.split("/")[0].toLowerCase() === sess.login.toLowerCase()) {
    return json({ error: "own_repo", message: "这是你自己的仓库" }, 400);
  }
  const retry = chargeUid(sess.uid, [["fork", 1]]); /* v191 bulk-fork brake */
  if (retry !== null) return rateLimitedResponse(retry);
  const res = await ghFetch(sess.token, `/repos/${body.full_name}/forks`, { method: "POST", body: "{}" });
  if (res.status !== 202 && res.status !== 201) return githubError(res);
  invalidatePrivate(`profile:${sess.uid}:`);
  countEventOnce(env, "fork", `${sess.uid}:${body.full_name.toLowerCase()}`, ctx);
  const fork = await res.json().catch(() => ({}));
  return json({ ok: true, full_name: body.full_name, fork_url: fork.html_url || `https://github.com/${sess.login}/${body.full_name.split("/")[1]}` });
}
