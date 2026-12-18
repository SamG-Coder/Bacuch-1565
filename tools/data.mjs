// The big files of the game (folder assets/) as they lie in git: GitHub takes no file over 100 MB, so they are cut into parts.
//   node tools/data.mjs join     puts assets/ together from game-data/ (after a fresh clone). Never writes over a file that differs.
//   node tools/data.mjs split    the other way: assets/ into game-data/ (after the assets have changed)
//   node tools/data.mjs check    only checks that game-data/ is whole
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, lstatSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), A = join(root, 'assets'), D = join(root, 'game-data'), LIST = join(D, 'list.json'), PART = 45 * 1024 * 1024;
const FILES = ['trees_hero4.bin', 'floor.bin', 'stones.bin', 'scans.bin', 'pack.js', 'rocks_scanned.bin', 'hory2.bin', 'flora.bin',
  'slama_a.webp', 'slama_b.webp', 'sky_morning.webp', 'sky_day.webp', 'sky_evening.webp',
  ...['road', 'village', 'wood'].map((n) => `loading/${n}.jpg`),
  ...['sv1', 'sv2', 'sv3', 'sv4', 'chor', 'ruch', 'strop', 'madona', 'mikulas', 'kridla', 'kr1', 'kr2', 'rezby'].map((n) => `kostol/${n}.webp`),
  'fonts/manrope-latin-wght-normal.woff2', 'fonts/Manrope-OFL.txt'];
// Not in git: scanned young beeches under a licence that does not allow sharing. The game runs without them.
const LEFT_OUT = ['beech.bin'];
const sha = (b) => createHash('sha256').update(b).digest('hex'), put = (f, b) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); };
const whole = (e) => { const b = Buffer.concat(e.parts.map((p) => readFileSync(join(D, p)))); if (b.length !== e.bytes || sha(b) !== e.sha256) throw new Error(`game-data: ${e.file} is damaged` + (b.includes('\r\n') && sha(Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')) === e.sha256 ? ': git has changed its line endings (core.autocrlf). .gitattributes forbids that; delete the file in game-data/ and run: git checkout -- game-data' : '')); return b; };
const what = process.argv[2];

if (what === 'split') {
  const missing = FILES.filter((f) => !existsSync(join(A, f))); if (missing.length) throw new Error('assets/ is not whole: ' + missing.join(', '));
  if (existsSync(LIST)) for (const e of JSON.parse(readFileSync(LIST, 'utf8')).files) for (const p of e.parts) rmSync(join(D, p), { force: true });      /* only the old parts: notes beside them stay */
  const list = FILES.map((f) => {
    const b = readFileSync(join(A, f)), n = Math.ceil(b.length / PART) || 1, parts = Array.from({ length: n }, (_, i) => (n > 1 ? `${f}.part${i + 1}` : f));
    parts.forEach((p, i) => put(join(D, p), b.subarray(i * PART, (i + 1) * PART))); return { file: f, bytes: b.length, sha256: sha(b), parts };
  });
  put(LIST, JSON.stringify({ left_out: LEFT_OUT, files: list }, null, 1) + '\n');
  console.log(`game-data: ${list.length} files, ${(list.reduce((s, e) => s + e.bytes, 0) / 1048576).toFixed(0)} MB`);
} else if (what === 'join' || what === 'check') {
  const { files } = JSON.parse(readFileSync(LIST, 'utf8'));
  if (what === 'join' && lstatSync(A, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('assets is a link to the assets of another copy; nothing written');
  let made = 0, same = 0; const other = [];
  for (const e of files) {
    const b = whole(e), to = join(A, e.file); if (what === 'check') { same++; continue; }
    if (!existsSync(to)) { put(to, b); made++; } else if (sha(readFileSync(to)) === e.sha256) same++; else other.push(e.file);
  }
  console.log(what === 'check' ? `game-data is whole: ${same} files` : `assets: ${made} written, ${same} already there`);
  if (other.length) { console.error('left as they are, because they differ: ' + other.join(', ')); process.exitCode = 1; }
  if (what === 'join') for (const f of LEFT_OUT) if (!existsSync(join(A, f))) console.log(`${f} is not in git (its licence does not allow sharing): the game runs without the young beeches`);
} else { console.log('node tools/data.mjs join | split | check'); process.exitCode = 1; }
