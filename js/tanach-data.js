// ═══════════════════════════════════════════════════════════════════════
// TANACH-DATA.JS – "תנ״ך": all 39 books of Tanakh (929 chapters), the commentaries Sefaria has on each,
// the Aramaic stretches that have a Hebrew translation, and the commentators' own introductions.
// Pure data + small pure helpers (unit-tested in Tests/test_tanach.py); the tab itself is js/tanach.js.
//
// EVERYTHING here was read from Sefaria's API on 2026-12-14 (GitHub Actions probe, see AGENT.md v5.148) and is
// re-checked against the live API by Tests/test_api_tanach.py (CI: .github/workflows/tanach-api-check.yml):
//   · chapter/verse counts  = /api/shape/<Book>            (Sefaria's versification; 929 chapters in all)
//   · commentary on a book  = a non-empty "<Commentary> on <Book> <ch>:1-<n>" in ch 1, the middle or the last chapter
//   · introductions         = the real "Introduction"/"Foreword"/"Prelude" nodes of the commentary's index
//   · Aramaic translation   = version "Biblical Aramaic into Hebrew, Rabbi Dan Be'eri, 2004" (v3 text API)
// ═══════════════════════════════════════════════════════════════════════

const TANACH_SECTIONS = [
  { id: 'torah',   he: 'תורה' },
  { id: 'neviim',  he: 'נביאים' },
  { id: 'ketuvim', he: 'כתובים' },
];

// id · Sefaria title prefix ("<en> on <Book> …") · Hebrew name · note shown under the commentary's name
const TANACH_COMMENTARIES = [
  { id: 'rashi', en: 'Rashi', he: 'רש"י' },
  { id: 'ibn_ezra', en: 'Ibn Ezra', he: 'אבן עזרא' },
  { id: 'ramban', en: 'Ramban', he: 'רמב"ן' },
  { id: 'rashbam', en: 'Rashbam', he: 'רשב"ם' },
  { id: 'sforno', en: 'Sforno', he: 'ספורנו' },
  { id: 'or_hachaim', en: 'Or HaChaim', he: 'אור החיים' },
  { id: 'kli_yakar', en: 'Kli Yakar', he: 'כלי יקר' },
  { id: 'radak', en: 'Radak', he: 'רד"ק' },
  { id: 'ralbag', en: 'Ralbag', he: 'רלב"ג' },
  { id: 'metzudat_david', en: 'Metzudat David', he: 'מצודת דוד' },
  { id: 'metzudat_zion', en: 'Metzudat Zion', he: 'מצודת ציון' },
  { id: 'malbim', en: 'Malbim', he: 'מלבי"ם' },
  { id: 'abarbanel', en: 'Abarbanel', he: 'אברבנאל' },
  { id: 'steinsaltz', en: 'Steinsaltz', he: 'שטיינזלץ' },
];

// Commentaries Sefaria files under Rashi's name but which are traditionally attributed, not certain (TODO: verify source)
const TANACH_RASHI_ATTRIBUTED = ['I Chronicles', 'II Chronicles', 'Ezra', 'Nehemiah'];

// en = Sefaria title · he · sec · ch = verse count of every chapter (ch.length = number of chapters)
// c = ids of the commentaries available on the book (TANACH_COMMENTARIES order) · intro = real introduction nodes per commentary
const TANACH_BOOKS = [
  { en: "Genesis", he: "בראשית", sec: 'torah', ch: [31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,54,33,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26], c: ['rashi', 'ibn_ezra', 'ramban', 'rashbam', 'sforno', 'or_hachaim', 'kli_yakar', 'radak', 'malbim', 'steinsaltz'], intro: {ibn_ezra: ["Introduction"], radak: ["Introduction"], ramban: ["Introduction", "Foreword"], sforno: ["Introduction"], or_hachaim: ["Introduction"], kli_yakar: ["Introduction"]} },
  { en: "Exodus", he: "שמות", sec: 'torah', ch: [22,25,22,31,23,30,29,28,35,29,10,51,22,31,27,36,16,27,25,23,37,30,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38], c: ['rashi', 'ibn_ezra', 'ramban', 'rashbam', 'sforno', 'or_hachaim', 'kli_yakar', 'malbim', 'steinsaltz'], intro: {ramban: ["Introduction"]} },
  { en: "Leviticus", he: "ויקרא", sec: 'torah', ch: [17,16,17,35,26,23,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34], c: ['rashi', 'ibn_ezra', 'ramban', 'rashbam', 'sforno', 'or_hachaim', 'kli_yakar', 'steinsaltz'], intro: {ramban: ["Introduction"]} },
  { en: "Numbers", he: "במדבר", sec: 'torah', ch: [54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,35,28,32,22,29,35,41,30,25,18,65,23,31,39,17,54,42,56,29,34,13], c: ['rashi', 'ibn_ezra', 'ramban', 'rashbam', 'sforno', 'or_hachaim', 'kli_yakar', 'malbim', 'steinsaltz'], intro: {ramban: ["Introduction"]} },
  { en: "Deuteronomy", he: "דברים", sec: 'torah', ch: [46,37,29,49,30,25,26,20,29,22,32,31,19,29,23,22,20,22,21,20,23,29,26,22,19,19,26,69,28,20,30,52,29,12], c: ['rashi', 'ibn_ezra', 'ramban', 'rashbam', 'sforno', 'or_hachaim', 'kli_yakar', 'malbim', 'steinsaltz'], intro: {ramban: ["Introduction"]} },
  { en: "Joshua", he: "יהושע", sec: 'neviim', ch: [18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {malbim: ["Introduction"], abarbanel: ["Introduction"]} },
  { en: "Judges", he: "שופטים", sec: 'neviim', ch: [36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {abarbanel: ["Introduction"]} },
  { en: "I Samuel", he: "שמואל א", sec: 'neviim', ch: [28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,16,23,28,23,44,25,12,25,11,31,13], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {abarbanel: ["Introduction"]} },
  { en: "II Samuel", he: "שמואל ב", sec: 'neviim', ch: [27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,32,44,26,22,51,39,25], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "I Kings", he: "מלכים א", sec: 'neviim', ch: [53,46,28,20,32,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,54], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {abarbanel: ["Introduction"]} },
  { en: "II Kings", he: "מלכים ב", sec: 'neviim', ch: [18,25,27,44,27,33,20,29,37,36,20,22,25,29,38,20,41,37,37,21,26,20,37,20,30], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Isaiah", he: "ישעיהו", sec: 'neviim', ch: [31,22,26,6,30,13,25,23,20,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,11,25,24], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {ibn_ezra: ["Prelude"], malbim: ["Introduction"], abarbanel: ["Introduction"]} },
  { en: "Jeremiah", he: "ירמיהו", sec: 'neviim', ch: [19,37,25,31,31,30,34,23,25,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34], c: ['rashi', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {abarbanel: ["Introduction"]} },
  { en: "Ezekiel", he: "יחזקאל", sec: 'neviim', ch: [28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,44,37,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35], c: ['rashi', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {malbim: ["Introduction"], abarbanel: ["Introduction"]} },
  { en: "Hosea", he: "הושע", sec: 'neviim', ch: [9,25,5,19,15,11,16,14,17,15,11,15,15,10], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'], intro: {abarbanel: ["Introduction"]} },
  { en: "Joel", he: "יואל", sec: 'neviim', ch: [20,27,5,21], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Amos", he: "עמוס", sec: 'neviim', ch: [15,16,15,13,27,14,17,14,15], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Obadiah", he: "עובדיה", sec: 'neviim', ch: [21], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Jonah", he: "יונה", sec: 'neviim', ch: [16,11,10,11], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Micah", he: "מיכה", sec: 'neviim', ch: [16,13,12,14,14,16,20], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Nahum", he: "נחום", sec: 'neviim', ch: [14,14,19], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Habakkuk", he: "חבקוק", sec: 'neviim', ch: [17,20,19], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Zephaniah", he: "צפניה", sec: 'neviim', ch: [18,15,20], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Haggai", he: "חגי", sec: 'neviim', ch: [15,23], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Zechariah", he: "זכריה", sec: 'neviim', ch: [17,17,10,14,11,15,14,23,17,12,17,14,9,21], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Malachi", he: "מלאכי", sec: 'neviim', ch: [14,17,24], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'abarbanel', 'steinsaltz'] },
  { en: "Psalms", he: "תהילים", sec: 'ketuvim', ch: [6,12,9,9,13,11,18,10,21,18,7,9,6,7,5,11,15,51,15,10,14,32,6,10,22,12,14,9,11,13,25,11,22,23,28,13,40,23,14,18,14,12,5,27,18,12,10,15,21,23,21,11,7,9,24,14,12,12,18,14,9,13,12,11,14,20,8,36,37,6,24,20,28,23,11,13,21,72,13,20,17,8,19,13,14,17,7,19,53,17,16,16,5,23,11,13,12,9,9,5,8,29,22,35,45,48,43,14,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,14,10,8,12,15,21,10,20,14,9,6], c: ['rashi', 'ibn_ezra', 'radak', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'], intro: {ibn_ezra: ["Introduction"], malbim: ["Introduction"]} },
  { en: "Proverbs", he: "משלי", sec: 'ketuvim', ch: [33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31], c: ['rashi', 'ibn_ezra', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'] },
  { en: "Job", he: "איוב", sec: 'ketuvim', ch: [22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,32,26,17], c: ['rashi', 'ibn_ezra', 'ramban', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'], intro: {ramban: ["Introduction"], malbim: ["Introduction"], ralbag: ["Introduction"]} },
  { en: "Song of Songs", he: "שיר השירים", sec: 'ketuvim', ch: [17,17,11,16,16,12,14,14], c: ['rashi', 'ibn_ezra', 'sforno', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'], intro: {ibn_ezra: ["Introduction"], sforno: ["Introduction"], malbim: ["Introduction"], ralbag: ["Introduction"]} },
  { en: "Ruth", he: "רות", sec: 'ketuvim', ch: [22,23,18,22], c: ['rashi', 'ibn_ezra', 'malbim', 'steinsaltz'] },
  { en: "Lamentations", he: "איכה", sec: 'ketuvim', ch: [22,22,66,22,22], c: ['rashi', 'ibn_ezra', 'steinsaltz'], intro: {ibn_ezra: ["Introduction"]} },
  { en: "Ecclesiastes", he: "קהלת", sec: 'ketuvim', ch: [18,26,22,17,19,12,29,17,18,20,10,14], c: ['rashi', 'ibn_ezra', 'ralbag', 'metzudat_david', 'metzudat_zion', 'steinsaltz'], intro: {ibn_ezra: ["Introduction"], ralbag: ["Introduction"]} },
  { en: "Esther", he: "אסתר", sec: 'ketuvim', ch: [22,23,15,17,14,14,10,17,32,3], c: ['rashi', 'ibn_ezra', 'malbim', 'steinsaltz'] },
  { en: "Daniel", he: "דניאל", sec: 'ketuvim', ch: [21,49,33,34,30,29,28,27,27,21,45,13], c: ['rashi', 'ibn_ezra', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'] },
  { en: "Ezra", he: "עזרא", sec: 'ketuvim', ch: [11,70,13,24,17,22,28,36,15,44], c: ['rashi', 'ibn_ezra', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'] },
  { en: "Nehemiah", he: "נחמיה", sec: 'ketuvim', ch: [11,20,38,17,19,19,72,18,37,40,36,47,31], c: ['rashi', 'ibn_ezra', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'] },
  { en: "I Chronicles", he: "דברי הימים א", sec: 'ketuvim', ch: [54,55,24,43,41,66,40,40,44,14,47,41,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'], intro: {radak: ["Introduction"]} },
  { en: "II Chronicles", he: "דברי הימים ב", sec: 'ketuvim', ch: [18,17,17,22,14,42,22,18,31,19,23,16,23,14,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23], c: ['rashi', 'radak', 'ralbag', 'metzudat_david', 'metzudat_zion', 'malbim', 'steinsaltz'] },
];

// Hebrew translation of the Aramaic stretches (Sefaria v3 text API: version=hebrew|<title>); [first verse, last verse] per chapter.
// Verified 2026-12-14: Daniel 2:4–7:28, Ezra 4:8–6:18 and 7:11–26 (Jeremiah 10:11 and Genesis 31:47 – a single verse each – have none:
// there the Steinsaltz commentary explains the words).
const TANACH_ARAMAIC_VERSION = "Biblical Aramaic into Hebrew, Rabbi Dan Be'eri, 2004";
const TANACH_ARAMAIC = {
  Daniel: { 2: [4, 49], 3: [1, 33], 4: [1, 34], 5: [1, 30], 6: [1, 29], 7: [1, 28] },
  Ezra:   { 4: [8, 24], 5: [1, 17], 6: [1, 18], 7: [11, 26] },
};
// Hebrew spellings people type that differ from Sefaria's titles (used by the global search)
const TANACH_ALIASES = { 'Isaiah': ['ישעיה'], 'Jeremiah': ['ירמיה'], 'Psalms': ['תהלים'], 'Song of Songs': ['שיר השירים', 'שה"ש'], 'I Chronicles': ['דברי הימים א', 'דהי"א'], 'II Chronicles': ['דברי הימים ב', 'דהי"ב'], 'Ecclesiastes': ['קוהלת'], 'Lamentations': ['איכה', 'קינות'], 'Habakkuk': ['חבקוק'], 'Zechariah': ['זכריה'], 'Obadiah': ['עובדיה', 'עבדיה'] };

// ── Lookups ─────────────────────────────────────────────────────────────
const TANACH_BY_EN = {};
TANACH_BOOKS.forEach((b, i) => { b.idx = i; b.slug = b.en.replace(/\s+/g, '_'); TANACH_BY_EN[b.en] = b; });
const TANACH_COMM_BY_ID = {};
TANACH_COMMENTARIES.forEach(c => { TANACH_COMM_BY_ID[c.id] = c; });
const TANACH_TOTAL_CHAPTERS = TANACH_BOOKS.reduce((s, b) => s + b.ch.length, 0);       // 929

function tanachBook(x) {                       // index, Sefaria title or slug → book (or null)
  if (typeof x === 'number') return TANACH_BOOKS[x] || null;
  const s = String(x == null ? '' : x);
  return TANACH_BY_EN[s] || TANACH_BOOKS.find(b => b.slug === s) || null;
}
const tanachComm = id => TANACH_COMM_BY_ID[id] || null;
const tanachSecPath = b => ({ torah: 'Torah', neviim: 'Prophets', ketuvim: 'Writings' })[b.sec];
const tanachChapterBounds = (b, ch) => Math.min(Math.max(parseInt(ch) || 1, 1), b.ch.length);

// refs (all verified shapes: a RANGE ref returns he[verse][comment]; a bare chapter ref returns only verse 1's comments for most commentaries)
const tanachRef = (b, ch) => `${b.en} ${ch}`;
const tanachCommRef = (cid, b, ch) => `${tanachComm(cid).en} on ${b.en} ${ch}:1-${b.ch[ch - 1]}`;
const tanachIntroRef = (cid, b, node) => `${tanachComm(cid).en} on ${b.en}, ${node}`;
const tanachDoneKey = (b, ch) => `${b.slug}_${ch}`;
function tanachPosition(b, ch) { let n = 0; for (let i = 0; i < b.idx; i++) n += TANACH_BOOKS[i].ch.length; return n + ch; }   // 1..929, the "929" numbering

// the n-th chapter of Tanakh (1..929, the "929" order) → {b, ch}; out of range is clamped
function tanachFromPosition(pos) {
  let n = Math.min(Math.max(parseInt(pos) || 1, 1), TANACH_TOTAL_CHAPTERS);
  for (const b of TANACH_BOOKS) { if (n <= b.ch.length) return { b: b.idx, ch: n }; n -= b.ch.length; }
  return { b: 0, ch: 1 };
}

// previous / next chapter, across books ({b, ch} or null at the very ends)
function tanachNeighbor(bIdx, ch, delta) {
  let b = TANACH_BOOKS[bIdx], c = ch + delta;
  if (c < 1) { if (bIdx === 0) return null; b = TANACH_BOOKS[bIdx - 1]; c = b.ch.length; }
  else if (c > b.ch.length) { if (bIdx === TANACH_BOOKS.length - 1) return null; b = TANACH_BOOKS[bIdx + 1]; c = 1; }
  return { b: b.idx, ch: c };
}

// the commentaries to show for a book: the saved choice ∩ what exists there; if none, a sensible default
function tanachPickComms(b, saved) {
  const have = b.c, pick = (Array.isArray(saved) ? saved : []).filter(id => have.includes(id));
  if (pick.length) return pick;
  for (const id of ['rashi', 'metzudat_david', 'steinsaltz']) if (have.includes(id)) return [id];
  return have.length ? [have[0]] : [];
}
// Rashi's name carries a note on the books where the attribution is uncertain
const tanachCommLabel = (cid, b) => { const c = tanachComm(cid); return c.he + (cid === 'rashi' && TANACH_RASHI_ATTRIBUTED.includes(b.en) ? ' (מיוחס)' : ''); };
function tanachIntros(b) {                     // [{c, node}] – every real introduction of a commentator on this book
  const out = [];
  Object.keys(b.intro || {}).forEach(cid => b.intro[cid].forEach(node => out.push({ c: cid, node })));
  return out;
}
const tanachAramaic = (b, ch) => (TANACH_ARAMAIC[b.en] || {})[ch] || null;

// "Isaiah 3" (Sefaria's 929 calendar item) → {b, ch}
function tanachParseRef(ref) {
  const m = String(ref || '').trim().match(/^(.+?)\s+(\d+)(?::\d+.*)?$/);
  const b = m && tanachBook(m[1]);
  if (!b) return null;
  const ch = parseInt(m[2]);
  return ch >= 1 && ch <= b.ch.length ? { b: b.idx, ch } : null;
}

// ── Text cleaning ───────────────────────────────────────────────────────
// A verse as Sefaria sends it: keep the scroll's big/small letters, mark ketiv/qere and petucha/setuma, drop footnotes and every other tag.
function tanachCleanVerse(raw) {
  let s = String(raw == null ? '' : raw).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
  s = s.replace(/<sup[^>]*footnote[^>]*>[\s\S]*?<\/sup>/gi, '').replace(/<i[^>]*footnote[^>]*>[\s\S]*?<\/i>/gi, '');
  // tokens: K/Q = ketiv/qere span opens, E = any span closes, B/S = big/small letters (and their closers)
  s = s.replace(/<span class="mam-kq-k">/g, '\u0001K\u0002').replace(/<span class="mam-kq-q">/g, '\u0001Q\u0002')
       .replace(/<(\/?)(big|small)\b[^>]*>/gi, (m, sl, t) => '\u0001' + (sl ? '/' : '') + t[0].toUpperCase() + '\u0002')
       .replace(/<\/span>/g, '\u0001E\u0002').replace(/<[^>]*>/g, '');
  s = s.replace(/&nbsp;|&thinsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  s = s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  s = s.replace(/\{\s*([פס])\s*\}/g, (m, l) => `<span class="tn-par" title="${l === 'פ' ? 'פרשה פתוחה' : 'פרשה סתומה'}">${l}</span>`).replace(/\{\s*ר\s*\}/g, '');
  // ketiv/qere: the written word (ketiv) small and grey in its parentheses, the read word (qere) in brackets (as Sefaria prints them)
  const open = [];
  s = s.replace(/\u0001(K|Q|E|\/B|\/S|B|S)\u0002/g, (m, t) => {
    if (t === 'K') { open.push(1); return '<span class="tn-kq-k">'; }
    if (t === 'Q') { open.push(1); return '<span class="tn-kq-q">'; }
    if (t === 'E') return open.pop() ? '</span>' : '';
    return t === 'B' ? '<big>' : t === '/B' ? '</big>' : t === 'S' ? '<small>' : '</small>';
  });
  while (open.pop()) s += '</span>';
  return s.replace(/\s+/g, ' ').trim();
}
// a commentary entry: Sefaria's own bold lemma and italics stay, every other tag goes (same rule as the Rambam tab)
function tanachCleanComm(raw) {
  return String(raw == null ? '' : raw)
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(\/?)(b|i|strong|em|br)\b[^>]*>/gi, '\u0001$1$2\u0002')
    .replace(/<[^>]*>/g, '')
    .replace(/&thinsp;/g, ' ').replace(/&nbsp;/g, ' ')
    .replace(/\u0001(\/?)(b|i|strong|em|br)\u0002/g, '<$1$2>')
    .trim();
}

// ── Commentary placement ────────────────────────────────────────────────
// "<Commentary> on <Book> c:1-N" → he[verse][comment] (or he[verse] = one string, Steinsaltz). The first row is the verse
// named by data.sections' last number (1 for these ranges). Returns the entries of every verse.
function tanachAlignComm(data, n) {
  const flat = x => Array.isArray(x) ? x.reduce((a, y) => a.concat(flat(y)), []) : [x];
  const by = Array.from({ length: n }, () => []), he = data && data.he;
  if (!Array.isArray(he)) return { by, total: 0 };
  const secs = Array.isArray(data.sections) ? data.sections : [];
  const start = secs.length >= 2 ? Math.max(1, Number(secs[secs.length - 1]) || 1) : 1;
  let total = 0;
  he.forEach((g, i) => {
    const idx = start - 1 + i;
    if (idx < 0 || idx >= n) return;
    flat(g).filter(x => typeof x === 'string' && x.trim()).forEach(e => { by[idx].push(e); total++; });
  });
  return { by, total };
}
// v3 text API (version=hebrew|…) → one string (or '') per verse
function tanachV3Verses(data) {
  const v = data && Array.isArray(data.versions) && data.versions[0];
  const t = v && v.text;
  return Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : '')) : [];
}

// ── Full-text search (Sefaria search-wrapper / Elasticsearch) ───────────
// scope: 'all' | 'torah' | 'neviim' | 'ketuvim' | a book's Sefaria title
function tanachScopePath(scope) {
  const sec = TANACH_SECTIONS.find(s => s.id === scope);
  if (scope === 'all' || !scope) return 'Tanakh';
  if (sec) return 'Tanakh/' + ({ torah: 'Torah', neviim: 'Prophets', ketuvim: 'Writings' })[sec.id];
  const b = tanachBook(scope);
  return b ? `Tanakh/${tanachSecPath(b)}/${b.en}` : 'Tanakh';
}
function tanachSearchBody(query, scope, exact, from, size) {
  const q = String(query || '').replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim();     // typed without nikud/ta'amim
  return { query: q, type: 'text', field: exact ? 'exact' : 'naive_lemmatizer', size: size || 90, from: from || 0, filters: [tanachScopePath(scope)], filter_fields: ['path'], source_proj: true };
}
// one hit per verse (Sefaria returns one per Hebrew edition), in Sefaria's order; `seen` is shared across pages
function tanachSearchHits(json, seen) {
  const hits = (json && json.hits && json.hits.hits) || [], out = [];
  hits.forEach(h => {
    const s = h && h._source; const ref = s && s.ref;
    if (!ref || seen.has(ref)) return;
    const m = ref.match(/^(.+?) (\d+):(\d+)/), b = m && tanachBook(m[1]);
    if (!b) return;
    seen.add(ref);
    const hl = (h.highlight && (h.highlight.exact || h.highlight.naive_lemmatizer || [])) || [];
    const html = String(hl[0] || '').replace(/<(?!\/?b>)[^>]*>/g, '').replace(/&nbsp;|&thinsp;/g, ' ');
    out.push({ ref, heRef: s.heRef || '', b: b.idx, ch: +m[2], v: +m[3], html });
  });
  return out;
}
