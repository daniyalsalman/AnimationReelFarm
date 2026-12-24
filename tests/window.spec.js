// The window that a card opens: the real profile or video, and what to do with it.
import { expect } from '@playwright/test';
import { addressOf, copies, open, test, watch } from './directory.js';

const dialog = (page) => page.locator('#window');
const link = (page, name) => dialog(page).getByRole('link', { name });
const card = (page, name) => page.locator('.card', { hasText: name }).first();

test('a press anywhere on a card opens our own window, and the page behind it stays', async ({ page }) => {
  const issues = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/browse.html?show=creators');
  const address = page.url();
  // In the middle of what Instagram shows, where a press used to lead to their site.
  await card(page, 'Clayrified').click({ position: { x: 90, y: 160 } });
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Clayrified');
  await expect(dialog(page).locator('.facts')).toContainText('@clayrified_ · Claymation');
  await expect(dialog(page).locator('iframe')).toHaveAttribute('src', 'https://www.instagram.com/clayrified_/embed/');
  expect(page.url()).toBe(address);
  expect(page.context().pages()).toHaveLength(1);
  // Their own page is one button, and it opens beside ours.
  await expect(link(page, 'See profile')).toHaveAttribute('href', 'https://www.instagram.com/clayrified_/');
  await expect(link(page, 'See profile')).toHaveAttribute('target', '_blank');
  await expect(link(page, 'See profile')).toHaveAttribute('rel', 'noopener');

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(dialog(page).locator('iframe')).toHaveCount(0); // a video that plays stops
  await expect(card(page, 'Clayrified').locator('a')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await link(page, 'Create a video like this').click();
  await page.waitForURL('**/editor.html?creator=*');
  await page.waitForFunction(() => window.ready);
  await copies(page, 'Clayrified');
  await expect(page.locator('h1')).toHaveText('Copy Clayrified’s style');
  expect(issues).toEqual([]);
});

test('the best videos play in the window, and Save keeps the creator', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, addressOf('Clayrified'));
  await page.locator('#videos .card').first().click();
  await expect(dialog(page).locator('iframe')).toHaveAttribute('src', /instagram\.com\/p\/[\w-]+\/embed\/$/);
  await expect(link(page, 'Watch on Instagram')).toHaveAttribute('href', /^https:\/\/www\.instagram\.com\//);
  const plays = dialog(page).locator('.plays button');
  await expect(plays).toHaveCount(4);
  const first = await dialog(page).locator('iframe').getAttribute('src');
  await plays.nth(1).click();
  await expect(plays.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog(page).locator('iframe')).toHaveCount(1);
  await expect(dialog(page).locator('iframe')).not.toHaveAttribute('src', first);
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#saved-count')).toHaveText('1');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toBeHidden();
});

test('a style that is only files for now offers its files first', async ({ page }) => {
  await open(page, `/browse.html?show=results&find=${encodeURIComponent('Hidden Order')}`);
  await card(page, 'Hidden Order').click();
  await expect(link(page, 'Create a video like this')).toBeHidden();
  await link(page, 'Everything to make it').click();
  await page.waitForURL('**/creator.html?id=*');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hidden Order');
});

test('a new tab gets the whole page instead of the window', async ({ page, context }) => {
  await open(page, '/browse.html?show=creators');
  const opened = context.waitForEvent('page');
  await card(page, 'Clayrified').click({ modifiers: ['ControlOrMeta'] });
  await (await opened).waitForURL('**/creator.html?id=*');
  await expect(dialog(page)).toBeHidden();
});

test('layout: the window fits every screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/browse.html?show=creators');
  await card(page, 'Clayrified').click();
  await expect(dialog(page).locator('.plays button').first()).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    const { left, right, top, bottom, over } = await dialog(page).evaluate((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { left, right, top, bottom, over: el.scrollWidth - el.clientWidth };
    });
    expect(left, `left at ${width}`).toBeGreaterThanOrEqual(0);
    expect(right, `right at ${width}`).toBeLessThanOrEqual(width);
    expect(top, `top at ${width}`).toBeGreaterThanOrEqual(0);
    expect(bottom, `bottom at ${width}`).toBeLessThanOrEqual(840);
    expect(over, `sideways at ${width}`).toBeLessThanOrEqual(0);
  }
});

// ---------- the picture beside a name ----------
const instagramOf = (handle) => `https://www.instagram.com/${handle}/embed/`;

test('a creator in a list has their own profile picture, and never a picture of ours', async ({ page }) => {
  await open(page, '/');
  await page.locator('#pick').click();
  const row = page.getByRole('option', { name: 'Clayrified' });
  await expect(row.locator('.face iframe')).toHaveAttribute('src', instagramOf('clayrified_'));
  await expect(page.getByRole('group', { name: 'Creators' }).locator('.thumb')).toHaveCount(0);
  await row.click();
  await expect(page.locator('#pick .face iframe')).toHaveAttribute('src', instagramOf('clayrified_'));
  await expect(page.locator('#pick .thumb')).toHaveCount(0);

  await page.getByRole('combobox').fill('clayrified');
  const found = page.locator('#found').getByRole('option', { name: 'Clayrified' });
  await expect(found.locator('.face iframe')).toHaveAttribute('src', instagramOf('clayrified_'));
});

test('on the board a creator is shown by their profile alone', async ({ page }) => {
  await open(page, '/editor.html');
  const cards = page.locator('#picker .real');
  await expect(cards.first().locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.instagram\.com\//);
  await expect(cards.locator('.thumb')).toHaveCount(0);
  await cards.filter({ hasText: 'Clayrified' }).getByRole('option').click();
  await copies(page, 'Clayrified');
  await expect(page.locator('#chosen .thumb')).toHaveCount(0);
});
