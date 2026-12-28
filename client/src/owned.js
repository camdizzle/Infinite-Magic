const KEY = 'infinite-magic:owned';

// Browsers can refuse storage altogether, for example in private windows.
export function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadOwned(storage) {
  try {
    const cards = JSON.parse(storage.getItem(KEY));
    return Array.isArray(cards) ? cards.filter((c) => c && c.oracleId && c.name) : [];
  } catch {
    return [];
  }
}

// Returns false when the browser would not keep the list.
export function saveOwned(storage, cards) {
  try {
    if (cards.length) storage.setItem(KEY, JSON.stringify(cards));
    else storage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
