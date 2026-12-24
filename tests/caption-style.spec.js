// The four caption menus: in the player, in the cover, in the saved video and in a link.
import fs from 'node:fs';
import { expect, test as plain } from '@playwright/test';
import { createServer } from 'vite';
import { board, choose, idea, test, useVoice, watch } from './directory.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const menu = (page, name) => page.getByRole('combobox', { name, exact: true });
const frame = (page) => page.locator('#reel').evaluate((canvas) => canvas.toDataURL());
const values = (page) => page.locator('#caption-style select').evaluateAll((all) => all.map((el) => el.value));

async function openExport(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(board('Paper'));
  await page.waitForFunction(() => window.ready);
  await useVoice(page, '');
  await idea(page).fill('Coffee wakes you up. The cat stays asleep.');
  await choose(page, 'Stickman');
  await button(page, 'Create video').click();
  await expect(button(page, 'Save video')).toBeVisible();
  await page.locator('[data-step="export"]').click();
  await page.getByRole('slider', { name: 'Reel position' }).press('PageUp');
  await expect(page.locator('#cover')).toBeEnabled();
}

test('each menu changes the paused frame at once, and turning captions off hides the menus', async ({ page }) => {
  const issues = watch(page);
  await openExport(page);
  const seen = [await frame(page)];
  for (const [name, choice] of [
    ['Position', 'Bottom'],
    ['Size', 'Large'],
    ['Spoken word', 'Blue'],
    ['Background', 'Dark box'],
  ]) {
    await menu(page, name).selectOption(choice);
    await expect(page.locator('#cover')).toBeEnabled();
    seen.push(await frame(page));
  }
  expect(new Set(seen).size).toBe(5);
  await page.locator('#captions').uncheck();
  await expect(menu(page, 'Position')).toBeHidden();
  await page.locator('#captions').check();
  await expect(page.locator('#cover')).toBeEnabled();
  expect(await frame(page)).toBe(seen.at(-1)); // the choices are still there
  const downloading = page.waitForEvent('download');
  await page.locator('#cover').click();
  const cover = fs.readFileSync(await (await downloading).path());
  expect(cover.toString('base64') === seen.at(-1).split(',')[1]).toBe(true);
  expect(issues).toEqual([]);
});

test('a link shows the same captions, and one without choices follows the look', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openExport(page);
  const copyLink = async () => {
    await button(page, 'Copy a link to this reel').click();
    await expect(button(page, 'Link copied')).toBeVisible();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const before = await copyLink();
  await menu(page, 'Position').selectOption('Bottom');
  await menu(page, 'Background').selectOption('Light box');
  await expect(button(page, 'Copy a link to this reel')).toBeVisible();
  const after = await copyLink();
  for (const [link, expected] of [
    [after, ['bottom', 'normal', 'style', 'light']],
    [before, ['top', 'normal', 'style', 'none']],
  ]) {
    const friend = await context.newPage();
    await friend.goto(link);
    await expect(button(friend, 'Make your own')).toBeVisible();
    expect(await values(friend)).toEqual(expected);
    await friend.close();
  }
});

// ---------- the drawing, without the page around it ----------
plain.describe('drawing', () => {
  let server;
  plain.beforeAll(async () => {
    server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
    await server.listen();
  });
  plain.afterAll(async () => server?.close());

  plain('captions stay in their part of the frame in every look, clear of the closing credit', async ({ page }) => {
    await page.goto(server.resolvedUrls.local[0] + 'looks-sheet.html');
    const rows = await page.evaluate(async () => {
      const { makeBoard, prepare, drawFrame, drawFilm } = await import('/src/conductor.js');
      const LOOKS = ['stickman', 'chalk', 'pixel', 'cartoon', 'paper', 'toy', 'clay'];
      const { board } = makeBoard('Internationally acknowledged characteristics misunderstanding responsibilities.');
      await Promise.all(
        ['90px "Patrick Hand"', '800 90px Gabarito', '70px Silkscreen'].map((f) => document.fonts.load(f)),
      );
      await prepare(board, LOOKS);
      const ctx = new OffscreenCanvas(1080, 1920).getContext('2d', { willReadFrequently: true });
      const still = new OffscreenCanvas(1080, 1920);
      still.getContext('2d').fillRect(0, 0, 1080, 1920);
      const film = { shots: [{ start: 0 }], frame: () => still };
      const t = board.duration - 0.6;
      const draw = async (look, options) => {
        ctx.clearRect(0, 0, 1080, 1920);
        if (look === 'film') await drawFilm(ctx, board, film, t, options);
        else drawFrame(ctx, board, look, t, options);
        return new Uint32Array(ctx.getImageData(0, 0, 1080, 1920).data.buffer);
      };
      // The edges of everything that differs between two frames.
      const edges = (a, b) => {
        const box = { left: 1080, right: 0, top: 1920, bottom: 0 };
        for (let i = 0; i < a.length; i++) {
          if (a[i] === b[i]) continue;
          const [x, y] = [i % 1080, Math.floor(i / 1080)];
          box.left = Math.min(box.left, x);
          box.right = Math.max(box.right, x);
          box.top = Math.min(box.top, y);
          box.bottom = Math.max(box.bottom, y);
        }
        return box;
      };
      const out = [];
      for (const look of [...LOOKS, 'film']) {
        const clean = await draw(look, { captions: false });
        for (const position of ['top', 'bottom']) {
          const captions = { position, size: 'large', colour: 'pink', background: 'dark' };
          const words = await draw(look, { captions });
          const words2 = await draw(look, { captions, endLine: true });
          out.push({ look, position, words: edges(clean, words), credit: edges(words, words2) });
        }
      }
      return out;
    });
    expect(rows).toHaveLength(16);
    for (const { look, position, words, credit } of rows) {
      const name = `${look} at the ${position}`;
      expect(words.left, name).toBeGreaterThanOrEqual(60);
      expect(words.right, name).toBeLessThanOrEqual(1020);
      if (position === 'top') {
        expect(words.top, name).toBeGreaterThan(200);
        expect(words.bottom, name).toBeLessThan(600);
        expect(credit.top, name).toBeGreaterThan(words.bottom);
      } else {
        expect(words.top, name).toBeGreaterThan(1430); // the ground that the characters stand on
        expect(words.bottom, name).toBeLessThan(1800);
        expect(credit.bottom, name).toBeLessThan(words.top);
      }
    }
  });

  plain('the saved video gets the captions that were chosen', async ({ page }) => {
    await page.route('**/captions.html', (r) => r.fulfill({ contentType: 'text/html', body: '' }));
    await page.route('**/src/modules/save/index.js*', (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body: 'export const saveVideo = ({ drawFrame }) => { window.drawSaved = drawFrame; return { blob: null }; }',
      }),
    );
    await page.goto(server.resolvedUrls.local[0] + 'captions.html');
    const same = await page.evaluate(async () => {
      const { makeBoard, saveReel, drawFrame } = await import('/src/conductor.js');
      const { board } = makeBoard('Coffee wakes you up.');
      const captions = { position: 'bottom', size: 'small', colour: 'green', background: 'light' };
      await saveReel({ board, look: 'stickman', mood: 'none', captions });
      const pixels = async (draw) => {
        const ctx = new OffscreenCanvas(1080, 1920).getContext('2d', { willReadFrequently: true });
        await draw(ctx);
        return new Uint32Array(ctx.getImageData(0, 0, 1080, 1920).data.buffer);
      };
      const saved = await pixels((ctx) => window.drawSaved(ctx, 1));
      const player = await pixels((ctx) => drawFrame(ctx, board, 'stickman', 1, { captions }));
      const usual = await pixels((ctx) => drawFrame(ctx, board, 'stickman', 1));
      return [saved.every((p, i) => p === player[i]), saved.every((p, i) => p === usual[i])];
    });
    expect(same).toEqual([true, false]);
  });
});
