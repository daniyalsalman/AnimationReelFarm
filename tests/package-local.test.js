import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test(
  'the Pages download runs from a folder with spaces and includes editable source without private files',
  { skip: process.platform === 'win32' },
  async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'local edition '));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const dir of ['dist/assets', 'pages', 'local']) fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.cpSync('local', path.join(root, 'local'), { recursive: true });
    fs.writeFileSync(path.join(root, 'dist/index.html'), 'local app');
    fs.writeFileSync(path.join(root, 'dist/assets/test.js'), 'local asset');
    fs.writeFileSync(path.join(root, 'pages/index.html'), 'online only');
    fs.writeFileSync(path.join(root, 'LICENSE'), 'license');
    fs.writeFileSync(path.join(root, 'local/private.key'), 'excluded');
    fs.writeFileSync(path.join(root, '.env'), 'excluded');
    for (const dir of ['factory', 'schemas', 'scripts', 'src', 'public', 'tests', 'vendor', 'build-pack']) {
      fs.mkdirSync(path.join(root, dir));
      fs.writeFileSync(path.join(root, dir, 'file.js'), 'source');
    }
    for (const file of [
      'package.json',
      'package-lock.json',
      'index.html',
      'browse.html',
      'category.html',
      'creator.html',
      'editor.html',
      'looks-sheet.html',
      'vite.config.js',
      'vite.demo.config.js',
      'playwright.config.js',
    ])
      fs.writeFileSync(path.join(root, file), file);
    fs.writeFileSync(path.join(root, 'src/.env.local'), 'excluded');
    fs.writeFileSync(path.join(root, 'src/private.key'), 'excluded');
    fs.symlinkSync(path.join(root, '.env'), path.join(root, 'src/pointer.js'));

    execFileSync(process.execPath, [path.resolve('scripts/package-local.mjs')], { cwd: root });
    assert.equal(fs.readFileSync(path.join(root, 'pages/index.html'), 'utf8'), 'online only');
    const zip = path.join(root, 'pages/AnimationFarm-local.zip');
    const extracted = path.join(root, 'test download');
    execFileSync('unzip', ['-q', zip, '-d', extracted]);
    assert.deepEqual(fs.readdirSync(extracted), ['AnimationFarm']);
    const app = path.join(extracted, 'AnimationFarm');
    assert.deepEqual(fs.readdirSync(app).sort(), [
      'LICENSE',
      'README.txt',
      'Start Linux.sh',
      'Start Mac.command',
      'Start Windows.cmd',
      'dist',
      'local',
      'source',
    ]);
    const source = path.join(app, 'source');
    assert.deepEqual(fs.readdirSync(path.join(source, 'src')), ['file.js']);
    for (const file of [
      'scripts/file.js',
      'tests/file.js',
      'vendor/file.js',
      'public/file.js',
      'factory/file.js',
      'schemas/file.js',
      'index.html',
      'browse.html',
      'category.html',
      'creator.html',
      'editor.html',
      'package.json',
      'package-lock.json',
      'vite.config.js',
      'vite.demo.config.js',
      'playwright.config.js',
      'looks-sheet.html',
      'local/server.mjs',
      'LICENSE',
    ]) {
      assert.deepEqual(fs.readFileSync(path.join(source, file)), fs.readFileSync(path.join(root, file)));
    }
    for (const file of ['build-pack', 'local/private.key', '.env', 'pages', 'dist'])
      assert.equal(fs.existsSync(path.join(source, file)), false);
    assert.deepEqual(
      fs.readdirSync(path.join(app, 'local')),
      fs.readdirSync('local').filter((name) => !name.startsWith('.')),
    );
    const packed = execFileSync('tar', ['-tzf', path.join(root, 'pages/AnimationFarm-local.tar.gz')], {
      encoding: 'utf8',
    });
    assert.match(packed, /^AnimationFarm\/local\/setup\.mjs$/m);
    assert.match(fs.readFileSync(path.join(app, 'README.txt'), 'utf8'), /Node.js 22\.12/);
    fs.accessSync(path.join(app, 'Start Mac.command'), fs.constants.X_OK);
    const server = spawn(path.join(app, 'Start Linux.sh'), {
      cwd: extracted,
      env: { ...process.env, NO_OPEN: '1', PORT: '0' },
    });
    try {
      const [first] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
      const url = String(first).match(/http:\/\/localhost:\d+\//)[0];
      assert.equal(await (await fetch(url)).text(), 'local app');
      assert.equal(await (await fetch(url + 'assets/test.js')).text(), 'local asset');
    } finally {
      server.kill();
    }
  },
);
