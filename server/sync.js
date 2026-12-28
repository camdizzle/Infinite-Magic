import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { buildDb } from './buildDb.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const HEADERS = { 'User-Agent': `infinite-magic/${version}`, Accept: '*/*' };
const COMBOS_URL = 'https://json.commanderspellbook.com/variants.json.gz';
const CARDS_INFO_URL = 'https://api.scryfall.com/bulk-data/default-cards';
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;

export const DB_FILE = 'combos.db';

function savedVersion(path) {
  if (!existsSync(path)) return null;
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare("SELECT value FROM meta WHERE key = 'version'").get()?.value ?? null;
  } finally {
    db.close();
  }
}

// Replaces <dir>/combos.db only once a complete new copy has been checked.
export async function sync({ dir, fetchImpl = fetch, minCombos = 100000, minCards = 20000 }) {
  const request = async (url, options = {}) => {
    const response = await fetchImpl(url, {
      ...options, headers: HEADERS, signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
    return response;
  };
  const unzipped = async (url) => {
    const source = Readable.fromWeb((await request(url)).body);
    const gunzip = createGunzip();
    source.on('error', (error) => gunzip.destroy(error));
    return source.pipe(gunzip);
  };

  mkdirSync(dir, { recursive: true });
  const live = join(dir, DB_FILE);
  const temp = `${live}.tmp`;

  const etag = (await request(COMBOS_URL, { method: 'HEAD' })).headers.get('etag');
  const cardsUrl = (await (await request(CARDS_INFO_URL)).json()).jsonl_download_uri;
  const wanted = `${etag} ${cardsUrl}`;
  if (etag && savedVersion(live) === wanted) return { updated: false };

  rmSync(temp, { force: true });
  const opened = [];
  try {
    const cards = await unzipped(cardsUrl);
    opened.push(cards);
    // Requested only when needed, so it does not sit idle while cards load.
    const variants = Readable.from((async function* () {
      const stream = await unzipped(COMBOS_URL);
      opened.push(stream);
      yield* stream;
    })());
    const counts = await buildDb(temp, { variants, cards }, {
      version: wanted, updatedAt: new Date().toISOString(),
    });
    if (counts.combos < minCombos) throw new Error(`only ${counts.combos} combos found`);
    if (counts.cards < minCards) throw new Error(`only ${counts.cards} cards found`);
    renameSync(temp, live);
    return { updated: true };
  } finally {
    for (const stream of opened) stream.destroy();
    rmSync(temp, { force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { updated } = await sync({ dir: process.env.DATA_DIR || 'data' });
  console.log(updated ? 'Combo data updated' : 'Combo data already up to date');
}
