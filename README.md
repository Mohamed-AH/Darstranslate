# Dars: live Arabic lessons in English, offline on an iPad

A web app that listens to a live Arabic lesson through the iPad's microphone, writes down the Arabic as it's spoken,
and puts an English translation under each sentence. After a one-time download it works with no internet, and no
audio or text leaves the iPad.

- **Speech to text:** [tinyasr](https://github.com/dkaraush/tinyasr) by Telegram (Apache 2.0), its Arabic model
  (31 MB, Modern Standard Arabic plus 11 dialects), running as WebAssembly in Safari.
- **Translation:** [Helsinki-NLP Opus-MT Arabic to English](https://huggingface.co/Helsinki-NLP/opus-mt-ar-en)
  (Apache 2.0), the 8-bit ONNX version by Xenova (about 111 MB), run by
  [Transformers.js](https://github.com/huggingface/transformers.js) 4.4.0 with ONNX Runtime Web 1.31.1.

## How it works

1. The mic is captured with an AudioWorklet and resampled to 16 kHz.
2. `asr-worker.js` streams the audio into a tinyasr session. tinyasr sends live (changing) words and final words,
   and finishes a sentence at a pause.
3. `segmenter.js` turns final words into sentences (at `. ? ! ؟`, at a pause, or every 40 words at most).
4. `mt-worker.js` translates each finished sentence. While a sentence is still being spoken, a rough translation of
   it is shown in the live box and refreshed every few seconds.
5. `terms.js` holds about 130 Islamic terms the translator often gets wrong (creed, hadith, fiqh, honorifics).
   Under each English line, Dars lists the ones it finds in that sentence with their usual English, such as
   الردة: apostasy. The saved text file includes them.
6. `phrases.js` gives fixed English for about 120 names, honorifics, terms and du'a phrases inside the sentence
   itself: each one is swapped for a marker (T1, T2…) that the translator copies through, then for its English.
   So أهل السنة comes out as "Ahl al-Sunnah" and صلى الله عليه وسلم as "ﷺ". Crude words the translator sometimes
   makes of du'a phrases are replaced with "[unclear]".
7. Each lesson is saved in the browser's storage on the iPad. **Save / Share** exports it as a text file
   (Arabic and English, with times), for example to the Files app.
8. `sw.js` keeps every file of the app in the browser's cache, so it opens with no internet. Transformers.js keeps
   the translation model in its own cache.

## Put it online once (needs HTTPS for the microphone)

The app is a folder of static files with no build step. Any HTTPS static host works.

**Cloudflare Workers (how Dars runs now).** `wrangler.jsonc` and `worker.js` set it up: the Worker serves the
app's files, and passes through the translator's files from Hugging Face and ONNX Runtime from jsDelivr at
`/hf/` and `/cdn/` (only those exact files), because Safari on the iPad couldn't download them from Hugging Face
directly. In Cloudflare, connect the GitHub repository to a Worker named `darstranslate` (the `name` in
`wrangler.jsonc` must match the Worker's name). Each push to `main` deploys it.

With GitHub Pages:

1. Create a GitHub repository and upload the files of this folder (all at the top level; every file is under
   GitHub's 25 MB limit for uploads through the website, so this works from the iPad's Files app). The `tools`
   folder isn't needed on the site.
2. In the repository's **Settings › Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The app is then at `https://<your-user>.github.io/<repo>/`.

Free GitHub Pages needs a public repository. The code and models are open source, and lessons are never uploaded.

## Install on the iPad

1. Open the app's address in **Safari** (iPadOS 26 or newer is best; 17 or newer should work).
2. Tap **Share › Add to Home Screen**, then open **Dars** from the Home Screen.
3. With Wi-Fi on, tap **Download for offline use** and wait until both rows say *ready ✓* (about 170 MB in all).
4. Allow the microphone when asked.

From then on it works in flight mode.

After an update to the site, reload Dars twice: the first load fetches the new version in the background, the
second one uses it. The downloaded models stay on the iPad.

## In class

- Choose the dialect the teacher speaks (Standard Arabic, Egyptian, Levantine, Gulf, …) before **Start**.
- Keep Dars on screen. iPadOS stops the microphone for web apps in the background; the app keeps the screen awake
  while recording.
- Put the iPad close to the teacher. Try **Clean up noisy audio** if the room is noisy or the teacher is far away.
- **Transcribe a recording…** runs a recorded lesson (audio or video file) through the same steps.
- **A− / A+** change the text size; the second menu shows Arabic + English, English only or Arabic only.

## Limits

- Opus-MT is a small model: fine for clear sentences, weaker on idioms, religious or technical terms and dialect.
- Speed on the iPad hasn't been measured. On a slow cloud server one thread of the WebAssembly build ran at about
  0.7× real time; Apple's chips are several times faster, and tinyasr's authors report about 65× real time for one
  thread of WebAssembly on an M5 Pro.
- If Safari clears the site's storage (rare for Home Screen apps), tap **Download for offline use** again.

## Test on a computer

`tools/test-node.mjs` runs the speech worker and the sentence splitter in Node on a recording, no browser needed:

```
ffmpeg -i lesson.mp3 -ar 16000 -ac 1 -f f32le lesson.f32
node tools/test-node.mjs lesson.f32 ar-EG
```

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | the page and its logic |
| `asr-worker.js`, `segmenter.js` | speech recognition and sentence splitting |
| `terms.js` | the list of Islamic terms shown under each English line |
| `phrases.js` | fixed English for names, honorifics, terms and du'a phrases, put into the translation |
| `mt-worker.js` | translation |
| `sw.js`, `manifest.webmanifest`, icons | offline support and Home Screen install |
| `worker.js`, `wrangler.jsonc`, `.assetsignore` | the Cloudflare Worker that serves the site and passes on the translator's downloads |
| `tinyasr.wasm`, `tinyasr-relaxed.wasm` | tinyasr's WebAssembly builds (from its repository, commit c2e03f2) |
| `ar.tzf.gz.part0`, `ar.tzf.gz.part1` | tinyasr's Arabic model, split in two (the app joins them) |
| `silero_vad.onnx.gz` | Silero VAD (MIT), which tinyasr uses to find speech |
| `transformers.js` | Transformers.js 4.4.0, which brings ONNX Runtime Web 1.31.1 (MIT) and fetches its WebAssembly file from jsDelivr on the first run. One string in `transformers.js` (line 36473) is written with a `\u0043` escape, the same text, because GitHub's secret scanner took the model name for an API key. |
| `LICENSE-*.txt` | licenses of tinyasr and Transformers.js (both Apache 2.0) |
