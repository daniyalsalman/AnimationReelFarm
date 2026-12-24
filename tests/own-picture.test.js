// The person's own picture: where it is on its canvas, how large it is kept, and which logos are pale. No browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addOwnPicture, fit, isOwnName, measure } from '../src/modules/pictures/own.js';

const CLEAR = [0, 0, 0, 0];
const WHITE = [255, 255, 255, 255];
const NAVY = [20, 30, 80, 255];
// colourAt(x, y) answers [red, green, blue, alpha]
function image(width, height, colourAt) {
  const pixels = Array.from({ length: width * height }, (_, i) => colourAt(i % width, Math.floor(i / width)));
  return { width, height, data: Uint8ClampedArray.from(pixels.flat()) };
}
const inside = (x, y) => x >= 3 && x < 8 && y >= 2 && y < 4;

test('the empty edges around a logo are left out', () => {
  const { box } = measure(image(12, 9, (x, y) => (inside(x, y) ? NAVY : CLEAR)));
  assert.deepEqual(box, { x: 3, y: 2, width: 5, height: 2 });
});

test('dust that nobody can see does not count, and one clear pixel in a corner does', () => {
  const dust = (x, y) => (inside(x, y) ? NAVY : [0, 0, 0, 7]);
  assert.deepEqual(measure(image(12, 9, dust)).box, { x: 3, y: 2, width: 5, height: 2 });
  const corner = (x, y) => (x === 11 && y === 8 ? NAVY : dust(x, y));
  assert.deepEqual(measure(image(12, 9, corner)).box, { x: 3, y: 2, width: 9, height: 7 });
});

test('a photo keeps all of its edges', () => {
  assert.deepEqual(measure(image(6, 4, () => NAVY)).box, { x: 0, y: 0, width: 6, height: 4 });
});

test('a picture with nothing in it is refused', () => {
  assert.equal(measure(image(5, 5, () => CLEAR)), null);
});

test('only a pale logo gets a dark border, not a dark logo or a bright photo', () => {
  assert.equal(measure(image(12, 9, (x, y) => (inside(x, y) ? WHITE : CLEAR))).light, true);
  assert.equal(measure(image(12, 9, (x, y) => (inside(x, y) ? NAVY : CLEAR))).light, false);
  assert.equal(measure(image(12, 9, () => WHITE)).light, false);
});

test('a large picture gets smaller, keeps its shape and never loses a side', () => {
  assert.deepEqual(fit({ width: 4000, height: 3000 }, 768), { width: 768, height: 576 });
  assert.deepEqual(fit({ width: 9000, height: 2 }, 768), { width: 768, height: 1 });
});

test('a small photo is not blown up, but a drawing is', () => {
  assert.deepEqual(fit({ width: 32, height: 16 }, 768), { width: 32, height: 16 });
  assert.deepEqual(fit({ width: 32, height: 16 }, 768, true), { width: 768, height: 384 });
});

test('a file over 25 MB is refused before it is opened', async () => {
  await assert.rejects(addOwnPicture({ size: 25 * 1024 * 1024 + 1 }), { code: 'PICTURE_TOO_BIG' });
});

test('its name fits in a storyboard and is not one of ours', async () => {
  assert.ok(isOwnName('own-1'));
  const { default: pictures } = await import('../src/modules/pictures/pictures.json', { with: { type: 'json' } });
  assert.deepEqual(Object.keys(pictures).filter(isOwnName), []);
});
