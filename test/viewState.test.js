import test from 'node:test';
import assert from 'node:assert/strict';
import { readView, writeView } from '../client/src/viewState.js';
import { parseView } from '../server/view.js';

test('a full view survives the address', () => {
  const view = parseView({
    colors: 'WR', cards: '2', format: 'modern', sort: 'finish', group: 'mana', owned: ['a'],
  });
  assert.deepEqual(readView(writeView(view), ['a']), view);
});
test('the address never holds owned cards, the page offset or defaults', () => {
  assert.equal(writeView(parseView({ owned: ['a'], offset: 40 })).toString(), '');
});
test('an edited address falls back to defaults', () =>
  assert.deepEqual(readView(new URLSearchParams('cards=99&colors=XYZ&owned=a&offset=40')), parseView({})));
test('a shared "cheapest to finish" link works without a list', () =>
  assert.equal(readView(new URLSearchParams('sort=finish')).sort, 'popular'));
