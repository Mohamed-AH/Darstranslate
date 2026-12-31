// Dars: live Arabic lesson transcription (tinyasr) and English translation (Opus-MT), all on the device.
import { Segmenter } from "./segmenter.js";
import { findTerms } from "./terms.js";

export const APP_VERSION = "1.8.1";  // also in sw.js (SHELL_CACHE) and shown at the bottom of the page
const MT_MODEL = "Xenova/opus-mt-ar-en";
const MT_MB = 111 + 28;  // encoder + merged decoder, 8-bit, and ONNX Runtime (from jsDelivr)
const ASR_MB = 31;
const DIALECTS = [
  ["ar", "Standard Arabic (Fusha)"], ["ar-EG", "Egyptian"], ["ar-Levantine", "Levantine"], ["ar-Gulf", "Gulf"],
  ["ar-IQ", "Iraqi"], ["ar-MA", "Moroccan"], ["ar-DZ", "Algerian"], ["ar-TN", "Tunisian"], ["ar-LY", "Libyan"],
  ["ar-SD", "Sudanese"], ["ar-YE", "Yemeni"], ["ar-MR", "Mauritanian"],
];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem("dars." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("dars." + k, JSON.stringify(v)); } catch (e) { status("Couldn't save: storage is full."); } },
};
function status(html) { $("status").innerHTML = html; }

// ---------- lessons ----------
let lessons = store.get("lessons", []);
let lesson = null;  // the one on screen
function newLesson() {
  lesson = { id: Date.now().toString(36), started: Date.now(), dialect: $("dialect").value, segments: [] };
  lessons.unshift(lesson);
  saveLessons(); renderHistory(); render();
}
let saveTimer = 0;
function saveLessons() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.set("lessons", lessons.filter(l => l.segments.length || l === lesson)), 300);
}
const clock = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = t => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
const dialectName = c => (DIALECTS.find(d => d[0] === c) || [c, c])[1];

// ---------- transcript view ----------
let follow = true;  // keep scrolled to the newest line unless the reader scrolled up
function render() {
  const out = $("transcript");
  if (!lesson || !lesson.segments.length) {
    out.innerHTML = `<p class="empty">Tap <b>Start</b> when the lesson begins. Arabic appears here, with English under each sentence.</p>`;
    return;
  }
  out.innerHTML = lesson.segments.map(segHtml).join("");
  scrollEnd();
}
function segHtml(s, i) {
  const en = s.en == null ? `<div class="en wait">Translating…</div>` : `<div class="en" lang="en">${esc(s.en)}</div>`;
  const terms = findTerms(s.ar);
  const tl = terms.length ? `<div class="terms">${terms.map(t => `<span><b lang="ar" dir="rtl">${esc(t.ar)}</b> ${esc(wording(t.en))}</span>`).join("")}</div>` : "";
  return `<div class="seg" id="seg-${i}"><div class="time">${clock(s.at)}</div><div class="ar" lang="ar" dir="rtl">${esc(s.ar)}</div>${en}${tl}</div>`;
}
function updateSeg(i) {
  const el = $("seg-" + i);
  if (el) el.outerHTML = segHtml(lesson.segments[i], i); else render();
  scrollEnd();
}
function appendSeg(i) {
  const out = $("transcript");
  if (out.querySelector(".empty")) out.innerHTML = "";
  out.insertAdjacentHTML("beforeend", segHtml(lesson.segments[i], i));
  scrollEnd();
}
function scrollEnd() { if (follow) requestAnimationFrame(() => { const o = $("transcript"); o.scrollTop = o.scrollHeight; }); }
function renderLive() {
  const t = [seg.pendingText, seg.partialText].filter(Boolean).join(" ");
  $("live").textContent = t;
  $("liveBox").hidden = !t;
  if (!t) { $("liveEn").textContent = ""; liveFor = ""; }
  else maybeTranslateLive(t);
}
// A rough English line for the sentence still being spoken, refreshed every few seconds while the translator is idle.
// The final translation replaces it when the sentence ends.
let liveId = 0, liveBusy = false, liveAt = -Infinity, liveFor = "";
function maybeTranslateLive(t) {
  if (!mtReady || liveBusy || inFlight.size || performance.now() - liveAt < 2500) return;
  if (t.split(" ").length < 4 || t === liveFor) return;
  liveBusy = true; liveAt = performance.now(); liveFor = t;
  mt.postMessage({ type: "translate", id: "live-" + (++liveId), text: t, model: MT_MODEL });
}
function renderHistory() {
  const sel = $("history");
  sel.innerHTML = `<option value="">Past lessons…</option>` + lessons.filter(l => l.segments.length).map(l =>
    `<option value="${l.id}">${esc(day(l.started))} ${esc(clock(l.started))} · ${l.segments.length} lines</option>`).join("");
}

// ---------- translation ----------
// "Allah" in place of "God", if chosen (Opus-MT writes "God" for الله)
const wording = t => $("allah").checked ? t.replace(/\bGod's\b/g, "Allah's").replace(/\bGod\b/g, "Allah").replace(/\bgods?\b(?= (?:bless|willing))/gi, "Allah") : t;
const mt = new Worker("mt-worker.js", { type: "module" });
mt.onerror = e => { e.preventDefault?.(); mt.onmessage({ data: { type: "error", text: e.message || "the translator didn't start" } }); };
let mtReady = false;
const inFlight = new Map();  // request id -> {lesson, index}
let reqId = 0;
function translate(l, i) {
  const id = ++reqId;
  inFlight.set(id, { l, i });
  mt.postMessage({ type: "translate", id, text: l.segments[i].ar, model: MT_MODEL });
}
function translateMissing(l) {
  const busy = new Set([...inFlight.values()].filter(v => v.l === l).map(v => v.i));
  l.segments.forEach((s, i) => { if (s.en == null && !busy.has(i)) translate(l, i); });
}
mt.onmessage = ev => {
  const m = ev.data;
  if (m.type === "progress") {
    if (m.starting) { setRow("mtState", "starting…"); return; }
    if ($("mtState").textContent.startsWith("loading from")) return;
    setRow("mtState", m.total ? `${Math.round(100 * m.loaded / m.total)}% of ${Math.round(m.total / 1e6)} MB` : "starting…");
  } else if (m.type === "ready") {
    mtReady = true; setRow("mtState", "ready ✓", true); checkReady();
    if (lesson) translateMissing(lesson);
  } else if (m.type === "result" && String(m.id).startsWith("live-")) {
    liveBusy = false;
    if (m.id === "live-" + liveId && !$("liveBox").hidden) $("liveEn").textContent = wording(m.text.trim()) + " …";
  } else if (m.type === "result") {
    const r = inFlight.get(m.id); inFlight.delete(m.id);
    if (!r) return;
    r.l.segments[r.i].en = wording(m.text.trim());
    saveLessons();
    if (r.l === lesson) updateSeg(r.i);
  } else if (m.type === "error") {
    if (String(m.id).startsWith("live-")) { liveBusy = false; return; }
    if (m.id) inFlight.delete(m.id);
    if (mtReady) return;  // one sentence failed; the translator itself is fine
    setRow("mtState", "error");
    $("mtErr").hidden = false;
    $("mtErr").textContent = "Translator error: " + m.text + (navigator.onLine ? "" : " (you're offline, and the translator isn't downloaded yet)");
    $("setup").hidden = false;
    $("download").hidden = false;
    $("download").disabled = false;
    $("download").textContent = "Try the download again";
  }
};
function loadMt(local) {
  if (mtReady) return;
  $("mtErr").hidden = true;
  setRow("mtState", local ? "loading from this iPad…" : "loading…");
  mt.postMessage({ type: "load", model: MT_MODEL });
}

// ---------- speech recognition ----------
const asr = new Worker("asr-worker.js");
let asrReady = false;
const seg = new Segmenter(({ ar }) => {
  if (!lesson) newLesson();
  lesson.segments.push({ ar, en: null, at: Date.now() });
  const i = lesson.segments.length - 1;
  appendSeg(i);
  $("liveEn").textContent = ""; liveFor = "";
  saveLessons();
  if (i === 0) renderHistory();
  if (mtReady) translate(lesson, i);
});
// a short sentence waits for the next one; after 5 s with nothing new it goes to the translator alone
setInterval(() => { if (seg.idle(5000)) { seg.flush(); renderLive(); } }, 1000);
asr.onmessage = ev => {
  const m = ev.data;
  if (m.type === "ready") { asrReady = true; setRow("asrState", "ready ✓", true); checkReady(); }
  else if (m.type === "events") { seg.handle(m.ev); renderLive(); }
  else if (m.type === "stopped") {
    seg.flush(); renderLive();
    if (fileRun) { fileRun = false; status("Done. The transcript is saved on this iPad."); }
  }
  else if (m.type === "error") { status("Speech recognition problem: " + esc(m.text)); setRow("asrState", "error"); }
};

async function fetchBytes(url, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const total = +r.headers.get("content-length") || 0;
  if (!r.body || !onProgress) return r.arrayBuffer();
  const reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onProgress(got, total);
  }
  return new Blob(parts).arrayBuffer();
}
// the Arabic model is split in two files (under 25 MB each, so they can be uploaded through GitHub's website)
const ASR_PARTS = ["ar.tzf.gz.part0", "ar.tzf.gz.part1"];
async function fetchParts(names, onProgress) {
  const got = names.map(() => 0);
  const bufs = await Promise.all(names.map((n, i) => fetchBytes(n, g => { got[i] = g; onProgress(got.reduce((a, b) => a + b, 0)); })));
  const out = new Uint8Array(bufs.reduce((a, b) => a + b.byteLength, 0));
  let o = 0;
  for (const b of bufs) { out.set(new Uint8Array(b), o); o += b.byteLength; }
  return out.buffer;
}
async function gunzip(buf) {  // a host may already have unpacked it (Content-Encoding): then it's used as it is
  const b = new Uint8Array(buf, 0, 2);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
async function loadAsr() {
  setRow("asrState", "loading…");
  const pick = async () => {
    const relaxed = await fetchBytes("tinyasr-relaxed.wasm").catch(() => null);
    return relaxed && WebAssembly.validate(relaxed) ? relaxed : fetchBytes("tinyasr.wasm");
  };
  const [wasm, asrGz, vadGz] = await Promise.all([
    pick(),
    fetchParts(ASR_PARTS, g => setRow("asrState", `${Math.min(99, Math.round(100 * g / (ASR_MB * 1048576)))}% of ${ASR_MB} MB`)),
    fetchBytes("silero_vad.onnx.gz"),
  ]);
  const [asrBuf, vad] = await Promise.all([gunzip(asrGz), gunzip(vadGz)]);
  asr.postMessage({ type: "init", wasm, asr: asrBuf, vad }, [wasm, asrBuf, vad]);
}

// ---------- setup ----------
function setRow(id, text, ok) { $(id).textContent = text; $(id).classList.toggle("ok", !!ok); }
function checkReady() {
  $("start").disabled = !asrReady;
  $("fileBtn").classList.toggle("disabled", !asrReady);
  $("download").hidden = asrReady && mtReady;
  showStorage();
  if (asrReady && mtReady) {
    $("setup").hidden = true;
    $("offline").hidden = false;
    if (!recording) status("Ready. Works with no internet.");
  }
}
// ---------- what's on this iPad ----------
const SHELL_CACHE = "dars-shell-" + APP_VERSION, BIG_CACHE = "dars-big-v1", MT_CACHE = "transformers-cache";
async function onIpad() {
  const has = async (cache, test) => {
    try { const c = await caches.open(cache); return (await c.keys()).some(r => test(r.url)); } catch { return false; }
  };
  return {
    asr: (await has(BIG_CACHE, u => u.endsWith("ar.tzf.gz.part1"))) && (await has(BIG_CACHE, u => u.endsWith("ar.tzf.gz.part0"))),
    mt: await has(MT_CACHE, u => u.startsWith(location.origin + "/hf/") && u.includes("decoder_model_merged_quantized")),
  };
}
async function showStorage() {
  try {
    const e = await navigator.storage.estimate();
    $("storage").textContent = `Dars uses ${Math.round(e.usage / 1048576)} MB on this iPad.`;
  } catch { $("storage").textContent = ""; }
}
// Old app versions and half-finished downloads; the models in use and this version stay.
async function removeOldCopies() {
  let n = 0;
  for (const k of await caches.keys()) {
    if (k === SHELL_CACHE || k === BIG_CACHE || k === MT_CACHE) continue;
    await caches.delete(k); n++;
  }
  const keep = /\/(ar\.tzf\.gz\.part[01]|silero_vad\.onnx\.gz|tinyasr(-relaxed)?\.wasm)$/;
  const big = await caches.open(BIG_CACHE);
  for (const r of await big.keys()) if (!keep.test(new URL(r.url).pathname)) { await big.delete(r); n++; }
  const mtc = await caches.open(MT_CACHE);
  // only the copies this version uses: the translator's files as they now come, through this site
  for (const r of await mtc.keys()) {
    const u = new URL(r.url);
    if (u.origin !== location.origin || !/opus-mt-ar-en|onnxruntime-web/.test(u.pathname)) { await mtc.delete(r); n++; }
  }
  await showStorage();
  status(n ? `Removed ${n} old file${n > 1 ? "s" : ""}. ${$("storage").textContent}` : "No old copies found. " + $("storage").textContent);
}
async function removeEverything() {
  if (!confirm("Remove Dars's downloaded models from this iPad? Your lesson transcripts stay. You'll need internet to download the models again.")) return;
  for (const k of await caches.keys()) await caches.delete(k);
  location.reload();
}

async function download() {
  $("download").disabled = true;
  status("Downloading. Keep this page open; it's about " + (ASR_MB + MT_MB + 3) + " MB in all.");
  try { await navigator.storage?.persist?.(); } catch {}
  loadMt();
  if (asrReady) return;
  try { await loadAsr(); } catch (e) { status("Download failed: " + esc(e.message)); $("download").disabled = false; setRow("asrState", "not downloaded"); }
}

// ---------- microphone ----------
// The mic at the device's own rate, resampled to 16 kHz in an AudioWorklet (the tinyasr demo's resampler), 40 ms pieces.
async function openMic(onChunk) {
  const processing = !$("raw").checked;  // the iPad's own noise suppression and gain, on unless turned off
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: processing, noiseSuppression: processing, autoGainControl: processing },
  });
  const ctx = new AudioContext();
  const proc = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("p",P)`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([proc], { type: "text/javascript" })));
  const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, "p");
  node.port.onmessage = ev => onChunk(ev.data);
  src.connect(node);
  if (ctx.state === "suspended") await ctx.resume();
  return { stream, ctx };
}

let recording = null, wakeLock = null, fileRun = false;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && recording) keepAwake();
});

async function start() {
  if (!asrReady) return;
  // carry on the lesson on screen if it's the latest one, in the same dialect; else start a new one
  if (!lesson || lesson !== lessons[0] || (lesson.segments.length && lesson.dialect !== $("dialect").value)) newLesson();
  seg.reset();
  asr.postMessage({ type: "start", lang: $("dialect").value, live: true, terms: $("terms").value.trim() });
  try {
    recording = await openMic(x => asr.postMessage({ type: "audio", x }, [x.buffer]));
  } catch (e) {
    asr.postMessage({ type: "stop" });
    status("The microphone didn't open: " + esc(e.message) + ". Allow the microphone for this site in Settings › Apps › Safari.");
    return;
  }
  const track = recording.stream.getAudioTracks()[0];
  track.onended = () => { if (recording) { stop(); status("The microphone stopped (the app may have gone to the background). Tap Start to continue."); } };
  keepAwake();
  $("start").textContent = "■ Stop"; $("start").classList.add("on");
  $("dialect").disabled = true;
  status(`Listening (${esc(dialectName($("dialect").value))}). Keep this app on screen.`);
}
function stop() {
  const r = recording; recording = null;
  if (r) { r.stream.getTracks().forEach(t => t.stop()); r.ctx.close(); }
  asr.postMessage({ type: "stop" });
  try { wakeLock?.release(); } catch {} wakeLock = null;
  $("start").textContent = "● Start"; $("start").classList.remove("on");
  $("dialect").disabled = false;
  status("Stopped. Your transcript is saved on this iPad.");
}

// A recorded lesson (any audio or video file Safari can play), fed through the same live path, faster than real time.
async function transcribeFile(file) {
  if (!asrReady || recording || fileRun) return;
  status("Reading " + esc(file.name) + "…");
  const tmp = new AudioContext(), dec = await tmp.decodeAudioData(await file.arrayBuffer()); tmp.close();
  const off = new OfflineAudioContext(1, Math.ceil(dec.duration * 16000), 16000);
  const s = off.createBufferSource(); s.buffer = dec; s.connect(off.destination); s.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  newLesson();
  seg.reset();
  fileRun = true;
  asr.postMessage({ type: "start", lang: $("dialect").value, live: false, terms: $("terms").value.trim() });
  for (let i = 0; i < pcm.length; i += 1600) asr.postMessage({ type: "audio", x: pcm.slice(i, i + 1600) });
  asr.postMessage({ type: "stop" });
  status(`Transcribing ${esc(file.name)} (${Math.round(dec.duration)} s of audio)…`);
}

// ---------- save / share ----------
function lessonText(l) {
  const head = `Arabic lesson, ${day(l.started)} ${clock(l.started)} (${dialectName(l.dialect)})\n\n`;
  return head + l.segments.map(s => {
    const terms = findTerms(s.ar).map(t => `${t.ar}: ${wording(t.en)}`).join("; ");
    return `[${clock(s.at)}]\n${s.ar}\n${s.en ?? "(not translated yet)"}\n${terms ? "Terms: " + terms + "\n" : ""}`;
  }).join("\n");
}
async function share() {
  if (!lesson || !lesson.segments.length) { status("Nothing to save yet."); return; }
  const name = `lesson-${new Date(lesson.started).toISOString().slice(0, 16).replace(/[T:]/g, "-")}.txt`;
  const file = new File([lessonText(lesson)], name, { type: "text/plain" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Arabic lesson" }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// ---------- wiring ----------
function boot() {
  $("dialect").innerHTML = DIALECTS.map(([c, n]) => `<option value="${c}">${n}</option>`).join("");
  $("dialect").value = store.get("dialect", "ar");
  $("dialect").onchange = () => store.set("dialect", $("dialect").value);
  $("terms").value = store.get("terms", "");
  $("terms").onchange = () => store.set("terms", $("terms").value);
  $("raw").checked = store.get("raw", false);
  $("raw").onchange = () => store.set("raw", $("raw").checked);
  $("allah").checked = store.get("allah", false);
  $("allah").onchange = () => store.set("allah", $("allah").checked);
  $("start").onclick = () => (recording ? stop() : start());
  $("download").onclick = download;
  $("share").onclick = share;
  $("cleanOld").onclick = () => removeOldCopies().catch(e => status("Couldn't remove old copies: " + esc(e.message)));
  $("cleanAll").onclick = () => removeEverything().catch(e => status("Couldn't remove the files: " + esc(e.message)));
  $("new").onclick = () => { if (recording) stop(); newLesson(); seg.reset(); renderLive(); status("New lesson."); };
  $("file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) transcribeFile(f).catch(err => status("Couldn't read that file: " + esc(err.message))); };
  $("history").onchange = e => {
    const l = lessons.find(x => x.id === e.target.value);
    if (l) { if (recording) stop(); lesson = l; seg.reset(); render(); renderLive(); if (mtReady) translateMissing(l); status(`Showing the lesson from ${esc(day(l.started))} ${esc(clock(l.started))}.`); }
    e.target.value = "";
  };
  $("del").onclick = () => {
    if (!lesson || !confirm("Delete this lesson's transcript from this iPad?")) return;
    lessons = lessons.filter(l => l !== lesson); lesson = null;
    store.set("lessons", lessons); renderHistory(); render();
  };
  const size = store.get("size", 19);
  document.documentElement.style.setProperty("--size", size + "px");
  $("bigger").onclick = () => bump(2); $("smaller").onclick = () => bump(-2);
  function bump(d) { const v = Math.max(13, Math.min(40, store.get("size", 19) + d)); store.set("size", v); document.documentElement.style.setProperty("--size", v + "px"); }
  $("view").value = store.get("view", "both");
  document.body.dataset.view = $("view").value;
  $("view").onchange = () => { store.set("view", $("view").value); document.body.dataset.view = $("view").value; };
  $("transcript").addEventListener("scroll", () => { const o = $("transcript"); follow = o.scrollHeight - o.scrollTop - o.clientHeight < 40; });

  lesson = lessons.find(l => l.segments.length) || null;
  renderHistory(); render();
  setRow("asrState", "not downloaded"); setRow("mtState", "not downloaded");
  $("asrSize").textContent = ASR_MB; $("mtSize").textContent = MT_MB;
  $("version").textContent = APP_VERSION;
  $("setup").hidden = false;
  // Each model that's already on this iPad loads from there by itself, with no download and no internet.
  onIpad().then(({ asr: a, mt: t }) => {
    if (a) { setRow("asrState", "loading from this iPad…"); loadAsr().catch(e => { status("Couldn't load the speech model: " + esc(e.message)); setRow("asrState", "not downloaded"); }); }
    if (t) loadMt(true);
    if (!a || !t) status("Download what's missing once, while you have internet.");
    else status("Loading from this iPad…");
    showStorage();
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(e => console.warn("sw", e));
}
boot();
