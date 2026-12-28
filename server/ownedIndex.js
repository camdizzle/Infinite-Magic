// Finds combos someone can build, or is one card short of. Keeping this in
// memory answers even a list of every popular card quickly; asking the database
// took seconds, during which nobody else got an answer.
export function createOwnedIndex(db, comboColumns) {
  const combos = [];
  const position = new Map();
  // Copying each row makes a plain object, which takes far less memory than
  // the ones the database returns.
  for (const row of db.prepare(`SELECT ${comboColumns} FROM combo c`).iterate()) {
    position.set(row.id, combos.length);
    combos.push({ ...row });
  }
  const prices = new Map(db.prepare('SELECT oracle_id, price FROM card').all()
    .map((card) => [card.oracle_id, card.price]));
  const uses = new Map(); // card -> [combo position, copies, ...]
  let list = [];
  let current = null;
  const totalCost = new Float64Array(combos.length); // priced cards only
  const totalUnpriced = new Uint8Array(combos.length);

  const finishCard = () => { if (current) uses.set(current, Int32Array.from(list)); };

  for (const { oracle_id: id, combo_id: comboId, qty } of
    db.prepare('SELECT oracle_id, combo_id, qty FROM combo_card ORDER BY oracle_id').iterate()) {
    if (id !== current) {
      finishCard();
      current = id;
      list = [];
    }
    const i = position.get(comboId);
    const price = prices.get(id) ?? null;
    if (price === null) totalUnpriced[i]++;
    else totalCost[i] += price * qty;
    list.push(i, qty);
  }
  finishCard();

  // Rows for combos with at most one card missing. `owned` has no repeats.
  return function almostOwned(owned) {
    const count = new Uint8Array(combos.length);
    const cost = new Float64Array(combos.length);
    const unpriced = new Uint8Array(combos.length);
    for (const id of owned) {
      const used = uses.get(id) ?? [];
      const price = prices.get(id) ?? null;
      for (let n = 0; n < used.length; n += 2) {
        const i = used[n];
        count[i]++;
        if (price === null) unpriced[i]++;
        else cost[i] += price * used[n + 1];
      }
    }
    const rows = [];
    for (let i = 0; i < combos.length; i++) {
      if (!count[i] || count[i] < combos[i].card_count - 1) continue;
      rows.push({
        ...combos[i],
        owned_count: count[i],
        // Rounded, and never below zero, because decimal sums leave tiny remainders.
        missing_price: unpriced[i] < totalUnpriced[i]
          ? null : Math.max(0, Math.round((totalCost[i] - cost[i]) * 100) / 100),
      });
    }
    return rows;
  };
}
