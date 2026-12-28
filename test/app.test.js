import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from '../server/app.js';
import { buildDb } from '../server/buildDb.js';
import { openStore } from '../server/store.js';
import { oracleIdOf, streams, tempDir } from './helpers.js';

const dir = tempDir();
await buildDb(join(dir, 'combos.db'), streams(), { updatedAt: 'today' });
const distDir = join(dir, 'dist');
mkdirSync(distDir);
writeFileSync(join(distDir, 'index.html'), '<title>app</title>');
const store = openStore(join(dir, 'combos.db'));

const servers = [];
async function serve(getStore) {
  const server = createApp({ getStore, distDir }).listen(0);
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return async (path, body) => {
    const response = await fetch(base + path, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text.startsWith('<') ? text : JSON.parse(text) };
  };
}
const call = await serve(() => store);
const callLoading = await serve(() => null);
after(() => servers.forEach((s) => s.close()));

const ALTAR = oracleIdOf("Ashnod's Altar");

test('status', async () => {
  const { startedAt, ...status } = (await call('/api/status')).body;
  assert.deepEqual(status, { ready: true, updatedAt: 'today' });
  assert.ok(Math.abs(Date.now() - Date.parse(startedAt)) < 60000, 'says when the app started');
  const loading = (await callLoading('/api/status')).body;
  assert.equal(loading.ready, false);
  assert.equal(loading.updatedAt, null);
});
test('suggest needs two letters', async () => {
  assert.equal((await call('/api/cards/suggest?q=ashnod')).body[0].oracleId, ALTAR);
  assert.deepEqual((await call('/api/cards/suggest?q=a')).body, []);
  assert.deepEqual((await call('/api/cards/suggest')).body, []);
  assert.deepEqual((await call('/api/cards/suggest?q=as&q=he')).body, []);
});
test('card', async () => {
  assert.equal((await call(`/api/cards/${ALTAR}`)).body.name, "Ashnod's Altar");
  assert.equal((await call('/api/cards/nope')).status, 404);
});
test('combos', async () => {
  const { status, body } = await call(`/api/cards/${ALTAR}/combos`, { cards: '2' });
  assert.equal(status, 200);
  assert.ok(body.total > 0 && body.total < body.unfilteredTotal);
  assert.equal((await call('/api/cards/nope/combos', {})).status, 404);
});
test('bad filters are ignored rather than rejected', async () => {
  const { status, body } = await call(`/api/cards/${ALTAR}/combos`, { cards: '99', colors: 7, offset: 'x' });
  assert.equal(status, 200);
  assert.equal(body.total, body.unfilteredTotal);
});
test('match', async () => {
  const { body } = await call('/api/cards/match', { text: "1 Ashnod's Altar\nNope" });
  assert.equal(body.matched.length, 1);
  assert.deepEqual(body.unmatched, ['Nope']);
  assert.equal((await call('/api/cards/match', { text: 5 })).status, 400);
});
test('owned combos', async () => {
  const { body } = await call('/api/owned/combos', { owned: [ALTAR] });
  assert.ok(body.missingOne.total > 0);
  assert.equal(body.complete.total, 0);
});
test('limits', async () => {
  const many = Array.from({ length: 5001 }, (_, i) => `card ${i}`);
  const tooMany = { status: 400, body: { error: 'too many cards' } };
  assert.deepEqual(await call('/api/owned/combos', { owned: many }), tooMany);
  assert.deepEqual(await call(`/api/cards/${ALTAR}/combos`, { owned: many }), tooMany);
  assert.deepEqual(await call('/api/cards/match', { text: many.join('\n') }), tooMany);
  assert.equal((await call('/api/cards/match', { text: 'Sol Ring\n'.repeat(6000) })).status, 200, 'repeats count once');
  assert.equal((await call('/api/cards/match', { text: 'x'.repeat(1100000) })).status, 413);
  assert.equal((await call('/api/cards/match', '{bad')).status, 400);
});
test('answers "loading" before the first update finishes', async () => {
  for (const path of ['/api/cards/suggest?q=as', `/api/cards/${ALTAR}`]) {
    assert.deepEqual(await callLoading(path), { status: 503, body: { error: 'loading' } });
  }
  assert.equal((await callLoading('/api/owned/combos', { owned: [] })).status, 503);
});
test('a malformed address gets a plain answer without server details', async () => {
  const base = `http://127.0.0.1:${servers[0].address().port}`;
  for (const path of ['/%E0%A4%A', '/api/cards/%E0%A4%A']) {
    const response = await fetch(base + path);
    const text = await response.text();
    assert.equal(response.status, 400);
    assert.doesNotMatch(text, /node_modules|\.js|\bat /);
  }
});
test('unknown addresses', async () => {
  assert.deepEqual(await call('/api/nope'), { status: 404, body: { error: 'not found' } });
  const page = await call('/card/abc');
  assert.equal(page.status, 200);
  assert.match(page.body, /app/);
});
