import { DatabaseSync } from 'node:sqlite';
import { GROUPS, groupsForCombo, isInfinite } from './groups.js';
import { streamArray, streamLines } from './jsonStream.js';
import { normalizeName } from './names.js';

export const COLORS = { W: 1, U: 2, B: 4, R: 8, G: 16 };
export const FORMATS = {
  commander: 1, modern: 2, pioneer: 4, legacy: 8, vintage: 16, pauper: 32, standard: 64,
};
export const GROUP_BITS = Object.fromEntries(GROUPS.map((g, i) => [g.id, 1 << i]));

const SCHEMA = `
  PRAGMA journal_mode = OFF;
  PRAGMA synchronous = OFF;
  CREATE TABLE card(oracle_id TEXT PRIMARY KEY, name TEXT, image TEXT, price REAL, tcg_id INTEGER);
  CREATE TABLE card_name(norm TEXT, oracle_id TEXT);
  CREATE TABLE combo(id TEXT PRIMARY KEY, popularity INTEGER, colors INTEGER,
    card_count INTEGER, formats INTEGER, groups INTEGER, price REAL, body TEXT);
  CREATE TABLE combo_card(oracle_id TEXT, combo_id TEXT, qty INTEGER);
  CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
`;
const INDEXES = `
  CREATE INDEX combo_card_o ON combo_card(oracle_id, combo_id);
  CREATE INDEX combo_card_c ON combo_card(combo_id);
  CREATE INDEX card_name_n ON card_name(norm);
`;

const NOT_CARDS = new Set(['token', 'double_faced_token', 'emblem', 'art_series']);
const bits = (map, isSet) =>
  Object.entries(map).reduce((sum, [key, bit]) => (isSet(key) ? sum | bit : sum), 0);
const lines = (text) => (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

function printingPrice(card) {
  if (!card.tcgplayer_id) return null;
  const prices = [card.prices?.usd, card.prices?.usd_foil].filter(Boolean).map(Number);
  return prices.length ? Math.min(...prices) : null;
}

// Memorabilia covers gold-bordered World Championship decks and similar: cheap,
// but not legal to play. Oversized cards cannot be played either.
function isPlayablePaper(card) {
  return card.games.includes('paper') && !NOT_CARDS.has(card.layout)
    && !card.oversized && card.set_type !== 'memorabilia';
}

async function cheapestPrintings(readable) {
  const cards = new Map();
  for await (const card of streamLines(readable)) {
    if (!isPlayablePaper(card)) continue;
    const front = card.card_faces?.[0];
    const oracleId = card.oracle_id ?? front?.oracle_id;
    if (!oracleId) continue;
    const price = printingPrice(card);
    const known = cards.get(oracleId);
    if (known && (price === null || (known.price !== null && known.price <= price))) continue;
    const images = card.image_uris ?? front?.image_uris;
    cards.set(oracleId, {
      // Reversible cards repeat one card on both sides and are named "X // X".
      name: known?.name ?? (card.layout === 'reversible_card' ? front.name : card.name),
      image: images?.normal ?? null,
      price,
      tcgId: card.tcgplayer_id ?? null,
    });
  }
  return cards;
}

function toBody(variant) {
  return {
    cards: variant.uses.map((u) => ({
      oracleId: u.card.oracleId,
      name: u.card.name,
      qty: u.quantity,
      zones: u.zoneLocations,
      state: [u.battlefieldCardState, u.exileCardState, u.graveyardCardState, u.libraryCardState]
        .filter(Boolean).join(', '),
      commander: Boolean(u.mustBeCommander),
    })),
    pieces: variant.requires.map(({ template, quantity }) => ({
      name: template.name,
      qty: quantity,
      url: template.scryfallQuery
        ? `https://scryfall.com/search?q=${encodeURIComponent(template.scryfallQuery)}`
        : null,
    })),
    results: variant.produces.map((p) => p.feature.name),
    mana: variant.manaNeeded,
    prerequisites: [...lines(variant.easyPrerequisites), ...lines(variant.notablePrerequisites)],
    steps: variant.description,
  };
}

// Combines repeated entries, so a card listed twice counts once with both copies.
function copiesByCard(variant) {
  const copies = new Map();
  for (const u of variant.uses) {
    copies.set(u.card.oracleId, (copies.get(u.card.oracleId) ?? 0) + u.quantity);
  }
  return copies;
}

export async function buildDb(path, { variants, cards: cardLines }, meta = {}) {
  const db = new DatabaseSync(path);
  try {
    db.exec(SCHEMA);
    db.exec('BEGIN');
    const cards = await cheapestPrintings(cardLines);
    const addCard = db.prepare('INSERT INTO card VALUES (?, ?, ?, ?, ?)');
    const addName = db.prepare('INSERT INTO card_name VALUES (?, ?)');
    for (const [id, c] of cards) {
      addCard.run(id, c.name, c.image, c.price, c.tcgId);
      const names = new Set([c.name, c.name.split(' // ')[0]].map(normalizeName));
      for (const norm of names) addName.run(norm, id);
    }

    const addCombo = db.prepare('INSERT INTO combo VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    const addUse = db.prepare('INSERT INTO combo_card VALUES (?, ?, ?)');
    let combos = 0;
    for await (const v of streamArray(variants, 'variants')) {
      const produces = v.produces.map((p) => p.feature);
      if (v.status !== 'OK' || v.spoiler || !produces.some((f) => isInfinite(f.name))) continue;
      const copies = copiesByCard(v);
      let price = 0;
      for (const [id, qty] of copies) {
        const each = cards.get(id)?.price ?? null;
        price = price === null || each === null ? null : price + each * qty;
        addUse.run(id, v.id, qty);
      }
      addCombo.run(
        v.id,
        v.popularity ?? 0,
        bits(COLORS, (c) => v.identity.includes(c)),
        copies.size,
        bits(FORMATS, (f) => v.legalities[f]),
        bits(GROUP_BITS, (g) => groupsForCombo(produces).includes(g)),
        price,
        JSON.stringify(toBody(v)),
      );
      combos++;
    }
    const addMeta = db.prepare('INSERT INTO meta VALUES (?, ?)');
    for (const [key, value] of Object.entries(meta)) addMeta.run(key, value);
    db.exec('COMMIT');
    db.exec(INDEXES);
    return { combos, cards: cards.size };
  } finally {
    db.close();
  }
}
