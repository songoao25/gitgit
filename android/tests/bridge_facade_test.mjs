#!/usr/bin/env node
// Real-script bridge facade regression (Node VM, no network/device).
//
// The scripts under test are emitted by production BridgePolicy.facadeScript
// via BridgeFacadeEmitter (compiled from the actual Java source). A tiny
// in-process native action stub models the five production bridge actions and
// rejects stale token/epoch pairs, so no album is written and no external app
// or production URL is opened.
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const APP_ORIGIN = "http://10.0.2.2:8799";
const OAUTH_ORIGIN = "http://10.0.2.2:8800";
const EXTERNAL_ORIGIN = "http://10.0.2.2:8801";
const JAVA = process.env.JAVA || "java";
const JAVA_CP = process.env.JAVA_CP;
if (!JAVA_CP) {
  console.error("JAVA_CP is not set; run via android/tests/BridgeFacadeTest.sh");
  process.exit(2);
}

let PASS = 0;
let FAIL = 0;
function check(cond, msg) {
  if (cond) { PASS++; console.log("PASS  " + msg); }
  else { FAIL++; console.error("FAIL  " + msg); }
}
function eq(actual, expected, msg) {
  const ok = Object.is(actual, expected);
  if (!ok) {
    FAIL++;
    console.error("FAIL  " + msg + " (expected " + JSON.stringify(expected)
      + ", got " + JSON.stringify(actual) + ")");
  } else {
    PASS++;
    console.log("PASS  " + msg);
  }
}

function actualScript(token, epoch, origins = [APP_ORIGIN]) {
  return execFileSync(JAVA, [
    "-cp", JAVA_CP, "win.songsong.gitgit.BridgeFacadeEmitter",
    token, String(epoch), origins.join(","),
  ], { encoding: "utf8" });
}

function setState(world, token, epoch, appDoc) {
  world.state.token = token;
  world.state.epoch = epoch;
  world.state.appDoc = appDoc;
}

function createWorld() {
  const state = { token: null, epoch: -1, appDoc: false };
  const actions = {
    setTheme: [], setLanguage: [], openExternal: [], openSettings: [], saveImage: [],
  };
  const rejected = [];
  const tokenlessCalls = [];
  function auth(method, token, epoch) {
    if (!state.appDoc || token !== state.token || epoch !== state.epoch) {
      rejected.push({ method, token, epoch, expectedToken: state.token, expectedEpoch: state.epoch });
      return false;
    }
    return true;
  }
  return { state, actions, rejected, tokenlessCalls, auth };
}

function makeRaw(world) {
  return {
    _setTheme(token, epoch, dark) {
      if (world.auth("setTheme", token, epoch)) {
        world.actions.setTheme.push({ token, epoch, dark });
      }
    },
    _setLanguage(token, epoch, lang) {
      if (world.auth("setLanguage", token, epoch)) {
        world.actions.setLanguage.push({ token, epoch, lang });
      }
    },
    _openExternal(token, epoch, url) {
      if (world.auth("openExternal", token, epoch)) {
        world.actions.openExternal.push({ token, epoch, url });
      }
    },
    _openSettings(token, epoch, stateJson) {
      if (world.auth("openSettings", token, epoch)) {
        world.actions.openSettings.push({ token, epoch, stateJson });
      }
    },
    _saveImage(token, epoch, data, name) {
      if (!world.auth("saveImage", token, epoch)) return false;
      world.actions.saveImage.push({ token, epoch, data, name });
      return true;
    },
    setTheme(dark) { world.tokenlessCalls.push({ method: "setTheme", dark }); },
    setLanguage(lang) { world.tokenlessCalls.push({ method: "setLanguage", lang }); },
    openExternal(url) { world.tokenlessCalls.push({ method: "openExternal", url }); },
    openSettings(s) { world.tokenlessCalls.push({ method: "openSettings", s }); },
    saveImage(d, n) {
      world.tokenlessCalls.push({ method: "saveImage", d, n });
      return false;
    },
  };
}

function makeDoc(world, origin, path, withRaw = true) {
  const sandbox = { location: { origin, href: origin + path }, console };
  sandbox.window = sandbox;
  if (withRaw) sandbox.GitgitAndroid = makeRaw(world);
  const ctx = vm.createContext(sandbox);
  return { sandbox, ctx };
}

function run(ctx, script) {
  try {
    return { value: vm.runInContext(script, ctx, { timeout: 1000 }) };
  } catch (e) {
    return { error: e };
  }
}

function callFive(facade) {
  facade.setTheme(true);
  facade.setLanguage("zh");
  facade.openExternal("https://example.invalid/login/device");
  facade.openSettings(JSON.stringify({ view: "settings" }));
  return facade.saveImage("data:image/png;base64,AAAA", "poster.png");
}

function assertActionCounts(world, expected, label) {
  for (const key of Object.keys(world.actions)) {
    eq(world.actions[key].length, expected, label + ": " + key + " action count");
  }
}

function assertFiveArgs(world, token, epoch, label) {
  const t = world.actions.setTheme.at(-1);
  eq(t && t.token, token, label + ": setTheme token");
  eq(t && t.epoch, epoch, label + ": setTheme epoch");
  eq(t && t.dark, true, label + ": setTheme arg");
  const l = world.actions.setLanguage.at(-1);
  eq(l && l.token, token, label + ": setLanguage token");
  eq(l && l.lang, "zh", label + ": setLanguage arg");
  const ex = world.actions.openExternal.at(-1);
  eq(ex && ex.token, token, label + ": openExternal token");
  eq(ex && ex.url, "https://example.invalid/login/device", label + ": openExternal arg");
  const os = world.actions.openSettings.at(-1);
  eq(os && os.token, token, label + ": openSettings token");
  eq(os && os.stateJson, JSON.stringify({ view: "settings" }), label + ": openSettings arg");
  const si = world.actions.saveImage.at(-1);
  eq(si && si.token, token, label + ": saveImage token");
  eq(si && si.name, "poster.png", label + ": saveImage arg");
}

const scriptA = actualScript("tok-A", 10);
const scriptA2 = actualScript("tok-A2", 11);
const scriptB = actualScript("tok-B", 20);
const scriptC = actualScript("tok-C", 30);
for (const [name, script] of [["A", scriptA], ["A2", scriptA2], ["B", scriptB], ["C", scriptC]]) {
  check(typeof script === "string" && script.length > 100,
    "actual generated script " + name + " loaded from production Java");
}

// ---------------------------------------------------------------------------
// 1. Production five bridge calls through the real generated facade.
// ---------------------------------------------------------------------------
const world = createWorld();
setState(world, "tok-A", 10, true);
const doc1 = makeDoc(world, APP_ORIGIN, "/spa", true);
const r1 = run(doc1.ctx, scriptA);
eq(r1.error, undefined, "first install has no JS exception");
eq(r1.value, true, "first install returns true");
const facade1 = doc1.sandbox.GitgitAndroid;
check(facade1 && facade1.__gitgitFacade === true, "first install exposes facade");
eq(doc1.sandbox.__gitgitBridgeReady, true, "bridge ready marker set");
eq(doc1.sandbox.__gitgitBridgeEpoch, 10, "bridge epoch marker set");
check(typeof facade1._openSettings === "undefined", "facade does not expose raw _openSettings");
check(typeof facade1._setTheme === "undefined", "facade does not expose raw _setTheme");
eq(doc1.sandbox.__gitgitBridgeRaw, undefined, "raw bridge object not stored on window");
eq(callFive(facade1), true, "saveImage returns raw boolean true");
assertActionCounts(world, 1, "five-call");
assertFiveArgs(world, "tok-A", 10, "five-call");
eq(world.rejected.length, 0, "five-call: no native rejection");
eq(world.tokenlessCalls.length, 0, "five-call: no tokenless raw call");

// ---------------------------------------------------------------------------
// 2. Repeated onPageFinished injection must not rotate or re-wrap the facade.
// ---------------------------------------------------------------------------
const r2 = run(doc1.ctx, scriptA);
eq(r2.error, undefined, "repeat injection has no JS exception");
eq(r2.value, true, "repeat same script is a harmless no-op");
eq(doc1.sandbox.GitgitAndroid, facade1, "repeat injection keeps same facade object");
eq(doc1.sandbox.__gitgitBridgeEpoch, 10, "repeat injection keeps epoch");
eq(callFive(doc1.sandbox.GitgitAndroid), true, "repeat injection: saveImage still true");
assertActionCounts(world, 2, "repeat-call");
assertFiveArgs(world, "tok-A", 10, "repeat-call");

const r2b = run(doc1.ctx, scriptA2);
eq(r2b.error, undefined, "rotated duplicate script has no JS exception");
eq(r2b.value, false, "rotated duplicate script refuses to replace facade");
eq(doc1.sandbox.GitgitAndroid, facade1, "rotated duplicate keeps original facade object");
eq(doc1.sandbox.__gitgitBridgeEpoch, 10, "rotated duplicate keeps original epoch");
eq(callFive(doc1.sandbox.GitgitAndroid), true, "rotated duplicate: old facade still works");
assertActionCounts(world, 3, "rotated-duplicate-call");
assertFiveArgs(world, "tok-A", 10, "rotated-duplicate-call");
eq(world.rejected.length, 0, "rotated duplicate: no raw TypeError or rejection");

// ---------------------------------------------------------------------------
// 3. Same-origin new page: old token/epoch rejected, new token works.
// ---------------------------------------------------------------------------
setState(world, "tok-B", 20, true);
const doc2 = makeDoc(world, APP_ORIGIN, "/spa-secondary", true);
const r3 = run(doc2.ctx, scriptB);
eq(r3.error, undefined, "same-origin new page install has no exception");
eq(r3.value, true, "same-origin new page install returns true");
const facade2 = doc2.sandbox.GitgitAndroid;
check(facade2 !== facade1, "same-origin new page has a fresh facade object");
// Old document's facade is now stale for the native layer.
eq(callFive(facade1), false, "old doc saveImage rejected after new page");
eq(world.rejected.length, 5, "old doc five calls rejected after new page");
eq(world.actions.setTheme.length, 3, "old doc calls caused no new actions");
eq(callFive(facade2), true, "same-origin new page five calls accepted");
assertActionCounts(world, 4, "new-page-call");
assertFiveArgs(world, "tok-B", 20, "new-page-call");
eq(doc2.sandbox.__gitgitBridgeEpoch, 20, "new page epoch marker 20");

// ---------------------------------------------------------------------------
// 4. Old event arrives late / old install script runs on the new document.
// ---------------------------------------------------------------------------
const r4 = run(doc2.ctx, scriptA);
eq(r4.error, undefined, "late old install script has no JS exception");
eq(r4.value, false, "late old install script refuses on new document");
eq(doc2.sandbox.GitgitAndroid, facade2, "late old install keeps new facade");
eq(doc2.sandbox.__gitgitBridgeEpoch, 20, "late old install keeps new epoch");
eq(callFive(facade2), true, "late old install: new facade still works");
assertActionCounts(world, 5, "late-old-call");
assertFiveArgs(world, "tok-B", 20, "late-old-call");
eq(world.rejected.length, 5, "late old install added no rejection");

// Old PageFinished URL is also ignored by the native decision table (see
// BridgePolicyTest); here verify a late old callback cannot downgrade state.
const lateOldDoc = makeDoc(world, OAUTH_ORIGIN, "/login", true);
const r4b = run(lateOldDoc.ctx, scriptA);
eq(r4b.value, false, "app facade script refuses on OAuth document");
eq(lateOldDoc.sandbox.__gitgitBridgeReady, undefined, "OAuth doc has no bridge ready marker");

// ---------------------------------------------------------------------------
// 5. External link hand-off and return; in-shell external page and return.
// ---------------------------------------------------------------------------
// 5a. Hand-off to system browser does not navigate or invalidate the document.
eq(callFive(facade2), true, "external hand-off return: current facade still works");
assertActionCounts(world, 6, "external-handoff-call");
eq(doc2.sandbox.__gitgitBridgeEpoch, 20, "external hand-off keeps epoch");
eq(doc2.sandbox.GitgitAndroid, facade2, "external hand-off keeps facade");

// 5b. In-shell external page (test fixture) has no app bridge and cannot
//     install one even if the raw interface leaked; returning loads a new doc.
setState(world, null, -1, false);
const extDoc = makeDoc(world, EXTERNAL_ORIGIN, "/bridge-probe", true);
const r5 = run(extDoc.ctx, scriptA);
eq(r5.value, false, "external origin refuses app facade script");
eq(extDoc.sandbox.__gitgitBridgeReady, undefined, "external doc has no facade ready marker");
eq(typeof extDoc.sandbox.GitgitAndroid._openSettings, "function",
  "external doc raw remains raw (not wrapped)");
eq(callFive(facade2), false, "old app facade rejected on external/invalidated state");
eq(world.rejected.length, 10, "external doc old facade five calls rejected");

setState(world, "tok-C", 30, true);
const backDoc = makeDoc(world, APP_ORIGIN, "/spa", true);
const r6 = run(backDoc.ctx, scriptC);
eq(r6.error, undefined, "external return install has no exception");
eq(r6.value, true, "external return install returns true");
const facade3 = backDoc.sandbox.GitgitAndroid;
eq(callFive(facade1), false, "external return: original old token still rejected");
eq(world.rejected.length, 15, "external return: old token rejection recorded");
eq(callFive(facade3), true, "external return: new facade works");
assertActionCounts(world, 7, "external-return-call");
assertFiveArgs(world, "tok-C", 30, "external-return-call");
// A raw bridge object without the underscore methods is never wrapped.
const noRawDoc = makeDoc(world, APP_ORIGIN, "/spa", false);
const r7 = run(noRawDoc.ctx, scriptC);
eq(r7.value, false, "missing raw interface refuses install");
eq(noRawDoc.sandbox.__gitgitBridgeReady, undefined, "missing raw leaves no ready marker");

// ---------------------------------------------------------------------------
// 6. Device-code cancel/expiry retry: repeated external hand-offs on the same
//    app document keep the polling page's bridge/token intact.
// ---------------------------------------------------------------------------
const retryWorld = createWorld();
setState(retryWorld, "tok-device", 41, true);
const retryDoc = makeDoc(retryWorld, APP_ORIGIN, "/spa", true);
const r8 = run(retryDoc.ctx, actualScript("tok-device", 41));
eq(r8.error, undefined, "device retry: install has no JS exception");
eq(r8.value, true, "device retry: install returns true");
const retryFacade = retryDoc.sandbox.GitgitAndroid;
retryFacade.openExternal("https://github.com/login/device");
retryFacade.openExternal("https://github.com/login/device");
eq(retryWorld.actions.openExternal.length, 2,
  "device retry: both authorization hand-offs delivered");
eq(retryWorld.actions.openExternal[0].token, "tok-device",
  "device retry: first hand-off uses current token");
eq(retryWorld.actions.openExternal[1].token, "tok-device",
  "device retry: second hand-off uses same token");
eq(retryWorld.rejected.length, 0,
  "device retry: no bridge rejection across cancel/expiry retries");
eq(retryDoc.sandbox.__gitgitBridgeEpoch, 41,
  "device retry: polling document epoch unchanged");

// ---------------------------------------------------------------------------
console.log("----");
console.log("BridgeFacadeTest: " + PASS + " passed, " + FAIL + " failed");
process.exit(FAIL === 0 ? 0 : 1);
