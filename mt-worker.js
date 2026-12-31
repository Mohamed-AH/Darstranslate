// Translation worker: Helsinki-NLP Opus-MT Arabic -> English (Xenova's ONNX conversion), run by Transformers.js
// with ONNX Runtime WebAssembly, on this device. The model downloads from Hugging Face once, then loads from
// the browser cache with no internet.
// Messages in:  {type:"load", model}  {type:"translate", id, text}
// Messages out: {type:"progress", loaded, total}  {type:"ready", ms}  {type:"result", id, text, ms}  {type:"error", id?, text}
import { pipeline, env } from "./transformers.js";

env.allowLocalModels = false;
env.useBrowserCache = true;
// ONNX Runtime's WebAssembly files: Transformers.js picks the build that suits this browser and fetches it from
// jsDelivr on the first run, then keeps it in its own cache with the model, so later runs need no internet.
env.backends.onnx.wasm.numThreads = 1;  // the page isn't cross-origin isolated; one thread is enough for sentences

const say = err => postMessage({ type: "error", text: String((err && (err.message || err.reason?.message || err.reason)) || err) });
self.addEventListener("error", e => say(e.message || e.error || "translator failed to start"));
self.addEventListener("unhandledrejection", e => say(e.reason));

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
    translator = await pipeline("translation", model, { dtype: "q8", device: "wasm", progress_callback: progress });
    postMessage({ type: "ready", ms: performance.now() - t });
  })().catch(err => { loading = null; throw err; });
  return loading;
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
        const out = await translator(m.text, { max_new_tokens: 256 });
        postMessage({ type: "result", id: m.id, text: out[0]?.translation_text ?? "", ms: performance.now() - t });
      } catch (err) {
        postMessage({ type: "error", id: m.id, text: String((err && err.message) || err) });
      }
    });
  }
};
