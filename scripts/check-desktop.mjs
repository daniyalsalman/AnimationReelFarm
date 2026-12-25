// Run against an extracted release without installing packages or opening a browser.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

assert(process.argv[2], 'Pass the extracted AnimationFarm folder');
const app = path.resolve(process.argv[2]);
const read = (file) => fs.readFileSync(path.join(app, file));
const pkg = JSON.parse(read('source/package.json'));
const release = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
assert.equal(pkg.name, 'animationfarm');
assert.equal(pkg.version, release.version);
assert.equal(JSON.parse(read('source/package-lock.json')).version, pkg.version);
for (const file of fs.readdirSync(path.join(app, 'local')))
  assert.deepEqual(read(`source/local/${file}`), read(`local/${file}`), file);
assert(read('local/setup.mjs').length);
for (const file of [
  'LICENSE',
  'README.txt',
  'source/src/main.js',
  'source/src/ui/guide.js',
  'source/src/modules/save/subtitles.js',
  'source/src/modules/save/narration.js',
  'source/vite.config.js',
  'source/scripts/copy-voice.mjs',
])
  assert(read(file).length, file);

const windows = process.platform === 'win32';
const name = { win32: 'Start Windows.cmd', darwin: 'Start Mac.command', linux: 'Start Linux.sh' }[process.platform];
const launcher = path.join(app, name);
const args = windows ? ['/d', '/s', '/c', '""%ARF_START%""'] : [];
const server = spawn(windows ? 'cmd.exe' : launcher, args, {
  cwd: path.dirname(app), // Each launcher must find its own directory, even with spaces in the path.
  env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ARF_START: launcher, NO_OPEN: '1', PORT: '0' },
  windowsVerbatimArguments: windows,
  stdio: ['ignore', 'pipe', 'inherit'],
});

try {
  const signal = AbortSignal.timeout(30_000);
  const base = await new Promise((resolve, reject) => {
    const lines = createInterface({ input: server.stdout });
    lines.on('line', (line) => {
      const url = line.match(/http:\/\/localhost:\d+\//);
      if (url) resolve(url[0]);
    });
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`${name} exited before startup (${code})`)));
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  async function check(file) {
    const response = await fetch(base + file, { signal, redirect: 'error' });
    assert.equal(response.status, 200, file);
    if (file.endsWith('.mp3')) assert.equal(response.headers.get('content-type'), 'audio/mpeg', file);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert(bytes.length && bytes.equals(read('dist/' + (file || 'index.html'))), file || 'homepage');
    return bytes.toString();
  }
  const home = await check('');
  assert(home.includes('id="find"'), 'search');
  for (const page of ['browse', 'category', 'creator']) await check(`${page}.html`);
  await check('catalog/release.json');
  const html = await check('editor.html');
  const controls = [
    'steps',
    'script',
    'voice',
    'music',
    'make',
    'plan',
    'writer',
    'studio',
    'seek',
    'captions',
    'cover',
    'subtitles',
    'narration',
    'save',
  ];
  for (const id of controls) assert(html.includes(`id="${id}"`), id);
  for (const type of ['js', 'css']) {
    const asset = html.match(new RegExp(`"\\./(assets/editor-[\\w-]+\\.${type})"`));
    assert(asset, `Missing ${type} entry`);
    await check(asset[1]);
  }
  await check('cores-worker.js');
  await check('headtts/modules/worker-tts.mjs');
  await check('headtts/dictionaries/en-us.txt');
  for (const sample of ['af_bella', 'am_fenrir', 'bf_emma']) await check(`voices/${sample}.mp3`);
  console.log(`${name} served AnimationFarm v${pkg.version} at ${base}`);
} finally {
  if (server.pid && server.exitCode === null && server.signalCode === null) {
    // The Unix launchers exec Node. Windows keeps cmd.exe as its parent.
    if (windows) execFileSync('taskkill.exe', ['/pid', String(server.pid), '/t', '/f'], { timeout: 10_000 });
    else server.kill();
  }
}
