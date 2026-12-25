// Build the exact edition deployed by Pages. No GitHub account or network needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('GitHub Pages links to the release in the publishing repository and carries no desktop files', (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-site-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'github', '--outDir', out], {
    env: { ...process.env, GITHUB_REPOSITORY: 'Example/film' },
    stdio: 'pipe',
  });
  const html = fs.readFileSync(path.join(out, 'editor.html'), 'utf8');
  assert.match(html, /href="https:\/\/github.com\/Example\/film\/releases\/latest\/download\/AnimationFarm-local.zip"/);
  const image = fs.readFileSync(path.join(out, 'social.png'));
  assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16), 1280);
  assert.equal(image.readUInt32BE(20), 640);
  assert.ok(image.length < 1_000_000);
  for (const name of ['index', 'browse', 'category', 'creator', 'editor']) {
    const page = fs.readFileSync(path.join(out, `${name}.html`), 'utf8').replace(/\s+/g, ' ');
    assert.match(page, /<title>[^<]*AnimationFarm<\/title>/, name);
    assert.match(page, /property="og:title" content="AnimationFarm/, name);
    for (const key of ['og:image', 'twitter:image']) {
      assert.ok(page.includes(`"${key}" content="https://example.github.io/film/social.png"`), name);
      assert.ok(page.includes(`"${key}:alt" content="AnimationFarm`), name);
    }
    assert.doesNotMatch(page, /imagine-art\.github\.io\/AnimationFarm\/social\.png/, name);
  }
  // Everybody can connect their own accounts on the site. Only the programs on a computer are for the desktop app.
  const [services] = /connect-src[^;"]+/.exec(html);
  for (const service of ['openrouter.ai', 'api.deepseek.com', 'api.imagine.art', 'huggingface.co'])
    assert.ok(services.includes(` https://${service}`), service);
  assert.doesNotMatch(services, /http:/);
  assert.equal(fs.existsSync(path.join(out, 'AnimationFarm-local.zip')), false);
  for (const item of ['headtts/modules/worker-tts.mjs', 'headtts/dictionaries/en-us.txt', 'cores-worker.js'])
    assert.ok(fs.statSync(path.join(out, item)).size, item);
  // The directory is on the site too, and its pages connect to nothing but the site.
  for (const name of ['index', 'browse', 'category', 'creator']) {
    const page = fs.readFileSync(path.join(out, `${name}.html`), 'utf8');
    assert.ok(page.includes("default-src 'self';"), name);
    assert.ok(page.includes("connect-src 'self' blob:"), name);
    assert.ok(page.includes('href="https://github.com/Example/film"'), name);
    assert.doesNotMatch(page, /huggingface|jsdelivr|<!-- (part|local|pages)/, name);
  }
  assert.ok(fs.statSync(path.join(out, 'catalog/release.json')).size);
});
