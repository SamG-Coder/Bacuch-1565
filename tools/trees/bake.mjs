/* Grows the valley's trees. The skeletons of the broadleaved trees and the pine come from
   ProcThreeTree v1.3 (MIT, (c) 2026 SamG-Coder and contributors,
   https://github.com/SamG-Coder/ProcThreeTree); the spruces are grown here, the way they
   stand in a wood: slim, straight, dead below, short boughs above. On every twig sit small
   bent cards that each carry a leafy spray (sprays.py), so leaves keep their true size.
   node bake.mjs <repo> <outDir>, then sprays.py, then pack.py */
import fs from 'node:fs';
import path from 'node:path';
const [repo, out] = process.argv.slice(2).map((p) => path.resolve(p)), only = process.argv[4];
const M = await import(path.join(repo, 'src/index.js'));
fs.mkdirSync(out, { recursive: true });
/* leaf pictures: which of the generator's leaves, and the greens */
const G = (species, leaf, tips, o) => ({ species, leaf, tips, spots: 0.12, ...o });
const SPECIES = {
  oak: G('English Oak', '#3d5a24', '#7d9440'), linden: G('Small-leaved Lime', '#476b2a', '#8fa64a'), beech: G('European Beech', '#35561f', '#7c9a3c'),
  birch: G('Silver Birch', '#567a33', '#9bb04f'), spruce: G('Norway Spruce', '#20402a', '#4f7038'), pine: G('Scots Pine', '#3d5c34', '#7d9056'),
  willow: G('White Willow', '#5b7640', '#a0b068'), alder: G('Black Alder', '#2f5226', '#6f8c3c'), apple: G('Apple Tree', '#41602c', '#84994a'),
  hazel: G('Common Hazel', '#48692b', '#8ba048'), maple: G('Field Maple', '#3f6127', '#86a044'), ash: G('Golden Ash', '#3c5d2c', '#7f9a4a'),
  rowan: G('European Rowan', '#42602f', '#869a4c'), thorn: G('Blackthorn', '#3c5626', '#758a3c'),
};
/* Everything below is the generator's own tree: its trunk, boughs and twigs, and a leaf card at
   every place where it grew a leaf, turned the way it turned it. n: how many of its leaves stand
   in the near mesh (the rest give their area to those that stay). */
const B = (species, height, o) => ({ species, height, n: 14000, bark: 'oak', ...o });
const TREES = [
  ['oak_a', 'oak', B('English Oak', 15, { seed: 334, radius: 0.55, start: 0.08, spread: 0.6, branches: 30, density: 1.8, n: 26000 })], ['oak_b', 'oak', B('English Oak', 13, { seed: 71, radius: 0.46, spread: 0.6, start: 0.06, branches: 28, bend: 0.85, density: 1.8, n: 24000 })],
  ['linden', 'linden', B('Small-leaved Lime', 20, { seed: 912, radius: 0.8, branches: 42, spread: 0.56, start: 0.1, flare: 1.0, density: 1.8, n: 30000, bark: 'old' })],
  ['linden_b', 'linden', B('Small-leaved Lime', 15, { seed: 37, radius: 0.36, branches: 34, density: 1.7, start: 0.06, n: 28000 })],
  ['beech_a', 'beech', B('European Beech', 21, { start: 0.07, seed: 316, radius: 0.4, density: 1.8, n: 24000, bark: 'smooth' })], ['beech_b', 'beech', B('European Beech', 18, { seed: 58, radius: 0.32, start: 0.06, density: 1.5, n: 26000, bark: 'smooth' })],
  ['hornbeam', 'beech', B('European Hornbeam', 12, { start: 0.04, seed: 3126, radius: 0.24, density: 1.5, n: 14000, bark: 'smooth' })],
  /* most trees of a wood own no crown to speak of: slim poles drawn up to the light, the dead
     still standing, one leaning in its neighbour's arms, one down */
  ['pole_a', 'beech', B('European Beech', 17, { seed: 911, radius: 0.12, start: 0.5, spread: 0.3, branches: 16, n: 11000, bark: 'smooth' })], ['pole_b', 'beech', B('European Hornbeam', 11, { seed: 415, radius: 0.085, start: 0.4, spread: 0.32, branches: 14, n: 9000, bark: 'smooth' })],
  ['mast', 'spruce', B('Norway Spruce', 23, { seed: 321, radius: 0.15, start: 0.6, spread: 0.08, n: 4500, bark: 'fir' })], ['mast_b', 'spruce', B('Norway Spruce', 16, { seed: 877, radius: 0.1, start: 0.55, spread: 0.09, n: 3600, bark: 'fir' })],
  ['leaner', 'spruce', { fir: 1, seed: 61, height: 14, radius: 0.13, start: 2, wide: 1.7, tip: 0.62 }], ['windfall', 'spruce', { fir: 1, seed: 29, height: 15, radius: 0.2, start: 2, wide: 1.7, tip: 1.5 }],
  /* grown up in company: straight, bare for a good part of their height, the crown high */
  ['beech_w', 'beech', B('European Beech', 25, { seed: 1207, radius: 0.28, start: 0.44, spread: 0.4, n: 30000, bark: 'smooth' })], ['beech_x', 'beech', B('European Beech', 22, { seed: 2291, radius: 0.21, start: 0.48, spread: 0.36, lean: 0.05, bend: 0.4, n: 24000, bark: 'smooth' })],
  ['oak_w', 'oak', B('English Oak', 21, { seed: 903, radius: 0.29, start: 0.42, spread: 0.42, n: 30000 })], ['horn_w', 'beech', B('European Hornbeam', 16, { seed: 733, radius: 0.14, start: 0.36, spread: 0.42, lean: 0.07, n: 19000, bark: 'smooth' })],
  ['birch_w', 'birch', B('Silver Birch', 19, { hang: 0.6, seed: 3391, radius: 0.13, start: 0.42, spread: 0.3, lean: 0.04, density: 1.7, n: 18000, bark: 'birch' })],
  ['maple', 'maple', B('Field Maple', 14, { start: 0.05, seed: 518, radius: 0.3, density: 1.8, branches: 28, n: 21000, full: 1.3 })], ['ash', 'ash', B('Golden Ash', 17, { seed: 44, radius: 0.32, start: 0.12, density: 1.8, n: 27000, full: 1.3 })],
  ['birch_a', 'birch', B('Silver Birch', 15, { start: 0.12, hang: 0.75, seed: 6132, radius: 0.16, density: 1.8, branches: 26, n: 22000, bark: 'birch' })], ['birch_b', 'birch', B('Silver Birch', 11, { start: 0.08, hang: 0.75, seed: 87, radius: 0.12, lean: 0.06, density: 1.8, branches: 24, n: 11000, bark: 'birch' })],
  ['spruce_a', 'spruce', B('Norway Spruce', 26, { droop: 0.9, hang: 1.5, seed: 2203, radius: 0.24, start: 0.3, spread: 0.115, n: 13500, full: 0.95, bark: 'fir' })], ['spruce_b', 'spruce', B('Norway Spruce', 21, { droop: 0.9, hang: 1.5, seed: 40, radius: 0.2, start: 0.2, spread: 0.13, n: 13500, full: 0.95, bark: 'fir' })],
  ['spruce_d', 'spruce', B('Norway Spruce', 30, { droop: 0.9, hang: 1.5, seed: 733, radius: 0.28, start: 0.42, spread: 0.1, n: 13500, full: 0.95, bark: 'fir' })], ['spruce_o', 'spruce', B('Norway Spruce', 19, { droop: 0.9, hang: 1.5, seed: 91, radius: 0.26, start: 0.04, n: 13000, bark: 'fir' })],
  ['spruce_c', 'spruce', B('Norway Spruce', 6.5, { seed: 17, radius: 0.08, start: 0.04, n: 5000, bark: 'fir' })], ['snag', 'spruce', { fir: 1, seed: 5, height: 13, radius: 0.2, start: 2, wide: 1.7 }],
  ['pine_a', 'pine', B('Scots Pine', 18, { hang: -0.3, seed: 98, radius: 0.26, start: 0.5, n: 20000, bark: 'pine' })], ['pine_b', 'pine', B('Scots Pine', 13, { hang: -0.3, seed: 401, radius: 0.22, start: 0.4, bend: 0.5, lean: 0.1, n: 17000, bark: 'pine' })],
  ['willow', 'willow', B('White Willow', 11, { hang: 0.9, seed: 137, radius: 0.4, start: 0.07, density: 1.6, n: 17000 })], ['alder', 'alder', B('Black Alder', 13, { start: 0.07, seed: 16227, radius: 0.2, density: 1.6, n: 20000 })],
  ['apple_a', 'apple', B('Apple Tree', 5.2, { seed: 20588, radius: 0.15, n: 10000 })], ['apple_b', 'apple', B('Apple Tree', 4.4, { seed: 77, radius: 0.14, bend: 0.8, n: 9000 })],
  ['rowan', 'rowan', B('European Rowan', 7, { start: 0.1, seed: 640, radius: 0.1, n: 9000, bark: 'smooth' })],
  ['hazel_a', 'hazel', B('Common Hazel', 4.0, { seed: 12, n: 7000, bark: 'smooth' })], ['hazel_b', 'hazel', B('Common Hazel', 3, { seed: 31, n: 6000, bark: 'smooth' })],
  ['thorn_a', 'thorn', B('Blackthorn', 2.9, { seed: 207, n: 7000 })], ['thorn_b', 'thorn', B('Blackthorn', 2.1, { seed: 64, n: 5500 })],
];
const names = Object.keys(SPECIES), meta = { species: names, trees: [] };
const save = (name, data) => fs.writeFileSync(path.join(out, name), Buffer.from(data.buffer, data.byteOffset, data.byteLength));
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v) => { f32[0] = v; const x = u32[0], s = (x >>> 16) & 0x8000; const e = ((x >>> 23) & 255) - 112; if (e <= 0) return s; if (e > 30) return s | 0x7bff; return s | (e << 10) | ((x >>> 13) & 1023); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const along = (pts, t) => { const x = Math.min(0.9999, Math.max(0, t)) * (pts.length - 1), i = Math.floor(x), f = x - i; return pts[i].map((v, k) => v + (pts[i + 1][k] - v) * f); };
const lineLen = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += len(sub(p[i], p[i - 1])); return l; };

/* centre lines and radii out of the generator's rings, and its leaves as they stand: foot,
   direction, the way across, length and width */
const grown = (o) => {
  const { n: near, bark, hang, full, droop, ...recipe } = o, t = M.grow(recipe), G = t.wood.lodGrids, P = t.wood.attributes.position, list = []; let s = 0;
  for (let i = 0; i < G.length; i += 3) {
    const [rows, cols, level] = [G[i], G[i + 1], G[i + 2]], pts = [], rad = [], skip = level === 1 && rows > 12 ? 5 : 0;   /* five rings that only weld a bough to the trunk */
    for (let y = skip; y <= rows; y++) { const c = [0, 0, 0]; let R = 0; for (let k = 0; k < cols; k++) { const q = s + y * (cols + 1) + k; c[0] += P.getX(q) / cols; c[1] += P.getY(q) / cols; c[2] += P.getZ(q) / cols; } for (let k = 0; k < cols; k++) { const q = s + y * (cols + 1) + k; R += Math.hypot(P.getX(q) - c[0], P.getY(q) - c[1], P.getZ(q) - c[2]) / cols; } pts.push(c); rad.push(R); }
    s += (rows + 1) * (cols + 1);
    if (level === 0) { /* a tall trunk needs its rings where it bends and flares, not all 73 */ const keep = []; for (let y = 0; y <= rows; y++) if (y < 8 || y % 4 === 0 || y === rows) keep.push(y); list.push({ level, pts: keep.map((y) => pts[y]), rad: keep.map((y) => rad[y]) }); } else list.push({ level, pts, rad });
  }
  const L = t.foliage.attributes.position, U = t.foliage.attributes.uv, cards = [], q = (k) => [L.getX(k), L.getY(k), L.getZ(k)], mix = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  for (let k = 0; k + 5 < L.count; k += 6) { const at = mix(q(k), q(k + 2)), end = mix(q(k + 3), q(k + 5)), side = sub(q(k + 2), q(k)), d = sub(end, at); cards.push({ at, d: norm(d), size: len(d), wide: len(side), side: norm(side), n: norm(cross(norm(side), norm(d))), gen: 1 }); }
  t.wood.dispose(); t.foliage.dispose(); return { list, cards };
};
const leafy = (o, r) => {
  const g = grown(o), limbs = g.list.filter((l) => !l.level || Math.max(...l.pts.map((p) => p[1])) > (o.height > 5 ? 1 : 0.35)); let cards = g.cards;   /* its stubby surface roots look like thorns: the foot is shaped further down */
  /* a bough grows out of the wood's middle: its line is led back to the axis of what bears it,
     never wider there than the bearer, so no cut end shows */
  for (const b of limbs) {
    if (!b.level) continue; const p0 = b.pts[0]; let best = null;
    for (const q of limbs) { if (q.level >= b.level || q === b) continue; for (let i = 0; i + 1 < q.pts.length; i++) { const d = sub(q.pts[i + 1], q.pts[i]), l2 = dot(d, d) || 1, t = Math.max(0, Math.min(1, dot(sub(p0, q.pts[i]), d) / l2)), c = add(q.pts[i], d, t), R = q.rad[i] + (q.rad[i + 1] - q.rad[i]) * t, e = len(sub(p0, c)) - R; if (!best || e < best.e) best = { e, c, R, dir: norm(d) }; } }
    if (!best) continue; const out = len(sub(p0, best.c)), cap = best.R * (b.level === 1 ? 0.62 : 0.7);
    for (let i = 0; i < b.rad.length; i++) { const near = Math.max(0, 1 - lineLen(b.pts.slice(0, i + 1)) / (best.R * 2.5 + 0.05)); b.rad[i] = Math.min(b.rad[i], cap * (1 + (1 - near) * 0.25)); }
    if (out > best.R * 0.25) { const r0 = b.rad[0]; b.pts[0] = add(add(best.c, sub(p0, best.c), 0.42), best.dir, -r0 * 0.5); b.rad[0] = r0 * 0.86; b.pts.unshift(add(best.c, best.dir, -Math.min(out, best.R) - r0 * 1.6)); b.rad.unshift(r0 * 0.4); b.led = 1; }
  }
  for (const b of limbs) if (b.level === 1 && o.height > 8) b.rad = b.rad.map((q, i) => Math.max(q * 1.12, 0.05 * (1 - 0.75 * i / b.rad.length))); else if (b.level === 2) b.rad = b.rad.map((q, i) => Math.max(q * 1.15, (o.height > 8 ? 0.026 : 0.012) * (1 - 0.55 * i / b.rad.length))); else if (b.level === 3) b.rad = b.rad.map((q, i) => Math.max(q, 0.0065 * (1 - 0.5 * i / b.rad.length)));   /* a bearing twig is never too thin to see */
  /* a few shoots always run far out on their own and read as leaves hanging in the air: leaves
     with hardly a neighbour go, and the twigs that only bore them */
  const E = Math.max(0.5, o.height / 18), near = new Map(), id = (p) => Math.floor(p[0] / E + 200) * 160000 + Math.floor(p[1] / E + 20) * 400 + Math.floor(p[2] / E + 200);
  for (const c of cards) { c.k = id(c.at); near.set(c.k, (near.get(c.k) || 0) + 1); }
  const around = (k) => { let s = 0; for (const x of [-160000, 0, 160000]) for (const y of [-400, 0, 400]) for (const z of [-1, 0, 1]) s += near.get(k + x + y + z) || 0; return s; };
  for (const c of cards) c.crowd = around(c.k); const sorted = cards.map((c) => c.crowd).sort((a, b) => a - b), least = sorted[Math.floor(sorted.length * 0.5)] * 0.2; cards = cards.filter((c) => c.crowd >= least);
  for (const b of limbs) if (b.level === 3 && around(id(b.pts.at(-1))) < least) b.gone = 1;
  /* a spruce ends in a point: towards the top the sprays get short and few */
  if (o.bark === 'fir') cards = cards.filter((c) => { const u = c.at[1] / o.height, s = Math.max(0.3, Math.min(1, (1.02 - u) * 2.6)); c.size *= s; c.wide *= s; const a = along(limbs[0].pts, Math.max(0, Math.min(1, u))); return Math.hypot(c.at[0] - a[0], c.at[2] - a[2]) < Math.max(0.12, (1 - u) * o.height * 0.16 + 0.15) && r() < 0.35 + 0.65 * s; });
  /* fewer, each a little larger, evenly thinned */
  const keep = Math.min(1, o.n / cards.length), grow = keep ** -0.5 * (o.full || 1.12); cards = cards.filter(() => r() < keep); for (const c of cards) { c.size *= grow; c.wide *= grow; }
  /* a real twig holds its leaves flat to the light: left and right in one plane, the next twig's
     plane a hand lower, like shingles. Every leaf is turned into the plane of the twig that
     bears it, only a little askew */
  const twigs = limbs.filter((l) => l.level === 3 && !l.gone), G = Math.max(0.5, o.height / 16), cells = new Map(), kc = (p) => Math.floor(p[0] / G + 200) * 160000 + Math.floor(p[1] / G + 20) * 400 + Math.floor(p[2] / G + 200);
  const top = limbs[0].pts.at(-1), axis = [top[0] * 0.5, 0, top[2] * 0.5];
  for (const b of twigs) {
    const d = norm(sub(b.pts.at(-1), b.pts[0])), mid = b.pts[b.pts.length >> 1], out = norm([mid[0] - axis[0], 0, mid[2] - axis[2]]), hang = o.hang ?? 0.3;
    /* the plane holds the twig, faces up and a little outwards */
    let up = add([0, 1, 0], out, 0.25 + 0.5 * r()); up = add(up, d, -dot(up, d)); if (len(up) < 0.25) up = add(out, d, -dot(out, d)); up = norm(add(norm(up), [r() - 0.5, r() - 0.5, r() - 0.5], 0.75)); up = norm(add(up, d, -dot(up, d)));
    b.bare = r() < 0.012;
    b.fan = { d, up, side: cross(up, d), hang }; for (const p of b.pts) { const k = kc(p); cells.has(k) ? cells.get(k).push([p, b]) : cells.set(k, [[p, b]]); }
  }
  /* an old spruce hangs: from every bough the twigs drop like a fringe, longest half way out */
  const f_ = (b) => b.fan.d;
  if (o.droop) for (const b of twigs) { b.long = lineLen(b.pts); b.drop = b.long * o.droop * (0.45 + 0.75 * r()) * Math.min(1, Math.max(0, (o.height * 0.96 - b.pts[0][1]) / (o.height * 0.3))); }
  for (const c of cards) {
    let best = 1e9, b = null; const k = kc(c.at); for (const x of [-160000, 0, 160000]) for (const y of [-400, 0, 400]) for (const z of [-1, 0, 1]) for (const [p, q] of cells.get(k + x + y + z) || []) { const e = len(sub(p, c.at)); if (e < best) { best = e; b = q; } }
    if (b && b.drop) { const t = Math.max(0, Math.min(1, dot(sub(c.at, b.pts[0]), f_(b)) / (b.long || 1))); c.at = add(c.at, [0, -1, 0], b.drop * t ** 1.6); }
    if (!b) continue; const f = b.fan, sd = dot(sub(c.at, b.pts[0]), f.side) + dot(c.d, f.side) * 0.3 > 0 ? 1 : -1, open = 0.5 + r() * 0.65;
    c.twig = b; { const l = lineLen(b.pts) || 1; c.u = Math.max(0, Math.min(1, dot(sub(c.at, b.pts[0]), f_(b)) / l)); }
    if (b.bare) { c.off = 1; continue; }
    c.d = norm(add(add(f.d.map((v) => v * Math.cos(open)), f.side, sd * Math.sin(open)), add([0, -f.hang * (0.4 + r()), 0], [r() - 0.5, r() - 0.5, r() - 0.5], 0.3)));
    c.n = norm(add(f.up, [r() - 0.5, r() - 0.5, r() - 0.5], 0.85)); c.side = norm(cross(c.d, c.n)); c.n = cross(c.side, c.d);
  }
  /* A crown is not a ball of leaves but a company of boughs, each a small rounded mass with its own
     lit back and dark belly, and air between them. The twigs are gathered into such masses, large
     and small; every mass is drawn a little together, so the sky comes in round it, and every leaf
     is told how it lies on it: that is the normal it is lit with and the shade it stands in */
  if (o.bark !== 'fir' && twigs.length > 20) {
    const flat = { 'European Beech': 1.75, 'European Hornbeam': 1.6, 'Silver Birch': 0.85, 'White Willow': 0.7, 'Scots Pine': 1.7 }[o.species] || 1.35, R = Math.max(0.3, Math.min(1.45, o.height * 0.078)), P = [1, flat, 1];
    const mids = twigs.map((b) => b.pts.at(-1)), far2 = (p, q) => { let s = 0; for (let k = 0; k < 3; k++) s += ((p[k] - q[k]) * P[k]) ** 2; return s; };
    const gather = (pts, rad) => {
      /* seeds a mass apart, then each moved to the middle of what is nearest to it */
      const C = []; const ord = pts.map((p) => [r(), p]).sort((x, y) => x[0] - y[0]); for (const [, p] of ord) if (C.every((c) => far2(c, p) > rad * rad * 2.1)) C.push(p.slice());
      let who = []; for (let it = 0; it < 7; it++) { who = pts.map((p) => { let b = 0, e = 1e9; C.forEach((c, i) => { const d = far2(c, p); if (d < e) { e = d; b = i; } }); return b; }); const S = C.map(() => [0, 0, 0, 0]); pts.forEach((p, i) => { const s = S[who[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }); S.forEach((s, i) => { if (s[3]) C[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); }
      return { C, who };
    };
    const small = gather(mids, R), large = gather(small.C, R * 2.15), pull = [0.36, 0.42, 0.36], PULL = 0.06, tone = small.C.map(() => [0.86 + r() * 0.26, (r() - 0.5) * 0.12]), bald = small.C.map((c) => c[1] < o.height * 0.74 && r() < (o.height > 8 ? 0.1 : 0.03));
    small.C.forEach((c, i) => { const L_ = large.C[large.who[i]]; small.C[i] = { c, L: L_, to: c.map((v, k) => v + (L_[k] - v) * PULL) }; });
    const moved = (b, i, p, u) => { const m = small.C[small.who[i]], k = u ** 0.8; return p.map((v, a) => v + (m.to[a] - m.c[a] + (m.c[a] - v) * pull[a]) * k); };
    twigs.forEach((b, i) => { b.mass = i; });
    const reach = small.C.map(() => []);
    for (const c of cards) { if (!c.twig) continue; c.at = moved(c.twig, c.twig.mass, c.at, 0.35 + 0.65 * c.u); const m = small.C[small.who[c.twig.mass]], e = add(c.at, c.d, c.size * 0.5); c.rel = sub(e, m.to).map((v, k) => v * P[k]); reach[small.who[c.twig.mass]].push(len(c.rel)); c.big = sub(e, m.L); }
    twigs.forEach((b, i) => { const n = b.pts.length - 1; b.pts = b.pts.map((p, k) => moved(b, i, p, k / n)); });
    for (const c of cards) if (c.twig && bald[small.who[c.twig.mass]] && r() < 0.9) c.off = 1;
    const size = reach.map((v) => { v.sort((x, y) => x - y); return Math.max(R * 0.35, v[Math.floor(v.length * 0.9)] || R); });
    for (const c of cards) { if (!c.rel) continue; const rad = size[small.who[c.twig.mass]], q = c.rel.map((v) => v / rad), l = len(q); /* stragglers between the masses are few */ if (l > 1.25 && r() < 0.7) c.off = 1;
      const bl = len(c.big) || 1; c.dome = add(q.map((v) => v * 0.85), c.big.map((v) => v / Math.max(bl, R * 1.6)), 0.5); c.depth = Math.min(1, l); c.tone = tone[small.who[c.twig.mass]];
      /* sprays point away from the middle of their bough and up to the light: that is what gives a
         crown its feathered edge instead of a clipped one */
      const ql = norm(q); c.d = norm(add(add(c.d.map((v) => v * 0.62), ql, 0.62 * Math.min(1, l)), [0, 1, 0], o.hang > 0.5 ? -0.3 : 0.26)); c.side = norm(cross(c.d, c.n)); c.n = cross(c.side, c.d); c.out = norm([c.at[0] - axis[0], 0, c.at[2] - axis[2]]); }
  }
  for (const b of twigs) if (b.drop) b.pts = b.pts.map((p, i) => add(p, [0, -1, 0], b.drop * (i / (b.pts.length - 1)) ** 1.6));
  /* here and there a twig has died: it stands out of the leaves, forked and bare */
  for (const b of twigs) if (b.bare) {
    const L = lineLen(b.pts), f = b.fan; b.rad = b.rad.map((q, i) => Math.max(q, 0.011 * (1 - 0.6 * i / b.rad.length)));
    for (let k = 0, sd = 1; k < 4; k++, sd = -sd) { const u = 0.28 + 0.17 * k + r() * 0.08, at = along(b.pts, u), d = norm(add(add(f.d, f.side, sd * (0.55 + r() * 0.4)), f.up, (r() - 0.4) * 0.5)), l = L * (0.5 - 0.08 * k) * (0.7 + r() * 0.5), m = add(at, d, l * 0.5), e = add(add(m, d, l * 0.4), f.d, l * 0.16); limbs.push({ level: 3, fork: 1, pts: [at, m, e], rad: [0.0075, 0.005, 0.0025] }); }
  }
  cards = cards.filter((c) => !c.off); for (let i = limbs.length - 1; i >= 0; i--) if (limbs[i].gone) limbs.splice(i, 1);
  if (o.bark !== 'fir' && cards.length) { finish(limbs, cards, o, r); sway_(limbs, cards, o); }
  return { limbs, cards };
};
/* How far the nearest leaf is from a point */
const nearer = (cards, G = 0.5) => {
  const M_ = new Map(), k = (x, y, z) => (x + 500) * 1e6 + (y + 100) * 1e3 + z + 500, f = (v) => Math.floor(v / G), put = (c) => { for (const t of [0.15, 0.6]) { const p = add(c.at, c.d, c.size * t), q = k(f(p[0]), f(p[1]), f(p[2])); M_.has(q) ? M_.get(q).push([p, c]) : M_.set(q, [[p, c]]); } };
  for (const c of cards) put(c);
  return { put, at: (p) => { let e = 9, b = null; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const [q, c] of M_.get(k(f(p[0]) + x, f(p[1]) + y, f(p[2]) + z)) || []) { const d = len(sub(p, q)); if (d < e) { e = d; b = c; } } return [e, b]; } };
};
/* No bough ends as a bare stake: its outer part is a twig like any other and carries leaves to the
   very tip, and what still has none round it is cut back to where they begin */
const finish = (limbs, cards, o, r) => {
  const near = nearer(cards), mean = cards.reduce((a, c) => a + c.size, 0) / cards.length; let added = 0, cut = 0;
  for (const l of limbs) { if (l.level === 3 || l.bare || l.fork || l.dead) continue;
    const L = lineLen(l.pts), from = l.level === 0 ? 0.9 : l.level === 1 ? 0.5 : 0.35; if (L < 0.3) continue;
    /* thinning like a whip towards the end */
    l.rad = l.rad.map((q, i) => { const u = i / (l.rad.length - 1); return u > 0.45 ? Math.max(0.004, q * (1 - 0.86 * ((u - 0.45) / 0.55) ** 1.1)) : q; });
    for (let s = from * L, sd = 1; s <= L; s += mean * (0.3 + 0.25 * r()), sd = -sd) { const u = Math.min(0.999, s / L), at = along(l.pts, u), [e, c] = near.at(at); if (!c || (e < mean * 0.35 && u < 0.93)) continue;
      const d0 = norm(sub(along(l.pts, Math.min(0.999, u + 0.04)), along(l.pts, u - 0.06))), side = norm(cross([0, 1, 0], d0)), open = u > 0.93 ? (r() - 0.5) * 0.7 : 0.45 + r() * 0.6, d = norm(add(add(d0.map((v) => v * Math.cos(open)), side, sd * Math.sin(open)), [0, 1, 0], 0.18 + (r() - 0.5) * 0.5));
      const n_ = norm(add([0, 1, 0], [r() - 0.5, r() - 0.5, r() - 0.5], 0.9)), sn = norm(cross(d, n_)), q = { ...c, at, d, side: sn, n: cross(sn, d), size: mean * (0.85 + r() * 0.35), wide: mean * (0.85 + r() * 0.35) * c.wide / c.size, first: 1 }; cards.push(q); near.put(q); added++; } }
  for (const l of limbs) { if (l.bare || l.fork || l.dead) continue; const least = l.level === 0 ? Math.floor(l.pts.length * 0.8) : l.level === 1 ? 3 : 2; let n = l.pts.length; while (n > least && near.at(l.pts[n - 1])[0] > 0.3) n--;
    if (n < l.pts.length) { cut++; l.pts = l.pts.slice(0, n); l.rad = l.rad.slice(0, n); l.rad = l.rad.map((q, i) => { const u = i / (n - 1 || 1); return u > 0.35 ? q * (1 - 0.8 * (u - 0.35) / 0.65) : q; }); l.rad[n - 1] = Math.min(l.rad[n - 1], 0.006); }
    if (l.level === 3 && near.at(l.pts[l.pts.length >> 1])[0] > 0.3) l.gone = 1; }
  for (let i = limbs.length - 1; i >= 0; i--) if (limbs[i].gone) limbs.splice(i, 1);
  if (process.env.CUTS) console.log(o.species, 'tip sprays', added, 'cut', cut, 'of', limbs.length);
};
/* No bough is straight: it has turned towards gaps and away from shade for a hundred years. The
   whole crown, wood and leaves together, is bent by one slow and one quick wave; near the stem and
   near the ground hardly at all */
const sway_ = (limbs, cards, o) => {
  const stem = limbs[0].pts, R = rng((o.seed || 1) + 77), ph = Array.from({ length: 18 }, () => R() * 6.283), big = Math.min(1, o.height / 14), w = 2.1 * (0.55 + 0.45 * big);
  const wave = (p, f, k) => [Math.sin(p[1] * f * 1.1 + p[2] * f * 0.8 + ph[k]) + Math.sin(p[2] * f * 1.7 - p[0] * f * 0.6 + ph[k + 1]), 0.8 * (Math.sin(p[0] * f * 1.2 + p[2] * f + ph[k + 2]) + Math.sin(p[0] * f * 1.9 - p[2] * f * 1.3 + ph[k + 3])), Math.sin(p[0] * f + p[1] * f * 0.9 + ph[k + 4]) + Math.sin(p[1] * f * 1.6 + p[0] * f * 0.7 + ph[k + 5])];
  const bent = (p) => { let e = 1e9; for (const q of stem) e = Math.min(e, Math.hypot(p[0] - q[0], (p[1] - q[1]) * 0.35, p[2] - q[2])); const k = (0.14 + 0.86 * Math.min(1, Math.max(0, e - 0.15) / 1.6)) * Math.min(1, Math.max(0, p[1]) / 2.5) * big; return add(add(add(p, wave(p, 6.283 / (w * 2.4), 0), 0.2 * k), wave(p, 6.283 / (w * 0.85), 6), 0.06 * k), wave(p, 6.283 / 0.55, 12), 0.011 * Math.min(1, e)); };      /* and one so short that every shoot turns a little at each bud */
  const seen = new Map(), once = (p) => { if (!seen.has(p)) seen.set(p, bent(p)); return seen.get(p); };
  for (const l of limbs) l.pts = l.pts.map(once); for (const c of cards) { const a = bent(c.at), e = bent(add(c.at, c.d, c.size)); c.d = norm(sub(e, a)); c.at = a; c.side = norm(cross(c.d, c.n)); c.n = cross(c.side, c.d); }
};
/* a spruce among spruces */
const fir = (o, r) => {
  const H = o.height, limbs = [], cards = [], N = 18, a0 = r() * 6.28, pts = [], rad = [], bow = 0.05 + r() * 0.12;
  for (let i = 0; i <= N; i++) { const t = (i / N) ** 1.25, y = t * H; pts.push([Math.cos(a0 + t * 2.4) * bow * t * 2, y, Math.sin(a0 + t * 2) * bow * t * 2]); rad.push(o.radius * ((1 - t) ** 0.82 * 0.97 + 0.03) * (1 + 0.5 * Math.exp(-y / 0.35))); }
  if (o.start > 1) { for (let i = 0; i <= N; i++) rad[i] = o.radius * (1 - 0.6 * i / N) * (1 + 0.5 * Math.exp(-pts[i][1] / 0.35)); }
  limbs.push({ level: 0, pts, rad });
  const trunk = (y) => { let i = 0; while (i < N - 1 && pts[i + 1][1] < y) i++; const f = (y - pts[i][1]) / (pts[i + 1][1] - pts[i][1]); return [add(pts[i], sub(pts[i + 1], pts[i]), f), rad[i] + (rad[i + 1] - rad[i]) * f]; };
  /* below the crown: dry snapped-off branches, hanging a little */
  const bare = Math.min(o.start, 0.97) * H; let a = r() * 6.28;
  for (let y = 1.3 + r(); y < bare; y += (o.start > 1 ? 0.2 : 0.3) + r() * 0.42) { a += 2.2 + r(); const [c, R] = trunk(y), L = (0.25 + r() ** 2 * 1.5) * (0.6 + 0.6 * y / bare) * (o.start > 1 ? 1.3 : 1), p = [c], dir = [Math.cos(a), -0.12 - r() * 0.3, Math.sin(a)]; for (let k = 1; k <= 3; k++) p.push(add(add(c, dir, L * k / 3), [0, -1, 0], (k / 3) ** 2 * L * 0.16)); limbs.push({ level: 2, dead: 1, pts: p, rad: [0.013 + R * 0.05, 0.01, 0.007, 0.0035] }); if (L > 0.7) for (const sd of [-1, 1]) if (r() < 0.75) { const e = p[1 + (r() < 0.5 ? 1 : 0)], q = [Math.cos(a + sd * 0.8), -0.3, Math.sin(a + sd * 0.8)]; limbs.push({ level: 3, dead: 1, pts: [e, add(e, q, L * 0.2), add(e, q, L * 0.42)], rad: [0.006, 0.004, 0.002] }); } }
  if (o.start < 1) for (let y = Math.max(0.25, bare - 0.4); y < H - 0.15;) {
    const t = (y - bare) / (H - bare), n = Math.round(4 + 2 * r() - t), reach = o.wide * Math.min(1, Math.max(0.06, (1 - t) ** 0.85 * 1.06)) * (0.62 + 0.38 * Math.min(1, Math.max(0, t) / 0.16 + (o.start < 0.1 ? 1 : 0)));
    for (let k = 0; k < n; k++) {
      const yaw = a + (k / n) * 6.283 + (r() - 0.5) * 0.6, L = reach * (0.66 + r() * 0.42), [c, R] = trunk(y + (r() - 0.5) * 0.16), pitch = -0.42 + t * 1.15 + (r() - 0.5) * 0.14, p = [c], S = 5; let q = c;
      /* out, down under its own weight, and up again at the tip */
      for (let i = 1; i <= S; i++) { const u = i / S, e = pitch - Math.sin(u * 2.2) * 0.3 * (1 - t) + u * u * 0.5; q = add(q, [Math.cos(yaw + u * 0.1) * Math.cos(e), Math.sin(e), Math.sin(yaw + u * 0.1) * Math.cos(e)], L / S); p.push(q); }
      const limb = { level: 2, pts: p, rad: p.map((_, i) => (0.008 + R * 0.085) * (1 - 0.8 * i / S)) }; limbs.push(limb);
      let sd = r() < 0.5 ? -1 : 1;
      for (let s = Math.min(L * 0.22, 0.5); s < L * 0.97; s += 0.15 + 0.07 * r()) { const u = s / L, at = along(p, u), d0 = norm(sub(along(p, u + 0.1), along(p, u - 0.1))), side = norm(cross([0, 1, 0], d0)); sd = -sd; const open = 0.72 + r() * 0.35, z = Math.min(0.95, (0.34 + 0.6 * (1 - u) * Math.min(1, L / 1.8)) * (0.8 + r() * 0.4)); cards.push({ at, d: norm(add(add(d0.map((v) => v * Math.cos(open)), side, sd * Math.sin(open)), [0, -1, 0], 0.12 + 0.35 * r())), size: z, n: norm(add([0, 1, 0], side, (r() - 0.5) * 0.7 + sd * 0.25)), limb, bend: 0.12 + r() * 0.14 }); }
      cards.push({ at: along(p, Math.max(0.3, 1 - 0.55 / L)), d: norm(sub(p[S], along(p, 0.6))), size: Math.min(0.8, L * 0.8 + 0.16), n: [0, 1, 0], limb, bend: 0.04, first: 1 });
    }
    a += 0.7; y += 0.27 + 0.2 * r() - 0.1 * t;
  }
  if (o.start < 1) for (let k = 0; k < 4; k++) cards.push({ at: [pts[N][0], H - 0.45, pts[N][2]], d: norm([Math.cos(k * 1.57) * 0.3, 1, Math.sin(k * 1.57) * 0.3]), size: 0.6, n: [Math.cos(k * 1.57), 0.3, Math.sin(k * 1.57)], limb: limbs[0], bend: 0, first: 1 });
  return { limbs, cards };
};

for (const [i, k] of names.entries()) {
  if (only === 'x') break;
  const n = 512, m = M.generateMaps({ ...SPECIES[k], resolution: n, barkResolution: n }, 'leaf'), c = new Uint8Array(m.albedo.image.data), nn = m.normal.image.data, o = m.orm.image.data, s = new Uint8Array(n * n * 4);
  for (let p = 0; p < n * n; p++) { s[p * 4] = nn[p * 4]; s[p * 4 + 1] = nn[p * 4 + 1]; s[p * 4 + 2] = o[p * 4 + 1]; s[p * 4 + 3] = Math.max(1, o[p * 4]); }
  save(`${k}_leaf_c.raw`, c); save(`${k}_leaf_s.raw`, s);
}
/* bark: a photographed one, how far it repeats, and its tint */
const BARK = { oak: ['bark_oak', [0.4, 0.42, 0.43]], old: ['bark_oak', [0.36, 0.385, 0.4]], smooth: ['plaster_white', [0.185, 0.19, 0.18]] /* painted over as beech skin by the shader */, birch: ['bark_birch', [0.72, 0.71, 0.68]], pine: ['bark_spruce', [0.66, 0.62, 0.58]], fir: ['bark_spruce', [0.46, 0.62, 0.74]] };
for (const [name, sp, o] of TREES) {
  const r = rng(o.seed + 5), { limbs, cards } = o.fir ? fir(o, r) : leafy(o, r);
  if (o.tip) { const c = Math.cos(o.tip), s = Math.sin(o.tip), up = o.tip > 1.2 ? o.radius * 0.8 : 0, seen = new Set(); for (const l of limbs) for (const p of l.pts) if (!seen.has(p)) { seen.add(p); const [x, y] = p; p[0] = x * c + y * s; p[1] = y * c - x * s + up; } }
  let height = 0, bot = 1e9, rad = 0; const ctr = [0, 0, 0];
  const body = cards.length ? cards : limbs.map((l) => ({ at: l.pts.at(-1), d: [0, 0, 0], size: 0 }));
  for (const c of body) { const e = add(c.at, c.d, c.size * 0.6); height = Math.max(height, e[1]); bot = Math.min(bot, e[1]); ctr[0] += e[0] / body.length; ctr[2] += e[2] / body.length; }
  height = Math.max(height, limbs[0].pts.at(-1)[1]);
  const spread = body.map((c) => Math.hypot(c.at[0] + c.d[0] * c.size - ctr[0], c.at[2] + c.d[2] * c.size - ctr[2])).sort((p, q) => p - q); rad = spread[Math.floor(spread.length * 0.995)];
  /* how closed the crown is round a point, and which way out is */
  const cell = Math.max(0.3, height / 36), grid = new Map(), key = (x, y, z) => (Math.floor(x / cell) + 200) * 160000 + (Math.floor(y / cell) + 20) * 400 + Math.floor(z / cell) + 200;
  for (const c of cards) for (const u of [0.25, 0.75]) { const e = add(c.at, c.d, c.size * u), k = key(...e); grid.set(k, (grid.get(k) || 0) + c.size * c.size * (c.gen ? 0.13 : 0.28) / (cell * cell)); }
  const dirs = [[0, 1, 0, 2], [0.7, 0.7, 0, 1.2], [-0.7, 0.7, 0, 1.2], [0, 0.7, 0.7, 1.2], [0, 0.7, -0.7, 1.2], [1, 0.1, 0, 0.6], [-1, 0.1, 0, 0.6], [0, 0.1, 1, 0.6], [0, 0.1, -1, 0.6], [0, -1, 0, 0]];
  const look = (p) => { let s = 0, w = 0; const g = [0, 0, 0]; for (const d of dirs) { let f = 0; for (let t = 0.8; t < 8; t++) f += (grid.get(key(p[0] + d[0] * t * cell, p[1] + d[1] * t * cell, p[2] + d[2] * t * cell)) || 0) * (1 - t / 11); const v = Math.exp(-f * 0.5); s += v * d[3]; w += d[3]; for (let k = 0; k < 3; k++) g[k] += d[k] * v; } return [s / w, norm(g)]; };
  const crown = [ctr[0], bot + (height - bot) * 0.42, ctr[2]];
  const info = { name, species: names.indexOf(sp), height, radius: rad, crown, crownY: [bot, height], trunk: o.radius || 0.05, bark: BARK[o.fir ? 'fir' : o.bark][0], barkTint: BARK[o.fir ? 'fir' : o.bark][1], scale: 0, levels: [] };
  const S = (info.scale = Math.max(height, rad) * 1.15 / 32767), sway = (p) => Math.min(1, Math.hypot(p[0] - ctr[0], p[2] - ctr[2]) / Math.max(rad, 1) * 0.7 + 0.5 * (p[1] / height) ** 2);
  for (const c of cards) { [c.ao, c.g] = look(add(c.at, c.d, c.size * 0.55)); c.ao0 = c.ao; if (c.dome) { const t = Math.max(0, Math.min(1, (c.dome[1] * 1.15 + dot(c.dome, c.out) * 0.4 + 0.75) / 1.6)), deep = 0.55 + 0.45 * (c.depth ?? 1); c.ao = Math.min(1, c.ao * 1.2) * (0.34 + 0.66 * t * t * (3 - 2 * t)) * deep; } c.id = Math.floor(r() * 128); c.tile = Math.floor(r() * 4); c.flip = r() < 0.5; c.roll = r(); c.age = r(); }
  /* leaves live where light is: the inside of a crown is limbs and air */
  if (o.bark !== 'fir' && !o.fir && cards.length) { const s_ = cards.map((c) => c.ao0).sort((a, b) => a - b), q_ = s_[Math.floor(s_.length * 0.2)]; for (let i = cards.length - 1; i >= 0; i--) if (cards[i].ao0 < q_ && r() < 0.78) cards.splice(i, 1); }
  /* thick wood first: from afar a tree is drawn only down to the twigs a pixel can show */
  const stem_ = limbs[0]; limbs.sort((a, b) => (b === stem_) - (a === stem_) || Math.max(...b.rad) - Math.max(...a.rad));
  for (const lod of [0, 1, 2]) {
    const V = [], I = [], steps = []; let wood = 0;
    const vert = (p, n, u, v, col, ao, w, flag) => { V.push([p, n, u, v, col, ao, w, flag]); return V.length - 1; };
    for (const l of limbs) {
      if (lod && l.dead && l.level > 1 && l.rad[0] < 0.017) continue;
      if (lod && l.level === 3 && !l.bare && !l.fork && o.height > 5) continue;      /* a finger-thick twig is a fifth of a pixel by then */
      if (lod > 1 && cards.length && (l.level > 2 || (l.level === 2 && l.rad[0] < 0.024))) continue;
      if (o.bark === 'fir' && l.level === 3 && !l.bare && !l.fork && (lod || l.pts[0][1] > 7)) continue;   /* needles hide them */
      const R0 = l.rad[0], big = l.level === 0; let sides = big ? (lod > 1 ? 5 : lod ? 9 : 22) : l.level === 1 ? (lod > 1 ? 3 : lod ? 4 : Math.max(5, Math.min(8, Math.round(R0 * 45)))) : 3 + (!lod && R0 > 0.03 ? 1 : 0), pts = l.pts, rd = l.rad;
      const step = lod > 1 ? (big ? 4 : 5) : big ? (lod ? 2 : 1) : lod ? (l.level === 1 ? 2 : 3) : 1;
      if (step > 1) { const keep = pts.map((_, i) => i).filter((i) => i % step === 0 || i === pts.length - 1 || (l.led && i === 1 && l.level === 1)); pts = keep.map((i) => pts[i]); rd = keep.map((i) => l.rad[i]); }
      const size = 1.2, circ = 6.283 * Math.max(R0, 0.01), loops = Math.max(1, Math.round(circ / size)), vs = 1 / (size * Math.min(1, Math.max(0.22, circ / size / loops)));
      let ax = [1, 0, 0], dist = 0, prev = null; const phase = r() * 7;
      pts.forEach((p, i) => {
        const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(0, i - 1)])); if (i) dist += len(sub(p, pts[i - 1])); if (Math.abs(dot(ax, d)) > 0.97) ax = [0, 1, 0]; ax = norm(add(ax, d, -dot(ax, d))); const oth = cross(d, ax), row = [], last = i === pts.length - 1 && !big;
        const ao = big || l.level === 1 ? Math.max(0.3, look(add(p, [0, 0.3, 0]))[0]) * (big ? 0.55 + 0.45 * Math.min(1, p[1] / 0.8) : 1) : 0.75, w = sway(p), dark = l.dead ? [0.92, 0.92, 0.94] : o.bark === 'birch' && l.level ? (l.level === 1 ? [0.62, 0.58, 0.55].map((v) => v * (1 - 0.6 * i / pts.length)) : [0.16, 0.125, 0.11]) : l.level > 1 ? (o.bark === 'smooth' ? [0.46, 0.39, 0.33] : [0.74, 0.66, 0.58]) : [1, 1, 1];
        for (let s = 0; s <= sides; s++) { const a = (s / sides) * 6.28319, n = add(ax.map((v) => v * Math.cos(a)), oth, Math.sin(a)), foot = big && !(o.tip > 1.2) ? Math.exp(-p[1] / 0.42) : 0, R = rd[i] * (1 + foot * (o.bark === 'old' ? 0.46 : 0.4) * (0.35 + Math.sin(a * 5 + phase) * 0.8 + Math.sin(a * 3 + phase * 2) * 0.4) + (big ? 0.05 * Math.sin(a * 3 + p[1] * 0.9 + phase) : 0)); row.push(vert(add(p, n, R), norm(add(n, [0, 1, 0], foot * 0.5)), (s / sides) * loops + phase, dist * vs + phase, dark, ao, w, 0)); if (last) break; }
        if (prev) for (let s = 0; s < sides; s++) { if (row.length === 1) I.push(prev[s], prev[s + 1], row[0]); else I.push(prev[s], prev[s + 1], row[s + 1], prev[s], row[s + 1], row[s]); }
        prev = row;
      });
      steps.push([+Math.max(...l.rad).toFixed(4), I.length]);
    }
    wood = I.length / 3;
    /* farther off whole boughs take the place of twigs: each card a limb with all it carries, its
       leaves still of their true size, as many as cover what the twigs covered */
    if (lod > 1 && cards.length) {
      const gen = cards[0].gen, mean = cards.reduce((a, c) => a + c.size, 0) / cards.length, area = cards.reduce((a, c) => a + c.size * (gen ? Math.min(1.24, Math.max(0.8, c.wide / c.size)) : 1) * c.size, 0);
      let Z = mean * 1.65, K = Math.round(area * 0.8 / (Z * Z * 0.95)); const most = height > 8 ? 2700 : 900; if (K > most) { Z *= Math.min(1.5, Math.sqrt(K / most)); K = most; } K = Math.max(K, Math.min(70, cards.length));
      const order = cards.slice().sort((a, b) => a.age - b.age).slice(0, K), half_ = names.indexOf(sp) % 2;
      for (const c of order) {
        const out_ = norm(sub(c.at, crown)), d = norm(add(c.d, out_, 0.5)), root = add(c.at, d, -Z * 0.42), g = c.g, n0 = norm(add(add(c.n, g, 0.5), [0, 1, 0], 0.35)), side = norm(cross(d, n0)), n = cross(side, d), z = Z * (0.8 + c.roll * 0.4), wide = 0.5 * z * (o.bark === 'fir' ? 0.72 : 0.95);
        const shade = 0.88 + c.roll * 0.24, tn = c.tone || [1, 0], col = [shade * tn[0] * (1 + tn[1]), shade * tn[0], shade * 0.97 * tn[0] * (1 - tn[1])], lit = c.dome ? norm(add(add(g.map((v) => v * 0.5), c.dome, 1.1), [0, 1, 0], 0.25)) : norm(add(add(g.map((v) => v * 0.9), n, 0.55), [0, 1, 0], 0.2)), w = sway(c.at), b = V.length;
        for (let y = 0; y < 2; y++) for (const x of [-1, 1]) { const p = add(add(add(root, d, z * y), side, x * wide), n, y ? -0.12 * z : 0); V.push([p, norm(add(add(lit, side, x * 0.45), d, (y - 0.4) * 0.5)), (c.tile % 2 + 0.5 + (c.flip ? -x : x) * 0.49) / 2, (half_ + 0.008 + y * 0.984) / 2, col, Math.min(1, c.ao * (y ? 1.06 : 0.8)), Math.min(1, w + y * 0.1), 1 | (c.id << 1)]); }
        I.push(b, b + 1, b + 3, b, b + 3, b + 2);
      }
    }
    /* a little way off: fewer, larger sprays, first of all the ones at the ends */
    const keep = lod ? 0.5 : 1, grow = lod ? 1.3 : 1;
    const kept = lod > 1 ? [] : cards.filter((c) => !(lod && c.age > keep * (c.first ? 1.4 : 0.9))); for (const c of kept) c.mid = add(c.at, c.d, c.size * 0.4);
    for (const c of kept) {
      /* a spray with nobody near would hang in the air once its twig is too thin to see */
      const near = c.size * grow * 1.05; let kin = c.gen ? 9 : 0; if (!c.gen) for (const e of kept) if (e !== c && Math.abs(e.mid[1] - c.mid[1]) < near && len(sub(e.mid, c.mid)) < near && ++kin > 2) break; if (kin < (lod ? 2 : 3) && !o.fir) continue;
      const z = c.size * grow, g = c.g; let n = norm(add(c.n, g, 0.9)); let side = norm(cross(c.d, n)); n = cross(side, c.d); if (c.gen) { side = c.side; n = c.n; } const wide = (c.gen ? Math.min(0.62, Math.max(0.4, c.wide / c.size / 2)) : 0.5) * z, rows = lod || c.gen ? 2 : 3;
      const shade = 0.86 + c.roll * 0.26, young = c.age * c.age, tn = c.tone || [1, 0], col = [shade * (0.97 + 0.12 * young) * tn[0] * (1 + tn[1]), shade * (1 + 0.04 * young) * tn[0], shade * (0.98 - 0.14 * young) * tn[0] * (1 - tn[1])];
      const lit = c.dome ? norm(add(add(add(g.map((v) => v * 0.5), c.dome, 1.0), n, 0.3), [0, 1, 0], 0.3)) : norm(add(add(g.map((v) => v * 0.7), n, c.gen ? 0.75 : 0.6), [0, 1, 0], 0.15)), w = sway(c.at), q4 = c.tile, tx = q4 % 2, ty = q4 >> 1;
      for (let y = 0; y < rows; y++) { const v = y / (rows - 1), mid = add(add(c.at, c.d, z * (v - 0.02)), add([0, -1, 0], n, 0.1), (c.bend || 0) * z * (v * v * 1.1 - v * 0.15)); for (const x of [-1, 1]) { const p = add(add(mid, side, x * wide), n, (c.gen ? 0 : -0.12 * z * (1 - Math.abs(v - 0.4)))); V.push([p, norm(add(add(lit, side, x * 0.34), c.d, (v - 0.4) * 0.5)), (tx + 0.5 + (c.flip ? -x : x) * 0.492) / 2, (ty + 0.006 + v * 0.988) / 2, col, c.ao, Math.min(1, w + v * 0.12), 1 | (c.id << 1)]); } }
      const b = V.length - rows * 2; for (let y = 0; y < rows - 1; y++) I.push(b + y * 2, b + y * 2 + 1, b + y * 2 + 3, b + y * 2, b + y * 2 + 3, b + y * 2 + 2);
    }
    const buf = new ArrayBuffer(V.length * 20), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf), u16 = new Uint16Array(buf);
    V.forEach(([p, n, u, v, col, ao, w, flag], k) => { const q = k * 10, b = k * 20; for (let a = 0; a < 3; a++) { i16[q + a] = p[a] / S; i8[b + 8 + a] = n[a] * 127; u8[b + 12 + a] = Math.max(0, Math.min(255, col[a] * 127)); } u16[q + 3] = Math.round(w * 255) | (flag << 8); u8[b + 15] = ao * 255; u16[q + 8] = half(u); u16[q + 9] = half(v); });
    const f = `${name}_${lod}`; save(f + '_v.raw', new Uint8Array(buf)); save(f + '_i.raw', Uint32Array.from(I));
    info.levels.push({ verts: V.length, tris: I.length / 3, woodTris: wood, steps: (() => { const q = []; for (let i = 0; i < steps.length; i++) if (!q.length || i === steps.length - 1 || steps[i][0] < q.at(-1)[0] * 0.86) q.push(steps[i]); else q.at(-1)[1] = steps[i][1]; return q; })(), file: f });
  }
  console.log(name, height.toFixed(1), rad.toFixed(1), 'sprays', cards.length, info.levels.map((l) => l.tris + '(' + l.woodTris + ')').join(' / '));
  meta.trees.push(info);
}
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta));
