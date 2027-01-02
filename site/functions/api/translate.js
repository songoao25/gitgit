/* POST /api/translate {text, src, to} — v234 same-origin translation
   proxy. Root cause of English detail summaries on real devices:
   browsers direct-connecting Edge/Google/MyMemory fail on mainland
   networks (googleapis unreachable, Edge auth, MyMemory per-IP quota
   exhausted). Same-origin via Cloudflare is reachable wherever the
   site itself loads; results edge-cached by content hash so each
   public hook/summary is translated once for everyone. Public text
   only, length-capped, rate-limited, sensitive gate same as search. */
import { json, readJsonBody, sameOrigin, chargeIp, rateLimitedResponse } from "../_lib/session.js";
import { sensitiveQueryHit } from "../_lib/sensitive.js";

const LANGS = new Set(["zh-CN", "zh-Hans", "en", "ja", "ko", "es", "fr", "de", "ru"]);
let edgeToken = null, edgeTokenAt = 0;

async function googleTr(text, src, to) {
  const r = await fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${src}&tl=${to}&dt=t&q=${encodeURIComponent(text)}`,
    { signal: AbortSignal.timeout(4500) }); /* v305 */
  if (!r.ok) throw new Error("google http");
  const out = ((await r.json())?.[0] || []).map((s) => s?.[0] || "").join("");
  if (!out) throw new Error("google empty");
  return out;
}
async function edgeTr(text, src, to) {
  if (!edgeToken || Date.now() - edgeTokenAt > 480000) {
    const a = await fetch("https://edge.microsoft.com/translate/auth",
      { signal: AbortSignal.timeout(3500) }); /* v305 */
    if (a.ok) { edgeToken = (await a.text()).trim(); edgeTokenAt = Date.now(); }
  }
  if (!edgeToken) throw new Error("edge auth");
  const r = await fetch(
    `https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&from=${src}&to=${to === "zh-CN" ? "zh-Hans" : to}`,
    { method: "POST", signal: AbortSignal.timeout(4500), /* v305 */
      headers: { Authorization: "Bearer " + edgeToken, "Content-Type": "application/json" },
      body: JSON.stringify([{ Text: text }]) });
  if (!r.ok) { if (r.status === 401 || r.status === 403) edgeToken = null; throw new Error("edge http"); }
  const out = (await r.json())?.[0]?.translations?.[0]?.text;
  if (!out) throw new Error("edge empty");
  return out;
}
async function myMemoryTr(text, src, to) {
  const r = await fetch(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(src + "|" + to)}`,
    { signal: AbortSignal.timeout(4500) }); /* v305 */
  if (!r.ok) throw new Error("mymemory http");
  const out = (await r.json())?.responseData?.translatedText;
  if (!out || /QUERY LENGTH LIMIT|INVALID|NO QUERY|MYMEMORY WARNING/i.test(out))
    throw new Error("mymemory empty");
  return out;
}

export async function onRequestPost({ request }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const body = await readJsonBody(request, 8192);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const src = typeof body?.src === "string" ? body.src : "";
  const to = typeof body?.to === "string" ? body.to : "";
  if (!text || text.length > 2000 || !LANGS.has(src) || !LANGS.has(to) || src === to)
    return json({ error: "bad request" }, 400);
  if (sensitiveQueryHit(text)) return json({ error: "unavailable" }, 400);
  /* edge cache: same public text translated once, shared by all */
  const hashBuf = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(`${src}|${to}|${text}`));
  const hash = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const cacheKey = new Request(`https://gitgit.songsong.win/api/translate/${hash}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey).catch(() => null);
  if (hit) return hit;
  const retry = chargeIp(request, "light", 2);
  if (retry !== null) return rateLimitedResponse(retry);
  /* v241 English-card root fix: engines race in parallel and the
     whole round retries once; a result in the wrong script is a
     failure, never a "translation" that leaves the card English.
     Sequential single-shot used to 502 on transient engine errors
     (measured live: dokploy hook). */
  const valid = (s) => {
    if (!s || s.trim() === text) return false;
    if (to.startsWith("zh")) return /[\u4e00-\u9fff]/.test(s);
    if (to === "en") return !/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s);
    return true;
  };
  const attempt = async (fn) => {
    const out = await fn(text, src, to);
    if (!valid(out)) throw new Error("wrong script");
    return out;
  };
  /* v305 half-stuck root fix: was 2 serial rounds of
     (google/edge 8s -> mymemory 8s) = up to 32s server-side,
     past the client timeout, so summaries sat half-translated.
     All three engines race in parallel, each capped 4.5s;
     worst case ~4.5s, client retry covers transient loss. */
  let out = null;
  try {
    /* v459 whole-race deadline: the Edge leg is auth+translate
       serial (3.5s+4.5s), so a slow Edge alone could outlast the
       client's 6.5s budget even with the other engines dead. */
    let deadlineTimer;
    try {
      out = await Promise.race([
        Promise.any([attempt(googleTr), attempt(edgeTr), attempt(myMemoryTr)]),
        new Promise((_, reject) => {
          deadlineTimer = setTimeout(() => reject(new Error("deadline")), 5500);
        }),
      ]);
    } finally { clearTimeout(deadlineTimer); }
  } catch { /* all engines failed or deadline hit */ }
  /* v459 degradation: return the original text, never a bare 502
     that blanks the card. degraded:true is load-bearing — the
     client must not cache the original as a translation, and it
     still lets its hedged direct engines try. Never edge-cached:
     a cached original would poison every later reader. */
  if (!out) return json(
    { text, degraded: true, fallback: "original" }, 200,
    { "Cache-Control": "no-store", "X-GitGit-Degraded": "original" });
  const res = json({ text: out }, 200,
    { "Cache-Control": "public, max-age=86400, s-maxage=604800" });
  await cache.put(cacheKey, res.clone()).catch(() => {});
  return res;
}
