// Job: write the guides in a pack from its style, so that a guide can never disagree with style.json.
// In:  { style, category, accounts, kit: the paths of the files in its working folder }   Out: { 'SKILL.md': text, 'DESIGN.md': text, 'LOOK.md': text, 'VIDEOS.md': text, 'ACCOUNTS.md': text }
const PICTURES = {
  drawn: 'draw them with code',
  stills: 'make still images with AI, then move them with code',
  generated: 'make clips with a video model',
  filmed: "use the person's own footage",
};
const VOICES = { none: 'no voice', narration: 'one narrator', dialogue: 'characters who talk to each other' };
const SOME = 100; // accounts or videos in a file. The page has all the accounts

const title = (word) => word[0].toUpperCase() + word.slice(1);
const percent = (share) => `${Math.round(share * 100)}%`;
const bullets = (lines) => lines.map((line) => `- ${line}`).join('\n');
const steps = (lines) => lines.map((line, i) => `${i + 1}. ${line}`).join('\n');
// Names come from other people. They must not be able to break the table or add a link.
const cell = (text) =>
  String(text)
    .replace(/[\\|[\]<>`*_]/g, '\\$&')
    .replace(/\s+/g, ' ');
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');

// What the working folder has, for whoever reads only the skill.
const FOLDERS = {
  engine: 'the code that makes the pictures',
  skills: 'more skills, one folder for each',
  examples: 'small projects that run as they are',
  tools: 'scripts that finish a video',
  third_party: 'work by others, each with its licence',
};
const folderPart = (kit) => {
  if (!kit.includes('README.md')) return '';
  const has = Object.entries(FOLDERS).filter(([name]) => kit.some((path) => path.startsWith(`${name}/`)));
  return `
## The folder

[README.md](README.md) says what to install and which commands make a finished video. [RECIPE.md](RECIPE.md) is how this style is really made, step by step and with numbers. Follow both.

${bullets(has.map(([name, about]) => `\`${name}/\`: ${about}`))}
`;
};

const skill = ({ slug, style: { name, recipe, story, prompts }, category, kit = [] }) => `---
name: ${slug}
description: ${JSON.stringify(`Write and make a video in the ${name} style. ${category.about}`)}
---

# ${name}

Watch the videos in [VIDEOS.md](VIDEOS.md) first. They are what the result has to match. Read [DESIGN.md](DESIGN.md) and [LOOK.md](LOOK.md) before you make pictures. The exact values are in \`style.json\`.
${folderPart(kit)}
## Write the script

Aim for ${story.seconds.usual} seconds, and stay between ${story.seconds.min} and ${story.seconds.max}. The voice reads about ${story.words_per_minute} words a minute. ${story.hook}

${steps(story.beats)}

${bullets(story.rules)}

Avoid:

${bullets(story.avoid)}

## Example

> ${story.example.replace(/\s+/g, ' ')}

## Make the video

- **Pictures:** ${recipe.pictures.map((kind) => PICTURES[kind]).join(', then ')}${recipe.renderer?.fit ? `. AnimationFarm has this look built in as \`${recipe.renderer.id}\`` : ''}.
- **Voice:** ${VOICES[recipe.voice]}.
- **Captions:** ${recipe.captions ? 'on' : 'off'}.
- **Music:** ${recipe.music ? 'on, quieter than the voice' : 'off'}.
- **Shots:** a new picture about every ${story.shot_seconds} seconds.
${Object.entries(prompts)
  .map(([kind, prompt]) => `\n## Prompt for a ${kind}\n\n\`\`\`text\n${prompt}\n\`\`\`\n`)
  .join('')}`;

const design = ({ style: { name, design: d, look } }) => `# Design rules: ${name}

The frame is ${d.canvas.width} × ${d.canvas.height}.

## Keep clear

Social apps put their own buttons over the video. Keep faces, objects and words out of the top ${percent(d.keep_clear.top)}, the bottom ${percent(d.keep_clear.bottom)} and ${percent(d.keep_clear.sides)} at each side.

## Type

${table(
  ['Role', 'Font', 'Size', 'Weight'],
  d.type.map((t) => [title(t.role), look.font.family, t.size, t.weight]),
)}

## Layout

${bullets(d.layout)}
`;

const lookPage = ({ style: { name, look } }) => `# The look: ${name}

${table(
  ['Role', 'Colour'],
  look.colours.map((c) => [title(c.role), `\`${c.value}\``]),
)}

- **Font:** ${look.font.family}, ${look.font.feel}.
- **Light:** ${look.light}
- **Texture:** ${look.texture}
- **Motion:** ${look.motion}
- **Camera:** ${look.camera}
- **Captions:** ${look.captions}
`;

// Also the ones that the platform doesn't show on other sites. The links open them there.
const videosPage = ({ category, accounts }) => {
  const videos = accounts
    .flatMap(({ name, videos: all }) => all.map((v) => ({ ...v, name })))
    .sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0));
  return `# Videos to match: ${category.name}

${
  videos.length
    ? `The creators' own videos, most liked first.\n\n${table(
        ['Video', 'Creator', 'Likes', 'Link'],
        videos
          .slice(0, SOME)
          .map((v) => [cell(v.title), cell(v.name), v.likes?.toLocaleString('en') ?? '', `<${encodeURI(v.url)}>`]),
      )}`
    : 'No videos are listed yet.'
}
`;
};

const accountsPage = ({ category, accounts }) => `# Creators: ${category.name}

${
  accounts.length
    ? `The best matches when this pack was made. The category page has the full list.\n\n${table(
        ['Name', 'Platform', 'Handle', 'Link'],
        accounts.slice(0, SOME).map((a) => [cell(a.name), a.platform, cell(a.handle), `<${encodeURI(a.url)}>`]),
      )}`
    : 'No creators are listed yet.'
}
`;

export function guides(input) {
  const slug = input.style.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return {
    'SKILL.md': skill({ ...input, slug }),
    'DESIGN.md': design(input),
    'LOOK.md': lookPage(input),
    'VIDEOS.md': videosPage(input),
    'ACCOUNTS.md': accountsPage(input),
  };
}
