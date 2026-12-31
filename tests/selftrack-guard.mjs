/* v418 self-tracking guard (#117): the tracking module must never
   make a network request, and its storage contract (IndexedDB
   gitgit-selftrack, events/daily/prefs, default on, 13-month
   retention) must not silently drift. Static scan only. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const src = readFileSync(new URL("../site/selftrack.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../site/sw.js", import.meta.url), "utf8");

for (const banned of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/,
  /WebSocket/, /EventSource/, /\bimport\s*\(/])
  assert.ok(!banned.test(src), `selftrack.js must not use ${banned}`);

assert.match(src, /gitgit-selftrack/);
for (const store of ["events", "daily", "prefs"])
  assert.ok(src.includes(`"${store}"`), `missing store ${store}`);
assert.match(src, /RETAIN_MONTHS = 13/);
assert.match(src, /v === null \? true/, "default must be on");
assert.ok(!/recordSearch\([^)]/.test(src.replace("function recordSearch() {", "")),
  "search recording takes no query argument");

for (const hook of ["recordView", "recordAction(\"star\"",
  "recordAction(\"fork\"", "recordAction(\"comment\"",
  "recordAction(\"follow\"", "recordSearch()"])
  assert.ok(app.includes(hook), `app.js missing hook ${hook}`);
assert.ok(index.includes("/selftrack.js?v="), "index must load selftrack.js");
assert.ok(sw.includes("/selftrack.js?v="), "sw shell must cache selftrack.js");
const ver = (t) => (t.match(/styles\.css\?v=(\d+)/) || [])[1];
assert.equal(ver(index), ver(sw), "index/sw version must match");
assert.ok(sw.includes(`/selftrack.js?v=${ver(index)}`),
  "selftrack.js version must match shell version");

// Web removal must not touch IndexedDB or even read the old preferences.
const web = {window:{},get indexedDB(){throw Error("web must not touch tracking DB");},
  get localStorage(){throw Error("web must not touch tracking preferences");}};
vm.runInNewContext(src,web);
assert.equal(web.window.GitGitSelfTrack,undefined);
assert.match(app,/const LEGACY_NATIVE_FEATURES = !!window.GitgitAndroid/);
assert.match(app,/LEGACY_NATIVE_FEATURES \? \[\["notifications"/);
assert.match(app,/LEGACY_NATIVE_FEATURES \? \["review", "selftrack"\] : \[\]/);
assert.match(app,/!LEGACY_NATIVE_FEATURES && \(sec === "selftrack" \|\| sec === "review"\)/);
assert.match(app,/async function openNotifications\(push = true\) \{\s*if \(!LEGACY_NATIVE_FEATURES\)/);
assert.match(app,/async function openComments\(it, opts = \{\}\) \{\s*if \(!LEGACY_NATIVE_FEATURES\) return/);
assert.match(app,/async function refreshCommentCounts\(\) \{\s*if \(!LEGACY_NATIVE_FEATURES\) return/);
console.log("selftrack-guard ok; web edition does not initialize tracking");
