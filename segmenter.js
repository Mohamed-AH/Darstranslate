// Turns tinyasr's event stream into sentence-sized segments for translation.
// tinyasr events: {type:"commit", words:[{text,start,end}]}  final words, appended
//                 {type:"partial", open:[...], tail:[...]}    words not final yet (replace the previous partial)
//                 {type:"eou", at, p}                         end of turn at a pause (p > 0.5: the sentence ends)
// A segment is closed at a sentence end (. ? ! ؟) or an end of turn once it has MIN_WORDS words, at a paragraph
// break, when it grows long, or by the app when nothing new has come for a few seconds. Fragments of a sentence
// translate badly on their own, so short pieces are joined to the next.

const END = /[.!?؟。]["'»”)\]]*$/;     // a word that ends a sentence
const CUT = /(\.\.\.|…)["'»”)\]]*$/;   // tinyasr's "cut off mid-thought" mark: not an end
const SOFT = /[,،;؛:]["'»”)\]]*$/;     // a place to split a long run-on sentence
export const MAX_WORDS = 40;           // Opus-MT translates short sentences best
export const MIN_WORDS = 7;            // a shorter "sentence" waits for the next one (the app flushes it after a pause)

export class Segmenter {
  constructor(onSegment) {
    this.onSegment = onSegment;  // ({ar, start, end}) => void
    this.words = [];             // committed, not yet sent
    this.partial = [];           // words still changing
    this.lastChange = Date.now();
  }

  handle(events) {
    for (const e of events) {
      if (e.type === "commit") {
        for (const w of this.#guard(e.words)) this.#add(w);
        this.partial = [];
        if (e.words.length) this.lastChange = Date.now();
      } else if (e.type === "partial") {
        this.partial = [...(e.open || []), ...(e.tail || [])];
        if (this.partial.length) this.lastChange = Date.now();
      } else if (e.type === "eou") {
        if (e.p > 0.5 && this.words.length >= MIN_WORDS) this.flush();
      } else if (e.type === "replace") {
        // only sent when the paragraph model is loaded (this app doesn't load it); ignore
      }
    }
  }

  // The final pass re-hears each sentence and can leave out stretches it takes for silence. When it writes far
  // fewer words than the live text showed for the same stretch of time, the live words are kept instead.
  #guard(words) {
    if (!words.length || !this.partial.length) return words;
    const s = words[0].start - 0.3, e = words[words.length - 1].end + 0.3;
    const live = this.partial.filter(w => w.start >= s && w.end <= e && (w.text || "").trim());
    if (live.length >= words.length * 1.5 && live.length - words.length >= 4) {
      this.replaced = (this.replaced || 0) + 1;
      return live;
    }
    return words;
  }

  #add(w) {
    const t = (w.text || "").trim();
    if (!t) { if (/\n/.test(w.text || "")) this.flush(); return; }
    this.words.push({ text: t, start: w.start, end: w.end });
    if (END.test(t) && !CUT.test(t) && this.words.length >= MIN_WORDS) { this.flush(); return; }
    if (this.words.length >= MAX_WORDS) {
      // split at the last comma in the second half, else here
      let k = -1;
      for (let i = this.words.length - 1; i >= MAX_WORDS / 2; i--) if (SOFT.test(this.words[i].text)) { k = i; break; }
      this.flush(k >= 0 ? k + 1 : this.words.length);
    }
  }

  // close the pending words (or the first n of them) as a segment
  flush(n = this.words.length) {
    if (!n) return;
    const ws = this.words.splice(0, n);
    this.onSegment({ ar: ws.map(w => w.text).join(" "), start: ws[0].start, end: ws[ws.length - 1].end });
  }

  // nothing new for ms milliseconds and words waiting: the speaker has paused
  idle(ms) { return this.words.length > 0 && !this.partial.length && Date.now() - this.lastChange > ms; }

  // text not yet sent for translation: committed words, then the words still changing
  get pendingText() { return this.words.map(w => w.text).join(" "); }
  get partialText() { return this.partial.map(w => w.text).join(" "); }
  reset() { this.words = []; this.partial = []; }
}
