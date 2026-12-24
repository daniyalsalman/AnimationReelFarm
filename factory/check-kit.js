// Checks the kit folder of a category before it goes into the catalog. tests/kits.test.js runs it for all of them.
// node factory/check-kit.js 3d-explainer
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';

const root = path.resolve(import.meta.dirname, '..');
const LARGEST = 6_000_000; // bytes, for the whole folder
const MOST = 400; // files
const TEXT = /\.(md|js|mjs|cjs|ts|tsx|jsx|py|json|html|css|glsl|sh|ps1|txt|ya?ml|toml|svg)$/;
const NEVER = [
  [/[?&](utm_\w+|ref|aff|via|r)=[\w-]+/i, 'a referral or tracking link'],
  [/\b(sk-(or-v1-)?[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{20,})/, 'a key'],
  [/\/Users\/|\/home\/[a-z]+\/|[A-Z]:\\Users\\/, "somebody's own folder"],
  [/voice.?clon|clon\w* (the |their |his |her )?voice/i, "copying a person's voice"],
];

const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false });
for (const name of ['common', 'kit'])
  ajv.addSchema(JSON.parse(fs.readFileSync(path.join(root, 'schemas', `${name}.schema.json`), 'utf8')));

// In: the folder of a kit   Out: what is wrong with it, as lines. An empty list is a good kit
export function checkKit(dir) {
  const wrong = [];
  const has = (name) => fs.existsSync(path.join(dir, name));
  const files = fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => {
      if (entry.isSymbolicLink()) wrong.push(`${entry.name} is a link to another place`);
      return entry.isFile();
    })
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
  for (const name of ['README.md', 'RECIPE.md', 'kit.json']) if (!has(name)) wrong.push(`${name} is missing`);
  if (!has('kit.json')) return wrong;

  const kit = JSON.parse(fs.readFileSync(path.join(dir, 'kit.json'), 'utf8'));
  const fits = ajv.getSchema('kit.schema.json');
  if (!fits(kit)) wrong.push(...fits.errors.map((e) => `kit.json ${e.instancePath} ${e.message}`));
  for (const name of kit.shared ?? [])
    if (!fs.existsSync(path.join(root, 'factory/shared', name))) wrong.push(`factory/shared/${name} is missing`);
  for (const { name, copied } of kit.tools ?? []) {
    if (!copied) continue;
    if (!has(copied)) wrong.push(`${name}: ${copied} is missing`);
    else if (!files.some((file) => file.startsWith(`${copied}/`) && /licen[sc]e/i.test(path.basename(file))))
      wrong.push(`${name}: ${copied} has no licence file`);
  }
  const bytes = files.reduce((sum, file) => sum + fs.statSync(path.join(dir, file)).size, 0);
  if (bytes > LARGEST) wrong.push(`${bytes} bytes is more than ${LARGEST}`);
  if (files.length > MOST) wrong.push(`${files.length} files is more than ${MOST}`);
  for (const file of files) {
    if (!/^[A-Za-z0-9._/@+-]+$/.test(file)) wrong.push(`${file}: use plain letters in names`);
    if (/node_modules|__pycache__|\.DS_Store/.test(file)) wrong.push(`${file} does not belong in a kit`);
    if (!TEXT.test(file)) continue;
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const [pattern, what] of NEVER)
      if (pattern.test(text)) wrong.push(`${file} has ${what}: ${pattern.exec(text)[0]}`);
    if (!file.endsWith('.md') || /third_party|skills\//.test(file)) continue;
    for (const [, link] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)/g))
      if (!has(path.join(path.dirname(file), link)) && !link.startsWith('../'))
        wrong.push(`${file} points to ${link}, which is missing`);
  }
  return wrong;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wrong = checkKit(path.join(import.meta.dirname, 'by-hand', process.argv[2], 'kit'));
  console.log(wrong.length ? wrong.join('\n') : 'This kit is ready.');
  process.exitCode = wrong.length ? 1 : 0;
}
