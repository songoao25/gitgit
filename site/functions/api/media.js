/* GET /api/media?u=<https url> — v227 CN access fallback:
   GitHub image/avatar/raw hosts are unstable on mainland
   networks. Client tries direct first; on error it retries ONCE
   through this same-origin proxy (Cloudflare reachable).
   Allowlisted GitHub hosts only — never an open proxy. */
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

export async function onRequestGet({ request }) {
  const q = strictQuery(request, { u: {} });
  const raw = q?.get("u") || "";
  if (!q || raw.length > 2048) return json({ error: "bad url" }, 400);
  let url;
  try { url = new URL(raw); } catch { return json({ error: "bad url" }, 400); }
  const host = url.hostname.toLowerCase();
  const githubAvatar = host === "github.com" && /^\/[\w-]+\.png$/.test(url.pathname);
  if (url.protocol !== "https:" || url.username || url.password ||
      (url.port && url.port !== "443") || (!HOSTS.has(host) && !githubAvatar))
    return json({ error: "host not allowed" }, 403);
  const retry = chargeIp(request, "light", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  let res;
  try {
    res = await fetch(url.href, {
      headers: { "User-Agent": "gitgit-media-proxy/1.0", Accept: "image/*,video/*,text/plain,*/*;q=0.5" },
      redirect: "follow", signal: ctl.signal,
      cf: { cacheTtlByStatus: { "200-299": 86400, "404": 60, "500-599": 0 } },
    });
  } catch { clearTimeout(timer); return json({ error: "upstream unreachable" }, 502); }
  clearTimeout(timer);
  if (!res.ok || !res.body) return json({ error: "upstream" }, res.status === 404 ? 404 : 502);
  const type = (res.headers.get("content-type") || "").toLowerCase();
  const isText = host === "raw.githubusercontent.com" &&
    (type.startsWith("text/") || type.includes("octet-stream"));
  if (!type.startsWith("image/") && !type.startsWith("video/") && !isText)
    return json({ error: "bad content type" }, 502);
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) return json({ error: "too large" }, 502);
  return new Response(res.body, {
    status: 200,
    headers: {
      "Content-Type": type || "application/octet-stream",
      "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
