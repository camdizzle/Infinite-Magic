import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { oracleIdOf } from '../test/helpers.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

const ALTAR = `/card/${oracleIdOf("Ashnod's Altar")}`;
const HELIOD = `/card/${oracleIdOf('Heliod, Sun-Crowned')}`;

test.beforeEach(({ context }) =>
  // Card images live on another site; tests never leave this machine.
  context.route((url) => url.hostname !== 'localhost', (route) => route.abort()));

const combos = (page) => page.getByRole('article');

test('search with the keyboard, then see grouped combos', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('combobox', { name: 'Search for a card' });
  await search.fill('ash');
  await expect(page.getByRole('option', { name: "Ashnod's Altar" })).toBeVisible();
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: "Ashnod's Altar" })).toBeVisible();
  const groups = page.getByRole('heading', { level: 2 });
  await expect(groups.first()).toHaveText('Mana');
  await expect(groups.nth(1)).toHaveText('Creatures');
  await expect(page.getByText('can appear in more than one group')).toBeVisible();
  await expect(combos(page).first().getByRole('list', { name: 'Results' })).toContainText(/mana/);
  await expect(combos(page).first().getByRole('link', { name: /TCGplayer/ }).first())
    .toHaveAttribute('href', /^https:\/\/www\.tcgplayer\.com\//);
});

test('search says when nothing matches', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Search for a card' }).fill('zzzz');
  await expect(page.getByText('No cards found')).toBeVisible();
});

test('the footer shows which version is live', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('contentinfo')).toContainText(`Version ${version}`);
});

test('Enter waits for the results of what was typed', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('combobox', { name: 'Search for a card' });
  await search.fill('he');
  await expect(page.getByRole('option').first()).toBeVisible();
  await search.fill('ashnod');
  await search.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: "Ashnod's Altar" })).toBeVisible();
});

test('see all starts at the top of the group', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(ALTAR);
  const link = page.getByRole('link', { name: /^See all .*Creatures/ });
  const total = Number((await link.textContent()).match(/\d+/)[0]);
  await link.click();
  await expect(combos(page)).toHaveCount(Math.min(20, total));
  await expect(page.getByRole('heading', { level: 2, name: 'Creatures' })).toBeInViewport();
});

test('an unknown price is never shown as a number', async ({ page }) => {
  await page.route('**/combos', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const c of json.groups.flatMap((g) => g.combos)) { c.price = null; c.cards[0].price = null; }
    await route.fulfill({ response, json });
  });
  await page.goto(HELIOD);
  await expect(combos(page).first()).toContainText('Price incomplete');
  await expect(page.getByText('$0.00')).toHaveCount(0);
});

test('filters survive a reload', async ({ page }) => {
  await page.goto(ALTAR);
  await page.getByRole('radio', { name: '2', exact: true }).click();
  await expect(page).toHaveURL(/cards=2/);
  await page.reload();
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeChecked();
});

test('see all, then show more', async ({ page }) => {
  await page.goto(ALTAR);
  await page.getByRole('link', { name: /^See all .*Mana/ }).click();
  await expect(combos(page)).toHaveCount(20);
  await page.getByRole('button', { name: /^Show \d+ more$/ }).click();
  await expect.poll(() => combos(page).count()).toBeGreaterThan(20);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 2, name: 'Creatures' })).toBeVisible();
});

test('filters that hide everything can be cleared', async ({ page }) => {
  await page.goto(`${HELIOD}?format=standard`);
  await expect(page.getByText('No combos match these filters')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(combos(page).first()).toBeVisible();
  await expect(page).not.toHaveURL(/format/);
});

test('an edited address still shows combos', async ({ page }) => {
  await page.goto(`${ALTAR}?cards=99&colors=XYZ&sort=nope`);
  await expect(combos(page).first()).toBeVisible();
});

test('a card with no combos, and an unknown card', async ({ page }) => {
  await page.goto(`/card/${'Lim-Dul'}`);
  await expect(page.getByText('This card is not in our data')).toBeVisible();
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Search for a card' }).fill('lim-dul');
  await page.getByRole('option').first().click();
  await expect(page.getByText('No recorded infinite combos for this card')).toBeVisible();
});

test('steps and starting positions', async ({ page }) => {
  await page.goto(HELIOD);
  const combo = combos(page).first();
  await combo.getByText('Setup and steps').click();
  await expect(combo.getByRole('list', { name: 'Steps' }).getByRole('listitem').first()).toBeVisible();
});

test('a failed request offers a retry', async ({ page }) => {
  let fail = true;
  await page.route('**/combos', (route) => (fail ? route.abort() : route.continue()));
  await page.goto(ALTAR);
  await expect(page.getByText('Combos could not be loaded')).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(combos(page).first()).toBeVisible();
});

test('first start explains the wait', async ({ page }) => {
  await page.route('**/api/cards/**', (route) => route.fulfill({ status: 503, json: { error: 'loading' } }));
  await page.goto(ALTAR);
  await expect(page.getByText('Loading combo data, try again in a minute')).toBeVisible();
});

test('credits', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: 'Commander Spellbook' })).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Scryfall' })).toBeVisible();
  await expect(footer).toContainText('Unofficial fan content, not endorsed by Wizards of the Coast.');
  await expect(footer).toContainText('Updated');
});

test('fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of ['/', ALTAR]) {
    await page.goto(path);
    if (path !== '/') await expect(combos(page).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
});

test.describe('my cards', () => {
  const save = async (page, text) => {
    await page.goto('/my-cards');
    await page.getByRole('textbox', { name: 'Your cards, one per line' }).fill(text);
    await page.getByRole('button', { name: 'Save my cards' }).click();
  };

  test('saves a list, lists unknown names and marks owned cards', async ({ page }) => {
    await save(page, "1 Ashnod's Altar\nNot A Card");
    await expect(page.getByText('1 card saved')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Names not found' })).toHaveText('Not A Card');
    await page.goto(ALTAR);
    await expect(combos(page).first()).toContainText(/You own 1 of \d/);
    await page.getByRole('combobox', { name: 'Sort by' }).selectOption('Cheapest to finish');
    await expect(page).toHaveURL(/sort=finish/);
    expect(page.url()).not.toContain('owned');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('finish');
  });

  test('shows finished combos and those one card away', async ({ page }) => {
    await save(page, 'Heliod, Sun-Crowned\nSpike Feeder');
    const complete = page.getByRole('region', { name: 'You have every named card' });
    const missing = page.getByRole('region', { name: 'Missing one card' });
    await expect(complete.getByText('You own every named card').first()).toBeVisible();
    await expect(missing.getByText(/\$[\d.]+ to finish/).first()).toBeVisible();
  });

  test('flags open-ended cards', async ({ page }) => {
    await save(page, "Ashnod's Altar\nMikaeus, the Unhallowed");
    await expect(page.getByRole('region', { name: 'You have every named card' })
      .getByText('Also needs: Persist Creature').first()).toBeVisible();
  });

  test('see all stays in its section', async ({ page }) => {
    await save(page, "Ashnod's Altar\nNim Deathmantle\nZulaport Cutthroat\nPitiless Plunderer");
    const missing = page.getByRole('region', { name: 'Missing one card' });
    const total = await missing.getByRole('link', { name: /^See all/ }).first().textContent();
    await missing.getByRole('link', { name: /^See all/ }).first().click();
    await expect(page.getByRole('region', { name: 'You have every named card' })).toBeHidden();
    const expected = Math.min(20, Number(total.match(/\d+/)[0]));
    await expect(combos(page)).toHaveCount(expected);
  });

  test('clearing the list removes it everywhere', async ({ page }) => {
    await save(page, "Ashnod's Altar");
    await page.getByRole('button', { name: 'Clear list' }).click();
    await expect(page.getByText('1 card saved')).toBeHidden();
    await page.goto(ALTAR);
    await expect(combos(page).first()).toBeVisible();
    await expect(page.getByText(/You own/)).toHaveCount(0);
    await expect(page.getByRole('option', { name: 'Cheapest to finish' })).toHaveCount(0);
  });

  test('the list cannot be cleared while a save is running', async ({ page }) => {
    await save(page, "Ashnod's Altar");
    const clear = page.getByRole('button', { name: 'Clear list' });
    await expect(clear).toBeEnabled();
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/match', async (route) => { await held; await route.continue(); });
    await page.getByRole('button', { name: 'Save my cards' }).click();
    await expect(clear).toBeDisabled();
    release();
    await expect(clear).toBeEnabled();
  });

  test('a list with no known names keeps the saved one', async ({ page }) => {
    await save(page, "Ashnod's Altar");
    await expect(page.getByText('1 card saved')).toBeVisible();
    await save(page, 'Not A Card');
    await expect(page.getByText('None of these names were found')).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 card saved')).toBeVisible();
  });

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await save(page, 'Heliod, Sun-Crowned\nSpike Feeder');
    await expect(combos(page).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
