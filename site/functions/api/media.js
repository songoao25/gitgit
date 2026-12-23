/* GET /api/media?u=<https url> — v227 CN access fallback:
   GitHub image/avatar/raw hosts are unstable on mainland
   networks. Client tries direct first; on error it retries ONCE
   through this same-origin proxy (Cloudflare reachable).
   Allowlisted GitHub hosts only — never an open proxy.
   v257 security system: redirects re-validated per hop, SVG/HTML
   can never execute on our origin (CSP sandbox + text forced
   plain), private signed images never enter public cache, and
   the byte cap is enforced on the stream, not just the header. */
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

function allowed(url) {
  const host = url.hostname.toLowerCase();
  const githubAvatar = host === "github.com" && /^\/[\w-]+\.png$/.test(url.pathname);
  return url.protocol === "https:" && !url.username && !url.password &&
    (!url.port || url.port === "443") && (HOSTS.has(host) || githubAvatar);
}

export async function onRequestGet({ request }) {
  const q = strictQuery(request, { u: {} });
  const raw = q?.get("u") || "";
  if (!q || raw.length > 2048) return json({ error: "bad url" }, 400);
  let url;
  try { url = new URL(raw); } catch { return json({ error: "bad url" }, 400); }
  if (!allowed(url)) return json({ error: "host not allowed" }, 403);
  const retry = chargeIp(request, "media", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  let res, hops = 0, privateHost = url.hostname.includes("private-user-images");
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
  } catch { clearTimeout(timer); return json({ error: "upstream unreachable" }, 502); }
  if (!res.ok || !res.body) { clearTimeout(timer); return json({ error: "upstream" }, res.status === 404 ? 404 : 502); }
  const type = (res.headers.get("content-type") || "").toLowerCase();
  const host = url.hostname.toLowerCase();
  const isText = host === "raw.githubusercontent.com" &&
    (type.startsWith("text/") || type.includes("octet-stream"));
  if (!type.startsWith("image/") && !type.startsWith("video/") && !isText) {
    clearTimeout(timer); return json({ error: "bad content type" }, 502);
  }
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) { clearTimeout(timer); return json({ error: "too large" }, 502); }
  /* Stream cap: chunked bodies without content-length are counted
     and truncated at MAX_BYTES; timer covers the whole body. */
  let seen = 0;
  const capped = res.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > MAX_BYTES) { controller.terminate(); ctl.abort(); return; }
      controller.enqueue(chunk);
    },
  }));
  const outType = isText ? "text/plain; charset=utf-8" : (type || "application/octet-stream");
  return new Response(capped, {
    status: 200,
    headers: {
      "Content-Type": outType,
      "Cache-Control": privateHost ? "private, no-store"
        : "public, max-age=86400, s-maxage=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": type.includes("svg") || isText ? "inline" : "inline",
    },
  });
}
