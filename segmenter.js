// Turns tinyasr's event stream into sentence-sized segments for translation.
// tinyasr events: {type:"commit", words:[{text,start,end}]}  final words, appended
//                 {type:"partial", open:[...], tail:[...]}    words not final yet (replace the previous partial)
//                 {type:"eou", at, p}                         end of turn at a pause (p > 0.5: the sentence ends)
// A segment is closed at a sentence end (. ? ! ؟), at an end of turn, at a paragraph break, or when it grows long.

const END = /[.!?؟。]["'»”)\]]*$/;     // a word that ends a sentence
const CUT = /(\.\.\.|…)["'»”)\]]*$/;   // tinyasr's "cut off mid-thought" mark: not an end
const SOFT = /[,،;؛:]["'»”)\]]*$/;     // a place to split a long run-on sentence
export const MAX_WORDS = 40;           // Opus-MT translates short sentences best

export class Segmenter {
  constructor(onSegment) {
    this.onSegment = onSegment;  // ({ar, start, end}) => void
    this.words = [];             // committed, not yet sent
    this.partial = [];           // words still changing
  }

  handle(events) {
    for (const e of events) {
      if (e.type === "commit") {
        for (const w of e.words) this.#add(w);
        this.partial = [];
      } else if (e.type === "partial") {
        this.partial = [...(e.open || []), ...(e.tail || [])];
      } else if (e.type === "eou") {
        if (e.p > 0.5) this.flush();
      } else if (e.type === "replace") {
        // only sent when the paragraph model is loaded (this app doesn't load it); ignore
      }
    }
  }

  #add(w) {
    const t = (w.text || "").trim();
    if (!t) { if (/\n/.test(w.text || "")) this.flush(); return; }
    this.words.push({ text: t, start: w.start, end: w.end });
    if (END.test(t) && !CUT.test(t)) { this.flush(); return; }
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

  // text not yet sent for translation: committed words, then the words still changing
  get pendingText() { return this.words.map(w => w.text).join(" "); }
  get partialText() { return this.partial.map(w => w.text).join(" "); }
  reset() { this.words = []; this.partial = []; }
}
