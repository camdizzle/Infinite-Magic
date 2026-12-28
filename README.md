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

GitHub runs both sets of tests on every pull request, and checks that `dist`
matches the source.

## Hosting

It needs a server that stays running, about 700 MB of free disk and 512 MB of
memory. The database is about 300 MB, and each daily update builds a new copy
before replacing the old one. Several copies of the app can share a data
folder; only one updates it at a time.
Static-only hosting will not work.
The app pauses for about two seconds when it loads new data, once a day.

If an update fails, the previous data stays in use and it tries again in an hour.

### Plesk

The built pages in `dist` are part of the repository, so Plesk never has to build
them. After changing anything in `client`, run `npm run build` and commit `dist`.

1. Create a subdomain for the app.
2. On its **Git** page, add this repository and deploy the `main` branch to the
   subdomain's folder.
3. On its **Node.js** page, set:
   - Node.js version: 22.13 or newer
   - Application mode: production
   - Application root: the folder from step 2
   - Document root: the `dist` folder inside the application root. Never use the
     application root itself, which would let visitors download the database.
   - Application startup file: `passenger.cjs`
4. Click **NPM install**, then **Restart App**.
5. Open the site. It says the data is loading for the first minute or so.

After each merge to `main`, GitHub runs the tests and then tells Plesk to pull and
publish. This needs the Git deploy mode set to **Automatic**, with an additional
deploy action that runs `npm install --omit=dev` and touches `tmp/restart.txt`. If
the repository is added to Plesk again, its webhook link changes: update the
`PLESK_DEPLOY_URL` secret in GitHub. Keep that link private.

To update by hand: pull in **Git**, click **NPM install**, then **Restart App**.

Plesk may stop the app when nobody is using it. The next visitor then waits a few
seconds, and the data is updated when the app starts again.

## Before launch

- Confirm Scryfall's usage rules and image policy at https://scryfall.com/docs/api.
  They could not be read while this was being built.

## Credits

Combo data comes from [Commander Spellbook](https://commanderspellbook.com).
Card data, images and prices come from [Scryfall](https://scryfall.com).
Unofficial fan content, not endorsed by Wizards of the Coast.
