// Offline support: every file of this site is kept in the browser's cache after its first download.
// App files (html, js, manifest, icons) are served from the cache and refreshed in the background when online.
// Big files (models, wasm, libraries) are served from the cache only, after their first download.
// The translation model from Hugging Face is cached by Transformers.js itself, so cross-origin requests pass through.
const SHELL_CACHE = "dars-shell-1.9";  // the app version (APP_VERSION in app.js): bump on every release
const BIG_CACHE = "dars-big-v1";      // models and wasm: kept across releases, so no new download
const SHELL = ["./", "index.html", "app.js", "segmenter.js", "terms.js", "phrases.js", "asr-worker.js", "mt-worker.js", "transformers.js", "manifest.webmanifest",
  "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const BIG = /\.(wasm|gz|part\d)$/;

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("dars-") && k !== SHELL_CACHE && k !== BIG_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", ev => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // the translator's files (via worker.js) are kept by Transformers.js in its own cache: don't keep a second copy
  if (/\/(hf|cdn)\//.test(url.pathname)) return;
  ev.respondWith((async () => {
    const big = BIG.test(url.pathname);
    const cache = await caches.open(big ? BIG_CACHE : SHELL_CACHE);
    const key = url.pathname.endsWith("/") ? new Request(url.origin + url.pathname) : req;
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit && big) return hit;
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    });
    if (hit) { ev.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});
