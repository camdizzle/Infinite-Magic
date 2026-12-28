import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { streamArray } from '../server/jsonStream.js';

const SRC = String.raw`{"timestamp":"t","variants":[{"id":"1","d":"a } \" ] é"},{"id":"2","n":{"x":[1]}}],"aliases":[{"id":"9"}]}`;

function chunks(text, size) {
  const bytes = Buffer.from(text);
  const parts = [];
  for (let i = 0; i < bytes.length; i += size) parts.push(bytes.subarray(i, i + size));
  return Readable.from(parts);
}
async function collect(readable) {
  const out = [];
  for await (const item of streamArray(readable, 'variants')) out.push(item);
  return out;
}

for (const size of [1, 7, 4096]) {
  test(`yields only the named array's objects, chunk size ${size}`, async () =>
    assert.deepEqual((await collect(chunks(SRC, size))).map((v) => v.id), ['1', '2']));
}
test('keeps text intact when characters are split between chunks', async () =>
  assert.equal((await collect(chunks(SRC, 1)))[0].d, 'a } " ] é'));
test('accepts spaces around the array', async () =>
  assert.equal((await collect(chunks('{ "variants" : [ {"id": 1} , {"id": 2} ] }', 3))).length, 2));
test('rejects a file that stops part way', () =>
  assert.rejects(collect(chunks(SRC.slice(0, 40), 7)), /truncated/));
test('rejects a file without the array', () =>
  assert.rejects(collect(chunks('{"a":[]}', 3)), /missing array/));
