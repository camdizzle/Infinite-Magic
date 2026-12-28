import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildDb } from '../server/buildDb.js';
import { sync } from '../server/sync.js';
import { normalizeName } from '../server/names.js';
import { VARIANTS, CARDS, fakeFetch, oracleIdOf, streams, tempDir, variants } from './helpers.js';

const SMALL = { minCombos: 10, minCards: 10 };

async function built(input) {
  const path = join(tempDir(), 'combos.db');
  const counts = await buildDb(path, streams(input));
  return { db: new DatabaseSync(path), counts };
}
const { db, counts } = await built();
const card = (name) => db.prepare('SELECT * FROM card WHERE name = ?').get(name);
const comboIds = db.prepare('SELECT id FROM combo').all().map((r) => r.id);

test('skips errored, spoiler and non-infinite combos', () => {
  const expected = variants.filter((v) => v.status === 'OK' && !v.spoiler
    && v.produces.some((p) => /infinit/i.test(p.feature.name))).map((v) => v.id);
  assert.equal(expected.length, variants.length - 3);
  assert.deepEqual(comboIds.sort(), expected.sort());
  assert.equal(counts.combos, expected.length);
});

test('uses the cheapest playable paper printing', () => {
  assert.equal(card('Spike Feeder').price, 1.61);
  assert.equal(card('Spike Feeder').tcg_id, 14643);
});
test('ignores World Championship copies, which are not tournament legal', () =>
  assert.equal(card("Ashnod's Altar").tcg_id, 2030));
test('leaves out tokens', () => assert.equal(card('Treasure'), undefined));
test('double-faced cards have an image', () =>
  assert.match(card('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki').image, /^https:/));

test('combo price multiplies by the copies needed', () => {
  const combo = db.prepare("SELECT price FROM combo WHERE id = '1054-1538-1735'").get();
  const expected = card('Spellweaver Helix').price + 2 * card("Dragon's Approach").price + card('Coveted Prize').price;
  assert.ok(Math.abs(combo.price - expected) < 0.001, `${combo.price} vs ${expected}`);
});
test('combo price is unknown when any card has no price', async () => {
  const cards = CARDS.toString().split('\n').filter((l) => l && JSON.parse(l).name !== 'Walking Ballista').join('\n');
  const { db } = await built({ cards: Buffer.from(cards) });
  assert.equal(db.prepare("SELECT price FROM combo WHERE id = '1274-3693'").get().price, null);
});

test('stores colors, formats, card count and open-ended pieces', () => {
  const row = db.prepare("SELECT * FROM combo WHERE id = '1274-2290'").get();
  assert.equal(row.colors, 1 | 16);
  assert.equal(row.card_count, 2);
  assert.ok(row.formats & 1, 'commander');
  assert.equal(row.formats & 64, 0, 'not standard');
  const body = JSON.parse(db.prepare("SELECT body FROM combo WHERE id = '628-2034--5'").get().body);
  assert.deepEqual(body.pieces, [{
    name: 'Persist Creature', qty: 1,
    url: 'https://scryfall.com/search?q=keyword%3Apersist%20t%3Acreature',
  }]);
});
test('colorless combos have no colors', () =>
  assert.equal(db.prepare("SELECT colors FROM combo WHERE id = '2034-5003--73'").get().colors, 0));

test('front face names can be looked up', () =>
  assert.equal(
    db.prepare('SELECT oracle_id FROM card_name WHERE norm = ?').get('fable of the mirror-breaker').oracle_id,
    oracleIdOf('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki')));

test('normalizes names', () => {
  assert.equal(normalizeName('Thassa’s  Oracle'), "thassa's oracle");
  assert.equal(normalizeName(' Lim-Dûl '), 'lim-dul');
});

test('first sync creates the database and identifies itself', async () => {
  const dir = tempDir();
  const { fetchImpl, calls } = fakeFetch();
  assert.deepEqual(await sync({ dir, fetchImpl, ...SMALL }), { updated: true, busy: false });
  assert.deepEqual(readdirSync(dir), ['combos.db', 'update.lock']);
  for (const call of calls) assert.match(call.headers['User-Agent'], /^infinite-magic\/\d+\.\d+\.\d+$/);
});

test('unchanged files skip the rebuild', async () => {
  const dir = tempDir();
  await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL });
  assert.deepEqual(await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL }), { updated: false, busy: false });
  assert.deepEqual(await sync({ dir, fetchImpl: fakeFetch({ etag: '"v2"' }).fetchImpl, ...SMALL }), { updated: true, busy: false });
});

test('only one update runs at a time', async () => {
  const dir = tempDir();
  const results = await Promise.all([
    sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL }),
    sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL }),
  ]);
  assert.deepEqual(results, [{ updated: true, busy: false }, { updated: false, busy: true }]);
  assert.equal((await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL })).busy, false);
});
test('a killed update does not block the next one', async () => {
  const dir = tempDir();
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { sync } from ${JSON.stringify(new URL('../server/sync.js', import.meta.url).href)};
    const busy = new Promise(() => {});
    setInterval(() => {}, 1000);
    sync({ dir: ${JSON.stringify(dir)}, fetchImpl: () => { console.log('started'); return busy; } });
  `]);
  const exited = once(child, 'exit');
  try {
    await once(child.stdout, 'data');
    assert.equal((await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL })).busy, true);
  } finally {
    child.kill('SIGKILL');
    await exited;
  }
  assert.deepEqual(await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL }), { updated: true, busy: false });
});

const bad = {
  'a cut-off download': { variants: gzipSync(VARIANTS).subarray(0, 9000) },
  'a cut-off card download': { cards: gzipSync(CARDS).subarray(0, 9000) },
  'a file that ends early': { variants: gzipSync(VARIANTS.subarray(0, 90000)) },
  'a server error': { status: 500 },
  'too few combos': { variants: gzipSync('{"variants":[]}') },
  'too few cards': { cards: gzipSync('') },
};
for (const [name, options] of Object.entries(bad)) {
  test(`keeps the old database after ${name}`, async () => {
    const dir = tempDir();
    await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL });
    const before = readFileSync(join(dir, 'combos.db'));
    await assert.rejects(sync({ dir, fetchImpl: fakeFetch({ etag: '"v2"', ...options }).fetchImpl, ...SMALL }));
    assert.ok(before.equals(readFileSync(join(dir, 'combos.db'))));
    assert.deepEqual(readdirSync(dir), ['combos.db', 'update.lock']);
  });
}

// Commander Spellbook labels its file as compressed for transfer, so fetch
// unzips it before we see it.
test('accepts downloads that arrive already unzipped', async () => {
  const dir = tempDir();
  const { fetchImpl } = fakeFetch({ variants: VARIANTS, cards: CARDS });
  assert.deepEqual(await sync({ dir, fetchImpl, ...SMALL }), { updated: true, busy: false });
});
test('rejects a download that is neither', () =>
  assert.rejects(sync({ dir: tempDir(), fetchImpl: fakeFetch({ variants: Buffer.from('<html>') }).fetchImpl, ...SMALL })));

for (const [name, content] of [['an empty', ''], ['a damaged', 'not a database'.repeat(500)]]) {
  test(`replaces ${name} database file`, async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'combos.db'), content);
    assert.deepEqual(await sync({ dir, fetchImpl: fakeFetch().fetchImpl, ...SMALL }), { updated: true, busy: false });
  });
}
