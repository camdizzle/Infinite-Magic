import test from 'node:test';
import assert from 'node:assert/strict';
import { loadOwned, saveOwned } from '../client/src/owned.js';

const memory = (data = {}) => ({
  getItem: (key) => data[key] ?? null,
  setItem: (key, value) => { data[key] = value; },
  removeItem: (key) => { delete data[key]; },
  data,
});
const cards = [{ oracleId: 'a', name: 'Sol Ring' }];

test('saved cards load again', () => {
  const storage = memory();
  assert.equal(saveOwned(storage, cards), true);
  assert.deepEqual(loadOwned(storage), cards);
});
test('an empty list removes what was saved', () => {
  const storage = memory();
  saveOwned(storage, cards);
  saveOwned(storage, []);
  assert.deepEqual(storage.data, {});
});
test('missing or damaged data is an empty list', () => {
  assert.deepEqual(loadOwned(memory()), []);
  for (const text of ['{oops', '{"a":1}', 'null', '[1,{"name":"x"}]']) {
    assert.deepEqual(loadOwned({ getItem: () => text }), [], text);
  }
  assert.deepEqual(loadOwned({ getItem() { throw new Error('blocked'); } }), []);
});
test('reports when the browser will not save', () =>
  assert.equal(saveOwned({ setItem() { throw new Error('full'); } }, cards), false));
