/* #30 preview isolation negative tests (fallback queue item).
   Malformed or production-pointing preview config must fail
   closed: no OAuth redirect, no shared cache key, auth landing
   never leaves the preview origin. Run: node tests/env-isolation-negative.mjs */
import assert from "node:assert/strict";
import { oauthRedirectUri, authLandingOrigin, envCacheKey }
  from "../site/functions/_lib/session.js";
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("PASS", name); };
const preview = { APP_ENV: "preview" };

ok("preview without own OAuth app gets no redirect", () => {
  assert.equal(oauthRedirectUri(preview), null);
  assert.equal(oauthRedirectUri({ APP_ENV: "development" }), null);
});
ok("non-https or malformed redirect rejected in preview", () => {
  for (const v of [
    "http://staging.example/api/auth/callback",
    "https://staging.example/api/auth/callback/",
    "https://staging.example/api/auth/callback?next=/",
    "https://staging.example/other/callback",
    "javascript:alert(1)", "", 42, null])
    assert.equal(oauthRedirectUri({ ...preview, OAUTH_REDIRECT_URI: v }), null, String(v));
});
ok("preview and development cache keys never collide with production", () => {
  const prod = envCacheKey({ APP_ENV: "production" }, "/api/fresh");
  assert.notEqual(envCacheKey(preview, "/api/fresh"), prod);
  assert.notEqual(envCacheKey({ APP_ENV: "development" }, "/api/fresh"), prod);
  assert.notEqual(envCacheKey(preview, "/api/fresh"),
    envCacheKey({ APP_ENV: "development" }, "/api/fresh"));
});
ok("preview auth landing stays on preview origin", () => {
  assert.equal(authLandingOrigin(preview,
    { url: "https://abc.gitgit.pages.dev/api/auth/callback" }),
    "https://abc.gitgit.pages.dev");
});
console.log(`env-isolation-negative: ${n}/${n} PASS`);

ok("GPT four counterexamples fail closed", () => {
  assert.equal(oauthRedirectUri({ ...preview,
    OAUTH_REDIRECT_URI: "https://gitgit.songsong.win/api/auth/callback" }), null);
  assert.equal(oauthRedirectUri({ APP_ENV: "bogus" }), null);
  assert.equal(authLandingOrigin(preview, { url: "not a url" }), null);
  assert.notEqual(envCacheKey({ APP_ENV: "bogus" }, "/api/fresh"),
    envCacheKey({ APP_ENV: "production" }, "/api/fresh"));
});
console.log(`env-isolation-negative total: ${n}/${n} PASS`);

ok("unknown env and production origins fail closed", () => {
  const staging = "https://staging.example/api/auth/callback";
  assert.equal(oauthRedirectUri(
    { APP_ENV: "bogus", OAUTH_REDIRECT_URI: staging }), null);
  assert.equal(oauthRedirectUri(
    { OAUTH_REDIRECT_URI: staging }), null);
  for (const v of [
    "https://GITGIT.SONGSONG.WIN/api/auth/callback",
    "https://gitgit.songsong.win./api/auth/callback",
    "https://gitgit.pages.dev/api/auth/callback",
    "https://GITGIT.PAGES.DEV/api/auth/callback",
    "https://user@staging.example/api/auth/callback",
    "https://staging.example:8443/api/auth/callback"])
    assert.equal(oauthRedirectUri(
      { ...preview, OAUTH_REDIRECT_URI: v }), null, v);
  assert.equal(oauthRedirectUri(
    { ...preview, OAUTH_REDIRECT_URI: staging }), staging);
  assert.equal(oauthRedirectUri({ APP_ENV: "production",
    OAUTH_REDIRECT_URI: staging }),
    "https://gitgit.songsong.win/api/auth/callback");
});
console.log(`env-isolation-negative final: ${n}/${n} PASS`);
