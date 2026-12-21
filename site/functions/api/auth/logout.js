/* POST /api/auth/logout — drop server session + clear cookie. */
import { json, parseCookies, sessionCookie } from "../../_lib/session.js";

export async function onRequestPost({ request, env }) {
  const id = parseCookies(request).gg_session;
  if (id && env.GITGIT_KV) await env.GITGIT_KV.delete(`sess:${id}`);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
}
