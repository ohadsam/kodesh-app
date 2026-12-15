# STRUCTURE.md – Kodesh App Code Map

**Always consult this file before scanning source files.**
Last updated: v5.136 (Oct 8, 2026)

---

## Repository Layout

```
kodesh-app/
├── index.html          Single-file PWA shell (~3800 lines). All HTML, inline CSS, tab pages.
├── manifest.json       PWA manifest (name, icons, theme_color)
├── sw.js               Service Worker – cache versioning, offline support
├── .gitignore
├── CLAUDE.md           ← Agent instructions (read every session)
├── AGENT.md            ← Architecture notes, known issues, version history
├── STRUCTURE.md        ← This file: code map and entry points
├── PROJECT_SUMMARY.md  Legacy overview (Hebrew, may be outdated)
│
├── js/                 ← PRIMARY source files (loaded by index.html)
│   ├── utils.js
│   ├── cache.js
│   ├── settings.js
│   ├── app.js
│   ├── calendar.js
│   ├── content.js
│   ├── tehilim.js
│   ├── prayer-names.js
│   ├── autoscroll.js
│   ├── bookmarks.js
│   ├── tefilot.js
│   ├── siddur.js
│   ├── siddur-inserts.js
│   ├── omer.js
│   ├── brachot.js
│   ├── misc.js
│   ├── init.js
│   └── network-log.js
│
├── *.js                Root-level mirrors of js/ files (kept in sync, older)
│
├── icons/
│   ├── icon.svg
│   ├── icon-192.png
│   └── icon-512.png
│
└── Tests/
    ├── test_runner.py          Framework + CLI runner
    ├── test_html_structure.py  DOM element checks, version consistency
    ├── test_siddur_seasonal.py Winter/summer seasonal logic
    ├── test_omer.py            49-day omer grammar
    ├── test_business_logic.py  Tachanun, compass, seasonal edge cases
    ├── test_zmanim.py          Prayer times, compass bearings
    ├── test_parasha.py         Torah portions, fuzzy matching
    ├── test_api_sefaria.py     Live Sefaria API (network)
    └── test_api_hebcal.py      Live Hebcal API (network)
```

---

## Script Load Order (index.html bottom of body)

```html
js/network-log.js   → patches fetch(), 10-min log retention
js/utils.js         → must be first: APP_VERSION, state, shared helpers
js/cache.js         → IndexedDB cache for Sefaria texts (parasha, tehilim) + its Settings UI and failure popup (loads right after utils.js)
js/settings.js      → ALL_TABS, tab visibility config
js/app.js           → showTab, loadTab, navigation
js/calendar.js      → Hebrew dates, zmanim, events
js/content.js       → Parasha, Daf Yomi, Mishna, Rambam
js/tehilim.js       → Tehilim by day
js/tanach-data.js + js/tanach.js → תנ״ך tab (loads after rambam-books.js)
icons/             → app icons (PNG any/maskable, favicons, apple-touch), logo-animated/splash-animated SVG, tab-*.svg (18), done/bookmark/spinner/play-ripple SVG
js/tikkun.js        → תיקון קוראים view (Torah-scroll font + layers) + js/taamim-data.js
js/search.js        → Global search (🔍 top bar) + js/search-data.js vocabulary
js/autoscroll.js    → Auto-scroll: ▶ button on long pages + toolbar (init from init.js, hook in showTab)
js/bookmarks.js     → Per-tab bookmarks: long-press to save, bar + flag to return (init from init.js, hook in showTab)
js/prayer-names.js  → Shared health/memorial name list, rendered on both
                       Tehilim and Mishna tabs (loads after tehilim.js — not
                       a hard dependency, just keeps related tabs together)
js/siddur-inserts.js→ wrapSeasonalParagraphs (must load before siddur.js)
js/siddur.js        → getSiddurSections, loadSiddur, _renderParagraphs
js/omer.js          → buildOmerText, getOmerDay
js/tefilot.js       → TEFILOT static data, showTefila
js/brachot.js       → BRACHOT static data, showBracha, openBrachotNavPopup
js/misc.js          → updateDoneButton, compass/Qibla
js/init.js          → init() – called on DOMContentLoaded
```

---

## Key Functions by File

### js/utils.js
| Function/Const | Description |
|---|---|
| `APP_VERSION` | Version string – must match sw.js |
| `appState` | Global state object (persisted to localStorage) |
| `saveState()` | Persist appState to localStorage |
| `heFlat(arr)` | Flatten nested Sefaria he[] arrays |
| `cleanSefariaHtml(str)` | Strip HTML tags, convert `<small>` to seasonal markers |
| `buildParagraphs(flat)` | Break verse array into display paragraphs |
| `sefariaText(ref, max)` | Fetch + cache Sefaria text by ref |
| `formatHebrewDate(d)` | Hebrew date string from JS Date |
| `escapeHtml(s)` | Escape `&<>"'` — use for any USER-typed text (favorite names etc.) going into an `innerHTML` template. Sefaria/Hebcal text is trusted and rendered as-is elsewhere; text typed on the device is not |
| `toggleCollapsibleSection(id)` | Toggle a `{id}-header`/`{id}-body` pair (see markup contract in the code comment), persists collapsed state to `appState.collapsedSections[id]` (only `true` stored — default is expanded) |
| `applyCollapsedSection(id)` | Call once after a collapsible section's markup exists in the DOM (e.g. from a tab's init function) to restore last session's collapsed state |

### js/app.js
| Function | Description |
|---|---|
| `showTab(name)` | Switch active tab, lazy-load on first visit |
| `loadTab(name)` | Call init function for a tab |
| `changeDay(delta)` | Navigate date +/- days |
| `loadHebrewDate()` | Fetch Hebrew date from Hebcal |
| `initTabScrollSync()` | Proportional scroll sync between siddur sections |

### js/siddur.js
| Function | Description |
|---|---|
| `getSiddurSections(nusach, prayer)` | Build section list for a nusach+prayer combo |
| `loadSiddur()` | Fetch all sections, render with progress |
| `_fetchSectionHtml(s, style, occ)` | Fetch one section from Sefaria |
| `_renderParagraphs(pars, isAdd)` | Convert paragraph array → HTML string |
| `shouldShowSection(s)` | Filter sections by halachic day conditions |
| `initSiddur()` | Bootstrap: compute `window._siddurCal`, init buttons |
| `openSiddurStatusPopup()` | Show 📋 prayer status floating popup |

### js/siddur-inserts.js
| Function/Const | Description |
|---|---|
| `wrapSeasonalParagraphs(html)` | Post-process HTML to highlight/strikethrough seasonal text |
| `SEASONAL_DEFS[]` | Array of seasonal definitions (label, starts regex, show(), multiPara) |

### js/brachot.js
| Function/Const | Description |
|---|---|
| `BRACHOT` | Object of all brachot: `{ key: { title, source, shared/nusach, afterText? } }`. `afterText` renders in its own visually-separated block after `shared`/`nusach`. `ushpizin` is structured differently — `intro[]` (always shown) + `nights[]` (`{label, text}` ×7, filtered by day-detection — see below) + `afterText` (leaving-the-sukkah texts). `lulav` (moved here from `TEFILOT` in v5.124) is a plain `shared` entry — headers/opinion-blocks use `<span style="display:block/flex">`, NOT `<div>` and NOT tefilot.js's `【header】` convention, since `_renderBrachaLines` wraps every line in `<p>` and has no `【】` support. A duplicate `tefila_haderech` key (silently-overriding second definition) was found and fixed in v5.122 — see AGENT.md → Recently Fixed if it ever needs re-deriving |
| `showBracha(key)` | Display bracha by key, set active button. For `key === 'ushpizin'` specifically, builds its lines via `_buildUshpizinLines` instead of the generic `shared`/`nusach` lookup — see below |
| `getUshpizinNightForDisplay()` | Returns 1–7 (which Ushpizin night) or `null` if today (per `appState._lastHebrewDate`, nightfall-adjusted via `appState._lastZmanim.sunset`+18min, `currentOffset`-aware) isn't one of the 7 nights of Sukkot. Mirrors `getOmerDayForDisplay()` (js/omer.js) — same tzeit pattern, same `_lastZmanim` staleness caveat (unfixed there too, not new here) |
| `_buildUshpizinLines(b)` | `intro` + either just today's auto-detected night or all 7 (`_ushpizinShowAll` toggle, or forced when `getUshpizinNightForDisplay()` returns `null`) — the array `showBracha` then renders exactly like any other bracha's `shared` lines |
| `toggleUshpizinShowAll()` | Flips `_ushpizinShowAll` and re-renders via `showBracha('ushpizin')`. `showBracha` only resets the toggle to auto-mode when actually navigating in from a DIFFERENT bracha (`currentBracha !== 'ushpizin'` at call time) — a toggle-triggered or date-nav-triggered re-render (same `currentBracha`) preserves it |
| `setBrachotNusach(n)` | Switch nusach (sfard/ashkenaz/mizrach) |
| `loadBrachot()` | Init: restore nusach, show first bracha. Also re-renders `ushpizin` (if it's the currently-open bracha) on every call — this is what makes date-nav paging (`changeDay()`'s `loaded={}` reset → `loadTab` → `loadBrachot`) update which night is shown |
| `openBrachotNavPopup()` | Floating nav – auto-built from Object.keys(BRACHOT) |
| `closeBrachotNavPopup()` | Close floating nav |
| `readBrachaAloud()` | Web Speech API TTS (he-IL voice) |

**Adding a bracha:** Add entry to `BRACHOT` in `js/brachot.js` only — same dead
root-level-duplicate situation as `tefilot.js` above; root `brachot.js` is not
loaded by `index.html` and keeping it in sync is wasted effort (see AGENT.md
Known Issues → "Dead root-level duplicate .js/.css files"). This note used to
say "AND root `brachot.js`" — that was wrong, corrected v5.121.
Add a `<button id="bb-{key}" class="aliya-tab bracha-btn" onclick="showBracha('{key}')">` in `index.html` inside `#bracha-buttons`. The floating nav picks it up automatically.

### js/tefilot.js
| Function/Const | Description |
|---|---|
| `TEFILOT` | Object of static prayers: `{ key: { title, source, text[] } }` |
| `showTefila(key)` | Display prayer, render text with header/targum styling |
| `initTefilot()` | Init: show first prayer (motzash) |

**Adding a tefila:** Add entry to `TEFILOT` in `js/tefilot.js` only — the root-level
`tefilot.js` (and every other root-level `.js`/`.css` file alongside `js/`) is a dead
pre-reorg leftover, not loaded by `index.html` (verified: only `js/*.js` is
`<script src>`'d) and last touched at a much older commit. A previous session's
"keep both in sync" note here was wrong and wasted real effort — do not resurrect it.
Add `<button id="tf-{key}" class="aliya-tab" onclick="showTefila('{key}')">` in `index.html` inside `#tefila-buttons`.

### .claude/skills/sefaria-api/
SKILL.md (how to use the Sefaria API), references/refs-catalog.md (all known refs + provenance), references/pitfalls.md, scripts/sefaria_probe.py (generic ref/structure/calendar/links verifier; `tocheck-all` probes the project's refs).

### Tests/probe_sefaria.py
Manual network probe (not run by test_runner): daily calendars, structure/Hebrew size of Duties of the Heart + Chovat HaTalmidim, Tanya commentary links.

### js/tikkun.js + js/taamim-data.js (תיקון קוראים view of the parasha tab)
| Function | Description |
|---|---|
| `tikkunTransform(raw, {nikud, teamim})` | Pure: Sefaria verse → `{html, pe, se, text}` for the chosen layers (strips marks / maqaf, `{פ}`/`{ס}` flags, big/small tokens, escapes) |
| `renderTikkun(el, helpers)` | Called by `renderParasha()` when `parashaView === 'tikkun'`; scroll block or the ta'amim table |
| `tikkunToggle`, `tikkunSetScript`, `tikkunShowTaamim`, `tikkunBackToText` | Toolbar (`#tikkun-opts`), options in `appState.tikkun` |
| js/tikkun-audio.js: `tikkunParseMedia` (start/end slices), `tikkunChunkRefs`, `_tkFetchRelated`, `_tkBoundary`, `tikkunLocate/Total/Abs/DurAt/FmtTime`, `tikkunRefHe`, `tikkunJumpItems/Filter` (pure); `_tkClipList`, `_tkClipSrc`, `_tkWarm`, `_tkStart`, `_tkPlayAt`, `tikkunAudioToggle/Pause/Resume/Stop/SetRate/ToggleSync`, `_tkSyncTick`, `tikkunSeekPreview/Commit`, `tikkunJump*`, `tikkunAudioCapture/RestoreAudio` | Recorded reading: Sefaria PocketTorah, one mp3 per aliya, verse = start/end slice (verified v5.146) |
| `TAAMIM_DISJUNCTIVE/CONJUNCTIVE/OTHER`, `taamimSign` | taamim-data.js: names, code points, position, notes |
| `fonts/ItimStam{Ashkenaz,Sefarad}.{woff2,ttf}` | Built by `tools/build_stam_pointed.py` from Culmus fonts (see fonts/README.md) |

### js/tanach-data.js + js/tanach.js (תנ״ך tab)
| Function | Description |
|---|---|
| `TANACH_BOOKS`, `TANACH_COMMENTARIES`, `TANACH_ARAMAIC`, `TANACH_SECTIONS` | 39 books `{en, he, sec, ch:[verses per chapter], c:[commentary ids], intro:{id:[nodes]}}` (929 chapters), 14 commentaries `{id,en,he}`, Aramaic ranges with a Hebrew translation, torah/neviim/ketuvim |
| `tanachBook`, `tanachRef`, `tanachCommRef` (`"<C> on <Book> c:1-N"`), `tanachIntroRef`, `tanachDoneKey`, `tanachPosition`, `tanachNeighbor`, `tanachParseRef`, `tanachPickComms`, `tanachCommLabel`, `tanachIntros`, `tanachAramaic` | Pure lookups / navigation across books / defaults |
| `tanachCleanVerse`, `tanachCleanComm`, `tanachAlignComm`, `tanachV3Verses` | Verse + commentary cleaning (big/small letters, ketiv/qere, petucha marks, no scripts) and placement of `he[verse][comment]` on verses |
| `tanachFromPosition` | n-th chapter (1..929) → {b, ch}; personal-track pointer (`_tn.seq`, `tnSeqJump/Step/Done`) |
| `tanachScopePath`, `tanachSearchBody`, `tanachSearchHits` | Sefaria search request + one-hit-per-verse parsing |
| `loadTanachTab`, `setTanachMode`, `tnOpen`, `tnStep`, `tnGoto`, `tnSetView`, `tnToggleComm`, `tnToggle` | Entry point (app.js `loadTab`), mode (daily/books/search), navigation, commentary/intro/translation toggles |
| `_tnModel`, `_tnLoadComm`, `_tnLoadTrans`, `_tnLoadExtras`, `_tnPaint`, `_tnShowChapter`, `_tnShowBook`, `_tnFillSection` | Cached per-chapter models (text + commentaries + translation), progressive rendering, lazy whole-book |
| `tnFind`, `tnFindStep`, `tnSearch`, `tnOpenResult`, `tnLoadIntro`, `tnCapture`, `tnRestore` | Find in chapter, full-text search, lazy introductions, bookmark hooks |
HTML ids: `page-tanach`, `tn-title/subtitle/mode/ui/status/content/bottom`, `done-tanach`; state `appState.tanach`; cache tab `tanach`.

### js/rambam-data.js + js/rambam-books.js (ספרי הרמב"ם sub-tab)
| Function | Description |
|---|---|
| `RAMBAM_SEFARIM`, `RAMBAM_HIL` | 14 sefarim / 84 sets `{idx, en (Sefaria title), he, ch, slug, seferHe}` |
| `rambamRef(h,ch)`, `rambamSteinsaltzRef(h,ch,n)`, `rambamDoneKey`, `rambamNeighbor(hIdx,ch,±1)` | Refs ("Mishneh Torah, Sabbath 5", "Steinsaltz on …:1-N"), read-marker key, prev/next across sets |
| `rambamAlignSteinsaltz(halachot, data)` | Pure: structural placement he[i]↔halacha, verified by lemma, shift repair, lemma fallback, `approx` flags |
| `loadRambamTab`, `setRambamMode`, `rbOpen`, `rbGoto`, `rbStep`, `rbSetView`, `rbDoneAndNext` | Entry point, mode switch, token-guarded chapter loading/navigation |
| `rbRenderNav/Header/Bottom`, `rbRender` | Selects + chips + nav, subtitle + done button, chapter view (text / steinsaltz / steinsaltz_only) |
| `rbSearchInput`, `rbFind`, `rbFindStep` | Hilchot search box (uses `srSearchRambam`) and find-in-chapter highlighting |
| `rbCapture`, `rbRestore` | Bookmark adapter hooks |

### js/search.js (+ js/search-data.js)
| Function | Description |
|---|---|
| `srNormalize` / `srStem` / `srHebNum` | Text helpers: fold nikud/quotes/final letters, light stemmer, Hebrew numeral → number (null for words) |
| `srParse(query)` | → `{words, ctxNums, current, aliya, pview, cview[], hints[]}` |
| `srBuildIndex()` | All searchable entries (tabs, parashot, tefilot, brachot, emuna books, tractates, settings, actions, bookmarks, tehilim favorites) |
| `srSearch(query)` | Ranked results `{kind,title,sub,tag,score,go}` |
| `searchGo(go)` | Navigation per kind, token-cancelled; `openSearch` / `closeSearch` / `initSearch` UI (`#sr-panel`, `#sr-input`, `#sr-results`) |
| `SEARCH_TABS`, `SEARCH_SETTINGS`, `SEARCH_ACTIONS`, `SEARCH_SUGGESTIONS`, … | Vocabulary in search-data.js |

### js/lashon-data.js
| Function | Description |
|---|---|
| `LASHON_PARTS`, `lashonKlalim()` | The 19 klalim (part 1: 10, part 2: 9) with Sefaria refs |
| `lashonBuildPlan(klalim, texts, maxChars)` | Packs consecutive seifim of one klal into ~1000-char daily portions → `[{ref,label,from,to}]` |
| `lashonDayNumber(date)`, `lashonPickEntry(plan, date)` | Continuous day counter (no year seam) → today's portion |

### js/content.js
| Function | Description |
|---|---|
| `loadParasha()` | Fetch parasha from Hebcal + Sefaria aliyot. Matches Hebcal's Hebrew name against `ALL_PARASHIOT` — tries `cleanSpaced` (hyphen→space) BEFORE the combined-parshiot hyphen-split fallback, since Hebcal writes multi-word single names like "כי-תצא" with a hyphen too |
| `_hebcalRef` / `_readHebcalLeyning(l)` / `_hebcalHaftara(l)` | Read Hebcal `leyning` (keys `"1"`..`"7"`, `maftir`, `haftarah`; strips the " \| Chanukah…" suffix; verified 2026-11-22) |
| `loadAliyaText(ref)` | Load aliya text from Sefaria, scroll to top |
| `loadRashiForRef(ref)` | 3-strategy Rashi loader. Per-chapter `s1WorthRetrying`/`s2WorthRetrying` flags skip re-fetching a strategy on retry once it deterministically fails (HTTP ok, insufficient data) — only genuine exceptions stay retryable. Strategy 3 only accepts a zero-entry result on the final attempt |
| `loadDafYomi()` | Fetch daily Daf from Sefaria calendar |
| `switchDafView(mode)` | Toggle Rashi inline view |
| `loadLashon()` / `_lashonLoadAllKlalim()` | Shmirat HaLashon daily portion from the plan in lashon-data.js (all 19 klalim fetched once per session) |
| `loadMishnaYomi()` | Fetch Mishna Yomit |
| `loadRambamYomi()` | Fetch Rambam daily |
| `switchRambamView(mode)` | Toggle Steinsaltz inline (per-halacha, uses raw array index) |
| `PARASHA_ALIYOT` | Static table: 54 parshiot → aliya refs |
| `HAFTARA_REFS` | Static table: 54 parshiot → haftara refs (Ashkenaz Israel) |

### js/calendar.js
| Function | Description |
|---|---|
| `loadCalendar()` | Fetch Hebrew date + zmanim + events |
| `loadZmanim(date, city)` | Fetch zmanim from Hebcal API |
| `loadEvents(date)` | Fetch holidays/fasts from Hebcal events API |
| `setCity(cityKey)` | Update city for zmanim + compass |

### js/tehilim.js
| Function/Const | Description |
|---|---|
| `initTehilim()` | Bootstrap tehilim tab |
| `loadTehilim(chapter)` | Fetch + render Psalm, scroll to top |
| `TEHILIM_SCHEDULE` | Map: Hebrew day-of-month → chapter list |
| `getTehilimNavInfo(chapterOrRange)` | Prev/next chapter + day-boundary nav info. Branches on `tehilimContext` — day-mode (default, unchanged), favorite-mode, or manual-mode |
| `_tehilimPositionText(nav, key)` / `_tehilimCenterActiveChip()` | "פרק N מתוך M" line; centres the active chip in each `.tehilim-chip-row` after render |
| `_tehilimDayChapterRow(nav, currentKeyStr)` | Chip row of the active context's chapters (day, favorite, or manual-history), current one highlighted; rendered near both top and bottom nav buttons |
| `parseTehilimSearch(q)` | Parse number or Hebrew gematria |
| `hebrewToNumber(str)` | Convert Hebrew letters to numeric value |
| **Favorites** | Individual chapters or custom ranges, saved to `appState.tehilimFavorites` |
| `tehilimContext` | `{type:'day'}` (default) / `{type:'favorite', id}` / `{type:'manual'}` — which chapter list drives nav/chips |
| `addTehilimFavorite(name, from, to, reminder?)` / `updateTehilimFavorite(id, name, from, to, reminder?)` / `deleteTehilimFavorite(id)` | CRUD; range is expanded to a plain chapter-number array at save time (mirrors `TEHILIM_SCHEDULE`'s shape so nav code doesn't need to special-case it). `reminder` is `{enabled, time, recurring}`, stored as `fav.reminder` (deleting the favorite drops it automatically) |
| `_normalizeReminder(r)` | Validates/defaults a raw reminder object before storing — rejects a malformed `time` rather than storing something `_getPendingReminders` can't parse |
| `scheduleTehilimFavoriteReminder(favId)` | Best-effort OS `Notification`, one-shot `setTimeout` — mirrors `scheduleReminder(key)` in js/settings.js exactly, same limitation (only fires if the tab stays open past the target time, never re-armed on reload). The reliable path is `checkRemindersOnOpen()` via `_allReminderItems()` below |
| `toggleTehilimFavoriteChapter(ch)` / `isChapterFavorited(ch)` | The ⭐ star button next to the chapter title — single-chapter favorites only |
| `viewTehilimFavorite(favId, idx)` | Enters favorite-mode and loads `chapters[idx]` |
| `openTehilimFavForm(editId?)` / `closeTehilimFavForm()` / `saveTehilimFavForm()` | Add/edit form in the Favorites card |
| `renderTehilimFavoritesList()` | Populates `#tehilim-fav-list`; active favorite highlighted via `tehilimContext` |
| `confirmDeleteTehilimFavorite(id)` | Looks the name up itself rather than taking it as a param — see the XSS note in js/utils.js `escapeHtml` |
| **Manual-selection history** | Dropdown (`#tehilim-select`) / search (`searchTehilimChapter`) picks — in-memory only, never persisted |
| `tehilimManualHistory` | Array of distinct chapter numbers visited via manual/search selection this tab-visit, kept SORTED ascending (reading-progress view, not click order) |
| `viewTehilimManual(chapter)` | Sets `tehilimContext = {type:'manual'}` and loads it — entry point for BOTH the dropdown `onchange` and `searchTehilimChapter()`. Prev/next = simple chapter±1 (no schedule/favorite list to derive from), bounded at 1/150 |
| `_recordManualVisit(chapter)` | De-dupes + re-sorts into `tehilimManualHistory`; called from `getTehilimNavInfo`'s manual branch, so any path that renders a manual-mode chapter records it |
| `resetTehilimManualHistory()` | Clears the array (and drops `tehilimContext` back to `{type:'day'}` if it was manual) — called from `showTab()` in app.js on leaving the Tehilim tab, NOT on switching between day/favorite/manual navigation while still in the tab (history must survive that, per spec) |

### js/prayer-names.js
| Function/Const | Description |
|---|---|
| `PRAYER_NAMES_LOCATIONS` | `['tehilim', 'mishna']` — the tabs that render this shared list |
| `getPrayerNames()` / `_prayerNameById(id)` | Reads `appState.prayerNames` |
| `addPrayerName(name, gender, parentName, type)` / `updatePrayerName(id, ...)` / `deletePrayerName(id)` | CRUD. `gender` is `'son'\|'daughter'`, `type` is `'health'\|'memorial'` (default `'health'`) — both default-corrected rather than rejected if invalid, since they come from a fixed 2-button toggle, not free text |
| `_validatePrayerName(...)` | Shared validation/trim/truncate (60 chars, mirrors Tehilim favorites) for both add and update |
| `openPrayerNameForm(editId?)` / `closePrayerNameForm()` / `savePrayerNameForm()` | The ONE shared modal (`#prayer-names-modal`) used by both tabs — not duplicated per tab |
| `_setPrayerNameGender(g)` / `_setPrayerNameType(t)` | Toggle the 2-button gender/type pairs in the modal, track `_prayerNameFormGender`/`_prayerNameFormType` (buttons, not radio inputs — no native `checked` to read on save) |
| `confirmDeletePrayerName(id)` | Same "look the name up by id, don't pass free text through onclick" pattern as `confirmDeleteTehilimFavorite` |
| `renderPrayerNamesList(loc)` | Renders into `prayer-names-list-{loc}`, split into a לרפואה שלמה group and a לעילוי נשמה group |
| `renderAllPrayerNames()` | Calls `renderPrayerNamesList` for every location — since it's ONE shared list, any add/edit/delete must refresh both tabs, not just the one the user is on |
| `initPrayerNamesSection(loc)` | Call once per tab's init (`initTehilim`, `loadMishnaYomi`) — restores collapse state + draws the list for that tab |

### js/autoscroll.js
| Function/Const | Description |
|---|---|
| `_asOnTouchStart` / `_asOnTouchMove` / `_AS_TOUCH_SLOP` | Pause on touch only for a deliberate vertical drag (≥12px, dy>dx); tap wobble (iOS) and horizontal chip-row swipes are ignored |
| `AUTOSCROLL_DEFAULTS` | `{speed:4, keepAwake:true, pauseOnTouch:true, newSectionDelay:2}` (+ `v:2` scale marker once saved) — "original defaults" for Settings → reset. Overrides live in `appState.autoScroll` |
| `autoScrollPxPerSec(level)` | Level 1–15 → 8…120 px/s (`8*level`; default 4 = 32). `_asMigrateSettings()` shifts speeds saved under the old 1–10 scale up one level |
| `_asState` | `idle`, `playing`, `paused` or `ended`. `ended` = hit the bottom but the SESSION stays alive: `_asRefresh` resumes it when new content appears below (next aliya finishing its load) |
| `autoScrollStart/Pause/Resume/Toggle/Stop()` | Controls. Resume from `ended` while still at the bottom restarts from the top |
| `autoScrollChangeSpeed(delta)` | Toolbar −/+ (session-only; `_asLevel`) |
| `autoScrollOnTabChange()` | Called from `showTab()` (app.js) — a tab switch stops playback; in-tab navigation (next aliya, date-nav) does NOT |
| `_asRefresh()` | ▶ visibility (`_asEligible`: page overflows by >80px, tab not in `AUTOSCROLL_EXCLUDED_TABS`) + resume-after-end. Driven by a ResizeObserver on `<body>`, window resize and `showTab` |
| `autoScrollFormatTime(sec)` / `autoScrollCalc(y,max,level,holdMs)` | Pure helpers for the toolbar's progress row: "2 דק׳ 05 שנ׳" formatting; `{pct, sec}` from the live position (recomputed on every event, never accumulated) |
| `_asUpdateProgress()` / `_asScheduleProgress()` | Redraw bar + `NN%` + ETA; fed by scroll events (rAF-coalesced), speed/pause changes, content growth and a 250ms heartbeat |
| `initAutoScroll()` | Called from init.js: builds the DOM (`#as-fab`, `#as-toolbar`), wires wheel/touchmove/keydown (manual scroll pauses) |
| `initAutoScrollSettingsUI()` / `setAutoScrollSetting(k,v)` / `resetAutoScrollSettings()` | Settings → ⏬ גלילה אוטומטית (`#as-set-*`) |

### js/cache.js
| Function/Const | Description |
|---|---|
| `CACHE_TABS` | Registry of cacheable tabs `[{id,name}]` — `parasha`, `tehilim`. Adding a tab = add it here + pass its id at the call sites |
| `getCacheSettings()` / `cacheEnabledFor(tab)` | `appState.cacheSettings = {enabled, tabs:{id:bool}}`; default ON. A tab is cached only if the global switch AND its own switch are on |
| `cacheGetJson(key, tab)` / `cachePutJson(key, data, tab)` | IndexedDB `itim-cache` / store `entries` `{key, tab, data, size, ts}`. Get returns `undefined` on miss/disabled/any failure. Put refuses empty/error bodies (`cacheWorthStoring`) so a transient bad response can never stick |
| `cacheGetBlob(key, tab)` / `cachePutBlob(key, blob, tab)`, `_cacheTrimTab`, `CACHE_TAB_MAX_BYTES` | Binary rows `{key, tab, blob, size, ts}` in the same store (audio clips of the tab `tikkun`); never stores an empty blob; per-tab byte budget evicts the oldest first |
| `cacheFetch(url, init, tab)` | Drop-in for `fetch()` (used by the Rashi strategies + Onkelos): hit → Response-like `{ok,json()}`, miss → real fetch + store of a clone |
| `cacheClear(tab?)` / `cacheStats()` | Clear all or one tab; stats = counts + bytes per tab + `navigator.storage.estimate()` |
| `renderCacheSettings()` + `setCacheGlobalEnabled` / `setCacheTabEnabled` / `clearCacheFromSettings` | Settings → 💾 מטמון: global + per-tab toggles, per-tab count/size/status, clear buttons |
| `offerCacheClearOnFailure(tab, retryFn)` | Called from a tab's load-failure path → `#cache-fail-modal` (clear + retry, or dismiss). Suppressed when offline, when that tab's cache is off, and for 5 min after showing |

Opt-in at call sites: `sefariaText(ref, delay, tab)` and `fetchWithDelay(url, delay, tab)` (utils.js) take an optional 3rd `tab` arg; a hit skips the network AND the throttling delay.

### js/bookmarks.js
| Function/Const | Description |
|---|---|
| `BM_ADAPTERS` | Per-tab knowledge: `root()` (content element whose descendants can be bookmarked), `capture()` (FULL state, null = nothing yet), `same(a,b)`, `idle()` (loaders done), `restore(s)` (through the tab's own loaders), `describe(s)` (label). Tabs: parasha (ref+name+aliyot+aliya+aliyaRef+view+haftara), tehilim (`window._lastTehilimArg` + context), daf/mishna (date, daily/pick mode, ref, view, pick), rambam, tefilot, brachot (+ushpizin show-all toggle), emuna (book+unit), siddur, and date-only adapters (halacha, lashon, igeret, 929, calendar) via `_bmDateAdapter`. qibla/logs/network excluded |
| `getBookmark(tab)` / `_bmSave(tab, bm)` | `appState.bookmarks[tab] = {v, ts, tab, state, anchor, label, snip}` (localStorage via `saveState`) |
| `bookmarkAddAt(x,y)` / `bookmarkDelete(tab)` / `bookmarkGo(tab)` | Save at a screen point, delete (toast with "בטל"), and restore: switch tab → wait idle → restore state if different → wait for the anchor element → scroll → keep correcting ~2.5s unless the user touches the screen |
| `_bmPickElement` / `_bmCaptureAnchor` / `_bmLocate` | Anchor = child-index path from the content root (ignoring `[data-bm-ui]` nodes) + 80-char text snippet (verifies the path hit, and re-finds the element if the structure shifted) + fractional Y inside the element + the press' viewport Y (`vy`). A press on blank space picks the nearest paragraph |
| `_bmOnPointerDown` / `getBookmarkHoldMs()` | Hold time from Settings (`appState.bookmarkSettings.holdMs`, default 500, clamped 250–1500; `setBookmarkHoldMs` / `resetBookmarkSettings` / `initBookmarkSettingsUI`), cancelled by >10px movement, pointerup/cancel or scroll; ignores buttons/links/inputs/`[onclick]`; `body.bm-pressing` suppresses text selection/callout; the context menu a long-press may raise is swallowed |
| `bookmarkClearAll()` | Confirm → delete every bookmark (+ their reminders) → toast "בטל" restoring all |
| `openBookmarkReminder(tab)` / `saveBookmarkReminder` / `deleteBookmarkReminder` / `closeBookmarkReminder` / `bmRemToggleFields` | `#bm-rem-modal` (index.html): kind select (open-once / open-daily / fixed hour + daily checkbox). Saving clears the item's "done today" mark. `_bmReminderSummary(r)` = text for bar/menu |
| `getBookmarkReminderItems()` / `_bmReminderSettings(tab)` / `_bmReminderSpent(tab)` | The hooks js/settings.js uses (`_allReminderItems`, `_reminderSettingsFor`, `_autoDisableIfOneTime`; nav in `_reminderNav('bmrem_<tab>')`) — keys `bmrem_<tab>`, open mode reports time 00:00 |
| `scheduleBookmarkReminder(tab)` | Best-effort device notification for the fixed-hour mode (only if the app stays open) |
| `toggleBookmarkMenu` / `_bmBuildMenu` / `closeBookmarkMenu` | The 🔖 dropdown in the top bar (`#bm-menu-btn` in index.html, `#bm-menu` built on open): add / add-at-centre / go / delete for the current tab + a list of other tabs' bookmarks (jump, ✕). Position from the button's rect; closes on Esc, outside click, tab change |
| `startBookmarkPick` / `_bmEndPick` / `_bmOnPickClick` | Tap-to-place mode: `#bm-pick-hint` + `.bm-pick-root` outline + `body.bm-picking`; the capture-phase click handler turns the next tap inside the content root into `bookmarkAddAt(x,y)` and swallows it; ended by success, "ביטול", Esc, tab change or 45s |
| `bookmarksRefresh()` / `bookmarksOnTabChange()` | Moves `#bm-bar` to the top of the active page, shows `#bm-flag` + `.bm-target` only when the tab is displaying the bookmarked state. `_bmShowBar` re-measures a reference element before/after toggling the bar and scrolls by the difference so the text under the finger doesn't jump |

### js/omer.js
| Function | Description |
|---|---|
| `getOmerDay()` | Compute omer day from Hebrew date |
| `buildOmerText(day)` | Full omer text including ברכה, ספירה, הרחמן, אנא בכח |
| `showOmerNow()` | Display omer modal |

### js/misc.js
| Function / Const | Description |
|---|---|
| `updateDoneButton(tab, key)` | Mark content as read for today |
| `initQibla()` | GPS (with spoof detection) → `qiblaAngle`, then starts the compass |
| `calcBearing(lat1,lon1,lat2,lon2)` | TRUE bearing, **arguments in RADIANS** |
| `calcDistanceKm(...)` | Haversine distance, arguments in DEGREES |
| `bearingToLabel(deg)` | Bearing → Hebrew label (צפון / ד-מזרח / …) |
| `startCompassListener()` | Starts `AbsoluteOrientationSensor` + `deviceorientation*` |
| `stopCompassListener()` | Removes listeners, stops the sensor, clears the watchdog |
| `_headingFromEuler(a,b,g,screen)` | Tilt-correct heading from W3C alpha/beta/gamma |
| `_headingFromQuaternion(q,screen)` | Same, from an AbsoluteOrientationSensor quaternion |
| `_acceptHeadingSource(rank)` | Heading-source priority + smoothing reset on switch |
| `_smoothHeading(h)` | Circular (unit-vector) EMA — wrap-safe at 359°→0° |
| `_checkSensorCalibration(alpha)` | Detect uncalibrated magnetometer |
| `updateCompassUI()` | Rotates `#compass-outer` / `#compass-arrows`, turn guidance |
| `MAGNETIC_DECLINATION` | +4.5° Israel; magnetic→true. Android only — see AGENT.md |
| `HEADING_MIN_PROJ` | Below this horizontal projection the azimuth is rejected |

> Compass invariants live in **AGENT.md → Key Architecture → Compass/Qibla**.
> The two that break silently: `calcBearing` takes radians, and `rotate()` is clockwise
> so `normDiff > 0` means turn RIGHT.

### js/settings.js
| Function/Const | Description |
|---|---|
| `ALL_TABS` | Array of all tab names in order. Each entry can carry `fixed` (always visible, e.g. calendar), `defaultHidden` (hidden unless the user explicitly opts in — used by `logs`/`network`/`siddur`), `autoShowFn` (force-visible when it returns true), `beta` (shows a `.beta-badge` pill on the tab button + in the Settings visibility list) |
| `isTabVisible(id)` / `setTabVisible(id, v)` / `applyTabVisibility()` | Visibility logic — `defaultHidden` tabs stay hidden for any user with no explicit `appState.tabVisibility[id]` entry, including existing users who never toggled it |
| `initSettings()` | Load settings panel, tab visibility toggles |
| `nuclearReset()` | Clear all state + caches + reload |
| `shareAppWhatsApp()` / `shareAppEmail()` | Settings → "שתפו את האפליקציה". `wa.me/?text=` (no phone number → opens WhatsApp's own contact picker) and `mailto:?subject=&body=` (CRLF line breaks, each field separately `encodeURIComponent`'d) |
| `setTheme(mode)` | `'dark'`\|`'light'` — sets/removes `data-theme` on `<html>`, persists to `localStorage.theme`, updates the `theme-color` meta tag, highlights the settings button + `aria-pressed`. The actual FIRST-PAINT theme application is a separate, earlier inline `<script>` in index.html's `<head>` (before `styles.css` loads) reading the same key — see the comment above `setTheme` for why |
| `initThemeUI()` | Called from `loadSettingsState()` — syncs the settings buttons to whatever the HEAD script already applied; does not re-apply the theme itself |
| `REMINDER_ITEMS` | Static array of the 8 built-in daily reminder items (omer, halacha, tehilim, lashon, daf, mishna, rambam, parasha) |
| `_allReminderItems()` | `REMINDER_ITEMS` plus one synthetic item (`key: favrem_<id>`) per Tehilim favorite with an enabled reminder (js/tehilim.js). Every reminder consumer (`_getPendingReminders`, `_updateNotifBadge`, `_buildReminderList`, `openReminderModal`) iterates this, not the raw const |
| `_reminderSettingsFor(item)` | Reads `{time, enabled}` regardless of source — `fav.reminder` for a favorite item, `appState.reminders[key]` for a static one |
| `_autoDisableIfOneTime(item)` | A one-time (non-recurring) favorite reminder disables itself once marked done, so it never resurfaces; daily favorites and all static items are unaffected (they recur naturally via the daily `_remindersDone` reset) — hooked into `toggleReminderDone`/`markAllRemindersDone` |
| `_reminderNav(key)` | Routes "פתח עכשיו" — `favrem_<id>` keys go to `viewTehilimFavorite`, everything else uses the static `REMINDER_NAV` map |

---

## HTML Structure (index.html)

### Key IDs

| ID | Location | Purpose |
|---|---|---|
| `page-{tab}` | ~line 500–1200 | Each tab's content container |
| `whats-new-modal` | ~line 251 | What's New modal (update content every version) |
| `tefila-buttons` | ~line 913 | Tefilot tab selector buttons |
| `bracha-buttons` | ~line 960 | Brachot tab selector buttons |
| `brachot-nav-list` | ~line 1029 | Floating nav popup content (auto-built) |
| `siddur-content` | siddur page | Siddur rendered HTML |
| `bracha-content` | brachot page | Bracha rendered HTML |
| `tefila-content` | tefilot page | Tefila rendered HTML |
| `done-{tab}` | each tab | Done/read tracking button |
| `topbar-date` | topbar | Date display chip |
| `settings-panel` | overlay | Settings panel |

### Version Numbers – Must All Match
Update ALL of these when bumping version:
1. `js/utils.js` → `APP_VERSION`
2. `sw.js` → `APP_VERSION`
3. `index.html` → `var V = 'X.X'` (inline HEAD script)
4. `index.html` → `גרסה X.X` in splash screen
5. `index.html` → `גרסה X.X` in the footer (`· עיתים ·`)
6. `index.html` → `?v=X.X` on all `<script src>` tags
7. `index.html` → `מה חדש בגרסה X.X` in whats-new-modal title

Run `python3 release-checklist.py` to verify all of the above automatically instead
of grepping for each one by hand.

---

## API Endpoints

| API | Base URL | Used For |
|---|---|---|
| Sefaria texts | `https://www.sefaria.org/api/texts/{ref}` | Prayer texts, Torah, Tehilim |
| Sefaria calendar | `https://www.sefaria.org/api/calendars` | Daf, Parasha, Mishna, Rambam |
| Hebcal zmanim | `https://www.hebcal.com/zmanim` | Prayer times |
| Hebcal calendar | `https://www.hebcal.com/hebcal` | Events, holidays, candles |
| Hebcal converter | `https://www.hebcal.com/converter` | Hebrew date conversion |

---

## Brachot Keys (BRACHOT object)

| Key | Title |
|---|---|
| `birkat_hamazon` | ברכת המזון (Sefaria dynamic) |
| `mezonot` | על המחיה |
| `shehakol` | שהכל |
| `borei_nefashot` | בורא נפשות |
| `gomel` | ברכת הגומל |
| `birkot_torah` | ברכות התורה |
| `birkot_haftara_lifnei` | ברכות ההפטרה – לפני |
| `birkot_haftara_acharei` | ברכות ההפטרה – אחרי |
| `tefila_haderech` | תפילת הדרך לטיסה |
| `kiddush_levana` | ברכת הלבנה |
| `birkat_ilanot` | ברכת האילנות |
| `havdala` | הבדלה |
| `yam_gadol` | ברכה על הים הגדול |
| `raam` | ברכה על רעם |
| `barak` | ברכה על ברק |
| `keshet` | ברכה על קשת |
| `nof` | ברכה על נופים מיוחדים |
| `chacham` | חכמי ישראל |
| `chacham_umot` | חכמי אומות העולם |
| `melachim` | מלכים / ראשי מדינה |
| `tzahal` | תפילה לשלום חיילי צה"ל |
| `medinat_israel` | תפילה לשלום המדינה |

## Tefilot Keys (TEFILOT object)

| Key | Title |
|---|---|
| `motzash` | תפילה למוצאי שבת |
| `simcha` | תפילה לשמחה |
| `shla` | תפילת השל"ה הקדוש |
| `man` | פרשת המן |
