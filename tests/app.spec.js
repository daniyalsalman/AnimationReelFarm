import fs from 'node:fs';
import { expect } from '@playwright/test';
import { board, choose, idea, openOptions, outsideOf, test, useVoice } from './directory.js';

const SHORT = 'Coffee has a fake key. It jams the lock.';

test('layout: nothing is wider than the screen and nothing breaks', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(board());
  await useVoice(page, '');
  await idea(page).fill(SHORT);
  await page.getByRole('button', { name: 'Create video' }).click();
  await expect(page.getByRole('button', { name: 'Save video' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('layout: the arrow of every menu has room on its right and never covers the words', async ({ page }) => {
  await page.goto(board());
  await openOptions(page);
  for (const menu of ['#voice', '#music']) {
    const style = await page.locator(menu).evaluate((el) => {
      const { appearance, backgroundImage, backgroundPositionX, paddingRight } = getComputedStyle(el);
      return { appearance, backgroundImage, backgroundPositionX, paddingRight: parseFloat(paddingRight) };
    });
    expect(['none', 'base-select'], menu).toContain(style.appearance); // the browser's own arrow sits against the edge
    expect(style.backgroundImage, menu).toContain('svg');
    expect(style.backgroundPositionX, menu).toContain('16px');
    expect(style.paddingRight, menu).toBeGreaterThanOrEqual(42);
  }
});

test('layout: the voice menu opens upwards in our own style, inside the screen', async ({ page }) => {
  await page.goto(board());
  const menu = page.locator('#voice');
  await expect(menu.locator('option')).toHaveCount(5);
  await openOptions(page);
  await menu.selectOption('');
  const closed = await menu.boundingBox();
  await menu.click();
  const list = await menu.evaluate((el) => {
    const { backgroundColor, borderRadius } = getComputedStyle(el, '::picker(select)');
    const rows = [...el.options].map((o) => o.getBoundingClientRect());
    return {
      backgroundColor,
      borderRadius,
      left: Math.min(...rows.map((r) => r.left)),
      right: Math.max(...rows.map((r) => r.right)),
      top: rows[0].top,
      bottom: rows.at(-1).bottom,
      heights: rows.map((r) => r.height),
      width: innerWidth,
    };
  });
  expect(list.bottom, 'the list ends above the button').toBeLessThanOrEqual(closed.y);
  expect(list.top).toBeGreaterThanOrEqual(0);
  expect(list.left).toBeGreaterThanOrEqual(0);
  expect(list.right, 'the list is not wider than the button').toBeLessThanOrEqual(closed.x + closed.width);
  expect(list.right).toBeLessThanOrEqual(list.width);
  expect(Math.min(...list.heights), 'every row is easy to hit').toBeGreaterThanOrEqual(40);
  expect(list.backgroundColor).toBe('rgb(255, 255, 255)');
  expect(list.borderRadius).toBe('18px');

  await menu.locator('option', { hasText: 'Fenrir' }).click();
  await expect(menu).toHaveValue('builtin/am_fenrir');
  expect((await menu.boundingBox()).width, 'the button keeps its width').toBeCloseTo(closed.width, 0);
});

test('layout: choosing a voice never squeezes the button or moves the link beside the menu', async ({ page }) => {
  await page.goto(board());
  const menu = page.locator('#voice');
  await expect(menu.locator('option')).toHaveCount(5);
  await openOptions(page);
  for (const width of [390, 768, 900, 1024, 1180, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    const seen = [];
    for (const voice of ['', 'builtin/af_bella', 'builtin/bf_emma']) {
      await menu.selectOption(voice);
      const button = await page.locator('#make').boundingBox();
      const link = await page.locator('#morevoices').boundingBox();
      seen.push({ width: button.width, height: button.height, link: link.x });
    }
    expect(seen[0].height, `one line at ${width}`).toBeLessThan(70);
    expect(seen[1], `Bella at ${width}`).toEqual(seen[0]);
    expect(seen[2], `Emma at ${width}`).toEqual(seen[0]);
  }
});

test('the voice menu works from the keyboard', async ({ page }) => {
  await page.goto(board());
  const menu = page.locator('#voice');
  await expect(menu.locator('option')).toHaveCount(5);
  await openOptions(page);
  await menu.selectOption('');
  await menu.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveValue('builtin/af_bella');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveValue('builtin/af_bella');
  await expect(menu).toBeFocused();
});

test('the footer leads to ImagineArt on GitHub', async ({ page }) => {
  await page.goto(board());
  const link = page.locator('footer').getByRole('link', { name: 'ImagineArt' });
  await expect(link).toHaveAttribute('href', 'https://github.com/imagine-art');
});

test('only the profile of the creator comes from another site while making a reel', async ({ page, baseURL }) => {
  const outside = outsideOf(page, baseURL);
  await page.goto(board());
  await useVoice(page, '');
  await idea(page).fill(SHORT);
  await page.getByRole('button', { name: 'Create video' }).click();
  await expect(page.getByRole('button', { name: 'Save video' })).toBeVisible();
  expect(outside).toEqual([]);
});

test('text from a script is never run as HTML', async ({ page }) => {
  await page.goto(board());
  await useVoice(page, '');
  await idea(page).fill('<img src=x onerror=alert(1)> Buy now.');
  await page.getByRole('button', { name: 'Create video' }).click();
  await expect(page.getByRole('button', { name: 'Save video' })).toBeVisible();
  await expect(page.locator('#scenes img')).toHaveCount(0);
});

test('all seven looks can be picked', async ({ page }) => {
  await page.goto(board());
  await useVoice(page, '');
  await idea(page).fill(SHORT);
  await page.getByRole('button', { name: 'Create video' }).click();
  for (const look of ['Claymation', 'Paper cutouts', 'Cartoons', 'Stickman', 'Chalkboard', 'Pixel art', 'Toy worlds']) {
    await page.locator('#swap').getByRole('button', { name: look }).click();
    await expect(page.locator('#swap').getByRole('button', { name: look })).toHaveAttribute('aria-pressed', 'true');
  }
});

test('Save video downloads a real MP4', async ({ page }) => {
  await page.goto(board());
  await useVoice(page, '');
  await idea(page).fill(SHORT);
  await choose(page, 'Stickman');
  await page.getByRole('button', { name: 'Create video' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save video' }).click();
  expect((await download).suggestedFilename()).toBe('animationreelfarm-coffee-has-a-fake.mp4');
  const file = await (await download).path();
  const bytes = fs.readFileSync(file);
  expect(bytes.subarray(4, 8).toString()).toBe('ftyp');
  expect(bytes.length).toBeGreaterThan(200_000);
  const peak = await page.evaluate(async (data) => {
    const file = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const sound = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(file.buffer);
    let top = 0;
    for (const c of [0, 1]) for (const v of sound.getChannelData(c)) top = Math.max(top, Math.abs(v));
    return 20 * Math.log10(top);
  }, bytes.toString('base64'));
  expect(peak, 'no peak over -1 dB, measured in the saved file').toBeLessThanOrEqual(-1);
  expect(peak).toBeGreaterThan(-12);
});
