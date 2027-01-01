// Fixed English for names, honorifics, Islamic terms and du'a phrases, put into the sentence itself.
// Before translation each phrase found in the Arabic is swapped for a short marker (T1, T2…), which the translator
// copies through; after translation each marker is swapped for its English. So "أهل السنة" comes out as
// "Ahl al-Sunnah", not "the people of the Sun", and "ولا هما إلا فرجته" as "nor any worry except that You relieve
// it". Phrases come from real lessons; variants cover what the speech model writes for them.
import { norm } from "./terms.js";

const LIST = [
  // honorifics
  ["صلى الله عليه وسلم", "ﷺ"], ["صلى الله عليه وعلى آله وصحبه وسلم", "(peace and blessings be upon him, his family and his Companions)"],
  ["صلى الله عليه وعلى آله وسلم", "(peace and blessings be upon him and his family)"], ["صلى الله عليه وآله وسلم", "ﷺ"], ["عليه الصلاة والسلام", "ﷺ"], ["عليه السلام", "(peace be upon him)"],
  ["رضي الله تعالى عنه", "(may Allah be pleased with him)"], ["رضي الله عنه", "(may Allah be pleased with him)"],
  ["رضي الله تعالى عنها", "(may Allah be pleased with her)"], ["رضي الله عنها", "(may Allah be pleased with her)"],
  ["رضي الله تعالى عنهم", "(may Allah be pleased with them)"], ["رضي الله عنهم", "(may Allah be pleased with them)"],
  ["رضي الله تعالى عنهما", "(may Allah be pleased with them both)"], ["رضي الله عنهما", "(may Allah be pleased with them both)"],
  ["رحمه الله تعالى", "(may Allah have mercy on him)"], ["رحمه الله", "(may Allah have mercy on him)"],
  ["رحمهم الله", "(may Allah have mercy on them)"], ["سبحانه وتعالى", "(glorified and exalted is He)"],
  ["عز وجل", "the Mighty and Majestic"], ["تبارك وتعالى", "(blessed and exalted is He)"], ["الله تعالى", "Allah the Exalted"],
  // du'a and set phrases
  ["الحمد لله رب العالمين", "all praise is for Allah, Lord of the worlds"], ["الحمد لله", "all praise is for Allah"],
  ["والصلاة والسلام على رسول الله", "and blessings and peace be upon the Messenger of Allah"],
  ["والصلاة والسلام على نبينا محمد", "and blessings and peace be upon our Prophet Muhammad"],
  ["اللهم اغفر للحاضرين والحاضرات والسامعين والسامعات", "O Allah, forgive the men and women present and the men and women listening"],
  ["لا تدع لنا في مقامنا هذا ذنبا إلا غفرته", "do not leave for us, in this gathering of ours, any sin except that You forgive it"],
  ["لا تدع في مقامنا هذا ذنبا إلا غفرته", "do not leave, in this gathering of ours, any sin except that You forgive it"],
  ["لا تتبع في مقامنا هذا ذنبا إلا غفرته", "do not leave, in this gathering of ours, any sin except that You forgive it"],
  ["ذنبا إلا غفرته", "any sin except that You forgive it"],
  ["ولا هما إلا فرجته", "nor any worry except that You relieve it"], ["ولا هم إلا فرجته", "nor any worry except that You relieve it"],
  ["ولا غما إلا فرجته", "nor any grief except that You relieve it"], ["ولا كربا إلا فرجته", "nor any distress except that You relieve it"],
  ["ولا دينا إلا قضيته", "nor any debt except that You settle it"], ["ولا زيد إلا قضيته", "nor any debt except that You settle it"],
  ["ولا دين إلا قضيته", "nor any debt except that You settle it"], ["ولا مريضا إلا شفيته", "nor any sick person except that You cure them"],
  ["إلا قضيتها", "except that You fulfil it"], ["فرجته", "You relieve it"],
  ["رب العالمين", "Lord of the worlds"], ["بارك الله فيكم", "may Allah bless you"], ["بارك الله فيك", "may Allah bless you"],
  ["جزاكم الله خيرا", "may Allah reward you with good"], ["جزاك الله خيرا", "may Allah reward you with good"],
  ["إن شاء الله", "if Allah wills"], ["الله أكبر", "Allah is the Greatest"], ["سبحان الله", "glory be to Allah"],
  ["لا إله إلا الله", "none has the right to be worshipped but Allah"], ["لا حول ولا قوة إلا بالله", "there is no might nor power except with Allah"],
  ["نسأل الله العظيم", "we ask Allah the Almighty"], ["نسأل الله", "we ask Allah"], ["اللهم", "O Allah"], ["يا جماعة", "everyone"],
  // people of knowledge and groups
  ["أهل السنة والجماعة", "Ahl al-Sunnah wal-Jama'ah"], ["أهل السنة", "Ahl al-Sunnah"], ["أهل البدع", "the people of innovation"],
  ["أهل البدعة", "the people of innovation"], ["أهل الحديث", "the people of hadith"], ["أهل العلم", "the scholars"],
  ["الكتاب والسنة", "the Quran and the Sunnah"], ["القرآن والسنة", "the Quran and the Sunnah"], ["سنة النبي", "the Sunnah of the Prophet"],
  ["سنة رسول الله", "the Sunnah of the Messenger of Allah"], ["سنتي", "my Sunnah"], ["سنته", "his Sunnah"],
  ["البدعة", "innovation (bid'ah)"], ["البدع", "innovations"], ["بدعة", "an innovation"], ["المبتدعة", "the innovators"],
  ["السلف الصالح", "the righteous Salaf"], ["السلف", "the Salaf"], ["الصحابة", "the Companions"], ["صحابي", "a Companion"],
  ["التابعين", "the Successors"], ["أم المؤمنين", "the Mother of the Believers"], ["رسول الله", "the Messenger of Allah"],
  ["هذا الحديث", "this hadith"], ["الحديث", "the hadith"], ["الأحاديث", "the hadiths"], ["أحاديث", "hadiths"],
  // names
  ["عائشة", "Aisha"], ["ابن عمر", "Ibn Umar"], ["عبد الله بن عمر", "Abdullah ibn Umar"], ["ابن مسعود", "Ibn Mas'ud"],
  ["عبد الله بن مسعود", "Abdullah ibn Mas'ud"], ["ابن عباس", "Ibn Abbas"], ["معاذ بن جبل", "Mu'adh ibn Jabal"],
  ["أبو مسعود البدري", "Abu Mas'ud al-Badri"], ["أبو مسعود", "Abu Mas'ud"], ["أبي مسعود", "Abu Mas'ud"],
  ["أبو سعيد الخدري", "Abu Sa'id al-Khudri"], ["أبو سعيد الخضري", "Abu Sa'id al-Khudri"], ["أبي سعيد الخدري", "Abu Sa'id al-Khudri"],
  ["أبو هريرة", "Abu Hurayrah"], ["أبي هريرة", "Abu Hurayrah"], ["أبو بكر", "Abu Bakr"], ["أبي بكر", "Abu Bakr"],
  ["عمر بن الخطاب", "Umar ibn al-Khattab"], ["علي بن أبي طالب", "Ali ibn Abi Talib"], ["الإمام مالك", "Imam Malik"],
  ["الإمام أحمد", "Imam Ahmad"], ["الإمام الشافعي", "Imam al-Shafi'i"], ["البخاري", "al-Bukhari"], ["صحيح البخاري", "Sahih al-Bukhari"],
  ["صحيح مسلم", "Sahih Muslim"], ["أبو داود", "Abu Dawud"], ["أبي داود", "Abu Dawud"], ["الترمذي", "al-Tirmidhi"],
  // worship and the calendar
  ["صلاة الضحى", "the Duha prayer"], ["صلاة الفجر", "the Fajr prayer"], ["صلاة الظهر", "the Dhuhr prayer"], ["صلاة العصر", "the Asr prayer"],
  ["صلاة المغرب", "the Maghrib prayer"], ["صلاة العشاء", "the Isha prayer"], ["خطبة الجمعة", "the Friday sermon"],
  ["ذي القعدة", "Dhu al-Qa'dah"], ["ذو القعدة", "Dhu al-Qa'dah"], ["ذي الحجة", "Dhu al-Hijjah"], ["ذو الحجة", "Dhu al-Hijjah"],
  ["العمرة", "Umrah"], ["عمرة", "an Umrah"],
];

const PREFIX = /^(?:[وف]?(?:[بلك])?)/;
const ENTRIES = LIST.map(([ar, en]) => ({ words: norm(ar).split(/\s+/), en }))
  .sort((a, b) => b.words.length - a.words.length);
const clean = t => norm(t).replace(/[^\u0621-\u064A]/g, "");

// the prefix letters before word on this token ("" for none), or null when it isn't this word
function prefixOf(token, word) {
  const t = clean(token);
  if (t === word) return "";
  const m = PREFIX.exec(t)[0];
  for (let k = 1; k <= m.length; k++) {
    const rest = t.slice(k);
    if (rest === word) return t.slice(0, k);
    if (word.startsWith("ال") && rest === "ل" + word.slice(2) && t[k - 1] === "ل") return t.slice(0, k);  // لل
  }
  return null;
}

// Arabic with markers in place of known phrases, and the English for each marker.
export function protect(arabic) {
  const tokens = (arabic || "").split(/\s+/).filter(Boolean);
  const fills = [], first = new Set();
  const out = [];
  for (let i = 0; i < tokens.length;) {
    let hit = null;
    for (const e of ENTRIES) {
      if (i + e.words.length > tokens.length) continue;
      const pre = prefixOf(tokens[i], e.words[0]);
      if (pre === null) continue;
      let ok = true;
      for (let j = 1; j < e.words.length && ok; j++) ok = clean(tokens[i + j]) === e.words[j];
      if (ok) { hit = { e, pre }; break; }
    }
    if (!hit) { out.push(tokens[i]); i++; continue; }
    const last = tokens[i + hit.e.words.length - 1];
    const punct = (last.match(/[^\u0621-\u064A\u064B-\u065F\u0670\u0640]+$/) || [""])[0];  // keep ، . ؟ after it
    const prev = out[out.length - 1];
    if (!hit.pre && prev && /^T\d+$/.test(prev)) {
      // two phrases in a row ("رسول الله صلى الله عليه وسلم") share one marker: the translator drops markers side by side
      fills[fills.length - 1] += " " + hit.e.en;
      out[out.length - 1] = prev + punct;
    } else {
      fills.push(hit.e.en);
      if (out.length === 0) first.add(fills.length);
      out.push((hit.pre ? hit.pre + " " : "") + "T" + fills.length + punct);
    }
    i += hit.e.words.length;
  }
  fills.first = first;  // markers that open the sentence
  return { text: out.join(" "), fills };
}

// English with each marker swapped for its phrase. The translator sometimes drops a marker: one that opened the
// sentence goes back at its start; any other is lost from the sentence (the term line under it still shows the
// term). A doubled marker is filled twice.
export function restore(english, fills) {
  if (!fills.length) return english;
  const seen = new Set();
  let t = english.replace(/\b[Tt] ?(\d{1,2})\b/g, (m, n) => { seen.add(+n); return fills[+n - 1] ?? m; });
  const lead = [...(fills.first || [])].filter(n => !seen.has(n)).map(n => fills[n - 1]);
  if (lead.length) t = lead.join(" ") + ", " + t.charAt(0).toLowerCase() + t.slice(1);
  t = t.replace(/\b(the|a|an) (the|a|an)\b/gi, "$2").replace(/\(\s*\(/g, "(").replace(/\)\s*\)/g, ")")
    .replace(/\s+([,.;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Words no lesson should show: the translator sometimes turns a du'a phrase into something crude.
const CRUDE = /\b(pussy|pussies|vaginas?|vaginal|penis(es)?|dicks?|cocks?|cunts?|fuck\w*|shit\w*|bitch\w*|whores?|sluts?|genitals?|genitalia)\b/gi;
export function decent(english) {
  return english.replace(CRUDE, "[unclear]");
}
