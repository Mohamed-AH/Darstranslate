// Offline support: every file of this site is kept in the browser's cache after its first download.
// App files (html, js, manifest, icons) are served from the cache and refreshed in the background when online.
// Big files (models, wasm, libraries) are served from the cache only, after their first download.
// The translation model from Hugging Face is cached by Transformers.js itself, so cross-origin requests pass through.
const VERSION = "dars-v1";
const SHELL = ["./", "index.html", "app.js", "segmenter.js", "asr-worker.js", "mt-worker.js", "manifest.webmanifest",
  "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const BIG = /\.(wasm|gz|part\d|mjs)$|transformers\.js$/;

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", ev => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  ev.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = url.pathname.endsWith("/") ? new Request(url.origin + url.pathname) : req;
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit && BIG.test(url.pathname)) return hit;
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    });
    if (hit) { ev.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});
