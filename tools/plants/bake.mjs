/* Grows the plants of the wood's floor and of the vegetable gardens with ProcThreeTree 1.7.1
   (MIT, (c) 2026 SamG-Coder and contributors, https://github.com/SamG-Coder/ProcThreeTree)
   and makes them light enough to stand by the thousand: a thinned model for close by, and
   three upright pictures and one from above for further off.
   node bake.mjs <repo> <outDir>, then pack.py <outDir> <flora.bin> */
import fs from 'node:fs';
import path from 'node:path';
const [repo, out] = process.argv.slice(2).map((p) => path.resolve(p)), only = process.argv[4] ? process.argv[4].split(',') : null;
const M = await import(path.join(repo, 'src/index.js'));
fs.mkdirSync(out, { recursive: true });
/* high: true height in metres; tris: what the close model may cost; leaves: how many leaves a
   shrub keeps (the rest is dropped and the others grow to cover for them); tint: linear */
const P = (species, high, tris, o) => ({ species, high, tris, seeds: [7], tint: [1, 1, 1], ...o });
const PLANTS = {
  ladyfern: P('Lady Fern', 0.72, 5200, { seeds: [7, 41, 93], tint: [1.0, 0.84, 0.9] }),
  hardfern: P('Deer Fern', 0.42, 3000, { seeds: [5, 23], tint: [0.95, 0.85, 1] }),
  /* bilberry, bramble and beech undergrowth come from shrubs.py */
  sapling: P('Common Hazel', 1.0, 3600, { seeds: [6, 17], leaves: 260, green: 1, tint: [1, 1, 0.9] }),
  anemone: P('Wood Anemone', 0.19, 1500, { seeds: [2, 8], tint: [1, 1, 1] }),
  ramsons: P('Wild Garlic', 0.28, 1500, { seeds: [3, 14], tint: [1, 1, 1] }),
  cabbages: P('Cabbage', 0.34, 3200, { seeds: [5, 11] }), kohlrabi: P('Beetroot', 0.42, 1800, { seeds: [8], recolour: 'kohlrabi' }),
  beets: P('Beetroot', 0.4, 1800), lettuce: P('Lettuce', 0.26, 2600), carrots: P('Carrot', 0.4, 3200), onions: P('Onion', 0.45, 900), leeks: P('Leek', 0.6, 1200),
  peas: P('Garden Pea', 0.95, 4600), broadbeans: P('Common Bean', 0.75, 4200), tomatoes: P('Tomato', 1.05, 6000, { seeds: [411, 12] }),
  cucumbers: P('Cucumber', 0.42, 3600), pumpkins: P('Pumpkin', 0.48, 4600), strawberries: P('Garden Strawberry', 0.24, 3000), radishes: P('Radish', 0.28, 1500),
};
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));

/* leaves apart: which triangles hang together */
const pieces = (idx, n) => { const p = new Int32Array(n).map((_, i) => i), f = (a) => { while (p[a] !== a) a = p[a] = p[p[a]]; return a; }; for (let i = 0; i < idx.length; i += 3) { const a = f(idx[i]); p[f(idx[i + 1])] = a; p[f(idx[i + 2])] = a; } const m = new Map(); for (let i = 0; i < idx.length; i += 3) { const a = f(idx[i]); let l = m.get(a); if (!l) m.set(a, (l = [])); l.push(i); } return [...m.values()]; };

/* fewer triangles: edges are folded away cheapest first, measured by how far the surface
   moves (Garland and Heckbert); a vertex always ends on an old vertex, so colours and picture
   places stay true. Rims are held by walls standing on them */
const simplify = (pos, idx, target) => {
  const n = pos.length / 3, Q = new Float64Array(n * 10), tri = Uint32Array.from(idx), T = tri.length / 3, dead = new Uint8Array(T), at = Array.from({ length: n }, () => []);
  const sub = (a, b) => [pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const plane = (v, N, d, w) => { const q = v * 10; Q[q] += w * N[0] * N[0]; Q[q + 1] += w * N[0] * N[1]; Q[q + 2] += w * N[0] * N[2]; Q[q + 3] += w * N[0] * d; Q[q + 4] += w * N[1] * N[1]; Q[q + 5] += w * N[1] * N[2]; Q[q + 6] += w * N[1] * d; Q[q + 7] += w * N[2] * N[2]; Q[q + 8] += w * N[2] * d; Q[q + 9] += w * d * d; };
  const edges = new Map(), ek = (a, b) => (a < b ? a * n + b : b * n + a);
  for (let t = 0; t < T; t++) { const [a, b, c] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]; let N = cross(sub(b, a), sub(c, a)); const l = Math.hypot(...N); for (const v of [a, b, c]) at[v].push(t); if (l < 1e-14) continue; N = N.map((x) => x / l); const d = -(N[0] * pos[a * 3] + N[1] * pos[a * 3 + 1] + N[2] * pos[a * 3 + 2]); for (const v of [a, b, c]) plane(v, N, d, l); for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = ek(p, q), e = edges.get(k); if (e) e.n++; else edges.set(k, { p, q, n: 1, N }); } }
  for (const e of edges.values()) if (e.n === 1) { const d = sub(e.q, e.p), l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; let W = cross(d, e.N); const l = Math.hypot(...W); if (l < 1e-14) continue; W = W.map((x) => x / l); const k = -(W[0] * pos[e.p * 3] + W[1] * pos[e.p * 3 + 1] + W[2] * pos[e.p * 3 + 2]); plane(e.p, W, k, l2 * 2.5); plane(e.q, W, k, l2 * 2.5); }
  const cost = (a, b) => { let s = 0; const x = pos[b * 3], y = pos[b * 3 + 1], z = pos[b * 3 + 2]; for (const v of [a, b]) { const q = v * 10; s += Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9]; } return Math.max(0, s); };
  const heap = [], ver = new Uint32Array(n), gone = new Uint8Array(n), up = (i) => { const e = heap[i]; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const push = (a, b) => { const c1 = cost(a, b), c2 = cost(b, a); heap.push(c1 < c2 ? [c1, a, b, ver[a], ver[b]] : [c2, b, a, ver[b], ver[a]]); up(heap.length - 1); };
  const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
  for (const e of edges.values()) push(e.p, e.q);
  let left = T;
  while (left > target && heap.length) {
    const [, a, b, va, vb] = pop(); if (gone[a] || gone[b] || ver[a] !== va || ver[b] !== vb) continue;
    /* never fold a leaf over on itself */
    let bad = false; for (const t of at[a]) { if (dead[t]) continue; const o = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]; if (o.includes(b)) continue; const N0 = cross(sub(o[1], o[0]), sub(o[2], o[0])), m = o.map((v) => (v === a ? b : v)), N1 = cross(sub(m[1], m[0]), sub(m[2], m[0])); if (N0[0] * N1[0] + N0[1] * N1[1] + N0[2] * N1[2] < 0.15 * Math.hypot(...N0) * Math.hypot(...N1)) { bad = true; break; } } if (bad) continue;
    gone[a] = 1; ver[b]++; for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
    for (const t of at[a]) { if (dead[t]) continue; const o = t * 3; if (tri[o] === b || tri[o + 1] === b || tri[o + 2] === b) { dead[t] = 1; left--; continue; } for (let k = 0; k < 3; k++) if (tri[o + k] === a) tri[o + k] = b; at[b].push(t); }
    at[b] = at[b].filter((t) => !dead[t]); const seen = new Set(); for (const t of at[b]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (v !== b && !seen.has(v)) { seen.add(v); push(b, v); } }
  }
  const res = []; for (let t = 0; t < T; t++) if (!dead[t]) res.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]); return res;
};

const meta = { layers: [], cards: 0, plants: [] }, save = (n, d) => fs.writeFileSync(path.join(out, n), Buffer.from(d.buffer, d.byteOffset, d.byteLength));
const S = 256, SS = 3;
for (const [name, o] of Object.entries(PLANTS)) {
  if (only && !only.includes(name)) continue;
  o.seeds.forEach((seed, vi) => {
    const r = rng(seed * 31 + 7), t = M.createTree({ species: o.species, seed, detail: 'closeup', resolution: 512 });
    const [wood, leaf] = t.children, tex = leaf.material.map.image, W = tex.width;
    const parts = [{ g: leaf.geometry, wood: 0 }, { g: wood.geometry, wood: 1 }].filter((p) => p.g.index && p.g.index.count);
    let hi = 0, lo = 1e9; for (const p of parts) { const a = p.g.attributes.position.array; for (let i = 1; i < a.length; i += 3) { hi = Math.max(hi, a[i]); lo = Math.min(lo, a[i]); } }
    const k = o.high / hi;
    /* one soup: place, way, picture place, colour (linear), wood or leaf */
    const pos = [], nor = [], uv = [], col = [], isWood = [], idxL = [], idxW = [];
    for (const p of parts) { const A = p.g.attributes, b = pos.length / 3; for (let i = 0; i < A.position.count; i++) { pos.push(A.position.getX(i) * k, A.position.getY(i) * k, A.position.getZ(i) * k); nor.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); uv.push(A.uv.getX(i), A.uv.getY(i)); const c = [A.color.getX(i), A.color.getY(i), A.color.getZ(i)]; if (p.wood) { const g = (c[0] + c[1] + c[2]) / 3; col.push(0.1 * g + 0.02, 0.075 * g + 0.015, 0.05 * g + 0.01); } else col.push(...c); isWood.push(p.wood); } const l = p.wood ? idxW : idxL; for (const v of p.g.index.array) l.push(v + b); }
    if (o.recolour === 'kohlrabi') for (let i = 0; i < pos.length / 3; i++) { const c = col.slice(i * 3, i * 3 + 3), red = c[0] / (c[1] + 1e-3); if (red > 1.2 || pos[i * 3 + 1] < 0.11) { const l = (c[0] + c[1] + c[2]) / 3; col[i * 3] = 0.2 + l * 0.5; col[i * 3 + 1] = 0.36 + l * 0.5; col[i * 3 + 2] = 0.15 + l * 0.3; } else { const g = Math.max(c[0], c[1]); col[i * 3] = g * 0.5; col[i * 3 + 1] = g * 0.95 + 0.02; col[i * 3 + 2] = g * 0.55; } }
    if (o.flat) for (let i = 0; i < pos.length; i += 3) { pos[i] *= o.flat; pos[i + 2] *= o.flat; }
    for (let i = 0; i < isWood.length; i++) if (!isWood[i]) for (let c = 0; c < 3; c++) col[i * 3 + c] *= o.tint[c];
    const texel = (u, v) => { const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(W - 1, Math.max(0, Math.floor(v * W))); return (y * W + x) * 4; };
    /* shrubs stand here past their flowering: whatever is not a green leaf is left out */
    if (o.green) { const kept = []; for (const l of pieces(idxL, pos.length / 3)) { let c = [0, 0, 0]; for (const i of l) { const u = (uv[idxL[i] * 2] + uv[idxL[i + 1] * 2] + uv[idxL[i + 2] * 2]) / 3, v = (uv[idxL[i] * 2 + 1] + uv[idxL[i + 1] * 2 + 1] + uv[idxL[i + 2] * 2 + 1]) / 3, e = texel(u, v); for (let h = 0; h < 3; h++) c[h] += lin(tex.data[e + h]) * col[idxL[i] * 3 + h]; } if (c[1] > c[0] * 1.12 && c[1] > c[2] * 1.3) for (const i of l) kept.push(idxL[i], idxL[i + 1], idxL[i + 2]); } console.log('  leaves only:', idxL.length / 3, '->', kept.length / 3); idxL.length = 0; for (const v of kept) idxL.push(v); }
    /* how deep in the plant a point lies */
    const cell = Math.max(0.02, o.high / 22), grid = new Map(), key = (x, y, z) => (Math.floor(x / cell) + 300) * 1e6 + (Math.floor(y / cell) + 50) * 1e3 + Math.floor(z / cell) + 300;
    const area = (a, b, c) => { const u = [0, 1, 2].map((q) => pos[b * 3 + q] - pos[a * 3 + q]), v = [0, 1, 2].map((q) => pos[c * 3 + q] - pos[a * 3 + q]); return 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); };
    for (const idx of [idxL, idxW]) for (let i = 0; i < idx.length; i += 3) { const a = idx[i], q = key(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]); grid.set(q, (grid.get(q) || 0) + area(a, idx[i + 1], idx[i + 2]) / (cell * cell)); }
    const DIR = [[0, 1, 0, 2], [0.75, 0.66, 0, 1], [-0.75, 0.66, 0, 1], [0, 0.66, 0.75, 1], [0, 0.66, -0.75, 1]], open = (x, y, z) => { let s = 0; for (const d of DIR) { let f = 0; for (let q = 1.3; q < 9; q++) f += grid.get(key(x + d[0] * q * cell, y + d[1] * q * cell, z + d[2] * q * cell)) || 0; s += d[3] * Math.exp(-f * 0.42); } return s / 6; };
    const ao = new Map(), aoOf = (v) => { let a = ao.get(v); if (a === undefined) ao.set(v, (a = 0.22 + 0.78 * open(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]))); return a; };

    /* ---- pictures, from the whole plant ---- */
    let R = 0; for (let i = 0; i < pos.length; i += 3) R = Math.max(R, Math.hypot(pos[i], pos[i + 2])); R *= 1.01;
    const N = S * SS, C = new Float32Array(S * 2 * S * 2 * 4), NN = new Float32Array(S * 2 * S * 2 * 4), tall = o.high * 1.01;
    for (let view = 0; view < 4; view++) {
      const z = new Float32Array(N * N).fill(-1e9), cc = new Float32Array(N * N * 3), cn = new Float32Array(N * N * 3), cv = new Uint8Array(N * N), a = view * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      const X = (v) => (view < 3 ? pos[v * 3] * ca + pos[v * 3 + 2] * sa : pos[v * 3]), Y = (v) => (view < 3 ? pos[v * 3 + 1] / tall : pos[v * 3 + 2] / R * 0.5 + 0.5), D = (v) => (view < 3 ? -pos[v * 3] * sa + pos[v * 3 + 2] * ca : pos[v * 3 + 1]), dir = view < 3 ? [-sa, 0, ca] : [0, 1, 0];
      for (const idx of [idxW, idxL]) for (let i = 0; i < idx.length; i += 3) {
        const v = [idx[i], idx[i + 1], idx[i + 2]], px = v.map((q) => (X(q) / R * 0.5 + 0.5) * N), py = v.map((q) => Y(q) * N), pz = v.map(D), det = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]); if (Math.abs(det) < 1e-9) continue;
        const A = aoOf(v[0]);
        for (let y = Math.max(0, Math.floor(Math.min(...py))); y <= Math.min(N - 1, Math.max(...py)); y++) for (let x = Math.max(0, Math.floor(Math.min(...px))); x <= Math.min(N - 1, Math.max(...px)); x++) {
          const fx = x + 0.5, fy = y + 0.5, w1 = ((fx - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (fy - py[0])) / det, w2 = ((px[1] - px[0]) * (fy - py[0]) - (fx - px[0]) * (py[1] - py[0])) / det, w0 = 1 - w1 - w2; if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          const d = w0 * pz[0] + w1 * pz[1] + w2 * pz[2], q = y * N + x; if (d <= z[q]) continue; let T = [1, 1, 1];
          if (!isWood[v[0]]) { const e = texel(w0 * uv[v[0] * 2] + w1 * uv[v[1] * 2] + w2 * uv[v[2] * 2], w0 * uv[v[0] * 2 + 1] + w1 * uv[v[1] * 2 + 1] + w2 * uv[v[2] * 2 + 1]); if (tex.data[e + 3] < 110) continue; T = [lin(tex.data[e]), lin(tex.data[e + 1]), lin(tex.data[e + 2])]; }
          z[q] = d; cv[q] = 1; let n = [0, 1, 2].map((h) => w0 * nor[v[0] * 3 + h] + w1 * nor[v[1] * 3 + h] + w2 * nor[v[2] * 3 + h]); if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) n = n.map((h) => -h);
          for (let h = 0; h < 3; h++) { cc[q * 3 + h] = T[h] * (w0 * col[v[0] * 3 + h] + w1 * col[v[1] * 3 + h] + w2 * col[v[2] * 3 + h]) * (0.35 + 0.65 * A); cn[q * 3 + h] = n[h]; }
        }
      }
      const ox = (view & 1) * S, oy = (view >> 1) * S;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; const c = [0, 0, 0], n = [0, 0, 0]; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const q = (y * SS + j) * N + x * SS + i; if (!cv[q]) continue; s++; for (let h = 0; h < 3; h++) { c[h] += cc[q * 3 + h]; n[h] += cn[q * 3 + h]; } } const e = ((oy + y) * S * 2 + ox + x) * 4; for (let h = 0; h < 3; h++) { C[e + h] = s ? c[h] / s : 0; NN[e + h] = s ? n[h] / s : 0; } C[e + 3] = s / (SS * SS); }
    }
    const cardC = new Uint8Array(S * S * 16), cardN = new Uint8Array(S * S * 16);
    for (let i = 0; i < S * S * 4; i++) { for (let h = 0; h < 3; h++) { cardC[i * 4 + h] = srgb(C[i * 4 + h]); cardN[i * 4 + h] = Math.round((NN[i * 4 + h] * 0.5 + 0.5) * 255); } cardC[i * 4 + 3] = Math.round(C[i * 4 + 3] * 255); cardN[i * 4 + 3] = 255; }
    save(`${name}_${vi}_card.raw`, cardC); save(`${name}_${vi}_nrm.raw`, cardN);

    /* ---- the close model ---- */
    if (o.leaves) {
      const L = pieces(idxL, pos.length / 3), keep = Math.min(1, o.leaves / L.length), grow = Math.min(2.4, keep ** -0.42), kept = [];
      for (const l of L) { if (r() > keep) continue; const vs = new Set(); for (const i of l) for (let q = 0; q < 3; q++) { vs.add(idxL[i + q]); kept.push(idxL[i + q]); } const a = Math.min(...vs), p0 = pos.slice(a * 3, a * 3 + 3); for (const v of vs) for (let q = 0; q < 3; q++) pos[v * 3 + q] = p0[q] + (pos[v * 3 + q] - p0[q]) * grow; }
      idxL.length = 0; for (const v of kept) idxL.push(v);
      /* twigs too thin to see go as well */
      const Wd = pieces(idxW, pos.length / 3).map((l) => ({ l, a: l.reduce((s, i) => s + area(idxW[i], idxW[i + 1], idxW[i + 2]), 0) })).sort((a, b) => b.a - a.a).slice(0, 70), w2 = []; for (const { l } of Wd) for (const i of l) w2.push(idxW[i], idxW[i + 1], idxW[i + 2]); idxW.length = 0; for (const v of w2) idxW.push(v);
    }
    const wt = idxW.length ? Math.min(idxW.length / 3, Math.round(o.tris * 0.16)) : 0, li = simplify(pos, idxL, o.tris - wt), wi = wt ? simplify(pos, idxW, wt) : [];
    const map = new Map(), V = [], I = [], put = (v) => { let i = map.get(v); if (i === undefined) { map.set(v, (i = V.length)); V.push(v); } return i; }; for (const v of li) I.push(put(v)); for (const v of wi) I.push(put(v));
    const enc = (c) => Math.round(255 * Math.min(1, Math.max(0, c) ** (1 / 2.2) / 2));
    const layer = meta.layers.length; if (!vi) { save(`${name}_leaf.raw`, new Uint8Array(tex.data)); meta.layers.push({ file: `${name}_leaf`, size: W }); }
    const my = vi ? meta.plants.at(-1).layer : layer, write = (n) => { const buf = new ArrayBuffer(n * 32); return { buf, f: new Float32Array(buf), i8: new Int8Array(buf), u8: new Uint8Array(buf) }; };
    const A = write(V.length); V.forEach((v, i) => { const q = i * 8, b = i * 32, hgt = pos[v * 3 + 1] / o.high; for (let h = 0; h < 3; h++) { A.f[q + h] = pos[v * 3 + h]; A.i8[b + 12 + h] = Math.max(-127, Math.min(127, nor[v * 3 + h] * 127)); A.u8[b + 24 + h] = enc(col[v * 3 + h]); } A.f[q + 4] = uv[v * 2]; A.f[q + 5] = uv[v * 2 + 1]; A.u8[b + 27] = Math.round(aoOf(v) * 255); A.u8[b + 28] = isWood[v] ? 0 : 9; A.u8[b + 29] = Math.round(255 * Math.min(1, hgt * hgt * 0.9 + 0.1 * Math.hypot(pos[v * 3], pos[v * 3 + 2]) / R)); A.u8[b + 30] = my; });
    const B = write(16), bi = []; let n = 0; const quad = (p, uvs, nn, w) => { const b = n; p.forEach((v, i) => { const q = n * 8, e = n * 32; B.f.set(v, q); B.i8.set(nn.map((h) => h * 127), e + 12); B.f[q + 4] = uvs[i][0]; B.f[q + 5] = uvs[i][1]; B.u8.set([127, 127, 127, 255, 10, Math.round(w[i] * 255), meta.cards], e + 24); n++; }); bi.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const IN = 0.5 / (S * 2);
    for (let v = 0; v < 3; v++) { const a = v * Math.PI / 3, c = Math.cos(a) * R, s = Math.sin(a) * R, x = (v & 1) * 0.5, y = (v >> 1) * 0.5; quad([[-c, 0, -s], [c, 0, s], [c, tall, s], [-c, tall, -s]], [[x + IN, y + IN], [x + 0.5 - IN, y + IN], [x + 0.5 - IN, y + 0.5 - IN], [x + IN, y + 0.5 - IN]], [-Math.sin(a), 0, Math.cos(a)], [0, 0, 0.9, 0.9]); }
    { const y = o.high * 0.58; quad([[-R, y, -R], [R, y, -R], [R, y, R], [-R, y, R]], [[0.5 + IN, 0.5 + IN], [1 - IN, 0.5 + IN], [1 - IN, 1 - IN], [0.5 + IN, 1 - IN]], [0, 1, 0], [0.4, 0.4, 0.4, 0.4]); }
    save(`${name}_${vi}_0v.raw`, new Uint8Array(A.buf)); save(`${name}_${vi}_0i.raw`, Uint32Array.from(I)); save(`${name}_${vi}_1v.raw`, new Uint8Array(B.buf)); save(`${name}_${vi}_1i.raw`, Uint32Array.from(bi));
    meta.plants.push({ name, variant: vi, layer: my, card: meta.cards, radius: R, high: o.high, file: `${name}_${vi}`, tris: I.length / 3 }); meta.cards++;
    console.log(name, vi, 'tris', (idxL.length + idxW.length) / 3, '->', I.length / 3, 'radius', R.toFixed(2)); t.dispose();
  });
}
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta));
