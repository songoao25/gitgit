/* POST /api/follow {login, following} — real GitHub follow/unfollow with
   the user's own token (needs user:follow scope from OAuth). */
import { json, getSession, ghFetch } from "../_lib/session.js";

const LOGIN_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

export async function onRequestPost({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad json" }, 400); }
  if (!LOGIN_RE.test(body.login || "")) return json({ error: "bad login" }, 400);
  if (body.login.toLowerCase() === sess.login.toLowerCase()) return json({ error: "self" }, 400);
  const want = body.following !== false;
  const res = await ghFetch(sess.token, `/user/following/${body.login}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status !== 204) return json({ error: `github ${res.status}` }, 502);
  return json({ ok: true, login: body.login, following: want });
}
