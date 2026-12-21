/* gitgit /api/feed — GitHub Search API proxy with edge cache + seed fallback.
   No token anywhere: unauthenticated search, protected by ~1h Cache API caching. */

const DAY = 86400000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);

const QUERIES = {
  hot: () => `stars:>300 pushed:>${iso(21)} created:>${iso(730)}`,
  new: () => `created:>${iso(14)} stars:>10`,
  python: () => `language:Python stars:>200 pushed:>${iso(60)}`,
  typescript: () => `language:TypeScript stars:>200 pushed:>${iso(60)}`,
  rust: () => `language:Rust stars:>200 pushed:>${iso(60)}`,
  go: () => `language:Go stars:>200 pushed:>${iso(60)}`,
};

const SEED = [
  ["facebook/react", "The library for web and native user interfaces.", 228000, 46000, "JavaScript", ["react", "ui", "frontend"]],
  ["microsoft/vscode", "Visual Studio Code", 164000, 29000, "TypeScript", ["editor", "typescript"]],
  ["ollama/ollama", "Get up and running with large language models.", 130000, 10000, "Go", ["llm", "ai"]],
  ["langchain-ai/langchain", "Build context-aware reasoning applications.", 96000, 15000, "Python", ["llm", "agents"]],
  ["rust-lang/rust", "Empowering everyone to build reliable and efficient software.", 97000, 12000, "Rust", ["rust", "compiler"]],
  ["tailwindlabs/tailwindcss", "A utility-first CSS framework for rapid UI development.", 84000, 4200, "TypeScript", ["css", "framework"]],
  ["openai/whisper", "Robust Speech Recognition via Large-Scale Weak Supervision", 72000, 9000, "Python", ["speech", "ai"]],
  ["vercel/next.js", "The React Framework for the Web", 128000, 27000, "JavaScript", ["react", "framework"]],
].map(([full, description, stars, forks, language, topics]) => {
  const [owner, name] = full.split("/");
  return {
    full_name: full, name, owner,
    avatar: `https://github.com/${owner}.png?size=80`,
    description, stars, forks, language, topics,
    url: `https://github.com/${full}`,
  };
});

/* deterministic daily shuffle so the feed feels fresh but pages stay stable */
function seededShuffle(arr, seedStr) {
  let h = 2166136261;
  for (const c of seedStr) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const channel = QUERIES[url.searchParams.get("channel")] ? url.searchParams.get("channel") : "hot";
  const page = Math.min(Math.max(parseInt(url.searchParams.get("page") || "1", 10) || 1, 1), 10);

  const cache = caches.default;
  const cacheKey = new Request(`https://gitgit.cache/feed/${channel}/${page}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let items = null;
  try {
    const q = encodeURIComponent(QUERIES[channel]());
    const gh = await fetch(
      `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=20&page=${page}`,
      { headers: { Accept: "application/vnd.github+json", "User-Agent": "gitgit (gitgit.songsong.win)" } }
    );
    if (gh.ok) {
      const data = await gh.json();
      items = (data.items || []).map((r) => ({
        full_name: r.full_name,
        name: r.name,
        owner: r.owner.login,
        avatar: r.owner.avatar_url,
        description: r.description,
        stars: r.stargazers_count,
        forks: r.forks_count,
        language: r.language,
        topics: r.topics || [],
        url: r.html_url,
      }));
    }
  } catch { /* fall through to seed */ }

  const source = items && items.length ? "github" : "seed";
  if (source === "seed") items = page === 1 ? SEED : [];
  else items = seededShuffle(items, `${channel}:${page}:${iso(0)}`);

  const res = new Response(JSON.stringify({ channel, page, source, items }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": source === "github" ? "public, max-age=3600" : "public, max-age=60",
    },
  });
  if (source === "github") await cache.put(cacheKey, res.clone());
  return res;
}
