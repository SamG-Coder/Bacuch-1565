/* What gathers along a way: rails that keep the cattle off the corn, round timber laid over a wet
   dip, a rail or a trunk dragged aside, stones carried off the field, a stretch of pales where the
   village begins. Set by the lie of the land: the timber lies where the way is lowest, the rails run
   where there is something to keep in or out, and nothing stands where a cart would have to turn. */
(() => {
  'use strict';
  const SK = window.SK, K = SK.kit, A = SK.parts, PI = Math.PI, mix = SK.mix, clamp = SK.clamp, smooth = SK.smooth, n2 = SK.noise2;
  const { rnd, sym, mat } = K, D = SK.models.define, R_ = { reach: [10, 32], levels: [3, 2, 1] };
  const bark = (b, t) => { const k = t || rnd(0.62, 0.95); mat(b, 'log', [k, k * 0.94, k * 0.85]); };

  /* ---------- round timber across a wet place: no two of one length, sunk in and trodden flat on top ---------- */
  for (const v of [0, 1]) D('corduroy' + v, (b, q) => {
    const n = [7, 9][v]; let z = -n * 0.105;
    for (let i = 0; i < n; i++) { const r = rnd(0.07, 0.125), l = rnd(0.95, 1.35), o = sym(0.16), y = r * 0.35 - (i === 0 || i === n - 1 ? 0.05 : 0); z += r; if (v && i === 5) { z += 0.12; } if (rnd(0, 1) < 0.45) mat(b, 'bark_oak', [0.72, 0.66, 0.58]); else bark(b, rnd(0.5, 0.82)); K.hewn(b, [-l + o, y + sym(0.02), z + sym(0.05)], [l + o, y + sym(0.02), z + sym(0.06)], r, { sides: q >= 3 ? 11 : 7, step: q >= 3 ? 0.35 : 0.8, flat: [0, 1, 0], bow: 0.03, checks: q >= 3 ? 1 : 0, caps: 'ab' }); z += r * 0.95; }
  }, R_);

  /* ---------- pales: split trunks rammed side by side, cut to a point, one or two given way ---------- */
  for (const v of [0, 1, 2]) D('pales' + v, (b, q) => {
    const n = q >= 2 ? 11 : 7; for (let i = 0; i < n; i++) { const x = -1 + ((i + 0.5) / n) * 2 + sym(0.015), r = (q >= 2 ? 0.082 : 0.13) * rnd(0.85, 1.12), gone = v === 2 && (i === 6 || i === 7), h = gone ? rnd(0.7, 1.0) : rnd(1.55, 1.95), lx = gone ? rnd(0.12, 0.4) : sym(0.035), lz = gone ? rnd(0.15, 0.35) : sym(0.035), k = rnd(0.72, 1.04); mat(b, 'log', [k, k * 0.96, k * 0.89]);
      const at = (y) => [x + (lx * y) / h, y, (lz * y) / h], s = q >= 3 ? 10 : 6; b.tube([at(-0.45), at(h * 0.5), at(h - 0.16)], [r * 1.04, r, r * 0.96], { sides: s }); mat(b, 'log', [k * 1.16, k * 1.08, k * 0.94]); b.tube([at(h - 0.16), at(h)], [r * 0.96, 0.014], { sides: s, caps: 'b' }); }
    for (const y of [1.15]) { bark(b); K.hewn(b, [-1.04, y, -0.11], [1.04, y + sym(0.03), -0.11], 0.045, { sides: 7, step: 0.7 }); }
  }, R_);

  /* ---------- a stem dragged off the way, its boughs hacked short ---------- */
  D('dragged', (b, q) => {
    const t = rnd(0.8, 1); mat(b, 'bark_oak', [t * 0.9, t * 0.88, t * 0.84]); K.hewn(b, [-2.3, 0.13, 0], [2.1, 0.1, 0.12], 0.17, { sides: q >= 3 ? 14 : 8, step: 0.4, bow: 0.09, taper: 0.7, caps: 'ab' });
    for (let i = 0; i < 7; i++) { const u = rnd(-1.7, 1.9), a = rnd(0.3, 2.8), l = rnd(0.14, 0.5); mat(b, 'bark_oak', [t * 0.8, t * 0.8, t * 0.76]); b.tube([[u, 0.13, 0.04], [u + 0.1 + sym(0.1), 0.13 + Math.sin(a) * l, 0.04 + Math.cos(a) * l]], [rnd(0.025, 0.05), 0.02], { sides: 6, caps: 'b' }); }
  }, R_);

  SK.module({
    name: 'wayside', label: 'beside the ways', order: 35.7,
    build({ land, layout: L }) {
      const put = SK.models.put, H = land.height, G = SK.GROUND, Y = SK.YARD, box = SK.colliders.addBox.bind(SK.colliders), s = {};
      const town = (x, z) => Math.hypot((x + 105) * 0.9, z + 268), out = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 500;
      const tall = (x, z) => Math.max(H(x, z), G.height(x, z));
      /* ---------- timber over the wet dips of the lesser ways ---------- */
      for (const w of L.roads) { if (w.quiet) continue;
        if (w.width > 2.7 || w.grade) continue; let last = -99;
        for (let a = 12; a < w.len[w.len.length - 1] - 10; a += 1.5) {
          const q = SK.lineAt(w, a); if (a - last < 46 || out(q.x, q.z)) continue;
          const h = SK.roadHeight(w, a), u = Math.min(SK.roadHeight(w, a - 9), SK.roadHeight(w, a + 9)) - h; if (u < 0.12 || SK.roadHeight(w, a - 1.5) < h || SK.roadHeight(w, a + 1.5) < h) continue;
          const r = land.riverDist(q.x, q.z); if (r.d < r.half + 5) continue; const R = SK.rng(Math.round(a * 7 + w.width * 100)), yaw = Math.atan2(-q.tz, q.tx) + PI / 2 + (R() - 0.5) * 0.24, k = 0.75 + R() * 0.25;
          put('corduroy' + (R() < 0.5 ? 0 : 1), { x: q.x, y: H(q.x, q.z) + 0.015, z: q.z, yaw, sx: clamp(w.width / 2 + 0.1, 0.75, 1.25), pitch: Math.atan2(H(q.x - q.tx, q.z - q.tz) - H(q.x + q.tx, q.z + q.tz), 2) * 0.8, tint: [k, k * 0.97, k * 0.92] }); last = a;
        }
      }
      /* ---------- rails along the open ways ---------- */
      const free = (x, z, m) => { G.sample(x, z, s); if (s.edge < m || s.water < 0.7) return false; const f = land.fieldAt(x, z); if (f && f.k > 0.4) return false; if (land.forest(x, z).k > 0.4 || land.yardAt(x, z) > 0.25 || land.plotsNear(x, z).some((p) => SK.plotDistance(p, x, z).d < 1.4)) return false; let ok = true; land.roadsNear(x, z, (r, d) => { if (d < r.width / 2 + m) ok = false; }); return ok && Y.clear(x, z, 0.35); };
      /* ---------- pales where the village begins ---------- */
      const pales_ = [];
      for (const [id, far] of [['lane', 92], ['high', 78], ['valley', 84], ['high', 96], ['fieldway', 104]]) {
        const w = L.roads.find((r) => r.id === id), R = SK.rng(far * 3 + w.width * 10); let at = -1; const end = w.len[w.len.length - 1]; for (let k = 1; k < end - 1 && at < 0; k += 1) { const p = SK.lineAt(w, k), o = SK.lineAt(w, k + 1); if ((town(p.x, p.z) - far) * (town(o.x, o.z) - far) <= 0) at = k; } if (at < 0) continue;
        for (const sd of [1, -1]) { const n = 2 + Math.floor(R() * 4); for (let i = 0; i < n; i++) { const q = SK.lineAt(w, at + i * 2), o = w.width / 2 + 1.5 + i * 0.22, x = q.x - q.tz * sd * o, z = q.z + q.tx * sd * o; if (!free(x, z, 0.8) || L.plots.some((p) => SK.plotDistance(p, x, z).d < 7) || Math.hypot(x - L.bridge.x, z - L.bridge.z) < 16) continue; const yaw = Math.atan2(-(q.tz + q.tx * sd * 0.11), q.tx - q.tz * sd * 0.11), c = 0.85 + R() * 0.2; put('pales' + (i === n - 1 ? 2 : Math.floor(R() * 2)), { x, y: H(x, z) - 0.04, z, yaw, sy: 0.92 + R() * 0.14, tint: [c, c, c] }); pales_.push([x, z]); box(x, z, 2, 0.25, yaw); } }
      }
      /* ---------- and the rails ---------- */
      for (const w of L.roads) { if (w.quiet) continue;
        if (w.width < 1.4 || w.grade) continue; const end = w.len[w.len.length - 1];
        for (const sd of [1, -1]) {
          let a = 8 + SK.hash2(w.width * 10, sd, 3) * 20;
          while (a < end - 8) {
            const R = SK.rng(Math.round(a * 13 + sd * 7 + w.width * 1000)), q0 = SK.lineAt(w, a); if (out(q0.x, q0.z) || n2(a / 31 + sd * 17, w.width * 9, 911) < 0.50) { a += 6; continue; }
            const n = 5 + Math.floor(R() * 7), off = w.width / 2 + 1.75 + R() * 0.9, P = []; for (let i = 0; i <= n; i++) { const q = SK.lineAt(w, Math.min(end, a + i * 2)), o = off + (n2((a + i * 2) / 9, sd * 5, 913) - 0.5) * 0.7; P.push([q.x - q.tz * sd * o, q.z + q.tx * sd * o]); }
            /* a rail fence keeps something in or out: it is not begun for two steps, nor where ways meet, nor at the bridge. It runs without a gap as far as the ground is free, and stands on a post at either end */
            const ok_ = (p) => { if (!free(p[0], p[1], 0.75) || pales_.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 3.2) || Math.hypot(p[0] - L.bridge.x, p[1] - L.bridge.z) < 13) return false; let hit = false; land.roadsNear(p[0], p[1], (r, d) => { if (r !== w && d < r.width / 2 + 5) hit = true; }); return !hit; };
            let m = 0; while (m <= n && ok_(P[m])) m++; m--; if (m < 4) { a += 8; continue; }
            const c = 0.82 + R() * 0.2, post_ = (p) => put('end_rail', { x: p[0], y: H(...p) - 0.06, z: p[1], yaw: R() * 0.4, tint: [c, c, c] }); post_(P[0]); post_(P[m]);
            for (let i = 0; i < m; i++) {
              const [p, e] = [P[i], P[i + 1]], x = (p[0] + e[0]) / 2, z = (p[1] + e[1]) / 2, l = Math.hypot(e[0] - p[0], e[1] - p[1]), yaw = Math.atan2(-(e[1] - p[1]), e[0] - p[0]), h0 = H(...p), h1 = H(...e);
              const it = put('rail' + (R() < 0.2 ? 1 : R() < 0.5 ? 0 : 2), { x, y: (h0 + h1) / 2 - 0.05, z, yaw, sx: l / 2, sy: 0.9 + R() * 0.12, tint: [c, c, c] }); it.m[1] = it.d[1] = (h1 - h0) / 2; box(x, z, l, 0.16, yaw);
            }
            a += n * 2 + 14 + R() * 34;
          }
        }
      }
      /* ---------- what was put down beside the way and left ---------- */
      for (const w of L.roads) { if (w.quiet) continue;
        if (w.width < 1.4) continue; const R = SK.rng(Math.round(w.width * 777 + w.len.length)), end = w.len[w.len.length - 1];
        for (let a = 14 + R() * 20; a < end - 8; a += 17 + R() * 30) {
          const q = SK.lineAt(w, a), sd = R() < 0.5 ? 1 : -1, f = land.forest(q.x, q.z).k, t = town(q.x, q.z), along = Math.atan2(-q.tz, q.tx), roll = R(); if (out(q.x, q.z)) continue;
          const [name, r, turn] = t < 75 ? (roll < 0.34 ? ['strew0', 0.9, 6] : roll < 0.52 ? ['strew1', 0.9, 6] : roll < 0.7 ? ['logs', 1.5, 0.3] : roll < 0.84 ? ['hurdles', 0.8, 0.4] : ['stumps0', 0.9, 0.5]) : f > 0.3 ? (roll < 0.42 ? ['dragged', 1.5, 0.7] : roll < 0.72 ? ['logs', 1.6, 0.3] : ['woodlong', 1.4, 0.2]) : (roll < 0.42 ? ['cairn', 1.1, 6] : roll < 0.6 ? ['dragged', 1.4, 0.8] : roll < 0.75 ? ['logs', 1.6, 0.3] : roll < 0.88 ? ['hurdles', 0.8, 0.4] : ['sledge', 1.1, 0.5]);
          if (!SK.models.by[name]) continue;
          for (let k = 0; k < 5; k++) { const o = w.width / 2 + r * (/strew/.test(name) ? 0.2 : 0.62) + 1.15 + R() * 1.3, x = q.x - q.tz * sd * o, z = q.z + q.tx * sd * o, g = land.fieldAt(x, z); if (g && g.k > 0.3) continue; if (Y.place(name, x, z, along + (R() - 0.5) * turn, r, { soft: /strew/.test(name), scale: name === 'cairn' ? 0.6 + R() * 0.45 : 1 })) break; }
        }
      }
      void mix; void smooth;
    },
  });
})();
