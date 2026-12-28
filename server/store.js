import { DatabaseSync } from 'node:sqlite';
import { COLORS, FORMATS, GROUP_BITS } from './buildDb.js';
import { GROUPS } from './groups.js';
import { normalizeName } from './names.js';

const PAGE_SIZE = 20;
const PREVIEW_SIZE = 3;
const SUGGESTIONS = 10;
const SORTS = ['popular', 'cheapest', 'finish'];

const oneOf = (allowed, value, fallback = '') => (allowed.includes(value) ? value : fallback);

// Anything unrecognized becomes the default, so an edited address still works.
export function parseView(input) {
  const v = input ?? {};
  const owned = Array.isArray(v.owned)
    ? [...new Set(v.owned.filter((id) => typeof id === 'string'))] : [];
  const sort = oneOf(SORTS, v.sort, 'popular');
  const offset = Number(v.offset);
  return {
    colors: typeof v.colors === 'string'
      ? Object.keys(COLORS).filter((c) => v.colors.includes(c)).join('') : '',
    cards: oneOf(['2', '3', '4'], v.cards),
    format: oneOf(Object.keys(FORMATS), v.format),
    sort: sort === 'finish' && !owned.length ? 'popular' : sort,
    group: oneOf(GROUPS.map((g) => g.id), v.group),
    offset: Number.isSafeInteger(offset) && offset > 0 ? offset : 0,
    owned,
  };
}

function matches(row, view) {
  if (view.colors) {
    const allowed = [...view.colors].reduce((sum, c) => sum | COLORS[c], 0);
    if (row.colors & ~allowed) return false;
  }
  if (view.cards === '4' && row.card_count < 4) return false;
  if (view.cards && view.cards !== '4' && row.card_count !== Number(view.cards)) return false;
  return !view.format || Boolean(row.formats & FORMATS[view.format]);
}

const byPopularity = (a, b) => b.popularity - a.popularity || (a.id < b.id ? -1 : 1);
const byCost = (key) => (a, b) => {
  if (a[key] === b[key]) return byPopularity(a, b);
  if (a[key] === null) return 1;
  if (b[key] === null) return -1;
  return a[key] - b[key];
};
const COMPARE = { popular: byPopularity, cheapest: byCost('price'), finish: byCost('missing_price') };

const cents = (value) => (value === null ? null : Math.round(value * 100) / 100);

function buyUrl(tcgId, name) {
  return tcgId
    ? `https://www.tcgplayer.com/product/${tcgId}`
    : `https://www.tcgplayer.com/search/magic/product?productLineName=magic&q=${encodeURIComponent(name)}`;
}

const ROW = 'c.id, c.popularity, c.colors, c.card_count, c.formats, c.groups, c.price';
// Adds how many of a combo's cards are owned and what the rest cost. The cost
// is unknown (null) when any card still to buy has no price.
const withOwned = (combos) => `
  WITH owned AS MATERIALIZED (SELECT value AS id FROM json_each(:owned)),
       wanted AS MATERIALIZED (${combos})
  SELECT ${ROW}, SUM(cc.oracle_id IN owned) AS owned_count,
    CASE WHEN SUM(cc.oracle_id NOT IN owned AND k.price IS NULL) > 0 THEN NULL
      ELSE ROUND(SUM(CASE WHEN cc.oracle_id IN owned THEN 0 ELSE cc.qty * k.price END), 2)
    END AS missing_price
  FROM wanted w JOIN combo c ON c.id = w.combo_id
  JOIN combo_card cc ON cc.combo_id = c.id
  LEFT JOIN card k ON k.oracle_id = cc.oracle_id
  GROUP BY c.id`;

export function openStore(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const sql = {
    suggest: db.prepare(`
      SELECT k.oracle_id AS oracleId, k.name, MIN(instr(n.norm, :q) > 1) AS later
      FROM card_name n JOIN card k ON k.oracle_id = n.oracle_id
      WHERE instr(n.norm, :q) > 0
      GROUP BY k.oracle_id ORDER BY later, length(k.name), k.name LIMIT ${SUGGESTIONS}`),
    card: db.prepare('SELECT * FROM card WHERE oracle_id = ?'),
    body: db.prepare('SELECT body FROM combo WHERE id = ?'),
    forCard: db.prepare(`
      SELECT ${ROW}, 0 AS owned_count, c.price AS missing_price
      FROM combo_card cc JOIN combo c ON c.id = cc.combo_id WHERE cc.oracle_id = ?`),
    forCardOwned: db.prepare(withOwned('SELECT combo_id FROM combo_card WHERE oracle_id = :card')),
    almostOwned: db.prepare(withOwned(`
      SELECT u.combo_id FROM owned JOIN combo_card u ON u.oracle_id = owned.id
      JOIN combo x ON x.id = u.combo_id
      GROUP BY u.combo_id HAVING COUNT(*) >= x.card_count - 1`)),
    byName: db.prepare(`
      SELECT k.oracle_id AS oracleId, k.name FROM card_name n JOIN card k ON k.oracle_id = n.oracle_id
      WHERE n.norm = ?
      ORDER BY (SELECT COUNT(*) FROM combo_card cc WHERE cc.oracle_id = k.oracle_id) DESC LIMIT 1`),
    meta: db.prepare('SELECT value FROM meta WHERE key = ?'),
  };

  function toCard(oracleId, fallbackName) {
    const row = sql.card.get(oracleId);
    if (!row && !fallbackName) return null;
    const name = row?.name ?? fallbackName;
    return {
      oracleId, name, image: row?.image ?? null, price: row?.price ?? null,
      buyUrl: buyUrl(row?.tcg_id, name),
    };
  }

  function toCombo(row, owned) {
    const body = JSON.parse(sql.body.get(row.id).body);
    return {
      ...body,
      id: row.id,
      cards: body.cards.map((c) => ({
        ...c, ...toCard(c.oracleId, c.name), owned: owned.has(c.oracleId),
      })),
      price: cents(row.price),
      missingPrice: cents(row.missing_price),
      ownedCount: row.owned_count,
      sourceUrl: `https://commanderspellbook.com/combo/${encodeURIComponent(row.id)}/`,
    };
  }

  function toResult(rows, view, sort = view.sort) {
    const owned = new Set(view.owned);
    const kept = rows.filter((row) => matches(row, view)).sort(COMPARE[sort]);
    const [from, size] = view.group ? [view.offset, PAGE_SIZE] : [0, PREVIEW_SIZE];
    return {
      total: kept.length,
      unfilteredTotal: rows.length,
      groups: GROUPS
        .filter((g) => !view.group || g.id === view.group)
        .map((g) => ({ ...g, rows: kept.filter((row) => row.groups & GROUP_BITS[g.id]) }))
        .filter((g) => g.rows.length)
        .map(({ id, label, rows: inGroup }) => ({
          id, label, count: inGroup.length,
          combos: inGroup.slice(from, from + size).map((row) => toCombo(row, owned)),
        })),
    };
  }

  return {
    suggest(text) {
      return sql.suggest.all({ q: normalizeName(text) }).map(({ oracleId, name }) => ({ oracleId, name }));
    },
    // When two cards share a name, the one used in more combos wins.
    matchNames(names) {
      const matched = new Map();
      const unmatched = new Set();
      for (const name of names) {
        const card = sql.byName.get(normalizeName(name).replace(/ \/ /, ' // '));
        if (card) matched.set(card.oracleId, { ...card });
        else unmatched.add(name);
      }
      return { matched: [...matched.values()], unmatched: [...unmatched] };
    },
    card: (oracleId) => toCard(oracleId),
    combos(oracleId, view) {
      const rows = view.owned.length
        ? sql.forCardOwned.all({ card: oracleId, owned: JSON.stringify(view.owned) })
        : sql.forCard.all(oracleId);
      return toResult(rows, view);
    },
    ownedCombos(view) {
      const rows = sql.almostOwned.all({ owned: JSON.stringify(view.owned) });
      return {
        complete: toResult(rows.filter((r) => r.owned_count === r.card_count), view, 'finish'),
        missingOne: toResult(rows.filter((r) => r.owned_count === r.card_count - 1), view, 'finish'),
      };
    },
    updatedAt: () => sql.meta.get('updatedAt')?.value ?? null,
    close: () => db.close(),
  };
}
