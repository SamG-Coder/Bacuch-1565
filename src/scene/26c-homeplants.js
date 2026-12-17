/* What people have planted, laid and raked: the flowers by the door (marigold for the salve, St John's wort for the tea, knapweed that came by itself), the flat stones
   somebody set into the grass so as not to go through the mud, and the hay as the rake leaves it, in long low rolls. Shapes only; where they go is said in 27h */
(() => {
  'use strict';
  const SK = window.SK, TAU = Math.PI * 2;
  SK.homePlants = (t) => {
    const { V, K, paint, ribbon, stalk, leafShape, corolla, disc, speck } = t, up = [0, 1, 0], any = (r, l) => l[(r() * l.length) | 0];
    const species = {
marigold(b, r, lite) {
        /* a low leafy bush as broad as high, the flowers a hand over it, some shut, some going over */
        const heads = 6 + ((r() * 4) | 0), LEAFS = ['#4f6d30', '#5d7a38', '#6a8742', '#466329'];
        for (let i = 0, n = lite ? 12 : 30; i < n; i++) { const a = i * 2.39996, d = 0.01 + 0.07 * Math.sqrt(i / n), y = 0.01 + 0.16 * r(); leafShape(b, [Math.cos(a) * d, y, Math.sin(a) * d], a, 0.95 - r() * 0.8, 0.10 + r() * 0.06, 0.026 + r() * 0.010, 0.8, any(r, LEAFS), { segs: lite ? 2 : 5, round: true, fold: 0.22, wind: 0.2 }); }
        for (let i = 0; i < heads; i++) {
          const a = i * 2.39996 + r(), d = 0.05 + r() * 0.13, h = 0.25 + r() * 0.15, top = [Math.cos(a) * d, h, Math.sin(a) * d], axis = V.norm([Math.cos(a) * 0.5 + (r() - 0.5) * 0.4, 1, Math.sin(a) * 0.5 + (r() - 0.5) * 0.4]), hue = any(r, ['#b4540a', '#bd6610', '#a64a0a', '#bf7a18']);
          stalk(b, [Math.cos(a) * d * 0.3, 0, Math.sin(a) * d * 0.3], top, 0.0050, '#5c7636', lite ? 1 : 3); for (let k = 0; k < (lite ? 2 : 4); k++) leafShape(b, V.scale(top, 0.42 + k * 0.14), a + k * 2.1, 0.6, 0.075 - k * 0.010, 0.019, 0.6, any(r, LEAFS), { segs: lite ? 2 : 3, round: true, fold: 0.2, wind: 0.3 });
          if (r() < 0.25) { disc(b, top, axis, 0.010, 0.014, 6, '#66753a', K.STEM); continue; }
          if (lite) { corolla(b, top, axis, 8, 0.025, 0.017, 0.15, hue, { broad: true }); disc(b, V.add(top, V.scale(axis, 0.003)), axis, 0.008, 0.004, 5, '#8a4414'); continue; }
          corolla(b, top, axis, 16, 0.026, 0.0078, 0.06, hue, { turn: r() * TAU }); corolla(b, V.add(top, V.scale(axis, 0.002)), axis, 14, 0.020, 0.0072, 0.28, hue, { turn: r() * TAU }); corolla(b, V.add(top, V.scale(axis, 0.004)), axis, 10, 0.013, 0.006, 0.55, hue, { turn: r() * TAU }); disc(b, V.add(top, V.scale(axis, 0.005)), axis, 0.0065, 0.004, 9, any(r, ['#8a4414', '#a8661c', '#63391a']));
        }
      },
      /* stiff and much branched, gold stars at the ends, the leaves in pairs */
      johnswort(b, r, lite) {
        for (let s = 0, n = 3; s < n; s++) {
          const a = s * 2.1 + r(), h = 0.40 + r() * 0.2, top = [Math.cos(a) * 0.13, h, Math.sin(a) * 0.13], foot = [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02]; stalk(b, foot, top, 0.0042, '#7a7a44', lite ? 1 : 3);
          for (let k = 0, m = lite ? 4 : 8; k < m; k++) { const g = 0.15 + 0.65 * k / m, p = V.lerp(foot, top, g), y = k * 1.5708 + s; for (const q of [0, Math.PI]) leafShape(b, p, y + q, 0.45, 0.026, lite ? 0.013 : 0.010, 0.3, any(r, ['#5f7c38', '#6b8741']), { segs: 2, fold: 0.15, wind: 0.4 }); }
          for (let k = 0, m = lite ? 4 : 6; k < m; k++) { const y = k * 2.4 + s, d = 0.02 + 0.045 * r(), c = V.add(top, [Math.cos(y) * d, -0.05 * (1 - r()) + 0.03, Math.sin(y) * d]); if (!lite) stalk(b, V.lerp(foot, top, 0.8), c, 0.0018, '#77803f', 1);
            if (lite) { corolla(b, c, up, 4, 0.013, 0.011, 0.15, '#d3ad24', { broad: true }); continue; } if (r() < 0.25) { speck(b, c, 0.006, '#8d8a3a', K.PETAL, r); continue; } corolla(b, c, V.norm([Math.cos(y) * 0.5, 1, Math.sin(y) * 0.5]), 5, 0.0135, 0.0075, 0.22, any(r, ['#dcb52a', '#d3a820', '#e2c03c']), { turn: r() * TAU }); speck(b, V.add(c, [0, 0.004, 0]), 0.0038, '#b9851c', K.PETAL, r); }
        }
      },
      /* tousled pink heads on hard stems, narrow grey-green leaves */
      knapweed(b, r, lite) {
        for (let i = 0, n = lite ? 5 : 11; i < n; i++) leafShape(b, [0, 0.01, 0], i * 2.39996, 0.75 + r() * 0.5, 0.17 + r() * 0.1, 0.020 + r() * 0.007, 0.8, any(r, ['#5c7448', '#698152', '#50683c']), { segs: lite ? 2 : 5, fold: 0.3, wind: 0.3 });
        for (let s = 0, n = 3 + ((r() * 3) | 0); s < n; s++) {
          const a = s * 2.39996 + r(), h = 0.36 + r() * 0.28, top = [Math.cos(a) * (0.06 + r() * 0.1), h, Math.sin(a) * (0.06 + r() * 0.1)], hue = any(r, ['#b06aa0', '#a65c96', '#bd7cae', '#9c5490']); stalk(b, [0, 0, 0], top, 0.0046, '#6d7a4e', lite ? 1 : 3);
          for (let k = 0; k < (lite ? 1 : 3); k++) leafShape(b, V.scale(top, 0.3 + k * 0.2), a + k * 2.3, 0.7, 0.08, 0.012, 0.5, '#617a4b', { segs: 2, fold: 0.25, wind: 0.35 });
          disc(b, V.add(top, [0, 0.004, 0]), [0, -1, 0], 0.008, 0.012, lite ? 4 : 8, '#5c5336', K.STEM); if (lite) { corolla(b, V.add(top, [0, 0.006, 0]), up, 5, 0.021, 0.014, 0.45, hue, { broad: true }); continue; }
          for (let k = 0; k < 2; k++) corolla(b, V.add(top, [0, 0.006 + k * 0.003, 0]), V.norm([Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2]), 13 - k * 3, 0.023 - k * 0.008, 0.0042, 0.35 + k * 0.7, hue, { turn: r() * TAU });
        }
      },
      /* a flat stone from the brook, let into the turf: worn round at the edges by feet, its back barely out of the grass */
      flagstone(b, r, lite) {
        paint(b, any(r, ['#48443c', '#504b40', '#3f3c36', '#4b463c', '#544e42']), K.GRIT, 0); const n = lite ? 9 : 22, R = 0.19 + r() * 0.07, long = 1.15 + r() * 0.45, ph = [r() * TAU, r() * TAU, r() * TAU], corner = 4 + ((r() * 2) | 0), tip = [(r() - 0.5) * 0.05, (r() - 0.5) * 0.05];
        const edge = (a) => R * (1 + 0.10 * Math.cos(a * corner + ph[0]) + 0.05 * Math.cos(a * 3 + ph[1]) + (lite ? 0 : 0.018 * Math.sin(a * 9 + ph[2]))), rows = lite ? [[0, 0.030, 0.2], [0.82, 0.026, 0.3], [1, -0.03, 1.2]] : [[0, 0.030, 0.1], [0.4, 0.031, 0.1], [0.74, 0.029, 0.16], [0.90, 0.023, 0.5], [0.975, 0.008, 1.1], [1.0, -0.04, 2.5]], grid = [];
        for (const [u, y, lean] of rows) { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, e = edge(a) * u, x = Math.cos(a) * e * long, z = Math.sin(a) * e, w = y + (u < 0.95 ? tip[0] * x + tip[1] * z + (lite ? 0 : 0.0035 * Math.sin(x * 23 + ph[0]) * Math.cos(z * 19 + ph[1])) : 0); row.push(b.vertex([x, w, z], V.norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), 0, 0, u > 0.95 ? 0.5 : 0.95)); } grid.push(row); }
        for (let i = 0; i + 1 < grid.length; i++) for (let k = 0; k < n; k++) { const a = grid[i][k], c = grid[i][k + 1], d = grid[i + 1][k + 1], e = grid[i + 1][k]; b.index(a, c, d); b.index(a, d, e); }
      },
      /* a pace of hay row: what the rake rolled together, loose, sunk in on itself, stalks out of it every way */
      swath(b, r, lite) {
        const TONE = ['#9c8d5a', '#a89863', '#8b7d4e', '#b3a470', '#7f7a4a', '#938a58'], half = 0.30, high = (x, z) => { const u = Math.abs(x) / (half * (1 + 0.22 * Math.sin(z * 5 + 1))); return u >= 1 ? 0 : 0.135 * Math.pow(1 - u * u, 0.8) * (0.8 + 0.3 * Math.sin(z * 7.3 + x * 5)); };
        paint(b, '#7b7046', K.DRYHEAP, 0); const nx = lite ? 4 : 8, nz = lite ? 3 : 9, g = []; for (let j = 0; j <= nz; j++) { const row = []; for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * 2 * half * 1.1, z = (j / nz - 0.5) * 1.06, e = 0.02; row.push(b.vertex([x, high(x, z) - 0.012, z], V.norm([-(high(x + e, z) - high(x - e, z)) / (2 * e), 1, -(high(x, z + e) - high(x, z - e)) / (2 * e)]), i / nx * 2 - 1, j / nz, 0.45 + 0.5 * high(x, z) / 0.135)); } g.push(row); }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { b.index(g[j][i], g[j + 1][i], g[j + 1][i + 1]); b.index(g[j][i], g[j + 1][i + 1], g[j][i + 1]); }
        for (let i = 0, n = lite ? 46 : 420; i < n; i++) { const x = (r() + r() - 1) * half * 1.25, z = (r() - 0.5) * 1.15, y = high(x, z), a = r() * TAU, L = 0.09 + r() * 0.17, c = [x, y - 0.006 + r() * 0.018, z], rise = (r() - 0.42) * 0.10, m = V.add(c, [Math.cos(a) * L * 0.5, rise * 0.8, Math.sin(a) * L * 0.5]), e = V.add(c, [Math.cos(a) * L, rise * 0.7 - 0.02, Math.sin(a) * L]); e[1] = Math.max(e[1], high(e[0], e[2]) + 0.002); paint(b, any(r, TONE), K.DRY, 0); ribbon(b, lite ? [c, e] : [c, m, e], lite ? [0.011, 0.007] : [0.0036, 0.0034, 0.002], { yaw: a + 1.57 }); }
      },
    };
    const kinds = { marigold: { reach: 60, lod: 9, sway: 0.4, variants: 3, tall: 0.14, cast: 1 }, johnswort: { reach: 60, lod: 9, sway: 0.8, variants: 3, tall: 0.2, cast: 1 }, knapweed: { reach: 64, lod: 9, sway: 0.9, variants: 3, tall: 0.2, cast: 1 }, flagstone: { reach: 70, lod: 10, sway: 0, variants: 6, lie: 1 }, swath: { reach: 125, lod: 10, sway: 0, variants: 4, lie: 1, cast: 1 } };
    return { species, kinds };
  };
  /* where: asked square by square as the plants are laid out (27-plants), the list itself made once */
  let at = null; const CELL_ = 4;
  const MOWN = SK.MOWN = [[-112, -404, 44, 30, 0.1], [-66, -402, 20, 20, 0.3], [-232, -195, 60, 26, 0.02], [-62, -148, 60, 18, -0.1], [34, -232, 26, 20, 0.5], [-186, -188, 10, 24, 0]], RAKE = SK.RAKE = 4.25;
  const plan = () => {
    at = new Map(); const L = SK.LAYOUT, G = SK.GROUND, land = SK.land, n2 = SK.noise2, s = {}, put = (kind, x, z, size, yaw) => { const k = Math.floor(x / CELL_) * 4096 + Math.floor(z / CELL_); if (!at.has(k)) at.set(k, []); at.get(k).push([kind, x, z, size, yaw]); };
    const free = (x, z, worn) => { G.sample(x, z, s); if (s.edge < 0.25 || s.water < 0.4 || s.soil > 0.3 || s.worn > worn) return false; for (const p of land.plotsNear(x, z)) if (SK.plotDistance(p, x, z).d < 0.22) return false; return true; };
    /* hay in rows on what is mown */
    for (const [cx, cz, w, d, a] of MOWN) { const R = SK.rng(Math.round(cx * 7 + cz)), c = Math.cos(a), n = Math.sin(a); for (let v = -d / 2 + 1; v < d / 2; v += RAKE) { let on = R() < 0.75; for (let u = -w / 2; u < w / 2; u += 0.94) { if (R() < 0.035) on = !on; if (!on) continue; const o = v + (n2(u / 7, v, 1301) - 0.5) * 1.5, x = cx + u * c + o * n, z = cz - u * n + o * c; G.sample(x, z, s); if (s.edge < 0.8 || s.worn > 0.4 || s.soil > 0.15 || s.litter > 0.12 || s.water < 0.6) continue; put('swath', x, z, 0.78 + 0.4 * n2(u / 2.1, v, 1303) + R() * 0.1, a + Math.PI / 2 + (n2((u + 0.5) / 7, v, 1301) - n2((u - 0.5) / 7, v, 1301)) * -1.5 + (R() - 0.5) * 0.12 + (R() < 0.5 ? Math.PI : 0)); } } }
    /* before the house of the reeve his wife keeps a bed on either side of the way in, at the edge of the paving */
    for (const [x0, z0, x1, z1, n] of L.reeveBeds || []) { const R = SK.rng(Math.round(x0 * 13)); for (let i = 0; i < n; i++) { const t = (i + R()) / n, x = x0 + (x1 - x0) * t + (R() - 0.5) * 0.35, z = z0 + (z1 - z0) * t + (R() - 0.5) * 0.45; put(R() < 0.5 ? 'marigold' : R() < 0.6 ? 'johnswort' : 'knapweed', x, z, 0.85 + R() * 0.4, R() * TAU); } }
    /* flat stones from some doors */
    for (const path of G.flagged || []) { const R = SK.rng(Math.round(path[0][0] * 31 + path[0][1])); let s_ = 0, next = 0.15; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); while (next < s_ + l) { const t = (next - s_) / l, off = (R() - 0.5) * 0.16, x = a[0] + (b[0] - a[0]) * t + Math.cos(yaw) * off, z = a[1] + (b[1] - a[1]) * t - Math.sin(yaw) * off; next += 0.48 + R() * 0.2; if (next > 11) break; G.sample(x, z, s); if (s.edge < 0.15) break; if (R() < 0.05) continue; put('flagstone', x, z, 0.85 + R() * 0.35, yaw + (R() - 0.5) * 0.5); if (R() < 0.3) { const q = (R() < 0.5 ? -1 : 1) * (0.42 + R() * 0.08); put('flagstone', x + Math.cos(yaw) * q, z - Math.sin(yaw) * q, 0.5 + R() * 0.25, R() * TAU); } } s_ += l; if (s_ > 11) break; } }
    /* flowers by the houses: each household its own two sorts, in clumps beside the door and by the garden gate, never all along */
    const clump = (R, kind, x, z, yaw, n, lx, lz) => { for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()), u = Math.cos(a) * d * lx, v = Math.sin(a) * d * lz, X = x + Math.cos(yaw) * u + Math.sin(yaw) * v, Z = z - Math.sin(yaw) * u + Math.cos(yaw) * v; if (free(X, Z, 0.8)) put(kind, X, Z, (0.78 + R() * 0.4) * (1.1 - 0.35 * d), R() * TAU); } };
    const SORTS = ['marigold', 'johnswort', 'knapweed'];
    for (const p of L.plots) { if (/barn|shed|gran|coop|hay|burnt|chapel|church/.test(p.type) || !SK.OPENINGS[p.type]) continue; const R = SK.rng(p.seed * 19 + 5), o = SK.OPENINGS[p.type], c = Math.cos(p.front), n = Math.sin(p.front), fl = p.flip || 1, mine = [SORTS[(R() * 3) | 0], SORTS[(R() * 3) | 0]];
      const spot = (lx, lz) => [p.x + lx * fl * c + lz * n, p.z - lx * fl * n + lz * c]; let k = 0;
      for (const h of o.S || []) if (h[4] === 1) for (const side of [-1, 1]) { if (R() < 0.25) continue; const u = -o.X + (side < 0 ? h[0] - 1.1 - R() * 0.7 : h[1] + 1.1 + R() * 0.7); if (Math.abs(u) > o.X - 0.3) continue; clump(R, mine[k++ % 2], ...spot(u, o.Z + 0.62), p.front, 9 + ((R() * 7) | 0), 0.75, 0.27); }
      if (R() < 0.7) { const s_ = R() < 0.5 ? -1 : 1; clump(R, mine[1], ...spot(s_ * (o.X + 0.65), (R() - 0.3) * o.Z), p.front, 10 + ((R() * 8) | 0), 0.3, 0.9); } }
    for (const w of L.walls) if (w.gate && /picket|wattle/.test(w.kind)) { const R = SK.rng(Math.round(w.a[0] * 13 + w.a[1] * 7)); if (R() < 0.55) continue; const e = R() < 0.5 ? w.a : w.b, yaw = Math.atan2(-(w.b[1] - w.a[1]), w.b[0] - w.a[0]); clump(R, SORTS[(R() * 3) | 0], e[0] + Math.sin(yaw) * 0.5, e[1] + Math.cos(yaw) * 0.5, yaw, 7 + ((R() * 6) | 0), 0.7, 0.25); }
    SK.HOMEPLANTS = { list: [...at.values()].flat() };
  };
  SK.homeCell = (put, x0, z0) => { if (!at) plan(); for (const [kind, x, z, size, yaw] of at.get(Math.floor(x0 / CELL_) * 4096 + Math.floor(z0 / CELL_)) || []) put(kind, x, z, size, { yaw, rank: 0.85, sink: 0 }); };
})();
