/* What the game gives the baker (tools/bake/baker.js): run in the page of the game itself, after it has loaded. Everything in the house's own metres, as its maker laid it out (35-interiors, plan).
     SCENA.house('pla1')              -> { tris, alb, group, rooms, fires, S, name }   group 1: the leaf of the door
     SCENA.bakeHouse('pla1', opts)    -> what goes into bake/: light of sky, ground, door, fire and candle for the type, and the sun for every house of it at every hour
   A room's walls, furniture and all are the very meshes the game draws; what they throw back is the colour of their material times the paint of their corners, put through the same steps as in the shader (08-renderer, 03 sk_dryWood) */
(() => {
  'use strict';
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const base = () => SK.MATERIALS.map((m) => { const c = m.tone; if (Array.isArray(c)) return c.slice(0, 3); const h = String(c).replace('#', ''); return [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)); });
  /* the paint of one corner as the eye sees it in the mean */
  const paint = (B, u8, o) => {
    const layer = u8[o + 28], flags = u8[o + 30]; if (flags & SK.F.PLAIN) return [0, 1, 2].map((i) => Math.min(0.92, lin(Math.min(1, u8[o + 24 + i] / 127.5)))); const t = [u8[o + 24] / 127.5, u8[o + 25] / 127.5, u8[o + 26] / 127.5]; let c = B[layer].map((v, i) => v * t[i]); const M = SK.MAT, wood = layer >= M.log.layer && layer <= M.endgrain.layer, dry = ((flags >> 6) & 3) === 1;
    if (wood) { const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, k = smooth(1.0, 1.5, t[0] / Math.max(t[2], 1e-3)), brown = dry ? clamp(k * 0.8 + 0.12) : k, a = dry ? [1.55, 0.83, 0.375] : [1.22, 1, 0.69], b = dry ? [1.67, 0.77, 0.33] : [1.50, 1, 0.43]; c = a.map((v, i) => l * (v + (b[i] - v) * brown) * (dry ? 0.94 : 0.93)); }
    else if (dry) { const l = (c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1) * 0.8; if (layer >= M.daub_white.layer && layer <= M.plaster_ochre.layer) { const k = smooth(1.12, 1.55, t[0] / Math.max(t[2], 1e-3)), a = [1.22, 0.96, 0.58], b = [1.58, 0.81, 0.40]; c = a.map((v, i) => l * (v + (b[i] - v) * k)); } else c = c.map((v) => v * 0.8); }
    return c.map((v) => Math.max(0, Math.min(0.92, v)));
  };
  const collect = () => {
    const tris = [], alb = [], group = [], B = base();
    return { tris, alb, group, add(make, seed, detail, q, m, g, floor) {
      const b = SK.mesh(); SK.kit.seed(seed); SK.kit.setDetail(detail); make(b, q); SK.kit.setDetail(1); const geo = b.build(), u8 = geo.vertices, f = new Float32Array(u8.buffer, u8.byteOffset, u8.byteLength >> 2), I = geo.indices;
      for (let i = 0; i < I.length; i += 3) { if (u8[I[i] * 32 + 30] & 1) continue; const p = [], c = [0, 0, 0]; for (let k = 0; k < 3; k++) { const o = I[i + k], v = [f[o * 8], f[o * 8 + 1], f[o * 8 + 2]]; p.push(...(m ? SK.m4.transformPoint(m, v) : v)); const e = paint(B, u8, o * 32); for (let a = 0; a < 3; a++) c[a] += e[a] / 3; } tris.push(...p); alb.push(...c); group.push(g || 0); }
      return geo.count / 3;
    }, done() { return { tris: new Float32Array(tris), alb: new Float32Array(alb), group: new Uint8Array(group) }; } };
  };
  const house = (name, o) => {
    const h = SK.HOMES.find((q) => q.key === name); if (!h) throw Error('no such house: ' + name); const S = h.S, C = collect(), K = SK.models.by, q = Object.assign({ detail: 0.45 }, o), many = {};
    const shell = K[name]; many.house = C.add((b, l) => shell.make(b, l), 1000 + shell.n * 17, 0.45, 3); const leaf = K['leaf_' + name]; many.leaf = C.add((b, l) => leaf.make(b, l), 1000 + leaf.n * 17, 0.45, 3, SK.m4.compose(SK.m4.create(), h.hinge, [0, 0, 0], 1), 1);
    S.rooms.forEach((r, n) => { const k = K['cell_' + name + '_' + n]; many[r.kind] = C.add((b, l) => k.make(b, l), 1000 + k.n * 17, q.detail, 3); });
    const rooms = S.rooms.map((r) => { const size = [r.x1 - r.x0, r.y1 - r.y0, r.z1 - r.z0]; return { at: [r.x0, r.y0, r.z0], size, inside: r.kind === 'veza' && S.inside ? (x, y, z) => { const t = 2.24 - 0.05 * (y - r.y0); return Math.abs(x - (r.x0 + r.x1) / 2) < t && Math.abs(z) < t; } : r.slope ? (x, y, z) => y < S.roofAt(x, z) - 0.06 : null, n: size.map((v, a) => Math.max(3, Math.min(a === 1 ? 7 : 16, Math.round(v / 0.42)))) }; });
    return Object.assign(C.done(), { name, S, h, rooms, many });
  };
  /* the points of the game's own net (06e): 5 x 3 x 6 a room, x first, then z, then y */
  const NET = [5, 3, 6], INSET = 0.04, pointsOf = (r) => { const [X, Y, Z] = NET, at = (i, n, a, b) => a + (INSET + (1 - 2 * INSET) * i / (n - 1)) * (b - a), out = []; for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) out.push(at(x, X, r.x0, r.x1), at(y, Y, r.y0, r.y1), at(z, Z, r.z0, r.z1)); return out; };
  /* a point that stands in the stove takes after the nearest one that does not */
  const mend = (out, P, per) => { const n = out.points, bad = []; for (let i = 0; i < n; i++) if (out.shut[i] > 0.3) bad.push(i); for (const i of bad) { const room = Math.floor(i / per); let best = 1e9, who = -1; for (let j = room * per; j < (room + 1) * per; j++) { if (out.shut[j] > 0.3) continue; const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]); if (d < best) { best = d; who = j; } } const w = out.data.length / n; if (who >= 0) out.data.copyWithin(i * w, who * w, (who + 1) * w); } return bad.length; };
  const half = (v) => { const f = new Float32Array([v]), i = new Uint32Array(f.buffer)[0], s = (i >>> 16) & 0x8000, e = ((i >>> 23) & 255) - 112, m = i & 0x7fffff; if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (14 - e)); return e >= 31 ? s | 0x7bff : s | (e << 10) | (m >> 13); };
  const b64 = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return s; };
  /* two states of one house taken from one another: what the open door brings. Noise must not make darkness of it */
  const pick = (A, name) => { const K = A.kinds.length, k = A.kinds.indexOf(name), out = new Float32Array(A.points * 12); for (let i = 0; i < A.points; i++) for (let c = 0; c < 12; c++) out[i * 12 + c] = A.data[(i * K + k) * 12 + c]; return out; };
  const less = (a, b, f) => { const out = new Float32Array(a.length); for (let i = 0; i < a.length; i += 4) { const m = Math.max(0, a[i] - b[i]) * f; out[i] = m; let l = 0; for (let c = 1; c < 4; c++) { out[i + c] = (a[i + c] - b[i + c]) * f; l += out[i + c] ** 2; } l = Math.sqrt(l); if (l > m) for (let c = 1; c < 4; c++) out[i + c] *= m / (l || 1); } return out; };
  const bakeHouse = async (name, o) => {
    const q = Object.assign({ stages: 8, rays: 512, last: 4096, hours: SK.SUN_STEPS, homes: null }, o), t0 = performance.now(), H = house(name, q), P = H.S.rooms.flatMap(pointsOf), per = NET[0] * NET[1] * NET[2], points = new Float32Array(P); const skip = new Uint8Array(P.length / 3); H.S.rooms.forEach((r, n) => { if (H.rooms[n].inside) for (let i = n * per; i < (n + 1) * per; i++) if (!H.rooms[n].inside(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) skip[i] = 1; }); H.tree = PEC.tree(H.tris);
    const run = (kinds, hide) => PEC.bake({ tris: H.tris, alb: H.alb, group: H.group, tree: H.tree, rooms: H.rooms, points, skip, kinds, hide, stages: q.stages, rays: q.rays, last: q.last }), fires = H.S.rooms.flatMap((r) => r.fires.filter((f) => !f.only && (f.candle || !f.night)).map((f) => ({ name: f.candle ? 'candle' : 'fire', type: 'fire', at: f.lamp || f.p, r: f.r, i: f.i })));
    const K = [{ name: 'sky', type: 'sky' }, { name: 'ground', type: 'ground' }]; for (const n of ['fire', 'candle']) K.push(...(fires.some((f) => f.name === n) ? fires.filter((f) => f.name === n) : [{ name: n, type: 'fire', at: [0, -99, 0], r: 0.1, i: 0 }]));
    const shut = await run(K, 0), open = await run(K.slice(0, 2), 1), mended = mend(shut, points, per); mend(open, points, per);
    const parts = { sky: pick(shut, 'sky'), ground: pick(shut, 'ground'), fire: pick(shut, 'fire'), candle: pick(shut, 'candle') }; { const a = less(pick(open, 'sky'), parts.sky, 0.5), b = less(pick(open, 'ground'), parts.ground, 0.5); parts.door = a.map((v, i) => v + b[i]); }
    const suns = [], list = SK.HOMES.filter((h) => h.key === name); for (let i = 0; i < list.length; i++) { if (q.homes && !q.homes.includes(i)) continue; const m = list[i].t.m; for (const hour of q.hours) { const s = typeof hour === 'number' ? SK.sunAt(hour) : SK.skyState(hour).sunDir, dir = SK.v3.norm([s[0] * m[0] + s[1] * m[1] + s[2] * m[2], s[1], s[0] * m[8] + s[1] * m[9] + s[2] * m[10]]), kind = [{ name: 'sun', type: 'sun', dir }], a = await run(kind, 0), b = await run(kind, 1); mend(a, points, per); mend(b, points, per); const sun = pick(a, 'sun'); suns.push({ home: i, at: [+m[12].toFixed(2), +m[14].toFixed(2)], hour, dir: dir.map((v) => +v.toFixed(5)), sun, sunDoor: less(pick(b, 'sun'), sun, 1) }); } }
    return { H, parts, suns, per, shut, open, mended, ms: performance.now() - t0 };
  };
  /* one file: half floats, twelve to a point and a kind: red (mean, x, y, z), green, blue. See tools/bake/README.md */
  const TYPE = ['sky', 'ground', 'door', 'fire', 'candle'], SUN = ['sun', 'sunDoor'];
  const pack = (R) => { const rooms = R.H.S.rooms, per = R.per, out = [], index = { house: R.H.name, rooms: [], suns: [] }, put = (kinds, get, n) => { const at = out.length; for (let i = 0; i < per; i++) for (const k of kinds) { const a = get(k), o = (n * per + i) * 12; for (let c = 0; c < 12; c++) out.push(half(a[o + c])); } return at * 2; };
    rooms.forEach((r, n) => index.rooms.push({ n, kind: r.kind, box: [r.x0, r.y0, r.z0, r.x1, r.y1, r.z1].map((v) => +v.toFixed(4)), at: put(TYPE, (k) => R.parts[k], n) })); for (const s of R.suns) index.suns.push({ home: s.home, place: s.at, hour: s.hour, dir: s.dir, at: rooms.map((_, n) => put(SUN, (k) => s[k], n)) });
    const u = new Uint16Array(out); return { index, bytes: u.byteLength, data: b64(u) }; };
  const mean = (a, n, per) => { const s = [0, 0, 0]; for (let i = n * per; i < (n + 1) * per; i++) for (let c = 0; c < 3; c++) s[c] += a[i * 12 + c * 4] / per; return s; };
  window.SCENA = { house, bakeHouse, pack, pointsOf, NET, INSET, TYPE, SUN, mean, half };
})();
/* the net the game works out for itself (06e, one number for all colours), to be laid beside: mean of every room and kind */
SCENA.oldMeans = (h) => h.net.map((a, n) => { const per = 90, K = 6, s = new Array(K).fill(0); for (let i = 0; i < per; i++) for (let k = 0; k < K; k++) s[k] += a[(i * K + k) * 4] / per; return [h.S.rooms[n].kind, Object.fromEntries(['sky', 'ground', 'door', 'sun', 'sunDoor', 'fire'].map((k, i) => [k, +s[i].toFixed(5)]))]; });
/* what share of a room's wall, floor and ceiling throws back, by what the rays of its middle meet: the colour a picture of it would have in even light */
