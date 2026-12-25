import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { writeCatalog } from './factory/conductor.js';
import { createHelper } from './local/server.mjs';
import { copyVoice } from './scripts/copy-voice.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));

// Pages share pieces of HTML. <!-- part shell --> stands for src/parts/shell.html, and a part can hold others.
const withParts = (html) =>
  html.replace(/<!-- part ([a-z]+) -->/g, (_, name) =>
    withParts(fs.readFileSync(at(`./src/parts/${name}.html`), 'utf8').trimEnd()),
  );

// The voice worker of the editor imports this pinned module. Its runtime builds a JS module in memory.
const withVoice = (page) =>
  page.replace(
    "script-src 'self' 'wasm-unsafe-eval'",
    "script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2",
  );

// The published site points to the tested release. A local preview carries its own ZIP.
function withLinks(page) {
  const repo = process.env.GITHUB_REPOSITORY || 'imagine-art/AnimationFarm';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Expected a GitHub owner and repository name');
  const url = `https://github.com/${repo}`;
  const [owner, name] = repo.split('/');
  const home = `${owner.toLowerCase()}.github.io`;
  const site = `https://${home}${name.toLowerCase() === home ? '' : '/' + name}`;
  return page
    .replaceAll('https://github.com/imagine-art/AnimationFarm', url)
    .replaceAll('https://imagine-art.github.io/AnimationFarm/social.png', `${site}/social.png`)
    .replace('./AnimationFarm-local.zip', `${url}/releases/latest/download/AnimationFarm-local.zip`);
}

// One template, two distributions. The desktop app also has the voices of other programs on the computer.
function editions() {
  let pages;
  let github;
  return {
    name: 'reel-editions',
    config(_, { mode }) {
      github = mode === 'github';
      pages = github || mode === 'pages';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const page = withParts(html).replace(/<!-- (local|pages) -->([\s\S]*?)<!-- end -->/g, (_, edition, content) =>
          (edition === 'pages') === pages ? content : '',
        );
        const allowed = filename.endsWith('editor.html') ? withVoice(page) : page; // only the editor speaks
        return github ? withLinks(allowed) : allowed;
      },
    },
    writeBundle({ dir }) {
      // A standalone Pages build starts from a fresh checkout without npm's local prebuild step.
      if (pages) {
        copyVoice(dir);
        writeCatalog(dir);
      }
    },
  };
}

// The build puts its stylesheets at the end of the head. The theme goes after them again: see public/theme.js.
const themeLast = {
  name: 'theme-last',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const [script] = /[ \t]*<script src="\.\/theme\.js"><\/script>\n/.exec(html) ?? [];
      return script ? html.replace(script, '').replace('</head>', `${script}</head>`) : html;
    },
  },
};

// npm run dev has the same helper as the finished app, so that the board can do the same things there.
const withHelper = {
  name: 'local-helper',
  apply: 'serve',
  configureServer(server) {
    const help = createHelper();
    server.middlewares.use(async (req, res, next) => {
      if (!req.url.startsWith('/local/') || (await help(req, res)) === false) next();
    });
  },
};

const PAGES = ['index', 'browse', 'category', 'creator', 'editor'];
export default defineConfig({
  plugins: [editions(), themeLast, withHelper],
  base: './', // works on github.io/<repo>/ and on any other host
  resolve: {
    alias: {
      '@collage': at('./vendor/collage-motion'),
    },
  },
  build: { target: 'es2022', rolldownOptions: { input: PAGES.map((name) => at(`./${name}.html`)) } },
});
