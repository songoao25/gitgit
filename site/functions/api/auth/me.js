/* GET /api/auth/me — login state + starred names for star-state echo.
   Never errors for anonymous visitors. */
import { json, getSession, getStarred } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const configured = !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
  const sess = await getSession(env, request);
  if (!sess) return json({ configured, user: null, starred: [] });
  let starred = [];
  try {
    starred = (await getStarred(env, sess)).names;
  } catch { /* state echo is best-effort */ }
  return json({ configured, user: { login: sess.login, avatar: sess.avatar }, starred });
}
