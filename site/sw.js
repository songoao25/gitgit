/* gitgit service worker: app-shell cache + offline fallback.
   v162: SHELL asset versions MUST equal index.html ?v= (guard-locked);
   the shell sat at v158 while the page moved to v161, so an offline
   load could pair a current index with three-versions-old JS/CSS.
   API requests always go to network; feed.json is network-first below. */
const CACHE = "gitgit-shell-v162";
const SHELL = ["/", "/styles.css?v=162", "/app.js?v=162", "/manifest.webmanifest", "/favicon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // auth/actions: network only
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() =>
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
  const cacheable = /\.(?:js|css|webmanifest|svg|png|json)$/.test(url.pathname)
    && !url.pathname.startsWith("/download/")
    && !e.request.headers.has("range");
  e.respondWith(
    fetch(e.request).then((res) => {
      if (cacheable && res.status === 200 && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => cacheable
      ? caches.match(e.request, { ignoreSearch: true })
      : Response.error())
  );
});
