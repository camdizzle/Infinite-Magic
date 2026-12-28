import { parseView } from '../../server/view.js';

const DEFAULTS = parseView({});
const IN_ADDRESS = ['colors', 'cards', 'format', 'sort', 'group'];

export function readView(params, owned = []) {
  return parseView({ ...Object.fromEntries(IN_ADDRESS.map((key) => [key, params.get(key) ?? ''])), owned });
}

export function writeView(view) {
  return new URLSearchParams(
    IN_ADDRESS.filter((key) => view[key] !== DEFAULTS[key]).map((key) => [key, view[key]]),
  );
}
