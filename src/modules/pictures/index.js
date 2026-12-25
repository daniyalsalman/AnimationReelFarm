// Job: know every picture and find them by word.
// Out: plain data only. Names, search words and outline paths.
import pictures from './pictures.json';
export { addOwnPicture, isOwnName, ownPicture, ownPictures } from './own.js';

const STARTERS = ['bulb', 'rocket', 'heart', 'dog', 'tree', 'coin', 'clock', 'trophy'];
const names = Object.keys(pictures);

// { coffee: ['drink', 'mug', ...], ... }
export const vocabulary = Object.fromEntries(names.map((name) => [name, pictures[name].tags]));

// ['M3 14c.83 ...', ...]   SVG paths on a 24 by 24 grid
export const pathsOf = (name) => pictures[name].d;

export const hasPicture = (name) => Object.hasOwn(pictures, name);

// Names have dashes, and people type spaces: "ice cream" finds ice-cream.
const dashed = (text) => text.trim().toLowerCase().replace(/\s+/g, '-');

export function search({ text, limit = 16 }) {
  const q = dashed(text);
  if (!q) return STARTERS;
  const starts = names.filter((n) => n.startsWith(q));
  const contains = names.filter(
    (n) => !n.startsWith(q) && (n.includes(q) || vocabulary[n].some((tag) => dashed(tag) === q)),
  );
  return [...starts, ...contains].slice(0, limit);
}
