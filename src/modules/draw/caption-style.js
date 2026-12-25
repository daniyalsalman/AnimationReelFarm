// What a person can choose for the captions, and the colours that go with it. Plain data in and out.
// A choice is { position, size, colour, background, effect, letters }. The first name of each list is how the look does it by itself.
export const CAPTION_CHOICES = {
  position: ['top', 'bottom'],
  size: ['normal', 'small', 'large'],
  colour: ['style', 'yellow', 'green', 'blue', 'pink', 'orange'],
  background: ['none', 'dark', 'light'],
  effect: ['normal', 'grow', 'marker', 'single'],
  letters: ['normal', 'capitals'],
};

// Any part of a choice => the whole choice, or null when it holds something unknown.
export function captionStyle(part = {}) {
  const known = ([key, name]) => Object.hasOwn(CAPTION_CHOICES, key) && CAPTION_CHOICES[key].includes(name);
  if (!Object.entries(part).every(known)) return null;
  return { ...Object.fromEntries(Object.entries(CAPTION_CHOICES).map(([key, [first]]) => [key, first])), ...part };
}

// Only what differs from the look, or undefined when nothing does.
export function captionChanges(choice) {
  const changes = Object.entries(choice || {}).filter(([key, name]) => name !== CAPTION_CHOICES[key][0]);
  return changes.length ? Object.fromEntries(changes) : undefined;
}

// Ready-made choices, for one press on a button.
export const CAPTION_PRESETS = [
  ['Match the style', {}],
  ['Bold yellow', { size: 'large', colour: 'yellow', letters: 'capitals' }],
  ['Clean box', { position: 'bottom', background: 'dark' }],
  ['Big pop', { size: 'large', colour: 'green', effect: 'grow', letters: 'capitals' }],
  ['Highlight', { colour: 'yellow', effect: 'marker' }],
  ['One word', { size: 'large', effect: 'single', letters: 'capitals' }],
].map(([label, part]) => ({ label, choice: captionStyle(part) }));

const SIZES = { small: 0.78, normal: 1, large: 1.25 };
const [DARK, LIGHT] = ['#16141C', '#FFFFFF'];
const BOXES = {
  dark: { fill: DARK, text: LIGHT, spare: 'yellow' },
  light: { fill: LIGHT, text: '#1B1A21', spare: 'orange' },
};
// The first shade is for a dark surface, the second for a light one.
const SHADES = {
  yellow: ['#FFD84D', '#8A6100'],
  green: ['#7CF29A', '#1B7A3D'],
  blue: ['#7CC4FF', '#1F5FC4'],
  pink: ['#FF9BD2', '#B8237A'],
  orange: ['#FFA24D', '#B5480C'],
};
const READABLE = 4.5; // the contrast that WCAG asks of words

function brightness(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

// In:  the style of a look and a choice
// Out: { size, text, hot, outline, box, marker, dim, bottom, grow, single, capitals }. outline, box and marker are colours,
//      or undefined. The marker stands behind the spoken word. dim: words that are not spoken yet are faint. grow: how
//      much bigger the spoken word is, 0.2 for a fifth
export function dress(style, choice = captionStyle()) {
  const box = BOXES[choice.background];
  const behind = box?.fill ?? (style.drawn ? style.bg : style.ink); // what the letters stand on, or their outline
  const shade = (name) => SHADES[name][brightness(behind) > 0.3 ? 1 : 0];
  const bottom = choice.position === 'bottom';
  let hot = style.capHot;
  if (choice.colour !== 'style') hot = shade(choice.colour);
  else if (box && contrast(hot, behind) < READABLE) hot = shade(box.spare);
  // A marker is bright on any surface, like a real one, because the word on it brings its own contrast.
  const bright = SHADES[choice.colour]?.[0] ?? style.capHot;
  const marker = choice.effect === 'marker' ? bright : undefined;
  if (marker) hot = contrast(DARK, marker) > contrast(LIGHT, marker) ? DARK : LIGHT;
  return {
    size: style.capSize * SIZES[choice.size],
    text: box?.text ?? style.cap,
    hot,
    // Drawn looks need no outline on their empty page. Lower down it keeps the ground and the shelf out of the words.
    outline: box || (style.drawn && !bottom) ? undefined : behind,
    box: box?.fill,
    marker,
    dim: Boolean(style.drawn) && !box && !bottom,
    bottom,
    grow: choice.effect === 'grow' ? 0.2 : 0,
    single: choice.effect === 'single',
    capitals: choice.letters === 'capitals',
  };
}
