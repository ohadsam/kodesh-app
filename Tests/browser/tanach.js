// Browser test for the "תנ״ך" tab (Playwright, Sefaria mocked with the REAL response shapes verified on 2026-12-14).
//   python3 -m http.server 8791 &   (from the repo root)   then   node Tests/browser/tanach.js
// Env: PW=/path/to/playwright, CHROME=/opt/pw-browsers/chromium, V=<app version>
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), vm = require('vm');
const V = process.env.V || '5.150';
const URL = 'http://127.0.0.1:8791/index.html';
let n = 0, f = 0;
const ok = (d, c, x) => { n++; if (c) console.log('OK:', d); else { f++; console.log('FAIL:', d, x !== undefined ? JSON.stringify(x) : ''); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp';
const shot = (page, name) => process.env.SHOTS ? page.screenshot({ path: `${OUT}/tn-${name}.png`, fullPage: false }) : null;     // SHOTS=1 → screenshots for a visual check

// the app's own data file: lengths of every chapter, commentaries per book
const ctx0 = {}; vm.createContext(ctx0);
vm.runInContext(fs.readFileSync(__dirname + '/../../js/tanach-data.js', 'utf8') + ';this.D={TANACH_BOOKS,TANACH_COMMENTARIES};', ctx0);
const BOOKS = ctx0.D.TANACH_BOOKS, COMMS = ctx0.D.TANACH_COMMENTARIES;
const bookEn = en => BOOKS.find(b => b.en === en);
const commEn = en => COMMS.find(c => c.en === en);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  const run = async (theme, w, fn, cacheOn) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([v, t, c]) => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('theme', t); localStorage.setItem('kodesh_app_v1', JSON.stringify({ _lastSeenVersion: v, cacheSettings: { enabled: !!c } })); } }, [V, theme, !!cacheOn]);
    const reqs = [], posts = [], st = { fail: new Set(), daily: 'Isaiah 3', searchTotal: 3 };
    await ctx.route(/sefaria|hebcal/, async r => {
      const rq = r.request(), u = decodeURIComponent(rq.url()); reqs.push(u);
      let body = '{"items":[],"calendar_items":[]}', status = 200, m;
      const json = o => { body = JSON.stringify(o); };
      if (rq.method() === 'POST' && /search-wrapper/.test(u)) {
        const q = JSON.parse(rq.postData() || '{}'); posts.push(q);
        const mk = (ref, he, hl, v) => ({ _source: { ref, heRef: he, version: v, lang: 'he', path: 'x' }, highlight: { [q.field]: [hl] } });
        const refs = [['Isaiah 1:1', 'ישעיהו א׳:א׳', '<b>חֲזוֹן</b> יְשַׁעְיָהוּ בֶן־אָמוֹץ <i onclick="x">y</i>'], ['Obadiah 1:1', 'עובדיה א׳:א׳', '<b>חֲזוֹן</b> עֹבַדְיָה']];
        const hits = []; refs.forEach(x => ['Miqra according to the Masorah', "Tanach with Ta'amei Hamikra", 'Tanach with Text Only'].forEach(v => hits.push(mk(x[0], x[1], x[2], v))));
        const from = q.from || 0;
        json({ hits: { total: { value: 6, relation: 'eq' }, hits: from ? [] : hits } });
        if (q.query === 'אאאאא') json({ hits: { total: { value: 0 }, hits: [] } });
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
      }
      if ([...st.fail].some(x => u.includes(x))) return r.fulfill({ status: 500, body: 'boom' });
      if ((m = u.match(/api\/v3\/texts\/(.+?) (\d+)\?version=hebrew\|(.+?)&/))) {
        const b = bookEn(m[1]), ch = +m[2], t = Array.from({ length: b.ch[ch - 1] }, (_, i) => (m[1] === 'Daniel' && ch === 2 && i >= 3 ? 'תרגום-דניאל-ב-' + (i + 1) : ''));
        json({ versions: [{ versionTitle: m[3], text: t }] });
      } else if ((m = u.match(/api\/texts\/(.+?) on (.+?), (Introduction|Foreword|Prelude)\?/))) {
        json({ he: ['הקדמה ראשונה של ' + m[1], 'הקדמה שנייה <script>window.__xss=1</script>'], ref: `${m[1]} on ${m[2]}, ${m[3]}` });
      } else if ((m = u.match(/api\/texts\/(.+?) on (.+?) (\d+):1-(\d+)\?/))) {
        const c = commEn(m[1]), b = bookEn(m[2]), ch = +m[3], N = +m[4];
        if (!c || !b || N !== b.ch[ch - 1]) { body = '{"error":"bad range"}'; return r.fulfill({ status: 200, contentType: 'application/json', body }); }
        // real shapes: Steinsaltz = one string per verse; the others [verse][comment]; some verses have none
        const he = Array.from({ length: N }, (_, i) => c.id === 'steinsaltz' ? `<b>לשון ${i + 1}</b> — ביאור שטיינזלץ ${i + 1}` : ((i + 1) % 3 === 1 ? [`<b>ד״ה ${i + 1}</b> ${c.he} על פסוק ${i + 1}`, `<i>עוד</i> ${c.he} ${i + 1}<img src=x onerror="window.__xss=1">`] : []));
        json({ he, sections: [ch, 1], toSections: [ch, N], ref: `${m[1]} on ${m[2]} ${ch}:1-${N}` });
      } else if ((m = u.match(/api\/texts\/((?:I |II )?[A-Za-z ]+?) (\d+)\?/))) {
        const b = bookEn(m[1]), ch = +m[2]; if (!b) return r.fulfill({ status: 404, body: '{}' });
        json({ he: Array.from({ length: b.ch[ch - 1] }, (_, i) => `פָּסוּק ${i + 1} שֶׁל ${b.he} ${ch}` + (i === 1 ? ' <span class="mam-kq"><span class="mam-kq-k">(כתיב)</span> <span class="mam-kq-q">[קרי]</span></span>' : '')), sections: [ch], ref: `${m[1]} ${ch}` });
      } else if (/api\/calendars/.test(u)) json({ calendar_items: [{ title: { en: '929', he: '929' }, ref: st.daily }] });
      await sleep(15);
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
    });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto(URL); await page.waitForTimeout(2000);
    await fn({ page, errors, reqs, posts, st, ctx });
    await ctx.close();
  };
  const count = (a, re) => a.filter(u => re.test(u)).length;
  const txt = (page, sel) => page.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);
  const wait = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true).catch(() => false);

  for (const [theme, w] of [['light', 380], ['dark', 360]]) await run(theme, w, async ({ page, errors, reqs, posts, st }) => {
    const T = `[${theme} ${w}px] `;
    // ── the tab itself, settings, visibility ──
    ok(T + 'tab button + bottom-nav button exist and are visible by default', await page.evaluate(() => { const v = id => { const e = document.getElementById(id); return !!e && e.style.display !== 'none' && e.offsetParent !== null; }; return v('t-tanach') && v('bn-tanach'); }));
    ok(T + 'it is in the settings visibility list (not hidden by default)', await page.evaluate(() => ALL_TABS.some(t => t.id === 'tanach' && !t.defaultHidden && !t.fixed) && isTabVisible('tanach')));
    await page.evaluate(() => setTabVisible('tanach', false));
    ok(T + 'hiding it removes both buttons', await page.evaluate(() => document.getElementById('t-tanach').style.display === 'none' && document.getElementById('bn-tanach').style.display === 'none'));
    await page.evaluate(() => setTabVisible('tanach', true));
    ok(T + '…and showing it brings them back', await page.evaluate(() => document.getElementById('t-tanach').style.display !== 'none'));

    // ── daily chapter (Sefaria's 929 item "Isaiah 3") ──
    await page.evaluate(() => showTab('tanach'));
    ok(T + 'daily: the 929 chapter loads (Isaiah 3 = 26 verses)', await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length === 26));
    const sub = await txt(page, '#tn-subtitle');
    ok(T + 'daily: subtitle names the book, chapter and position in the 929', /ישעיהו/.test(sub) && /פרק ג/.test(sub) && /\(\d+ מתוך 929\)/.test(sub), sub);
    ok(T + 'daily: Rashi is the default commentary, shown under verse 1 (bold lemma kept), nothing under verse 2', await wait(page, () => document.querySelector('#tn-content .tn-v[data-v="1"] .tn-c .tn-cl') && /רש"י/.test(document.querySelector('#tn-content .tn-v[data-v="1"] .tn-cl').textContent) && !document.querySelector('#tn-content .tn-v[data-v="2"] .tn-c')) && await page.evaluate(() => !!document.querySelector('#tn-content .tn-v[data-v="1"] .tn-ce b')));
    ok(T + 'daily: commentary was requested with a RANGE ref (Rashi on Isaiah 3:1-26)', count(reqs, /api\/texts\/Rashi on Isaiah 3:1-26/) === 1, reqs.filter(u => /Rashi/.test(u)));
    ok(T + 'daily: the done button is there', await page.evaluate(() => !!document.querySelector('#done-tanach .done-btn')));
    ok(T + 'no script/handler from Sefaria text survives (escaping/cleaning)', await page.evaluate(() => !window.__xss && !document.querySelector('#tn-content img, #tn-content script, #tn-content [onerror], #tn-content [onclick]')));
    const chips = await page.evaluate(() => [...document.querySelectorAll('#tn-ui .tn-ctl .rb-chip')].map(c => c.textContent + (c.classList.contains('rb-chip-on') ? '*' : '')));
    ok(T + 'daily: chips = exactly the commentaries Isaiah has (9), Rashi on', chips.join('|').startsWith('רש"י*') && chips.filter(x => !/הקדמות|תרגום/.test(x)).length === bookEn('Isaiah').c.length, chips);
    await page.evaluate(() => tnToggleComm('metzudat_david'));
    await page.waitForTimeout(400); await shot(page, T.includes('light') ? 'daily' : 'daily-dark');
    ok(T + 'turning Metzudat David on adds its blocks under the verses (Rashi stays)', await wait(page, () => document.querySelectorAll('#tn-content .tn-v[data-v="1"] .tn-c').length === 2));
    await page.evaluate(() => tnToggleComm('rashi'));
    ok(T + 'turning Rashi off removes only its blocks; the choice is remembered per book', await wait(page, () => document.querySelectorAll('#tn-content .tn-v[data-v="1"] .tn-c').length === 1) && await page.evaluate(() => JSON.stringify(appState.tanach.cb.Isaiah) === '["metzudat_david"]'));
    await page.evaluate(() => { tnToggleComm('metzudat_david'); });
    ok(T + 'turning off the LAST commentary leaves none (it does not snap back to the default)', await wait(page, () => document.querySelectorAll('#tn-content .tn-c').length === 0) && await page.evaluate(() => _tnActive(tanachBook('Isaiah')).length === 0));
    await page.evaluate(() => tnToggleComm('steinsaltz'));
    ok(T + 'Steinsaltz (one string per verse) is placed on every verse', await wait(page, () => document.querySelectorAll('#tn-content .tn-v .tn-c').length === 26));

    // ── personal sequential track (independent of the 929 calendar, own "learned" marks) ──
    ok(T + 'the daily tab says (929) in its name', /929/.test(await txt(page, '#tn-m-daily')) && /929/.test(await txt(page, '#tn-title')));
    await page.click('#tn-m-seq'); await page.waitForTimeout(600);
    ok(T + 'personal track starts at Genesis 1 and says it moves on only after "learned"', await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length === 31) && /בראשית/.test(await txt(page, '#tn-subtitle')) && /רק אחרי/.test(await txt(page, '#tn-ui')));
    await page.click('#tn-bottom .rb-btn-gold'); await page.waitForTimeout(700);
    ok(T + '"learned and continue" marks Genesis 1 with its OWN key (not the books-mode/929 one) and shows chapter 2', await page.evaluate(() => appState.done_tanach_seq_Genesis_1 === true && !appState.done_tanach_Genesis_1 && _tn.seq === 2) && await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length === 25));
    await page.evaluate(() => tnSeqJump(tanachBook('Ruth').idx, 3)); await page.waitForTimeout(500);
    ok(T + 'jumping sets the starting point (Ruth 3 = position 3+? in the 929 order)', await page.evaluate(() => _tn.seq === tanachPosition(tanachBook('Ruth'), 3)) && await wait(page, () => /רות/.test(document.getElementById('tn-subtitle').textContent)));
    const cap0 = await page.evaluate(() => BM_ADAPTERS.tanach.capture());
    ok(T + 'bookmark captures the track position', cap0 && cap0.mode === 'seq' && cap0.pos === await page.evaluate(() => _tn.seq), cap0);
    await page.reload(); await page.waitForTimeout(2000); await page.evaluate(() => showTab('tanach')); await page.waitForTimeout(1200);
    ok(T + 'the position survives a reload', await page.evaluate(() => _tn.mode === 'seq' && _tn.seq === tanachPosition(tanachBook('Ruth'), 3)));
    await page.click('#tn-m-daily'); await page.waitForTimeout(700);

    // ── find in chapter ──
    await page.fill('#tn-find', 'פסוק 5'); await page.waitForTimeout(300);
    ok(T + 'find in the chapter highlights matches through the nikud', (await page.evaluate(() => document.querySelectorAll('#tn-content mark.rb-hit').length)) >= 1);
    await page.fill('#tn-find', '');

    // ── all books ──
    await page.click('#tn-m-books'); await page.waitForTimeout(500);
    ok(T + 'books mode: the daily chapter is carried over (Isaiah 3), book/chapter selectors and 66 chips', await page.evaluate(() => document.getElementById('tn-book').selectedOptions[0].textContent === 'ישעיהו' && document.querySelectorAll('#tn-chips .rb-chip').length === 66 && document.querySelector('#tn-chips .rb-chip-on').textContent.trim() === '3'));
    ok(T + 'the book select lists all 39 books in 3 groups', await page.evaluate(() => document.querySelectorAll('#tn-book option').length === 39 && document.querySelectorAll('#tn-book optgroup').length === 3));
    await page.selectOption('#tn-book', String(bookEn('Genesis').idx)); await page.waitForTimeout(800);
    ok(T + 'picking Genesis opens chapter 1 (31 verses); the last commentary choice (Steinsaltz) follows the reader to a book never opened before', await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length === 31 && /שטיינזלץ/.test((document.querySelector('#tn-content .tn-cl') || {}).textContent || '')));
    ok(T + 'ketiv/qere is marked, a petucha/setuma mark would be a box (no raw markup leaks)', await page.evaluate(() => !!document.querySelector('#tn-content .tn-kq-k') && !/<span|mam-/.test(document.getElementById('tn-content').textContent)));
    await page.click('#tn-bottom .rb-btn-gold'); await page.waitForTimeout(900);
    ok(T + '"mark as learned and continue" marks Genesis 1 and moves to chapter 2; the chip shows ✓', await page.evaluate(() => appState.done_tanach_Genesis_1 === true && _tn.ch === 2 && /✓/.test(document.querySelector('#tn-chips .rb-chip[data-tc="1"]').textContent)));
    await page.evaluate(() => tnOpen(tanachBook('Genesis').idx, 50));
    await page.waitForTimeout(500); await page.evaluate(() => tnStep(1));
    ok(T + 'next after Genesis 50 = Exodus 1 (across books)', await wait(page, () => _tn.book === 'Exodus' && _tn.ch === 1));
    await page.evaluate(() => tnOpen(tanachBook('Malachi').idx, 3)); await page.waitForTimeout(400); await page.evaluate(() => tnStep(1));
    ok(T + 'next after Malachi 3 = Psalms 1 (Prophets → Writings)', await wait(page, () => _tn.book === 'Psalms' && _tn.ch === 1));
    await page.evaluate(() => tnOpen(tanachBook('Genesis').idx, 1)); await page.waitForTimeout(400);
    ok(T + 'there is nothing before Genesis 1 (the button is disabled)', await page.evaluate(() => document.querySelector('#tn-ui .rb-navrow .rb-btn').disabled));

    // ── introductions ──
    await shot(page, T.includes('light') ? 'genesis' : 'genesis-dark');
    ok(T + 'Genesis has the commentators\' introductions (toggle chip + collapsed block)', await page.evaluate(() => !!document.querySelector('#tn-content details.tn-intro') && /הקדמות/.test(document.getElementById('tn-ui').textContent)));
    await page.evaluate(() => { document.querySelector('details.tn-intro').open = true; document.querySelector('details.tn-intro-i').open = true; });
    ok(T + 'opening one loads it (by its real node ref), paragraphs shown, scripts stripped', await wait(page, () => /הקדמה ראשונה/.test((document.querySelector('.tn-intro-b') || {}).textContent || '')) && !(await page.evaluate(() => window.__xss)) && count(reqs, /api\/texts\/Ibn Ezra on Genesis, Introduction/) === 1, reqs.filter(u => /Introduction/.test(u)));
    await page.evaluate(() => tnToggle('intro'));
    ok(T + 'the intro toggle hides the block', await page.evaluate(() => !document.querySelector('#tn-content details.tn-intro')));
    await page.evaluate(() => tnToggle('intro'));

    // ── Aramaic ──
    await page.evaluate(() => tnOpen(tanachBook('Daniel').idx, 2)); await page.waitForTimeout(600);
    await page.waitForTimeout(500); await shot(page, T.includes('light') ? 'daniel' : 'daniel-dark');
    ok(T + 'Daniel 2: Hebrew translation under verses 4+ only, labelled; none under verse 3', await wait(page, () => !!document.querySelector('#tn-content .tn-v[data-v="4"] .tn-tr') && !document.querySelector('#tn-content .tn-v[data-v="3"] .tn-tr') && /הרב דן בארי/.test(document.querySelector('.tn-tr .tn-cl').textContent)));
    ok(T + 'the translation came from the v3 API with the exact version title', count(reqs, /api\/v3\/texts\/Daniel 2\?version=hebrew\|Biblical Aramaic into Hebrew, Rabbi Dan Be'eri, 2004/) === 1, reqs.filter(u => /v3/.test(u)));
    await page.evaluate(() => tnToggle('trans'));
    ok(T + 'the translation toggle hides it', await page.evaluate(() => !document.querySelector('#tn-content .tn-tr')));
    await page.evaluate(() => tnToggle('trans'));
    await page.evaluate(() => tnOpen(tanachBook('Daniel').idx, 1)); await page.waitForTimeout(500);
    ok(T + 'Daniel 1 (Hebrew) makes no translation request', count(reqs, /api\/v3\/texts\/Daniel 1/) === 0);

    // ── whole book ──
    await page.evaluate(() => tnOpen(tanachBook('Joel').idx, 1)); await page.waitForTimeout(500);
    await page.selectOption('#tn-view', 'book');
    ok(T + 'whole-book view: Joel = 4 chapter sections, all filled (they are within the lazy-load margin)', await wait(page, () => document.querySelectorAll('#tn-content .tn-chap').length === 4 && document.querySelectorAll('#tn-content .tn-chap .tn-v').length === 20 + 27 + 5 + 21));
    await shot(page, T.includes('light') ? 'book' : 'book-dark');
    ok(T + 'whole-book: every chapter has its commentary too (Rashi)', await wait(page, () => document.querySelectorAll('#tn-content .tn-chap .tn-c').length >= 4));
    await page.evaluate(() => tnToggleComm('malbim'));
    ok(T + 'whole-book: toggling a commentary refreshes all loaded chapters', await wait(page, () => [...document.querySelectorAll('#tn-content .tn-chap')].every(s => s.querySelector('.tn-c .tn-cl') && [...s.querySelectorAll('.tn-cl')].some(l => /מלבי"ם/.test(l.textContent)))));
    ok(T + 'whole-book view: no done button (it belongs to a single chapter) and the header says so', await page.evaluate(() => !document.querySelector('#done-tanach .done-btn') && /הספר כולו/.test(document.getElementById('tn-subtitle').textContent)));
    await page.selectOption('#tn-view', 'chapter'); await page.waitForTimeout(400);
    ok(T + 'back to a single chapter', await wait(page, () => document.querySelectorAll('#tn-content .tn-chap').length === 0 && document.querySelectorAll('#tn-content .tn-v').length > 0));

    // ── a failing commentary: honest message + retry ──
    st.fail.add('Radak on Joel'); await page.evaluate(() => { const b = tanachBook('Joel'); _tn.cb[b.slug] = ['radak']; _tnSave(); tnOpen(b.idx, 2); });
    ok(T + 'a commentary that fails says so (the text still shows) and offers a retry', await wait(page, () => /לא נטען/.test(document.getElementById('tn-status').textContent) && document.querySelectorAll('#tn-content .tn-v').length === 27));
    st.fail.clear(); await page.evaluate(() => tnRetryComm('radak'));
    ok(T + 'retry fetches it again and shows it', await wait(page, () => document.querySelectorAll('#tn-content .tn-c').length > 0 && !/לא נטען/.test(document.getElementById('tn-status').textContent)));

    // ── search ──
    await page.click('#tn-m-search'); await page.waitForTimeout(400);
    ok(T + 'search mode shows the box, the scope list (all / 3 sections / 39 books) and the exact toggle', await page.evaluate(() => !!document.getElementById('tn-q') && document.querySelectorAll('#tn-scope option').length === 1 + 3 + 39));
    await page.fill('#tn-q', 'חזון'); await page.click('#tn-ui .rb-btn-gold'); await page.waitForTimeout(900);
    const body0 = posts[posts.length - 1] || {};
    ok(T + 'search POST: lemma search over "Tanakh", Hebrew query without nikud, filter on path', body0.query === 'חזון' && body0.field === 'naive_lemmatizer' && body0.filters.join() === 'Tanakh' && body0.filter_fields.join() === 'path' && body0.type === 'text', body0);
    await shot(page, T.includes('light') ? 'search' : 'search-dark');
    ok(T + 'results are one per verse although Sefaria sent each verse 3 times (3 Hebrew editions)', await page.evaluate(() => document.querySelectorAll('#tn-content .tn-res').length === 2));
    ok(T + 'matched words are bold; any other markup in the snippet is stripped', await page.evaluate(() => !!document.querySelector('#tn-content .tn-res-txt b') && !document.querySelector('#tn-content .tn-res-txt i, #tn-content [onclick*="x"]')));
    await page.selectOption('#tn-scope', 'Isaiah'); await page.waitForTimeout(700);
    ok(T + 'choosing a book searches only there (filters = Tanakh/Prophets/Isaiah)', (posts[posts.length - 1] || {}).filters.join() === 'Tanakh/Prophets/Isaiah');
    await page.selectOption('#tn-scope', 'ketuvim'); await page.waitForTimeout(500);
    ok(T + '…and a section (Tanakh/Writings)', (posts[posts.length - 1] || {}).filters.join() === 'Tanakh/Writings');
    await page.click('#tn-ui .tn-ctl .rb-chip'); await page.waitForTimeout(500);
    ok(T + 'the exact-match toggle switches the field', (posts[posts.length - 1] || {}).field === 'exact');
    await page.fill('#tn-q', 'אאאאא'); await page.click('#tn-ui .rb-btn-gold'); await page.waitForTimeout(600);
    ok(T + 'no hits → an honest message that echoes the query escaped', /לא נמצאו תוצאות עבור «אאאאא»/.test(await txt(page, '#tn-content')));
    await page.fill('#tn-q', '<img src=x onerror=window.__xss=2>'); await page.click('#tn-ui .rb-btn-gold'); await page.waitForTimeout(600);
    ok(T + 'a query typed with markup is escaped in the message', !(await page.evaluate(() => window.__xss === 2 || !!document.querySelector('#tn-content img'))));
    await page.selectOption('#tn-scope', 'all'); await page.fill('#tn-q', 'חזון'); await page.click('#tn-ui .rb-btn-gold'); await page.waitForTimeout(600);
    await page.click('#tn-content .tn-res'); await page.waitForTimeout(900);
    ok(T + 'clicking a result opens that chapter (Isaiah 1) in books mode and focuses the verse', await wait(page, () => _tn.mode === 'books' && _tn.book === 'Isaiah' && _tn.ch === 1 && !!document.querySelector('#tn-content .tn-v.tn-flash, #tn-content .tn-v[data-v="1"]')));

    // ── global search + bookmarks ──
    const g = await page.evaluate(() => srSearch('ישעיהו 5').filter(r => r.kind === 'tanachbook').map(r => ({ t: r.title, go: r.go })));
    ok(T + 'global search: "ישעיהו 5" offers Isaiah chapter 5', g.length >= 1 && g[0].go.b === 11 && g[0].go.ch === 5, g);
    const g2 = await page.evaluate(() => srSearch('תנך').some(r => r.kind === 'tab' && r.go.tab === 'tanach'));
    ok(T + 'global search finds the tab itself', g2);
    await page.evaluate(() => tnOpen(tanachBook('Ruth').idx, 3)); await page.waitForTimeout(500);
    const cap = await page.evaluate(() => BM_ADAPTERS.tanach.capture());
    ok(T + 'bookmark adapter captures book + chapter + mode', cap && cap.mode === 'books' && cap.book === 'Ruth' && cap.ch === 3, cap);
    await page.evaluate(() => tnOpen(tanachBook('Genesis').idx, 1)); await page.waitForTimeout(400);
    await page.evaluate(c => BM_ADAPTERS.tanach.restore(c), cap); await page.waitForTimeout(700);
    ok(T + '…and restores it', await wait(page, () => _tn.book === 'Ruth' && _tn.ch === 3));
    ok(T + 'a date change (loadTab again) does not reload the book chapter being read', await page.evaluate(async () => { const before = document.getElementById('tn-content'); const first = before.querySelector('.tn-v'); loadTab('tanach'); await new Promise(r => setTimeout(r, 300)); return before.querySelector('.tn-v') === first; }));
    ok(T + 'no page errors', errors.length === 0, errors);
  });

  // ── persistence + the IndexedDB cache ──
  await run('light', 380, async ({ page, errors, reqs }) => {
    await page.evaluate(() => { showTab('tanach'); });
    await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length > 0); await page.waitForTimeout(800);
    await page.evaluate(() => tnOpen(tanachBook('Psalms').idx, 23)); await page.waitForTimeout(1500);
    const before = count(reqs, /api\/texts\/Psalms 23\?/), cb = count(reqs, /api\/texts\/Rashi on Psalms 23/);
    ok('first visit: chapter and Rashi fetched once each', before === 1 && cb === 1, { before, cb });
    await page.waitForTimeout(600);
    await page.reload(); await page.waitForTimeout(2200);
    await page.evaluate(() => showTab('tanach')); await page.waitForTimeout(1800);
    ok('after a reload the tab reopens on the same book/chapter/mode (saved state)', await page.evaluate(() => _tn.mode === 'books' && _tn.book === 'Psalms' && _tn.ch === 23));
    ok('…and the text + commentary come from IndexedDB (no new requests)', await wait(page, () => document.querySelectorAll('#tn-content .tn-v').length === 6) && count(reqs, /api\/texts\/Psalms 23\?/) === 1 && count(reqs, /api\/texts\/Rashi on Psalms 23/) === 1, { t: count(reqs, /api\/texts\/Psalms 23\?/), c: count(reqs, /api\/texts\/Rashi on Psalms 23/) });
    ok('the cache settings list the new tab', await page.evaluate(() => CACHE_TABS.some(t => t.id === 'tanach')));
    ok('no page errors (persistence)', errors.length === 0, errors);
  }, true);

  await run('light', 380, async ({ page, errors, st, reqs }) => {
    st.daily = 'Bogus Book 3';
    await page.evaluate(() => showTab('tanach')); await page.waitForTimeout(1200);
    ok('daily with an unknown book from the calendar: a Hebrew error + a way out (books mode), no crash', /לא זוהה|פרק לא מזוהה/.test(await txt(page, '#tn-content')) && /כל הספרים/.test(await txt(page, '#tn-content')));
    ok('no page errors (bad daily item)', errors.length === 0, errors);
  });

  console.log(`${n - f}/${n} passed`); await browser.close(); process.exit(f ? 1 : 0);
})();
