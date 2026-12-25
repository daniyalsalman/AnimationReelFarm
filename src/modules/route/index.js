// Job: decide how a video gets made, so that nobody has to choose a voice, an AI or a tool.
// isIdea   In: { words }   Out: true when they only say what the video is about, and somebody still has to write it
// route    In: { recipe, words, asIs, mode, edition, canDraw, signedIn: [engine ids], missing: [engine ids] }
//          Out: { steps: [{ name, engine }], lacks }
//          recipe is the part of a style that says how its videos are made. mode is api, local or hybrid, and edition is
//          web or desktop. asIs uses the words exactly as they are. missing are engines that don't work on this device.
//          lacks is the first step that nothing can do, or null. Then the steps are not worth starting.
// engine   In: an id   Out: what we know about that service or model. See schemas/engine.schema.json
// It calls nobody. Whoever runs the steps finds out whether they work.
import ENGINES from './engines.json' with { type: 'json' };

const NEEDS = { write: 'text', code: 'text', speak: 'speech', picture: 'image', clip: 'video' };
const PICTURES = { drawn: ['draw'], stills: ['picture', 'draw'], generated: ['clip'], filmed: [] };
const ORDER = ['write', 'code', 'speak', 'picture', 'clip', 'draw', 'sound', 'save'];
const SIGN_IN = ['none', 'oauth', 'key']; // the least work for the person comes first

export const engine = (id) => ENGINES.find((one) => one.id === id);

const LONGEST_IDEA = 40; // words
export function isIdea({ words }) {
  const text = words.trim();
  const sentences = text.split(/[.!?…۔؟।。！？]+(?:\s+|$)|\n+/).filter(Boolean);
  return sentences.length === 1 && !/[.!…۔।。！]["”’)]*$/.test(text) && text.split(/\s+/).length <= LONGEST_IDEA;
}

const MODES = {
  api: ({ editions }) => editions.includes('web'), // whatever a website can use, so nothing has to be installed
  local: ({ where }) => where === 'device',
  hybrid: () => true,
};
function choose({ name, mode, edition, signedIn, missing }) {
  const work = (one) => (signedIn.includes(one.id) ? -1 : SIGN_IN.indexOf(one.sign_in));
  return ENGINES.filter((one) => one.does.includes(NEEDS[name]) && one.editions.includes(edition))
    .filter((one) => MODES[mode](one) && !missing.includes(one.id))
    .sort((a, b) => work(a) - work(b))[0]?.id;
}

export function route({ recipe, words, asIs, mode, edition, canDraw, signedIn = [], missing = [] }) {
  const wanted = new Set(recipe.pictures.flatMap((kind) => PICTURES[kind]));
  if (!asIs && isIdea({ words })) wanted.add('write');
  if (recipe.voice !== 'none') wanted.add('speak');
  wanted.add('sound').add('save');
  const steps = ORDER.filter((name) => wanted.has(name)).map((name) =>
    NEEDS[name] ? { name, engine: choose({ name, mode, edition, signedIn, missing }) } : { name },
  );
  const lacks = steps.find(({ name, engine }) => (NEEDS[name] ? !engine : name === 'draw' && !canDraw));
  return { steps, lacks: lacks?.name ?? null };
}
