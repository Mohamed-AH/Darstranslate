// Translation worker: Helsinki-NLP Opus-MT Arabic -> English (Xenova's ONNX conversion), run by Transformers.js
// with ONNX Runtime WebAssembly, on this device. The model downloads from Hugging Face once, then loads from
// the browser cache with no internet.
// Messages in:  {type:"load", model}  {type:"translate", id, text}
// Messages out: {type:"progress", loaded, total}  {type:"ready", ms}  {type:"result", id, text, ms}  {type:"error", id?, text}
import { pipeline, env } from "./transformers.js";
import { protect, restore, decent } from "./phrases.js";

env.allowLocalModels = false;
env.useBrowserCache = true;
// ONNX Runtime's WebAssembly files: Transformers.js picks the build that suits this browser, fetches it on the
// first run, then keeps it in its own cache with the model, so later runs need no internet.
env.backends.onnx.wasm.numThreads = 1;  // the page isn't cross-origin isolated; one thread is enough for sentences
// Both come through this site (worker.js passes them on), since Safari on the iPad couldn't reach Hugging Face.
const SITE = self.location.origin + "/";  // worker.js answers /hf/ and /cdn/ at the site's root
env.remoteHost = SITE + "hf/";
const ort = env.backends.onnx.wasm.wasmPaths;
if (ort && typeof ort === "object") {
  for (const k of ["mjs", "wasm"]) if (typeof ort[k] === "string") ort[k] = ort[k].replace("https://cdn.jsdelivr.net/", SITE + "cdn/");
}

const say = err => postMessage({ type: "error", text: String((err && (err.message || err.reason?.message || err.reason)) || err) });
self.addEventListener("error", e => say(e.message || e.error || "translator failed to start"));
self.addEventListener("unhandledrejection", e => say(e.reason));

// Name the address in any fetch error, so the page can say which download failed.
const plainFetch = env.fetch;
env.fetch = async (url, opts) => {
  try { return await plainFetch(url, opts); }
  catch (e) { throw new Error(`${e.message} (${String(url).replace(/^https:\/\//, "").slice(0, 120)})`); }
};

// The model's files, downloaded here with plain requests and put where Transformers.js looks first (its cache,
// under the keys it uses), so loading the model makes no network request: no "Range" metadata requests, which
// Safari can fail on, and nothing at all once the files are on the iPad.
const FILES = ["config.json", "generation_config.json", "tokenizer_config.json", "tokenizer.json",
  "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"];
const cacheKey = (url, file) => file === "tokenizer_config.json" ? url + "?__transformersjs_cache_version=1" : url;

async function prefetch(model) {
  const cache = await caches.open(env.cacheKey || "transformers-cache");
  const wasm = env.backends.onnx.wasm.wasmPaths || {};
  const jobs = FILES.map(f => ({ name: f, url: `${env.remoteHost}${model}/resolve/main/${f}`, key: null }))
    .concat([wasm.wasm, wasm.mjs].filter(u => typeof u === "string").map(u => ({ name: u.split("/").pop(), url: u, key: u })));
  for (const j of jobs) j.key = j.key || cacheKey(j.url, j.name);
  const sizes = {}, got = {};
  const report = () => {
    let loaded = 0, total = 0;
    for (const j of jobs) { loaded += got[j.name] || 0; total += sizes[j.name] || 0; }
    postMessage({ type: "progress", loaded, total });
  };
  for (const j of jobs) {  // one at a time: a 59 MB file at a time is easier on an iPad's memory
    if (await cache.match(j.key)) continue;
    let res;
    try { res = await fetch(j.url); }
    catch (e) { throw new Error(`${e.message} while downloading ${j.name}`); }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} while downloading ${j.name}`);
    sizes[j.name] = +res.headers.get("content-length") || 0;
    const reader = res.body.getReader(), parts = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got[j.name] = (got[j.name] || 0) + value.length; report();
    }
    const blob = new Blob(parts, { type: res.headers.get("content-type") || "application/octet-stream" });
    try {
      await cache.put(j.key, new Response(blob, { headers: { "content-length": String(blob.size), "content-type": blob.type } }));
    } catch (e) { throw new Error(`couldn't save ${j.name} on this iPad (${e.message}); is the storage full?`); }
  }
}

let translator = null, loading = null;
const files = {};  // file -> {loaded, total}

function progress(p) {
  if (p.status !== "progress" && p.status !== "done") return;
  const f = files[p.file] || (files[p.file] = { loaded: 0, total: 0 });
  if (p.total) f.total = p.total;
  f.loaded = p.status === "done" ? (f.total || f.loaded) : (p.loaded || 0);
  let loaded = 0, total = 0;
  for (const k in files) { loaded += files[k].loaded; total += files[k].total; }
  postMessage({ type: "progress", loaded, total });
}

async function load(model) {
  if (translator) return;
  if (!loading) loading = (async () => {
    const t = performance.now();
    await prefetch(model);
    postMessage({ type: "progress", loaded: 1, total: 1, starting: true });
    translator = await pipeline("translation", model, { dtype: "q8", device: "wasm", progress_callback: progress });
    postMessage({ type: "ready", ms: performance.now() - t });
  })().catch(err => { loading = null; throw err; });
  return loading;
}

// Removes a word or short phrase repeated three or more times in a row ("no, no, no, no" -> "no").
export function tidy(t) {
  let prev;
  do { prev = t; t = t.replace(/\b([\w']+(?:[ ,]+[\w']+){0,3})(?:[ ,]+\1\b){2,}/gi, "$1"); } while (t !== prev);
  return t.replace(/\s{2,}/g, " ").trim();
}

// one sentence at a time, in order
let queue = Promise.resolve();
onmessage = ev => {
  const m = ev.data;
  if (m.type === "load") {
    load(m.model).catch(err => postMessage({ type: "error", text: String((err && err.message) || err) }));
  } else if (m.type === "translate") {
    queue = queue.then(async () => {
      try {
        if (!translator) await load(m.model);
        const t = performance.now();
        const words = m.text.split(/\s+/).length;
        const p = protect(m.text);  // names, honorifics, terms and du'a phrases get fixed English (see phrases.js)
        const out = await translator(p.text, {
          max_new_tokens: Math.min(200, Math.round(words * 2.5) + 12),  // English runs ~1.3x the Arabic word count
          no_repeat_ngram_size: 3, repetition_penalty: 1.15,             // stops "hey, hey, hey…" loops
        });
        postMessage({ type: "result", id: m.id, text: decent(tidy(restore(out[0]?.translation_text ?? "", p.fills))), ms: performance.now() - t });
      } catch (err) {
        postMessage({ type: "error", id: m.id, text: String((err && err.message) || err) });
      }
    });
  }
};
