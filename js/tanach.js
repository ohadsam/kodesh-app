// ═══════════════════════════════════════════════════════════════════════
// TANACH.JS – the "תנ״ך" tab: the daily chapter (Sefaria's 929 cycle), every chapter of all 39 books with the
// commentaries Sefaria has on them placed under the verse they explain, the whole book on one scroll, the
// commentators' own introductions, a Hebrew translation of the Aramaic stretches, and full-text search.
//
//   data + pure helpers   js/tanach-data.js (TANACH_BOOKS, tanachCommRef, tanachAlignComm, tanachSearchBody …)
//   tabs                  daily | books | search          (appState.tanach.mode)
//   loadTanachTab()       entry point (js/app.js loadTab); a date change re-runs it → the daily chapter follows the date
//   tnOpen(b, ch)         open a chapter (books/search modes);  tnStep(±1) previous/next chapter across books
//   models                _tnModels['b:ch'] = { verses[], comm{id:{by,total}|{err}}, trans[] } – one fetch of each thing per session
//                         (+ the IndexedDB cache, tab 'tanach': text + commentaries are readable offline once seen)
// State: appState.tanach = { mode, book, ch, view:'chapter'|'book', comms:[ids], intro, trans, scope, exact };
// read-markers: updateDoneButton('tanach', tanachDoneKey(b, ch)).
// ═══════════════════════════════════════════════════════════════════════

const _TN_DEFAULTS = { mode: 'daily', book: 'Genesis', ch: 1, view: 'chapter', comms: [], cb: {}, seq: 1, intro: true, trans: true, scope: 'all', exact: false };
let _tn = Object.assign({}, _TN_DEFAULTS);
let _tnDaily = null;                               // {b, ch} – today's chapter in the 929 cycle
let _tnToken = 0;                                  // a newer navigation wins
const _tnModels = {};                              // 'b:ch' → model
const _tnEl = id => document.getElementById(id);
const _tnPalette = ['#c9a54a', '#5fb3c9', '#7ed6a0', '#d68a8a', '#b79ae0', '#e0b36b', '#8fb8e0', '#c2d86f', '#e09ac2', '#9ad6c9', '#d6c28a', '#a0a8e0', '#e0a07a', '#7ecbe0'];

// ── State ───────────────────────────────────────────────────────────────
function _tnLoadSaved() {
  const s = appState.tanach || {};
  const b = tanachBook(s.book) || tanachBook(_TN_DEFAULTS.book);
  _tn = {
    mode: ['daily', 'seq', 'books', 'search'].includes(s.mode) ? s.mode : 'daily',
    seq: Math.min(Math.max(parseInt(s.seq) || 1, 1), TANACH_TOTAL_CHAPTERS),
    book: b.en, ch: tanachChapterBounds(b, s.ch),
    view: s.view === 'book' ? 'book' : 'chapter',
    comms: Array.isArray(s.comms) ? s.comms.filter(id => tanachComm(id)) : [],
    cb: s.cb && typeof s.cb === 'object' ? s.cb : {},
    intro: s.intro !== false, trans: s.trans !== false,
    scope: s.scope && (s.scope === 'all' || TANACH_SECTIONS.some(x => x.id === s.scope) || tanachBook(s.scope)) ? s.scope : 'all',
    exact: !!s.exact,
  };
}
function _tnSave() { appState.tanach = Object.assign({}, _tn); saveState(); }
const _tnBook = () => tanachBook(_tn.book);
// the commentaries on screen for a book: what the reader chose there (even none), else the last choice / a default
const _tnActive = b => Array.isArray(_tn.cb[b.slug]) ? _tn.cb[b.slug].filter(id => b.c.includes(id)) : tanachPickComms(b, _tn.comms);
const _tnIsDone = (b, ch) => !!appState['done_tanach_' + tanachDoneKey(b, ch)];
function _tnDoneCount(b) { let c = 0; for (let i = 1; i <= b.ch.length; i++) if (_tnIsDone(b, i)) c++; return c; }

// ── Loading (cached models, one request per thing) ─────────────────────
async function _tnVerses(b, ch) {
  const data = await sefariaText(tanachRef(b, ch), 120, 'tanach');
  let he = data && data.he;
  he = typeof he === 'string' ? [he] : (Array.isArray(he) ? (he.some(Array.isArray) ? deepFlat(he) : he) : []);
  if (!he.some(x => x && String(x).trim())) throw new Error(`אין טקסט עברי לפרק זה בספריא (${tanachRef(b, ch)})`);
  if (he.length !== b.ch[ch - 1]) console.warn(`[Tanach] ${tanachRef(b, ch)}: ${he.length} verses, expected ${b.ch[ch - 1]}`);
  return he.map(x => String(x == null ? '' : x));
}
function _tnModel(b, ch) {
  const key = b.idx + ':' + ch;
  if (!_tnModels[key]) {
    const m = { b, ch, verses: null, comm: {}, trans: undefined, error: null, ready: null, pending: {} };
    m.ready = _tnVerses(b, ch).then(v => { m.verses = v; return m; }).catch(e => { m.error = e; delete _tnModels[key]; throw e; });
    _tnModels[key] = m;
  }
  return _tnModels[key];
}
async function _tnLoadComm(m, cid) {
  if (m.comm[cid] && !m.comm[cid].err) return;
  if (m.pending[cid]) return m.pending[cid];
  m.pending[cid] = (async () => {
    try {
      const data = await sefariaText(tanachCommRef(cid, m.b, m.ch), 100, 'tanach');
      m.comm[cid] = tanachAlignComm(data, m.verses.length);
    } catch (e) { console.warn('[Tanach] commentary failed:', cid, e.message); m.comm[cid] = { err: e.message, by: [], total: 0 }; }
    delete m.pending[cid];
  })();
  return m.pending[cid];
}
async function _tnLoadTrans(m) {
  if (m.trans !== undefined || !tanachAramaic(m.b, m.ch)) return;
  try {
    const url = `https://www.sefaria.org/api/v3/texts/${encodeURI(tanachRef(m.b, m.ch))}?version=${encodeURIComponent('hebrew|' + TANACH_ARAMAIC_VERSION)}&return_format=text_only`;
    m.trans = tanachV3Verses(await fetchWithDelay(url, 100, 'tanach'));
  } catch (e) { console.warn('[Tanach] translation failed:', e.message); m.trans = null; }
}
// everything the current choices need for this chapter; `paint` runs after each piece arrives
async function _tnLoadExtras(m, paint) {
  const jobs = _tnActive(m.b).map(cid => _tnLoadComm(m, cid).then(paint));
  if (_tn.trans) jobs.push(_tnLoadTrans(m).then(paint));
  await Promise.all(jobs);
}

// ── Chapter HTML ────────────────────────────────────────────────────────
function _tnCommHtml(m, i, ids) {
  return ids.map((cid, k) => {
    const r = m.comm[cid]; if (!r || r.err || !(r.by[i] || []).length) return '';
    const col = _tnPalette[TANACH_COMMENTARIES.findIndex(c => c.id === cid) % _tnPalette.length];
    return `<div class="tn-c" style="--tn-a:${col}"><div class="tn-cl">${escapeHtml(tanachCommLabel(cid, m.b))}</div>` +
      r.by[i].map(e => `<div class="tn-ce">${tanachCleanComm(e)}</div>`).join('') + '</div>';
  }).join('');
}
function _tnStatusHtml(m, ids) {
  const out = [];
  ids.forEach(cid => {
    const r = m.comm[cid];
    if (!r) out.push(`⏳ ${escapeHtml(tanachComm(cid).he)}…`);
    else if (r.err) out.push(`<span class="tn-bad">⚠️ ${escapeHtml(tanachComm(cid).he)} – לא נטען <a onclick="tnRetryComm('${cid}')">נסה שוב</a></span>`);
    else if (!r.total) out.push(`<span class="tn-dim">אין ${escapeHtml(tanachComm(cid).he)} על פרק זה</span>`);
  });
  if (_tn.trans && tanachAramaic(m.b, m.ch) && m.trans === undefined) out.push('⏳ תרגום…');
  return out.join(' · ');
}
function _tnChapterHtml(m) {
  const ids = _tnActive(m.b), ar = tanachAramaic(m.b, m.ch);
  const showTr = _tn.trans && ar && Array.isArray(m.trans);
  return m.verses.map((v, i) => {
    const n = i + 1, tr = showTr && n >= ar[0] && n <= ar[1] && m.trans[i];
    return `<div class="tn-v" data-v="${n}"><div class="tn-vt"><span class="rb-num">${toGematria(n)}</span>${tanachCleanVerse(v)}</div>` +
      (tr ? `<div class="tn-c tn-tr" style="--tn-a:#8fb8e0"><div class="tn-cl">תרגום מארמית – הרב דן בארי</div><div class="tn-ce">${escapeHtml(tr)}</div></div>` : '') +
      _tnCommHtml(m, i, ids) + '</div>';
  }).join('');
}
function _tnIntroHtml(b) {
  const list = tanachIntros(b);
  if (!_tn.intro || !list.length) return '';
  return `<details class="tn-intro"><summary>📖 הקדמות הפרשנים ל${escapeHtml(b.he)} (${list.length})</summary>` +
    list.map((x, i) => `<details class="tn-intro-i" data-c="${x.c}" data-n="${escapeHtml(x.node)}" ontoggle="tnLoadIntro(this)"><summary>${escapeHtml(tanachCommLabel(x.c, b))}${x.node === 'Introduction' ? '' : ' · ' + escapeHtml(({ Foreword: 'הקדמה כללית', Prelude: 'פתיחה' })[x.node] || x.node)}</summary><div class="tn-intro-b">⏳ טוען…</div></details>`).join('') +
    '</details>';
}
async function tnLoadIntro(el) {
  if (!el.open || el.dataset.loaded) return;
  el.dataset.loaded = '1';
  const body = el.querySelector('.tn-intro-b'), b = _tnBook();
  try {
    const data = await sefariaText(tanachIntroRef(el.dataset.c, b, el.dataset.n), 120, 'tanach');
    const paras = deepFlat(Array.isArray(data.he) ? data.he : [data.he]).filter(x => typeof x === 'string' && x.trim());
    if (!paras.length) throw new Error('אין טקסט');
    body.innerHTML = paras.map(p => `<p>${tanachCleanComm(p)}</p>`).join('');
  } catch (e) { delete el.dataset.loaded; body.innerHTML = `<span class="tn-bad">⚠️ לא נטען (${escapeHtml(e.message)}) – סגור ופתח שוב</span>`; }
}

// ── Chapter view ────────────────────────────────────────────────────────
function _tnPaint(m, token) {
  if (token !== _tnToken) return;                                    // another chapter was opened meanwhile
  const el = _tnEl('tn-content'); if (!el) return;
  if (_tn.mode === 'books') _tnShown = _tnKey();
  const keep = window.scrollY;
  el.className = 'content-text';
  el.innerHTML = _tnIntroHtml(m.b) + _tnChapterHtml(m);
  const st = _tnEl('tn-status'); if (st) st.innerHTML = _tnStatusHtml(m, _tnActive(m.b));
  if (keep > 0) window.scrollTo({ top: keep, behavior: 'instant' });
  _tnFindReapply();
}
async function _tnShowChapter(b, ch, token, focusVerse) {
  const el = _tnEl('tn-content');
  el.className = 'content-text loading'; el.textContent = `טוען ${b.he} פרק ${toGematria(ch)}...`;
  const st = _tnEl('tn-status'); if (st) st.textContent = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  try {
    const m = await _tnModel(b, ch).ready;
    if (token !== _tnToken) return;
    _tnPaint(m, token);
    if (focusVerse) _tnFocusVerse(focusVerse);
    await _tnLoadExtras(m, () => _tnPaint(m, token));
    if (token === _tnToken && focusVerse) _tnFocusVerse(focusVerse, true);
  } catch (e) {
    if (token !== _tnToken) return;
    console.warn('[Tanach] chapter failed:', e.message);
    el.className = 'content-text';
    el.innerHTML = `<div style="text-align:center;padding:26px 8px;color:var(--muted)"><div style="font-size:24px;margin-bottom:8px">⚠️</div>
      <div style="margin-bottom:14px">שגיאה בטעינה: ${escapeHtml(e.message)}</div><button class="rb-btn" onclick="tnReload()">נסה שוב</button></div>`;
    if (typeof offerCacheClearOnFailure === 'function') offerCacheClearOnFailure('tanach', () => tnReload());
  }
}
function tnReload() { return _tnRender(); }
function tnRetryComm(cid) {
  const b = _tnMainBook(); if (!b) return;
  const m = _tnModels[b.b + ':' + b.ch]; if (!m) return;
  delete m.comm[cid]; const t = _tnToken;
  _tnLoadComm(m, cid).then(() => _tnPaint(m, t)); _tnPaint(m, t);
}
function _tnFocusVerse(v, flash) {
  const el = document.querySelector(`#tn-content .tn-v[data-v="${v}"]`); if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (flash) { el.classList.add('tn-flash'); setTimeout(() => el.classList.remove('tn-flash'), 2200); }
}
// the chapter on screen: {b: book index, ch}
function _tnMainBook() {
  if (_tn.mode === 'daily') return _tnDaily ? { b: _tnDaily.b, ch: _tnDaily.ch } : null;
  if (_tn.mode === 'seq') return tanachFromPosition(_tn.seq);
  const b = _tnBook(); return b ? { b: b.idx, ch: _tn.ch } : null;
}

// ── Whole book on one scroll ────────────────────────────────────────────
let _tnObs = null;
function _tnShowBook(b, token) {
  const el = _tnEl('tn-content');
  el.className = 'content-text';
  el.innerHTML = _tnIntroHtml(b) + b.ch.map((_, i) => `<section class="tn-chap" data-ch="${i + 1}"><div class="tn-chh" id="tn-ch-${i + 1}">${escapeHtml(b.he)} · פרק ${toGematria(i + 1)}</div><div class="tn-chb tn-dim">⏳</div></section>`).join('');
  _tnShown = _tnKey();
  if (_tnObs) _tnObs.disconnect();
  _tnObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { _tnObs.unobserve(e.target); _tnFillSection(e.target, token); } }), { rootMargin: '700px 0px' });
  el.querySelectorAll('.tn-chap').forEach(s => _tnObs.observe(s));
  const st = _tnEl('tn-status'); if (st) st.textContent = `כל ${b.he} – ${b.ch.length} פרקים; הפרקים נטענים תוך כדי גלילה`;
}
async function _tnFillSection(sec, token) {
  const b = _tnBook(), ch = +sec.dataset.ch, body = sec.querySelector('.tn-chb');
  const paint = m => { if (token === _tnToken && sec.isConnected) { body.classList.remove('tn-dim'); body.innerHTML = _tnChapterHtml(m); } };
  try {
    const m = await _tnModel(b, ch).ready; paint(m);
    await _tnLoadExtras(m, () => paint(m));
  } catch (e) { if (sec.isConnected) body.innerHTML = `<span class="tn-bad">⚠️ ${escapeHtml(e.message)} <a onclick="_tnObs.observe(this.closest('.tn-chap'))">נסה שוב</a></span>`; }
}
function _tnRefreshBook() {
  const token = _tnToken;
  document.querySelectorAll('#tn-content .tn-chap').forEach(s => { if (!s.querySelector('.tn-chb.tn-dim')) _tnFillSection(s, token); });
}

// ── Navigation / controls ───────────────────────────────────────────────
function _tnChips(b, ch) {
  return Array.from({ length: b.ch.length }, (_, i) => {
    const c = i + 1, on = c === ch && _tn.view === 'chapter', done = _tnIsDone(b, c);
    return `<button type="button" class="rb-chip${on ? ' rb-chip-on' : ''}${done ? ' rb-chip-done' : ''}" data-tc="${c}" onclick="tnGoto(${c})" aria-label="פרק ${c}${done ? ' – נלמד' : ''}">${done ? '✓ ' : ''}${c}</button>`;
  }).join('');
}
function _tnControlsHtml(b, ch) {
  const act = _tnActive(b), ar = tanachAramaic(b, ch);
  const comm = b.c.map(cid => `<button type="button" class="rb-chip${act.includes(cid) ? ' rb-chip-on' : ''}" onclick="tnToggleComm('${cid}')" aria-pressed="${act.includes(cid)}">${escapeHtml(tanachCommLabel(cid, b))}</button>`).join('');
  const tog = [];
  if (tanachIntros(b).length) tog.push(`<button type="button" class="rb-chip${_tn.intro ? ' rb-chip-on' : ''}" onclick="tnToggle('intro')" aria-pressed="${_tn.intro}">📖 הקדמות</button>`);
  if (b.en === 'Daniel' || b.en === 'Ezra') tog.push(`<button type="button" class="rb-chip${_tn.trans ? ' rb-chip-on' : ''}" onclick="tnToggle('trans')" aria-pressed="${_tn.trans}" title="${ar ? 'בפרק זה יש ארמית' : 'בפרק זה אין ארמית'}">🔤 תרגום הארמית${ar ? '' : ' (אין בפרק)'}</button>`);
  return `<div class="tn-ctl"><span class="tn-ctl-l">פירושים:</span>${comm || '<span class="tn-dim">אין פירושים לספר זה</span>'}</div>` +
    (tog.length ? `<div class="tn-ctl">${tog.join('')}</div>` : '');
}
function _tnFindHtml() {
  return `<div class="rb-findrow"><input id="tn-find" class="rb-input" type="search" autocomplete="off" spellcheck="false" placeholder="🔎 חפש בפרק הזה" aria-label="חיפוש בפרק" oninput="tnFind(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();tnFindStep(event.shiftKey?-1:1)}"><span id="tn-find-n" class="rb-findn"></span><button class="rb-btn rb-sq" onclick="tnFindStep(-1)" aria-label="תוצאה קודמת">▲</button><button class="rb-btn rb-sq" onclick="tnFindStep(1)" aria-label="תוצאה הבאה">▼</button></div>`;
}
function _tnRenderUi() {
  const ui = _tnEl('tn-ui'); if (!ui) return;
  _tnEl('tn-m-daily')?.classList.toggle('active', _tn.mode === 'daily');
  _tnEl('tn-m-seq')?.classList.toggle('active', _tn.mode === 'seq');
  _tnEl('tn-m-books')?.classList.toggle('active', _tn.mode === 'books');
  _tnEl('tn-m-search')?.classList.toggle('active', _tn.mode === 'search');
  const mb = _tnMainBook();
  if (_tn.mode === 'search') { ui.innerHTML = _tnSearchUiHtml(); return; }
  if (!mb) { ui.innerHTML = ''; return; }
  const b = tanachBook(mb.b), ch = mb.ch;
  if (_tn.mode === 'daily') {
    ui.innerHTML = _tnControlsHtml(b, ch) + `<div class="tn-ctl"><button class="rb-btn" style="max-width:none" onclick="tnOpenInBooks()">📚 פתח את ${escapeHtml(b.he)} כולו</button></div>` + _tnFindHtml();
    return;
  }
  if (_tn.mode === 'seq') { ui.innerHTML = _tnSeqUiHtml(b, ch); return; }
  const opt = (s, sel) => TANACH_BOOKS.filter(x => x.sec === s.id).map(x => `<option value="${x.idx}" ${x.idx === sel ? 'selected' : ''}>${escapeHtml(x.he)}</option>`).join('');
  const dc = _tnDoneCount(b), prev = tanachNeighbor(b.idx, ch, -1), next = tanachNeighbor(b.idx, ch, 1);
  const lbl = nb => !nb ? '' : (nb.b === b.idx ? `פרק ${nb.ch}` : `${TANACH_BOOKS[nb.b].he} פרק ${nb.ch}`);
  ui.innerHTML = `
    <div class="rb-selects">
      <select id="tn-book" class="rb-select" onchange="tnPickBook(this.value)" aria-label="ספר">${TANACH_SECTIONS.map(s => `<optgroup label="${s.he}">${opt(s, b.idx)}</optgroup>`).join('')}</select>
      <select id="tn-view" class="rb-select" onchange="tnSetView(this.value)" aria-label="תצוגה"><option value="chapter" ${_tn.view === 'chapter' ? 'selected' : ''}>פרק בודד</option><option value="book" ${_tn.view === 'book' ? 'selected' : ''}>הספר כולו</option></select>
    </div>
    <div class="tn-prog">${b.ch.length} פרקים · נלמדו ${dc}${_tn.view === 'book' ? ' · גלילה לאורך כל הספר' : ''}</div>
    <div class="rb-chips" id="tn-chips">${_tnChips(b, ch)}</div>
    ${_tnControlsHtml(b, ch)}
    ${_tn.view === 'chapter' ? `<div class="rb-navrow">
      <button class="rb-btn" ${prev ? '' : 'disabled'} onclick="tnStep(-1)">${prev ? '→ ' + escapeHtml(lbl(prev)) : ''}</button>
      <span class="rb-pos">פרק ${ch} מתוך ${b.ch.length}</span>
      <button class="rb-btn" ${next ? '' : 'disabled'} onclick="tnStep(1)">${next ? escapeHtml(lbl(next)) + ' ←' : ''}</button></div>` + _tnFindHtml() : ''}`;
  const on = ui.querySelector('.rb-chip-on[data-tc]'), row = _tnEl('tn-chips');
  if (on && row) { const r = row.getBoundingClientRect(), c = on.getBoundingClientRect(); row.scrollLeft += (c.left + c.width / 2) - (r.left + r.width / 2); }
}
function _tnRenderBottom() {
  const bot = _tnEl('tn-bottom'); if (!bot) return;
  const mb = _tnMainBook();
  if (mb && _tn.mode === 'seq') {
    bot.innerHTML = `<div class="rb-navrow"><button class="rb-btn" ${_tn.seq > 1 ? '' : 'disabled'} onclick="tnSeqStep(-1)">${_tn.seq > 1 ? '→ הקודם' : ''}</button>
      <button class="rb-btn rb-btn-gold" onclick="tnSeqDone()">✓ סמן כנלמד והמשך לפרק הבא</button>
      <button class="rb-btn" ${_tn.seq < TANACH_TOTAL_CHAPTERS ? '' : 'disabled'} onclick="tnSeqStep(1)">${_tn.seq < TANACH_TOTAL_CHAPTERS ? 'דלג ←' : ''}</button></div>`;
    return;
  }
  if (!mb || _tn.mode !== 'books' || _tn.view !== 'chapter') { bot.innerHTML = ''; return; }
  const prev = tanachNeighbor(mb.b, mb.ch, -1), next = tanachNeighbor(mb.b, mb.ch, 1);
  const lbl = nb => (nb.b === mb.b ? `פרק ${nb.ch}` : `${TANACH_BOOKS[nb.b].he} פרק ${nb.ch}`);
  bot.innerHTML = `<div class="rb-navrow"><button class="rb-btn" ${prev ? '' : 'disabled'} onclick="tnStep(-1)">${prev ? '→ ' + escapeHtml(lbl(prev)) : ''}</button>
    <button class="rb-btn rb-btn-gold" onclick="tnDoneAndNext()">✓ סמן כנלמד והמשך</button>
    <button class="rb-btn" ${next ? '' : 'disabled'} onclick="tnStep(1)">${next ? escapeHtml(lbl(next)) + ' ←' : ''}</button></div>`;
}
function _tnRenderHeader() {
  const sub = _tnEl('tn-subtitle'), title = _tnEl('tn-title');
  const mb = _tnMainBook();
  if (title) title.textContent = _tn.mode === 'daily' ? 'תנ"ך יומי (929)' : _tn.mode === 'seq' ? 'מסלול לימוד אישי' : _tn.mode === 'search' ? 'חיפוש בתנ"ך' : 'תנ"ך';
  if (!sub) return;
  if (_tn.mode === 'search') { sub.textContent = 'חיפוש טקסט מלא בכל ספרי התנ"ך'; const d = _tnEl('done-tanach'); if (d) d.innerHTML = ''; return; }
  if (!mb) { sub.textContent = 'טוען...'; return; }
  const b = tanachBook(mb.b);
  sub.textContent = _tn.mode === 'books' && _tn.view === 'book' ? `${b.he} · הספר כולו` : `${b.he} · פרק ${toGematria(mb.ch)} (${tanachPosition(b, mb.ch)} מתוך ${TANACH_TOTAL_CHAPTERS})`;
  const d = _tnEl('done-tanach');
  if (_tn.mode === 'books' && _tn.view === 'book') { if (d) d.innerHTML = ''; } else updateDoneButton('tanach', _tn.mode === 'seq' ? _tnSeqKey(b, mb.ch) : tanachDoneKey(b, mb.ch));
}

// ── Mode / entry point ──────────────────────────────────────────────────
async function _tnRender() {
  const token = ++_tnToken; _tnShown = '';
  _tnRenderHeader(); _tnRenderUi(); _tnRenderBottom();
  if (_tn.mode === 'search') { _tnRenderSearchResults(); return; }
  if (_tn.mode === 'daily') return _tnLoadDaily(token);
  if (_tn.mode === 'seq') { const p = tanachFromPosition(_tn.seq); return _tnShowChapter(tanachBook(p.b), p.ch, token); }
  const b = _tnBook();
  if (_tn.view === 'book') return _tnShowBook(b, token);
  return _tnShowChapter(b, _tn.ch, token, _tnPendingVerse.take());
}
const _tnPendingVerse = { v: 0, set(v) { this.v = v; }, take() { const v = this.v; this.v = 0; return v; } };

async function _tnLoadDaily(token) {
  const el = _tnEl('tn-content');
  el.className = 'content-text loading'; el.textContent = 'טוען פרק תנ"ך יומי...';
  try {
    const cal = await fetchWithDelay(_sefariaCalendarUrl());
    const item = (cal?.calendar_items || []).find(i => (i.title?.en || '').includes('929') || (i.title?.he || '').includes('929'));
    if (!item) throw new Error('לא נמצא 929 בלוח');
    const p = tanachParseRef(item.ref);
    if (!p) throw new Error('פרק לא מזוהה בלוח: ' + item.ref);
    if (token !== _tnToken) return;
    _tnDaily = p;
    _tnRenderHeader(); _tnRenderUi();
    return _tnShowChapter(tanachBook(p.b), p.ch, token);
  } catch (e) {
    if (token !== _tnToken) return;
    el.className = 'content-text';
    el.innerHTML = `<div style="text-align:center;padding:26px 8px;color:var(--muted)"><div style="margin-bottom:12px">שגיאה בטעינת תנ"ך יומי: ${escapeHtml(e.message)}</div>
      <button class="rb-btn" onclick="tnReload()">נסה שוב</button> <button class="rb-btn" onclick="setTanachMode('books')">📚 עבור לכל הספרים</button></div>`;
  }
}

let _tnShown = '';                                   // what is on screen (books mode): a date change must not reload it
const _tnKey = () => [_tn.mode, _tn.book, _tn.ch, _tn.view].join(':');
function loadTanachTab() {                           // entry point (js/app.js loadTab)
  _tnLoadSaved();
  if (_tn.mode === 'books' && _tnShown === _tnKey()) { _tnRenderHeader(); return _tnRenderUi(); }
  return _tnRender();
}
function setTanachMode(mode) {
  if (!['daily', 'seq', 'books', 'search'].includes(mode)) return;
  if (mode === 'books' && _tn.mode === 'daily' && _tnDaily) { _tn.book = tanachBook(_tnDaily.b).en; _tn.ch = _tnDaily.ch; }
  _tn.mode = mode; _tnSave(); return _tnRender();
}
// ── Personal track: one chapter after the other, its own "learned" marks, independent of the 929 calendar ──
const _tnSeqKey = (b, ch) => 'seq_' + tanachDoneKey(b, ch);
function _tnSeqDoneCount() { let c = 0; for (let p = 1; p <= TANACH_TOTAL_CHAPTERS; p++) { const x = tanachFromPosition(p); if (appState['done_tanach_' + _tnSeqKey(TANACH_BOOKS[x.b], x.ch)]) c++; } return c; }
function _tnSeqUiHtml(b, ch) {
  const opt = s => TANACH_BOOKS.filter(x => x.sec === s.id).map(x => `<option value="${x.idx}" ${x.idx === b.idx ? 'selected' : ''}>${escapeHtml(x.he)}</option>`).join('');
  const chs = Array.from({ length: b.ch.length }, (_, i) => `<option value="${i + 1}" ${i + 1 === ch ? 'selected' : ''}>פרק ${toGematria(i + 1)}</option>`).join('');
  return `<div class="tn-prog">המסלול האישי: מתקדמים לפרק הבא רק אחרי שמסמנים "נלמד" · נלמדו ${_tnSeqDoneCount()} מתוך ${TANACH_TOTAL_CHAPTERS}</div>
    <div class="rb-selects"><select id="tn-sq-book" class="rb-select" onchange="tnSeqJump(this.value, 1)" aria-label="ספר">${TANACH_SECTIONS.map(s => `<optgroup label="${s.he}">${opt(s)}</optgroup>`).join('')}</select>
      <select id="tn-sq-ch" class="rb-select" onchange="tnSeqJump(document.getElementById('tn-sq-book').value, this.value)" aria-label="פרק">${chs}</select></div>
    ${_tnControlsHtml(b, ch)}${_tnFindHtml()}`;
}
function tnSeqJump(bIdx, ch) { const b = tanachBook(parseInt(bIdx)); if (!b) return; _tn.seq = tanachPosition(b, tanachChapterBounds(b, ch)); _tnSave(); return _tnRender(); }
function tnSeqStep(d) { _tn.seq = Math.min(Math.max(_tn.seq + d, 1), TANACH_TOTAL_CHAPTERS); _tnSave(); return _tnRender(); }
function tnSeqDone() {
  const p = tanachFromPosition(_tn.seq), k = _tnSeqKey(TANACH_BOOKS[p.b], p.ch);
  if (!appState['done_tanach_' + k]) toggleDone('tanach', k);
  return tnSeqStep(1);
}
function tnOpenInBooks() { return setTanachMode('books'); }
function tnOpen(bIdx, ch, view, verse) {
  const b = tanachBook(bIdx); if (!b) return;
  _tn.mode = 'books'; _tn.book = b.en; _tn.ch = tanachChapterBounds(b, ch);
  if (view) _tn.view = view; else if (_tn.view === 'book' && verse) _tn.view = 'chapter';
  if (verse) _tnPendingVerse.set(verse);
  _tnSave(); return _tnRender();
}
function tnPickBook(i) { return tnOpen(parseInt(i), 1); }
function tnGoto(ch) {
  if (_tn.view === 'book') {
    const t = _tnEl('tn-ch-' + ch); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  return tnOpen(_tnBook().idx, ch);
}
function tnStep(d) { const nb = tanachNeighbor(_tnBook().idx, _tn.ch, d); return nb ? tnOpen(nb.b, nb.ch) : null; }
function tnSetView(v) { _tn.view = v === 'book' ? 'book' : 'chapter'; _tnSave(); return _tnRender(); }
function tnDoneAndNext() {
  const b = _tnBook(), k = tanachDoneKey(b, _tn.ch);
  if (!appState['done_tanach_' + k]) toggleDone('tanach', k);
  return tnStep(1);
}
function tnToggleComm(cid) {
  const b = _tnMainBook() && tanachBook(_tnMainBook().b); if (!b) return;
  const cur = _tnActive(b), has = cur.includes(cid);
  const next = has ? cur.filter(x => x !== cid) : cur.concat(cid);
  _tn.cb[b.slug] = next; _tn.comms = next;                          // per book; also the starting point for books not opened yet
  _tnSave(); _tnRepaint(true);
}
function tnToggle(key) { _tn[key] = !_tn[key]; _tnSave(); _tnRepaint(true); }
function _tnRepaint(controls) {
  if (controls) { _tnRenderUi(); }
  const mb = _tnMainBook(); if (!mb) return;
  if (_tn.mode === 'books' && _tn.view === 'book') {
    const el = _tnEl('tn-content'), intro = el.querySelector('.tn-intro'), nh = _tnIntroHtml(tanachBook(mb.b));
    if (intro) intro.outerHTML = nh; else if (nh) el.insertAdjacentHTML('afterbegin', nh);
    return _tnRefreshBook();
  }
  const m = _tnModels[mb.b + ':' + mb.ch]; if (!m || !m.verses) return;
  const token = _tnToken;
  _tnPaint(m, token);
  _tnLoadExtras(m, () => _tnPaint(m, token));
}

// ── Find in the chapter on screen ───────────────────────────────────────
let _tnHits = [], _tnHitAt = -1, _tnFindQ = '';
function _tnFindRe(q) {
  const letters = String(q).replace(/[֑-ׇ]/g, '').replace(/[\s־]+/g, ' ').trim().replace(/[׳״"'`.,;:!?()\[\]{}\-]/g, '');
  if (!letters) return null;
  const esc = c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mk = Array.from(letters).map(c => c === ' ' ? '[\\s־]+' : esc(c) + '[\\u0591-\\u05C7]*').join('');
  return new RegExp(mk, 'g');
}
function _tnFindClear() {
  document.querySelectorAll('#tn-content mark.rb-hit').forEach(m => { const p = m.parentNode; p.replaceChild(document.createTextNode(m.textContent), m); p.normalize(); });
  _tnHits = []; _tnHitAt = -1;
}
function tnFind(q) {
  _tnFindQ = q || ''; _tnFindClear();
  const n = _tnEl('tn-find-n'), re = _tnFindRe(_tnFindQ);
  if (!re) { if (n) n.textContent = ''; return; }
  document.querySelectorAll('#tn-content .tn-vt').forEach(root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(t => {
      const s = t.nodeValue; re.lastIndex = 0; let m, last = 0, frag = null;
      while ((m = re.exec(s))) {
        if (!m[0]) { re.lastIndex++; continue; }
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(s.slice(last, m.index)));
        const mk = document.createElement('mark'); mk.className = 'rb-hit'; mk.textContent = m[0]; frag.appendChild(mk);
        last = m.index + m[0].length;
      }
      if (frag) { frag.appendChild(document.createTextNode(s.slice(last))); t.parentNode.replaceChild(frag, t); }
    });
  });
  _tnHits = Array.from(document.querySelectorAll('#tn-content mark.rb-hit'));
  if (n) n.textContent = _tnHits.length ? `${_tnHits.length} תוצאות` : 'אין תוצאות';
  if (_tnHits.length) tnFindStep(1, true);
}
function tnFindStep(d, first) {
  if (!_tnHits.length) return;
  _tnHits.forEach(m => m.classList.remove('rb-hit-on'));
  _tnHitAt = first ? 0 : (_tnHitAt + d + _tnHits.length) % _tnHits.length;
  const m = _tnHits[_tnHitAt]; m.classList.add('rb-hit-on');
  m.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const n = _tnEl('tn-find-n'); if (n) n.textContent = `${_tnHitAt + 1} / ${_tnHits.length}`;
}
function _tnFindReapply() { if (_tnFindQ && _tnEl('tn-find') && _tnEl('tn-find').value) { const at = _tnHitAt; tnFind(_tnFindQ); if (at > 0 && _tnHits.length) { _tnHitAt = Math.min(at, _tnHits.length) - 1; tnFindStep(1); } } }

// ── Full-text search ────────────────────────────────────────────────────
const _tnS = { q: '', results: [], seen: new Set(), from: 0, more: false, loading: false, err: '', done: false, key: '' };
const _tnSCache = {};
function _tnSearchUiHtml() {
  const grp = (id, label, items) => `<optgroup label="${label}">${items}</optgroup>`;
  const books = s => TANACH_BOOKS.filter(b => b.sec === s).map(b => `<option value="${escapeHtml(b.en)}" ${_tn.scope === b.en ? 'selected' : ''}>${escapeHtml(b.he)}</option>`).join('');
  const scopes = `<option value="all" ${_tn.scope === 'all' ? 'selected' : ''}>כל התנ"ך</option>` +
    TANACH_SECTIONS.map(s => `<option value="${s.id}" ${_tn.scope === s.id ? 'selected' : ''}>${s.he} (כולם)</option>`).join('') +
    TANACH_SECTIONS.map(s => grp(s.id, s.he, books(s.id))).join('');
  return `<div class="rb-search"><input id="tn-q" class="rb-input" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder='חפש מילה או ביטוי בתנ"ך: "ויאמר אלהים"' aria-label="חיפוש בתנ״ך" value="${escapeHtml(_tnS.q)}" onkeydown="if(event.key==='Enter'){event.preventDefault();tnSearch()}"></div>
    <div class="rb-selects"><select id="tn-scope" class="rb-select" onchange="tnSetScope(this.value)" aria-label="היכן לחפש">${scopes}</select>
      <button class="rb-btn rb-btn-gold" style="max-width:none" onclick="tnSearch()">🔎 חפש</button></div>
    <div class="tn-ctl"><button type="button" class="rb-chip${_tn.exact ? ' rb-chip-on' : ''}" onclick="tnSetExact(${!_tn.exact})" aria-pressed="${_tn.exact}">${_tn.exact ? 'התאמה מדויקת' : 'כולל הטיות (בניינים, סמיכות…)'}</button></div>`;
}
function tnSetScope(v) { _tn.scope = v; _tnSave(); if (_tnS.q) tnSearch(); }
function tnSetExact(v) { _tn.exact = !!v; _tnSave(); _tnRenderUi(); if (_tnS.q) tnSearch(); }
async function tnSearch(more) {
  const input = _tnEl('tn-q'); if (input && !more) _tnS.q = input.value.trim();
  const q = _tnS.q; if (!q) { _tnRenderSearchResults(); return; }
  if (!more) { _tnS.results = []; _tnS.seen = new Set(); _tnS.from = 0; _tnS.more = false; _tnS.done = false; }
  _tnS.err = ''; _tnS.loading = true; _tnRenderSearchResults();
  const key = JSON.stringify([q, _tn.scope, _tn.exact]); _tnS.key = key;
  try {
    const body = tanachSearchBody(q, _tn.scope, _tn.exact, _tnS.from, 90), ck = JSON.stringify(body);
    let json = _tnSCache[ck];
    if (!json) {
      const resp = await fetch('https://www.sefaria.org/api/search-wrapper/es8', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      json = await resp.json(); _tnSCache[ck] = json;
    }
    if (_tnS.key !== key) return;                                     // a newer search started
    const raw = (json.hits && json.hits.hits) || [];
    _tnS.results = _tnS.results.concat(tanachSearchHits(json, _tnS.seen));
    _tnS.from += raw.length; _tnS.more = raw.length >= 90; _tnS.done = true;
  } catch (e) { if (_tnS.key === key) _tnS.err = e.message; }
  if (_tnS.key === key) { _tnS.loading = false; _tnRenderSearchResults(); }
}
function _tnRenderSearchResults() {
  const el = _tnEl('tn-content'), st = _tnEl('tn-status'); if (!el) return;
  if (st) st.textContent = '';
  el.className = 'content-text';
  if (_tnS.loading && !_tnS.results.length) { el.innerHTML = '<div class="tn-dim" style="text-align:center;padding:20px">⏳ מחפש…</div>'; return; }
  if (_tnS.err) { el.innerHTML = `<div style="text-align:center;padding:20px;color:var(--muted)">⚠️ החיפוש נכשל: ${escapeHtml(_tnS.err)}<br><button class="rb-btn" style="margin-top:10px" onclick="tnSearch()">נסה שוב</button></div>`; return; }
  if (!_tnS.q) { el.innerHTML = '<div class="tn-dim" style="text-align:center;padding:20px">הקלידו מילה או ביטוי (ללא ניקוד) ובחרו היכן לחפש – בכל התנ"ך, בחלק ממנו או בספר אחד.</div>'; return; }
  if (!_tnS.results.length) { el.innerHTML = `<div class="tn-dim" style="text-align:center;padding:20px">לא נמצאו תוצאות עבור «${escapeHtml(_tnS.q)}»${_tn.exact ? ' – נסו חיפוש כולל הטיות' : ''}.</div>`; return; }
  el.innerHTML = `<div class="tn-prog">${_tnS.results.length}${_tnS.more ? '+' : ''} פסוקים</div>` + _tnS.results.map((r, i) =>
    `<div class="tn-res" onclick="tnOpenResult(${i})"><div class="tn-res-ref">${escapeHtml(r.heRef || tanachBook(r.b).he + ' ' + r.ch + ':' + r.v)}</div><div class="tn-res-txt">${r.html}</div></div>`).join('') +
    (_tnS.more ? `<div style="text-align:center;margin:10px"><button class="rb-btn" style="max-width:none" onclick="tnSearch(true)">${_tnS.loading ? '⏳ טוען…' : 'עוד תוצאות'}</button></div>` : '');
}
function tnOpenResult(i) { const r = _tnS.results[i]; if (r) tnOpen(r.b, r.ch, 'chapter', r.v); }

// ── Bookmarks / global search hooks ─────────────────────────────────────
function tnCapture() {
  const mb = _tnMainBook();
  if (_tn.mode === 'search' || !mb) return null;
  if (_tn.mode === 'seq') return { mode: 'seq', pos: _tn.seq };
  return _tn.mode === 'daily'
    ? { mode: 'daily', date: typeof _bmDateStr === 'function' ? _bmDateStr() : '', book: tanachBook(mb.b).en, ch: mb.ch }
    : { mode: 'books', book: _tn.book, ch: _tn.ch, view: _tn.view };
}
async function tnRestore(s) {
  if (s.mode === 'seq') { _tn.mode = 'seq'; const q = tanachFromPosition(s.pos); _tn.seq = tanachPosition(TANACH_BOOKS[q.b], q.ch); _tnSave(); loaded['tanach'] = true; return _tnRender(); }
  if (s.mode === 'daily') { if (typeof _bmGoDate === 'function') _bmGoDate(s.date); _tn.mode = 'daily'; _tnSave(); loaded['tanach'] = true; return _tnRender(); }
  const b = tanachBook(s.book); if (!b) return;
  loaded['tanach'] = true; return tnOpen(b.idx, s.ch, s.view === 'book' ? 'book' : 'chapter');
}
