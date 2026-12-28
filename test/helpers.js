import { readFileSync, mkdtempSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
export const VARIANTS = fixture('variants.json');
export const CARDS = fixture('cards.jsonl');
export const variants = JSON.parse(VARIANTS).variants;

export const tempDir = () => mkdtempSync(join(tmpdir(), 'infinite-magic-'));
export const streams = ({ variants = VARIANTS, cards = CARDS } = {}) => ({
  variants: Readable.from([variants]),
  cards: Readable.from([cards]),
});

export const oracleIdOf = (name) =>
  variants.flatMap((v) => v.uses).find((u) => u.card.name === name).card.oracleId;

// Stands in for the two outside sources.
export function fakeFetch({ variants = gzipSync(VARIANTS), cards = gzipSync(CARDS), status = 200, etag = '"v1"' } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), ...options });
    if (String(url).startsWith('https://api.scryfall.com/bulk-data/')) {
      return Response.json({ jsonl_download_uri: 'https://data.scryfall.io/cards-1.jsonl.gz' });
    }
    if (String(url).includes('variants.json.gz')) {
      const body = options.method === 'HEAD' ? null : variants;
      return new Response(body, { status, headers: { etag } });
    }
    return new Response(cards);
  };
  return { fetchImpl, calls };
}
