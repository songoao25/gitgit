// #121 login false sign-out (refresh race) client guards.
// Extracts the real fetchIdentityUser / loadAuth / mutationFetch
// from site/app.js and drives them with synthetic responses only:
// no real accounts, cookies or network. Server halves of the same
// contract live in tests/server-behavior.mjs.
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
let fails = 0;
const check = (label, cond) => {
  console.log(label, cond ? "OK" : "FAIL");
  if (!cond) { fails++; process.exitCode = 1; }
};

// Slice one top-level function out of app.js by brace matching,
// skipping strings and comments.
function extract(name) {
  const start = app.indexOf(`async function ${name}(`);
  if (start < 0) throw new Error("not found: " + name);
  let i = app.indexOf("{", start), depth = 0;
  for (; i < app.length; i++) {
    const c = app[i], n = app[i + 1];
    if (c === "/" && n === "*") { i = app.indexOf("*/", i) + 1; continue; }
    if (c === "/" && n === "/") { i = app.indexOf("\n", i); continue; }
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < app.length && app[i] !== c; i++)
        if (app[i] === "\\") i++;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return app.slice(start, i + 1);
  }
  throw new Error("unbalanced: " + name);
}
const jsonRes = (status, obj) => new Response(JSON.stringify(obj),
  { status, headers: { "Content-Type": "application/json" } });
const someone = { id: 424242, login: "someone", avatar: "" };
const deadEcho = () => jsonRes(200, { configured: true, user: null,
  starred: [], starred_ok: false, refresh_race: true, retryable: true });
const identityRes = (user) => jsonRes(200, { configured: true,
  identity: true, user, starred: [], starred_ok: false,
  following: [], following_ok: false });

// ---- loadAuth echo deferral ----
function makeLoadAuth(queue) {
  const auth = { state: "ready", configured: true, user: { ...someone },
    starred: new Set(["a/b"]), starredUnknown: false,
    followingUnknown: false };
  const store = new Map([["gg-auth-hint", JSON.stringify(someone)]]);
  const localStorage = { getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const followingSet = new Set(["other"]);
  const urls = [], timers = [];
  const fetchTimeout = async (url) => { urls.push(String(url));
    if (!queue.length) throw new Error("unexpected fetch " + url);
    return queue.shift(); };
  const setTimeoutStub = (fn, ms) => {
    if (ms >= 2000) { timers.push(ms); return 0; } fn(); return 0; };
  const factory = new Function("auth", "fetchTimeout", "localStorage",
    "followingSet", "persistPrefs", "repaintAuthControls", "toast", "T",
    "setTimeout",
    `let authEpoch = 0, authPromise = null, authPromiseEpoch = -1;
     let authFailAt = 0, authVerdictSeq = 0, reauthNoticeShown = false;
     let authRaceDeferrals = 0;
     ${extract("fetchIdentityUser")}
     ${extract("loadAuth")}
     return loadAuth;`);
  const loadAuth = factory(auth, fetchTimeout, localStorage, followingSet,
    () => {}, () => {}, () => {}, { reauthLegacy: "x" }, setTimeoutStub);
  return { auth, store, followingSet, urls, timers, loadAuth };
}

{ // race-loser echo + identity still signed in: keep everything,
  // then the confirming echo still dead: clear (true expiry).
  const q = [deadEcho(), identityRes(someone)];
  const h = makeLoadAuth(q);
  await h.loadAuth(true, true);
  check("#121 echo race: user kept after identity re-check",
    h.auth.user?.login === "someone" && h.auth.state === "ready");
  check("#121 echo race: hint + following untouched",
    h.store.has("gg-auth-hint") && h.followingSet.has("other"));
  check("#121 echo race: confirming echo scheduled",
    h.timers.includes(2000));
  q.push(deadEcho());
  await h.loadAuth(true, true);
  check("#121 confirming echo still dead: user + hint cleared",
    h.auth.user === null && !h.store.has("gg-auth-hint"));
  check("#121 confirming echo: no second identity re-check",
    h.urls.filter((u) => u.includes("mode=identity")).length === 1);
}
{ // identity confirms logged out: clear on the first echo.
  const h = makeLoadAuth([deadEcho(), identityRes(null)]);
  await h.loadAuth(true, true);
  check("#121 echo race + identity logged out: cleared",
    h.auth.user === null && !h.store.has("gg-auth-hint") &&
    h.timers.length === 0);
}
{ // unmarked user:null (revocation proof path): clear, no re-check.
  const h = makeLoadAuth([jsonRes(200, { configured: true, user: null,
    starred: [], starred_ok: false })]);
  await h.loadAuth(true, true);
  check("#121 plain echo user:null clears without identity re-check",
    h.auth.user === null && !h.store.has("gg-auth-hint") &&
    h.urls.length === 1);
}

// ---- mutationFetch refresh-race retry ----
function makeMutation(mutQueue, idUser) {
  const urls = [];
  const fetchTimeout = async (url) => { urls.push(String(url));
    if (String(url).includes("mode=identity")) return identityRes(idUser);
    if (!mutQueue.length) throw new Error("unexpected fetch " + url);
    return mutQueue.shift(); };
  const factory = new Function("fetchTimeout", "toast", "T",
    "openLoginSheet", "setTimeout",
    `${extract("fetchIdentityUser")}
     ${extract("mutationFetch")}
     return mutationFetch;`);
  const mutationFetch = factory(fetchTimeout, () => {},
    { reauthLegacy: "x" }, () => {}, (fn) => { fn(); return 0; });
  return { urls, mutationFetch };
}
const race401 = () => jsonRes(401, { error: "unauthorized", status: 401,
  refresh_race: true, retryable: true });

{ // race 401 + identity signed in: retry once, succeed.
  const h = makeMutation([race401(), jsonRes(200, { ok: true })], someone);
  const res = await h.mutationFetch("/api/star",
    { full_name: "a/b", starred: true });
  check("#121 mutation race 401: identity re-check + one retry wins",
    res.status === 200 &&
    h.urls.filter((u) => u === "/api/star").length === 2 &&
    h.urls.some((u) => u.includes("mode=identity")));
}
{ // race 401 + identity logged out: original 401, no retry.
  const h = makeMutation([race401()], null);
  const res = await h.mutationFetch("/api/star",
    { full_name: "a/b", starred: true });
  check("#121 mutation race 401 + logged out: 401 to caller, no retry",
    res.status === 401 &&
    h.urls.filter((u) => u === "/api/star").length === 1);
}
{ // plain 401: no identity re-check, no retry (true expiry path).
  const h = makeMutation([jsonRes(401, { error: "unauthorized" })], someone);
  const res = await h.mutationFetch("/api/star",
    { full_name: "a/b", starred: true });
  check("#121 mutation plain 401: untouched, forces re-login upstream",
    res.status === 401 && h.urls.length === 1);
}
{ // race 401 twice: exactly one retry, second 401 reaches caller.
  const h = makeMutation([race401(), race401()], someone);
  const res = await h.mutationFetch("/api/star",
    { full_name: "a/b", starred: true });
  check("#121 mutation race 401 twice: one retry only, then 401",
    res.status === 401 &&
    h.urls.filter((u) => u === "/api/star").length === 2);
}

console.log(fails ? `${fails} FAIL` : "all auth refresh-race checks OK");
process.exit(fails ? 1 : 0);
