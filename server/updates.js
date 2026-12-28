const HOUR = 60 * 60 * 1000;

// Keeps the newest data open: whatever is saved now, then each update.
export function startUpdates({ open, runSync, setTimer = setTimeout, log = console.log }) {
  let store = null;
  try {
    store = open();
  } catch {
    log('No saved combo data yet');
  }

  async function update() {
    let wait = 24 * HOUR;
    try {
      const result = await runSync();
      if (!store || result?.updated !== false) {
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
