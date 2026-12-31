// Speech recognition worker: Telegram's tinyasr (WebAssembly build, one thread) with the Arabic model.
// Messages in:  {type:"init", wasm, asr, vad}  {type:"start", lang}  {type:"audio", x: Float32Array 16 kHz}  {type:"stop"}
// Messages out: {type:"ready", langs}  {type:"events", ev:[...]}  {type:"stopped"}  {type:"error", text}
// The library does all the work (streaming, Silero VAD, end of turn); this file only moves bytes and JSON.
// Based on the tinyasr web demo (Apache 2.0, https://github.com/dkaraush/tinyasr).
let x = null, MEM = null, M = 0, S = 0;

const mem = () => new Uint8Array(MEM.buffer);
function str(p) {
  if (!p) return null;
  const m = mem(); let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(bytes) { const p = x.tinyasr_alloc(bytes.length); mem().set(bytes, p); return [p, bytes.length]; }
function free([p, n]) { x.tinyasr_dealloc(p, n); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function events(p) { const s = str(p); return s ? JSON.parse(s) : []; }

function init(wasm, asr, vad) {
  const now = () => performance.now() / 1000;
  x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now } }).exports;
  MEM = x.memory;
  const a = put(new Uint8Array(asr)), v = put(new Uint8Array(vad)), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  M = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 512);
  free(a); free(v);
  const e = str(err); x.tinyasr_dealloc(err, 512);
  if (!M) throw new Error(e || "could not load the Arabic speech model");
  const langs = [];
  for (let i = 0; i < x.tinyasr_lang_count(M); i++) langs.push(str(x.tinyasr_lang(M, i)));
  return langs;
}

function start(lang, live, terms) {
  stop(false);
  const l = put(new TextEncoder().encode((lang || "ar") + "\0")), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  // clock: wall time for the microphone; none (audio time) for a file fed faster than real time.
  // beam 0 = library default (4) for the re-decodes of each finished sentence; streaming text is greedy anyway
  S = x.tinyasr_session_new(M, l[0], live ? x.tinyasr_clock() : 0, 0, 0, err, 512);
  const e = str(err);
  free(l); x.tinyasr_dealloc(err, 512);
  if (!S) throw new Error(e || "could not start recognition");
  // Names and terms the lesson will use: tinyasr leans towards them when it's unsure (context biasing)
  if (terms) {
    const d = put(new TextEncoder().encode(terms + "\0"));
    x.tinyasr_session_set_context(S, 0, d[0], 0, 0);
    free(d);
  }
}

function stop(post = true) {
  if (!S) return;
  const ev = events(x.tinyasr_session_finish(S));
  x.tinyasr_session_free(S); S = 0;
  if (post) postMessage({ type: "events", ev });
}

onmessage = ev => {
  const m = ev.data;
  try {
    if (m.type === "init") postMessage({ type: "ready", langs: init(m.wasm, m.asr, m.vad) });
    else if (m.type === "start") start(m.lang, m.live, m.terms);
    else if (m.type === "audio") {
      if (S) {
        const ev = events(withPcm(m.x, p => x.tinyasr_session_push(S, p, m.x.length)));
        if (ev.length) postMessage({ type: "events", ev });
      }
    } else if (m.type === "stop") { stop(); postMessage({ type: "stopped" }); }
  } catch (err) {
    postMessage({ type: "error", text: String((err && err.message) || err) });
  }
};
