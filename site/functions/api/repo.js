/* gitgit /api/repo?full_name=owner/repo — detail layer data.
   Snapshot first, then edge detail cache, then live GitHub + README parse. */
import { json, ghFetch, validFullName } from "../_lib/session.js";
import { parseReadme, cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";
import { edgeGet, edgePut, getSnapshot } from "../_lib/edge-cache.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const full = url.searchParams.get("full_name") || "";
  if (!validFullName(full)) return json({ error: "bad full_name" }, 400);

  const cached = await edgeGet(`detail:v2:${full}`);
  if (cached) return json({ source: "cache", item: cached });
  const snap = await getSnapshot(env);
  if (snap) {
    const hit = (snap.items || []).find((i) => i.full_name === full);
    if (hit && hit.enriched_at && hit.deploy !== undefined) return json({ source: "snapshot", generated_at: snap.generated_at, item: hit });
  }

  try {
    const res = await ghFetch(null, `/repos/${full}`);
    if (!res.ok) return json({ error: `github ${res.status}` }, 502);
    const item = normalizeRepo(await res.json());
    const readme = await fetch(
      `https://raw.githubusercontent.com/${full}/${item.default_branch}/README.md`,
      { headers: { "User-Agent": "gitgit (gitgit.songsong.win)" } }
    );
    if (readme.ok) {
      const mdText = await readme.text();
      const parsed = parseReadme(mdText.slice(0, 300000), full, item.default_branch);
      item.hook = parsed.hook || cleanDescription(item.description);
      item.summary = parsed.summary;
      item.media = parsed.media;
      item.install = parsed.install;
      const md = mdText;
      const deploy = [];
      const deployRe = /https:\/\/(?:deploy\.workers\.cloudflare\.com|vercel\.com\/new|app\.netlify\.com\/start)[^\s)"'<>]*/g;
      for (const m of md.matchAll(deployRe)) {
        const label = m[0].includes("cloudflare") ? "Deploy to Cloudflare"
          : m[0].includes("vercel") ? "Deploy to Vercel" : "Deploy to Netlify";
        if (!deploy.some((d) => d.label === label)) deploy.push({ label, url: m[0] });
      }
      item.deploy = deploy;
    } else {
      item.hook = cleanDescription(item.description);
    }
    item.enriched_at = new Date().toISOString();
    item.score = scoreRepo(item);
    item.channels = channelTags(item);
    await edgePut(`detail:v2:${full}`, item, 21600);
    return json({ source: "github-live", item });
  } catch (e) {
    return json({ error: "fetch failed" }, 502);
  }
}
