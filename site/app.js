"use strict";
/* gitgit v5 — swipe GitHub like a short-video feed.
   Content cards (hook first), daily snapshot recommendation, real GitHub
   login/star/fork when configured, local prefs otherwise.
   Motion: apple-motion springs only (smooth/snappy/bouncy), sampled in JS. */

const LANG = (navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
const STR = {
  zh: {
    channels: { recommend: "推荐", today: "今日精选", new: "新项目", ai: "AI", selfhosted: "自托管", tools: "开发工具", fun: "好玩的", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "正在为你挑项目…", star: "Star", fork: "Fork", share: "分享", detail: "详情",
    login: "登录", loginSoon: "登录即将开放",
    loginTitle: "用 GitHub 登录",
    loginBody: "登录后，点 Star 就是真 Star 到你的 GitHub 账号，Fork 也是真 Fork，推荐还会按你已 Star 的项目口味来排。我们只申请公开仓库与公开资料权限，不碰你的私有仓库，登录凭证只存在服务端。",
    loginBtn: "用 GitHub 登录", later: "以后再说",
    savedLocal: "已收藏到本地，登录后同步为 GitHub Star",
    starred: "已 Star 到你的 GitHub", unstarred: "已取消 Star", starFail: "Star 没成功，稍后再试",
    forkTitle: (n) => `Fork ${n}？`,
    forkBody: "会把这个仓库 Fork 到你的 GitHub 账号下，随时可以在 GitHub 里删掉。",
    forkBtn: "确认 Fork", cancel: "取消",
    forked: "Fork 成功", forkFail: "Fork 没成功，稍后再试", ownRepo: "这是你自己的仓库",
    copied: "已复制", copy: "复制", install: "安装 / 使用",
    whoFor: "适合谁", openGithub: "去 GitHub 看", notInterested: "不感兴趣，减少同类",
    notInterestedDone: "好，以后少推这类",
    detailLoading: "正在拉详情…", noSummary: "这个仓库没写详细介绍，点下面去 GitHub 看原文。",
    shareCopied: "链接已复制",
    authOk: "登录成功，Star 和 Fork 都是真的了", authErr: "登录没成功，再试一次", authSoon: "GitHub 登录即将开放",
    logout: "退出登录", myStars: "我的 GitHub Star", loggedInAs: (u) => `已登录 @${u}`,
    aboutWhat: "gitgit 把 GitHub 做成竖刷信息流：一屏一个仓库，先用一句话和演示图告诉你它在干啥，感兴趣再点开详情、Star 或 Fork。",
    aboutHow: "推荐每天自动更新：服务端定时抓取热门、新项目、AI、自托管等频道，读每个仓库的 README 提炼钩子句和演示图，再按热度、活跃度和你的口味排序。",
    disclaimer: "gitgit 是独立项目，与 GitHub, Inc. 及 Git 项目无隶属或背书关系。GitHub 是 GitHub, Inc. 的商标，Git 是 Software Freedom Conservancy 的商标。",
    disclaimerEn: "gitgit is an independent project, not affiliated with or endorsed by GitHub, Inc. or the Git project. GitHub is a trademark of GitHub, Inc.; Git is a trademark of Software Freedom Conservancy.",
    close: "关闭",
    evNew: (d) => `上线 ${d} 天`, evToday: "今天刚上线", evStars: (s) => `${s} star`,
    evForks: (s) => `fork ${s}`, evPushedToday: "今天还在更新", evPushedYday: "昨天还在更新",
    evPushedDays: (d) => `${d} 天前更新`, evVelocity: (v) => `约每天 +${v} star`,
  },
  en: {
    channels: { recommend: "For You", today: "Today", new: "New", ai: "AI", selfhosted: "Self-hosted", tools: "Dev Tools", fun: "Fun", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "Picking projects for you…", star: "Star", fork: "Fork", share: "Share", detail: "Detail",
    login: "Sign in", loginSoon: "Sign-in coming soon",
    loginTitle: "Sign in with GitHub",
    loginBody: "Once signed in, Star really stars to your GitHub account, Fork really forks, and recommendations learn from what you've starred. We only ask for public-repo and public-profile access — never your private repos. Your token stays server-side.",
    loginBtn: "Sign in with GitHub", later: "Later",
    savedLocal: "Saved locally — sign in to sync as a GitHub star",
    starred: "Starred on your GitHub", unstarred: "Star removed", starFail: "Star failed, try again",
    forkTitle: (n) => `Fork ${n}?`,
    forkBody: "This forks the repo to your GitHub account. You can delete it on GitHub anytime.",
    forkBtn: "Fork it", cancel: "Cancel",
    forked: "Forked", forkFail: "Fork failed, try again", ownRepo: "This is your own repo",
    copied: "Copied", copy: "Copy", install: "Install / use",
    whoFor: "Who it's for", openGithub: "Open on GitHub", notInterested: "Not interested — show less like this",
    notInterestedDone: "Got it, less like this",
    detailLoading: "Loading detail…", noSummary: "No README summary here — open it on GitHub.",
    shareCopied: "Link copied",
    authOk: "Signed in — stars and forks are real now", authErr: "Sign-in failed, try again", authSoon: "GitHub sign-in coming soon",
    logout: "Sign out", myStars: "My GitHub stars", loggedInAs: (u) => `Signed in as @${u}`,
    aboutWhat: "gitgit turns GitHub into a vertical feed: one repo per screen, a one-line hook and demo visual first, detail/star/fork when it grabs you.",
    aboutHow: "Recommendations refresh daily: the server regularly pulls hot, new, AI, self-hosted and more channels, reads each README for its hook and demo media, then ranks by heat, activity and your taste.",
    disclaimer: "gitgit is an independent project, not affiliated with or endorsed by GitHub, Inc. or the Git project. GitHub is a trademark of GitHub, Inc.; Git is a trademark of Software Freedom Conservancy.",
    disclaimerEn: "gitgit 是独立项目，与 GitHub, Inc. 及 Git 项目无隶属或背书关系。",
    close: "Close",
    evNew: (d) => `${d}d old`, evToday: "launched today", evStars: (s) => `${s} stars`,
    evForks: (s) => `${s} forks`, evPushedToday: "updated today", evPushedYday: "updated yesterday",
    evPushedDays: (d) => `updated ${d}d ago`, evVelocity: (v) => `~+${v} stars/day`,
  },
};
const T = STR[LANG];
document.documentElement.lang = LANG === "zh" ? "zh-CN" : "en";

const CHANNEL_IDS = ["recommend", "today", "new", "ai", "selfhosted", "tools", "fun", "python", "typescript", "rust", "go"];
const LANG_COLORS = { Python: "#3572A5", TypeScript: "#3178c6", JavaScript: "#f1e05a", Rust: "#dea584", Go: "#00ADD8", Java: "#b07219", "C++": "#f34b7d", C: "#555555", Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516", PHP: "#4F5D95", Shell: "#89e051", Vue: "#41b883", Dart: "#00B4AB", Zig: "#ec915c", Lua: "#000080", Haskell: "#5e5086", Elixir: "#6e4a7e" };

const $ = (s) => document.querySelector(s);
const feedEl = $("#feed");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(n || 0);

/* ---------- apple-motion springs (sampled, WAAPI) ---------- */
const SPRINGS = {
  smooth: { k: 157.9, c: 25.13 },
  snappy: { k: 157.91, c: 21.36 },
  bouncy: { k: 157.91, c: 17.59 },
};
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
function springAnimate(el, from, to, springName, apply) {
  if (reducedMotion) { apply(to); return; }
  const { k, c } = SPRINGS[springName] || SPRINGS.smooth;
  const start = performance.now();
  let x = from, v = 0, last = start;
  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    const steps = Math.max(1, Math.round(dt / 0.004));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -k * (x - to) - c * v;
      v += a * h; x += v * h;
    }
    apply(x);
    if (Math.abs(x - to) > 0.001 || Math.abs(v) > 0.01) requestAnimationFrame(frame);
    else apply(to);
  }
  apply(from);
  requestAnimationFrame(frame);
}

/* ---------- local prefs ---------- */
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("gitgit:" + key)) ?? fallback; } catch { return fallback; } },
  set(key, val) { try { localStorage.setItem("gitgit:" + key, JSON.stringify(val)); } catch { /* private mode */ } },
};
const localSaved = new Set(store.get("saved", []));
const notInterested = new Set(store.get("notInterested", []));
const seen = new Set(store.get("seen", []));
const langPref = store.get("langPref", {});
function persistPrefs() {
  store.set("saved", [...localSaved].slice(-500));
  store.set("notInterested", [...notInterested].slice(-500));
  store.set("seen", [...seen].slice(-800));
  store.set("langPref", langPref);
}

/* ---------- auth state ---------- */
const auth = { configured: false, user: null, starred: new Set() };
async function loadAuth() {
  try {
    const res = await fetch("/api/auth/me");
    const data = await res.json();
    auth.configured = !!data.configured;
    auth.user = data.user || null;
    auth.starred = new Set(data.starred || []);
  } catch { /* anonymous */ }
  renderAuthBtn();
  document.querySelectorAll(".card[data-full]").forEach((card) => refreshStarBtn(card));
}
function renderAuthBtn() {
  const btn = $("#authBtn");
  if (auth.user) {
    btn.innerHTML = `<img src="${esc(auth.user.avatar)}" alt="">`;
    btn.setAttribute("aria-label", T.loggedInAs(auth.user.login));
  } else {
    btn.textContent = T.login;
    btn.setAttribute("aria-label", T.login);
  }
}
function isStarred(full) {
  return auth.user ? auth.starred.has(full) : localSaved.has(full);
}

/* ---------- toast / sheet ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  springAnimate(el, 0, 1, "snappy", (x) => { el.style.opacity = x; });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
const sheetEl = $("#sheet");
const backdropEl = $("#sheetBackdrop");
function openSheet(html) {
  $("#sheetBody").innerHTML = html;
  backdropEl.hidden = false;
  sheetEl.hidden = false;
  sheetEl.scrollTop = 0;
  requestAnimationFrame(() => backdropEl.classList.add("show"));
  springAnimate(sheetEl, 1, 0, "smooth", (x) => { sheetEl.style.transform = `translateY(${x * 105}%)`; });
}
function closeSheet() {
  backdropEl.classList.remove("show");
  springAnimate(sheetEl, 0, 1, "smooth", (x) => {
    sheetEl.style.transform = `translateY(${x * 105}%)`;
    if (x >= 0.999) { sheetEl.hidden = true; backdropEl.hidden = true; }
  });
}
backdropEl.addEventListener("click", closeSheet);

/* ---------- evidence / who-for ---------- */
function evidenceLine(it) {
  const parts = [];
  const now = Date.now();
  if (it.created_at) {
    const age = Math.floor((now - Date.parse(it.created_at)) / 86400000);
    if (age <= 0) parts.push(T.evToday);
    else if (age <= 90) parts.push(T.evNew(age));
    if (age >= 1 && age <= 60 && it.stars / age >= 20) parts.push(T.evVelocity(fmt(Math.round(it.stars / age))));
  }
  parts.push(T.evStars(fmt(it.stars)));
  if (it.pushed_at) {
    const d = Math.floor((now - Date.parse(it.pushed_at)) / 86400000);
    if (d <= 0) parts.push(T.evPushedToday);
    else if (d === 1) parts.push(T.evPushedYday);
    else if (d <= 30) parts.push(T.evPushedDays(d));
  }
  if (parts.length < 3 && it.forks) parts.push(T.evForks(fmt(it.forks)));
  return parts.slice(0, 3).join(" · ");
}
function whoFor(it) {
  const tags = [];
  const topics = new Set((it.topics || []).map((t) => t.toLowerCase()));
  const has = (...xs) => xs.some((x) => topics.has(x));
  if (LANG === "zh") {
    if (has("llm", "ai-agent", "ai-agents", "machine-learning", "ai", "mcp")) tags.push("AI 应用开发");
    if (has("self-hosted", "homelab", "docker")) tags.push("想自己部署的人");
    if (has("cli", "terminal", "command-line")) tags.push("命令行爱好者");
    if (has("game", "games", "emulator")) tags.push("游戏开发");
    if (has("developer-tools", "devtools", "productivity")) tags.push("想提效的开发者");
    if (it.language) tags.push(`${it.language} 开发者`);
    if (!tags.length) tags.push("开源爱好者");
  } else {
    if (has("llm", "ai-agent", "ai-agents", "machine-learning", "ai", "mcp")) tags.push("AI builders");
    if (has("self-hosted", "homelab", "docker")) tags.push("Self-hosters");
    if (has("cli", "terminal", "command-line")) tags.push("CLI lovers");
    if (has("game", "games", "emulator")) tags.push("Game devs");
    if (has("developer-tools", "devtools", "productivity")) tags.push("Developers who like leverage");
    if (it.language) tags.push(`${it.language} developers`);
    if (!tags.length) tags.push("Open-source fans");
  }
  return tags.slice(0, 3);
}

/* ---------- icons ---------- */
const ICONS = {
  star: '<svg viewBox="0 0 24 24" width="25" height="25" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>',
  starOutline: '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>',
  fork: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="5" r="2.4"/><circle cx="18" cy="5" r="2.4"/><circle cx="12" cy="19" r="2.4"/><path d="M6 7.4v3.1a3 3 0 0 0 3 3h.6M18 7.4v3.1a3 3 0 0 1-3 3h-.6M12 13.5v3.1"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0L8 7.5M12 4l4 3.5"/><path d="M5 13v6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6"/></svg>',
  detail: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 6h14M5 12h14M5 18h8"/></svg>',
  heart: '<svg viewBox="0 0 24 24" width="92" height="92" fill="currentColor"><path d="M12 21s-7.5-4.9-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4C15 6.1 16.4 5 18.3 5c3.4 0 5.3 3.6 3.7 6.7C19.5 16.1 12 21 12 21z" transform="scale(0.92) translate(1,0)"/></svg>',
};

/* ---------- cards ---------- */
let channel = "recommend";
let page = 0;
let hasMore = true;
let loadingFeed = false;
const rendered = new Set();
const itemByFull = new Map();

function mediaSrc(it) {
  return it.media || `https://opengraph.githubassets.com/1/${it.full_name}`;
}
function cardHTML(it) {
  const langColor = LANG_COLORS[it.language] || "#2f81f7";
  const topics = (it.topics || []).slice(0, 3).map((t) => `<span class="topic">${esc(t)}</span>`).join("");
  return `
  <div class="card-inner">
    <div class="evidence">${esc(evidenceLine(it))}</div>
    <h2 class="hook" data-act="detail">${esc(it.hook || it.description || it.full_name)}</h2>
    <div class="media" data-act="detail">
      <div class="media-fallback">${esc(it.name)}</div>
      <img alt="" loading="lazy" src="${esc(mediaSrc(it))}">
    </div>
    <div class="meta">
      <img src="${esc(it.avatar)}" alt="" loading="lazy">
      <div class="repo-name"><span class="owner">${esc(it.owner)} /</span> ${esc(it.name)}</div>
    </div>
    <div class="stats">
      <span>★ ${fmt(it.stars)}</span>
      <span>Fork ${fmt(it.forks)}</span>
      ${it.language ? `<span><span class="lang-dot"></span>${esc(it.language)}</span>` : ""}
      ${it.license ? `<span>${esc(it.license)}</span>` : ""}
    </div>
    ${topics ? `<div class="topics">${topics}</div>` : ""}
  </div>
  <div class="rail">
    <button class="rail-btn act-star" aria-label="${T.star}"><span class="circle">${ICONS.starOutline}</span><span class="label">${fmt(it.stars)}</span></button>
    <button class="rail-btn act-fork" aria-label="${T.fork}"><span class="circle">${ICONS.fork}</span><span class="label">${fmt(it.forks)}</span></button>
    <button class="rail-btn act-share" aria-label="${T.share}"><span class="circle">${ICONS.share}</span><span class="label">${T.share}</span></button>
    <button class="rail-btn act-detail" aria-label="${T.detail}"><span class="circle">${ICONS.detail}</span><span class="label">${T.detail}</span></button>
  </div>`;
}
function refreshStarBtn(card) {
  const full = card.dataset.full;
  const btn = card.querySelector(".act-star");
  if (!btn || !full) return;
  const on = isStarred(full);
  btn.classList.toggle("starred", on);
  btn.querySelector(".circle").innerHTML = on ? ICONS.star : ICONS.starOutline;
}
function makeCard(it) {
  const card = document.createElement("section");
  card.className = "card";
  card.dataset.full = it.full_name;
  card.style.setProperty("--lang", LANG_COLORS[it.language] || "#2f81f7");
  card.innerHTML = cardHTML(it);
  const img = card.querySelector(".media img");
  img.addEventListener("load", () => { img.classList.add("loaded"); card.querySelector(".media").classList.add("has-img"); });
  img.addEventListener("error", () => {
    const og = `https://opengraph.githubassets.com/1/${it.full_name}`;
    if (img.src !== og) img.src = og;
    else img.remove();
  });
  refreshStarBtn(card);
  wireCard(card, it);
  observer.observe(card);
  return card;
}
function skeletonCard() {
  const card = document.createElement("section");
  card.className = "card skeleton";
  card.innerHTML = `<div class="card-inner"><div class="sk sk-line"></div><div class="sk sk-hook"></div><div class="sk sk-media"></div><div class="sk sk-line"></div></div>`;
  return card;
}

const observer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const card = e.target;
    const full = card.dataset.full;
    if (full && !seen.has(full)) { seen.add(full); persistPrefs(); }
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const idx = cards.indexOf(card);
    // preload next media
    for (const next of cards.slice(idx + 1, idx + 4)) {
      const img = next.querySelector(".media img");
      if (img && img.loading === "lazy") img.loading = "eager";
    }
    if (idx >= cards.length - 4 && hasMore && !loadingFeed) loadFeed(false);
  }
}, { root: feedEl, threshold: 0.6 });

async function loadFeed(reset) {
  if (loadingFeed) return;
  loadingFeed = true;
  const loadingTimer = setTimeout(() => { if (loadingFeed && !reset) $("#loading").hidden = false; }, 700);
  $("#loadingText").textContent = T.loading;
  if (reset) {
    page = 0; hasMore = true; rendered.clear();
    feedEl.innerHTML = "";
    feedEl.appendChild(skeletonCard());
    feedEl.scrollTop = 0;
  }
  try {
    const res = await fetch(`/api/feed?channel=${channel}&page=${page + 1}`);
    const data = await res.json();
    page = data.page;
    hasMore = !!data.has_more;
    let items = (data.items || []).filter((it) => !rendered.has(it.full_name) && !notInterested.has(it.full_name));
    // local taste: language preference + seen deprioritized, stable otherwise
    items = items.map((it, i) => ({
      it,
      rank: i - (it.language ? (langPref[it.language.toLowerCase()] || 0) * 0.6 : 0) + (seen.has(it.full_name) ? 6 : 0),
    })).sort((a, b) => a.rank - b.rank).map((x) => x.it);
    feedEl.querySelectorAll(".skeleton").forEach((s) => s.remove());
    for (const it of items) {
      rendered.add(it.full_name);
      itemByFull.set(it.full_name, it);
      feedEl.appendChild(makeCard(it));
    }
    if (!feedEl.querySelector(".card[data-full]")) feedEl.appendChild(skeletonCard());
  } catch {
    feedEl.querySelectorAll(".skeleton").forEach((s) => s.remove());
  } finally {
    loadingFeed = false;
    clearTimeout(loadingTimer);
    $("#loading").hidden = true;
  }
}

/* ---------- actions ---------- */
async function toggleStar(it, card) {
  const full = it.full_name;
  if (!auth.user) {
    if (localSaved.has(full)) {
      localSaved.delete(full);
    } else {
      localSaved.add(full);
      if (it.language) langPref[it.language.toLowerCase()] = (langPref[it.language.toLowerCase()] || 0) + 1;
      toast(T.savedLocal);
      openLoginSheet();
    }
    persistPrefs();
    if (card) refreshStarBtn(card);
    return;
  }
  const want = !auth.starred.has(full);
  // optimistic
  if (want) auth.starred.add(full); else auth.starred.delete(full);
  if (card) refreshStarBtn(card);
  try {
    const res = await fetch("/api/star", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: full, starred: want }),
    });
    if (!res.ok) throw new Error("star failed");
    toast(want ? T.starred : T.unstarred);
  } catch {
    if (want) auth.starred.delete(full); else auth.starred.add(full);
    if (card) refreshStarBtn(card);
    toast(T.starFail);
  }
}
function openLoginSheet() {
  openSheet(`
    <h2>${T.loginTitle}</h2>
    <p>${T.loginBody}</p>
    <div class="sheet-actions">
      ${auth.configured
        ? `<a class="btn github" href="/api/auth/login">${T.loginBtn}</a>`
        : `<button class="btn github" disabled>${T.loginSoon}</button>`}
      <button class="btn danger-ghost" id="sheetLater">${T.later}</button>
    </div>`);
  $("#sheetLater").addEventListener("click", closeSheet);
}
function openForkSheet(it) {
  if (!auth.user) { openLoginSheet(); return; }
  openSheet(`
    <h2>${esc(T.forkTitle(it.full_name))}</h2>
    <p>${T.forkBody}</p>
    <div class="sheet-actions">
      <button class="btn primary" id="forkConfirm">${T.forkBtn}</button>
      <button class="btn danger-ghost" id="sheetLater">${T.cancel}</button>
    </div>`);
  $("#sheetLater").addEventListener("click", closeSheet);
  $("#forkConfirm").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    try {
      const res = await fetch("/api/fork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: it.full_name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "fork failed");
      closeSheet();
      toast(T.forked);
      if (data.fork_url) window.open(data.fork_url, "_blank", "noopener");
    } catch (err) {
      toast(err.message === "own_repo" ? T.ownRepo : T.forkFail);
      closeSheet();
    }
  });
}
async function shareRepo(it) {
  const url = `${location.origin}/?repo=${encodeURIComponent(it.full_name)}`;
  const text = `${it.hook || it.description || it.full_name} — gitgit`;
  if (navigator.share) {
    try { await navigator.share({ title: `gitgit · ${it.full_name}`, text, url }); return; } catch { /* cancelled */ }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(T.shareCopied);
  } catch { toast(url); }
}
async function openDetail(it) {
  openSheet(`<h2>${esc(it.hook || it.full_name)}</h2><p>${T.detailLoading}</p>`);
  let detail = it;
  try {
    const res = await fetch(`/api/repo?full_name=${encodeURIComponent(it.full_name)}`);
    const data = await res.json();
    if (data.item) detail = { ...it, ...data.item };
  } catch { /* use card data */ }
  itemByFull.set(detail.full_name, detail);
  const media = detail.media || `https://opengraph.githubassets.com/1/${detail.full_name}`;
  openSheet(`
    <h2>${esc(detail.hook || detail.description || detail.full_name)}</h2>
    <p style="font-weight:700;color:var(--text)">${esc(detail.owner)} / ${esc(detail.name)} · ★ ${fmt(detail.stars)} · Fork ${fmt(detail.forks)}${detail.language ? " · " + esc(detail.language) : ""}${detail.license ? " · " + esc(detail.license) : ""}</p>
    <img class="sheet-media" src="${esc(media)}" alt="" onerror="this.remove()">
    <p>${esc(detail.summary || detail.description || T.noSummary)}</p>
    <p style="margin-bottom:6px;font-weight:700;color:var(--text)">${T.whoFor}</p>
    <div class="who-tags">${whoFor(detail).map((t) => `<span class="topic">${esc(t)}</span>`).join("")}</div>
    ${detail.install ? `
      <p style="margin:14px 0 8px;font-weight:700;color:var(--text)">${T.install}</p>
      <div class="install-row"><code>${esc(detail.install)}</code><button class="copy-btn" id="copyInstall">${T.copy}</button></div>` : ""}
    <div class="sheet-actions">
      <button class="btn primary" id="detailStar">${isStarred(detail.full_name) ? "★ " + T.star : T.star}</button>
      <button class="btn" id="detailFork">${T.fork}</button>
      <a class="btn github" href="${esc(detail.url)}" target="_blank" rel="noopener">${T.openGithub}</a>
      <button class="btn danger-ghost" id="detailNotInterested">${T.notInterested}</button>
    </div>`);
  const card = feedEl.querySelector(`.card[data-full="${CSS.escape(detail.full_name)}"]`);
  $("#detailStar").addEventListener("click", async (e) => {
    await toggleStar(detail, card);
    e.currentTarget.textContent = isStarred(detail.full_name) ? "★ " + T.star : T.star;
  });
  $("#detailFork").addEventListener("click", () => openForkSheet(detail));
  $("#detailNotInterested").addEventListener("click", () => markNotInterested(detail, card));
  const copyBtn = $("#copyInstall");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(detail.install); toast(T.copied); } catch { /* noop */ }
  });
}
function markNotInterested(it, card) {
  notInterested.add(it.full_name);
  if (it.language) langPref[it.language.toLowerCase()] = (langPref[it.language.toLowerCase()] || 0) - 1;
  persistPrefs();
  closeSheet();
  toast(T.notInterestedDone);
  if (card) {
    const next = card.nextElementSibling;
    card.remove();
    if (next) next.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    if (hasMore && !loadingFeed) loadFeed(false);
  }
}
function heartBurst(card, x, y) {
  const el = document.createElement("div");
  el.className = "heart-burst";
  el.innerHTML = ICONS.heart;
  el.style.left = x + "px";
  el.style.top = y + "px";
  card.appendChild(el);
  springAnimate(el, 0, 1, "bouncy", (v) => {
    el.style.transform = `translate(-50%,-50%) scale(${0.4 + v * 0.75}) rotate(${(1 - v) * -8}deg)`;
    el.style.opacity = v < 0.7 ? 1 : 1 - (v - 0.7) / 0.3;
  });
  setTimeout(() => el.remove(), 900);
}
function wireCard(card, it) {
  let lastTap = 0;
  let clickTimer = null;
  let pressTimer = null;
  card.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".rail")) return;
    pressTimer = setTimeout(() => markNotInterested(it, card), 700);
  });
  const cancelPress = () => clearTimeout(pressTimer);
  card.addEventListener("pointerup", cancelPress);
  card.addEventListener("pointermove", cancelPress);
  card.addEventListener("pointercancel", cancelPress);
  card.addEventListener("click", (e) => {
    if (e.target.closest(".rail")) return;
    const now = Date.now();
    if (now - lastTap < 320) {
      clearTimeout(clickTimer);
      lastTap = 0;
      const rect = card.getBoundingClientRect();
      heartBurst(card, e.clientX - rect.left, e.clientY - rect.top);
      if (!isStarred(it.full_name)) toggleStar(it, card);
      return;
    }
    lastTap = now;
    if (e.target.closest('[data-act="detail"]')) {
      clickTimer = setTimeout(() => openDetail(it), 330);
    }
  });
  card.querySelector(".act-star").addEventListener("click", () => toggleStar(it, card));
  card.querySelector(".act-fork").addEventListener("click", () => openForkSheet(it));
  card.querySelector(".act-share").addEventListener("click", () => shareRepo(it));
  card.querySelector(".act-detail").addEventListener("click", () => openDetail(it));
}

/* ---------- top bar ---------- */
function renderChannels() {
  const nav = $("#channels");
  nav.innerHTML = CHANNEL_IDS.map((id) =>
    `<button class="chip${id === channel ? " active" : ""}" data-channel="${id}">${T.channels[id]}</button>`).join("");
  nav.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (chip.dataset.channel === channel) return;
      channel = chip.dataset.channel;
      renderChannels();
      loadFeed(true);
    });
  });
}
$("#authBtn").addEventListener("click", () => {
  if (!auth.user) { openLoginSheet(); return; }
  openSheet(`
    <h2>${esc(T.loggedInAs(auth.user.login))}</h2>
    <p>${T.loginBody}</p>
    <div class="sheet-actions">
      <a class="btn github" href="https://github.com/${esc(auth.user.login)}?tab=stars" target="_blank" rel="noopener">${T.myStars}</a>
      <button class="btn" id="logoutBtn">${T.logout}</button>
      <button class="btn danger-ghost" id="sheetLater">${T.close}</button>
    </div>`);
  $("#sheetLater").addEventListener("click", closeSheet);
  $("#logoutBtn").addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    auth.user = null;
    auth.starred = new Set();
    renderAuthBtn();
    document.querySelectorAll(".card[data-full]").forEach((c) => refreshStarBtn(c));
    closeSheet();
  });
});
$("#aboutBtn").addEventListener("click", () => {
  openSheet(`
    <h2 class="brand" style="font-size:28px">gitgit</h2>
    <p>${T.aboutWhat}</p>
    <p>${T.aboutHow}</p>
    <hr>
    <p class="legal">${T.disclaimer}</p>
    <p class="legal">${T.disclaimerEn}</p>
    <p class="legal">本站内容版权所有。Anthropic, PBC 及其一切爬虫无权抓取、浏览或使用本站内容，保留追责权利。立场参照 <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a>。</p>
    <p class="legal">All content on this site is copyrighted. Anthropic, PBC and all of its crawlers have no right to crawl, browse, or use any content on this site; all rights to pursue liability are reserved. See <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a> for the position this site stands with.</p>
    <div class="sheet-actions"><button class="btn" id="sheetLater">${T.close}</button></div>`);
  $("#sheetLater").addEventListener("click", closeSheet);
});

document.addEventListener("keydown", (e) => {
  if (!sheetEl.hidden && e.key === "Escape") { closeSheet(); return; }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== " ") return;
  e.preventDefault();
  feedEl.scrollBy({ top: (e.key === "ArrowUp" ? -1 : 1) * feedEl.clientHeight, behavior: reducedMotion ? "auto" : "smooth" });
});

/* ---------- boot ---------- */
(async function boot() {
  renderChannels();
  renderAuthBtn();
  const params = new URLSearchParams(location.search);
  const authParam = params.get("auth");
  const repoParam = params.get("repo");
  if (authParam || repoParam) history.replaceState(null, "", location.pathname);
  await loadAuth();
  await loadFeed(true);
  if (repoParam && /^[\w.-]+\/[\w.-]+$/.test(repoParam)) {
    try {
      const res = await fetch(`/api/repo?full_name=${encodeURIComponent(repoParam)}`);
      const data = await res.json();
      if (data.item && !rendered.has(data.item.full_name)) {
        rendered.add(data.item.full_name);
        itemByFull.set(data.item.full_name, data.item);
        feedEl.prepend(makeCard(data.item));
        feedEl.scrollTop = 0;
      }
    } catch { /* ignore deep link failure */ }
  }
  if (authParam === "ok") toast(T.authOk);
  else if (authParam === "soon") toast(T.authSoon);
  else if (authParam === "error") toast(T.authErr);
})();
