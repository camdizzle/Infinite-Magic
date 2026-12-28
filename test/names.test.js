import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { buildDb } from '../server/buildDb.js';
import { parseList } from '../server/names.js';
import { openStore } from '../server/store.js';
import { oracleIdOf, streams, tempDir } from './helpers.js';

const path = join(tempDir(), 'combos.db');
await buildDb(path, streams());
const store = openStore(path);

test('reads the common list formats', () => assert.deepEqual(
  parseList('Deck\n1 Sol Ring\n2x Spike Feeder\n1 Sol Ring (C21) 263\n\n// note\n# note\nSideboard:\r\nHeliod, Sun-Crowned\r\n1 Sol Ring (PLST) C21-263 *F*'),
  ['Sol Ring', 'Spike Feeder', 'Sol Ring', 'Heliod, Sun-Crowned', 'Sol Ring']));
test('names starting with a number survive', () =>
  assert.deepEqual(parseList('1 1996 World Champion'), ['1996 World Champion']));
test('names with other parentheses survive', () =>
  assert.deepEqual(parseList('1 B.F.M. (Big Furry Monster)'), ['B.F.M. (Big Furry Monster)']));

test('matches names despite case, apostrophes, accents and missing back faces', () => {
  const result = store.matchNames([
    'ASHNOD’S ALTAR', "ashnod's altar", 'Fable of the Mirror-Breaker', 'Lim-Dul the Necromancer', 'Nope', 'Nope']);
  assert.deepEqual(result.matched.map((c) => c.name),
    ["Ashnod's Altar", 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Lim-Dûl the Necromancer']);
  assert.equal(result.matched[0].oracleId, oracleIdOf("Ashnod's Altar"));
  assert.deepEqual(result.unmatched, ['Nope']);
});
test('matches double-faced names written with one slash', () =>
  assert.equal(store.matchNames(['Fable of the Mirror-Breaker / Reflection of Kiki-Jiki']).matched.length, 1));
test('a hostile line cannot stall the server', () => {
  const start = performance.now();
  parseList(`a${' '.repeat(100000)}b\n${'(AB) '.repeat(20000)}`);
  assert.ok(performance.now() - start < 200);
});
test('an overlong line is still reported, shortened', () =>
  assert.equal(parseList('x'.repeat(5000))[0].length, 200));
