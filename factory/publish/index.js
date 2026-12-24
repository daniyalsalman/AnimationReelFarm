// Job: turn what the other stations know into the files that the site reads.
// In:  { number, at, categories: [{ category, style, art, kit, samples }], profiles, hash, idOf }
//      samples: how many videos are in the category
//      art: [{ path, shows, width, height, from, data, film: { path, data }, small: { path, data } }]
//      kit: [{ path, data }], the working folder. Its guides get a page of their own, and the rest is in the ZIP
//      art is pictures without words. film and small may be missing
//      profiles: [{ id, platform, handle, name, url, videos: [{ url, title, likes, posted }],
//      places: [{ category, share, confidence }], followers, growth, about, says, read }]
//      The last five may be missing, and so may likes and posted
//      hash(data) => sha256 in hex   idOf(kind, parts) => ID. Both come from outside, so this station knows no other file
// Out: [{ path, data }], the whole catalog
// Lookup files join when there are more creators than the front page holds. See docs/architecture.md
import { guides } from './guides.js';
import { zip } from './zip.js';

export const VERSION = '0.4.1';
const ON_A_PAGE = 100;
const ON_THE_FRONT = 100;
const ART_ON_THE_FRONT = 6;
const VIDEOS_ON_THE_FRONT = 12;

const json = (value) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const folder = (id) => `${id.slice(3, 5)}/${id.slice(5, 7)}/${id}`;
// JSON leaves out the ones that are missing.
const who = ({ id, platform, handle, name, followers, growth, likes, frame }) => ({
  id,
  platform,
  handle,
  name,
  followers,
  growth,
  likes,
  frame,
});
// The likes on the best video of the last 90 days. Older ones say little about today.
const NEW = 90 * 24 * 60 * 60 * 1000;
function withLikes(profile, at) {
  const fresh = profile.videos.filter(({ likes, posted }) => likes && posted && new Date(at) - new Date(posted) < NEW);
  return fresh.length ? { ...profile, likes: Math.max(...fresh.map((video) => video.likes)) } : profile;
}
// The best videos of some creators, best first. most: how many each creator may have in the list.
function bestVideos(profiles, { most, length }) {
  const liked = (a, b) => (b.likes ?? 0) - (a.likes ?? 0);
  return profiles
    .flatMap(({ id, platform, handle, name, videos }) =>
      videos
        .filter(({ framed }) => framed !== false)
        .sort(liked)
        .slice(0, most)
        .map((video) => ({ video, by: { id, platform, handle, name } })),
    )
    .sort((a, b) => liked(a.video, b.video))
    .slice(0, length);
}
const byLikes = (a, b) => (b.likes ?? 0) - (a.likes ?? 0) || (b.followers ?? 0) - (a.followers ?? 0);

// The files at the top of a kit that people read. They open on the page, so each one is also there by itself.
const isGuide = ({ path }) => /^[A-Za-z0-9_-]+\.(md|json)$/.test(path);
const kindOf = (path) => path.split('.')[0].toLowerCase();

function pack({ number, hash, idOf, category, style, art = [], kit: made = [], accounts }) {
  const facts = ({ path, data }) => ({ path, bytes: data.length, sha256: hash(data) });
  const kit = [
    { path: 'style.json', kind: 'style', data: json(style) },
    ...Object.entries(guides({ style, category, accounts, kit: made.map((file) => file.path) })).map(
      ([path, text]) => ({ path, kind: kindOf(path), data: Buffer.from(text) }),
    ),
    ...made.filter(isGuide).map((file) => ({ ...file, kind: kindOf(file.path) })),
  ];
  const inside = made.filter((file) => !isGuide(file));
  // The pictures stand for the category on the site. They say nothing about how the videos are made, so the ZIP leaves
  // them out.
  const contents = [
    ...kit,
    ...art.flatMap(({ film, small, ...picture }) => [
      { ...picture, kind: 'art', film: film?.path, small: small?.path },
      ...(film ? [{ ...film, kind: 'film' }] : []),
      ...(small ? [{ ...small, kind: 'small' }] : []),
    ]),
  ];
  const files = contents.map(({ data, ...about }) => ({ ...about, ...facts({ path: about.path, data }) }));
  const all = { path: 'pack.zip', data: zip([...kit, ...inside]) };
  const sums = files.map((file) => file.sha256).sort();
  const id = idOf('pack', [category.id, ...sums, ...(inside.length ? [hash(all.data)] : [])]);
  const list = {
    schema: 'pack/1',
    release: number,
    id,
    owner: category.id,
    style: style.id,
    files,
    inside: inside.length ? inside.map(({ path, data }) => ({ path, bytes: data.length })) : undefined,
    zip: facts(all),
  };
  const home = `packs/${folder(id)}`;
  return {
    id,
    files: [...contents, all, { path: 'pack.json', data: json(list) }].map(({ path, data }) => ({
      path: `${home}/${path}`,
      data,
    })),
  };
}

function shelves({ number, packId, category, children, accounts, samples }) {
  const { id, name, about, parent } = category;
  const best = [...accounts].sort((a, b) => b.confidence - a.confidence || byLikes(a, b));
  const pages = Math.max(1, Math.ceil(best.length / ON_A_PAGE));
  return Array.from({ length: pages }, (_, page) => ({
    path: `shelves/${folder(id)}/${page}.json`,
    data: json({
      schema: 'shelf/1',
      release: number,
      category: { id, name, about, parent, pack: packId },
      counts: { profiles: accounts.length, samples },
      children,
      profiles: best
        .slice(page * ON_A_PAGE, (page + 1) * ON_A_PAGE)
        .map((account) => ({ ...who(account), url: account.url, confidence: account.confidence })),
      videos: page ? undefined : bestVideos(best, { most: 3, length: 12 }),
      page,
      more: page < pages - 1,
    }),
  }));
}

// The page of one creator. It borrows the pack of the main category until the creator has one.
function card({ number, profile, placed }) {
  const places = [...profile.places].sort((a, b) => b.share - a.share);
  return {
    path: `cards/${folder(profile.id)}.json`,
    data: json({
      schema: 'card/1',
      release: number,
      profile: {
        ...who(profile),
        likes: undefined, // the videos have their own
        url: profile.url,
        about: profile.about,
        says: profile.says,
        read: profile.read,
      },
      categories: places.map(({ category, share, confidence }) => ({
        id: category,
        name: placed.get(category).category.name,
        share,
        confidence,
      })),
      pack: { id: placed.get(places[0].category).packId, from: 'category' },
      videos: profile.videos,
    }),
  };
}

const coloursOf = ({ style }) => style.look.colours.map((colour) => colour.value).slice(0, 8);
const likesOf = ({ accounts }) => accounts.reduce((sum, { likes = 0, share }) => sum + likes * share, 0);
function front({ number, entries, profiles, placed }) {
  const top = entries
    .filter(({ category }) => category.parent === null)
    .sort((a, b) => likesOf(b) - likesOf(a) || (a.category.name < b.category.name ? -1 : 1));
  const rising = [...profiles].sort(byLikes);
  return {
    path: 'front.json',
    data: json({
      schema: 'front/1',
      release: number,
      counts: { categories: entries.length, profiles: profiles.length },
      categories: top.slice(0, ON_THE_FRONT).map((entry) => ({
        id: entry.category.id,
        name: entry.category.name,
        about: entry.category.about,
        pack: entry.packId,
        profiles: entry.accounts.length,
        seconds: { min: entry.style.story.seconds.min, max: entry.style.story.seconds.max },
        colours: coloursOf(entry),
        renderer: entry.style.recipe.renderer?.fit ? entry.style.recipe.renderer.id : undefined,
        pictures: entry.style.recipe.pictures,
        art: (entry.art ?? []).slice(0, ART_ON_THE_FRONT).map(({ path, film, small, shows, width, height }) => ({
          path,
          film: film?.path,
          small: small?.path,
          shows,
          width,
          height,
        })),
      })),
      creators: rising.slice(0, ON_THE_FRONT).map((profile) => {
        const main = placed.get([...profile.places].sort((a, b) => b.share - a.share)[0].category);
        const { id, name } = main.category;
        return { ...who(profile), category: { id, name }, colours: coloursOf(main) };
      }),
      videos: bestVideos(rising, { most: 1, length: VIDEOS_ON_THE_FRONT }),
    }),
  };
}

const accountsOf = (id, profiles) =>
  profiles.flatMap((profile) =>
    profile.places
      .filter((place) => place.category === id)
      .map(({ share, confidence }) => ({ ...profile, share, confidence })),
  );

export function publish({ number, at, categories, profiles: known, hash, idOf }) {
  const profiles = known.map((profile) => withLikes(profile, at));
  const entries = categories.map((entry) => {
    const accounts = accountsOf(entry.category.id, profiles);
    const made = pack({ number, hash, idOf, ...entry, accounts });
    return { ...entry, accounts, packId: made.id, files: made.files };
  });
  const placed = new Map(entries.map((entry) => [entry.category.id, entry]));
  const childrenOf = (id) =>
    entries
      .filter((entry) => entry.category.parent === id)
      .map(({ category, accounts }) => ({ id: category.id, name: category.name, profiles: accounts.length }));
  const files = entries.flatMap((entry) => [
    ...entry.files,
    ...shelves({ number, children: childrenOf(entry.category.id), ...entry }),
  ]);
  const first = front({ number, entries, profiles, placed });
  const release = {
    schema: 'release/1',
    id: idOf('release', [number]),
    made: { at, by: { station: 'publish', version: VERSION }, from: categories.map((entry) => entry.style.id) },
    number,
    stations: { publish: { live: VERSION } },
    lookup_depth: 1,
    top: JSON.parse(first.data).categories.map((category) => category.id),
    scores: null,
  };
  return [
    ...files,
    ...profiles.map((profile) => card({ number, profile, placed })),
    first,
    { path: 'release.json', data: json(release) },
  ];
}
