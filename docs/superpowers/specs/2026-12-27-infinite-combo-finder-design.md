# Infinite combo finder: design

Status: approved with changes on 2026-12-27. The changes are included below.

**What changed:** combos are grouped by what they produce; combos can be sorted
by price; you can enter the cards you own; the app keeps its own daily copy of
the combo data, because sorting by price and matching owned cards need it.

## What it is

A web app for Magic: The Gathering players. You search for a card, pick it, and
see the infinite combos it is part of, grouped by what they produce, with
TCGplayer links to buy the cards.

**What sets it apart from Commander Spellbook:** it leads with what a combo
gives you and what it would cost you to finish, given the cards you own.

It lives in this repository and shares nothing with Lotto Tracker.

## Goals

- Go from a card name to its infinite combos, sorted into clear groups.
- Show the cheapest combos, and the cheapest to finish from owned cards.
- Make each combo understandable: cards, result, prerequisites, steps.
- Give every named card a TCGplayer link, and a price when there is one.
- Work well on a phone.

## Not included

- Accounts, or saving anything about a person on the server.
- Deck building, or importing from other sites.
- Combos that are not infinite, or finding new combos.
- A "buy the whole combo" button. No documented TCGplayer link format was found.

It would be a failure if the app suggested its list was every combo that
exists, or sent someone to buy a card that is only available online.

## What you see

### Card page

```
[ Search for a card...                    ]   My cards (212)

[image]  Kiki-Jiki, Mirror Breaker
         981 recorded infinite combos      Buy on TCGplayer, from $17.52

Colors [W][U][B][R][G]  Cards [Any|2|3|4+]  Format [Any v]
Sort [Most popular | Cheapest | Cheapest to finish]

MANA  195 combos                                        See all >
+--------------------------------------------------------------+
| [Kiki-Jiki]  +  [Card B]  +  [any Persist Creature]          |
| Results: Infinite colored mana, Infinite creature tokens     |
| Total from $23.10. You own 1 of 2, $5.58 to finish           |
| > Prerequisites and steps                                    |
| Buy: Kiki-Jiki $17.52 | Card B $5.58                         |
| View on Commander Spellbook                                  |
+--------------------------------------------------------------+
CREATURES  584 combos                                   See all >
COUNTERS   94 combos                                    See all >
...
Combo data: Commander Spellbook. Card data and prices: Scryfall.
Updated 27 Dec 2026. Unofficial fan content, not endorsed by
Wizards of the Coast.
```

Counts and prices are examples. Each group shows its top 3 combos. "See all"
opens that group alone, 20 at a time.

### Groups

In this order. Groups with no combos are hidden.

1. Mana
2. Creatures (tokens, copies, untapping, blinking, huge creatures)
3. Counters
4. Damage and life loss
5. Life gain
6. Cards and mill (draw, discard, mill, scry)
7. Extra turns and combats
8. Artifacts and tokens
9. Casting and storm
10. Triggers (enter, leave, death, sacrifice, landfall)
11. Everything else

- **A combo appears in every group it fits.** About half fit more than one, so
  group counts add up to more than the card's total. The page says so.
- **Side effects do not count.** Nearly any creature loop produces "infinite
  creature enters" triggers. The source marks these as minor, and a combo is
  grouped by them only when it has no main result.

### My cards page

Paste a list, one card per line. `Sol Ring`, `1 Sol Ring`, `1x Sol Ring` and
`1 Sol Ring (C21) 263` all work. Names it cannot match are listed back.

- The list is saved in that browser only. The server uses it to answer a
  request and does not store it.
- The limit is 5,000 different cards. Owning a card counts as owning enough
  copies.
- The page shows combos you have every named card for, then combos missing
  exactly one, cheapest to finish first, using the same groups and filters.

### Rules

- **Sort:** most popular first by default. "Cheapest" uses the total price.
  "Cheapest to finish" appears once a list is entered and counts only cards you
  do not own.
- **Colors:** shows combos that fit within the chosen colors, so red and white
  includes red-only. No selection means any.
- **Cards:** counts named cards, not open-ended pieces.
- **Format:** Commander, Modern, Pioneer, Legacy, Vintage, Pauper or Standard.
- **Filters, sort and group are part of the page address,** so a view can be
  shared. The owned list is never in the address.
- **"Near-infinite" combos are included** and keep the source's wording.
- **Open-ended pieces,** such as "Persist Creature", link to a Scryfall list.
  They are never counted as owned, and their cost is not in the total.
- **Prices** use the cheapest paper printing sold on TCGplayer, multiplied by
  the copies needed, and labeled "from". They can be about a day old.
- **Missing prices:** the card links to a TCGplayer search. A combo whose cost
  is unknown sorts last under price sorts and says "price incomplete".

### When things go wrong

| Situation | What you see |
| --- | --- |
| Card has no infinite combos | "No recorded infinite combos for this card" |
| Filters hide everything | The same page with a "Clear filters" button |
| No card matches the search | "No cards found" |
| Daily update fails | Yesterday's data, with its date in the footer |
| First start, data still loading | "Loading combo data, try again in a minute" |

## Approaches considered

1. **Ask the sources when needed.** Chosen in the first draft. Dropped: it
   cannot sort thousands of combos by cost to finish without many requests.
2. **Browser only.** Ruled out: the combo source did not permit calls from other
   websites in testing.
3. **Keep a daily copy. (Chosen.)** Fast, works through outages, and allows
   price and ownership sorting. It is what the combo source asks for when an
   app needs the whole set. It costs disk space and a daily job.

## How it is built

These are proposals, not decisions the owner has stated:

- React, Vite and Tailwind for the pages; Express for the server, like Lotto
  Tracker.
- Data in one SQLite file, using the version built into Node, so nothing has to
  be compiled. **This needs Node 22.13 or newer.**
- Hosting is undecided. It needs a server that stays running, about 500 MB of
  free disk and 512 MB of memory. Static-only hosting will not work.

### Daily update

A separate process downloads both files, builds a new database next to the old
one, checks it, then swaps it in. If any step fails the old one stays.

Measured on 2026-12-27 for the combo part: 36 MB download, 830 MB unpacked,
130,850 usable combos, 9 seconds, 133 MB of memory, 146 MB database. The
busiest card's price lookup took 27 ms. The file must be read as a stream,
since it is too large to load as one piece of text.

### Outside sources

- **Combos:** `https://json.commanderspellbook.com/variants.json.gz`. Keep only
  status `OK`, not spoilers, with at least one result containing "infinit".
  Commander Spellbook's terms welcome building on its data feed, and its
  documentation asks for credit and a link back.
- **Cards and prices:** Scryfall's `default_cards` file, 56 MB, one card per
  line. Its address is in `jsonl_download_uri` at
  `https://api.scryfall.com/bulk-data/default-cards`.
- **Scryfall's usage rules could not be read during research. Confirm them
  before launch,** especially image use.
- Buy links go straight to TCGplayer, with no affiliate code. One could be added
  later.
- Requests identify as `infinite-magic/<version>` with no personal details.

## Known risks

- Grouping relies on the source's result names. New names it does not recognize
  land in "Everything else" until the rules are updated.
- It depends on two free services that can change their files.
- Prices are estimates and exclude shipping, which matters for cheap cards.
