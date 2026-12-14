"""
test_api_tanach.py
LIVE checks of everything the "תנ״ך" tab takes from Sefaria, against js/tanach-data.js (the app's own tables, read through node):
  · /api/shape/<Book>                 chapter + verse counts of all 39 books (929 chapters)
  · /api/texts/<Book> <ch>            every chapter has Hebrew text with exactly the expected number of verses  (--full: all 929)
  · "<Commentary> on <Book> c:1-N"    every commentary the data lists really has text and Sefaria's he[verse][comment] shape,
                                      placed by data.sections like the app does (tanachAlignComm)
  · "<Commentary> on <Book>, <Node>"  every listed introduction exists under that exact title (not a fuzzy fallback)
  · v3 text API, Be'eri version       the Aramaic translation covers exactly TANACH_ARAMAIC (and nothing else of Daniel/Ezra)
  · POST /api/search-wrapper/es8      the app's own request body returns Hebrew verses of Tanakh, per-book paths all valid
  · /api/calendars                    the 929 item parses to a real chapter
Network required: in the sandbox (egress blocked) every check fails with a proxy error – the release checklist treats that as a
warning. CI runs it for real: .github/workflows/tanach-api-check.yml (push / weekly / manual).
Usage: python3 Tests/test_api_tanach.py [--full]      (--full = every chapter and every commentary sample; default samples)
"""
import json, subprocess, sys, time, datetime
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
sys.path.insert(0, str(Path(__file__).parent))
from test_runner import TestSuite

ROOT = Path(__file__).parent.parent
BASE = 'https://www.sefaria.org/api'
TIMEOUT = 40
FULL = '--full' in sys.argv

NODE = r"""
const fs = require('fs'), vm = require('vm'); const ctx = { console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/tanach-data.js','utf8') + ';this.T={TANACH_BOOKS,TANACH_COMMENTARIES,TANACH_ARAMAIC,TANACH_ARAMAIC_VERSION,tanachBook,tanachCommRef,tanachIntroRef,tanachRef,tanachParseRef,tanachSearchBody,tanachSearchHits,tanachAlignComm,tanachScopePath,tanachV3Verses};', ctx);
const T = ctx.T;
console.log(JSON.stringify({ books: T.TANACH_BOOKS, comm: T.TANACH_COMMENTARIES, aram: T.TANACH_ARAMAIC, ver: T.TANACH_ARAMAIC_VERSION,
  body: T.tanachSearchBody('חזון ישעיהו', 'Isaiah', false), bodyAll: T.tanachSearchBody('ברא אלהים', 'all', true), bodyBook: ['Genesis','Song of Songs','I Samuel'].map(b => T.tanachSearchBody('את', b, false, 0, 3)) }));
"""
JS = r"""
const fs = require('fs'), vm = require('vm'); const ctx = { console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/tanach-data.js','utf8') + ';this.T={tanachBook,tanachCommRef,tanachIntroRef,tanachRef,tanachParseRef,tanachAlignComm,tanachSearchHits,tanachScopePath};', ctx);
const { fn, calls } = JSON.parse(fs.readFileSync(0, 'utf8'));
const conv = a => (a && typeof a === 'object' && '$book' in a) ? ctx.T.tanachBook(a.$book) : (a && typeof a === 'object' && '$set' in a) ? new Set() : a;
console.log(JSON.stringify(calls.map(args => ctx.T[fn](...args.map(conv)))));
"""

def node_batch(fn, calls):
    """Run js/tanach-data.js's `fn` once per args list (one node process for all); {'$book': 'Isaiah'} → the book object."""
    r = subprocess.run(['node', '-e', JS], cwd=ROOT, input=json.dumps({'fn': fn, 'calls': calls}), capture_output=True, text=True, timeout=120)
    if r.returncode: raise RuntimeError(r.stderr[:300])
    return json.loads(r.stdout)

def node_call(fn, *args):
    return node_batch(fn, [list(args)])[0]

def get(path, params=None):
    import requests
    last = None
    for k in range(3):
        try:
            r = requests.get(path if path.startswith('http') else f'{BASE}/{path}', params=params, timeout=TIMEOUT, headers={'User-Agent': 'itim-ci'})
            if r.status_code in (404, 400): return None
            r.raise_for_status()
            return r.json()
        except Exception as e:
            last = e; time.sleep(1 + k)
    raise last

def post(body):
    import requests
    last = None
    for k in range(3):
        try:
            r = requests.post(f'{BASE}/search-wrapper/es8', json=body, timeout=TIMEOUT, headers={'User-Agent': 'itim-ci', 'Origin': 'https://ohadsam.github.io'})
            r.raise_for_status()
            return r.json(), r.headers
        except Exception as e:
            last = e; time.sleep(1 + k)
    raise last

def flat(x):
    return [y for z in x for y in flat(z)] if isinstance(x, list) else ([x] if isinstance(x, str) and x.strip() else [])

def pmap(fn, items, n=8):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(fn, items))

def run() -> TestSuite:
    s = TestSuite('Tanach API (Sefaria)' + (' – full' if FULL else ''))
    try:
        r = subprocess.run(['node', '-e', NODE], cwd=ROOT, capture_output=True, text=True, timeout=30)
        D = json.loads(r.stdout)
    except Exception as e:
        s.fail('read js/tanach-data.js through node', str(e)[:300]); return s
    books, comm = D['books'], {c['id']: c for c in D['comm']}
    try:
        sh0 = get('shape/Genesis')
        s.check('Sefaria reachable (shape/Genesis)', bool(sh0))
    except Exception as e:
        s.fail('Sefaria reachable (shape/Genesis)', str(e)[:300]); return s

    # ── 1. shapes ──
    def shape(b):
        d = get('shape/' + quote(b['en']))
        d = d[0] if isinstance(d, list) else d
        return b['en'], (d or {}).get('chapters')
    shapes = dict(pmap(shape, books))
    bad = [(b['en'], shapes.get(b['en']) and (len(shapes[b['en']]), len(b['ch']))) for b in books if shapes.get(b['en']) != b['ch']]
    s.check('shape: chapter and verse counts of all 39 books equal the data (929 chapters)', not bad, f'{len(bad)} differ: {bad[:4]}')

    # ── 2. chapter texts ──
    todo = [(b, c) for b in books for c in (range(1, len(b['ch']) + 1) if FULL else sorted({1, (len(b['ch']) + 1) // 2, len(b['ch'])}))]
    def chap(a):
        b, c = a
        d = get(f"texts/{quote(b['en'] + ' ' + str(c))}", {'lang': 'he', 'commentary': 0, 'context': 0})
        he = (d or {}).get('he')
        return b['en'], c, (len(he) if isinstance(he, list) and not any(isinstance(x, list) for x in he) else None), sum(1 for x in (he if isinstance(he, list) else []) if isinstance(x, str) and x.strip())
    res = pmap(chap, todo)
    wrong = [(e, c, n, ne) for (e, c, n, ne), (b, _) in zip(res, todo) if n != b['ch'][c - 1] or ne != n]
    s.check(f'texts: {len(todo)} chapters{" (every chapter of Tanakh)" if FULL else " sampled"} have flat Hebrew text with exactly the expected verse count, no empty verse', not wrong, f'{len(wrong)} wrong: {wrong[:4]}')

    # ── 3. commentaries ──
    jobs = []
    for b in books:
        for cid in b['c']:
            for c in (sorted({1, (len(b['ch']) + 1) // 2, len(b['ch'])}) if FULL else [1]):
                jobs.append((b, cid, c))
    refs = node_batch('tanachCommRef', [[cid, {'$book': b['en']}, c] for b, cid, c in jobs])
    def com(a):
        (b, cid, c), ref = a
        d = get('texts/' + quote(ref), {'lang': 'he', 'commentary': 0, 'context': 0})
        he = d.get('he') if d else None
        okshape = isinstance(he, list) and len(he) <= b['ch'][c - 1] and (d.get('sections') or [c, 1])[-1] in (1, '1')
        return ref, d, okshape
    fetched = pmap(com, list(zip(jobs, refs)))
    aligned = node_batch('tanachAlignComm', [[d, b['ch'][c - 1]] for (b, cid, c), (ref, d, ok) in zip(jobs, fetched)])
    cres = [(ref, bool(d and d.get('he')) and al['total'] > 0, ok) for (ref, d, ok), al in zip(fetched, aligned)]
    # a book/commentary pair may be empty on its FIRST chapter only (e.g. a commentary starting later) – judge per pair
    pair_ok = {}
    for (b, cid, c), (ref, has, okshape) in zip(jobs, cres): pair_ok.setdefault((b['en'], cid), []).append((has, okshape, ref))
    nonempty_pairs = {k: v for k, v in pair_ok.items() if any(h for h, _, _ in v)}
    empty = [k for k, v in pair_ok.items() if not any(h for h, _, _ in v)]
    s.check(f'commentaries: all {len(pair_ok)} (book, commentary) pairs in the data have text on the sampled chapters', not empty, f'{len(empty)} empty: {empty[:6]}')
    badshape = [v[0][2] for k, v in nonempty_pairs.items() if not all(o for h, o, _ in v if h)]
    s.check('commentaries: responses have the he[verse][comment] shape starting at verse 1 (the app\'s placement assumption)', not badshape, badshape[:4])
    if FULL:   # data that went stale the other way: a commentary Sefaria now HAS on a book we do not list
        extra = [(b, cid) for b in books for cid in comm if cid not in b['c']]
        xrefs = node_batch('tanachCommRef', [[cid, {'$book': b['en']}, 1] for b, cid in extra])
        def chk(a):
            (b, cid), ref = a
            d = get('texts/' + quote(ref), {'lang': 'he', 'commentary': 0, 'context': 0})
            return b['en'], cid, bool(d and flat(d.get('he')))
        news = [(e, c) for e, c, has in pmap(chk, list(zip(extra, xrefs))) if has]
        (s.warn if news else s.ok)('commentaries: nothing new on Sefaria that the data does not list', f'Sefaria now has: {news[:8]} – add to TANACH_BOOKS[].c' if news else '')

    # ── 4. introductions ──
    ij = [(b, cid, n) for b in books for cid, ns in (b.get('intro') or {}).items() for n in ns]
    irefs = node_batch('tanachIntroRef', [[cid, {'$book': b['en']}, n] for b, cid, n in ij])
    def intro(a):
        ref = a
        d = get('texts/' + quote(ref), {'lang': 'he', 'commentary': 0, 'context': 0})
        return ref, d and d.get('ref'), len(flat((d or {}).get('he')))
    ires = pmap(intro, irefs)
    badi = [(ref, got, n) for ref, got, n in ires if not (got == ref and n > 0)]
    s.check(f'introductions: all {len(ij)} listed ones exist under exactly that title and have text', not badi, badi[:4])

    # ── 5. Aramaic ──
    ver = D['ver']
    def ar(a):
        b, c = a
        d = get(f'v3/texts/{quote(b + " " + str(c))}', {'version': 'hebrew|' + ver, 'return_format': 'text_only'})
        vs = (d or {}).get('versions') or []
        t = vs[0].get('text') if vs else None
        ne = [i + 1 for i, x in enumerate(t if isinstance(t, list) else []) if x]
        return b, c, ((ne[0], ne[-1]) if ne else None), (vs[0].get('versionTitle') if vs else None)
    chs = [('Daniel', c) for c in range(1, 13)] + [('Ezra', c) for c in range(1, 11)]
    ares = pmap(ar, chs)
    want = {(b, int(c)): tuple(r) for b, m in D['aram'].items() for c, r in m.items()}
    got = {(b, c): r for b, c, r, _ in ares if r}
    s.check('Aramaic: the Be\'eri translation covers exactly the table (Daniel 2:4–7:28, Ezra 4:8–6:18, 7:11–26), version title as written', got == want and all(t == ver for _, _, r, t in ares if r), {'want_not_got': {k: v for k, v in want.items() if got.get(k) != v}, 'got_not_want': {k: v for k, v in got.items() if k not in want}})

    # ── 6. search ──
    try:
        j, hd = post(D['body'])
        hits = j['hits']['hits']
        refs = node_call('tanachSearchHits', j, {'$set': 1})
        s.check('search: the app\'s own request (Isaiah, "חזון ישעיהו") returns Hebrew verses of Isaiah only, with highlights', len(hits) > 0 and refs and all(h['b'] == 11 for h in refs) and any('<b>' in h['html'] for h in refs) and (hd.get('access-control-allow-origin') in ('*', 'https://ohadsam.github.io')), (hd.get('access-control-allow-origin'), refs[:2]))
        j2, _ = post(D['bodyAll'])
        agg = {x['key'] for x in post(dict(D['bodyAll'], aggs=['path'], size=1))[0].get('aggregations', {}).get('path', {}).get('buckets', [])}
        s.check('search: whole-Tanakh search works (exact field) and results lie in Tanakh/…', len(j2['hits']['hits']) > 0 and all(x.startswith('Tanakh/') for x in agg), sorted(agg)[:5])
        paths = node_batch('tanachScopePath', [[b['en']] for b in books])
        pj = pmap(lambda a: (a[0]['en'], post(dict(D['bodyBook'][0], query='את', filters=[a[1]], size=1))[0]['hits']['total']), list(zip(books, paths)), 4)
        none = [e for e, t in pj if not (t if isinstance(t, int) else t.get('value', 0))]
        s.check('search: every book\'s path filter (Tanakh/<section>/<Book>) is valid — each returns hits for "את"', not none, none)
        sec = [post(dict(D['bodyBook'][0], query='את', filters=[k], size=1))[0]['hits']['total'] for k in node_batch('tanachScopePath', [['torah'], ['neviim'], ['ketuvim']])]
        s.check('search: the three section paths return hits', all((t if isinstance(t, int) else t.get('value', 0)) > 0 for t in sec), sec)
    except Exception as e:
        s.fail('search-wrapper/es8', str(e)[:300])

    # ── 7. the daily 929 item ──
    try:
        bad_days, seen = [], []
        for off in (0, 1, 2, 30, 200):
            d = datetime.date.today() + datetime.timedelta(days=off)
            cal = get('calendars', {'diaspora': 0, 'year': d.year, 'month': d.month, 'day': d.day})
            it = next((i for i in (cal or {}).get('calendar_items', []) if '929' in ((i.get('title') or {}).get('en', '') + (i.get('title') or {}).get('he', ''))), None)
            p = it and node_call('tanachParseRef', it.get('ref'))
            seen.append(it and it.get('ref'))
            if not p: bad_days.append((str(d), it and it.get('ref')))
        s.check('calendar: the 929 item exists on 5 sample days and its ref is a real chapter of our table', not bad_days, {'bad': bad_days, 'seen': seen})
    except Exception as e:
        s.fail('calendar 929', str(e)[:300])
    return s

if __name__ == '__main__':
    su = run()
    for r in su.results:
        print(('PASS ' if r.passed and not r.warn else 'WARN ' if r.warn else 'FAIL ') + r.name + ('' if r.passed and not r.warn else '  ' + str(r.detail)))
    p, t, el = su.summary(); print(f'{p}/{t} in {el:.0f}s')
    sys.exit(0 if all(r.passed for r in su.results) else 1)
