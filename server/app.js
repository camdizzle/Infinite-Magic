import { join } from 'node:path';
import express from 'express';
import { parseList } from './names.js';
import { parseView } from './view.js';

const MAX_CARDS = 5000;

const startedAt = new Date().toISOString();

export function createApp({ getStore, distDir }) {
  const app = express();
  app.disable('x-powered-by');
  const api = express.Router();
  api.use(express.json({ limit: '1mb' }));

  api.get('/status', (req, res) => {
    const store = getStore();
    // startedAt lets the deploy check see that the app has restarted.
    res.json({ ready: Boolean(store), updatedAt: store?.updatedAt() ?? null, startedAt });
  });

  api.use((req, res, next) => {
    req.store = getStore();
    if (req.store) next();
    else res.status(503).json({ error: 'loading' });
  });

  const view = (req, res, next) => {
    req.view = parseView(req.body);
    if (req.view.owned.length > MAX_CARDS) res.status(400).json({ error: 'too many cards' });
    else next();
  };
  const card = (req, res, next) => {
    req.card = req.store.card(req.params.id);
    if (req.card) next();
    else res.status(404).json({ error: 'card not found' });
  };

  api.get('/cards/suggest', (req, res) => {
    const text = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    res.json(text.length < 2 ? [] : req.store.suggest(text));
  });
  api.post('/cards/match', (req, res) => {
    if (typeof req.body?.text !== 'string') return res.status(400).json({ error: 'text is required' });
    const names = [...new Set(parseList(req.body.text))];
    if (names.length > MAX_CARDS) return res.status(400).json({ error: 'too many cards' });
    res.json(req.store.matchNames(names));
  });
  api.get('/cards/:id', card, (req, res) => res.json(req.card));
  api.post('/cards/:id/combos', card, view, (req, res) =>
    res.json(req.store.combos(req.card.oracleId, req.view)));
  api.post('/owned/combos', view, (req, res) => res.json(req.store.ownedCombos(req.view)));

  api.use((req, res) => res.status(404).json({ error: 'not found' }));
  api.use((error, req, res, next) => {
    const status = error.status ?? 500;
    // The message only: a request may contain someone's card list.
    if (status >= 500) console.error(`${req.method} ${req.path}: ${error.message}`);
    res.status(status).json({ error: status >= 500 ? 'server error' : 'bad request' });
  });

  app.use('/api', api);
  app.use(express.static(distDir));
  app.get('*', (req, res) => res.sendFile(join(distDir, 'index.html')));
  // Without this, Express answers a malformed address with a stack trace.
  app.use((error, req, res, next) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(`${req.method} ${req.path}: ${error.message}`);
    res.status(status).type('text').send(status >= 500 ? 'Something went wrong' : 'This address is not valid');
  });
  return app;
}
