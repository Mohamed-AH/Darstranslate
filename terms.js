// Islamic terms the translator often gets wrong (common words it gets right, like prayer or the Prophet, are left out; "the hadith" stays, since it often writes "the talk"), with their usual English. Dars shows the ones it finds in a
// sentence under that sentence's English, so a reader sees "الردة: apostasy" even when the machine wrote "lobby".
// Each entry: Arabic as usually written (with ال where it's normally used), English. Matching ignores diacritics,
// hamza forms, ة/ه and ى/ي, the prefixes و ف ب ل ك, and ال (an entry with ال also matches the word without it,
// unless it's marked "exact" because the bare word means something else).
const LIST = [
  // creed
  ["أصل الإيمان", "the foundation of faith (its minimum, without which one is not a Muslim)"],
  ["كمال الإيمان", "the perfection of faith"], ["الإيمان الكامل", "complete faith"],
  ["الاسم المطلق", "the unqualified name (full, complete faith)"], ["الإيمان المطلق", "complete faith (in full)"],
  ["مطلق الإيمان", "the basic level of faith"], ["الإحسان", "ihsan (excellence in worship)"],
  ["التوحيد", "tawhid (the oneness of Allah)"], ["الشرك", "shirk (associating partners with Allah)"],
  ["الكفر", "kufr (disbelief)"], ["كافر", "disbeliever"], ["الكفار", "the disbelievers"],
  ["النفاق", "hypocrisy"], ["المنافق", "hypocrite"], ["المنافقين", "the hypocrites"],
  ["الردة", "apostasy (leaving Islam)"], ["المرتد", "apostate"], ["البدعة", "bid'ah (innovation in religion)"],
  ["البدع", "innovations in religion"], ["المعصية", "sin, disobedience"], ["المعاصي", "sins"],
  ["الكبيرة", "a major sin"], ["الكبائر", "the major sins"], ["الصغيرة", "a minor sin"], ["الصغائر", "minor sins"],
  ["الذنب", "sin"], ["الذنوب", "sins"], ["التوبة", "repentance"], ["الاستغفار", "asking Allah's forgiveness"],
  ["التكفير", "takfir (declaring a Muslim a disbeliever)"], ["العقيدة", "creed ('aqidah)"],
  ["الأسماء والصفات", "the Names and Attributes of Allah"], 
  ["القضاء والقدر", "divine decree and predestination"], ["الإيمان بالقدر", "belief in divine decree"], ["الغيب", "the unseen"], ["الآخرة", "the Hereafter"], ["الشفاعة", "intercession"],
  ["الوعد", "the promise (of reward)"], ["الوعيد", "the threat (of punishment)"], ["الولاء والبراء", "loyalty and disavowal"],
  ["المرجئة", "the Murji'ah (a sect: deeds are not part of faith)"], ["الخوارج", "the Khawarij (a sect: major sins make one a disbeliever)"],
  ["المعتزلة", "the Mu'tazilah"], ["الأشاعرة", "the Ash'aris"], ["الجهمية", "the Jahmiyyah"],
  ["أهل السنة والجماعة", "Ahl al-Sunnah wal-Jama'ah"], ["أهل السنة", "Ahl al-Sunnah"], ["السلف", "the Salaf (the early generations)"],
  ["الصحابة", "the Companions"], ["التابعين", "the Successors (Tabi'un)"], 
  ["الشهادتين", "the two testimonies of faith"], ["الإخلاص", "sincerity"],
  ["الرياء", "showing off in worship"], ["التقوى", "taqwa (mindfulness of Allah)"], ["الأعمال", "deeds"],
  ["النية", "intention"], ["الذكر", "dhikr (remembrance of Allah)"],
  // hadith
  ["الحديث", "the hadith"], ["ألفاظ الحديث", "the wording of the hadith"], ["التأويل", "ta'wil (interpreting a text other than its apparent meaning)"],
  ["الظاهر", "the apparent (literal) meaning"], ["المحكم", "clear in meaning (muhkam)"], ["المتشابه", "ambiguous in meaning (mutashabih)"],
  ["الإسناد", "chain of narrators (isnad)"], ["السند", "chain of narrators"],
  ["المتن", "text of the hadith (matn)"], ["الراوي", "narrator"], ["متفق عليه", "agreed upon (by al-Bukhari and Muslim)"],
  ["أخرجه", "reported by"], ["رواه", "narrated by"], ["حديث صحيح", "an authentic (sahih) hadith"],
  ["حديث حسن", "a good (hasan) hadith"], ["حديث ضعيف", "a weak (da'if) hadith"], ["حديث موضوع", "a fabricated hadith"],
  ["مرفوع", "attributed to the Prophet ﷺ"], ["موقوف", "a Companion's own words (mawquf)"],
  ["صحيح البخاري", "Sahih al-Bukhari"], ["صحيح مسلم", "Sahih Muslim"], ["أبي داود", "Abu Dawud"], ["أبو داود", "Abu Dawud"],
  ["الترمذي", "al-Tirmidhi"], ["النسائي", "al-Nasa'i"], ["ابن ماجه", "Ibn Majah"], ["مسند أحمد", "Musnad Ahmad"],
  // honorifics and phrases
  ["صلى الله عليه وسلم", "peace and blessings be upon him (ﷺ)"], ["عليه السلام", "peace be upon him"],
  ["رضي الله عنه", "may Allah be pleased with him"], ["رضي الله عنها", "may Allah be pleased with her"],
  ["رضي الله عنهم", "may Allah be pleased with them"], ["رضي الله عنهما", "may Allah be pleased with them both"],
  ["رحمه الله", "may Allah have mercy on him"], ["رحمهم الله", "may Allah have mercy on them"],
  ["سبحانه وتعالى", "glorified and exalted is He"], ["عز وجل", "the Mighty and Majestic"], ["تبارك وتعالى", "blessed and exalted is He"],
  ["إن شاء الله", "if Allah wills"], ["الحمد لله", "all praise is for Allah"], ["بارك الله فيكم", "may Allah bless you"], ["بارك الله فيك", "may Allah bless you"],
  ["جزاك الله خيرا", "may Allah reward you with good"], ["جزاكم الله خيرا", "may Allah reward you all with good"], ["بسم الله", "in the name of Allah"],
  ["سبحان الله", "glory be to Allah"], ["الله أكبر", "Allah is the Greatest"], ["لا إله إلا الله", "none has the right to be worshipped but Allah"],
  ["رسول الله", "the Messenger of Allah ﷺ"], 
  // fiqh and usul
  ["الفقه", "fiqh (jurisprudence)"], ["الواجب", "obligatory"], ["الفرض", "obligatory (fard)"], ["المستحب", "recommended"],
  ["المباح", "permissible"], ["المكروه", "disliked (makruh)"], ["الحرام", "forbidden (haram)"], ["الحلال", "lawful (halal)"],
  ["الطهارة", "purification"], ["الوضوء", "wudu (ablution)"], ["الغسل", "ghusl (full ritual bath)"], ["التيمم", "tayammum (dry ablution)"],
  ["الزكاة", "zakat (obligatory charity)"], 
  ["العمرة", "Umrah"], ["العدة", "'iddah (waiting period)"], ["الحدود", "prescribed punishments (hudud)"],
  ["القصاص", "retribution in kind (qisas)"], ["الربا", "riba (usury, interest)"], ["الإجماع", "scholarly consensus (ijma')"],
  ["القياس", "analogy (qiyas)"], ["الاجتهاد", "ijtihad (independent reasoning)"], ["الفتوى", "fatwa (religious ruling)"],
  ["الكتاب والسنة", "the Quran and the Sunnah"], ["الدليل", "evidence (proof from the texts)"], ["الأدلة", "the evidences"],
  ["المجمل", "general, not detailed (mujmal)"], ["المجملة", "general, not detailed (mujmal)"], ["المفصل", "detailed"],
  ["العموميات", "general statements"], ["الناسخ والمنسوخ", "the abrogating and the abrogated"],
  // Quran
  ["التفسير", "tafsir (explanation of the Quran)"], ["التجويد", "tajwid (rules of recitation)"],
];
// words whose bare form (without ال) means something else
const EXACT = new Set(["الحديث", "الظاهر", "المحكم", "المتشابه", "الذكر", "الحدود", "الفرض", "الواجب", "الحرام", "الحلال", "الغيب", "النية", "الوعد", "الدليل", "المجمل", "العدة", "الآخرة", "الأعمال", "السند", "المتن", "الراوي", "المفصل"]);

export const norm = s => s.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const PREFIX = /^(?:[وف]?(?:[بلك])?)/;

// every way a word can appear: as written, with ال dropped (unless exact), and after the prefixes
function forms(word, exact) {
  const w = norm(word);
  const out = new Set([w]);
  if (w.startsWith("ال")) { out.add("ل" + w.slice(2)); if (!exact) out.add(w.slice(2)); }  // لل after ل
  return out;
}
const ENTRIES = LIST.map(([ar, en]) => ({ ar, en, words: norm(ar).split(/\s+/), exact: EXACT.has(ar) }));

// one token against one word of an entry; prefixes and dropping ال are allowed on the first word only
export function matches(token, word, first, exact) {
  const t = norm(token).replace(/[^\u0621-\u064A]/g, "");
  if (!first) return t === word;
  for (const f of forms(word, exact)) {
    if (t === f) return true;
    const m = PREFIX.exec(t)[0];
    for (let k = 1; k <= m.length; k++) if (t.slice(k) === f) return true;
  }
  return false;
}

// The terms found in one sentence, in the order they appear, each once; a longer phrase wins over a word inside it.
export function findTerms(arabic, max = 8) {
  const tokens = (arabic || "").split(/\s+/).filter(Boolean);
  const found = [], used = new Set(), taken = new Array(tokens.length).fill(false);
  const order = [...ENTRIES].sort((a, b) => b.words.length - a.words.length);
  const hits = [];
  for (const e of order) {
    for (let i = 0; i + e.words.length <= tokens.length; i++) {
      if (taken.slice(i, i + e.words.length).some(Boolean)) continue;
      let ok = true;
      for (let j = 0; j < e.words.length && ok; j++) {
        const t = tokens[i + j];
        ok = matches(t, e.words[j], j === 0, e.exact);
      }
      if (ok) { for (let j = 0; j < e.words.length; j++) taken[i + j] = true; hits.push({ i, e }); }
    }
  }
  hits.sort((a, b) => a.i - b.i);
  for (const { e } of hits) {
    if (used.has(e.en)) continue;
    used.add(e.en); found.push({ ar: e.ar, en: e.en });
    if (found.length >= max) break;
  }
  return found;
}
