/* gitgit service worker: app-shell cache + offline fallback.
   v162: SHELL asset versions MUST equal index.html ?v= (guard-locked);
   the shell sat at v158 while the page moved to v161, so an offline
   load could pair a current index with three-versions-old JS/CSS.
   API requests always go to network; feed.json is network-first below. */
const CACHE = "gitgit-shell-v357";
const FEED_CACHE = "gitgit-feed"; /* v244 pool SWR, survives shell bumps */
/* Feed cache writes are serialized inside the worker so concurrent
   fetch events cannot land an older pool after a fresher one. */
let feedWriteChain = Promise.resolve();
const queueFeedWrite = (fn) => {
  feedWriteChain = feedWriteChain.then(fn, fn);
  return feedWriteChain;
};
/* FEED-POOL-CONTRACT-BEGIN
   One executable pool-validation contract for app and service
   worker: this block is byte-identical in site/app.js and
   site/sw.js (guard-asserted in tests/feed-resilience.mjs), so a
   pool the app would reject can never be cached by the SW, and a
   bad cached pool never blocks a valid one. Edit both copies.
   Age is capped by generated_at, never cache write time; one hour
   of future skew tolerates clock drift, beyond that the timestamp
   itself is untrustworthy. */
const FEED_POOL_MAX_AGE_MS = 7 * 24 * 3600000;
function feedPoolAgeOk(gen, now = Date.now()) {
  return Number.isFinite(gen) && gen <= now + 3600000 &&
    now - gen <= FEED_POOL_MAX_AGE_MS;
}
function validLogin(s) {
  return typeof s === "string" &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(s);
}
function validFullName(s) {
  if (typeof s !== "string" || s.length > 140) return false;
  const slash = s.indexOf("/");
  if (slash < 0 || slash !== s.lastIndexOf("/")) return false;
  const repo = s.slice(slash + 1);
  return validLogin(s.slice(0, slash)) &&
    /^[A-Za-z0-9._-]{1,100}$/.test(repo) && repo !== "." && repo !== "..";
}
function safeMedia(u) {
  if (!u) return "";
  u = String(u).replace(/[\u0000-\u0020\u007f]/g, "");
  if (/^\/\//.test(u)) u = "https:" + u;
  /* v198 host gate aligned with enrich: https only, no credentials,
     odd ports, IP literals, localhost/private suffixes — pool media
     is handed to every visitor's browser. */
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password ||
        (url.port && url.port !== "443") || !host.includes(".") ||
        host === "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal") ||
        host === "metadata.google.internal" || host.endsWith(".songsong.win") ||
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":"))
      return "";
    return url.href;
  } catch { return ""; }
}
/* Returns the pool's generated_at ms when it passes the whole
   contract, NaN otherwise. A timestamp alone proves nothing: a
   newer malformed pool (empty items, multi-slash full_name, bad
   media URL, duplicate names) must never overwrite or block a
   good one, on write or on read, in app or SW. */
function feedPoolValidGen(data, now = Date.now()) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return NaN;
  const gen = Date.parse(data.generated_at || "");
  if (!feedPoolAgeOk(gen, now)) return NaN;
  if (!Array.isArray(data.items) || data.items.length < 20 ||
      data.items.length > 5000) return NaN;
  const seen = new Set();
  const strArr = (v) => v == null ||
    (Array.isArray(v) && v.every((x) => typeof x === "string"));
  for (const i of data.items) {
    if (!i || typeof i !== "object" || !validFullName(i.full_name) ||
        i.owner !== i.full_name.split("/")[0] ||
        i.name !== i.full_name.split("/")[1] ||
        seen.has(i.full_name.toLowerCase()) ||
        !Number.isFinite(i.stars) || i.stars < 0 ||
        !Number.isFinite(i.forks) || i.forks < 0 ||
        !strArr(i.topics) || !strArr(i.channels) ||
        (i.media_list != null && (!Array.isArray(i.media_list) ||
          i.media_list.some((m) => !m || typeof m !== "object" ||
            !["img", "gif", "video"].includes(m.t) ||
            typeof m.u !== "string" ||
            !(m.u.startsWith("@") || safeMedia(m.u))))))
      return NaN;
    seen.add(i.full_name.toLowerCase());
  }
  return gen;
}
/* FEED-POOL-CONTRACT-END */
const SHELL = ["/", "/styles.css?v=357", "/app.js?v=357", "/manifest.webmanifest?v=357", "/favicon.svg?v=357", "/icon-180.png?v=357", "/apple-touch-icon.png", "/core-worker.js?v=306", "/core.wasm?v=306"];

self.addEventListener("install", (e) => {
  /* v252 resilient install: one slow/blocked asset (icon/manifest
     on a CN link) must not kill the whole offline shell */
  e.waitUntil(caches.open(CACHE).then((c) =>
    Promise.allSettled(SHELL.map((u) => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FEED_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // auth/actions: network only
  if (e.request.mode === "navigate") {
    e.respondWith(
      /* v176: write the fresh shell back to "/" — otherwise the cached
         index freezes at SW-install time and any index-only change
         (meta/inline theme script) pairs old index with old ?v= assets
         offline, the v162 mismatch through another door. */
      /* v244 CN direct: network-first but degrade to the cached shell
         if the network has not answered in 900ms — a slow CN connect
         no longer blanks the first screen. */
      Promise.race([
        fetch(e.request),
        new Promise((resolve) => setTimeout(async () => {
          const hit = await caches.match("/").catch(() => null);
          if (hit) resolve(hit);
        }, 900)),
        /* v252 CN direct: no cache + network hanging = honest
           fallback with mirror entry instead of a blank tab */
        new Promise((resolve) => setTimeout(async () => {
          const hit = await caches.match("/").catch(() => null);
          resolve(hit || new Response(
            "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1,viewport-fit=cover'><title>gitgit</title>" +
            "<body style='background:#010409;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0;text-align:center'>" +
            "<div><h1 style='font-family:Georgia'>gitgit</h1>" +
            "<p>网络太慢或打不开，试试备用入口</p>" +
            "<p><a style='color:#7aa2ff' href='https://gitgit.pages.dev/'>gitgit.pages.dev</a></p>" +
            "<p><a style='color:#7aa2ff' href='/'>重新加载</a></p></div>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }));
        }, 8000)),
      ]).then(async (res) => {
        /* v270: a fast 5xx used to win the race and replace the app
           with an error page even when a good shell was cached. */
        if (!res.ok) {
          const hit = await caches.match("/").catch(() => null);
          if (hit) return hit;
        }
        if (res.status === 200 && res.type === "basic") {
          /* v179: only write back an index whose ?v= matches THIS
             shell — a newer index in an older cache pairs v179 HTML
             with v178 assets offline (the v162 mismatch again). */
          const copy = res.clone();
          const html = await res.clone().text().catch(() => "");
          const ver = (html.match(/styles\.css\?v=(\d+)/) || [])[1];
          if (ver && CACHE.endsWith("-v" + ver))
            caches.open(CACHE).then((c) => c.put("/", copy)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match("/").then((hit) => hit || new Response(
          "<!doctype html><meta charset=utf-8><title>gitgit</title>" +
          "<body style='background:#000;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0'>" +
          `<div style='text-align:center'><h1 style='font-family:Georgia'>gitgit</h1><p>${(navigator.language || "").toLowerCase().startsWith("zh") ? "离线了，连上网再刷。" : "You are offline. Reconnect to keep swiping."}</p></div>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        ))
      )
    );
    return;
  }
  /* v158 cache discipline: only small static shell assets are cached.
     Downloads (APK), range requests and partial/opaque responses must
     never enter the cache — a 206 put() throws and a cached APK bloats
     storage until the shell itself gets evicted. */
  /* v176: feed.json (~600KB, hourly) is not a shell asset — caching it
     here bloats the shell cache until the shell itself is evicted.
     Browsers fetch the fresher raw pool first anyway. */
  /* v244 feed SWR in its OWN cache (supersedes v176 shell exclusion):
     answer the pool instantly from cache, refresh behind; explicit
     reload/no-cache (pull-refresh force) goes to network. */
  if (url.pathname === "/feed.json") {
    const bypass = e.request.cache === "reload" || e.request.cache === "no-cache";
    /* #28 cache boundary: the FEED-POOL-CONTRACT block above is
       byte-identical with app.js, so the SW caches and serves
       exactly the pools the app accepts — generated_at age cap,
       full_name/media shape, duplicates. A bad cached entry is
       deleted, never served and never blocks a valid pool. */
    const poolGen = async (res) => {
      try { return feedPoolValidGen(await res.clone().json()); }
      catch { return NaN; }
    };
    const freshHit = async (cache) => {
      const hit = await cache.match("/feed.json");
      if (!hit) return null;
      const stamped = Date.parse(hit.headers.get("X-GitGit-Cached-At") || "");
      if (Number.isFinite(stamped) && Date.now() - stamped <= FEED_POOL_MAX_AGE_MS &&
          Number.isFinite(await poolGen(hit)))
        return hit;
      /* Delete through the same serialized write queue and
         re-validate inside it, so a stale read cannot delete a
         good pool a concurrent fetch just committed. */
      await queueFeedWrite(async () => {
        const cur = await cache.match("/feed.json").catch(() => null);
        if (!cur) return;
        const curStamp = Date.parse(
          cur.headers.get("X-GitGit-Cached-At") || "");
        if (!(Number.isFinite(curStamp) &&
              Date.now() - curStamp <= FEED_POOL_MAX_AGE_MS &&
              Number.isFinite(await poolGen(cur))))
          await cache.delete("/feed.json").catch(() => {});
      }).catch(() => {});
      return null;
    };
    e.respondWith((async () => {
      const cache = await caches.open(FEED_CACHE);
      const hit = bypass ? null : await freshHit(cache);
      const net = fetch(e.request).then(async (res) => {
        if (res.status === 200 && res.type === "basic") {
          const gen = await poolGen(res);
          if (feedPoolAgeOk(gen))
            await queueFeedWrite(async () => {
              const old = await cache.match("/feed.json").catch(() => null);
              const oldGen = old ? await poolGen(old) : NaN;
              if (Number.isFinite(oldGen) && oldGen > gen) return;
              const headers = new Headers(res.headers);
              headers.delete("content-encoding");
              headers.delete("content-length");
              headers.set("X-GitGit-Cached-At", new Date().toISOString());
              await cache.put("/feed.json",
                new Response(res.clone().body,
                  { status: res.status, headers }));
            }).catch(() => {});
        }
        return res;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(async () =>
        (await freshHit(cache)) || Response.error());
    })());
    return;
  }
  const cacheable = /\.(?:js|css|webmanifest|svg|png)$/.test(url.pathname)
    && url.pathname !== "/feed.json"
    && !url.pathname.startsWith("/download/")
    && !e.request.headers.has("range");
  /* v244 cache-first for versioned immutable assets: repeat visits
     render with zero network wait on a slow CN link (before, every
     asset fetch went network-first despite immutable caching).
     Exact-version match only (v179). */
  e.respondWith((async () => {
    if (cacheable) {
      const hit = await caches.match(e.request);
      if (hit) return hit;
    }
    try {
      const res = await fetch(e.request);
      if (cacheable && res.status === 200 && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    } catch {
      return cacheable ? (await caches.match(e.request)) || Response.error()
        : Response.error();
    }
  })());
});
