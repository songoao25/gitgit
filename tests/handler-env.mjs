/* #37 handler env regression: fresh/translate destructure env and
   must not ReferenceError on any APP_ENV. Network is stubbed. */
import assert from "node:assert";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response(JSON.stringify({ items: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
const { onRequestGet } = await import("../site/functions/api/fresh.js");
const { onRequestPost } = await import("../site/functions/api/translate.js");
let n = 0;
for (const env of [{ APP_ENV: "production" }, { APP_ENV: "preview" }, { APP_ENV: "bogus" }, {}]) {
  const req = new Request("https://gitgit.songsong.win/api/fresh", { headers: { origin: "https://gitgit.songsong.win" } });
  const res = await onRequestGet({ request: req, env, waitUntil: () => {} });
  assert.ok(res.status < 500, `fresh ${JSON.stringify(env)} -> ${res.status}`);
  console.log(`PASS fresh handler env=${env.APP_ENV || "unset"} status=${res.status}`); n++;
  const treq = new Request("https://gitgit.songsong.win/api/translate", { method: "POST", headers: { origin: "https://gitgit.songsong.win", "Content-Type": "application/json" }, body: JSON.stringify({ text: "hello world", src: "en", to: "zh-CN" }) });
  const tres = await onRequestPost({ request: treq, env });
  assert.ok(tres.status !== 500, `translate ${JSON.stringify(env)} -> ${tres.status}`);
  console.log(`PASS translate handler env=${env.APP_ENV || "unset"} status=${tres.status}`); n++;
}
globalThis.fetch = realFetch;
console.log(`handler-env: ${n}/${n} PASS`);
