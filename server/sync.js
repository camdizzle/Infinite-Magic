import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable, pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { buildDb } from './buildDb.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const HEADERS = { 'User-Agent': `infinite-magic/${version}`, Accept: '*/*' };
const COMBOS_URL = 'https://json.commanderspellbook.com/variants.json.gz';
const CARDS_INFO_URL = 'https://api.scryfall.com/bulk-data/default-cards';
const SQLITE_BUSY = 5;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;

// Raise this when the tables change, so saved databases are rebuilt.
const SCHEMA_VERSION = 1;

export const DB_FILE = 'combos.db';

// Commander Spellbook marks its .gz file as compressed for transfer, so fetch has
// already unzipped it. Scryfall does not. The first two bytes tell them apart.
async function* unzipped(source) {
  const chunks = source[Symbol.asyncIterator]();
  const first = await chunks.next();
  if (first.done) return;
  const all = (async function* () {
    yield first.value;
    yield* chunks;
  })();
  const isGzip = first.value[0] === 0x1f && first.value[1] === 0x8b;
  // The iterator reports failures; pipeline only needs a callback to exist.
  yield* isGzip ? pipeline(Readable.from(all), createGunzip(), () => {}) : all;
}

// Reads one value about a saved database, or null if there is no usable one.
export function readMeta(path, key) {
  if (!existsSync(path)) return null;
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    return db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value ?? null;
  } catch {
    return null; // Damaged: build a new one.
  } finally {
    db?.close();
  }
}

// Hosts such as Plesk can run several copies of the app. The lock is a database
// transaction because the system releases it even if the process is killed.
function takeLock(path) {
  const lock = new DatabaseSync(path);
  try {
    lock.exec('BEGIN EXCLUSIVE');
    return lock;
  } catch (error) {
    lock.close();
    if (error.errcode === SQLITE_BUSY) return null;
    throw error;
  }
}

// Updates the database in `dir`, unless another process is already doing so.
export async function sync(options) {
  mkdirSync(options.dir, { recursive: true });
  const lock = takeLock(join(options.dir, 'update.lock'));
  if (!lock) return { updated: false, busy: true };
  try {
    return { updated: await update(options), busy: false };
  } finally {
    lock.close();
  }
}

// Replaces <dir>/combos.db only once a complete new copy has been checked.
async function update({ dir, fetchImpl = fetch, minCombos = 100000, minCards = 20000 }) {
  const request = async (url, options = {}) => {
    const response = await fetchImpl(url, {
      ...options, headers: HEADERS, signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
    return response;
  };
  const download = async function* (url) {
    yield* unzipped(Readable.fromWeb((await request(url)).body));
  };

  const live = join(dir, DB_FILE);
  const temp = `${live}.tmp`;

  const etag = (await request(COMBOS_URL, { method: 'HEAD' })).headers.get('etag');
  const cardsUrl = (await (await request(CARDS_INFO_URL)).json()).jsonl_download_uri;
  const wanted = `${SCHEMA_VERSION} ${etag} ${cardsUrl}`;
  if (etag && readMeta(live, 'version') === wanted) return false;

  rmSync(temp, { force: true });
  try {
    // Each download starts only when buildDb begins reading it.
    const files = { cards: download(cardsUrl), variants: download(COMBOS_URL) };
    const counts = await buildDb(temp, files, {
      version: wanted, updatedAt: new Date().toISOString(),
    });
    if (counts.combos < minCombos) throw new Error(`only ${counts.combos} combos found`);
    if (counts.cards < minCards) throw new Error(`only ${counts.cards} cards found`);
    renameSync(temp, live);
    return true;
  } finally {
    rmSync(temp, { force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { updated, busy } = await sync({ dir: process.env.DATA_DIR || 'data' });
    if (process.connected) process.send({ busy }); // Tells the server when to look again.
    if (busy) console.log('Combo data is being updated by another copy of the app');
    else console.log(updated ? 'Combo data updated' : 'Combo data already up to date');
  } catch (error) {
    console.error(`Could not update combo data: ${error.cause?.message ?? error.message}`);
    process.exitCode = 1;
  }
}
