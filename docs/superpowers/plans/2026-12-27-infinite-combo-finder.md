# Infinite Combo Finder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web app that shows a Magic card's infinite combos, grouped by what they produce, with prices, TCGplayer links and matching against cards you own.

**Architecture:** A daily sync process streams two bulk files into a SQLite file and swaps it in. Express answers from that file only. React pages keep filters in the address and the owned list in browser storage.

**Tech Stack:** Node 22.13+ (`node:sqlite`, `node:test`), Express 4, React 18, React Router 6, Vite 5, Tailwind 3, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-infinite-combo-finder-design.md`

## Global Constraints

- `"engines": {"node": ">=22.13"}`, ES modules, one root `package.json`, no native dependencies.
- User-Agent `infinite-magic/<package version>`; no personal details in any request.
- Automated tests never call live sources.
- The owned list is never stored or logged by the server and never put in an address.
- Footer copy: "Combo data: Commander Spellbook. Card data and prices: Scryfall. Unofficial fan content, not endorsed by Wizards of the Coast." Both names are links.
- Group ids, in order: `mana, creatures, counters, damage, lifegain, cards, turns, artifacts, casting, triggers, other`.
- Page size 20; group preview 3; owned limit 5,000.

## Review Focus

- Truncated or tiny download: the old database stays in use (Task 3).
- Pasted names with curly apostrophes, missing accents or only a front face: they still match (Task 5).
- A combo needing several copies of a card: price multiplies (Task 4).
- Edited addresses such as `?cards=99&colors=XYZ`: ignored, not an error page (Tasks 4 and 6).
- Unpriced cards under "Cheapest": listed last, never as $0 (Task 4).

## Files

| File | Responsibility |
| --- | --- |
| `server/groups.js` | Result name to group |
| `server/names.js` | Name normalizing, pasted-list parsing |
| `server/jsonStream.js` | Stream objects out of the combo file |
| `server/buildDb.js` | Create and fill a database from two streams |
| `server/sync.js` | Download, check, swap; runnable as a script |
| `server/store.js` | All database reads |
| `server/app.js`, `server/index.js` | Routes; startup and daily schedule |
| `client/src/viewState.js`, `owned.js`, `api.js` | Address state, browser storage, requests |
| `client/src/pages/{Home,Card,MyCards}.jsx`, `client/src/components/*` | Screens |
| `test/fixtures/*`, `test/*.test.js`, `e2e/app.spec.js` | Tests |

---

### Task 1: Project setup and grouping

**Files:** Create `package.json`, `.gitignore` (`node_modules`, `dist`, `data`, `test-results`), `server/groups.js`, `test/groups.test.js`

**Interfaces:** Produces `GROUPS: {id, label}[]` (labels from the spec, in order), `groupOf(name): string`, `groupsForCombo(produces: {name, status}[]): string[]` in `GROUPS` order.

- [ ] **Step 1: Write the failing tests**

```js
const cases = {
  'Infinite colored mana': 'mana',
  'Infinite mana creatures you control can produce': 'mana',
  'Infinite creature tokens with haste': 'creatures',
  'Infinitely large creature until end of turn': 'creatures',
  'Infinite +1/+1 counters on a creature': 'counters',
  'Infinite combat damage': 'damage',
  'Near-infinite lifeloss': 'damage',
  'Infinite lifegain triggers': 'lifegain',
  'Infinite draw triggers': 'cards',
  'Infinite turns': 'turns',
  'Infinite combat phases': 'turns',
  'Infinite Treasure tokens': 'artifacts',
  'Infinite storm count': 'casting',
  'Infinite creature ETB': 'triggers',
  'Infinite artifact sacrifice triggers': 'triggers',
  'Infinite landfall triggers': 'triggers',
  'Infinite untap of lands you control': 'other',
};
for (const [name, id] of Object.entries(cases))
  test(name, () => assert.equal(groupOf(name), id));

test('side effects are ignored when there is a main result', () =>
  assert.deepEqual(groupsForCombo([
    { name: 'Infinite creature ETB', status: 'H' },
    { name: 'Infinite +1/+1 counters on a creature', status: 'C' },
    { name: 'Infinite colored mana', status: 'S' },
    { name: 'Win the game', status: 'S' },
  ]), ['mana', 'counters']));
test('side effects are used when nothing else exists', () =>
  assert.deepEqual(groupsForCombo([{ name: 'Infinite creature ETB', status: 'H' }]), ['triggers']));
```

- [ ] **Step 2:** Run `npm test` (script: `node --test test/`). Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Case-insensitive, first match wins. `groupsForCombo` first drops names not matching `/infinit/i`, then drops status `H` unless only `H` remain.

```js
const RULES = [
  ['mana', /\bmana\b/], ['counters', /counters?\b|proliferate/],
  ['turns', /\bturns\b|combat phases?/], ['damage', /\bdamage\b|lifeloss/],
  ['lifegain', /lifegain/],
  ['cards', /\bdraw\b|\bmill\b|looting|rummaging|\bscry\b|surveil|discard/],
  ['triggers', /\b(ETB|LTB)\b|(death|sacrifice|landfall) triggers/],
  ['creatures', /creature|blinking|\bpower/], ['artifacts', /artifact|\btokens?\b/],
  ['casting', /storm|magecraft|\bcasts?\b|copies|spell/],
];
```

- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Add project setup and combo grouping".

### Task 2: Stream the combo file

**Files:** Create `server/jsonStream.js`, `test/jsonStream.test.js`

**Interfaces:** Produces `async function* streamArray(readable, key): object`, yielding each object of the top-level array `key`. Throws `Error('truncated')` if input ends before the array closes, `Error('missing array')` if the key never appears.

- [ ] **Step 1: Write the failing tests.** Source: `{"timestamp":"t","variants":[{"id":"1","d":"a } \\" ] é"},{"id":"2","n":{"x":[1]}}],"aliases":[{"id":"9"}]}`

```js
for (const size of [1, 7, 4096])
  test(`chunk size ${size}`, async () =>
    assert.deepEqual((await collect(chunks(SRC, size))).map(v => v.id), ['1', '2']));
test('keeps text intact', async () =>
  assert.equal((await collect(chunks(SRC, 1)))[0].d, 'a } " ] é'));
test('truncated', () => assert.rejects(collect(chunks(SRC.slice(0, 40), 7)), /truncated/));
test('missing', () => assert.rejects(collect(chunks('{"a":[]}', 3)), /missing array/));
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** by scanning bytes, not decoded text, so split characters survive. Track brace depth, in-string and escape state; `JSON.parse` each complete object. The key may be split across chunks. Never hold more than one object plus one chunk.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Stream combos from the bulk file".

### Task 3: Build and swap the database

**Files:** Create `server/names.js`, `server/buildDb.js`, `server/sync.js`, `test/fixtures/variants.json`, `test/fixtures/cards.jsonl`, `test/sync.test.js`

**Interfaces:**
- Consumes: `groupsForCombo`, `streamArray`.
- Produces: `normalizeName(s): string` (lowercase, accents removed, curly quotes straightened, spaces collapsed); `async buildDb(path, {variants, cards}): {combos, cards}` taking readable streams; `async sync({dir, fetchImpl, minCombos = 100000}): {updated: boolean}`. The live file is `<dir>/combos.db`.

```sql
CREATE TABLE card(oracle_id TEXT PRIMARY KEY, name TEXT, image TEXT, price REAL, tcg_id INTEGER);
CREATE TABLE card_name(norm TEXT, oracle_id TEXT);            -- full name and front face
CREATE TABLE combo(id TEXT PRIMARY KEY, popularity INTEGER, colors INTEGER,
  card_count INTEGER, formats INTEGER, groups INTEGER, price REAL, body TEXT);
CREATE TABLE combo_card(oracle_id TEXT, combo_id TEXT, qty INTEGER);
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);          -- updatedAt, etags
CREATE INDEX combo_card_o ON combo_card(oracle_id, combo_id);
CREATE INDEX combo_card_c ON combo_card(combo_id);
CREATE INDEX card_name_n ON card_name(norm);
```

`colors`: W=1 U=2 B=4 R=8 G=16. `formats`: commander=1 modern=2 pioneer=4 legacy=8 vintage=16 pauper=32 standard=64. `groups`: bit = position in `GROUPS`. `body` is JSON: `{cards:[{oracleId,name,qty,zones}], pieces:[{name,qty,url}], results:string[], mana, prerequisites:string[], steps:string}`; a piece's `url` is a `https://scryfall.com/search?q=` link built from the template's `scryfallQuery`.

- [ ] **Step 1: Make fixtures** by trimming real records: Kiki-Jiki, Ashnod's Altar, Heliod, Spike Feeder, a double-faced card (Fable of the Mirror-Breaker), a combo with `requires`, one with `quantity: 2`, one status `E`, one spoiler, one with no infinite result, and a card with no price. Spike Feeder needs one online-only and two paper printings at different prices. At least 25 valid combos must include Ashnod's Altar.
- [ ] **Step 2: Write the failing tests** in `test/sync.test.js`:
  - `skips status E, spoilers and non-infinite combos`
  - `uses the cheapest paper printing`: Spike Feeder's `price` and `tcg_id` equal the cheaper paper fixture, not the online one.
  - `combo price multiplies quantity`, and `is null when any card has no price`
  - `front face name resolves`: `fable of the mirror-breaker` is in `card_name`.
  - `normalizes`: `normalizeName('Thassa’s  Oracle') === "thassa's oracle"`; `normalizeName('Lim-Dûl') === 'lim-dul'`.
  - `keeps the old database` when the download is truncated, returns HTTP 500, or has fewer than `minCombos`: the old file's bytes are unchanged and no temporary file remains.
  - `unchanged etags skip the rebuild`: returns `{updated: false}`.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL.
- [ ] **Step 4: Implement.** Card price is the lower of `usd` and `usd_foil` across printings whose `games` include `paper` and that have a `tcgplayer_id`; keep that printing's id and image (front face image for double-faced cards). Paper cards with no price keep a null price. Skip layouts `token`, `double_faced_token`, `emblem`, `art_series`. Load cards first, then combos in one transaction. Write to `combos.db.tmp`, then rename. `node server/sync.js` runs it against `DATA_DIR` or `./data`.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6: Check against live data once.** Run `/usr/bin/time -v node server/sync.js`. Expected: over 100,000 combos, under 2 minutes, peak memory under 512 MB.
- [ ] **Step 7:** Commit "Build combo database from bulk files".

### Task 4: Combo queries

**Files:** Create `server/store.js`, `test/store.test.js`

**Interfaces:** Produces `openStore(path)` returning:
- `suggest(q): {oracleId, name}[]`, at most 10, names starting with `q` before names containing it.
- `card(oracleId): Card | null`, `Card = {oracleId, name, image, price, buyUrl}`
- `combos(oracleId, view): Result`, `ownedCombos(view): {complete: Result, missingOne: Result}`
- `updatedAt(): string`, `close()`
- `parseView(input): View` (exported separately), `View = {colors, cards, format, sort, group, offset, owned: string[]}`. Unknown values become defaults: `colors ''`, `cards ''`, `format ''`, `sort 'popular'`, `group ''`, `offset 0`. Sorts: `popular`, `cheapest`, `finish`; `finish` without owned cards becomes `popular`.
- `Result = {total, unfilteredTotal, groups: {id, label, count, combos: Combo[]}[]}`. With `group` set, only that group, 20 from `offset`; otherwise every non-empty group with its top 3.
- `Combo = {id, cards: (Card & {qty, owned})[], pieces, results, mana, prerequisites, steps, price, missingPrice, ownedCount, sourceUrl}`; `sourceUrl` is `https://commanderspellbook.com/combo/<id>/`.

- [ ] **Step 1: Write the failing tests** against a database built from the fixtures:
  - `groups follow GROUPS order and hide empty ones`
  - `a combo in two groups is counted once in total`
  - `red and white includes red-only and excludes blue`
  - `cards=4 means four or more; cards=2 means exactly two`
  - `cheapest sorts ascending with null prices last`
  - `finish counts only cards not owned`; fully owned is `missingPrice 0`; an unowned unpriced card gives `missingPrice null`, sorted last.
  - `owned quantity`: owning a card needed twice removes its whole cost.
  - `paging`: Ashnod's Altar group `offset 20` shares no ids with `offset 0`; equal sort values break ties by id.
  - `bad view values fall back`: `parseView({cards:'99', colors:'XYZ', sort:'x', offset:'-5'})` equals the defaults.
  - `buyUrl`: `https://www.tcgplayer.com/product/<tcg_id>` when known, otherwise `https://www.tcgplayer.com/search/magic/product?productLineName=magic&q=<encoded name>`.
  - `ownedCombos`: `complete` and `missingOne` do not overlap; combos with open-ended pieces keep `pieces` so the page can flag them.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Read light rows for the card, then filter, sort and group in JavaScript; load `body` only for returned combos. Pass owned ids with `json_each(?)`. A combo card missing from `card` uses the name in `body`, no image, no price.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Add combo queries with grouping, prices and owned cards".

### Task 5: Pasted card lists

**Files:** Modify `server/names.js`, `server/store.js`; create `test/names.test.js`

**Interfaces:** Produces `parseList(text): string[]` and `store.matchNames(names): {matched: {oracleId, name}[], unmatched: string[]}`, matched without duplicates.

- [ ] **Step 1: Write the failing tests**

```js
test('formats', () => assert.deepEqual(
  parseList('Deck\n1 Sol Ring\n2x Spike Feeder\n1 Sol Ring (C21) 263\n\n// note\nSideboard:\nHeliod, Sun-Crowned'),
  ['Sol Ring', 'Spike Feeder', 'Sol Ring', 'Heliod, Sun-Crowned']));
test('names starting with a number survive', () =>
  assert.deepEqual(parseList('1 1996 World Champion'), ['1996 World Champion']));
```

  Also: `matchNames(['ASHNOD’S ALTAR', 'Fable of the Mirror-Breaker', 'Nope'])` gives 2 matched and `['Nope']` unmatched.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Skip blank lines, `//` and `#` lines, and the headings Deck, Commander, Sideboard, Maybeboard, Companion with an optional colon.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Match pasted card lists".

### Task 6: Server routes and daily schedule

**Files:** Create `server/app.js`, `server/index.js`, `test/app.test.js`

**Interfaces:** Produces `createApp({getStore}): express.Application`; `getStore()` returns `null` before first load.

| Route | Returns |
| --- | --- |
| `GET /api/status` | `{ready, updatedAt}` |
| `GET /api/cards/suggest?q=` | `suggest`; `[]` under 2 letters |
| `POST /api/cards/match` `{text}` | `matchNames(parseList(text))` |
| `GET /api/cards/:id` | `Card`, or 404 |
| `POST /api/cards/:id/combos` `View` | `Result`, or 404 |
| `POST /api/owned/combos` `View` | `{complete, missingOne}` |

- [ ] **Step 1: Write the failing tests:** each route's happy path; `503 {error:'loading'}` when the store is null; `400 {error:'too many cards'}` above 5,000 owned or matched; a body over 1 MB gives 413; bad view values give 200 with defaults; an unknown `/api` path gives a JSON 404; a page address such as `/card/abc` serves the app.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `index.js` listens on `PORT` or 3002, serves `dist/`, and runs `server/sync.js` as a child process at startup and every 24 hours. When a sync updates the file it opens the new store, then closes the old one. A failed sync logs its reason and retries in 1 hour. Never log request bodies.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Add API and daily update".

### Task 7: Search and card pages

**Files:** Create `client/index.html`, `client/vite.config.js`, Tailwind config, `client/src/{main,App}.jsx`, `client/src/{viewState,api}.js`, `client/src/pages/{Home,Card}.jsx`, `client/src/components/{SearchBox,Filters,ComboGroup,ComboCard,Footer}.jsx`, `test/viewState.test.js`, `e2e/app.spec.js`, `playwright.config.js`

**Interfaces:** Produces `readView(URLSearchParams)`, `writeView(view): URLSearchParams` (defaults and `owned` omitted), and `<ComboGroup group view onSeeAll/>`, reused in Task 8. Routes: `/`, `/card/:oracleId`.

- [ ] **Step 1: Write the failing tests.** `viewState`: a full view survives write then read, and `owned` never appears in the output. Browser test, against a server using the fixture database:
  - Type "ash", choose Ashnod's Altar, see the Mana group before Creatures.
  - Its buy link's `href` contains `tcgplayer.com`.
  - Choose "2 cards"; reload; the filter is still set.
  - "See all" on Mana, then "Show 20 more", shows more than 20 combos.
  - Filters matching nothing show "Clear filters", which restores results.
  - At 375 px wide the page does not scroll sideways.
- [ ] **Step 2:** Run `npm test`, then `npm run e2e -- --trace off`. Expected: FAIL.
- [ ] **Step 3: Implement** using the spec's layout and messages. Use the frontend-design skill. Wait 200 ms after typing before suggesting, and ignore replies that arrive out of order. The search box works by keyboard with combobox roles; images have alt text; results and steps render as text, never HTML. Buy links open in a new tab with `rel="noopener"`. Show the note that combos can appear in more than one group.
- [ ] **Step 4:** Run both again. Expected: PASS.
- [ ] **Step 5:** Commit "Add search and card pages".

### Task 8: My cards

**Files:** Create `client/src/owned.js`, `client/src/pages/MyCards.jsx`, `test/owned.test.js`; modify `App.jsx`, `Card.jsx`, `Filters.jsx`, `ComboCard.jsx`, `e2e/app.spec.js`

**Interfaces:** Produces `loadOwned(storage): {oracleId, name}[]` (returns `[]` for missing or damaged data) and `saveOwned(storage, cards)`. Route: `/my-cards`.

- [ ] **Step 1: Write the failing tests.** `owned`: save then load; damaged JSON gives `[]`. Browser test: paste "1 Ashnod's Altar" and "Not A Card"; see 1 matched and "Not A Card" listed; the card page then shows "You own 1 of" and offers "Cheapest to finish"; the address never contains the list; clearing the list removes both.
- [ ] **Step 2:** Run both suites. Expected: FAIL.
- [ ] **Step 3: Implement.** Sections "You have every named card" and "Missing one card", each with the Task 7 groups. A combo with open-ended pieces also says "Also needs: <piece>". State on the page that the list stays in this browser and is sent only to look up combos.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5:** Commit "Add owned cards".

### Task 9: README and final check

**Files:** Modify `README.md`

- [ ] **Step 1:** Document what the app does, setup, `npm run dev`, `npm run build`, `npm start`, `PORT`, `DATA_DIR`, the Node, disk and memory needs, data credits, and "Before launch: confirm Scryfall's usage rules and image policy".
- [ ] **Step 2:** From a clean checkout run `npm ci && npm run build && npm start` with real data. Check Kiki-Jiki, Ashnod's Altar, Fable of the Mirror-Breaker and a card with no combos, on desktop and phone sizes. Open three buy links and confirm each reaches the right card.
- [ ] **Step 3:** Compare Kiki-Jiki's total with Commander Spellbook's `card="Kiki-Jiki, Mirror Breaker" result:infinite` count; explain any difference.
- [ ] **Step 4:** Commit "Document setup and launch checks".
