/* gitgit shared enrichment: README -> hook sentence, demo media, install
   command, summary; repo scoring; channel tagging. Used by the gitgit-feed
   Worker (snapshot builder) and copied to Pages Functions for /api/repo. */

const BAD_MEDIA = /(shields\.io|badge|codecov|travis|circleci|appveyor|sponsor|opencollective|star-history|contrib|avatar|favicon|\.svg(\?|$)|actions\/workflows|wakatime|hits\.|visitor|profile-counter|readme-typing|skillicons|devicon)/i;

function resolveMedia(url, fullName, branch) {
  if (!url) return null;
  url = url.trim().replace(/^<|>$/g, "").split(/\s+/)[0];
  if (!url || url.startsWith("data:")) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return "https:" + url;
  // relative to repo root README
  const clean = url.replace(/^\.\//, "").replace(/^\//, "");
  const parts = [];
  for (const p of clean.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return `https://raw.githubusercontent.com/${fullName}/${branch || "main"}/${parts.join("/")}`;
}

export function extractMedia(md, fullName, branch) {
  const candidates = [];
  const mdImg = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = mdImg.exec(md)) && candidates.length < 24) candidates.push(m[1]);
  const htmlImg = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((m = htmlImg.exec(md)) && candidates.length < 32) {
    const tag = m[0];
    const w = tag.match(/width=["']?(\d+)/i);
    if (w && parseInt(w[1], 10) < 240) continue; // logo / avatar sized
    candidates.push(m[1]);
  }
  const good = [];
  for (const c of candidates) {
    const u = resolveMedia(c, fullName, branch);
    if (!u || BAD_MEDIA.test(u)) continue;
    if (!/\.(gif|png|jpe?g|webp|avif)(\?|$)/i.test(u) && !/user-attachments|githubusercontent/i.test(u)) continue;
    good.push(u);
  }
  if (!good.length) return null;
  const gif = good.find((u) => /\.gif(\?|$)/i.test(u));
  return gif || good[0];
}

const ENT_MAP = { nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", bull: "•", middot: "·",
  rarr: "→", larr: "←", hellip: "…", mdash: "—", ndash: "–", copy: "©", reg: "®",
  trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷", check: "✓", cross: "✗",
  star: "★", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»" };
function decodeEnt(t) {
  let s = String(t || "");
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
      .replace(/&([a-z]+);/gi, (m, n) => ENT_MAP[n.toLowerCase()] ?? m);
    if (next === s) break;
    s = next;
  }
  return s;
}
function cleanInline(s) {
  return decodeEnt(s)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_`~>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const LICENSE_RE = /(SPDX-License-Identifier|Licensed under the|Apache License|MIT License|GNU (General|Affero|Lesser) Public License|Permission is hereby granted|Copyright \(c\)|All rights reserved|Redistribution and use)/i;
export function extractParagraphs(md) {
  md = md.replace(/<!--[\s\S]*?-->/g, "\n\n");
  const noCode = md.replace(/```[\s\S]*?```/g, "\n\n").replace(/~~~[\s\S]*?~~~/g, "\n\n");
  const paras = [];
  for (const raw of noCode.split(/\n\s*\n/)) {
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every((l) => l.startsWith("#") || l.startsWith("|") || l.startsWith("---") || l.startsWith("[!"))) continue;
    if (lines[0].startsWith("#")) lines.shift();
    const text = cleanInline(lines.join(" "));
    if (text.length < 40) continue;
    if (LICENSE_RE.test(text)) continue; // license/comment headers never shown
    if (/^(table of contents|contents|license|contributing|installation|usage|features|about|overview|screenshot|demo)$/i.test(text)) continue;
    if ((text.match(/https?:\/\//g) || []).length > 2) continue;
    if ((text.match(/[·|•]/g) || []).length >= 4) continue; // nav / language-switcher rows
    if ((text.match(/[\u{1F1E6}-\u{1F1FF}]/gu) || []).length >= 4) continue; // flag-emoji language rows
    paras.push(text);
    if (paras.length >= 4) break;
  }
  return paras;
}

function truncateSentence(s, max) {
  if (!s) return null;
  s = s.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("。"), cut.lastIndexOf("! "), cut.lastIndexOf("！"));
  if (end > 50) return cut.slice(0, end + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp > 50 ? cut.slice(0, sp) : cut).trim() + "…";
}

const INSTALL_RE = /^(npm|pnpm|yarn|bun|deno|pip|pipx|uv|poetry|brew|cargo|go|docker|podman|git|curl|wget|gem|composer|apt|apt-get|pacman|nix|helm|kubectl|npx|bunx|uvx|rye|conda|mamba|dotnet|mvn|gradle)\b/i;

export function extractInstall(md) {
  const blocks = [...md.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  let fallback = null;
  for (const block of blocks) {
    for (let line of block.split("\n")) {
      line = line.trim().replace(/^\$\s*/, "");
      if (!line || line.startsWith("#") || line.length > 140) continue;
      if (INSTALL_RE.test(line) || /^(curl|wget)\b/i.test(line)) {
        if (/\b(install|add|clone|run|get|create|init|up|pull)\b/i.test(line)) return line;
        if (!fallback) fallback = line;
      }
    }
  }
  return fallback;
}

export function parseReadme(md, fullName, branch) {
  if (!md) return { hook: null, summary: null, media: null, install: null };
  const paras = extractParagraphs(md);
  return {
    hook: truncateSentence(paras[0] || null, 112),
    summary: paras.slice(0, 3).map((p) => truncateSentence(p, 420)).filter(Boolean).join("\n\n") || null,
    media: extractMedia(md, fullName, branch),
    install: extractInstall(md),
  };
}

export function cleanDescription(desc) {
  if (!desc) return null;
  const s = cleanInline(desc);
  return s.length >= 12 ? truncateSentence(s, 150) : (s || null);
}

export function scoreRepo(item, now = Date.now()) {
  const ageDays = Math.max(1, (now - Date.parse(item.created_at || now)) / 86400000);
  const pushedDays = Math.max(0, (now - Date.parse(item.pushed_at || now)) / 86400000);
  const velocity = item.stars / ageDays;
  let s = 0;
  s += Math.log10(item.stars + 1) * 18;
  s += Math.min(30, Math.log10(velocity + 1) * 14);
  s += pushedDays < 2 ? 14 : pushedDays < 7 ? 10 : pushedDays < 30 ? 6 : pushedDays < 90 ? 2 : -6;
  s += Math.min(0.3, item.stars ? item.forks / item.stars : 0) * 20;
  if (item.media) s += /\.gif(\?|$)/i.test(item.media) ? 14 : 10;
  if (item.description) s += 5;
  if (item.license) s += 4;
  s += Math.min(5, (item.topics || []).length);
  return Math.round(s * 10) / 10;
}

const AI_TOPICS = new Set(["ai", "llm", "llms", "machine-learning", "deep-learning", "artificial-intelligence", "ai-agent", "ai-agents", "agents", "chatgpt", "openai", "generative-ai", "nlp", "computer-vision", "stable-diffusion", "rag", "mcp", "ollama", "transformers", "neural-network"]);
const SELFHOST_TOPICS = new Set(["self-hosted", "selfhosted", "homelab", "docker", "home-server", "self-hosting", "nas", "media-server"]);
const TOOL_TOPICS = new Set(["developer-tools", "devtools", "cli", "command-line", "terminal", "productivity", "tool", "tools", "devops", "editor", "ide", "git", "automation", "workflow"]);
const FUN_TOPICS = new Set(["game", "games", "gaming", "fun", "creative-coding", "generative-art", "music", "retro", "emulator", "minecraft", "animation", "visualization"]);

export function channelTags(item) {
  const topics = new Set((item.topics || []).map((t) => t.toLowerCase()));
  const tags = new Set(item.channels || []);
  const has = (set) => [...topics].some((t) => set.has(t));
  if (has(AI_TOPICS)) tags.add("ai");
  if (has(SELFHOST_TOPICS)) tags.add("selfhosted");
  if (has(TOOL_TOPICS)) tags.add("tools");
  if (has(FUN_TOPICS)) tags.add("fun");
  const ageDays = (Date.now() - Date.parse(item.created_at || Date.now())) / 86400000;
  if (ageDays <= 30) tags.add("new");
  if (item.language) tags.add(item.language.toLowerCase());
  tags.add("recommend");
  return [...tags];
}

export function normalizeRepo(r, sourceChannel) {
  return {
    full_name: r.full_name,
    name: r.name,
    owner: r.owner?.login || r.full_name.split("/")[0],
    avatar: r.owner?.avatar_url || `https://github.com/${r.full_name.split("/")[0]}.png?size=80`,
    description: r.description || null,
    stars: r.stargazers_count ?? r.stars ?? 0,
    forks: r.forks_count ?? r.forks ?? 0,
    language: r.language || null,
    topics: r.topics || [],
    license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : null,
    created_at: r.created_at || null,
    pushed_at: r.pushed_at || null,
    default_branch: r.default_branch || "main",
    url: r.html_url || `https://github.com/${r.full_name}`,
    channels: sourceChannel ? [sourceChannel] : [],
    hook: null, media: null, install: null, summary: null,
    enriched_at: null, score: 0,
  };
}
