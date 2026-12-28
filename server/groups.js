// Shown in this order. A group's position is also its bit in combo.groups.
export const GROUPS = [
  { id: 'mana', label: 'Mana' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'counters', label: 'Counters' },
  { id: 'damage', label: 'Damage and life loss' },
  { id: 'lifegain', label: 'Life gain' },
  { id: 'cards', label: 'Cards and mill' },
  { id: 'turns', label: 'Extra turns and combats' },
  { id: 'artifacts', label: 'Artifacts and tokens' },
  { id: 'casting', label: 'Casting and storm' },
  { id: 'triggers', label: 'Triggers' },
  { id: 'other', label: 'Everything else' },
];

export const GROUP_BITS = Object.fromEntries(GROUPS.map((g, i) => [g.id, 1 << i]));

// First match wins, so the order here differs from the display order.
const RULES = [
  ['mana', /\bmana\b/i],
  ['counters', /counters?\b|proliferate/i],
  ['turns', /\bturns\b|combat phases?/i],
  ['damage', /\bdamage\b|lifeloss/i],
  ['lifegain', /lifegain/i],
  ['cards', /\bdraw\b|\bmill\b|looting|rummaging|\bscry\b|surveil|discard/i],
  ['triggers', /\b(ETB|LTB)\b|(death|sacrifice|landfall) triggers/i],
  ['creatures', /creature|blinking|\bpower/i],
  ['artifacts', /artifact|\btokens?\b/i],
  ['casting', /storm|magecraft|\bcasts?\b|copies|spell/i],
];

export const isInfinite = (name) => /infinit/i.test(name);

export function groupOf(name) {
  return RULES.find(([, pattern]) => pattern.test(name))?.[0] ?? 'other';
}

// The source marks by-products such as "infinite creature ETB" with status H.
// They only decide the group when a combo produces nothing else infinite.
export function groupsForCombo(produces) {
  const infinite = produces.filter((p) => isInfinite(p.name));
  const main = infinite.filter((p) => p.status !== 'H');
  const found = new Set((main.length ? main : infinite).map((p) => groupOf(p.name)));
  return GROUPS.filter((g) => found.has(g.id)).map((g) => g.id);
}
