/* Where people walk. Nobody lays out a footpath: the door opens, and for two hundred years someone goes from it to the well, to the barn, to the gate, always the
   shortest way that is not too steep, not through the beans and not over the fence. So it is worked out here as it came about, once, while the land is made: from every
   door the way to each place its people go to, over a ground that costs more to cross the rougher it is and less the more it is trodden already (so ways draw together and
   cut the corners of the roads). What comes out is one number a spot, how much it is walked on, and from it all the rest: grass first lies down, then thins and yellows,
   then is gone; the earth is pressed a hand lower; stones come through. Nothing is loaded, and there is no edge anywhere (docs/grafika/05, point 4) */
(() => {
  'use strict';
  const SK = window.SK, { clamp, smooth, mix } = SK;
  SK.wear = (G, N, STEP, X0) => {
    const t0 = performance.now(), L = SK.LAYOUT, land = SK.land, n2 = SK.noise2, { A, B, C, D, W, H } = G, K = SK.WEAR === undefined ? 1 : SK.WEAR; if (!K) return null;
    /* the ground of the village by whole metres, for finding the way; by half metres for what is left on it */
    const bx = -326, bz = -424, nx = 348, nz = 296, cost = new Float32Array(nx * nz).fill(1), shut = new Uint8Array(nx * nz), at = (x, z) => Math.round(z - bz) * nx + Math.round(x - bx), inside = (x, z) => x > bx + 2 && z > bz + 2 && x < bx + nx - 3 && z < bz + nz - 3;
    const G_ = (x, z) => (Math.round((z - X0) / STEP) * N + Math.round((x - X0) / STEP));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = bx + i, z = bz + j, k = G_(x, z), q = k * 4, edge = A[q] / 255 * 6 - A[q + 1] / 255 * 4, water = A[q + 3] / 255 * 4 - 1, dx = H[k + 2] - H[k - 2], dz = H[k + 2 * N] - H[k - 2 * N], fall = Math.hypot(dx, dz) / (4 * STEP);
      let c = 1.25 + 0.5 * C[q + 1] / 255 + 0.35 * (n2(x / 9, z / 9, 1201) - 0.5); c = mix(c, 0.55, smooth(0.5, -0.1, edge)); c = Math.min(c, 1.3 - 0.45 * A[q + 2] / 255); c *= 1 + fall * fall * 14;
      if (B[q] > 90) c += 14; if (water < 0.35) c += 60; cost[j * nx + i] = c;
    }
    const around = (x, z, r, f) => { for (let j = Math.ceil(z - r); j <= z + r; j++) for (let i = Math.ceil(x - r); i <= x + r; i++) if (inside(i, j)) f(i, j, at(i, j)); };
    for (const p of L.plots) around(p.x, p.z, Math.hypot(p.w, p.d) / 2 + 2, (x, z, k) => { const d = SK.plotDistance(p, x, z).d; if (d < 0.45) shut[k] = 1; else if (d < 1.3) cost[k] += 0.5; });
    for (const w of L.walls) {
      const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (l < 0.5) continue; const open = w.gate ? ((w.kind === 'plank' || w.kind === 'stone' || w.wide) && l > 4.4 ? 1.3 : Math.min(0.95, l / 2)) : 0;
      for (let t = 0; t <= l; t += 0.4) { if (open && Math.abs(t - l / 2) < open) continue; const x = w.a[0] + (w.b[0] - w.a[0]) * t / l, z = w.a[1] + (w.b[1] - w.a[1]) * t / l; if (inside(x, z)) shut[at(x, z)] = 1; }
    }
    for (const [x, z, w, d] of L.nopath || []) around(x, z, Math.hypot(w, d) / 2, (i, j, k) => { if (Math.abs(i - x) < w / 2 && Math.abs(j - z) < d / 2) shut[k] = 1; });
    const things = L.farms.flatMap((f) => f.slots); for (const s of things) around(s.x, s.z, s.r * 0.7, (x, z, k) => { cost[k] += 6; });
    /* spots one can stand on: the nearest that is open */
    const stand = (x, z) => { if (!inside(x, z)) return -1; let best = -1, d0 = 9; around(x, z, 3, (i, j, k) => { const d = Math.hypot(i - x, j - z); if (!shut[k] && d < d0) { d0 = d; best = k; } }); return best; };
    const doorsOf = (p) => { const o = SK.OPENINGS[p.type], out = []; if (o) for (const s of 'SENW') for (const h of o[s] || []) if (h[4] === 1) { const u = (h[0] + h[1]) / 2, g = 0.75, [lx, lz] = s === 'S' ? [-o.X + u, o.Z + g] : s === 'N' ? [o.X - u, -o.Z - g] : s === 'E' ? [o.X + g, o.Z - u] : [-o.X - g, -o.Z + u], c = Math.cos(p.front), n = Math.sin(p.front), x = lx * (p.flip || 1); out.push([p.x + x * c + lz * n, p.z - x * n + lz * c, h[1] - h[0]]); } if (!out.length) { const [x, z] = SK.plotPoint(p, 0, p.d / 2 + 0.8); out.push([x, z, 1.2]); } return out; };
    /* from one spot to all others, as far as far: buckets by tenths of a metre (Dial 1969) */
    const dist = new Float32Array(nx * nz), from = new Int32Array(nx * nz), STEPS = [[1, 1], [-1, 1], [nx, 1], [-nx, 1], [nx + 1, 1.414], [nx - 1, 1.414], [-nx + 1, 1.414], [-nx - 1, 1.414]];
    const flood = (k0, far) => {
      dist.fill(1e9); from.fill(-1); const buckets = []; const put = (k, d) => { const b = Math.floor(d * 2); (buckets[b] || (buckets[b] = [])).push(k); }; dist[k0] = 0; put(k0, 0);
      for (let b = 0; b < buckets.length && b < far * 2; b++) { const q = buckets[b]; if (!q) continue; for (let a = 0; a < q.length; a++) { const k = q[a], d = dist[k]; if (Math.floor(d * 2) !== b) continue; for (const [s, l] of STEPS) { const m = k + s; if (m < 0 || m >= dist.length || shut[m]) continue; const e = d + l * 0.5 * (cost[k] + cost[m]); if (e < dist[m] - 1e-4) { dist[m] = e; from[m] = k; put(m, e); } } } }
    };
    /* what is trodden, by half metres */
    const gx = nx * 2, gz = nz * 2, T = new Float32Array(gx * gz), press = (x, z, r, f) => { for (let j = Math.max(0, Math.floor((z - r - bz) * 2)); j <= Math.min(gz - 1, (z + r - bz) * 2); j++) for (let i = Math.max(0, Math.floor((x - r - bx) * 2)); i <= Math.min(gx - 1, (x + r - bx) * 2); i++) { const d2 = ((i / 2 + bx - x) ** 2 + (j / 2 + bz - z) ** 2) / (r * r); if (d2 < 1) T[j * gx + i] += f * (1 - d2) * (1 - d2); } };
    let walks = 0; const seed = SK.rng(1207); G.flagged = [];
    const line = (k1) => { let P = []; for (let k = k1; k >= 0; k = from[k]) P.push([k % nx + bx, Math.floor(k / nx) + bz]); for (let t = 0; t < 4; t++) P = P.map((p, i) => i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4]); return P; };
    const walk = (k1, often) => {
      if (k1 < 0 || dist[k1] > 1e8) return; let P = []; for (let k = k1; k >= 0; k = from[k]) P.push([k % nx + bx, Math.floor(k / nx) + bz]); if (P.length < 3) return; walks++;
      /* the line of cells made into a line of feet: rounded, and never drawn twice alike */
      for (let t = 0; t < 4; t++) P = P.map((p, i) => i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4]);
      const s0 = seed() * 90, wide = 0.75 + 0.35 * Math.min(1, often);
      for (let i = 1, s = 0; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [-(b[1] - a[1]) / (l || 1), (b[0] - a[0]) / (l || 1)]; for (let t = 0; t < l; t += 0.5, s += 0.5) { const o = (n2(s / 6, s0, 1203) - 0.5) * 0.9, f = often * (0.75 + 0.5 * n2(s / 4, s0 + 7, 1205)); press(a[0] + (b[0] - a[0]) * t / l + u[0] * o, a[1] + (b[1] - a[1]) * t / l + u[1] * o, wide, f * 0.42); } const k = at(b[0], b[1]); cost[k] = Math.max(0.5, cost[k] * (1 - 0.16 * often)); }
    };
    /* first the ways within each farm: they are walked twenty times a day */
    const roadNear = (x, z) => { let best = null, d0 = 40; for (const r of L.roads) if (r.width > 1.9 || r.id === 'castle') for (const [a, b] of r.pts ? r.pts.slice(1).map((p, i) => [r.pts[i], p]) : r.points.slice(1).map((p, i) => [r.points[i], p])) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), q = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(q[0] - x, q[1] - z); if (d < d0) { d0 = d; best = q; } } return best; };
    const OFTEN = { woodpile: 0.6, woodlong: 0.5, chopping: 0.7, trough: 0.8, dung: 0.5, hives: 0.25, barrow: 0.2, dovecote: 0.3, grind: 0.4, barrel: 0.4, haystack0: 0.25, haystack1: 0.25, charcoal: 0.4, logs: 0.4 }, homes = [];
    for (const f of L.farms) {
      const [hx, hz] = doorsOf(f.house)[0], k0 = stand(hx, hz); if (k0 < 0) continue; homes.push({ f, k0, x: hx, z: hz }); flood(k0, 70); const road = roadNear(hx, hz); if (road) { const paved = (homes.length % 3 === 1), k1 = stand(...road); walk(k1, paved ? 0.45 : 1.3); if (paved && k1 >= 0 && dist[k1] < 1e8) G.flagged.push(line(k1).reverse()); }
      for (const p of f.own) if (p !== f.house) doorsOf(p).forEach(([x, z], i) => walk(stand(x, z), (/barn|shed/.test(p.type) ? 0.8 : 0.5) * (i ? 0.5 : 1)));
      for (const s of f.slots) if (OFTEN[s.name]) walk(stand(s.x + (hx - s.x) * Math.min(0.4, (s.r + 0.6) / (Math.hypot(hx - s.x, hz - s.z) || 1)), s.z + (hz - s.z) * Math.min(0.4, (s.r + 0.6) / (Math.hypot(hx - s.x, hz - s.z) || 1))), OFTEN[s.name]);
      if (f.barn) { const b = doorsOf(f.barn)[0]; if (b && road) { const k = stand(b[0], b[1]); if (k >= 0) { flood(k, 70); walk(stand(...road), 0.7); } } }
    }
    /* then those of the whole village: to the well, under the linden, to the tavern, to church, to the smith; and over to the neighbours */
    const of_ = (id) => { const p = L.plots.find((q) => q.id === id); return p ? doorsOf(p)[0] : null; };
    for (const [q, often, far] of [[[L.well.x + 1.6, L.well.z - 0.8], 0.75, 150], [of_('tavern'), 0.5, 190], [of_('church'), 0.5, 220], [of_('smithy'), 0.35, 190], [[L.linden.x - 1.5, L.linden.z + 2.4], 0.35, 110], [of_('mill'), 0.25, 240]]) { if (!q) continue; const k = stand(q[0], q[1]); if (k < 0) continue; flood(k, far * 1.2); for (const h of homes) walk(h.k0, often * (0.7 + 0.6 * seed())); }
    for (const h of homes) { const near = homes.filter((o) => o !== h).map((o) => [Math.hypot(o.x - h.x, o.z - h.z), o]).sort((a, b) => a[0] - b[0]).slice(0, 2); flood(h.k0, 90); for (const [, o] of near) walk(o.k0, 0.35); }
    /* where one does not walk but stands: before every door, at the well, in the gate, by the block and the trough */
    for (const p of L.plots) for (const [x, z, w] of doorsOf(p)) { const r = /barn|shed|gran/.test(p.type) ? 1.5 + w * 0.35 : 1.9; press(x, z, r, 1.25); }
    for (const s of things) if (OFTEN[s.name]) press(s.x, s.z, s.r + 1.2, s.name === 'trough' || s.name === 'chopping' ? 1.0 : OFTEN[s.name]); for (const s of things) if (/hay|cart|covered/.test(s.name)) press(s.x, s.z, s.r + 1.6, 0.35);
    press(L.well.x, L.well.z, 3.4, 1.6); press(L.linden.x, L.linden.z, 4.2, 0.4); for (const w of L.walls) if (w.gate) press((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2, 1.7, 0.8);
    /* what the thatch sheds falls on one line round the house and washes it bare to the pebbles; inside that line the wall's foot is splashed with mud, and nothing grows */
    const drip = new Float32Array(gx * gz), foot = new Float32Array(gx * gz);
    for (const p of L.plots) { if (p.type === 'church') continue; const R = Math.hypot(p.w, p.d) / 2 + 2, out = /^(barn|shed|coop|gran)/.test(p.type) ? 0.55 : 0.75; for (let z = p.z - R; z <= p.z + R; z += 0.5) for (let x = p.x - R; x <= p.x + R; x += 0.5) { if (!inside(x, z)) continue; const i = Math.round((x - bx) * 2), j = Math.round((z - bz) * 2), q = j * gx + i, X = i / 2 + bx, Z = j / 2 + bz, d = SK.plotDistance(p, X, Z).d + (n2(X / 1.7, Z / 1.7, 1211) - 0.5) * 0.3; drip[q] = Math.max(drip[q], smooth(0.55, 0.1, Math.abs(d - out)) * (0.55 + 0.45 * n2(X / 2.3, Z / 2.3, 1213))); foot[q] = Math.max(foot[q], smooth(0.75, 0.25, d)); } }
    /* The lie of the land about it all. What is walked on sinks, what is not stays: so the grass between the ways stands on low backs, the earth has crept up against walls and
       fences where no foot comes, and out on the old meadow every step goes over ants' hills, tussock feet and the marks of hooves */
    const near = new Float32Array(gx * gz); { const B_ = new Float32Array(gx * gz), r = 3; for (let j = 0; j < gz; j++) { let a = 0; for (let i = -r; i < gx; i++) { if (i + r < gx) a += Math.min(1, T[j * gx + i + r]); if (i - r - 1 >= 0) a -= Math.min(1, T[j * gx + i - r - 1]); if (i >= 0) B_[j * gx + i] = a; } } for (let i = 0; i < gx; i++) { let a = 0; for (let j = -r; j < gz; j++) { if (j + r < gz) a += B_[(j + r) * gx + i]; if (j - r - 1 >= 0) a -= B_[(j - r - 1) * gx + i]; if (j >= 0) near[j * gx + i] = a / ((2 * r + 1) ** 2); } } }
    const bank = new Float32Array(gx * gz); for (const w of L.walls) { const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (w.gate || l < 0.5) continue; for (let t = 0; t <= l; t += 0.4) { const x = w.a[0] + (w.b[0] - w.a[0]) * t / l, z = w.a[1] + (w.b[1] - w.a[1]) * t / l, f = 0.35 + 0.65 * n2(x / 3.3, z / 3.3, 1221); for (let j = Math.floor((z - 1 - bz) * 2); j <= (z + 1 - bz) * 2; j++) for (let i = Math.floor((x - 1 - bx) * 2); i <= (x + 1 - bx) * 2; i++) if (i >= 0 && j >= 0 && i < gx && j < gz) bank[j * gx + i] = Math.max(bank[j * gx + i], f * smooth(1.0, 0.1, Math.hypot(i / 2 + bx - x, j / 2 + bz - z))); } }
    for (let j = 2; j < gz - 2; j++) for (let i = 2; i < gx - 2; i++) {
      const q = j * gx + i, x = i / 2 + bx, z = j / 2 + bz, k = G_(x, z), a = k * 4, edge = A[a] / 255 * 6 - A[a + 1] / 255 * 4; if (edge < 0.1 || B[a] > 60 || A[a + 3] / 255 * 4 - 1 < 0.5 || B[a + 1] > 90) continue;
      const t = 1 - Math.exp(-T[q] * 1.15), still = 1 - smooth(0.05, 0.4, t), out = smooth(0.1, 0.9, edge), meadow = smooth(0.6, 2.2, edge) * smooth(60, 20, B[a]) * still * (1 - foot[q]);
      let up = 0.075 * smooth(0.04, 0.35, near[q]) * still * smooth(0.0, 0.6, edge) + 0.085 * bank[q] * still + 0.06 * foot[q] * still;
      if (meadow > 0.02) { const lump = n2(x / 1.15, z / 1.15, 1223), where = smooth(0.40, 0.62, n2(x / 11, z / 11, 1225)), knob = smooth(0.60, 0.88, lump); up += meadow * ((0.03 + 0.10 * where) * knob + 0.16 * (n2(x / 5.2, z / 5.2, 1227) - 0.5) * (0.4 + 0.6 * where)); if (knob * where > 0.35) { C[a + 1] = Math.min(255, C[a + 1] * 1.25); D[a + 3] = Math.max(D[a + 3], 110 * knob * where); } }
      if ((L.paved || []).some((q) => Math.abs(x - q[0]) < q[2] / 2 && Math.abs(z - q[1]) < q[3] / 2)) up = 0;
      H[k] += up * out * K * smooth(78, 95, Math.hypot(x - L.crag.x, z - L.crag.z));      /* the crag is left as it is: rocks and trees there were set down by how steep it falls */
      /* a stand of tall feathery grass where nobody mows: damp, along fences, in the corners the scythe cannot turn in */
      if (G.F[k * 2 + 1] < 60 && t < 0.15 && edge > 1.2 && B[a] < 25 && B[a + 1] < 40) { const st = smooth(0.66, 0.74, n2(x / 8.5, z / 8.5, 1229) * 0.8 + n2(x / 1.9, z / 1.9, 1231) * 0.2 + 0.10 * bank[q]) * (land.toftAt(x, z) ? 0 : 1); if (st > 0.3) { G.F[k * 2] = Math.max(G.F[k * 2], 255 * (0.35 + 0.65 * st)); G.F[k * 2 + 1] = 84; C[a + 1] = Math.max(C[a + 1], 190); } }
    }
    /* mown ground: a hand high, paler, palest and flattest under the rows the rake has left (26c) */
    for (const [cx, cz, w, d, ya] of SK.MOWN) { const c = Math.cos(ya), n = Math.sin(ya), R_ = Math.hypot(w, d) / 2 + 4; for (let z = Math.round(cz - R_); z < cz + R_; z += 0.5) for (let x = Math.round(cx - R_); x < cx + R_; x += 0.5) { const dx = x - cx, dz = z - cz, u = dx * c - dz * n, v = dx * n + dz * c, on = smooth(1.5, -1.5, Math.max(Math.abs(u) - w / 2, Math.abs(v) - d / 2) + (n2(x / 3, z / 3, 1233) - 0.5) * 3); if (on < 0.02) continue; const k = G_(x, z), a = k * 4; if (!(k > 0) || B[a] > 40 || B[a + 1] > 60 || A[a] / 255 * 6 - A[a + 1] / 255 * 4 < 0.4) continue;
      const row = ((v + d / 2 - 1 - (n2(u / 7, Math.round((v + d / 2 - 1) / SK.RAKE) * SK.RAKE - d / 2 + 1, 1301) - 0.5) * 1.5) / SK.RAKE) % 1, lie = smooth(0.16, 0.05, Math.min(Math.abs(row), 1 - Math.abs(row))); C[a + 1] = mix(C[a + 1], 46 + 40 * n2(x / 2, z / 2, 1235), on); C[a + 2] *= 1 - 0.85 * on; C[a] *= 1 - 0.25 * on * lie; G.F[k * 2] *= 1 - on; D[a + 3] = Math.max(D[a + 3], on * (95 + 120 * lie)); } }
    /* and laid into the maps of the land */
    let bare = 0; const before = (k) => k;
    for (let j = 2; j < gz - 2; j++) for (let i = 2; i < gx - 2; i++) {
      const q = j * gx + i, x = i / 2 + bx, z = j / 2 + bz; let t = T[q]; const dr = drip[q], ft = foot[q]; if (t < 0.01 && dr < 0.02 && ft < 0.02) continue;
      const k = before(G_(x, z)), a = k * 4, hard = B[a] > 90 ? 0.25 : 1; t = (1 - Math.exp(-t * 1.15)) * hard * K; const w = Math.max(t, 0.62 * ft * hard, 0.7 * dr * hard), edge = A[a] / 255 * 6 - A[a + 1] / 255 * 4;
      if (A[a + 3] / 255 * 4 - 1 < 0.2) continue; if (w > 0.5) bare++;
      /* the grass: first it lies down, then it yellows and thins, then it is gone. The map of bare earth (A.b) asks for half before it shows any */
      C[a + 1] *= 1 - 0.94 * smooth(0.02, 0.28, w); C[a] *= 1 - 0.72 * smooth(0.12, 0.62, w); C[a + 2] *= 1 - 0.9 * smooth(0.05, 0.4, w); D[a + 3] = Math.max(D[a + 3], 215 * smooth(0.06, 0.34, w) * (1 - 0.5 * smooth(0.5, 0.8, w))); A[a + 2] = Math.max(A[a + 2], 255 * smooth(0.10, 0.80, w));
      W[a] *= 1 - 0.5 * smooth(0.72, 0.95, t) * smooth(0.3, -0.3, edge);      /* the green back of a road is worn through where people cross it */
      W[a + 3] = Math.max(W[a + 3], 255 * 0.55 * dr); W[a + 2] = Math.max(W[a + 2], 255 * (0.55 * ft * (1 - dr)));
      H[k] -= (0.075 * smooth(0.2, 0.95, t) + 0.02 * dr) * smooth(-0.4, 0.2, edge);
    }
    G.trodden = (x, z) => { const i = Math.round((x - bx) * 2), j = Math.round((z - bz) * 2); return i < 0 || j < 0 || i >= gx || j >= gz ? 0 : 1 - Math.exp(-T[j * gx + i] * 1.15); };
    return (G.wearInfo = { ms: Math.round(performance.now() - t0), walks, bare });
  };
  /* benches, butts and stacks find their place later, when the houses stand: the ground about them is trodden then */
  SK.wearLate = (G, N, STEP, X0) => {
    if (SK.WEAR === 0) return; const { A, C, D } = G, R = { bench2: [1.15, 0.62, 0.75], rainbarrel: [0.8, 0.5, 0], barrel: [0.8, 0.45, 0], woodpile: [1.9, 0.6, 0], woodlong: [2.4, 0.6, 0], chopping: [1.6, 0.8, 0], sawhorse: [1.6, 0.7, 0], grind: [1.3, 0.6, 0], shinglestack: [1.2, 0.45, 0], washing: [1.6, 0.4, 0], washing2: [1.6, 0.4, 0] };
    for (const t of SK.models.list) { const o = R[t.k.name]; if (!o) continue; const [r, f, ahead] = o, yaw = Math.atan2(t.d[8], t.d[10]), x0 = t.d[12] + Math.sin(yaw) * ahead, z0 = t.d[14] + Math.cos(yaw) * ahead;
      for (let j = Math.ceil((z0 - r - X0) / STEP); j <= (z0 + r - X0) / STEP; j++) for (let i = Math.ceil((x0 - r - X0) / STEP); i <= (x0 + r - X0) / STEP; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const a = (j * N + i) * 4, d = Math.hypot(X0 + i * STEP - x0, X0 + j * STEP - z0) / r; if (d >= 1) continue; const w = f * (1 - d * d); C[a + 1] *= 1 - 0.95 * smooth(0.02, 0.3, w); C[a] *= 1 - 0.6 * smooth(0.1, 0.7, w); D[a + 3] = Math.max(D[a + 3], 200 * smooth(0.05, 0.4, w)); A[a + 2] = Math.max(A[a + 2], 255 * smooth(0.12, 0.85, w)); } }
  };
})();
