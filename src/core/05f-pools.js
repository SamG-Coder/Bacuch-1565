/* THE POOLS: one map of where the roof of the wood stands open. Broad pools of sun with whole stretches of shade between them are what gives a wood its shape; light strewn evenly in a thousand flecks
   reads as a grey veil with dirt on it, however strong the sun is. So the holes are not left to chance at every leaf: they are laid out once, for the whole valley, and everything asks the same map:
     the leaves, whether they throw a shadow (06a sk_gapAt)        the light of the valley, whether the sun gets down to a cell (06b)
     the flecks between leaves, which gather at the rims of pools   the air and the pollen, where a shaft stands
     what grows: SK.poolAt(x, z), so fern and grass stand where the sun falls and bare leaves lie where it never does
   The map holds a rank, 0..1, evenly spread: "the most open fifth" is every place below 0.2, so the share of sun on the floor is a number one can set (K_sunPools), not something to be found by trial.
   It is laid over the land as the sun sees it: a hole in the roof is one shaft, whatever stands or lies in it. 1280 metres, joined on to itself at the edges */
(() => {
  'use strict';
  const SK = window.SK, N = 1280;
  const make = () => {
    const perm = new Float32Array(512 * 2); { let s = 90731; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; for (let i = 0; i < 512; i++) { const a = r() * 6.2831853; perm[i * 2] = Math.cos(a); perm[i * 2 + 1] = Math.sin(a); } }
    const pick = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 511) * 2; };
    /* slopes at the knots of a net that closes on itself after n knots */
    const wave = (x, z, n, k) => { const u = (x / N) * n, v = (z / N) * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, fa = a * a * a * (a * (a * 6 - 15) + 10), fb = b * b * b * (b * (b * 6 - 15) + 10), w = (q) => ((q % n) + n) % n;
      const i0 = w(i), i1 = w(i + 1), j0 = w(j), j1 = w(j + 1), g = (p, x_, z_) => perm[p] * x_ + perm[p + 1] * z_;
      const l = g(pick(i0, j0, k), a, b), m = g(pick(i1, j0, k), a - 1, b), n_ = g(pick(i0, j1, k), a, b - 1), o = g(pick(i1, j1, k), a - 1, b - 1); return (l + (m - l) * fa) + ((n_ + (o - n_) * fa) - (l + (m - l) * fa)) * fb; };
    const f = new Float32Array(N * N); let lo = 1e9, hi = -1e9;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      /* groves and glades (forty steps), the pools themselves (four to eight), and the boughs that tear their rims. Measured on eighteen pictures of good woods: the widest pool takes a quarter
         of the picture's height, the next four 17, 11, 7 and 6 hundredths, and a seventh of the floor lies in the sun (tools/look/rozbor.py) */
      const wx = wave(i, j, 90, 1) * 6, wz = wave(i, j, 90, 2) * 6, x = i + wx, z = j + wz;
      const v = wave(x, z, 40, 3) * 0.62 + wave(x, z, 138, 4) * 0.95 + wave(i, j, 390, 5) * 0.36; f[j * N + i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    /* Where a great tree came down the roof has a hole, and that is why moss and herbs stand about fallen trunks. So the pools are drawn to them: not a light more, for what counts below is only the rank */
    const pull = SK.LIGHT ? SK.LIGHT.desk.poolLog[0] : 0; if (pull > 0 && SK.DEADWOOD) { const sun = SK.skyState('day').sunDir, w = (q) => ((q % N) + N) % N, done = [];
      for (const t of SK.DEADWOOD.list.slice().sort((a, b) => b.R * b.L - a.R * a.L)) { if (!t.way || t.R < 0.27 || t.L < 6 || done.some((d) => Math.hypot(d[0] - t.mid[0], d[1] - t.mid[2]) < 26)) continue; done.push([t.mid[0], t.mid[2]]);      /* one hole for a company of them */
        const a = SK.pools.spot(t.mid[0] - t.way[0] * t.L * 0.3, t.mid[1] + 0.5, t.mid[2] - t.way[2] * t.L * 0.3, sun), b = SK.pools.spot(t.mid[0] + t.way[0] * t.L * 0.3, t.mid[1] + 0.5, t.mid[2] + t.way[2] * t.L * 0.3, sun), ux = b[0] - a[0], uz = b[1] - a[1], l2 = ux * ux + uz * uz || 1, R = 9;
        for (let z = Math.floor(Math.min(a[1], b[1]) - R); z <= Math.max(a[1], b[1]) + R; z++) for (let x = Math.floor(Math.min(a[0], b[0]) - R); x <= Math.max(a[0], b[0]) + R; x++) { const k = SK.clamp(((x - a[0]) * ux + (z - a[1]) * uz) / l2, 0, 1), d = Math.hypot(x - a[0] - ux * k, z - a[1] - uz * k); if (d < R) f[w(z + N / 2) * N + w(x + N / 2)] -= pull * Math.exp(-d * d / 12); } }
      lo = 1e9; hi = -1e9; for (let k = 0; k < f.length; k++) { if (f[k] < lo) lo = f[k]; if (f[k] > hi) hi = f[k]; } }
    const B = 8192, count = new Uint32Array(B + 1), at = (v) => Math.min(B - 1, ((v - lo) / (hi - lo)) * B | 0); for (let k = 0; k < f.length; k++) count[at(f[k]) + 1]++; for (let b = 0; b < B; b++) count[b + 1] += count[b];
    for (let k = 0; k < f.length; k++) { const b = at(f[k]); f[k] = (count[b] + count[b + 1]) * 0.5 / f.length; } return f;
  };
  let map = null, tex = null, woods = null; 
  /* the map closes on itself, so where it starts is free to choose. Of sixty thousand starts this one lays a pool eight steps before the place from which the old wood is most looked at, keeps its
     foreground in the shade, and gives every other looked-at place a sixth to a quarter of sun (tools/look/shift.py) */
  const SHIFT = SK.POOLSHIFT || [-4, -486];
  SK.pools = { N, get map() { return map || (map = make()); }, shift: SHIFT,
    /* the map as a picture, for passes that run before the map of the land holds it (layer 6, green, put there by 06a) */
    texture(gl) { if (!tex) { const m = SK.pools.map, b = new Uint8Array(m.length); for (let k = 0; k < b.length; k++) b[k] = Math.min(255, m[k] * 256); tex = SK.glx.texture(gl, { internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, width: N, height: N, data: b, filter: gl.LINEAR }); gl.bindTexture(gl.TEXTURE_2D, null); } return tex; },
    /* where the woods stand, 1280 metres of land about the middle, a point every eight: only there has the roof holes */
    woods(gl) { if (!woods) { const n = 160, b = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) b[j * n + i] = 255 * SK.smooth(0.15, 0.45, SK.land.forest(i * 8 - 636, j * 8 - 636).k); woods = SK.glx.texture(gl, { internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, width: n, height: n, data: b, filter: gl.LINEAR }); gl.bindTexture(gl.TEXTURE_2D, null); } return woods; },
    /* the place on the map a point of the land lies at, seen down the sun. The same sum as sk_poolSpot in the shaders */
    spot(x, y, z, sun) { const s = Math.max(sun[1], 0.16), qx = x - (sun[0] / s) * y, qz = z - (sun[2] / s) * y, l = Math.hypot(sun[0], sun[2]) || 1, wx = sun[0] / l, wz = sun[2] / l, a = (qx * wx + qz * wz) * (1 - (0.45 + 0.55 * s)); return [qx - wx * a + SHIFT[0], qz - wz * a + SHIFT[1]]; },
    read(u, v) { const M = SK.pools.map, x = u + N / 2 - 0.5, z = v + N / 2 - 0.5, i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, w = (q) => ((q % N) + N) % N, i0 = w(i), i1 = w(i + 1), j0 = w(j) * N, j1 = w(j + 1) * N; return (M[j0 + i0] * (1 - a) + M[j0 + i1] * a) * (1 - b) + (M[j1 + i0] * (1 - a) + M[j1 + i1] * a) * b; } };
  /* how open the roof is over a spot of ground by day: 0 in the middle of the widest glade, 1 in the deepest shade */
  SK.poolAt = (x, z, y) => { const p = SK.pools.spot(x, y === undefined ? SK.land.height(x, z) : y, z, SK.skyState('day').sunDir); return SK.pools.read(p[0], p[1]); };
})();
