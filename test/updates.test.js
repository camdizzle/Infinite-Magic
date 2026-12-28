import test from 'node:test';
import assert from 'node:assert/strict';
import { startUpdates } from '../server/updates.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const settle = () => new Promise((resolve) => setImmediate(resolve));

// `disk.version` stands for the saved database; null means there is none.
// Each step is one update attempt: it may change the disk, throw, or be busy.
function setup(disk, steps) {
  const timers = [];
  const closed = [];
  const updates = startUpdates({
    open: () => {
      if (disk.version === null) throw new Error('no file');
      const { version } = disk;
      return { version, updatedAt: () => version, close: () => closed.push(version) };
    },
    savedAt: () => disk.version,
    runSync: async () => steps.shift()(),
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    log: () => {},
  });
  return { updates, timers, closed };
}
const unchanged = () => ({ busy: false });
const busy = () => ({ busy: true });

test('has no data until the first update finishes', async () => {
  const disk = { version: null };
  const { updates, timers } = setup(disk, [() => { disk.version = 1; return { busy: false }; }]);
  assert.equal(updates.getStore(), null);
  await settle();
  assert.equal(updates.getStore().version, 1);
  assert.equal(timers[0].ms, 24 * HOUR);
});
test('serves saved data at once, then swaps in the update', async () => {
  const disk = { version: 1 };
  const { updates, closed } = setup(disk, [() => { disk.version = 2; return { busy: false }; }]);
  assert.equal(updates.getStore().version, 1);
  await settle();
  assert.equal(updates.getStore().version, 2);
  assert.deepEqual(closed, [1]);
});
test('unchanged data is not loaded again', async () => {
  const { updates, timers, closed } = setup({ version: 1 }, [unchanged]);
  await settle();
  assert.equal(updates.getStore().version, 1);
  assert.deepEqual(closed, []);
  assert.equal(timers[0].ms, 24 * HOUR);
});
test('a failed update keeps the old data and retries in an hour', async () => {
  const disk = { version: 1 };
  const { updates, timers, closed } = setup(disk, [
    () => { throw new Error('down'); }, () => { disk.version = 2; return { busy: false }; }]);
  await settle();
  assert.equal(updates.getStore().version, 1);
  assert.deepEqual(closed, []);
  assert.equal(timers[0].ms, HOUR);
  timers[0].fn();
  await settle();
  assert.equal(updates.getStore().version, 2);
});
test('waits for another copy of the app that is updating, then loads its data', async () => {
  const disk = { version: null };
  const { updates, timers } = setup(disk, [busy, unchanged]);
  await settle();
  assert.equal(updates.getStore(), null);
  assert.equal(timers[0].ms, MINUTE);
  disk.version = 1;
  timers[0].fn();
  await settle();
  assert.equal(updates.getStore().version, 1);
  assert.equal(timers[1].ms, 24 * HOUR);
});
