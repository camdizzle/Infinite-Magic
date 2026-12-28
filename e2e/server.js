// Serves the built pages with the test fixtures instead of live data.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { buildDb } from '../server/buildDb.js';
import { openStore } from '../server/store.js';
import { streams, tempDir } from '../test/helpers.js';

const path = join(tempDir(), 'combos.db');
await buildDb(path, streams(), { updatedAt: '2026-12-27T12:00:00.000Z' });
const store = openStore(path);
createApp({ getStore: () => store, distDir: fileURLToPath(new URL('../dist', import.meta.url)) }).listen(4310);
