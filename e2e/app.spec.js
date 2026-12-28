import { test, expect } from '@playwright/test';
import { oracleIdOf } from '../test/helpers.js';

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
