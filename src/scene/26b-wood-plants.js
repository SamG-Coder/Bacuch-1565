/* What grows on a wood's floor beside ferns: wood sorrel, feather moss in carpets, wavy hair
   grass, lily of the valley, woodruff, heather, horsetail, fireweed, foxglove, seedling oaks and
   beeches, five sorts of mushroom and the wood ants' hill. Modelled here leaf by leaf with the
   tools of 27-plants, which lays them out and draws them */
(() => {
  'use strict';
  const SK = window.SK, TAU = Math.PI * 2;
  SK.woodPlants = (t) => {
    const { V, K, paint, ribbon, arc, stalk, leafShape, corolla, speck, tri, dirOf } = t, up = [0, 1, 0];
    const any = (r, list) => list[(r() * list.length) | 0];
    const spot = (r, R) => { const a = r() * TAU, d = Math.sqrt(r()) * R; return [Math.cos(a) * d, 0, Math.sin(a) * d]; };

    /* a round thing turned on a lathe: rows of [radius, height, light], smooth all over; lean carries the top aside */
    const turned = (b, at, rows, sides, o) => {
      const q = o || {}, lean = q.lean || [0, 0], top = rows[rows.length - 1][1] || 1, wave = q.wave || 0, n = q.waves || 5, ph = q.turn || 0, grid = [];
      rows.forEach(([r, y, ao], i) => {
        const p = rows[Math.max(0, i - 1)], e = rows[Math.min(rows.length - 1, i + 1)], dr = e[0] - p[0], dy = e[1] - p[1], l = Math.hypot(dr, dy) || 1, row = [], g = y / top;
        for (let s = 0; s <= sides; s++) { const a = s / sides * TAU, w = 1 + wave * Math.sin(a * n + ph) * (q.rim ? Math.max(0, i / (rows.length - 1)) : 1), c = Math.cos(a), z = Math.sin(a); row.push(b.vertex([at[0] + lean[0] * g + c * r * w, at[1] + y, at[2] + lean[1] * g + z * r * w], V.norm([c * dy / l, -dr / l + (r < 1e-4 ? 1 : 0), z * dy / l]), s / sides * 2 - 1, i / (rows.length - 1), ao === undefined ? 1 : ao, 0)); }
        grid.push(row);
      });
      for (let i = 0; i + 1 < grid.length; i++) for (let s = 0; s < sides; s++) b.index(grid[i][s], grid[i + 1][s], grid[i + 1][s + 1]).index(grid[i][s], grid[i + 1][s + 1], grid[i][s + 1]);
    };
    /* the heart-shaped leaflet of sorrel: folded along its rib, notched at the far end */
    const heart = (b, c, yaw, pitch, L, ao) => {
      const f = dirOf(yaw, pitch), s = [-Math.sin(yaw), 0, Math.cos(yaw)], n = V.norm(V.cross(s, f)), nn = n[1] < 0 ? V.scale(n, -1) : n, P = (u, v, h) => V.add(V.add(V.add(c, V.scale(f, u * L)), V.scale(s, v * L)), V.scale(nn, h * L)), nl = V.norm(V.add(nn, V.scale(s, 0.4))), nr = V.norm(V.sub(nn, V.scale(s, 0.4)));
      const o = b.vertex(c, nn, 0, 0, ao * 0.8, 0.3), m = b.vertex(P(0.82, 0, 0), nn, 0, 0.8, ao, 0.4), a1 = b.vertex(P(0.55, 0.5, 0.17), nr, 0.8, 0.5, ao, 0.4), a2 = b.vertex(P(0.98, 0.36, 0.1), nr, 0.5, 1, ao, 0.4), b1 = b.vertex(P(0.55, -0.5, 0.17), nl, -0.8, 0.5, ao, 0.4), b2 = b.vertex(P(0.98, -0.36, 0.1), nl, -0.5, 1, ao, 0.4);
      b.index(o, a1, a2).index(o, a2, m).index(o, m, b2).index(o, b2, b1);
    };
    /* one mushroom: stem and cap as they are when cut through */
    const shroom = (b, r, lite, at, h, w, cap, stem, o) => {
      const q = o || {}, sides = lite ? 7 : 18, lean = [(r() - 0.5) * h * 0.35, (r() - 0.5) * h * 0.35], thick = (q.thick || 0.22) * w, open = q.open === undefined ? 0.5 : q.open, high = w * (q.high || 0.62) * (1.15 - open * 0.5);
      paint(b, stem, K.HEART, 0); turned(b, [at[0], at[1] - 0.015, at[2]], lite ? [[thick * 1.2, 0, 0.4], [thick * 0.8, h + 0.015, 0.7]] : [[thick * (q.bulb || 1.35), 0, 0.4], [thick * (q.bulb || 1.35), h * 0.16, 0.6], [thick, h * 0.42, 0.85], [thick * 0.82, h * 0.8, 0.8], [thick * 0.86, h + 0.015, 0.5]], lite ? 5 : 11, { lean, wave: 0.05, waves: 3, turn: r() * 6 });
      const c = [at[0] + lean[0], at[1] + h, at[2] + lean[1]];
      if (!lite && q.ring) { paint(b, '#d8d0bd', K.HEART, 0); turned(b, [at[0] + lean[0] * 0.75, at[1] + h * 0.72, at[2] + lean[1] * 0.75], [[thick * 0.85, 0.004, 0.7], [thick * 1.9, -0.004, 0.9], [thick * 1.9, -0.0055, 0.6]], 14, { wave: 0.1, waves: 4 }); }
      /* gills or pores below, then the round of the cap over its rim */
      paint(b, q.under || stem, K.HEART, 0); turned(b, c, [[thick * 0.8, 0.0, 0.3], [w * 0.55, -high * 0.05, 0.45], [w * 0.95, -high * 0.02 * (1 + open), 0.6]], sides, { wave: 0.03, waves: 5 });
      paint(b, cap, K.HEART, 0); const rows = [[w * 0.95, -high * 0.02 * (1 + open), 0.65], [w, high * 0.1, 0.9]]; for (let i = 1, n = lite ? 3 : 7; i <= n; i++) { const e = i / n * 1.5708; rows.push([i === n ? 0 : w * Math.cos(e) * (1 + 0.04 * Math.sin(i)), high * (0.1 + 0.9 * Math.sin(e)) - (q.dent || 0) * w * Math.pow(i / n, 3), 1]); }
      turned(b, c, rows, sides, { wave: q.wave || 0.035, waves: 4 + ((r() * 3) | 0), turn: r() * 6 });
      if (!lite && q.warts) { for (let i = 0; i < 34; i++) { const e = Math.asin(0.12 + 0.86 * Math.sqrt((i + 0.5) / 34)) , a = i * 2.39996 + r() * 0.5, R = w * Math.cos(e), s = w * (0.05 + r() * 0.055); paint(b, '#cfc8b6', K.HEART, 0); b.blob([c[0] + Math.cos(a) * R, c[1] + high * (0.1 + 0.9 * Math.sin(e)), c[2] + Math.sin(a) * R], [s, s * 0.55, s], { rows: 3, sides: 5, lump: 0.3, seed: i }); } }
      if (lite && q.warts) { paint(b, '#cfc8b6', K.HEART, 0); for (let i = 0; i < 6; i++) { const a = i * 2.4, R = w * (0.2 + 0.1 * i); speck(b, [c[0] + Math.cos(a) * R, c[1] + high * (1.02 - 0.5 * (R / w) * (R / w)), c[2] + Math.sin(a) * R], w * 0.13, '#cfc8b6', K.HEART, r); } }
    };

    const species = {
      /* wood sorrel: a hand high at most, three hearts on every stalk, half folded in the sun; a few white bells with it */
      oxalis(b, r, lite) {
        for (let i = 0, n = lite ? 34 : 104; i < n; i++) {
          const c = spot(r, 0.34), h = (0.042 + r() * 0.055) * (1.15 - Math.hypot(c[0], c[2])), top = [c[0] + (r() - 0.5) * 0.02, h, c[2] + (r() - 0.5) * 0.02], L = (0.017 + r() * 0.012) * (lite ? 1.75 : 1), turn = r() * TAU, drop = -0.5 * r() - (r() > 0.85 ? 0.6 : 0);
          if (!lite) { paint(b, '#8a7a4e', K.STEM, 0.3); tri(b, top, [c[0] + 0.0009, 0, c[2]], [c[0] - 0.0009, 0, c[2] + 0.0006], up, 0.2, 0.5); }
          paint(b, any(r, ['#5d7c33', '#6a8a3b', '#54732e', '#75923f']), K.LEAF, 0.3); for (let k = 0; k < 3; k++) heart(b, top, turn + k * 2.094 + (r() - 0.5) * 0.2, drop + (r() - 0.5) * 0.2, L, 0.6 + 0.4 * Math.min(1, h / 0.06));
        }
        if (!lite && r() > 0.35) for (let i = 0; i < 5; i++) { const c = spot(r, 0.28), tip = [c[0], 0.07 + r() * 0.03, c[2]]; paint(b, '#8a7a4e', K.STEM, 0.4); tri(b, tip, [c[0] + 0.0009, 0, c[2]], [c[0] - 0.0009, 0, c[2]], up, 0.3, 0.6); corolla(b, tip, [(r() - 0.5) * 0.9, 0.7, (r() - 0.5) * 0.9], 5, 0.0095, 0.0075, 0.75, '#d9d5d2', { broad: true }); }
      },
      /* feather moss over a hummock: a low swelling that runs out into the leaves, furred with tips */
      mossbed(b, r, lite) {
        const R = 0.36, rows = lite ? 7 : 13, sides = lite ? 22 : 34, p1 = r() * 6, p2 = r() * 6, grid = [], rim = (a) => 1 + 0.2 * Math.sin(a * 2 + p1) + 0.13 * Math.sin(a * 5 + p2) + 0.06 * Math.sin(a * 11 + p1), hump = (x, z) => 0.5 + 0.5 * SK.noise2(x * 9 + p1 * 9, z * 9 + p2, 31) + 0.16 * SK.noise2(x * 31 + p1, z * 31, 33);
        const at = (u, a) => { const d = u * R * rim(a), x = Math.cos(a) * d, z = Math.sin(a) * d; return [x, 0.105 * Math.pow(Math.max(0, 1 - u * u), 0.8) * hump(x, z) - 0.012 * u * u * u, z]; };
        const slope = (u, a) => { const e = 0.03, p = at(Math.max(0.001, u), a), q = at(Math.min(1, u + e), a), s = at(Math.max(0.001, u), a + 0.06), n = V.norm(V.cross(V.sub(s, p), V.sub(q, p))); return n[1] < 0 ? V.scale(n, -1) : n; };
        paint(b, '#46561f', K.MOSS, 0);
        for (let i = 0; i <= rows; i++) { const u = Math.pow(i / rows, 0.8), row = []; for (let s = 0; s <= sides; s++) { const a = s / sides * TAU; row.push(b.vertex(at(u, a), i ? slope(Math.min(u, 0.97), a) : up, Math.cos(a) * u, Math.sin(a) * u, 1 - 0.35 * u * u, 0)); } grid.push(row); }
        for (let i = 0; i < rows; i++) for (let s = 0; s < sides; s++) b.index(grid[i][s], grid[i + 1][s], grid[i + 1][s + 1]).index(grid[i][s], grid[i + 1][s + 1], grid[i][s + 1]);
        if (lite) return;
        for (let i = 0; i < 2300; i++) { const u = Math.sqrt(r()) * 1.06, a = r() * TAU, p = at(Math.min(u, 1), a), n = slope(Math.min(u, 0.95), a), q = r() * TAU, l = 0.009 + r() * 0.014, tip = V.add(p, V.add(V.scale(n, l), [Math.cos(q) * l * 0.7, 0, Math.sin(q) * l * 0.7])), sd = [-Math.sin(q) * 0.0017, 0, Math.cos(q) * 0.0017]; paint(b, any(r, ['#4b5c22', '#566827', '#3b4c1a', '#627030']), K.MOSS, 0); const o = b.vertex(tip, n, 2, 1, 1, 0); b.vertex(V.sub(p, sd), n, 2, 0, 0.6, 0); b.vertex(V.add(p, sd), n, 2, 0, 0.6, 0); b.index(o, o + 1, o + 2); }
      },
      /* wavy hair grass: a soft sheaf of threads, and over it a shimmer of copper panicles */
      hairgrass(b, r, lite) {
        for (let i = 0, n = lite ? 30 : 130; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.07, L = 0.16 + r() * 0.2, segs = lite ? 2 : 5; paint(b, r() > 0.86 ? '#8e8350' : any(r, ['#5b7434', '#6a8340', '#4e682c']), K.LEAF, 1); const p = arc([Math.cos(a) * d, -0.01, Math.sin(a) * d], a + (r() - 0.5) * 0.8, 0.85 + r() * 0.6, L, 1.1 + r() * 1.3, segs); ribbon(b, p, p.map((_, k) => (k === segs ? 0 : (lite ? 0.0075 : 0.0027) * (1 - k / segs * 0.5))), { yaw: a + 1.57, sway: p.map((_, k) => k / segs * 0.7), ao: p.map((_, k) => 0.3 + 0.7 * Math.sqrt(k / segs)) }); }
        for (let s = 0, m = lite ? 4 : 9; s < m; s++) { const a = r() * TAU, h = 0.34 + r() * 0.2, lean = 0.05 + r() * 0.12, top = [Math.cos(a) * lean, h, Math.sin(a) * lean]; stalk(b, [top[0] * 0.15, 0, top[2] * 0.15], top, lite ? 0.0022 : 0.0014, '#6c5836', lite ? 1 : 4); for (let k = 0; k < (lite ? 5 : 22); k++) { const g = r(), w = 0.045 * (0.25 + g * 0.75), q = r() * TAU; speck(b, [top[0] * (0.75 + 0.25 * g) + Math.cos(q) * w, h * (0.72 + 0.3 * (1 - g)), top[2] * (0.75 + 0.25 * g) + Math.sin(q) * w], lite ? 0.0065 : 0.0032, any(r, ['#7a6547', '#6b544a', '#857050']), K.DRY, r); } }
      },
      /* lily of the valley: two broad leaves to a shoot, one wrapped in the other, and here and there the row of bells */
      lily(b, r, lite) {
        for (let i = 0, n = lite ? 7 : 11; i < n; i++) {
          const c = spot(r, 0.3), yaw = r() * TAU, hex = any(r, ['#4c6b35', '#577740', '#43602e']); for (const s of [0, 1]) leafShape(b, [c[0], 0, c[2]], yaw + s * 2.6 + (r() - 0.5) * 0.4, 1.2 - s * 0.12 - r() * 0.25, 0.15 + r() * 0.07, 0.056 + r() * 0.018, 0.75 + r() * 0.5, hex, { segs: lite ? 3 : 6, fold: 0.5, wind: 0.3 });
          if (!lite && r() > 2) { /* it flowers in May; in summer there are only leaves */ const a = yaw + 1.3, f = [Math.cos(a) * 0.05, 0.15 + r() * 0.03, Math.sin(a) * 0.05]; stalk(b, [c[0], 0, c[2]], V.add(c, f), 0.0022, '#7f9456', 4, [0, 0.02, 0]); for (let k = 0; k < 7; k++) { const g = 0.45 + 0.55 * k / 7, p = V.add(c, [f[0] * g * g + Math.cos(a) * 0.009, f[1] * g - 0.006, f[2] * g * g + Math.sin(a) * 0.009]); paint(b, '#d8d6cc', K.HEART, 0.5); turned(b, p, [[0.0038, -0.003, 0.8], [0.0034, 0, 1], [0.0026, 0.0025, 1], [0, 0.0036, 1]], 6); } }
        }
      },
      /* woodruff: stars of narrow leaves set one above the other on thin stems, white crosses on top */
      woodruff(b, r, lite) {
        for (let i = 0, n = lite ? 13 : 30; i < n; i++) {
          const c = spot(r, 0.3), h = 0.08 + r() * 0.08, top = [c[0] + (r() - 0.5) * 0.04, h, c[2] + (r() - 0.5) * 0.04], hex = any(r, ['#55763a', '#648644', '#4a6931']), tiers = lite ? 1 : 3; if (!lite) stalk(b, c, top, 0.0018, '#78864c', 2);
          for (let k = 0; k < tiers; k++) { const g = lite ? 0.95 : 0.4 + 0.6 * k / (tiers - 1), p = V.lerp(c, top, g), m = lite ? 6 : 7, L = (0.021 + 0.011 * g) * (lite ? 1.35 : 1), turn = r() * 6; for (let q = 0; q < m; q++) { const yaw = turn + q / m * TAU, e = V.add(p, V.scale(dirOf(yaw, 0.22), L)), mid = V.add(V.lerp(p, e, 0.6), [0, 0.0015, 0]), s = [-Math.sin(yaw) * L * 0.16, 0, Math.cos(yaw) * L * 0.16], N = V.norm([Math.cos(yaw) * -0.2, 1, Math.sin(yaw) * -0.2]); paint(b, hex, K.LEAF, 0.5); const o = b.vertex(p, N, 0, 0, 0.7, 0.3); b.vertex(V.add(mid, s), N, 0.8, 0.6, 1, 0.4); b.vertex(e, N, 0, 1, 1, 0.4); b.vertex(V.sub(mid, s), N, -0.8, 0.6, 1, 0.4); b.index(o, o + 1, o + 2).index(o, o + 2, o + 3); } }
          if (r() > 0.45) for (let q = 0; q < (lite ? 2 : 8); q++) { const p = V.add(top, [(r() - 0.5) * 0.024, 0.006 + r() * 0.01, (r() - 0.5) * 0.024]); if (lite) speck(b, p, 0.0062, '#cdccc2', K.PETAL, r); else corolla(b, p, [(r() - 0.5) * 0.6, 1, (r() - 0.5) * 0.6], 4, 0.0038, 0.0024, 0.3, '#d6d5cb', {}); }
        }
      },
      /* heather: wiry brown twigs standing close, scale-leaved, the year's bells up their sides */
      heather(b, r, lite) {
        for (let i = 0, n = lite ? 24 : 64; i < n; i++) {
          const a = r() * TAU, k = Math.sqrt(r()), out = k * 0.24, h = (0.17 + r() * 0.13) * (1.1 - k * 0.45), foot = [Math.cos(a) * out * 0.35, -0.01, Math.sin(a) * out * 0.35], top = [Math.cos(a) * out, h, Math.sin(a) * out], bloom = r() > 0.3; if (!lite || i % 3 === 0) stalk(b, foot, top, lite ? 0.004 : 0.0026, '#5d4938', lite ? 1 : 3);
          for (let q = 0, m = lite ? 6 : 26; q < m; q++) { const g = 0.3 + 0.7 * (q + r()) / m, p = V.add(V.lerp(foot, top, g), [(r() - 0.5) * 0.016, (r() - 0.5) * 0.01, (r() - 0.5) * 0.016]), flower = bloom && g > 0.62; speck(b, p, (lite ? 0.0125 : 0.0052) * (flower ? 0.9 : 1), flower ? any(r, ['#77596d', '#6b4d62', '#86697c']) : any(r, ['#4e5e32', '#5c6b3a', '#43522b']), flower ? K.PETAL : K.LEAF, r); }
        }
      },
      /* wood horsetail: tier over tier of drooping threads, a green mist in the wet */
      horsetail(b, r, lite) {
        for (let s = 0, n = lite ? 4 : 6; s < n; s++) {
          const c = spot(r, 0.26), h = 0.26 + r() * 0.2, top = [c[0] + (r() - 0.5) * 0.05, h, c[2] + (r() - 0.5) * 0.05], tiers = lite ? 5 : 11; stalk(b, c, top, lite ? 0.004 : 0.0032, '#7d8f5a', lite ? 1 : 4);
          for (let k = 0; k < tiers; k++) { const g = 0.25 + 0.75 * k / tiers, p = V.lerp(c, top, g), L = 0.105 * Math.sin(Math.PI * Math.min(0.98, 0.3 + g * 0.66)), m = lite ? 5 : 11; for (let q = 0; q < m; q++) { const yaw = k + q / m * TAU, pts = arc(p, yaw, 0.45, L, 1.5, lite ? 2 : 4); paint(b, any(r, ['#5f8040', '#6c8d4a', '#527237']), K.LEAF, 1); ribbon(b, pts, pts.map((_, j) => (j === pts.length - 1 ? 0 : (lite ? 0.0065 : 0.0019) * (1 - 0.5 * j / pts.length))), { yaw: yaw + 1.57, sway: pts.map((_, j) => g * 0.5 + 0.3 * j / pts.length) }); } }
        }
      },
      /* fireweed: breast high where a tree came down and let the sun in */
      fireweed(b, r, lite) {
        for (let s = 0, n = lite ? 3 : 4; s < n; s++) {
          const c = spot(r, 0.2), h = 0.8 + r() * 0.45, top = [c[0] + (r() - 0.5) * 0.16, h, c[2] + (r() - 0.5) * 0.16]; stalk(b, c, top, 0.0062, '#6d6a44', lite ? 2 : 5);
          for (let i = 0, m = lite ? 13 : 42; i < m; i++) { const g = 0.1 + 0.6 * i / m, L = (0.12 - Math.abs(g - 0.42) * 0.12) * (lite ? 1.2 : 1); leafShape(b, V.lerp(c, top, g), i * 2.39996, 0.45 + r() * 0.35, L, L * (lite ? 0.24 : 0.16), 0.9, any(r, ['#50703a', '#5e7d44', '#446130']), { segs: lite ? 2 : 4, fold: 0.3, wind: 0.3 }); }
          for (let i = 0, m = lite ? 14 : 58; i < m; i++) { const g = i / m, a = i * 2.39996, w = 0.042 * (1 - g * 0.85), p = V.lerp(c, top, 0.72 + 0.285 * g), e = V.add(p, [Math.cos(a) * w, 0.006 * (1 - g), Math.sin(a) * w]); if (g > 0.66 || lite) speck(b, e, lite ? 0.017 * (1 - g * 0.6) : 0.0058, g > 0.66 ? '#6a3850' : '#7a4a6c', K.PETAL, r); else { paint(b, '#8a4a66', K.STEM, 1); tri(b, p, V.add(e, [0.001, 0, 0.001]), V.add(e, [-0.001, 0, -0.001]), up, 1, 0.9); corolla(b, e, [Math.cos(a), 0.35, Math.sin(a)], 4, 0.0125, 0.0105, 0.25, any(r, ['#73506b', '#7e5b76', '#684661']), { broad: true, turn: r() }); } }
        }
      },
      /* foxglove: the grey-green rosette and one spire of hanging gloves, all to the light side */
      foxglove(b, r, lite) {
        for (let i = 0, n = lite ? 7 : 12; i < n; i++) leafShape(b, [0, 0.015, 0], i * 2.39996, 0.25 + r() * 0.45, 0.16 + r() * 0.08, 0.066 + r() * 0.02, 0.8, any(r, ['#5a7444', '#67814f', '#4f683b']), { segs: lite ? 3 : 8, fold: 0.35, jag: lite ? 0 : 0.07, wind: 0.15 });
        const h = 0.75 + r() * 0.4, top = [(r() - 0.5) * 0.14, h, (r() - 0.5) * 0.14], side = r() * TAU; stalk(b, [0, 0, 0], top, 0.009, '#73824f', lite ? 2 : 5); for (let i = 0, n = lite ? 4 : 9; i < n; i++) { const g = 0.08 + 0.4 * i / n; leafShape(b, V.scale(top, g), i * 2.4, 0.5, 0.11 * (1.2 - g), 0.04 * (1.2 - g), 0.8, '#5c7746', { segs: lite ? 2 : 5, fold: 0.35, wind: 0.2 }); }
        for (let i = 0, n = lite ? 10 : 24; i < n; i++) { const g = i / n, a = side + (r() - 0.5) * 2.1, L = 0.042 * (1 - g * 0.72), p = V.scale(top, 0.48 + 0.52 * g), f = V.norm([Math.cos(a), -0.75 + g * 0.6, Math.sin(a)]), x = V.norm(V.cross(up, f)), y = V.cross(f, x), sides = lite ? 5 : 9; paint(b, g > 0.8 ? '#8d8a62' : any(r, ['#7c4e6c', '#8a5c7c', '#704260']), K.PETAL, 0.9); let was = null; for (const [u, w] of lite ? [[0, 0.05], [1, 0.27]] : [[0, 0.04], [0.25, 0.15], [0.7, 0.2], [0.9, 0.22], [1, 0.3]]) { const row = []; for (let s = 0; s <= sides; s++) { const q = s / sides * TAU, d = V.add(V.scale(x, Math.cos(q)), V.scale(y, Math.sin(q))); row.push(b.vertex(V.add(V.add(p, V.scale(f, u * L)), V.scale(d, w * L)), d, 0, u, 0.8 + 0.2 * u, 0.9)); } if (was) for (let s = 0; s < sides; s++) b.index(was[s], row[s], row[s + 1]).index(was[s], row[s + 1], was[s + 1]); was = row; } }
      },
      /* this year's and last year's trees: a few full-sized leaves on a thread of a stem */
      sprout(b, r, lite) {
        const oak = r() > 0.5, h = 0.12 + r() * 0.2, top = [(r() - 0.5) * 0.06, h, (r() - 0.5) * 0.06]; stalk(b, [0, -0.01, 0], top, 0.0034, '#6b5440', lite ? 1 : 3);
        for (let i = 0, n = 5 + ((r() * 5) | 0); i < n; i++) { const g = 0.45 + 0.55 * (i + 1) / n, p = V.scale(top, g), a = i * 2.39996 + r() * 0.4, L = oak ? 0.06 + r() * 0.03 : 0.045 + r() * 0.025, q = V.add(p, V.scale(dirOf(a, 0.5), 0.012)); leafShape(b, q, a, 0.35 - r() * 0.5, L, L * (oak ? 0.55 : 0.62), 0.5 + r() * 0.4, any(r, ['#56742f', '#648238', '#4a6628', '#708a3c']), { segs: lite ? 2 : 6, round: !oak, jag: oak && !lite ? 0.42 : 0, fold: 0.28, wind: 0.35 }); }
      },
      /* a young beech, oak or lime that has waited ten years for its light: a whip of a stem, its few boughs held out flat */
      youngtree(b, r, lite) {
        const kind = (r() * 3) | 0, h = 0.75 + r() * 0.45, top = [(r() - 0.5) * 0.2, h, (r() - 0.5) * 0.2], hue = ['#5b7a33', '#66853c', '#4e6b2b', '#728d42'], wood = ['#6d6253', '#66543f', '#5d4a39'][kind]; paint(b, wood, K.STONE, 0.4);
        b.tube([[0, -0.04, 0], V.add(V.scale(top, 0.5), [0.03, 0, -0.02]), top], [0.008, 0.0055, 0.002], { sides: lite ? 3 : 7, grain: 'v' });
        for (let i = 0, n = lite ? 8 : 12; i < n; i++) { const g = 0.28 + 0.7 * (i + r() * 0.5) / n, a = i * 2.39996 + r() * 0.5, L = 0.36 * (1.12 - g * 0.8) * (0.75 + r() * 0.4), p = V.add(V.scale(top, g), [0.03 * Math.sin(g * 3.1), 0, -0.02 * Math.sin(g * 3.1)]), seg = lite ? 2 : 4, pts = arc(p, a, 0.45 + g * 0.3, L, 0.7, seg); paint(b, wood, K.STONE, 0.6); if (lite) ribbon(b, pts, pts.map((_, k) => 0.005 * (1 - k / seg * 0.6)), { yaw: a + 1.57 }); else b.tube(pts, pts.map((_, k) => 0.0032 * (1 - k / seg * 0.75)), { sides: 4, grain: 'v' });
          for (let k = 0, m = lite ? 3 : Math.round(L * 24); k <= m; k++) { const u = k / m, q = Math.min(seg - 1, Math.floor(u * seg)), c = V.lerp(pts[q], pts[q + 1], u * seg - q), l = (kind === 1 ? 0.072 : 0.056) * (0.75 + r() * 0.45) * (lite ? 1.9 : 1), yaw = k === m ? a : a + (k % 2 ? 0.85 : -0.85); leafShape(b, c, yaw, 0.1 - r() * 0.45, l, l * (kind === 1 ? 0.5 : 0.62), 0.35 + r() * 0.4, any(r, hue), { segs: lite ? 2 : 4, round: kind !== 1, jag: kind === 1 && !lite ? 0.4 : 0, fold: 0.22, wind: 0.4 }); } }
      },
      /* wood anemone: a collar of three cut leaves half way up, one white star nodding over it */
      windflower(b, r, lite) {
        for (let i = 0, n = lite ? 8 : 13; i < n; i++) { const c = spot(r, 0.26), h = 0.09 + r() * 0.06, mid = [c[0], h * 0.62, c[2]], top = [c[0] + (r() - 0.5) * 0.05, h, c[2] + (r() - 0.5) * 0.05], turn = r() * 6; if (!lite) { stalk(b, c, mid, 0.0018, '#84715a', 1); stalk(b, mid, top, 0.0014, '#7d8552', 2); }
          for (let k = 0; k < 3; k++) for (const s of lite ? [0] : [-0.5, 0, 0.5]) { const L = (0.032 + r() * 0.008) * (lite ? 1.4 : s ? 0.8 : 1); leafShape(b, mid, turn + k * 2.094 + s, 0.25, L, L * (lite ? 0.8 : 0.42), 0.7, any(r, ['#4f7036', '#5b7d3f', '#466530']), { segs: lite ? 2 : 4, jag: lite ? 0 : 0.35, fold: 0.25, wind: 0.3 }); }
          if (r() > 0.25) { const ax = [(r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9]; if (lite) speck(b, top, 0.0115, '#cfcdc6', K.PETAL, r); else { corolla(b, top, ax, 6, 0.0165, 0.0082, 0.35, '#d5d2cb', { broad: true, turn: r() }); speck(b, V.add(top, [0, 0.0025, 0]), 0.0034, '#a89a45', K.HEART, r); } } }
      },
      /* wild strawberry: three toothed leaflets on a hairy stalk, a berry the size of a pea */
      wildberry(b, r, lite) {
        for (let i = 0, n = lite ? 8 : 15; i < n; i++) { const c = spot(r, 0.24), h = 0.05 + r() * 0.07, top = [c[0] * 1.15, h, c[2] * 1.15], yaw = r() * TAU, hex = any(r, ['#567a36', '#648842', '#4b6c2f']); if (!lite) stalk(b, c, top, 0.0017, '#7f6f4c', 2); for (const s of [-1.35, 0, 1.35]) { const L = (0.03 + r() * 0.012) * (lite ? 1.3 : 1); leafShape(b, top, yaw + s, 0.25, L, L * 0.72, 0.5, hex, { segs: lite ? 2 : 4, round: true, jag: lite ? 0 : 0.16, fold: 0.3, wind: 0.3 }); } }
        for (let i = 0, n = lite ? 2 : 6; i < n; i++) { const c = spot(r, 0.22), a = r() * TAU, p = [c[0] + Math.cos(a) * 0.04, 0.035 + r() * 0.035, c[2] + Math.sin(a) * 0.04]; if (i % 3 === 2) { if (!lite) { stalk(b, c, p, 0.0012, '#7f8552', 2); corolla(b, p, [0.2, 1, 0.1], 5, 0.0075, 0.0068, 0.25, '#d5d2ca', { broad: true }); } continue; } if (!lite) stalk(b, c, p, 0.0012, '#7f7a4c', 2, [0, 0.03, 0]); paint(b, '#7c2a20', K.HEART, 0.4); b.blob([p[0], p[1] - 0.006, p[2]], [0.0052, 0.0068, 0.0052], { rows: lite ? 3 : 5, sides: lite ? 4 : 8, lump: 0.06, seed: i }); }
      },
      /* ---- mushrooms, each where it belongs ---- */
      /* ---- what lies about: dead wood too small to be a trunk ---- */
      /* a dead bough of a spruce: the stem bowed, two ranks of side shoots in one flat fan, each with its own finest twigs, needles long gone */
      bough(b, r, lite, o) {
        const q = o || {}, at = q.at || [0, 0.02, 0], yaw = q.yaw === undefined ? r() * TAU : q.yaw, L = q.L || 0.75 + r() * 0.75, n = lite ? 4 : 9, bend = (r() - 0.5) * 0.5, roll = q.roll === undefined ? (r() - 0.5) * 0.7 : q.roll, hump = 0.05 + r() * 0.13, hue = any(r, ['#6b5d4e', '#7c6e5c', '#594c40', '#8a7a63']);
        const f = dirOf(yaw, 0), s = [-Math.sin(yaw), 0, Math.cos(yaw)], on = (t) => { const a = bend * t; return V.add(at, V.add(V.add(V.scale(f, L * t), V.scale(s, L * a * t * 0.6)), [0, hump * 4 * t * (1 - t) * L + 0.012 * Math.sin(t * 21 + bend * 9) * L, 0])); };
        paint(b, hue, K.BARK, 0); const pts = []; for (let i = 0; i <= n; i++) pts.push(on(i / n)); b.tube(pts, pts.map((_, i) => L * 0.0125 * (1 - 0.8 * i / n)), { sides: lite ? 3 : 6, grain: 'v' });
        const many = lite ? 9 : 26; for (let i = 0; i < many; i++) for (const side of [-1, 1]) { if (r() < 0.22) continue; const t = 0.14 + 0.84 * (i + r() * 0.8) / many, l = L * (0.36 * Math.pow(Math.sin(Math.PI * (0.12 + 0.82 * t)), 0.8) + 0.03) * (0.45 + r() * 0.7), a = yaw + side * (0.75 + r() * 0.45), p0 = on(t), lift = side * roll + (r() - 0.5) * 0.35, g = (u) => { const p = V.add(p0, V.scale(dirOf(a - side * 0.35 * u, lift - 0.25 * u), l * u)); p[1] = Math.max(p[1], at[1] - 0.012); return p; };
          paint(b, hue, K.BARK, 0); const w = L * 0.0042 * (1 - 0.5 * t); if (lite) { ribbon(b, [p0, g(0.5), g(1)], [w * 1.5, w * 1.2, 0], {}); continue; } b.tube([p0, g(0.35), g(0.7), g(1)], [w, w * 0.75, w * 0.5, w * 0.15], { sides: 3, grain: 'v' });
          for (let k = 0, m = 2 + ((r() * 4) | 0); k < m; k++) { const u = 0.2 + 0.75 * r(), z = r() < 0.5 ? -1 : 1, c = g(u), e = V.add(c, V.scale(dirOf(a + z * (0.6 + r() * 0.6), lift + (r() - 0.5) * 0.8), l * (0.12 + r() * 0.26))); e[1] = Math.max(e[1], at[1] - 0.012); ribbon(b, [c, e], [w * 0.55, 0], {}); } }
      },
      /* what is left of a stem's lowest boughs: they died in the shade and hang on dry for years, grey, bare and broken off at any length. It grows out along +z */
      deadtwig(b, r, lite) {
        const L = r() < 0.35 ? 0.07 + r() * 0.13 : 0.28 + r() * 0.75, w = 0.0055 + L * 0.0065, n = lite ? 3 : 8, sag = 0.10 + r() * 0.38, side = (r() - 0.5) * 0.5, w0 = r() * 9, rise = (r() - 0.35) * 0.35, on = (t) => [side * L * t * t + 0.018 * L * Math.sin(t * 9 + w0), (rise * t - sag * t * t) * L + 0.014 * L * Math.sin(t * 13 + w0), -0.05 + (L + 0.05) * t];
        const hue = any(r, ['#6b6156', '#7d7264', '#5a5047', '#867b6c']), pts = []; for (let i = 0; i <= n; i++) pts.push(on(i / n)); paint(b, hue, K.BARK, 0); b.tube(pts, pts.map((_, i) => w * (1.25 - 0.85 * i / n) * (i ? 1 : 1.5)), { sides: lite ? 3 : 6, grain: 'v', caps: 'b' });
        if (L < 0.25) return; for (let k = 0, m = lite ? 4 : 5 + (L * 9 | 0); k < m; k++) { const t = 0.22 + 0.76 * (k + r()) / m, c = on(t), z = k % 2 ? 1 : -1, l = L * (0.14 + r() * 0.34) * (1.2 - t * 0.7), a = z * (0.6 + r() * 0.6), g = (u) => V.add(c, [Math.sin(a * (1 - 0.3 * u)) * l * u, ((r() - 0.5) * 0.06 - 0.16 * u) * l, Math.cos(a * (1 - 0.3 * u)) * l * u]); if (r() < 0.2) continue;
          const p1 = g(0.5), p2 = g(1); if (lite) { ribbon(b, [c, p1, p2], [w * 0.7, w * 0.55, 0], {}); continue; } b.tube([c, p1, p2], [w * 0.42, w * 0.3, w * 0.1], { sides: 3, grain: 'v' }); if (r() < 0.6) ribbon(b, [p1, V.add(p1, [z * l * 0.22 * r(), -l * 0.1 * r(), l * (0.2 + 0.25 * r())])], [w * 0.35, 0], {}); }
      },
      /* a stick with a fork or two, the bark coming off it */
      stick(b, r, lite, o) {
        const q = o || {}, limb = (p, a, e, L, w, deep) => { const n = lite ? 3 : 7, pts = [p]; let y = a, z = e; for (let i = 0; i < n; i++) { y += (r() - 0.5) * 0.30; z = z * 0.6 + (r() - 0.5) * 0.10; p = V.add(p, V.scale(dirOf(y, z), L / n)); p[1] = Math.max(p[1], w * 0.7); pts.push(p); }
          paint(b, any(r, ['#8d7d66', '#766754', '#655747', '#9a8c74']), K.BARK, 0); b.tube(pts, pts.map((_, i) => w * (1 - 0.55 * i / n) * (1 + (r() - 0.5) * 0.18)), { sides: lite ? 4 : deep ? 5 : 8, grain: 'v', caps: 'ab' });
          if (deep < 2) for (let k = 0, m = deep ? (r() * 2) | 0 : 1 + ((r() * 2.6) | 0); k < m; k++) { const j = 1 + ((r() * (n - 1)) | 0); limb(pts[j], y + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), r() * 0.5, L * (0.3 + r() * 0.35), w * 0.55, deep + 1); } };
        const L = q.L || 0.6 + r() * 1.1; limb([-L * 0.45, 0.012, 0], 0, 0.05, L, 0.007 + L * 0.008 + r() * 0.006, 0);
      },
      /* the top of a young spruce the snow broke off: a thin stem with the stumps of its whorls, some still carrying fans of twigs */
      deadtop(b, r, lite) {
        const L = 2.0 + r() * 1.9, w = 0.028 + r() * 0.022, n = lite ? 5 : 14, bow = (r() - 0.5) * 0.25, on = (t) => [L * (t - 0.45), w * 0.75 + 0.10 * t + 0.03 * Math.sin(t * 5), bow * Math.sin(t * 2.6) + 0.02 * Math.sin(t * 13)], pts = []; for (let i = 0; i <= n; i++) pts.push(on(i / n));
        paint(b, any(r, ['#8b7c68', '#75675a', '#9b8d76']), K.BARK, 0); b.tube(pts, pts.map((_, i) => w * (1 - 0.78 * i / n)), { sides: lite ? 5 : 10, grain: 'v', caps: 'ab' });
        const whorls = lite ? 7 : 12; for (let k = 0; k < whorls; k++) { const t = 0.10 + 0.86 * (k + r() * 0.5) / whorls, c = on(t), m = lite ? 3 : 5; for (let i = 0; i < m; i++) { const a = (i + r() * 0.6) / m * TAU, whole = r() < 0.55, l = (whole ? 0.26 + 0.5 * r() : 0.05 + 0.12 * r()) * (1.25 - t), d = V.norm([0.45 + r() * 0.3, Math.cos(a), Math.sin(a)]), g = (u) => { const p = V.add(c, V.add(V.scale(d, l * u), [0.12 * l * u * u, -0.10 * l * u * u, 0])); p[1] = Math.max(p[1], 0.008); return p; }, e = w * (1 - 0.7 * t) * 0.24 + 0.0018;
          paint(b, any(r, ['#7d6f5d', '#6a5d4f', '#8c7e69']), K.BARK, 0); if (lite) { ribbon(b, [g(0), g(0.5), g(1)], [e, e * 0.8, 0], {}); continue; } b.tube([g(0), g(0.35), g(0.7), g(1)], [e, e * 0.75, e * 0.5, e * 0.12], { sides: 4, grain: 'v' });
          if (whole) for (let j = 0; j < 9; j++) { const u = 0.25 + 0.72 * r(), p = g(u), q = V.norm(V.add(d, [(r() - 0.2) * 0.9, (r() - 0.5) * 1.5, (r() - 0.5) * 1.5])), h = V.add(p, V.scale(q, l * (0.10 + r() * 0.24))); h[1] = Math.max(h[1], 0.006); ribbon(b, [p, h], [e * 0.4, 0], {}); } } }
      },
      /* brushwood the wind or a woodman left in a heap */
      brush(b, r, lite) { for (let i = 0, n = lite ? 4 : 7; i < n; i++) { const c = spot(r, 0.35); c[1] = 0.02 + i * 0.035; c[0] -= 0.4; species.bough(b, r, lite, { at: c, yaw: (r() - 0.5) * 2.2 + (r() < 0.3 ? Math.PI : 0), L: 0.8 + r() * 0.7, roll: (r() - 0.5) * 0.5 }); } for (let i = 0; i < 2; i++) species.stick(b, r, lite, { L: 0.9 + r() * 0.5 }); },
      /* ivy that found no stem to climb: long runners over the litter, a leaf at every finger's breadth, dark and leathery, its veins pale */
      groundivy(b, r, lite) {
        const leafy = (c, yaw, pitch, L, ao) => { const f = dirOf(yaw, pitch), s = [-Math.sin(yaw), 0, Math.cos(yaw)], n_ = V.norm(V.cross(s, f)), n = n_[1] < 0 ? V.scale(n_, -1) : n_, P = (u, v, h) => V.add(V.add(V.add(c, V.scale(f, u * L)), V.scale(s, v * L)), V.scale(n, h * L)); paint(b, any(r, ['#31491f', '#3a5426', '#2a3f1b', '#435c2b']), K.LEAF, 0.15);
          const o = b.vertex(P(0.06, 0, -0.03), n, 0, 0, ao * 0.8, 0.1), m = b.vertex(P(1, 0, -0.1), n, 0, 1, ao, 0.2); for (const q of [1, -1]) { const nn = V.norm(V.add(n, V.scale(s, -0.35 * q))), e = (lite ? [[0.10, 0.48, 0.05], [0.52, 0.28, 0.04]] : [[-0.14, 0.22, 0.02], [0.12, 0.54, 0.05], [0.36, 0.30, 0.06], [0.66, 0.36, 0.0]]).map(([u, v, h]) => b.vertex(P(u, v * q, h), nn, v * q * 1.7, Math.max(0, u), ao, 0.2)); for (let k = 0; k < e.length; k++) b.index(o, e[k], k + 1 < e.length ? e[k + 1] : m); } };
        for (let i = 0, n = lite ? 5 : 8; i < n; i++) { const a = i / n * TAU + r() * 0.8, L = 0.22 + r() * 0.2, bend = (r() - 0.5) * 2.2, m = lite ? 5 : 9, on = (t) => { const y = a + bend * t; return [Math.cos(y) * L * t + (r() - 0.5) * 0.02, 0.012 + 0.012 * Math.sin(t * 9 + i), Math.sin(y) * L * t + (r() - 0.5) * 0.02]; }; let was = [0, 0.005, 0];
          for (let k = 1; k <= m; k++) { const t = k / m, p = on(t), up_ = 0.014 + r() * 0.026, side = k % 2 ? 1 : -1, yaw = a + bend * t + side * (0.5 + r() * 0.8), tip = [p[0] + Math.cos(yaw) * 0.018, p[1] + up_, p[2] + Math.sin(yaw) * 0.018]; if (!lite) { paint(b, '#5a4a36', K.STEM, 0.05); tri(b, was, [p[0] + 0.0016, p[1], p[2]], [p[0] - 0.0016, p[1], p[2]], up, 0.1, 0.5); tri(b, tip, [p[0] + 0.0008, p[1], p[2]], [p[0] - 0.0008, p[1], p[2]], up, 0.1, 0.5); } leafy(tip, yaw, 0.05 + r() * 0.35, (0.030 + r() * 0.022) * (1.15 - 0.45 * t) * (lite ? 1.5 : 1), 0.65 + 0.35 * t); was = p; } }
      },
      /* hazelwort under beeches: pairs of round leathery leaves flat over the litter */
      hazelwort(b, r, lite) { for (let i = 0, n = lite ? 12 : 24; i < n; i++) { const c = spot(r, 0.23), h = 0.022 + r() * 0.055, L = 0.022 + r() * 0.024, y = r() * TAU, top = [c[0] + Math.cos(y) * 0.02, h, c[2] + Math.sin(y) * 0.02]; if (!lite) stalk(b, [c[0], -0.005, c[2]], top, 0.0016, '#5b4a30', 2, 0.01); const R = L * 0.95, sides = lite ? 10 : 20, rings = lite ? 1 : 3, pitch = 0.12 + r() * 0.3, f = dirOf(y, pitch), s = [-Math.sin(y), 0, Math.cos(y)], nn = V.norm(V.cross(s, f)), N = nn[1] < 0 ? V.scale(nn, -1) : nn; paint(b, any(r, ['#34501f', '#3d5a26', '#2e491d', '#476329']), K.KIDNEY, 0.1); const mid = b.vertex(top, N, 0, 0, 0.75, 0.2); let was = null;
        for (let q = 0; q <= sides; q++) { const t = (q / sides * 2 - 1) * 2.9, c_ = Math.cos(t), s_ = Math.sin(t), rim = R * (1 + 0.16 * c_) * (Math.abs(t) > 2.6 ? 0.78 : 1), row = []; for (let g = 1; g <= rings; g++) { const u = g / rings, lift = R * (0.20 * Math.abs(s_) * u - 0.22 * u * u), p = V.add(V.add(V.add(top, V.scale(f, c_ * rim * u)), V.scale(s, s_ * rim * u)), V.scale(N, lift)); row.push(b.vertex(p, V.norm(V.add(N, V.scale(s, -0.3 * Math.sign(s_) * (1 - u) + 0.15 * s_))), s_ * u, c_ * u, 0.8 + 0.2 * u, 0.3)); }
          if (was) { b.index(mid, was[0], row[0]); for (let g = 0; g + 1 < rings; g++) b.index(was[g], was[g + 1], row[g + 1]).index(was[g], row[g + 1], row[g]); } was = row; } } },
      flyagaric(b, r, lite) { for (let i = 0, n = 1 + ((r() * 3.4) | 0); i < n; i++) { const age = i ? r() : 0.55 + r() * 0.45, c = i ? spot(r, 0.2) : [0, 0, 0]; shroom(b, r, lite, c, 0.045 + 0.08 * age, 0.022 + 0.04 * age, any(r, ['#7d2c1c', '#8a3520', '#73261a']), '#cdc6b4', { warts: true, ring: age > 0.5, open: age, bulb: 1.7, thick: 0.17, high: 0.8 }); } },
      bolete(b, r, lite) { for (let i = 0, n = 1 + ((r() * 2.6) | 0); i < n; i++) { const age = i ? r() * 0.7 : 0.5 + r() * 0.5, c = i ? spot(r, 0.16) : [0, 0, 0]; shroom(b, r, lite, c, 0.04 + 0.06 * age, 0.03 + 0.045 * age, any(r, ['#6d4a30', '#7b563a', '#5d3f2b']), '#b5a584', { under: '#a89a5e', open: age * 0.6, bulb: 1.6, thick: 0.36, high: 0.75 }); } },
      chanterelle(b, r, lite) { for (let i = 0, n = lite ? 6 : 10; i < n; i++) { const c = spot(r, 0.2), w = 0.014 + r() * 0.022, h = 0.028 + r() * 0.03, lean = [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02]; paint(b, any(r, ['#97743a', '#a48146', '#8a6831']), K.HEART, 0); turned(b, [c[0], -0.006, c[2]], lite ? [[w * 0.25, 0, 0.5], [w, h, 1], [0, h - w * 0.3, 0.7]] : [[w * 0.24, 0, 0.45], [w * 0.27, h * 0.4, 0.65], [w * 0.5, h * 0.75, 0.75], [w * 0.95, h * 0.97, 0.9], [w, h, 1], [w * 0.7, h - w * 0.1, 0.95], [w * 0.25, h - w * 0.3, 0.75], [0, h - w * 0.36, 0.7]], lite ? 6 : 16, { lean, wave: 0.16, waves: 4 + ((r() * 3) | 0), turn: r() * 6, rim: true }); } },
      /* honey fungus: a crowd on old wood, caps over caps */
      honeyfungus(b, r, lite) { for (let i = 0, n = lite ? 9 : 17; i < n; i++) { const k = Math.sqrt((i + 0.5) / n), a = i * 2.39996, c = [Math.cos(a) * k * 0.1, 0.0, Math.sin(a) * k * 0.1], s = 0.6 + r() * 0.6; shroom(b, r, lite, c, (0.085 - k * 0.045) * (0.8 + r() * 0.3), 0.0205 * s, any(r, ['#7d6344', '#8b7150', '#6e5538']), '#a8946c', { open: 0.4 + r() * 0.5, thick: 0.2, bulb: 1.1, high: 0.6 }); } },
      /* the wood ants' hill: a dome of needles and chips, steeper on one side, its foot spread wide */
      anthill(b, r, lite) {
        const p1 = r() * 6, rows = lite ? 8 : 26, sides = lite ? 16 : 52, H = 0.62, R = 0.82, grid = [], at = (u, a) => { const d = u * R * (1 + 0.09 * Math.sin(a * 2 + p1) + 0.05 * Math.sin(a * 5 + p1 * 2)), x = Math.cos(a) * d, z = Math.sin(a) * d, y = H * (0.82 * Math.pow(Math.max(0, 1 - Math.pow(u / 0.82, 1.7)), 0.85) * (u < 0.82 ? 1 : 0) + 0.18 * Math.pow(1 - u, 1.3)) + 0.035 * (SK.noise2(x * 7 + p1, z * 7, 41) - 0.5) * (1 - u) + 0.012 * (SK.noise2(x * 26, z * 26 + p1, 43) - 0.5); return [x + 0.06 * y, y - 0.04 * u * u, z]; }, slope = (u, a) => { const p = at(Math.max(0.02, u), a), q = at(Math.min(1, u + 0.04), a), s = at(Math.max(0.02, u), a + 0.05), n = V.norm(V.cross(V.sub(s, p), V.sub(q, p))); return n[1] < 0 ? V.scale(n, -1) : n; };
        paint(b, '#5d4430', K.DRYHEAP, 0); for (let i = 0; i <= rows; i++) { const row = []; for (let s = 0; s <= sides; s++) { const a = s / sides * TAU; row.push(b.vertex(at(i / rows, a), i ? slope(Math.min(i / rows, 0.96), a) : up, 0, i / rows, 1 - 0.3 * i / rows, 0)); } grid.push(row); } for (let i = 0; i < rows; i++) for (let s = 0; s < sides; s++) b.index(grid[i][s], grid[i + 1][s], grid[i + 1][s + 1]).index(grid[i][s], grid[i + 1][s + 1], grid[i][s + 1]);
        for (let i = 0, n = lite ? 500 : 5200; i < n; i++) { const u = Math.sqrt(r()) * 1.05, a = r() * TAU, p = at(Math.min(u, 1), a), N = slope(Math.min(u, 0.95), a), q = r() * TAU, x = V.norm(V.cross(N, [Math.cos(q), 0.3, Math.sin(q)])), twig = r() > 0.95, L = twig ? 0.03 + r() * 0.05 : 0.008 + r() * 0.011, w = (twig ? 0.0026 : 0.0011) * (lite ? 3.2 : 1), c = V.add(p, V.scale(N, 0.002 + r() * 0.007)), e = V.add(V.scale(x, L * (lite ? 1.7 : 1)), V.scale(N, (r() - 0.4) * L * 0.7)), s = V.scale(V.norm(V.cross(N, x)), w); paint(b, twig ? any(r, ['#6d5a48', '#57473a']) : any(r, ['#7a5636', '#8a6644', '#65462d', '#9a7853', '#4d382a']), K.DRY, 0); const o = b.vertex(V.sub(V.sub(c, e), s), N, -1, 0, 0.9, 0); b.vertex(V.add(V.sub(c, e), s), N, 1, 0, 0.9, 0); b.vertex(V.add(c, e), N, 0, 1, 1, 0); b.index(o, o + 1, o + 2); }
      },
    };
    const kinds = {
      deadtwig: { reach: 46, lod: 9, sway: 0, variants: 9, cast: 1 }, bough: { reach: 62, lod: 9, sway: 0, variants: 5, lie: 1, cast: 1 }, stick: { reach: 48, lod: 8, sway: 0, variants: 6, lie: 1, cast: 1 }, deadtop: { reach: 105, lod: 14, sway: 0, variants: 4, cast: 1 }, brush: { reach: 85, lod: 12, sway: 0, variants: 3, lie: 1, cast: 1 }, hazelwort: { reach: 36, lod: 8, sway: 0.12, variants: 3, tall: 0.06, lie: 1, cast: 1 },
      youngtree: { reach: 110, lod: 13, sway: 0.6, variants: 4, tall: 0.4, cast: 1 }, windflower: { reach: 36, lod: 7, sway: 0.3, variants: 3, tall: 0.07, lie: 1 }, wildberry: { reach: 32, lod: 7, sway: 0.15, variants: 3, tall: 0.06, lie: 1 },
      oxalis: { reach: 34, lod: 6, sway: 0.12, variants: 3, tall: 0.05, lie: 1 }, mossbed: { reach: 52, lod: 6, sway: 0, variants: 4, lie: 1 }, hairgrass: { reach: 62, lod: 9, sway: 0.8, variants: 3, tall: 0.2, cast: 1 }, lily: { reach: 46, lod: 8, sway: 0.25, variants: 3, tall: 0.12, lie: 1, cast: 1 },
      woodruff: { reach: 36, lod: 6, sway: 0.25, variants: 3, tall: 0.09, lie: 1 }, heather: { reach: 62, lod: 9, sway: 0.2, variants: 3, tall: 0.16, cast: 1 }, horsetail: { reach: 56, lod: 9, sway: 0.5, variants: 2, tall: 0.24, lie: 1, cast: 1 }, fireweed: { reach: 105, lod: 14, sway: 0.9, variants: 3, lie: 1, cast: 1 },
      foxglove: { reach: 85, lod: 13, sway: 0.6, variants: 2, tall: 0.2, cast: 1 }, sprout: { reach: 36, lod: 8, sway: 0.4, variants: 5, tall: 0.14, cast: 1 }, flyagaric: { reach: 46, lod: 8, sway: 0, variants: 4, cast: 1 }, bolete: { reach: 34, lod: 8, sway: 0, variants: 4, cast: 1 }, chanterelle: { reach: 30, lod: 7, sway: 0, variants: 3 },
      honeyfungus: { reach: 34, lod: 8, sway: 0, variants: 3, cast: 1 }, anthill: { reach: 130, lod: 11, sway: 0, variants: 2, lie: 1, cast: 1 }, groundivy: { reach: 44, lod: 6, sway: 0.05, variants: 4, tall: 0.05, lie: 1 },
    };
    return { species, kinds };
  };
})();
