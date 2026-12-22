/* /api/follow — GET ?login= follow state; POST {login, following}
   real GitHub follow/unfollow with the user's own token. Thin proxy:
   the token lives in an httpOnly cookie JS must never read. */
import { json, getSession, ghFetch, validLogin, boolField, readJsonBody, sameOrigin } from "../_lib/session.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  if (!validLogin(body.login)) return json({ error: "bad login" }, 400);
  if (body.login.toLowerCase() === sess.login.toLowerCase()) return json({ error: "self" }, 400);
  const want = boolField(body, "following"); /* v167 strict boolean */
  if (want === null) return json({ error: "bad following" }, 400);
  const res = await ghFetch(sess.token, `/user/following/${body.login}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (res.status !== 204) return json({ error: `github ${res.status}` }, 502);
  return json({ ok: true, login: body.login, following: want });
}

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const login = new URL(request.url).searchParams.get("login") || "";
  if (!validLogin(login)) return json({ error: "bad login" }, 400);
  if (login.toLowerCase() === sess.login.toLowerCase()) return json({ following: false, is_self: true });
  const res = await ghFetch(sess.token, `/user/following/${login}`);
  /* v160: 204 = following, 404 = not following; anything else
     (401 revoked, 403/429 rate limit, 5xx) is unknown, never
     silently reported as "not following" */
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (res.status !== 204 && res.status !== 404) {
    return json({ error: `github ${res.status}` }, 502);
  }
  return json({ following: res.status === 204 });
}
