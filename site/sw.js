/* gitgit service worker: app-shell cache + offline fallback.
   v162: SHELL asset versions MUST equal index.html ?v= (guard-locked);
   the shell sat at v158 while the page moved to v161, so an offline
   load could pair a current index with three-versions-old JS/CSS.
   API requests always go to network; feed.json is network-first below. */
const CACHE = "gitgit-shell-v459";
const FEED_CACHE = "gitgit-feed"; /* v244 pool SWR, survives shell bumps */
const SHELL = ["/", "/styles.css?v=459", "/design-system.css?v=459", "/fonts.css?v=459", "/app.js?v=459", "/selftrack.js?v=459", "/refresh-core.js?v=459", "/feed-v1.js?v=459", "/live-feed.js?v=459", "/manifest.webmanifest?v=459", "/favicon.svg?v=459", "/icon-180.png?v=459", "/apple-touch-icon.png", "/core-worker.js?v=306", "/core.wasm?v=306", "/fonts/eb-garamond.woff", "/fonts/ibm-plex-sans-400.woff", "/fonts/ibm-plex-sans-700.woff", "/fonts/dm-mono.woff"];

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
    /* v367: network-first with NO stale-shell timer. Returning a cached old
       index on a slow link kept users on old app.js forever after deploys
       ("refreshing still shows the old feed"). Online always loads the
       current shell; the cached shell is only an offline/failed fallback. */
    e.respondWith((async () => {
      try {
        const res = await fetch(e.request, { cache: "no-store" });
        if (res && res.ok) {
          try {
            const copy = res.clone();
            const html = await res.clone().text();
            const ver = (html.match(/styles\.css\?v=(\d+)/) || [])[1];
            if (ver && CACHE.endsWith("-v" + ver)) {
              const c = await caches.open(CACHE);
              await c.put("/", copy);
            }
          } catch { /* cache write is best-effort */ }
          return res;
        }
        const hit = await caches.match("/").catch(() => null);
        if (hit) return hit;
        return res || Response.error();
      } catch {
        const hit = await caches.match("/").catch(() => null);
        if (hit) return hit;
        return new Response(
          "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1,viewport-fit=cover'><title>gitgit</title>" +
          "<body style='background:#111111;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0;text-align:center'>" +
          "<div><h1 style='font-family:Georgia'>gitgit</h1>" +
          "<p>网络太慢或打不开，试试备用入口</p>" +
          "<p><a style='color:#ffffff;text-decoration:underline' href='https://gitgit.pages.dev/'>gitgit.pages.dev</a></p>" +
          "<p><a style='color:#ffffff;text-decoration:underline' href='/'>重新加载</a></p></div>" +
          "</body>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })());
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
    e.respondWith((async () => {
      const cache = await caches.open(FEED_CACHE);
      const hit = bypass ? null : await cache.match("/feed.json");
      const net = fetch(e.request).then((res) => {
        if (res.status === 200 && res.type === "basic")
          cache.put("/feed.json", res.clone()).catch(() => {});
        return res;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(async () =>
        (await cache.match("/feed.json")) || Response.error());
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
