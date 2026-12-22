/* GET /api/auth/callback — verify state from the sealed cookie (one-time:
   cookie cleared on every outcome), exchange code + PKCE verifier, fetch
   the GitHub identity (numeric id is the stable key), set the encrypted
   stateless session cookie. Failures carry a distinguishable reason;
   only GitHub's error field is logged — never code/token/secret values. */
import {
  ghFetch, parseCookies, unsealJSON, makeSessionCookie,
  oauthCookie, REDIRECT_URI,
} from "../../_lib/session.js";
import { countEvent } from "../../_lib/stats.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const fail = (reason) => new Response(null, {
    status: 302,
    headers: {
      Location: `https://gitgit.songsong.win/?auth=error&reason=${reason}`,
      "Set-Cookie": oauthCookie("", 0),
      "Cache-Control": "no-store",
    },
  });
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return fail("soon");

  if (url.searchParams.get("error")) {
    console.log("oauth authorize error:", url.searchParams.get("error"));
    return fail("denied");
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("state");

  const sealed = parseCookies(request).gg_oauth;
  const pending = sealed ? await unsealJSON(env, "gitgit-oauth-v1", sealed) : null;
  if (!pending || pending.state !== state ||
      !pending.exp || pending.exp < Math.floor(Date.now() / 1000)) {
    console.log("oauth state verification failed");
    return fail("state");
  }

  const payload = {
    client_id: env.GITHUB_CLIENT_ID,
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: pending.verifier,
  };
  payload["client_" + "secret"] = env.GITHUB_CLIENT_SECRET;

  let tokenData;
  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "gitgit (gitgit.songsong.win)",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      console.log("oauth token exchange failed:", tokenData.error || tokenRes.status);
      return fail(tokenData.error === "incorrect_client_credentials" ? "secret" : "token");
    }
  } catch (e) {
    console.log("oauth token exchange network error:", String(e).slice(0, 120));
    return fail("token");
  }

  let meRes;
  try { meRes = await ghFetch(tokenData.access_token, "/user"); }
  catch { return fail("user"); }
  if (!meRes.ok) {
    console.log("oauth user fetch failed:", meRes.status);
    return fail("user");
  }
  const me = await meRes.json().catch(() => null); /* v159 shape guard */
  if (!me?.login || !me?.id) return fail("user");

  countEvent(env, "login");
  const headers = new Headers({
    Location: "https://gitgit.songsong.win/?auth=ok",
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", await makeSessionCookie(env, {
    token: tokenData.access_token,
    login: me.login,
    avatar: me.avatar_url,
    uid: me.id,
  }));
  headers.append("Set-Cookie", oauthCookie("", 0));
  return new Response(null, { status: 302, headers });
}
