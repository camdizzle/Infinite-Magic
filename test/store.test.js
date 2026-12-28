import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { buildDb } from '../server/buildDb.js';
import { openStore } from '../server/store.js';
import { parseView } from '../server/view.js';
import { CARDS, oracleIdOf, streams, tempDir, variants } from './helpers.js';

async function build(input) {
  const path = join(tempDir(), 'combos.db');
  await buildDb(path, streams(input), { updatedAt: '2026-12-27T00:00:00.000Z' });
  return path;
}
const path = await build();
const store = openStore(path);
// Walking Ballista has no price here.
const unpriced = openStore(await build({
  cards: Buffer.from(CARDS.toString().split('\n').filter(Boolean).map((l) => {
    const card = JSON.parse(l);
    if (card.name === 'Walking Ballista') { card.prices = {}; delete card.tcgplayer_id; }
    return JSON.stringify(card);
  }).join('\n')),
}));

const ALTAR = oracleIdOf("Ashnod's Altar");
const KIKI = oracleIdOf('Kiki-Jiki, Mirror Breaker');
const HELIOD = oracleIdOf('Heliod, Sun-Crowned');
const BALLISTA = oracleIdOf('Walking Ballista');
const FEEDER = oracleIdOf('Spike Feeder');

// Every combo for a card, read page by page.
function all(s, id, input = {}) {
  const found = new Map();
  for (const group of s.combos(id, parseView(input)).groups) {
    for (let offset = 0; offset < group.count; offset += 20) {
      const page = s.combos(id, parseView({ ...input, group: group.id, offset }));
      for (const combo of page.groups[0].combos) found.set(combo.id, combo);
    }
  }
  return [...found.values()];
}
const groupPage = (s, id, group, input = {}) =>
  s.combos(id, parseView({ ...input, group })).groups[0].combos;
const isAscending = (values) => values.every((v, i) => i === 0 || values[i - 1] <= v);

test('groups follow the agreed order and empty ones are hidden', () => {
  const { groups } = store.combos(ALTAR, parseView({}));
  assert.equal(groups[0].id, 'mana');
  assert.equal(groups[0].label, 'Mana');
  assert.equal(groups[1].id, 'creatures');
  assert.ok(groups.every((g) => g.count > 0 && g.combos.length === Math.min(3, g.count)));
});

test('a combo in two groups is counted once in the total', () => {
  const result = store.combos(ALTAR, parseView({}));
  assert.equal(result.total, all(store, ALTAR).length);
  assert.ok(result.groups.reduce((sum, g) => sum + g.count, 0) > result.total);
});

test('most popular comes first by default', () => {
  const ids = groupPage(store, ALTAR, 'mana').map((c) => c.id);
  const popularity = ids.map((id) => variants.find((v) => v.id === id).popularity);
  assert.ok(isAscending(popularity.map((p) => -p)));
});

test('color filter shows combos that fit within the colors', () => {
  const colorsOf = (id) => variants.find((v) => v.id === id).identity;
  const found = all(store, ALTAR, { colors: 'WR' }).map((c) => colorsOf(c.id));
  assert.ok(found.includes('W'));
  assert.ok(found.includes('C'), 'colorless fits');
  assert.ok(found.every((c) => !/[UBG]/.test(c)));
});

test('card count 2 and 3 are exact, 4 means four or more', () => {
  const sizes = (cards) => new Set(all(store, ALTAR, { cards }).map((c) => c.cards.length));
  assert.deepEqual([...sizes('2')], [2]);
  assert.deepEqual([...sizes('3')], [3]);
  assert.ok([...sizes('4')].every((n) => n >= 4));
  const total = (cards) => store.combos(ALTAR, parseView({ cards })).total;
  assert.equal(total('2') + total('3') + total('4'), total(''));
});

test('format filter and unfiltered total', () => {
  const result = store.combos(KIKI, parseView({ format: 'standard' }));
  assert.equal(result.total, 0);
  assert.deepEqual(result.groups, []);
  assert.equal(result.unfilteredTotal, 5);
});

test('cheapest sorts by total price', () =>
  assert.ok(isAscending(groupPage(store, ALTAR, 'mana', { sort: 'cheapest' }).map((c) => c.price))));

test('cheapest lists unknown prices last, not as free', () => {
  const prices = groupPage(unpriced, HELIOD, 'damage', { sort: 'cheapest' }).map((c) => c.price);
  assert.ok(prices.length > 1);
  assert.equal(prices.at(-1), null);
  assert.ok(prices.slice(0, -1).every((p) => p > 0));
});

test('cost to finish counts only cards you do not own', () => {
  const combo = (owned) => all(store, HELIOD, { owned, sort: 'finish' }).find((c) => c.id === '1274-2290');
  assert.equal(combo([HELIOD]).missingPrice, 1.61);
  assert.equal(combo([HELIOD]).ownedCount, 1);
  assert.equal(combo([HELIOD, FEEDER]).missingPrice, 0);
  assert.deepEqual(combo([FEEDER]).cards.map((c) => [c.name, c.owned]).sort(),
    [['Heliod, Sun-Crowned', false], ['Spike Feeder', true]]);
});

test('an unpriced card only matters until you own it', () => {
  const list = (owned) => groupPage(unpriced, HELIOD, 'damage', { owned, sort: 'finish' });
  assert.equal(list([HELIOD]).at(-1).missingPrice, null);
  assert.equal(list([HELIOD, BALLISTA])[0].missingPrice, 0);
});

test('owning a card needed twice covers both copies', () => {
  const dragon = oracleIdOf("Dragon's Approach");
  const [combo] = all(store, dragon, { owned: [dragon] });
  const price = (name) => store.card(oracleIdOf(name)).price;
  assert.equal(combo.cards.find((c) => c.name === "Dragon's Approach").qty, 2);
  assert.equal(combo.missingPrice.toFixed(2), (price('Spellweaver Helix') + price('Coveted Prize')).toFixed(2));
});

test('cost to finish counts every copy still needed', () => {
  const helix = oracleIdOf('Spellweaver Helix');
  const [combo] = all(store, helix, { owned: [helix] });
  const price = (name) => store.card(oracleIdOf(name)).price;
  assert.equal(combo.missingPrice.toFixed(2), (2 * price("Dragon's Approach") + price('Coveted Prize')).toFixed(2));
});

test('pages do not overlap', () => {
  const ids = (offset) => groupPage(store, ALTAR, 'mana', { offset }).map((c) => c.id);
  assert.equal(ids(0).length, 20);
  assert.ok(ids(20).length > 0);
  assert.equal(new Set([...ids(0), ...ids(20)]).size, 20 + ids(20).length);
});

test('combo details', () => {
  const combo = all(store, ALTAR).find((c) => c.id === '628-2034--5');
  assert.equal(combo.sourceUrl, 'https://commanderspellbook.com/combo/628-2034--5/');
  assert.equal(combo.pieces[0].name, 'Persist Creature');
  assert.ok(combo.steps.length > 0);
  assert.ok(combo.results.length > 0);
});

test('unknown view values fall back to defaults', () => {
  const defaults = { colors: '', cards: '', format: '', sort: 'popular', group: '', offset: 0, owned: [] };
  assert.deepEqual(parseView({}), defaults);
  assert.deepEqual(parseView(undefined), defaults);
  assert.deepEqual(parseView({
    colors: 'XYZ', cards: '99', format: 'constructor', sort: 'x', group: 'nope', offset: '-5', owned: 'abc',
  }), defaults);
  assert.deepEqual(parseView({ colors: ['W'], offset: 1.5, owned: [1, null, 'a', 'a'] }), { ...defaults, owned: ['a'] });
  assert.equal(parseView({ colors: 'RW' }).colors, 'WR');
  assert.equal(parseView({ sort: 'finish' }).sort, 'popular');
  assert.equal(parseView({ sort: 'finish', owned: ['a'] }).sort, 'finish');
});

test('buy links go to the product, or a search when there is none', () => {
  assert.equal(store.card(FEEDER).buyUrl, 'https://www.tcgplayer.com/product/14643');
  assert.equal(unpriced.card(BALLISTA).buyUrl,
    'https://www.tcgplayer.com/search/magic/product?productLineName=magic&q=Walking%20Ballista');
  assert.equal(unpriced.card(BALLISTA).price, null);
  assert.equal(store.card('nope'), null);
});

test('a combo card missing from the price file still shows its name', async () => {
  const cards = CARDS.toString().split('\n').filter((l) => l && JSON.parse(l).name !== 'Walking Ballista').join('\n');
  const s = openStore(await build({ cards: Buffer.from(cards) }));
  const combo = all(s, HELIOD).find((c) => c.id === '1274-3693');
  const card = combo.cards.find((c) => c.oracleId === BALLISTA);
  assert.deepEqual([card.name, card.image, card.price], ['Walking Ballista', null, null]);
  assert.match(card.buyUrl, /search.*Walking%20Ballista/);
});

test('suggestions put names that start with the text first', () => {
  const names = store.suggest('he').map((c) => c.name);
  assert.ok(names.length <= 10);
  assert.ok(names[0].toLowerCase().startsWith('he'));
  assert.ok(names.includes('Heliod, Sun-Crowned'));
  assert.equal(store.suggest('lim-dul')[0].name, 'Lim-Dûl the Necromancer');
  assert.equal(store.suggest('altar')[0].oracleId, ALTAR);
  assert.deepEqual(store.suggest('%'), []);
});
test('a double-faced card is suggested once', () =>
  assert.equal(store.suggest('fable of').length, 1));

test('owned cards: complete and one-away combos', () => {
  const { complete, missingOne } = store.ownedCombos(parseView({ owned: [HELIOD, FEEDER, KIKI] }));
  assert.equal(complete.total, 1);
  assert.equal(complete.groups[0].combos[0].id, '1274-2290');
  assert.equal(complete.groups[0].combos[0].missingPrice, 0);
  // Two more Heliod pairs and three Kiki-Jiki pairs; her three-card combo needs two.
  assert.equal(missingOne.total, 5);
  for (const g of missingOne.groups) assert.ok(isAscending(g.combos.map((c) => c.missingPrice)));
});
test('owned cards: open-ended pieces are kept so the page can flag them', () => {
  const { complete } = store.ownedCombos(parseView({ owned: [ALTAR, oracleIdOf('Mikaeus, the Unhallowed')] }));
  assert.ok(complete.groups[0].combos.some((c) => c.pieces.length > 0));
});
test('owned cards: an unpriced card you own does not hide the cost to finish', () => {
  const { missingOne } = unpriced.ownedCombos(parseView({ owned: [BALLISTA] }));
  const combo = missingOne.groups[0].combos.find((c) => c.id === '1274-3693');
  assert.equal(combo.price, null);
  assert.equal(combo.missingPrice, unpriced.card(HELIOD).price);
});
test('owned cards: a missing unpriced card has an unknown cost', () => {
  const { missingOne } = unpriced.ownedCombos(parseView({ owned: [HELIOD] }));
  const damage = missingOne.groups.find((g) => g.id === 'damage');
  assert.equal(damage.combos.at(-1).id, '1274-3693');
  assert.equal(damage.combos.at(-1).missingPrice, null);
});
test('owned cards: unknown ids are ignored', () =>
  assert.equal(store.ownedCombos(parseView({ owned: ['nope'] })).missingOne.unfilteredTotal, 0));
test('owned cards: filters apply', () => {
  const view = parseView({ owned: [HELIOD, FEEDER], colors: 'W' });
  assert.equal(store.ownedCombos(view).complete.total, 0);
  assert.equal(store.ownedCombos(view).complete.unfilteredTotal, 1);
});

test('reports when the data was updated', () =>
  assert.equal(store.updatedAt(), '2026-12-27T00:00:00.000Z'));
