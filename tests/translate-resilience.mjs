import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { onRequestPost } from "../site/functions/api/translate.js";

const stored = new Map();
globalThis.caches = { default: {
  match: async key => stored.get(key.url)?.clone(),
  put: async (key, value) => stored.set(key.url, value.clone()),
}};
const request = text => new Request("https://gitgit.songsong.win/api/translate", {
  method: "POST", headers: { "content-type": "application/json", "origin": "https://gitgit.songsong.win" },
  body: JSON.stringify({ text, src: "en", to: "zh-Hans" }),
});
let calls = 0, cancelled = 0;
globalThis.fetch = (url, { signal }) => {
  calls++;
  if (String(url).includes("googleapis")) return Promise.resolve(Response.json([[["翻译完成"]]]));
  return new Promise((_, reject) => signal.addEventListener("abort", () => {
    cancelled++; reject(signal.reason);
  }, { once: true }));
};
const success = await onRequestPost({request: request("A sample phrase")});
assert.equal(success.status, 200);
assert.equal((await success.json()).text, "翻译完成");
assert.equal(calls, 3);
assert.equal(cancelled, 2);
assert.equal((await onRequestPost({request: request("A sample phrase")})).status, 200);
assert.equal(calls, 3, "cache hit does not call providers");
const oldWarn = console.warn, warnings = [];
console.warn = (...args) => warnings.push(args);
try {
  globalThis.fetch = async url => {
    if (String(url).includes("googleapis")) return new Response("", {status: 429});
    if (String(url).includes("microsoft.com")) return new Response("", {status: 403});
    return Response.json({responseData:{translatedText:"invalid output"}});
  };
  const original = "A different sample phrase";
  const failure = await onRequestPost({request: request(original)});
  assert.equal(failure.status, 502);
  assert.deepEqual(await failure.json(), {error:"translate failed"});
  assert.equal(failure.headers.get("cache-control"), "no-store");
  assert.equal(stored.size, 1);
  assert.deepEqual(warnings, [["translate_provider_failure", {
    google:{kind:"http",status:429}, edge:{kind:"auth_http",status:403}, mymemory:{kind:"empty"}
  }]]);
  assert(!JSON.stringify(warnings).includes(original));
} finally { console.warn = oldWarn; }

const source = fs.readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const start = source.indexOf("async function translateChunk("), end = source.indexOf("/* v187", start);
let timer, directCalls = 0;
const context = vm.createContext({
  trSettings: () => ({}),
  serverTranslate: async () => "translated",
  directTranslate: async () => { directCalls++; return "fallback"; },
  setTimeout: callback => { timer = callback; return 1; },
  clearTimeout: () => { timer = null; },
});
vm.runInContext(source.slice(start, end), context);
assert.equal(await context.translateChunk("sample", "en", {code:"zh-Hans"}), "translated");
assert.equal(timer, null, "fast server result cancels scheduled provider requests");
assert.equal(directCalls, 0);
context.serverTranslate = async () => { throw new Error("offline"); };
const fallback = context.translateChunk("sample", "en", {code:"zh-Hans"});
timer();
assert.equal(await fallback, "fallback");
assert.equal(directCalls, 1);
console.log("translation success, cancellation, cache, failure telemetry, and client fallback PASS");
