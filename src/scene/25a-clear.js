/* No bush grows through a wall, no bough through a roof. A house is told here by its own mesh: over every hand's breadth of ground how high its top is, and how low the lowest thing that hangs over a man's head
   (the eave, the purlin, the thatch). A plant is told by its own leaves. Where the two share a place the plant is turned, then set a step farther out, then kept smaller, as a billhook would keep it; where nothing
   helps it is not there. No dice: what stands clear of every house stays exactly where it was */
(() => {
  'use strict';
  const SK = window.SK, C = 0.16;
  const maps = new Map();
  /* the body of one kind of building: { x0, z0, nx, nz, top, low } over its own ground plan */
  const bodyOf = SK.bodyOf = (k) => {
    if (maps.has(k.name)) return maps.get(k.name); const l = k.level[Math.min(1, (k.o.levels.length || 1) - 1)], g = l && l.geo; if (!g || !g.vertices) return null;
    const b = l.b, x0 = b.min[0] - C, z0 = b.min[2] - C, nx = Math.ceil((b.max[0] - x0) / C) + 2, nz = Math.ceil((b.max[2] - z0) / C) + 2, top = new Float32Array(nx * nz).fill(-1e9), low = new Float32Array(nx * nz).fill(1e9), f = new Float32Array(g.vertices.buffer, g.vertices.byteOffset, g.vertices.byteLength >> 2), I = g.indices;
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 8, c = I[i + 1] * 8, d = I[i + 2] * 8, m = Math.max(Math.hypot(f[a] - f[c], f[a + 2] - f[c + 2]), Math.hypot(f[c] - f[d], f[c + 2] - f[d + 2]), Math.hypot(f[a] - f[d], f[a + 2] - f[d + 2])), n = Math.min(120, 1 + Math.ceil(m / (C * 0.7)));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, t = v / n, x = f[a] + (f[c] - f[a]) * s + (f[d] - f[a]) * t, y = f[a + 1] + (f[c + 1] - f[a + 1]) * s + (f[d + 1] - f[a + 1]) * t, z = f[a + 2] + (f[c + 2] - f[a + 2]) * s + (f[d + 2] - f[a + 2]) * t, q = Math.floor((z - z0) / C) * nx + Math.floor((x - x0) / C); if (y > top[q]) top[q] = y; if (y > 1.75 && y < low[q]) low[q] = y; } }
    const B = { x0, z0, nx, nz, top, low, r: Math.hypot(Math.max(-b.min[0], b.max[0]), Math.max(-b.min[2], b.max[2])) }; maps.set(k.name, B); return B;
  };
  /* leaves and twigs of one kind of tree, some hundreds of points */
  const pts = new Map(), pointsOf = SK.pointsOf = (T) => { if (pts.has(T.name)) return pts.get(T.name); const l = T.levels[0], d = new DataView(l.vertices.buffer, l.vertices.byteOffset, l.vertices.byteLength), n = Math.floor(d.byteLength / 28), st = Math.max(1, Math.floor(n / 900)), P = []; for (let i = 0; i < n; i += st) P.push(d.getInt16(i * 28, true) * T.scale, d.getInt16(i * 28 + 2, true) * T.scale, d.getInt16(i * 28 + 4, true) * T.scale); const r = new Float32Array(P); pts.set(T.name, r); return r; };
  /* what stands in the village: { k, x, y, z, c, s, sx, sy, sz, w, d } */
  SK.bodies = (plots, height, engine) => { const M = SK.models, out = []; for (const p of plots) { const k = M.by[p.type]; if (!k) continue; M.raise(k, engine); const R = SK.rng(p.seed * 31 + 7), sy = 0.97 + R() * 0.06; R(); R(); const own = !!(SK.ownPlots && SK.ownPlots.has(p.type)), sx = own ? 1 : (p.flip || 1) * (0.97 + R() * 0.06), sz = own ? 1 : 0.97 + R() * 0.06, B = bodyOf(k); if (B) out.push({ p, B, x: p.x, y: height(p.x, p.z), z: p.z, c: Math.cos(p.front), s: Math.sin(p.front), sx, sy: own ? 1 : sy, sz, w: p.w / 2 + 0.05, d: p.d / 2 + 0.05, open: /shed|lean/.test(p.type) }); } return out; };
  /* the share of a plant's points that lie inside a building or in its roof, and where they lie from its middle */
  const share = (T, t, near) => { const P = pointsOf(T), c = Math.cos(t.yaw) * t.s * (t.g || 1), s = Math.sin(t.yaw) * t.s * (t.g || 1), l = t.lean || [0, 0]; let n = 0; for (let i = 0; i < P.length; i += 3) { const h = P[i + 1] * t.s, x = t.x + P[i] * c + P[i + 2] * s + l[0] * h, y = t.y + h, z = t.z - P[i] * s + P[i + 2] * c + l[1] * h;
      for (const b of near) { const dx = x - b.x, dz = z - b.z, u = (dx * b.c - dz * b.s), v = (dx * b.s + dz * b.c); const q = Math.floor((v / b.sz - b.B.z0) / C), r = Math.floor((u / b.sx - b.B.x0) / C); if (q < 0 || r < 0 || q >= b.B.nz || r >= b.B.nx) continue; const j = q * b.B.nx + r, top = b.B.top[j]; if (top < -1e8) continue; const h_ = (y - b.y) / b.sy; if (h_ > top + 0.02) continue; if ((Math.abs(u) < b.w && Math.abs(v) < b.d) || h_ > b.B.low[j] - 0.03) { n++; break; } } } return n / (P.length / 3); };
  const reach = (T, t) => (T.radius || T.height * 0.5) * t.s * (t.g || 1) * 1.15 + 0.3;
  SK.plantShare = share;
  /* and what was set down in the yards later, a dung heap, a stack of logs, a haycock, is not set down in a bush: there the bush was cut */
  SK.module({ name: 'cleared', label: 'the yards', order: 35.9, build() {
    const things = SK.models.list.filter((m) => /^(dung|logs|haycock|woodlong|woodpile|dragged|sledge|cart|haywain|stall[a-z]*|trough|table|bench|inntable|hitch|privy|well|sweepwell|innkitchen|innwalk|inngate|cartshed)/.test(m.k.name)), sq = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8); for (const t of SK.trees.list) { const T = SK.trees.lib.trees[t.v]; if (T.height * t.s > 4.5) continue; const k = key(t.x, t.z); if (!sq.has(k)) sq.set(k, []); sq.get(k).push(t); }
    let n = 0; for (const m of things) { const x = m.m[12], z = m.m[14], b = m.k.o && m.k.name, R = /^(innkitchen|innwalk|inngate|cartshed)/.test(b) ? 3.4 : /^(dung|haywain|cart)/.test(b) ? 1.7 : 1.1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const t of sq.get(key(x + i * 8, z + j * 8)) || []) { const T = SK.trees.lib.trees[t.v]; if (t.s > 0.001 && Math.hypot(t.x - x, t.z - z) < R + 0.45 * T.radius * t.s) { t.s = 1e-4; t.h = 1e-3; t.br = 1e-3; n++; } } }
    SK.CLEARED && (SK.CLEARED.cut = n); } });
  /* list: the trees as they will stand; free(x, z): may a plant stand here. Says what it did */
  SK.clearOfHouses = (list, lib, bodies, free) => {
    for (const T of lib.trees) if (T.levels[0].vertices) pointsOf(T);
    const log = { turned: 0, moved: 0, smaller: 0, gone: 0, kept: [] };
    for (let i = list.length; i--;) { const t = list[i], T = lib.trees[t.v]; if (Math.abs(t.x) > 620 || Math.abs(t.z) > 620) continue; const R = reach(T, t), near = bodies.filter((b) => Math.hypot(b.x - t.x, b.z - t.z) < b.B.r + R + 1.2); const MOST = T.height * t.s > 5 ? 0.010 : 0.003; if (!near.length || share(T, t, near) <= MOST) continue;
      const b = near.reduce((a, q) => (Math.hypot(q.x - t.x, q.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? q : a)), dx = t.x - b.x, dz = t.z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, side = Math.abs(u) / b.w > Math.abs(v) / b.d ? [Math.sign(u), 0] : [0, Math.sign(v)], nx = side[0] * b.c + side[1] * b.s, nz = -side[0] * b.s + side[1] * b.c, y0 = SK.land.height(t.x, t.z), big = T.height * t.s > 5;
      let best = null; for (const m of big ? [1, 0.92, 0.84] : [1, 0.85, 0.7, 0.55, 0.42]) { for (const o of big ? [0, 0.8, 1.6, 2.4, 3.2] : [0, 0.3, 0.6, 0.95, 1.35, 1.8]) { const x = t.x + nx * o, z = t.z + nz * o; if (o && !free(x, z)) break; for (let a = 0; a < 8; a++) { const q = Object.assign({}, t, { x, z, y: t.y + SK.land.height(x, z) - y0, s: t.s * m, yaw: t.yaw + a * 0.7854 }); if (share(T, q, near) > MOST) continue; best = q; log[m < 1 ? 'smaller' : o ? 'moved' : 'turned']++; break; } if (best) break; } if (best) break; }
      if (best) Object.assign(t, { x: best.x, y: best.y, z: best.z, s: best.s, yaw: best.yaw }); else { log.gone++; if (big) log.kept.push([T.name, +t.x.toFixed(1), +t.z.toFixed(1)]); list.splice(i, 1); } }
    return log;
  };
})();
