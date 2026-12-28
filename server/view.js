// What someone is looking at: filters, sort, group and page. Shared by the
// server and the pages, so both treat an edited address the same way.
import { GROUPS } from './groups.js';

// The numbers are bits in the combo table's colors and formats columns.
export const COLORS = { W: 1, U: 2, B: 4, R: 8, G: 16 };
export const FORMATS = {
  commander: 1, modern: 2, pioneer: 4, legacy: 8, vintage: 16, pauper: 32, standard: 64,
};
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
