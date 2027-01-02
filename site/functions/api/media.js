/* GET /api/media?u=<https url> — v227 CN access fallback:
   GitHub image/avatar/raw hosts are unstable on mainland
   networks. Client tries direct first; on error it retries ONCE
   through this same-origin proxy (Cloudflare reachable).
   Allowlisted GitHub hosts only — never an open proxy.
   v257 security system: redirects re-validated per hop, SVG/HTML
   can never execute on our origin (CSP sandbox + text forced
   plain), private signed images never enter public cache, and
   the byte cap is enforced on the stream, not just the header.
   v459 timeout degradation: an upstream hang/5xx used to surface
   as a 502/504 storm (121 in 5 min, 2027-01-02 patrol) and a
   broken-image flash. Image-like requests now degrade to a
   transparent 1x1 placeholder (the client's tiny-image gate and
   avatar-initial fallbacks already handle it) with a 60s cache so
   a sick upstream is not hammered; a previously cached public
   copy wins over the placeholder. Text (README) requests keep
   the honest 502 so the client's mirror race still runs — a
   placeholder must never win that race as "README text". */
import { json, strictQuery, chargeIp, rateLimitedResponse } from "../_lib/session.js";

const HOSTS = new Set([
  "avatars.githubusercontent.com",
  "raw.githubusercontent.com",
  "user-attachments.githubusercontent.com",
  "private-user-images.githubusercontent.com",
  "opengraph.githubassets.com",
  "camo.githubusercontent.com",
]);
const MAX_BYTES = 12 * 1024 * 1024;
const HEADER_TIMEOUT_MS = 7000; /* client raw-proxy budget is 9s */
const BODY_IDLE_MS = 8000;
/* 1x1 transparent PNG */
const PLACEHOLDER = Uint8Array.from(atob(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0));

function allowed(url) {
  const host = url.hostname.toLowerCase();
  const githubAvatar = host === "github.com" && /^\/[\w-]+\.png$/.test(url.pathname);
  return url.protocol === "https:" && !url.username && !url.password &&
    (!url.port || url.port === "443") && (HOSTS.has(host) || githubAvatar);
}
function imageLike(url) {
  if (url.hostname.toLowerCase() !== "raw.githubusercontent.com") return true;
  return /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico|mp4|webm|mov)$/i.test(url.pathname);
}
async function cacheKeyFor(raw) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return new Request(`https://gitgit.songsong.win/api/media-cache/${hash}`);
}
function placeholder(privateHost) {
  return new Response(PLACEHOLDER, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      /* short cache: ride out the outage, retry upstream in a
         minute; never the immutable day a real image gets */
      "Cache-Control": privateHost ? "private, no-store"
        : "public, max-age=60, s-maxage=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-GitGit-Degraded": "placeholder",
    },
  });
}

export async function onRequestGet({ request, waitUntil }) {
  const q = strictQuery(request, { u: {} });
  const raw = q?.get("u") || "";
  if (!q || raw.length > 2048) return json({ error: "bad url" }, 400);
  let url;
  try { url = new URL(raw); } catch { return json({ error: "bad url" }, 400); }
  if (!allowed(url)) return json({ error: "host not allowed" }, 403);
  const retry = chargeIp(request, "media", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const origUrl = url;
  let privateHost = url.hostname.includes("private-user-images");
  /* stale public copy beats placeholder; private never cached */
  const degrade = async () => {
    if (!imageLike(origUrl)) return json({ error: "upstream unreachable" }, 502);
    if (!privateHost && typeof caches !== "undefined") {
      const hit = await caches.default.match(await cacheKeyFor(raw)).catch(() => null);
      if (hit) {
        const stale = new Response(hit.body, hit);
        stale.headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
        stale.headers.set("X-GitGit-Degraded", "stale-cache");
        return stale;
      }
    }
    return placeholder(privateHost);
  };
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), HEADER_TIMEOUT_MS);
  let res, hops = 0;
  try {
    for (;;) {
      res = await fetch(url.href, {
        headers: { "User-Agent": "gitgit-media-proxy/1.0", Accept: "image/*,video/*,text/plain,*/*;q=0.5" },
        redirect: "manual", signal: ctl.signal,
        cf: { cacheTtlByStatus: { "200-299": 86400, "404": 60, "500-599": 0 } },
      });
      if (res.status < 300 || res.status >= 400) break;
      const loc = res.headers.get("location");
      if (!loc || ++hops > 3) { clearTimeout(timer); return json({ error: "bad redirect" }, 502); }
      try { url = new URL(loc, url); } catch { clearTimeout(timer); return json({ error: "bad redirect" }, 502); }
      if (!allowed(url)) { clearTimeout(timer); return json({ error: "redirect host not allowed" }, 502); }
      if (url.hostname.includes("private-user-images")) privateHost = true;
    }
  } catch { clearTimeout(timer); return degrade(); }
  if (!res.ok || !res.body) {
    clearTimeout(timer);
    if (res.status === 404) return json({ error: "upstream" }, 404);
    return degrade();
  }
  const type = (res.headers.get("content-type") || "").toLowerCase();
  const host = url.hostname.toLowerCase();
  const isText = host === "raw.githubusercontent.com" &&
    (type.startsWith("text/") || type.includes("octet-stream"));
  if (!type.startsWith("image/") && !type.startsWith("video/") && !isText) {
    clearTimeout(timer); return json({ error: "bad content type" }, 502);
  }
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) { clearTimeout(timer); return json({ error: "too large" }, 502); }
  /* Stream cap + idle timeout: chunked bodies without
     content-length are counted and truncated at MAX_BYTES; a body
     that stalls mid-stream aborts instead of hanging the client
     (the old fixed 12s timer also killed slow-but-healthy large
     bodies and was never cleared on the success path). */
  let seen = 0;
  const armIdle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(), BODY_IDLE_MS);
  };
  armIdle();
  const capped = res.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      armIdle();
      seen += chunk.byteLength;
      if (seen > MAX_BYTES) { controller.terminate(); ctl.abort(); return; }
      controller.enqueue(chunk);
    },
    flush() { clearTimeout(timer); },
  }));
  const outType = isText ? "text/plain; charset=utf-8" : (type || "application/octet-stream");
  const out = new Response(capped, {
    status: 200,
    headers: {
      "Content-Type": outType,
      "Cache-Control": privateHost ? "private, no-store"
        : "public, max-age=86400, s-maxage=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
    },
  });
  /* keep a public copy for stale-on-outage; stored copy outlives
     the served immutable day so degrade() can still find it */
  if (!privateHost && imageLike(origUrl) && typeof caches !== "undefined" && waitUntil) {
    const stored = new Response(out.clone().body, out);
    stored.headers.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
    waitUntil(cacheKeyFor(raw).then((k) => caches.default.put(k, stored)).catch(() => {}));
  }
  return out;
}
