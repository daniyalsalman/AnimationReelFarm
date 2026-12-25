// Where the app keeps what it downloads. The one command puts the app in this folder too, so that it is all in one place.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PLACES = {
  darwin: () => path.join(os.homedir(), 'Library/Application Support/AnimationFarm'),
  win32: () => path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'AnimationFarm'),
};
const linux = () => path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), '.local/share'), 'animationfarm');

export function homeOf() {
  const around = path.resolve(import.meta.dirname, '../..');
  const mine = path.basename(path.dirname(import.meta.dirname)) === 'app' && fs.existsSync(path.join(around, 'node'));
  return mine ? around : (PLACES[process.platform] ?? linux)();
}
