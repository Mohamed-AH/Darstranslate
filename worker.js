// Cloudflare Worker for Dars: serves the app's files, and passes through the few downloads the translator needs,
// so the iPad fetches them from this site instead of from Hugging Face and jsDelivr directly. Safari on the iPad
// couldn't reach Hugging Face ("Load failed"); from here they're same-origin downloads with no CORS.
// Only these exact files pass through: this is not an open proxy.
const ROUTES = [
  // /hf/Xenova/opus-mt-ar-en/resolve/main/<file>  ->  https://huggingface.co/Xenova/opus-mt-ar-en/resolve/main/<file>
  { prefix: "/hf/", origin: "https://huggingface.co/",
    allow: /^Xenova\/opus-mt-ar-en\/resolve\/main\/(config\.json|generation_config\.json|tokenizer_config\.json|tokenizer\.json|onnx\/(encoder_model|decoder_model_merged)_quantized\.onnx)$/ },
  // /cdn/npm/onnxruntime-web@<version>/dist/ort-wasm-simd-threaded[.variant].{mjs,wasm}
  { prefix: "/cdn/", origin: "https://cdn.jsdelivr.net/",
    allow: /^npm\/onnxruntime-web@[0-9.]+(-[a-z0-9.]+)?\/dist\/ort-wasm-simd-threaded(\.(asyncify|jsep|jspi))?\.(mjs|wasm)$/ },
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = ROUTES.find(r => url.pathname.startsWith(r.prefix));
    if (!route) return env.ASSETS.fetch(request);
    const path = url.pathname.slice(route.prefix.length);
    if (request.method !== "GET" || !route.allow.test(path)) return new Response("Not found", { status: 404 });
    const upstream = await fetch(route.origin + path, { redirect: "follow", cf: { cacheEverything: true, cacheTtl: 2592000 } });
    const headers = new Headers();
    for (const h of ["content-type", "content-length", "etag", "last-modified"]) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    headers.set("cache-control", upstream.ok ? "public, max-age=2592000" : "no-store");
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
