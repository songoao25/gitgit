/* #37 auth handler env regression: login/device/callback are the
   real handlers (not just the oauthRedirectUri helper). A rejected
   environment must fail closed BEFORE any external request, so
   fetch is stubbed and counted; every rejected case asserts the
   count stays at zero. A valid preview config is the positive
   control proving the counter works and the gate is not a blanket
   refusal. All credentials below are fictional test values.
   Run: node tests/auth-handler-env.mjs */
import assert from "node:assert/strict";

let fetchCalls = [];
globalThis.fetch = async (url) => {
  fetchCalls.push(String(url));
  return new Response(JSON.stringify({
    device_code: "fictional-device-code",
    user_code: "ABCD-EFGH",
    verification_uri: "https://github.com/login/device",
    expires_in: 900,
    interval: 5,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
};

const login = await import("../site/functions/api/auth/login.js");
const device = await import("../site/functions/api/auth/device.js");
const callback = await import("../site/functions/api/auth/callback.js");

const ORIGIN = "https://staging.example";
const base = {
  GITHUB_CLIENT_ID: "fictional-client-id",
  GITHUB_CLIENT_SECRET: "fictional-client-secret-0123456789",
  SESSION_SECRET: "fictional-session-secret-0123456789",
};
const staging = "https://staging.example/api/auth/callback";

/* Every one of these must be rejected: unknown/unset environment,
   preview or development pointing at either production origin
   (including case variants), and preview with no redirect at all. */
const rejected = [
  ["unknown env with staging redirect",
    { APP_ENV: "bogus", OAUTH_REDIRECT_URI: staging }],
  ["unset env with staging redirect",
    { OAUTH_REDIRECT_URI: staging }],
  ["preview pointing at production domain",
    { APP_ENV: "preview",
      OAUTH_REDIRECT_URI: "https://gitgit.songsong.win/api/auth/callback" }],
  ["preview pointing at production domain, case variant",
    { APP_ENV: "preview",
      OAUTH_REDIRECT_URI: "https://GITGIT.SONGSONG.WIN/api/auth/callback" }],
  ["preview pointing at production mirror",
    { APP_ENV: "preview",
      OAUTH_REDIRECT_URI: "https://gitgit.pages.dev/api/auth/callback" }],
  ["development pointing at production domain",
    { APP_ENV: "development",
      OAUTH_REDIRECT_URI: "https://gitgit.songsong.win/api/auth/callback" }],
  ["preview without its own redirect",
    { APP_ENV: "preview" }],
];

let n = 0;
let ipSuffix = 10;
for (const [name, extra] of rejected) {
  const env = { ...base, ...extra };
  const ip = `203.0.113.${ipSuffix++}`;
  const headers = { origin: ORIGIN, "cf-connecting-ip": ip };

  fetchCalls = [];
  const loginRes = await login.onRequestGet({
    request: new Request(`${ORIGIN}/api/auth/login`, { headers }),
    env,
  });
  assert.equal(loginRes.status, 503, `${name}: login status`);
  assert.equal((await loginRes.json()).error, "not_configured",
    `${name}: login error`);
  assert.deepEqual(fetchCalls, [], `${name}: login made no external request`);
  n++; console.log("PASS", name, "login 503, zero fetch");

  for (const action of ["start", "poll"]) {
    fetchCalls = [];
    const deviceRes = await device.onRequestPost({
      request: new Request(`${ORIGIN}/api/auth/device`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(action === "start"
          ? { action }
          : { action, device_code: "fictional-device-code" }),
      }),
      env,
    });
    assert.equal(deviceRes.status, 503, `${name}: device ${action} status`);
    assert.equal((await deviceRes.json()).error, "not_configured",
      `${name}: device ${action} error`);
    assert.deepEqual(fetchCalls, [],
      `${name}: device ${action} made no external request`);
    n++; console.log("PASS", name, `device ${action} 503, zero fetch`);
  }

  fetchCalls = [];
  const callbackRes = await callback.onRequestGet({
    request: new Request(
      `${ORIGIN}/api/auth/callback?code=fictional-code&state=fictional-state`,
      { headers }),
    env,
  });
  assert.equal(callbackRes.status, 302, `${name}: callback status`);
  assert.equal(callbackRes.headers.get("location"),
    `${ORIGIN}/?auth=soon`, `${name}: callback landing`);
  assert.deepEqual(fetchCalls, [],
    `${name}: callback made no external request`);
  n++; console.log("PASS", name, "callback soon, zero fetch");
}

/* Positive control: a valid preview config passes the gate. Login
   redirects to GitHub with the staging redirect_uri and still makes
   no fetch of its own; device start reaches the stubbed GitHub
   endpoint exactly once, proving the counter above can see calls. */
const validEnv = { ...base, APP_ENV: "preview", OAUTH_REDIRECT_URI: staging };
const headers = { origin: ORIGIN, "cf-connecting-ip": "203.0.113.99" };

fetchCalls = [];
const okLogin = await login.onRequestGet({
  request: new Request(`${ORIGIN}/api/auth/login`, { headers }),
  env: validEnv,
});
assert.equal(okLogin.status, 302, "valid preview: login status");
const authorize = new URL(okLogin.headers.get("location"));
assert.equal(authorize.origin + authorize.pathname,
  "https://github.com/login/oauth/authorize");
assert.equal(authorize.searchParams.get("redirect_uri"), staging,
  "valid preview: login uses staging redirect");
assert.deepEqual(fetchCalls, [], "valid preview: login made no fetch");
n++; console.log("PASS valid preview login redirects with staging uri");

fetchCalls = [];
const okDevice = await device.onRequestPost({
  request: new Request(`${ORIGIN}/api/auth/device`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "start" }),
  }),
  env: validEnv,
});
assert.equal(okDevice.status, 200, "valid preview: device status");
assert.equal((await okDevice.json()).user_code, "ABCD-EFGH");
assert.deepEqual(fetchCalls, ["https://github.com/login/device/code"],
  "valid preview: device reached GitHub exactly once (stubbed)");
n++; console.log("PASS valid preview device start reaches stub once");

console.log(`auth-handler-env: ${n}/${n} PASS`);
