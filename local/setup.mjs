#!/usr/bin/env node
// The last part of the one command that sets up the app. install.sh and install.ps1 bring Node.js and the files, and
// everything else happens here, the same way on every system.
//   node local/setup.mjs                shortcut, pin, start, open the page, and download the writer
//   node local/setup.mjs --no-writer    leave the 3.4 GB for the first script
//   node local/setup.mjs --no-pin       leave the desktop and the bar at the bottom alone
//   node local/setup.mjs --remove       take everything away again
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homeOf } from './home.mjs';
import { startApp, stopApp } from './open.mjs';
import { openBrowser } from './server.mjs';
import { addShortcuts, removeShortcuts } from './shortcuts.mjs';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const home = homeOf();
const has = (flag) => process.argv.includes(flag);
const say = (text) => console.log(`  ${text}`);
// Windows can't delete a program that runs, so remove.cmd takes the rest.
const MINE = ['app', 'app.new', 'writer', 'icon.ico', ...(process.platform === 'win32' ? [] : ['node'])];

async function remove() {
  await stopApp();
  await removeShortcuts({ home });
  for (const name of MINE) fs.rmSync(path.join(home, name), { recursive: true, force: true });
  if (fs.existsSync(home) && !fs.readdirSync(home).length) fs.rmdirSync(home);
  say('AnimationFarm is gone from this computer.');
}

async function getWriter(url) {
  const answer = await fetch(`${url}local/writer`, { method: 'POST' });
  let rest = '';
  let shown = -1;
  for await (const chunk of answer.body.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      const { progress, error } = JSON.parse(line);
      if (error) throw new Error(error);
      const percent = Math.floor((progress ?? 1) * 100);
      if (percent === shown) continue;
      shown = percent;
      if (process.stdout.isTTY) process.stdout.write(`\r  Downloading the free writer, 3.4 GB: ${percent}% `);
      else if (percent % 10 === 0) say(`Downloading the free writer: ${percent}%`);
    }
  }
  if (process.stdout.isTTY) console.log();
}

async function setUp() {
  const file = path.join(app, 'local/server.mjs');
  if (!fs.existsSync(path.join(app, 'dist/index.html'))) throw new Error(`There is no built app next to ${file}`);
  if (!has('--no-pin')) {
    try {
      const { pinned } = await addShortcuts({ home, node: process.execPath, app });
      if (has('--upgraded')) await removeShortcuts({ home, previous: true });
      say('There is a shortcut on your desktop.');
      if (pinned) say('It is pinned to the bar at the bottom.');
      else if (process.platform === 'win32')
        say('Windows lets only you pin it: right-click the shortcut and choose Pin to taskbar.');
    } catch (error) {
      say(`The shortcut did not work: ${error.message}`);
    }
  }
  const url = await startApp();
  say(`The app is running at ${url}`);
  if (!process.env.NO_OPEN) openBrowser(url);
  if (has('--no-writer')) return;
  const { writer } = await (await fetch(`${url}local/status`)).json();
  if (writer.state === 'none')
    return say('The free writer does not run on this kind of computer. Everything else does.');
  if (writer.state === 'ready') return say('The free writer is ready.');
  say('You can use the app already. It gets a free writer now, which runs on this computer.');
  try {
    await getWriter(url);
    say('The free writer is ready. You can close this window.');
  } catch {
    say('The free writer did not arrive. The app tries again when you make a video.');
  }
}

await (has('--remove') ? remove() : setUp());
