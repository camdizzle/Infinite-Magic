# Infinite Magic

Search for a Magic: The Gathering card and see the infinite combos it is part
of, grouped by what they produce, with prices and TCGplayer links. Paste the
cards you own to see what you can already build and what is one card away.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run build
npm start
```

Open http://localhost:3002. The first start downloads the combo and price data,
which takes under a minute on a fast connection. Until then the pages say the
data is loading.

| Command | What it does |
| --- | --- |
| `npm run dev` | Server on 3002 and live-reloading pages on http://localhost:5290 |
| `npm run sync` | Updates the data once, without starting the server |
| `npm test` | Server and logic tests, using saved samples |
| `npm run e2e` | Browser tests; needs `npx playwright install chromium` once |

| Setting | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3002` | Port to listen on |
| `DATA_DIR` | `data` | Where the database is kept |

Behind a proxy, also set `NODE_USE_ENV_PROXY=1`.

## Hosting

It needs a server that stays running, about 700 MB of free disk and 512 MB of
memory. The database is about 300 MB, and each daily update builds a new copy
before replacing the old one. Run a single copy of the app per data folder.
Static-only hosting will not work.
The app pauses for about two seconds when it loads new data, once a day.

If an update fails, the previous data stays in use and it tries again in an hour.

## Before launch

- Confirm Scryfall's usage rules and image policy at https://scryfall.com/docs/api.
  They could not be read while this was being built.

## Credits

Combo data comes from [Commander Spellbook](https://commanderspellbook.com).
Card data, images and prices come from [Scryfall](https://scryfall.com).
Unofficial fan content, not endorsed by Wizards of the Coast.
