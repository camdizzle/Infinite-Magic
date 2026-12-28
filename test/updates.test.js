import test from 'node:test';
import assert from 'node:assert/strict';
import { startUpdates } from '../server/updates.js';

const HOUR = 60 * 60 * 1000;
const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup({ results, openable }) {
  const timers = [];
  const closed = [];
  let opened = 0;
  const updates = startUpdates({
    open: () => {
      if (!openable()) throw new Error('no file');
      const id = ++opened;
      return { id, close: () => closed.push(id) };
    },
    runSync: async () => { const r = results.shift(); if (r instanceof Error) throw r; return r; },
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    log: () => {},
  });
  return { updates, timers, closed };
}

test('has no data until the first update finishes', async () => {
  let ready = false;
  const { updates, timers } = setup({ results: [undefined], openable: () => ready });
  assert.equal(updates.getStore(), null);
  ready = true;
  await settle();
  assert.equal(updates.getStore().id, 1);
  assert.equal(timers[0].ms, 24 * HOUR);
});
test('serves saved data at once, then swaps in the update', async () => {
  const { updates, closed } = setup({ results: [undefined], openable: () => true });
  assert.equal(updates.getStore().id, 1);
  await settle();
  assert.equal(updates.getStore().id, 2);
  assert.deepEqual(closed, [1]);
});
test('a failed update keeps the old data and retries in an hour', async () => {
  const { updates, timers, closed } = setup({ results: [new Error('down'), undefined], openable: () => true });
  await settle();
  assert.equal(updates.getStore().id, 1);
  assert.deepEqual(closed, []);
  assert.equal(timers[0].ms, HOUR);
  timers[0].fn();
  await settle();
  assert.equal(updates.getStore().id, 2);
  assert.equal(timers[1].ms, 24 * HOUR);
});
test('unchanged data is not loaded again', async () => {
  const { updates, timers, closed } = setup({ results: [{ updated: false }], openable: () => true });
  await settle();
  assert.equal(updates.getStore().id, 1);
  assert.deepEqual(closed, []);
  assert.equal(timers[0].ms, 24 * HOUR);
});
