// Builds the scene into one self-contained page:   node build.mjs
// The Rust kernel must be compiled once:           sh rust/build.sh
//   --out <file>          write somewhere else
//   --without a,b         leave out scene files whose names contain a or b
//   --only a,b            of the scene files, take only those whose names contain a or b
//   --extra <file.js>     also include a scratch script (for tests), after the scene
// A scene file with a syntax error is skipped with a warning, so one broken file never
// stops anyone else from seeing the scene.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve, basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const out = resolve(option('--out') || join(root, 'index.html'));
const list = (n) => (option(n) || '').split(',').filter(Boolean);
const without = list('--without'), only = list('--only');
const js = (dir) => readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => join(dir, f));
const core = js(join(root, 'src', 'core'));
const main = core.filter((f) => basename(f) === '99-main.js');
const scene = js(join(root, 'src', 'scene')).filter((f) => !without.some((w) => basename(f).includes(w)) && (!only.length || only.some((w) => basename(f).includes(w))));
if (option('--extra')) scene.push(resolve(option('--extra')));
const files = [...core.filter((f) => !main.includes(f)), ...scene, ...main];

// One place for light (src/core/07b-evaluate.js): a material that looks at a shadow map, the sun, the sky or the air by itself is refused.
const OWN_LIGHT = /\b(uShadowMap|uShadowZ|uShadowView|uIrradiance|uSunColor|uAirSum|uAirLift|uFogTint|uFogSun|sk_shadow(?:Fast|Looks|Taps)?|sk_farSun|sk_crest|sk_ambient|sk_airLight|sk_surface(?:Shadowed)?|sk_fog|sk_screenAO|sk_cloud|sk_canopy|sk_pinholes)\b/;
for (const file of js(join(root, 'src', 'scene'))) {
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')), at = code.split('\n').findIndex((l) => OWN_LIGHT.test(l));
  if (at >= 0) throw new Error(`${basename(file)}:${at + 1} works out light by itself (${OWN_LIGHT.exec(code.split('\n')[at])[0]}): call evaluateLighting, sk_sunlight or sk_skylight instead`);
}

const wasm = readFileSync(join(root, 'rust', 'kernel.wasm')).toString('base64');
const light = readFileSync(join(root, 'rust-light', 'kernel.wasm')).toString('base64');
// photo textures (CC0), written by tools/pack-assets.py. The shipped page loads them from
// assets/pack.js beside it; test builds elsewhere carry their own copy.
const pack = join(root, 'assets', 'pack.js');
const assets = !existsSync(pack) ? '' : dirname(out) === root ? '<script src="assets/pack.js"></script>' : `<script>\n${readFileSync(pack, 'utf8')}\n</script>`;
const scripts = [`<script>window.SK = window.SK || {}; window.SK.wasmBase64 = '${wasm}'; window.SK.lightWasmBase64 = '${light}';</script>`];
let skipped = 0;
if (assets) scripts.push(assets);
for (const file of files) {
  const code = readFileSync(file, 'utf8');
  /* always src/core/... with forward slashes, whatever the machine's own separator: the workers of 21-ground and 98-journey find their code by this name */
  const name = relative(root, file).split(sep).join('/');
  try { new Function(code); if (/<\/script/i.test(code)) throw new Error('contains a closing script tag'); } catch (err) {
    if (scene.includes(file)) { console.warn(`SKIPPED ${name}: ${err.message}`); skipped++; continue; }
    throw new Error(`${name}: ${err.message}`);
  }
  scripts.push(`<script>\n/* ===== ${name} ===== */\n${code.trimEnd()}\n</script>`);
}
/* the same on every system: those workers pick their scripts out of the page by these names, and without them they start empty and the ground is never built */
for (const n of ['00-math', '01z-heights', '02-layout', '02c-woodplaces']) if (!scripts.some((s) => s.startsWith(`<script>\n/* ===== src/core/${n}.js ===== */`))) throw new Error(`src/core/${n}.js is not in the page under that name: the workers of 21-ground and 98-journey would not find it`);
const css = readFileSync(join(root, 'src', 'style.css'), 'utf8').trimEnd();
const html = readFileSync(join(root, 'src', 'template.html'), 'utf8').replace('/*{{CSS}}*/', () => css).replace('<!--{{SCRIPTS}}-->', () => scripts.join('\n'));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB  ${scripts.length} scripts${skipped ? `, ${skipped} skipped` : ''}`);
