# Infinite combo finder: design

Status: draft, awaiting approval. Nothing is built yet.

## What it is

A web app for Magic: The Gathering players. You search for a card, pick it, and
see the infinite combos it is part of, with TCGplayer links to buy the cards.

It lives in this repository and shares nothing with Lotto Tracker.

**Open point:** Commander Spellbook already offers combo search by card. No
specific difference from it has been chosen, so this design is a simple,
focused version: one card in, infinite combos and buy links out.

## Goals

- Go from a card name to its infinite combos in one search.
- Make each combo understandable: cards, result, prerequisites, steps.
- Give every named card a TCGplayer link and a price.
- Work well on a phone.

## Not included

- Accounts, saved combos, collections or deck building.
- Combos that are not infinite.
- A "buy the whole combo" button. No documented TCGplayer link format for it
  was found.
- Finding new combos. The app shows only what the community has recorded.

It would be a failure if the app suggested its list was every combo that
exists, or sent someone to buy a card that is only available online.

## What you see

### Search

Suggestions appear after two letters. Picking one opens that card's page, which
has its own address, so it can be bookmarked or shared.

### Card page

```
[ Search for a card...                                   ]

[image]  Kiki-Jiki, Mirror Breaker
         1,005 recorded infinite combos
         Buy on TCGplayer, from $17.52

Colors [W][U][B][R][G]   Cards [Any|2|3|4+]   Format [Any v]

+------------------------------------------------------+
| [Kiki-Jiki]  +  [Zealous Conscripts]                 |
| Results: Infinite hasty creature tokens, ...         |
| > Prerequisites and steps                            |
| Buy: Kiki-Jiki $17.52 | Zealous Conscripts $X.XX     |
| View on Commander Spellbook                          |
+------------------------------------------------------+
                  [ Show 20 more ]

Combo data: Commander Spellbook. Card data and prices: Scryfall.
Unofficial fan content, not endorsed by Wizards of the Coast.
```

Prices above are examples.

### Rules

- **Order:** most popular first, 20 at a time, with the total always shown.
- **Colors:** picking colors shows combos that fit within them. Picking red and
  white includes red-only combos. No selection means any color.
- **Cards:** counts named cards. A combo may also need "any card like this".
- **Format:** Commander, Modern, Pioneer, Legacy, Vintage, Pauper or Standard.
- **Filters are part of the page address,** so a filtered view can be shared.
- **"Near-infinite" combos are included.** The source counts them as infinite.
  Each result keeps the source's wording, so they are visibly labeled.
- **Open-ended pieces,** such as "Persist Creature", link to a Scryfall list of
  cards that fit, instead of a buy link.
- **Prices** are for the cheapest paper printing found, labeled "from $X". The
  buy link goes to that printing. Prices can be up to a day old.
- **No price or product:** the link becomes a TCGplayer search for the name,
  with no price shown.

### When things go wrong

| Situation | What you see |
| --- | --- |
| Card has no infinite combos | "No recorded infinite combos for this card" |
| Filters hide everything | The same page with a "Clear filters" button |
| No card matches the search | "No cards found" |
| Combo source is down or busy | Older saved results if any, otherwise a retry button |
| Price source is down | Combos still show, with TCGplayer search links and no prices |

## Approaches considered

1. **A small server that asks the sources when needed and saves answers for a
   day. (Chosen.)** Always reasonably fresh, little to maintain. If a source is
   down, cards nobody has looked up recently will not load.
2. **Browser only, no server.** Cheapest to host, but a test request to the
   combo source returned no permission for other websites to call it, so
   browsers would block it.
3. **Download the whole combo database on a schedule.** Works through outages
   and allows any custom ranking, such as cheapest first. Needs storage, a
   scheduled job and our own search. Worth revisiting if the chosen twist needs
   it. The combo source publishes a bulk file for this purpose.

Approach 1 was proposed in conversation and approved with the overall design.

## How it is built

These are proposals, not decisions the owner has stated:

- Same tools as Lotto Tracker, so there is one thing to learn: React, Vite and
  Tailwind for the pages, Express on Node 18+ for the server.
- No database. Saved answers live in memory, with a size limit, and are lost on
  restart.
- Hosting is undecided. It can run anywhere that runs Node, including the Plesk
  setup used for Lotto Tracker.

### Server addresses

| Address | Returns |
| --- | --- |
| `GET /api/cards/suggest?q=` | Card names that match |
| `GET /api/cards/named?name=` | One card: ID, name, image, buy link, price |
| `GET /api/cards/:oracleId` | The same card details, by ID |
| `GET /api/cards/:oracleId/combos?colors=&cards=&format=&offset=` | Total and 20 combos, with buy links |

The server checks every input against allowed values before building a query.

### Outside sources

Checked with live requests on 2026-12-27.

**Commander Spellbook** (`backend.commanderspellbook.com/variants/`)

- Look up by `oracleid:<id>`, not name. IDs worked for all three double-faced
  cards tested.
- Query pieces that worked: `result:infinite`, `coloridentity<=RW`, `cards=2`,
  `cards>=4`, `legal:modern`, with `ordering=-popularity`, `limit`, `offset`
  and `count=true`.
- Its terms say the API is public and people are welcome to build on it. Its
  documentation asks for credit, a link back, a named User-Agent, a few calls
  per user action, and suggests staying under 80 requests a minute.

**Scryfall** (`api.scryfall.com`)

- `/cards/autocomplete` for suggestions, `/cards/named` to resolve a name.
- `/cards/search` for prices: `(oracleid:A or oracleid:B ...) game:paper
  prefer:usd-low`. Send at most 20 cards per request: 20 worked, 40 failed.
- Do not use `/cards/collection` for prices. It returned an online-only
  printing for Spike Feeder.
- Its TCGplayer links carry Scryfall's own affiliate code, so any commission
  goes to Scryfall. That is fine for this version.
- Its usage rules could not be read during research. **Confirm them before
  launch,** including request limits, price caching and image use.

Both sources: send `infinite-magic/<version>` as the User-Agent with no personal
details, limit the request rate, and wait when told to slow down.

## Testing

- Automated tests use saved sample responses, never the live sources.
- Cover: query building for each filter, input checks, double-faced cards,
  open-ended pieces, missing prices, more than 20 cards on a page, saved
  answers expiring, and each source being down.
- One browser test: search, pick a card, filter, load more, check a buy link.

## Known risks

- The app has little to set it apart from Commander Spellbook until a twist is
  chosen.
- It depends on two free services that can change or limit access.
- Popular cards have very long lists. Ashnod's Altar has 6,764 combos, so
  filters and popularity order matter.
