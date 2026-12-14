"""
test_tanach.py
Offline checks for the "תנ״ך" tab: js/tanach-data.js (39 books / 929 chapters, commentaries, introductions, Aramaic table)
and its pure helpers (refs, neighbours, commentary placement, verse cleaning, search request/response handling).
Network-free. The same data is checked against the live Sefaria API by Tests/test_api_tanach.py (CI:
.github/workflows/tanach-api-check.yml) and the tab itself by Tests/browser/tanach.js.
"""
import json, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from test_runner import TestSuite

ROOT = Path(__file__).parent.parent

NODE = r"""
const fs = require('fs'), vm = require('vm');
const ctx = { console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/tanach-data.js','utf8') + ';this.T={TANACH_BOOKS,TANACH_COMMENTARIES,TANACH_SECTIONS,TANACH_ARAMAIC,TANACH_ARAMAIC_VERSION,TANACH_RASHI_ATTRIBUTED,TANACH_TOTAL_CHAPTERS,TANACH_ALIASES,tanachBook,tanachRef,tanachCommRef,tanachIntroRef,tanachDoneKey,tanachPosition,tanachNeighbor,tanachFromPosition,tanachPickComms,tanachCommLabel,tanachIntros,tanachAramaic,tanachParseRef,tanachCleanVerse,tanachCleanComm,tanachAlignComm,tanachV3Verses,tanachScopePath,tanachSearchBody,tanachSearchHits};', ctx);
const T = ctx.T, out = {};
const B = T.TANACH_BOOKS;
out.books = B.map(b => [b.en, b.he, b.sec, b.ch.length, b.ch.reduce((a, x) => a + x, 0), b.c, b.slug, b.idx]);
out.total = T.TANACH_TOTAL_CHAPTERS;
out.comm = T.TANACH_COMMENTARIES.map(c => [c.id, c.en, c.he]);
out.intro = B.filter(b => b.intro).map(b => [b.en, b.intro]);
out.aram = T.TANACH_ARAMAIC; out.aramVer = T.TANACH_ARAMAIC_VERSION;
const g = T.tanachBook;
out.refs = [T.tanachRef(g('Isaiah'), 3), T.tanachCommRef('rashi', g('Isaiah'), 3), T.tanachCommRef('steinsaltz', g('Psalms'), 119), T.tanachIntroRef('ramban', g('Genesis'), 'Foreword'), T.tanachDoneKey(g('I Samuel'), 4), T.tanachDoneKey(g('Song of Songs'), 1)];
out.lookup = [g(0).en, g('I Kings').idx, g('II_Kings').en, g('Nope'), g(99)];
out.pos = [T.tanachPosition(g('Genesis'), 1), T.tanachPosition(g('Exodus'), 1), T.tanachPosition(g('II Chronicles'), 36), T.tanachPosition(g('Isaiah'), 3)];
const nb = (b, c, d) => T.tanachNeighbor(g(b).idx, c, d);
out.fp = [1, 50, 51, 337, 929, 0, 5000, 'x'].map(T.tanachFromPosition);
out.nb = [nb('Genesis', 1, -1), nb('Genesis', 50, 1), nb('Exodus', 1, -1), nb('Malachi', 3, 1), nb('Psalms', 1, -1), nb('II Chronicles', 36, 1), nb('Isaiah', 5, 1), nb('Isaiah', 5, -1), nb('Obadiah', 1, 1), nb('Jonah', 1, -1)];
out.pick = [T.tanachPickComms(g('Isaiah'), []), T.tanachPickComms(g('Genesis'), ['steinsaltz', 'radak']), T.tanachPickComms(g('Ruth'), ['metzudat_david']), T.tanachPickComms(g('Genesis'), ['nope']), T.tanachPickComms(g('Obadiah'), ['ramban'])];
out.labels = [T.tanachCommLabel('rashi', g('Ezra')), T.tanachCommLabel('rashi', g('Isaiah')), T.tanachCommLabel('ibn_ezra', g('Ezra'))];
out.intros = [T.tanachIntros(g('Genesis')).length, T.tanachIntros(g('Isaiah')).map(x => x.c + ':' + x.node).join(), T.tanachIntros(g('Obadiah')).length];
out.aramFn = [T.tanachAramaic(g('Daniel'), 2), T.tanachAramaic(g('Daniel'), 1), T.tanachAramaic(g('Ezra'), 7), T.tanachAramaic(g('Genesis'), 31), T.tanachAramaic(g('Isaiah'), 1)];
out.parse = ['Isaiah 3', 'II Kings 25', 'Isaiah 3:4-5', 'Isaiah 99', 'Bogus 1', '', null, ' Psalms 119 '].map(T.tanachParseRef);
// verse cleaning
out.cv = {
  plain: T.tanachCleanVerse('<big>בְּ</big>רֵאשִׁ֖ית בָּרָ֣א'),
  kq: T.tanachCleanVerse('לַמֶּ֖לֶךְ <span class="mam-kq"><span class="mam-kq-k">(לעבדיך)</span> <span class="mam-kq-q">[לְעַבְדָ֖ךְ]</span></span> חֱיִ֔י'),
  par: T.tanachCleanVerse('הָאָֽרֶץ׃ <span class="mam-spi-pe">{פ}</span>'), set: T.tanachCleanVerse('הָאָֽרֶץ׃ {ס}'), rev: T.tanachCleanVerse('אמר {ר} כך'),
  fn: T.tanachCleanVerse('מלך<sup class="footnote-marker">1</sup><i class="footnote">הערה</i> שלום'),
  tags: T.tanachCleanVerse('<a href="x" onclick="evil()">א</a><img src=x onerror=alert(1)><script>alert(2)</script>ב'),
  ent: T.tanachCleanVerse('א&thinsp;ב&nbsp;ג &amp; ד &lt;x&gt;'), unbalanced: T.tanachCleanVerse('<span class="mam-kq-k">(א) ב'), empty: [T.tanachCleanVerse(''), T.tanachCleanVerse(null)],
};
out.cc = [T.tanachCleanComm('<b class="x" onclick="evil()">א</b> <i>ב</i><script>alert(1)</script><a href="x">ג</a><br/>ד&thinsp;ה'), T.tanachCleanComm(null)];
// commentary placement
const E = t => `<b>${t}</b> x`;
const al = (data, n) => { const r = T.tanachAlignComm(data, n); return { by: r.by.map(a => a.length), total: r.total, first: r.by.map(a => (a[0] || '').replace(/<[^>]+>/g, '').slice(0, 4)) }; };
out.al = {
  range2d: al({ he: [[E('א'), E('ב')], [], [E('ג')]], sections: [1, 1], toSections: [1, 3] }, 3),
  steinsaltz: al({ he: [E('א'), E('ב'), E('ג')], sections: [1, 1] }, 3),
  chapterRef: al({ he: [E('א'), E('ב')], sections: [1] }, 3),
  start3: al({ he: [[E('ג')], [E('ד')]], sections: [1, 3] }, 5),
  longer: al({ he: [[E('א')], [E('ב')], [E('ג')], [E('ד')]], sections: [1, 1] }, 2),
  empties: al({ he: [[], [''], [null], '   '], sections: [1, 1] }, 4),
  noHe: al({}, 3), notArray: al({ he: 'x' }, 2), deep: al({ he: [[[E('א')]], [[E('ב'), [E('ג')]]]], sections: [2, 1] }, 2),
};
out.v3 = [T.tanachV3Verses({ versions: [{ text: ['', 'א', null, 'ב'] }] }), T.tanachV3Verses({}), T.tanachV3Verses({ versions: [] }), T.tanachV3Verses({ versions: [{ text: 'x' }] })];
// search
out.scope = ['all', undefined, 'torah', 'neviim', 'ketuvim', 'Isaiah', 'Song of Songs', 'I Samuel', 'Nope'].map(T.tanachScopePath);
out.body = [T.tanachSearchBody(' חֲזוֹן   ישעיהו ', 'Isaiah', false), T.tanachSearchBody('x', 'all', true, 90, 50), T.tanachSearchBody(null)];
const hit = (ref, v, hl) => ({ _source: { ref, heRef: 'ה' + ref, version: v, lang: 'he' }, highlight: hl });
const seen = new Set();
const page1 = T.tanachSearchHits({ hits: { hits: [hit('Isaiah 1:1', 'a', { exact: ['<b>חזון</b> <i onclick="x">y</i>'] }), hit('Isaiah 1:1', 'b', { exact: ['dup'] }), hit('Obadiah 1:1', 'a', { naive_lemmatizer: ['<b>חזון</b> עבדיה'] }), hit('Nope 1:1', 'a', {}), { _source: {} }, hit('Psalms 119:176', 'a', {}), hit('Genesis 1:1-2', 'a', { exact: ['p&nbsp;q'] })] } }, seen);
const page2 = T.tanachSearchHits({ hits: { hits: [hit('Isaiah 1:1', 'c', {}), hit('Isaiah 2:3', 'a', { exact: ['n'] })] } }, seen);
out.hits = { p1: page1.map(h => [h.ref, h.b, h.ch, h.v, h.html]), p2: page2.map(h => h.ref), none: T.tanachSearchHits(null, new Set()), bad: T.tanachSearchHits({ hits: {} }, new Set()) };
console.log(JSON.stringify(out));
"""

def run() -> TestSuite:
    s = TestSuite('Tanach tab (תנ״ך)')
    r = subprocess.run(['node', '-e', NODE], cwd=ROOT, capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        s.fail('node harness', r.stderr[:500]); return s
    d = json.loads(r.stdout)
    books = d['books']; ens = [b[0] for b in books]
    # ── the books ──
    s.check('39 books in the traditional order: Torah 5, Prophets 21, Writings 13', len(books) == 39 and [sum(1 for b in books if b[2] == k) for k in ('torah', 'neviim', 'ketuvim')] == [5, 21, 13], [b[0] for b in books])
    s.check('Torah, then Prophets (Joshua…Malachi), then Writings (Psalms…II Chronicles)', ens[:5] == ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'] and ens[5] == 'Joshua' and ens[25] == 'Malachi' and ens[26] == 'Psalms' and ens[-1] == 'II Chronicles' and [b[2] for b in books] == ['torah'] * 5 + ['neviim'] * 21 + ['ketuvim'] * 13)
    s.check('929 chapters in all (the name of the daily cycle)', d['total'] == 929 and sum(b[3] for b in books) == 929, d['total'])
    known = {'Genesis': 50, 'Exodus': 40, 'Leviticus': 27, 'Numbers': 36, 'Deuteronomy': 34, 'Joshua': 24, 'Judges': 21, 'I Samuel': 31, 'II Samuel': 24, 'I Kings': 22, 'II Kings': 25, 'Isaiah': 66, 'Jeremiah': 52, 'Ezekiel': 48,
             'Hosea': 14, 'Joel': 4, 'Amos': 9, 'Obadiah': 1, 'Jonah': 4, 'Micah': 7, 'Nahum': 3, 'Habakkuk': 3, 'Zephaniah': 3, 'Haggai': 2, 'Zechariah': 14, 'Malachi': 3, 'Psalms': 150, 'Proverbs': 31, 'Job': 42,
             'Song of Songs': 8, 'Ruth': 4, 'Lamentations': 5, 'Ecclesiastes': 12, 'Esther': 10, 'Daniel': 12, 'Ezra': 10, 'Nehemiah': 13, 'I Chronicles': 29, 'II Chronicles': 36}
    s.check('chapter counts of every book are the well-known ones', {b[0]: b[3] for b in books} == known, {b[0]: b[3] for b in books if known.get(b[0]) != b[3]})
    verses = {b[0]: b for b in books}
    s.check('every book has a Hebrew name, an ASCII slug (safe in ids/onclick) and an index equal to its position', all(b[1] and b[6].isascii() and b[6].replace('_', '').isalnum() and b[7] == i for i, b in enumerate(books)) and len({b[6] for b in books}) == 39)
    s.check('Hebrew names of the two-part books', {b[0]: b[1] for b in books if b[0].startswith(('I ', 'II '))}['I Samuel'] == 'שמואל א' and {b[0]: b[1] for b in books}['II Chronicles'] == 'דברי הימים ב' and {b[0]: b[1] for b in books}['Song of Songs'] == 'שיר השירים')
    # ── commentaries ──
    cids = [c[0] for c in d['comm']]
    s.check('14 commentaries, unique ids, Hebrew names', len(cids) == 14 and len(set(cids)) == 14 and all(c[2] for c in d['comm']), cids)
    s.check('every book lists only known commentaries, in the global order, without duplicates', all(all(x in cids for x in b[5]) and b[5] == [c for c in cids if c in b[5]] for b in books))
    s.check('Rashi and Steinsaltz exist on all 39 books (the two commentaries on everything)', all('rashi' in b[5] and 'steinsaltz' in b[5] for b in books))
    s.check('Torah-only commentaries (Rashbam, Or HaChaim, Kli Yakar) only on the Torah', all(not (set(b[5]) & {'rashbam', 'or_hachaim', 'kli_yakar'}) for b in books if b[2] != 'torah') and all({'rashbam', 'or_hachaim', 'kli_yakar'} <= set(b[5]) for b in books if b[2] == 'torah'))
    s.check('Metzudat David/Zion on the Prophets and most of the Writings, not on the Torah or the Megillot Ruth/Lamentations/Esther', all('metzudat_david' in b[5] for b in books if b[2] == 'neviim') and all('metzudat_david' not in b[5] for b in books if b[2] == 'torah' or b[0] in ('Ruth', 'Lamentations', 'Esther')) and [c for c in ('metzudat_david',) if c in verses['Psalms'][5]])
    s.check('every book has at least two commentaries', all(len(b[5]) >= 2 for b in books))
    # ── intros ──
    intro_ok = all(k in cids and k in dict((x[0], x[5]) for x in books)[b] and all(n in ('Introduction', 'Foreword', 'Prelude') for n in ns) for b, m in d['intro'] for k, ns in m.items())
    s.check('introductions: only real node names, only on commentaries the book has', intro_ok)
    s.check('introductions: Genesis has 7 introduction nodes (Ibn Ezra, Radak, Ramban ×2, Sforno, Or HaChaim, Kli Yakar), Obadiah none, Isaiah has Ibn Ezra Prelude + Malbim + Abarbanel', d['intros'][0] == 7 and d['intros'][1] == 'ibn_ezra:Prelude,malbim:Introduction,abarbanel:Introduction' and d['intros'][2] == 0, d['intros'])
    # ── Aramaic ──
    ar = d['aram']
    s.check('Aramaic table: Daniel 2–7 and Ezra 4–7', set(ar) == {'Daniel', 'Ezra'} and set(ar['Daniel']) == set('234567') and set(ar['Ezra']) == set('4567'), list(ar))
    s.check('Be\'eri\'s translation is the version used (exact title)', d['aramVer'] == "Biblical Aramaic into Hebrew, Rabbi Dan Be'eri, 2004")
    a = d['aramFn']
    s.check('tanachAramaic: Daniel 2 → [4,49]; Daniel 1, Genesis 31, Isaiah 1 → none; Ezra 7 → [11,26]', a == [[4, 49], None, [11, 26], None, None], a)
    # ── refs, lookup, positions, neighbours ──
    s.check('refs: chapter, commentary RANGE (c:1-N), Psalms 119 has 176 verses, intro node, done keys',
            d['refs'] == ['Isaiah 3', 'Rashi on Isaiah 3:1-26', 'Steinsaltz on Psalms 119:1-176', 'Ramban on Genesis, Foreword', 'I_Samuel_4', 'Song_of_Songs_1'], d['refs'])
    s.check('lookup by index, title or slug; unknown → null', d['lookup'] == ['Genesis', 9, 'II Kings', None, None], d['lookup'])
    s.check('position in the 929: Genesis 1 = 1, Exodus 1 = 51, II Chronicles 36 = 929, Isaiah 3 = 337', d['pos'] == [1, 51, 929, 337], d['pos'])
    nb = d['nb']
    s.check('neighbours: none before Genesis 1 / after II Chronicles 36; across books both ways (Torah→Torah, Malachi→Psalms, Psalms→Malachi)',
            nb[0] is None and nb[5] is None and nb[1] == {'b': 1, 'ch': 1} and nb[2] == {'b': 0, 'ch': 50} and nb[3] == {'b': 26, 'ch': 1} and nb[4] == {'b': 25, 'ch': 3}, nb)
    s.check('neighbours inside a book; one-chapter books (Obadiah) step to the next book, and back', nb[6] == {'b': 11, 'ch': 6} and nb[7] == {'b': 11, 'ch': 4} and nb[8] == {'b': verses['Jonah'][7], 'ch': 1} and nb[9] == {'b': verses['Obadiah'][7], 'ch': 1}, nb)
    s.check('position → chapter (929 order, clamped, inverse of tanachPosition)', d['fp'] == [{'b': 0, 'ch': 1}, {'b': 0, 'ch': 50}, {'b': 1, 'ch': 1}, {'b': 11, 'ch': 3}, {'b': 38, 'ch': 36}, {'b': 0, 'ch': 1}, {'b': 38, 'ch': 36}, {'b': 0, 'ch': 1}], d['fp'])
    p = d['pick']
    s.check('default commentary: Rashi, else Metzudat David, else Steinsaltz; a saved choice is kept only where it exists (Ruth has no Metzudat → default); nothing valid → default',
            p == [['rashi'], ['steinsaltz', 'radak'], ['rashi'], ['rashi'], ['rashi']], p)
    s.check('Rashi on Chronicles / Ezra / Nehemiah is labelled "מיוחס" (attributed), elsewhere plain', d['labels'] == ['רש"י (מיוחס)', 'רש"י', 'אבן עזרא'], d['labels'])
    s.check('parse "Isaiah 3" (Sefaria\'s 929 item) → book+chapter; ranges ok; unknown book / chapter out of range / empty → null',
            d['parse'] == [{'b': 11, 'ch': 3}, {'b': 10, 'ch': 25}, {'b': 11, 'ch': 3}, None, None, None, None, {'b': 26, 'ch': 119}], d['parse'])
    # ── cleaning ──
    cv = d['cv']
    s.check('verse: big/small letters kept', '<big>בְּ</big>רֵאשִׁ֖ית' in cv['plain'])
    s.check('verse: ketiv small/grey in its parentheses, qere in brackets, no stray "mam-" classes', cv['kq'].count('tn-kq-k') == 1 and cv['kq'].count('tn-kq-q') == 1 and 'mam-' not in cv['kq'] and cv['kq'].count('<span') == cv['kq'].count('</span>') and '(לעבדיך)' in cv['kq'] and '[לְעַבְדָ֖ךְ]' in cv['kq'], cv['kq'])
    s.check('verse: {פ}/{ס} become small marks, {ר} disappears', 'tn-par" title="פרשה פתוחה">פ<' in cv['par'] and 'tn-par" title="פרשה סתומה">ס<' in cv['set'] and '{' not in cv['rev'] and 'ר' not in cv['rev'].replace('אמר', '').replace('כך', ''), cv)
    s.check('verse: footnotes dropped', cv['fn'] == 'מלך שלום', cv['fn'])
    s.check('verse: every other tag is dropped, script contents too, nothing executable survives', cv['tags'] == 'אב' and '<' not in cv['tags'], cv['tags'])
    s.check('verse: entities decoded then re-escaped (no markup injection from "&lt;x&gt;")', cv['ent'] == 'א ב ג &amp; ד &lt;x&gt;', cv['ent'])
    s.check('verse: an unclosed ketiv span is closed; empty/null → empty string', cv['unbalanced'].count('<span') == cv['unbalanced'].count('</span>') and cv['empty'] == ['', ''], cv['unbalanced'])
    s.check('commentary: only b/i/br survive (Sefaria\'s lemma + emphasis)', d['cc'][0] == '<b>א</b> <i>ב</i>ג<br>ד ה' and d['cc'][1] == '', d['cc'])
    # ── placement ──
    al = d['al']
    s.check('placement: he[verse][comment] range → entries on the right verses', al['range2d']['by'] == [2, 0, 1] and al['range2d']['total'] == 3, al['range2d'])
    s.check('placement: Steinsaltz (one string per verse) and a chapter-level response', al['steinsaltz']['by'] == [1, 1, 1] and al['chapterRef']['by'] == [1, 1, 0], (al['steinsaltz'], al['chapterRef']))
    s.check('placement: a range starting at verse 3 puts the first row on verse 3; extra rows beyond the chapter are dropped', al['start3']['by'] == [0, 0, 1, 1, 0] and al['longer']['by'] == [1, 1], (al['start3'], al['longer']))
    s.check('placement: empty strings / nulls count as nothing; missing or non-array he → nothing', al['empties']['total'] == 0 and al['noHe']['total'] == 0 and al['notArray']['total'] == 0, al)
    s.check('placement: deeper nesting is flattened per verse', al['deep']['by'] == [1, 2] and al['deep']['total'] == 3, al['deep'])
    s.check('v3 translation text → one string per verse (non-strings become empty)', d['v3'] == [['', 'א', '', 'ב'], [], [], []], d['v3'])
    # ── search ──
    s.check('search scope → Sefaria path (all, sections, a book in its section incl. names with spaces)', d['scope'] == ['Tanakh', 'Tanakh', 'Tanakh/Torah', 'Tanakh/Prophets', 'Tanakh/Writings', 'Tanakh/Prophets/Isaiah', 'Tanakh/Writings/Song of Songs', 'Tanakh/Prophets/I Samuel', 'Tanakh'], d['scope'])
    b0, b1, b2 = d['body']
    s.check('search body: nikud and extra spaces removed from the query, lemma field by default, exact on request, path filter, paging', b0 == {'query': 'חזון ישעיהו', 'type': 'text', 'field': 'naive_lemmatizer', 'size': 90, 'from': 0, 'filters': ['Tanakh/Prophets/Isaiah'], 'filter_fields': ['path'], 'source_proj': True} and b1['field'] == 'exact' and b1['from'] == 90 and b1['size'] == 50 and b2['query'] == '', (b0, b1))
    h = d['hits']
    s.check('search hits: one per verse (Sefaria returns one per edition), unknown books skipped, a range ref keeps its first verse, shared "seen" set across pages',
            [x[0] for x in h['p1']] == ['Isaiah 1:1', 'Obadiah 1:1', 'Psalms 119:176', 'Genesis 1:1-2'] and h['p2'] == ['Isaiah 2:3'], h)
    s.check('search hits: highlight keeps only <b>; the verse position is parsed', h['p1'][0][4] == '<b>חזון</b> y' and h['p1'][1][4] == '<b>חזון</b> עבדיה' and h['p1'][0][1:4] == [11, 1, 1] and h['p1'][2][1:4] == [26, 119, 176] and h['p1'][3][4] == 'p q', h['p1'])
    s.check('search hits: a null / malformed response gives nothing, no crash', h['none'] == [] and h['bad'] == [])
    return s

if __name__ == '__main__':
    su = run()
    for r in su.results:
        print(('PASS ' if r.passed else 'FAIL ') + r.name + ('' if r.passed else '  ' + str(r.detail)))
    sys.exit(0 if all(r.passed for r in su.results) else 1)
