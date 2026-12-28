const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// Keeps the newest data open: whatever is saved now, then each update, whether
// this copy of the app made it or another one did. `savedAt` tells when the
// data on disk was made, or null.
export function startUpdates({ open, savedAt, runSync, setTimer = setTimeout, log = console.log }) {
  let store = null;
  try {
    store = open();
  } catch {
    log('No saved combo data yet');
  }

  async function update() {
    let wait = 24 * HOUR;
    try {
      const { busy } = await runSync();
      if (busy) wait = MINUTE;
      const saved = savedAt();
      if (saved && saved !== store?.updatedAt()) {
        const next = open();
        store?.close();
        store = next;
      }
    } catch (error) {
      log(`Combo data update failed, trying again in an hour: ${error.message}`);
      wait = HOUR;
    }
    setTimer(update, wait);
  }
  update();

  return { getStore: () => store };
}
