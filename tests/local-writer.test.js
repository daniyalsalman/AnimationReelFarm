// The writer on this computer: how it is downloaded, checked, started and asked. The program and the model are pretend.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createServer } from '../local/server.mjs';
import { createWriter } from '../local/writer.mjs';
import PARTS from '../local/parts.json' with { type: 'json' };

const PROGRAM = `#!${process.execPath}
const http = require('node:http');
const port = process.argv[process.argv.indexOf('--port') + 1];
http.createServer(async (req, res) => {
  if (req.url === '/health') return res.end('{}');
  if (req.headers.authorization !== 'Bearer ' + process.env.LLAMA_API_KEY) return res.writeHead(401).end();
  let body = '';
  for await (const chunk of req) body += chunk;
  res.end(JSON.stringify({ choices: [{ message: { content: 'You said: ' + JSON.parse(body).messages[0].content } }] }));
}).listen(port, '127.0.0.1');
`;
const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// A place with both files, which can break off a download once.
async function shop(t, { breaks = false } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'writer home '));
  const stage = path.join(home, 'stage');
  fs.mkdirSync(path.join(stage, 'tool'), { recursive: true });
  fs.writeFileSync(path.join(stage, 'tool/llama-server'), PROGRAM, { mode: 0o755 });
  execFileSync('tar', ['-czf', path.join(home, 'tool.tar.gz'), '-C', stage, 'tool']);
  const files = {
    'tool.tar.gz': fs.readFileSync(path.join(home, 'tool.tar.gz')),
    'model.gguf': Buffer.alloc(300_000, 7),
  };
  const asked = [];
  const server = http.createServer((req, res) => {
    const name = req.url.slice(1);
    const from = Number(/bytes=(\d+)-/.exec(req.headers.range)?.[1] ?? 0);
    asked.push([name, from]);
    if (breaks && name === 'model.gguf' && !from) {
      res.writeHead(200, { 'content-length': files[name].length });
      return res.write(files[name].subarray(0, 100_000), () => setTimeout(() => res.destroy(), 50));
    }
    res.writeHead(from ? 206 : 200).end(files[name].subarray(from));
  });
  const from = `http://127.0.0.1:${await listen(server)}/`;
  t.after(() => {
    server.close();
    server.closeAllConnections();
    fs.rmSync(home, { recursive: true, force: true });
  });
  const facts = (file) => ({ file, bytes: files[file].length, sha256: sha256(files[file]) });
  const parts = {
    engine: { from, files: { 'test-1': facts('tool.tar.gz') } },
    model: { from, ...facts('model.gguf') },
  };
  return { parts, asked, home, writer: createWriter({ home, system: 'test-1', parts }) };
}
const posix = { skip: process.platform === 'win32' };

test('it is downloaded once, says how far it is, and then writes', posix, async (t) => {
  const { writer, asked } = await shop(t);
  t.after(writer.stop);
  assert.equal(writer.status().state, 'missing');
  const steps = [];
  await Promise.all([writer.get({ onProgress: (k) => steps.push(k) }), writer.get()]);
  assert.equal(writer.status().state, 'ready');
  assert.equal(steps.at(-1), 1);
  assert.ok(steps.every((k, i) => !i || k >= steps[i - 1]));
  assert.equal(asked.length, 2); // two people, one download
  await writer.get();
  assert.equal(asked.length, 2);
  const answers = await Promise.all([writer.ask({ text: 'cats' }), writer.ask({ text: 'dogs' })]);
  assert.deepEqual(answers, ['You said: cats', 'You said: dogs']);
});

test('a download that broke off goes on where it stopped', posix, async (t) => {
  const { writer, asked } = await shop(t, { breaks: true });
  await assert.rejects(writer.get(), { code: 'OFFLINE' });
  assert.equal(writer.status().state, 'missing');
  await writer.get();
  assert.equal(writer.status().state, 'ready');
  assert.deepEqual(asked.at(-1), ['model.gguf', 100_000]);
});

test('a file that is not the one we tested is thrown away', posix, async (t) => {
  const { parts, home } = await shop(t);
  parts.model.sha256 = '0'.repeat(64);
  const writer = createWriter({ home, system: 'test-1', parts });
  await assert.rejects(writer.get(), { code: 'WRONG_FILE' });
  assert.deepEqual(
    fs.readdirSync(path.join(home, 'writer')).filter((name) => name.startsWith('model')),
    [],
  );
});

test('a computer without a program for it says so', async (t) => {
  const { parts, home } = await shop(t);
  const writer = createWriter({ home, system: 'other-1', parts });
  assert.equal(writer.status().state, 'none');
  await assert.rejects(writer.get(), { code: 'WRITER_NONE' });
});

test('everything it downloads has a fixed address, a licence and a checksum', () => {
  for (const one of [PARTS.model, ...Object.values(PARTS.engine.files)]) {
    assert.match(one.sha256, /^[0-9a-f]{64}$/);
    assert.ok(one.bytes > 1e6);
  }
  assert.match(PARTS.model.from, /\/resolve\/[0-9a-f]{40}\/$/);
  assert.match(PARTS.engine.from, /\/releases\/download\/b\d+\/$/);
  for (const { licence } of [PARTS.engine, PARTS.model]) assert.match(licence, /^(MIT|Apache-2\.0)$/);
});

async function askServer(t, writer, body = '{"text":"cats"}', headers = {}) {
  const server = createServer({ folder: os.tmpdir(), voicebox: 'http://127.0.0.1:9', writer });
  const url = `http://127.0.0.1:${await listen(server)}`;
  t.after(() => (server.close(), server.closeAllConnections()));
  const answer = await fetch(`${url}/local/write`, { method: 'POST', body, headers });
  const lines = (await answer.text()).trim().split('\n').map(JSON.parse);
  return { url, status: answer.status, lines };
}
const ready = { status: () => ({ state: 'ready', mb: 1 }), get: async () => {}, ask: async ({ text }) => `On ${text}` };

test('the page hears the download and then the script', async (t) => {
  const get = async ({ onProgress }) => [0.25, 0.2501, 1].forEach(onProgress);
  const { url, lines } = await askServer(t, { ...ready, get });
  assert.deepEqual(lines, [{ progress: 0.25 }, { progress: 1 }, { text: 'On cats' }]);
  assert.deepEqual((await (await fetch(`${url}/local/status`)).json()).writer, { state: 'ready', mb: 1 });
});

test('the page hears a short code when it fails, and other websites hear nothing', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fails = (error) => ({ ...ready, ask: async () => Promise.reject(error) });
  const known = await askServer(t, fails(Object.assign(new Error('x'), { code: 'NO_ROOM' })));
  assert.deepEqual(known.lines, [{ error: 'NO_ROOM' }]);
  assert.deepEqual((await askServer(t, fails(new Error('secret')))).lines, [{ error: 'WRITER_FAILED' }]);
  for (const body of ['{"text":" "}', '{}', '5', 'null', 'not JSON'])
    assert.equal((await askServer(t, ready, body)).status, 400, body);
  assert.equal((await askServer(t, ready, undefined, { origin: 'https://example.com' })).status, 403);
});
