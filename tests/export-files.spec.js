import fs from 'node:fs';
import { expect } from '@playwright/test';
import { board, choose, test, useVoice } from './directory.js';

const recording = 'tests/audio/spoken.wav';
const line = 'The cat sleeps all day long.';
const script = line + ' The dog runs home. A small bird sings a very long song.';

async function open(page, words = script) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(board());
  await page.waitForFunction(() => window.ready);
  await useVoice(page, '');
  await page.locator('#script').fill(words);
  await choose(page, 'Stickman');
}

async function showExport(page) {
  await page.locator('#make').click();
  await page.locator('#steps [data-step="export"]').click();
  await expect(page.locator('#export-info')).toBeVisible();
}

async function download(page, selector, extension, type) {
  const ready = page.waitForEvent('download');
  await page.locator(selector).click();
  const file = await ready;
  expect(file.suggestedFilename()).toBe('animationfarm-the-cat-sleeps-all.' + extension);
  expect(await page.evaluate(async (url) => (await fetch(url)).headers.get('content-type'), file.url())).toBe(type);
  return fs.readFileSync(await file.path());
}

test('voice-only WAV and separate captions follow the same recording, even with video captions off', async ({
  page,
}) => {
  await open(page);
  await page.locator('#ownfile').setInputFiles(recording);
  await expect(page.locator('#voice')).toHaveValue('own');
  await showExport(page);
  await page.locator('#captions').uncheck();
  await expect(page.locator('#narration')).toBeVisible();
  await expect(page.locator('#subtitles')).toBeEnabled();

  const wav = await download(page, '#narration', 'wav', 'audio/wav');
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
  expect(wav.toString('ascii', 8, 16)).toBe('WAVEfmt ');
  expect(wav.readUInt16LE(20)).toBe(1); // PCM
  expect(wav.readUInt16LE(22)).toBe(1); // mono
  expect(wav.readUInt32LE(24)).toBe(48000);
  expect(wav.readUInt16LE(34)).toBe(16);
  expect(wav.toString('ascii', 36, 40)).toBe('data');
  expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
  const seconds = (wav.length - 44) / (48000 * 2);
  expect(seconds).toBeGreaterThan(6);
  expect(seconds).toBeLessThan(6.5);

  // Three spoken stretches, separated by silence even though the reel plays music.
  const peak = (at) => {
    const start = Math.round(at * 48000);
    let loudest = 0;
    for (let i = start; i < start + 1920; i++) loudest = Math.max(loudest, Math.abs(wav.readInt16LE(44 + i * 2)));
    return loudest;
  };
  for (const at of [0.5, 2.7, 4.6]) expect(peak(at)).toBeGreaterThan(500);
  for (const at of [0, 2, 3.7, seconds - 0.1]) expect(peak(at)).toBeLessThan(10);

  const srt = await download(page, '#subtitles', 'srt', 'application/x-subrip');
  const cues = srt.toString('utf8').trim().replaceAll('\r', '').split('\n\n');
  expect(cues[0]).toMatch(/^1\n00:00:00,000 --> /);
  expect(cues.map((cue) => cue.split('\n').slice(2).join(' ')).join(' ')).toBe(script);
  const end = cues.at(-1).split('\n')[1].split(' --> ')[1];
  expect(end).toMatch(/^00:00:06,\d{3}$/);
  expect(Number(end.slice(6).replace(',', '.'))).toBeCloseTo(seconds, 2);
});

test('no voice offers captions without a silent WAV', async ({ page }) => {
  await open(page);
  await showExport(page);
  await expect(page.locator('#narration')).toBeHidden();
  await expect(page.locator('#subtitles')).toBeEnabled();
});

test('caption timing waits for the voice and both files become available together', async ({ page }) => {
  const ready = Promise.withResolvers();
  await page.route('**/local/status', (route) => route.fulfill({ json: { voices: [{ id: 'test', name: 'Test' }] } }));
  await page.route('**/local/voice', async (route) => {
    await ready.promise;
    await route.fulfill({ path: recording, contentType: 'audio/wav' });
  });
  await open(page, line);
  await useVoice(page, 'local/test');
  await showExport(page);
  await expect(page.locator('#subtitles')).toBeDisabled();
  await expect(page.locator('#narration')).toBeHidden();
  ready.resolve();
  await expect(page.locator('#narration')).toBeVisible();
  await expect(page.locator('#narration')).toBeEnabled();
  await expect(page.locator('#subtitles')).toBeEnabled();
  await expect(page.locator('#export-time')).toContainText('0:06');
});

test('saving captions and video does not cancel a requested voice file', async ({ page }) => {
  await open(page, line);
  await page.locator('#ownfile').setInputFiles(recording);
  await expect(page.locator('#voice')).toHaveValue('own');
  await showExport(page);
  await page.evaluate(() => {
    const render = OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering = async function () {
      if (this.destination.channelCount === 1) await new Promise((done) => (window.finishVoiceFile = done));
      return render.call(this);
    };
  });
  const file = (pattern) => page.waitForEvent('download', (event) => pattern.test(event.suggestedFilename()));
  const captions = file(/\.srt$/);
  const voice = file(/\.wav$/);
  const video = file(/\.(mp4|webm)$/);
  await page.locator('#narration').click();
  await page.waitForFunction(() => typeof window.finishVoiceFile === 'function');
  await page.locator('#subtitles').click();
  expect(await (await captions).failure()).toBeNull();
  await page.locator('#save').click();
  await page.evaluate(() => window.finishVoiceFile());
  expect(await (await voice).failure()).toBeNull();
  expect(await (await video).failure()).toBeNull();
});
