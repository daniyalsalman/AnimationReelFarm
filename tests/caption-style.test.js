// The choices for captions: what a link may hold, and colours that can be read in every look.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { CAPTION_CHOICES, captionChanges, captionStyle, contrast, dress } from '../src/modules/draw/caption-style.js';

// draw/index.js needs a browser, so its table of looks is read as text.
const source = fs.readFileSync(new URL('../src/modules/draw/index.js', import.meta.url), 'utf8');
const table = source.match(/export const STYLES = (\{[\s\S]*?\n\});/)[1];
const STYLES = new Function('CHALKS', `return ${table}`)([]);
const every = Object.entries(CAPTION_CHOICES).reduce(
  (list, [key, names]) => list.flatMap((choice) => names.map((name) => ({ ...choice, [key]: name }))),
  [{}],
);

test('without a choice, captions follow the look as before', () => {
  assert.equal(Object.keys(STYLES).length, 8);
  for (const [look, style] of Object.entries(STYLES)) {
    const { size, text, hot, outline, box, dim, bottom } = dress(style);
    assert.deepEqual([size, text, hot], [style.capSize, style.cap, style.capHot], look);
    assert.deepEqual([outline, dim], style.drawn ? [undefined, true] : [style.ink, false], look);
    assert.deepEqual([box, bottom], [undefined, false], look);
  }
});

test('part of a choice is filled in, and something unknown is refused', () => {
  assert.deepEqual(captionStyle({ size: 'large' }), {
    position: 'top',
    size: 'large',
    colour: 'style',
    background: 'none',
  });
  for (const wrong of [{ size: 'huge' }, { font: 'large' }, { constructor: 'top' }, { position: 'large' }])
    assert.equal(captionStyle(wrong), null, JSON.stringify(wrong));
});

test('only what differs from the look goes into a link, and it comes back whole', () => {
  assert.equal(captionChanges(captionStyle()), undefined);
  assert.equal(captionChanges(false), undefined);
  assert.equal(every.length, 2 * 3 * 6 * 3);
  for (const choice of every) assert.deepEqual(captionStyle(captionChanges(choice)), choice);
});

test('every chosen colour and every box can be read in every look', () => {
  for (const [look, style] of Object.entries(STYLES))
    for (const choice of every) {
      const { text, hot, outline, box } = dress(style, choice);
      const behind = box ?? outline ?? style.bg;
      const name = `${look} ${JSON.stringify(choice)}`;
      assert.ok(contrast(text, behind) >= 4.5, `the words in ${name}`);
      if (choice.colour !== 'style' || box) assert.ok(contrast(hot, behind) >= 4.5, `the spoken word in ${name}`);
    }
});

test('the menus on the page offer exactly these choices', () => {
  const page = fs.readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  for (const [key, names] of Object.entries(CAPTION_CHOICES)) {
    const [, menu] = page.match(new RegExp(`<select id="caption-${key}">([\\s\\S]*?)</select>`));
    assert.deepEqual(
      [...menu.matchAll(/value="(\w+)"/g)].map(([, name]) => name),
      names,
      key,
    );
  }
});
