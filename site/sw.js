/* gitgit service worker: app-shell cache + offline fallback.
   API requests always go to network; feed.json is network-first below. */
const CACHE = "gitgit-shell-v151";
const SHELL = ["/", "/styles.css?v=151", "/app.js?v=151", "/manifest.webmanifest", "/favicon.svg"];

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
          "<div style='text-align:center'><h1 style='font-family:Georgia'>gitgit</h1><p>离线了，连上网再刷。</p></div>",
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        ))
      )
    );
    return;
  }
  // JS/CSS: network-first so deploys take effect immediately; cache = offline fallback.
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
