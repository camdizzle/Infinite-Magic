import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, groupOf, groupsForCombo } from '../server/groups.js';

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
for (const [name, id] of Object.entries(cases)) {
  test(`groups "${name}" as ${id}`, () => assert.equal(groupOf(name), id));
}

test('groups are listed in the agreed order', () =>
  assert.deepEqual(GROUPS.map((g) => g.id), [
    'mana', 'creatures', 'counters', 'damage', 'lifegain', 'cards',
    'turns', 'artifacts', 'casting', 'triggers', 'other',
  ]));

test('side effects are ignored when there is a main result', () =>
  assert.deepEqual(groupsForCombo([
    { name: 'Infinite creature ETB', status: 'H' },
    { name: 'Infinite +1/+1 counters on a creature', status: 'C' },
    { name: 'Infinite colored mana', status: 'S' },
    { name: 'Win the game', status: 'S' },
  ]), ['mana', 'counters']));

test('side effects are used when nothing else exists', () =>
  assert.deepEqual(groupsForCombo([
    { name: 'Infinite creature ETB', status: 'H' },
    { name: 'Win the game', status: 'S' },
  ]), ['triggers']));

test('a combo with no infinite result has no groups', () =>
  assert.deepEqual(groupsForCombo([{ name: 'Win the game', status: 'S' }]), []));
