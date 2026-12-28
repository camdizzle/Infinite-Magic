// Lets "Lim-Dûl" match "lim-dul" and curly apostrophes match straight ones.
export function normalizeName(name) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑–—]/g, '-')
    .replace(/æ/gi, 'ae')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const HEADING = /^(deck|commander|sideboard|maybeboard|companion):?$/i;

const MAX_NAME = 200;

// Turns a pasted deck list or collection into card names, one per line.
export function parseList(text) {
  return text.split(/\r?\n/)
    // Single spaces and a length limit keep the patterns below fast on any input.
    .map((line) => line.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME))
    .filter((line) => line && !/^(\/\/|#)/.test(line) && !HEADING.test(line))
    .map((line) => line
      .replace(/^\d+x? /i, '')
      // "(C21) 263 *F*": set code, collector number and finish.
      .replace(/ \([A-Z0-9]{2,6}\)( \S+)*$/i, '')
      .trim())
    .filter(Boolean);
}
