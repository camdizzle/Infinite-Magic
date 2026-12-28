import { fork } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openStore } from './store.js';
import { DB_FILE, readMeta } from './sync.js';
import { startUpdates } from './updates.js';

const dir = resolve(process.env.DATA_DIR || 'data');
const port = Number(process.env.PORT) || 3002;

// A separate process, so building the database never slows down requests.
function runSync() {
  return new Promise((done, fail) => {
    const child = fork(fileURLToPath(new URL('./sync.js', import.meta.url)), {
      env: { ...process.env, DATA_DIR: dir },
    });
    let result;
    child.on('message', (message) => { result = message; });
    child.on('error', fail);
    child.on('exit', (code) => (code === 0 ? done(result) : fail(new Error('see the message above'))));
  });
}

const file = join(dir, DB_FILE);
const { getStore } = startUpdates({
  open: () => openStore(file), savedAt: () => readMeta(file, 'updatedAt'), runSync,
});
const distDir = fileURLToPath(new URL('../dist', import.meta.url));
createApp({ getStore, distDir }).listen(port, () => console.log(`Listening on http://localhost:${port}`));
