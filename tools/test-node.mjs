// Runs the app's speech worker (asr-worker.js + tinyasr WebAssembly) and segmenter in Node, on a raw audio file
// (16 kHz mono float32, e.g. `ffmpeg -i lesson.mp3 -ar 16000 -ac 1 -f f32le lesson.f32`), fed in 100 ms pieces
// like the microphone. Prints each segment the app would send for translation.
// Usage: node tools/test-node.mjs lesson.f32 [dialect]
import fs from "node:fs";
import vm from "node:vm";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Segmenter } from "../segmenter.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [audioPath, lang = "ar", terms = ""] = process.argv.slice(2);
if (!audioPath) { console.error("usage: node tools/test-node.mjs audio.f32 [dialect]"); process.exit(1); }

const out = [];
const ctx = { postMessage: m => out.push(m), performance, TextDecoder, TextEncoder, WebAssembly, console, Uint8Array, Float32Array };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "asr-worker.js"), "utf8"), ctx);
const send = m => ctx.onmessage({ data: m });
const take = () => out.splice(0);

const wasm = fs.readFileSync(path.join(root, "tinyasr.wasm"));
const asr = zlib.gunzipSync(Buffer.concat(["ar.tzf.gz.part0", "ar.tzf.gz.part1"].map(f => fs.readFileSync(path.join(root, f)))));
const vad = zlib.gunzipSync(fs.readFileSync(path.join(root, "silero_vad.onnx.gz")));
let t = performance.now();
send({ type: "init", wasm, asr, vad });
const ready = take();
if (ready[0]?.type !== "ready") { console.error(ready); process.exit(1); }
console.log(`loaded in ${((performance.now() - t) / 1000).toFixed(2)} s; dialects: ${ready[0].langs.join(", ")}`);

const segments = [];
const seg = new Segmenter(s => { segments.push(s); console.log(`[${s.start.toFixed(1)}-${s.end.toFixed(1)} s] ${s.ar}`); });
const b = fs.readFileSync(audioPath);
const pcm = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
send({ type: "start", lang, live: false, terms });
t = performance.now();
for (let i = 0; i < pcm.length; i += 1600) {
  send({ type: "audio", x: pcm.slice(i, i + 1600) });
  for (const m of take()) { if (m.type === "events") seg.handle(m.ev); else if (m.type === "error") throw new Error(m.text); }
}
send({ type: "stop" });
for (const m of take()) { if (m.type === "events") seg.handle(m.ev); else if (m.type === "stopped") seg.flush(); }
const sec = pcm.length / 16000;
console.log(`${segments.length} segments from ${sec.toFixed(1)} s of audio in ${((performance.now() - t) / 1000).toFixed(2)} s (one thread)`);
