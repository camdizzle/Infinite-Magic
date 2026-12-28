const QUOTE = 0x22, BACKSLASH = 0x5c, OPEN = 0x7b, CLOSE = 0x7d, END = 0x5d;
const HEAD_LIMIT = 1 << 20;

// Yields each object of the top-level array `key` without loading the whole
// file, which is larger than the longest string Node can hold. Scans bytes
// rather than text, so characters split between chunks stay whole.
export async function* streamArray(readable, key) {
  const opening = new RegExp(`"${key}"\\s*:\\s*\\[`);
  let head = Buffer.alloc(0);
  let found = false;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let parts = [];

  for await (let chunk of readable) {
    if (!found) {
      head = Buffer.concat([head, chunk]);
      // latin1 maps one byte to one character, so the index is a byte offset.
      const match = opening.exec(head.toString('latin1'));
      if (!match) {
        if (head.length > HEAD_LIMIT) break;
        continue;
      }
      found = true;
      chunk = head.subarray(match.index + match[0].length);
      head = null;
    }
    let start = 0;
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (byte === BACKSLASH) escaped = true;
        else if (byte === QUOTE) inString = false;
      } else if (byte === QUOTE) {
        inString = true;
      } else if (byte === OPEN) {
        if (depth++ === 0) start = i;
      } else if (byte === CLOSE) {
        if (--depth === 0) {
          parts.push(chunk.subarray(start, i + 1));
          const text = Buffer.concat(parts).toString('utf8');
          parts = [];
          yield JSON.parse(text);
        }
      } else if (byte === END && depth === 0) {
        return;
      }
    }
    if (depth > 0) parts.push(chunk.subarray(start));
  }
  throw new Error(found ? 'truncated' : 'missing array');
}

// Yields one parsed object per non-empty line.
export async function* streamLines(readable) {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of readable) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
  }
  rest += decoder.decode();
  if (rest.trim()) yield JSON.parse(rest);
}
