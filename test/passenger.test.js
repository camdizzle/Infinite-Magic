import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { buildDb } from '../server/buildDb.js';
import { streams, tempDir } from './helpers.js';

async function freePort() {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  return port;
}

// Passenger, which Plesk uses, loads the startup file with require().
test('starts the way Plesk starts it', async () => {
  const dir = tempDir();
  await buildDb(join(dir, 'combos.db'), streams(), { updatedAt: 'today' });
  // Holding the update lock keeps this test away from the live sources.
  const lock = new DatabaseSync(join(dir, 'update.lock'));
  lock.exec('BEGIN EXCLUSIVE');
  const port = await freePort();
  const file = fileURLToPath(new URL('../passenger.cjs', import.meta.url));
  const child = spawn(process.execPath, ['-e', `require(${JSON.stringify(file)})`], {
    env: { ...process.env, PORT: port, DATA_DIR: dir },
  });
  let errors = '';
  child.stderr.on('data', (text) => { errors += text; });
  try {
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => assert.fail(errors)),
    ]);
    const status = await (await fetch(`http://127.0.0.1:${port}/api/status`)).json();
    assert.equal(status.ready, true);
    assert.equal(status.updatedAt, 'today');
  } finally {
    child.kill();
    lock.close();
  }
});
