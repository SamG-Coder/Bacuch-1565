// node tools/realism/run.mjs <label> [view,view...]   renders the fixed views, measures them against the owner's pictures
// and against real photographs, prints the scores and adds the run to the page (http://localhost:5191)
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs'; import { execFileSync, spawnSync } from 'node:child_process'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { measure, target, judge } from './metrics.js';
const HERE = dirname(fileURLToPath(import.meta.url)), WORK = process.env.WORK || join((await import('node:os')).tmpdir(), 'bacuch'), OUT = join(WORK, 'realism'), [label, only] = process.argv.slice(2);
const views = JSON.parse(readFileSync(join(HERE, 'views.json'))), want = only ? only.split(',') : null, V = views.filter((v) => !want || want.includes(v.id) || want.includes(v.kind)); mkdirSync(join(OUT, label), { recursive: true });
/* pixels come through Pillow, as they are */
const load = (p) => { const b = execFileSync('python3', ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert("RGBA");sys.stdout.buffer.write(i.size[0].to_bytes(4,"little")+i.size[1].to_bytes(4,"little")+i.tobytes())', p], { maxBuffer: 1e9 }); return measure(b.subarray(8), b.readUInt32LE(0), b.readUInt32LE(4)); };

/* the owner's pictures, measured once; the numbers are kept, the pictures stay where they are */
const ownFile = join(HERE, 'owner.json'); let own = existsSync(ownFile) ? JSON.parse(readFileSync(ownFile)) : null;
if (!own) { own = { woods: ['n2.jpeg', 'n3.jpeg', 'n4.jpeg', 'n5.jpeg'], meadow: ['n7.jpeg', 'n6.jpeg'], village: ['n6.jpeg', 'n8.webp', 'n7.jpeg'] }; for (const k in own) own[k] = own[k].map((f) => ({ f, m: load(join(WORK, 'ref', f)) })); writeFileSync(ownFile, JSON.stringify(own)); }
/* the woods are held against the game the owner named (kcd.json: numbers and addresses, no pictures) */
const kcdFile = join(HERE, 'kcd.json'); if (existsSync(kcdFile)) own.woods = JSON.parse(readFileSync(kcdFile));
const real = JSON.parse(readFileSync(join(HERE, 'real.json'))), T = {}; for (const k of ['woods', 'meadow', 'village']) T[k] = { own: target(own[k].map((x) => x.m)), real: target(real.filter((r) => r.kind === k).map((r) => r.m)) };

if (!process.argv.includes('--again')) {
  const steps = [{ viewport: [1600, 900, 1], url: '?pause=1&hud=0', label: 'boot', eval: '(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return __sk.errors})()' }];
  for (const v of V) steps.push({ label: v.id, eval: `(async()=>{const H=SK.land.height,L=SK.LAYOUT,c=L.centre;${v.eval}})()`, shot: v.id });
  const plan = join(OUT, 'plan.json'); writeFileSync(plan, JSON.stringify({ steps }));
  const r = spawnSync('node', [join(HERE, '../shot.mjs'), 'http://localhost:5188/bohemia/' + (process.env.PAGE || 'index.html'), plan, join(OUT, label)], { encoding: 'utf8' }); const say = r.stdout.split('\n').filter((l) => /^boot|rror|warn|exception/i.test(l)).join('\n').slice(0, 1500); console.log(say); if (!/^boot \[\]/m.test(say)) { console.log('did not open, nothing measured'); process.exit(1); }
}
const file = join(OUT, 'report.json'), rep = existsSync(file) ? JSON.parse(readFileSync(file)) : { runs: [] }; let run = rep.runs.find((r) => r.label === label); if (!run) { run = { label, views: {} }; rep.runs.push(run); }
const off = {};
for (const v of V) { const p = join(OUT, label, v.id + '.png'); if (!existsSync(p)) { console.log('missing', v.id); continue; } const m = load(p), a = judge(m, T[v.kind].own), b = judge(m, T[v.kind].real); run.views[v.id] = { m, own: a, real: b };
  console.log(v.id.padEnd(9), 'owner', String(a.score).padStart(3), ' real', String(b.score).padStart(3), ' ', a.rows.slice(0, 6).map((r) => `${r.k} ${r.ours.toFixed(1)}/${r.want.toFixed(1)}`).join('  ')); for (const r of a.rows) ((off[v.kind] = off[v.kind] || {})[r.k] = off[v.kind][r.k] || []).push(r.ours); }
rep.views = views.map(({ eval: _, ...v }) => v); writeFileSync(file, JSON.stringify(rep));
for (const k in off) { const av = (a) => a.reduce((x, y) => x + y, 0) / a.length, s = Object.values(run.views).length; console.log('\n' + k + ': ours | owner | real'); console.log(Object.keys(off[k]).map((m) => ({ m, o: av(off[k][m]), a: T[k].own[m], b: T[k].real[m] })).sort((x, y) => Math.abs(y.o - y.a[0]) / y.a[1] - Math.abs(x.o - x.a[0]) / x.a[1]).slice(0, 16).map((r) => `${r.m} ${r.o.toFixed(1)} | ${r.a[0].toFixed(1)} | ${r.b[0].toFixed(1)}`).join('\n')); }
for (const kind of ['woods', 'meadow', 'village']) { const r = views.filter((v) => v.kind === kind && run.views[v.id]).map((v) => run.views[v.id]); if (r.length) console.log(kind, 'owner', Math.round(r.reduce((s, x) => s + x.own.score, 0) / r.length), 'real', Math.round(r.reduce((s, x) => s + x.real.score, 0) / r.length)); }
