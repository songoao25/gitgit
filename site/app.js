"use strict";
/* gitgit — swipe GitHub like a short-video feed. */

const STR = {
  zh: {
    channels: { hot: "热门", new: "新项目", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    channelSubs: { hot: "近期活跃的高星项目，上滑刷下一个", new: "近 14 天诞生、已经有人 star 的新项目", python: "Python 生态里近期活跃的高星项目", typescript: "TypeScript 生态里近期活跃的高星项目", rust: "Rust 生态里近期活跃的高星项目", go: "Go 生态里近期活跃的高星项目" },
    like: "收藏", liked: "已收藏", share: "分享", github: "GitHub",
    loading: "加载中…", copied: "链接已复制", shareTitle: (n) => `在 gitgit 上刷到 ${n}`,
    noDesc: "这个仓库还没有介绍，点右边去 GitHub 看看。",
    loadFail: "没刷出来，下滑重试", end: "刷到底了，换个频道看看",
    aboutWhat: "gitgit 把 GitHub 变成可以竖着刷的 feed：一屏一个仓库，上滑发现下一个好项目，双击收藏，点右边按钮去 GitHub 看源码。",
    aboutHow: "数据来自 GitHub 官方接口，按近期热度、新项目和语言频道整理。收藏只存在你自己的浏览器里，不上传、不需要登录。",
    close: "知道了",
  },
  en: {
    channels: { hot: "Hot", new: "New", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    channelSubs: { hot: "Recently active, high-star repos — swipe up for the next one", new: "Born in the last 14 days, already earning stars", python: "Recently active high-star projects in Python", typescript: "Recently active high-star projects in TypeScript", rust: "Recently active high-star projects in Rust", go: "Recently active high-star projects in Go" },
    like: "Save", liked: "Saved", share: "Share", github: "GitHub",
    loading: "Loading…", copied: "Link copied", shareTitle: (n) => `Found ${n} on gitgit`,
    noDesc: "No description yet — tap through to GitHub to take a look.",
    loadFail: "Couldn't load — swipe to retry", end: "That's the end — try another channel",
    aboutWhat: "gitgit turns GitHub into a vertical feed: one repo per screen, swipe up for the next great project, double-tap to save, tap through to GitHub for the code.",
    aboutHow: "Data comes from GitHub's official API, organized by recent heat, brand-new projects, and language channels. Saves live only in your browser — no upload, no sign-in.",
    close: "Got it",
  },
};
const lang = (navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
const t = STR[lang];
document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";

const CHANNELS = ["hot", "new", "python", "typescript", "rust", "go"];
const LANG_COLORS = {
  Python: "#3572A5", TypeScript: "#3178c6", JavaScript: "#f1e05a", Rust: "#dea584",
  Go: "#00ADD8", Java: "#b07219", "C++": "#f34b7d", C: "#9b9b9b", "C#": "#178600",
  Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516", PHP: "#4F5D95", Shell: "#89e051",
  HTML: "#e34c26", CSS: "#663399", Vue: "#41b883", Dart: "#00B4AB", Zig: "#ec915c",
};

const feedEl = document.getElementById("feed");
const loadingEl = document.getElementById("loading");
document.getElementById("loadingText").textContent = t.loading;
const toastEl = document.getElementById("toast");

let channel = "hot";
let page = 0;
let fetching = false;
let exhausted = false;
const seen = new Set();
const likes = new Set(JSON.parse(localStorage.getItem("gitgit:likes") || "[]"));

function saveLikes() { localStorage.setItem("gitgit:likes", JSON.stringify([...likes])); }
function fmt(n) {
  if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(n);
}
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
    setTimeout(() => { toastEl.hidden = true; }, 350);
  }, 1800);
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICONS = {
  heart: '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 20.7C6.4 16.9 3 13.6 3 9.9 3 7.2 5 5 7.6 5c1.7 0 3.4.9 4.4 2.4C13 5.9 14.7 5 16.4 5 19 5 21 7.2 21 9.9c0 3.7-3.4 7-9 10.8z"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4"/><path d="M7.5 8L12 3.5 16.5 8"/><path d="M5 13v6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6"/></svg>',
  github: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6 3.5 12 8 18"/><path d="m16 6 4.5 6L16 18"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3-1.1-6.4L.4 9.4l6.5-.9z"/></svg>',
  fork: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="5" r="2.4"/><circle cx="18" cy="5" r="2.4"/><circle cx="12" cy="19" r="2.4"/><path d="M6 7.4v3.1a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7.4M12 13.5v3.1"/></svg>',
};

function cardHTML(r) {
  const og = `https://opengraph.githubassets.com/1/${r.full_name}`;
  const liked = likes.has(r.full_name);
  const topics = (r.topics || []).slice(0, 4).map((x) => `<span class="topic">${esc(x)}</span>`).join("");
  const langDot = r.language
    ? `<span class="item"><span class="lang-dot" style="background:${LANG_COLORS[r.language] || "#8b8b93"}"></span>${esc(r.language)}</span>`
    : "";
  return `
  <article class="card" data-repo="${esc(r.full_name)}">
    <div class="ambient" style="background-image:url('${og}')"></div>
    <div class="scrim"></div>
    <div class="card-inner">
      <div class="preview">
        <div class="fallback">${esc(r.name)}<small>${esc(r.owner)}</small></div>
        <img src="${og}" alt="${esc(r.full_name)}" loading="lazy"
             onload="this.classList.add('loaded')" onerror="this.remove()">
      </div>
      <div class="info">
        <div class="owner"><img src="${esc(r.avatar)}" alt="" loading="lazy" onerror="this.remove()"><span>${esc(r.owner)}</span></div>
        <h2 class="repo-name">${esc(r.owner)}<span class="slash"> / </span>${esc(r.name)}</h2>
        <p class="desc">${esc(r.description || t.noDesc)}</p>
        <div class="meta">
          <span class="item">${ICONS.star}${fmt(r.stars)}</span>
          <span class="item">${ICONS.fork}${fmt(r.forks)}</span>
          ${langDot}
        </div>
        ${topics ? `<div class="topics">${topics}</div>` : ""}
      </div>
    </div>
    <div class="rail">
      <button class="rail-btn like-btn ${liked ? "liked" : ""}" aria-label="${t.like}">
        <span class="bubble">${ICONS.heart}</span><span class="label">${liked ? t.liked : t.like}</span>
      </button>
      <button class="rail-btn share-btn" aria-label="${t.share}">
        <span class="bubble">${ICONS.share}</span><span class="label">${t.share}</span>
      </button>
      <a class="rail-btn" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${t.github}">
        <span class="bubble">${ICONS.github}</span><span class="label">${t.github}</span>
      </a>
    </div>
  </article>`;
}

function bindCard(card, r) {
  const likeBtn = card.querySelector(".like-btn");
  const setLiked = (on, animate) => {
    if (on) likes.add(r.full_name); else likes.delete(r.full_name);
    saveLikes();
    likeBtn.classList.toggle("liked", on);
    likeBtn.querySelector(".label").textContent = on ? t.liked : t.like;
    if (animate) {
      likeBtn.classList.remove("pop");
      void likeBtn.offsetWidth;
      likeBtn.classList.add("pop");
    }
  };
  likeBtn.addEventListener("click", () => setLiked(!likes.has(r.full_name), true));

  card.querySelector(".share-btn").addEventListener("click", async () => {
    const data = { title: t.shareTitle(r.full_name), text: r.description || r.full_name, url: r.url };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* user cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(r.url); toast(t.copied); }
      catch { toast(r.url); }
    }
  });

  // double-tap to like, Douyin-style
  let lastTap = 0;
  card.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".rail, a, button")) return;
    const now = Date.now();
    if (now - lastTap < 320) {
      if (!likes.has(r.full_name)) setLiked(true, true);
      const burst = document.createElement("div");
      burst.className = "heart-burst go";
      burst.innerHTML = ICONS.heart.replace('width="25" height="25"', 'width="96" height="96"');
      burst.querySelector("path").setAttribute("fill", "currentColor");
      const rect = card.getBoundingClientRect();
      burst.style.left = (e.clientX - rect.left) + "px";
      burst.style.top = (e.clientY - rect.top) + "px";
      card.appendChild(burst);
      setTimeout(() => burst.remove(), 850);
      lastTap = 0;
    } else lastTap = now;
  });
}

async function loadMore() {
  if (fetching || exhausted) return;
  fetching = true;
  const myChannel = channel;
  if (page > 0) loadingEl.hidden = false;
  try {
    const res = await fetch(`/api/feed?channel=${myChannel}&page=${page + 1}`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (myChannel !== channel) return;
    const fresh = (data.items || []).filter((r) => !seen.has(r.full_name));
    if (!data.items || data.items.length === 0) {
      exhausted = true;
      if (page > 0) toast(t.end);
      return;
    }
    page += 1;
    for (const r of fresh) {
      seen.add(r.full_name);
      const wrap = document.createElement("div");
      wrap.innerHTML = cardHTML(r);
      const card = wrap.firstElementChild;
      feedEl.appendChild(card);
      bindCard(card, r);
      observer.observe(card);
    }
    if (fresh.length === 0) { exhausted = false; return loadMore(); }
  } catch {
    if (page === 0) toast(t.loadFail);
  } finally {
    fetching = false;
    loadingEl.hidden = true;
  }
}

// load next page when the user nears the end
const observer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const cards = feedEl.children;
    const idx = [...cards].indexOf(e.target);
    if (idx >= cards.length - 4) loadMore();
  }
}, { root: feedEl, threshold: 0.6 });

// channels
const channelsEl = document.getElementById("channels");
for (const c of CHANNELS) {
  const b = document.createElement("button");
  b.className = "channel" + (c === channel ? " active" : "");
  b.textContent = t.channels[c];
  b.dataset.channel = c;
  b.addEventListener("click", () => switchChannel(c));
  channelsEl.appendChild(b);
}
function renderChannelTitle() {
  document.getElementById("channelName").textContent = t.channels[channel];
  document.getElementById("channelSub").textContent = t.channelSubs[channel];
}
function switchChannel(c) {
  if (c === channel && page > 0) { feedEl.scrollTo({ top: 0, behavior: "smooth" }); return; }
  channel = c; page = 0; exhausted = false; seen.clear();
  renderChannelTitle();
  for (const b of channelsEl.children) b.classList.toggle("active", b.dataset.channel === c);
  feedEl.innerHTML = skeletonHTML();
  feedEl.scrollTop = 0;
  loadMore().then(() => feedEl.querySelector(".skeleton")?.remove());
}
function skeletonHTML() {
  return `<article class="card skeleton"><div class="scrim"></div><div class="card-inner">
    <div class="preview"></div>
    <div class="info"><p class="desc">${t.loading}</p></div></div></article>`;
}

// keyboard + wheel stepping (desktop)
function currentIndex() {
  return Math.round(feedEl.scrollTop / feedEl.clientHeight);
}
function goTo(i) {
  const max = feedEl.children.length - 1;
  const target = Math.max(0, Math.min(i, max));
  feedEl.scrollTo({ top: target * feedEl.clientHeight, behavior: "smooth" });
  if (target >= max - 3) loadMore();
}
addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); goTo(currentIndex() + 1); }
  if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); goTo(currentIndex() - 1); }
});
let wheelLock = 0;
feedEl.addEventListener("wheel", (e) => {
  if (Math.abs(e.deltaY) < 24) return;
  e.preventDefault();
  const now = Date.now();
  if (now - wheelLock < 650) return;
  wheelLock = now;
  goTo(currentIndex() + (e.deltaY > 0 ? 1 : -1));
}, { passive: false });

// about sheet
const sheet = document.getElementById("aboutSheet");
const backdrop = document.getElementById("sheetBackdrop");
document.getElementById("aboutWhat").textContent = t.aboutWhat;
document.getElementById("aboutHow").textContent = t.aboutHow;
document.getElementById("aboutClose").textContent = t.close;
function openSheet() {
  sheet.hidden = false; backdrop.hidden = false;
  requestAnimationFrame(() => { sheet.classList.add("show"); backdrop.classList.add("show"); });
}
function closeSheet() {
  sheet.classList.remove("show"); backdrop.classList.remove("show");
  setTimeout(() => { sheet.hidden = true; backdrop.hidden = true; }, 450);
}
document.getElementById("aboutBtn").addEventListener("click", openSheet);
document.getElementById("aboutClose").addEventListener("click", closeSheet);
backdrop.addEventListener("click", closeSheet);

// first paint
renderChannelTitle();
feedEl.innerHTML = skeletonHTML();
loadMore().then(() => feedEl.querySelector(".skeleton")?.remove());
