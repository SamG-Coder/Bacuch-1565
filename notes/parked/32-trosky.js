/* Trosky: two craggy basalt plugs, the broad one (Baba) with a pale many-sided tower, the tall
   steep one (Panna) with a small square tower on its very top; white walls under dark
   timber walks between them, and a gatehouse under a great steep roof below. */
(() => {
  'use strict';
  const SK = window.SK;
  const V = SK.v3;

  /* a crag: rings of a rough outline, broken into ledges and vertical clefts */
  const crag = (b, plant, x, y0, z, o) => {
    const rows = 46, sides = 64, grid = [];
    for (let i = 0; i <= rows; i++) {
      const k = i / rows;
      const taper = o.foot + (o.head - o.foot) * Math.pow(k, o.curve);
      const ring = [];
      for (let s = 0; s <= sides; s++) {
        const m = s % sides, a = (m / sides) * Math.PI * 2;
        const cx = Math.cos(a), cz = -Math.sin(a);
        const big = SK.fbm(cx * 1.6 + k * 0.9 + o.seed, cz * 1.6 - k * 0.7, 4, o.seed) - 0.5;
        const cleft = Math.abs(SK.noise2(cx * 5.5 + o.seed, cz * 5.5 + k * 1.4, o.seed + 3) - 0.5);
        const ledge = SK.noise2(k * 11 + cx * 1.3, cz * 1.3, o.seed + 7) - 0.5;
        const crumbs = SK.noise2(cx * 17 + k * 21, cz * 17 - k * 13, o.seed + 11) - 0.5;
        const r = taper * (1 + big * 0.75 - Math.max(0, 0.12 - cleft) * 1.5 + ledge * 0.26 + crumbs * 0.11) * (i === rows ? 0.82 : 1);
        const lean = o.lean || [0, 0];
        ring.push([x + cx * r + lean[0] * k, y0 + k * o.rise + (SK.noise2(cx * 3 + k * 5, cz * 3, o.seed + 13) - 0.5) * 2.4 * Math.sin(k * 3.14), z + cz * r + lean[1] * k]);
      }
      grid.push(ring);
    }
    const r = SK.rng(o.seed * 91 + 5);
    for (let i = 0; i < rows; i++) for (let s = 0; s < sides; s++) {
      const q = [grid[i][s], grid[i][s + 1], grid[i + 1][s + 1], grid[i + 1][s]];
      const n = V.norm(V.cross(V.sub(q[2], q[0]), V.sub(q[3], q[1])));
      const streak = SK.noise2(s * 0.35 + o.seed, i * 0.06, 41);
      const t = o.tone * (0.78 + SK.noise2(s * 0.7, i * 0.4, o.seed + 19) * 0.45 + (streak > 0.68 ? (streak - 0.68) * 1.6 : 0));
      /* moss and grass greening the shelves */
      const green = n[1] > 0.45 ? SK.smooth(0.45, 0.8, n[1]) : 0;
      b.material('rock', { tint: [t * (1 - green * 0.25), t * (0.97 + green * 0.06), t * (0.92 - green * 0.35)] });
      b.quad(q[0], q[1], q[2], q[3]);
      if (n[1] > 0.34 && r() < 0.34 && i < rows - 1) plant(V.lerp(q[0], q[2], r()), n, r);
    }
    const top = [x + (o.lean ? o.lean[0] : 0), y0 + o.rise + 0.6, z + (o.lean ? o.lean[1] : 0)];
    b.material('rock', { tint: [o.tone * 0.8, o.tone * 0.8, o.tone * 0.7] });
    for (let s = 0; s < sides; s++) b.tri(grid[rows][s], grid[rows][s + 1], top);
    return top;
  };

  const ring = (cx, cz, r, sides, turn) => Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2 + turn; return [cx + Math.cos(a) * r, cz - Math.sin(a) * r]; });
  const prism = (b, pts, y0, y1) => {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      b.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]]);
    }
  };
  const windowsOn = (b, pts, y, w, h, every) => {
    for (let i = 0; i < pts.length; i += every || 1) {
      const a = pts[i], c = pts[(i + 1) % pts.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const nx = (c[1] - a[1]) / len, nz = -(c[0] - a[0]) / len, yaw = Math.atan2(nx, nz);
      for (const t of len > 5 ? [0.3, 0.7] : [0.5]) {
        const px = a[0] + (c[0] - a[0]) * t, pz = a[1] + (c[1] - a[1]) * t;
        const s = Math.sign(nx * (px - pts.centre[0]) + nz * (pz - pts.centre[1])) || 1;
        b.plain('#15110d'); b.box([px + nx * 0.06 * s, y, pz + nz * 0.06 * s], [w, h, 0.14], { yaw });
        b.material('plank_dark'); b.box([px + nx * 0.12 * s, y - h / 2 - 0.08, pz + nz * 0.12 * s], [w + 0.3, 0.14, 0.2], { yaw });
      }
    }
  };
  /* a timber-framed storey: limewashed panels between dark posts and braces */
  const framed = (b, pts, y0, y1) => {
    b.material('plaster_white', { tint: [1.08, 1.06, 1.0] }); prism(b, pts, y0, y1);
    b.material('beam', { tint: [0.62, 0.55, 0.5] });
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(len / 1.35));
      const at = (t, y) => [a[0] + (c[0] - a[0]) * t, y, a[1] + (c[1] - a[1]) * t];
      for (const y of [y0, (y0 + y1) / 2, y1]) b.beam(at(0, y), at(1, y), 0.24, 0.22, { caps: false });
      for (let k = 0; k <= n; k++) b.beam(at(k / n, y0), at(k / n, y1), 0.2, 0.2, { caps: false });
      for (let k = 0; k < n; k += 2) b.beam(at(k / n, y0), at((k + 1) / n, y1), 0.15, 0.14, { caps: false });
    }
  };
  /* a steep hipped roof of dark weathered shingles, with flared eaves and iron vanes */
  const hip = (b, pts, y, over, high, ridge) => {
    const c = pts.centre;
    const out = (k, dy) => pts.map((p) => [c[0] + (p[0] - c[0]) * k, y + dy, c[1] + (p[1] - c[1]) * k]);
    const eave = out(1 + over / Math.hypot(pts[0][0] - c[0], pts[0][1] - c[1]), -0.25), knee = out(0.78, high * 0.26);
    const half = ridge || 0;
    const dir = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]], dl = Math.hypot(dir[0], dir[1]) || 1;
    const apex = [[c[0] - (dir[0] / dl) * half, y + high, c[1] - (dir[1] / dl) * half], [c[0] + (dir[0] / dl) * half, y + high, c[1] + (dir[1] / dl) * half]];
    const near = (p) => (V.len(V.sub(p, apex[0])) < V.len(V.sub(p, apex[1])) ? apex[0] : apex[1]);
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      b.material('shingle', { tint: [0.5, 0.45, 0.4] });
      b.quad(eave[i], eave[j], knee[j], knee[i]);
      const a = near(knee[i]), d = near(knee[j]);
      if (a === d) b.tri(knee[i], knee[j], a); else b.quad(knee[i], knee[j], d, a);
      b.material('plank_dark', { tint: [0.6, 0.55, 0.5] });
      b.quad([pts[i][0], y - 0.05, pts[i][1]], [pts[j][0], y - 0.05, pts[j][1]], eave[j], eave[i]);
    }
    b.material('iron');
    for (const a of half ? apex : [apex[0]]) { b.box([a[0], a[1] + 0.8, a[2]], [0.1, 1.7, 0.1]); b.box([a[0] + 0.32, a[1] + 1.45, a[2]], [0.6, 0.34, 0.05]); }
  };
  const withCentre = (pts) => { pts.centre = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]; return pts; };

  /* a tower: limewashed stone, a jettied timber storey, a dark roof */
  const tower = (b, x, y, z, r, sides, turn, stone, gallery, roofH) => {
    const base = withCentre(ring(x, z, r, sides, turn));
    b.material('stone_rubble', { tint: [0.95, 0.9, 0.8] }); prism(b, base, y - 5, y + 2.2);
    b.material('plaster_white', { tint: [1.12, 1.08, 0.98] }); prism(b, base, y + 2.2, y + stone);
    windowsOn(b, base, y + stone * 0.45, 0.55, 0.95, 2); windowsOn(b, base, y + stone * 0.8, 0.45, 0.7, 2);
    const top = withCentre(ring(x, z, r * 1.17, sides, turn));
    b.material('beam', { tint: [0.6, 0.54, 0.48] });
    for (let i = 0; i < sides; i++) b.beam([base[i][0], y + stone - 1.1, base[i][1]], [top[i][0], y + stone, top[i][1]], 0.28, 0.28);
    b.material('plank_dark', { tint: [0.68, 0.6, 0.52] }); prism(b, top, y + stone, y + stone + gallery * 0.42);
    framed(b, top, y + stone + gallery * 0.42, y + stone + gallery);
    windowsOn(b, top, y + stone + gallery * 0.72, 0.6, 0.62, 1);
    hip(b, top, y + stone + gallery, 0.75, roofH);
  };
  /* a long wing from a to c: walls, an upper timber floor if asked, a steep roof */
  const wing = (b, a, c, depth, high, timberH, roofH) => {
    const dx = c[0] - a[0], dz = c[2] - a[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const y = Math.min(a[1], c[1]);
    const rect = (grow) => withCentre([[a[0] + uz * (depth / 2 + grow), a[2] - ux * (depth / 2 + grow)], [c[0] + uz * (depth / 2 + grow), c[2] - ux * (depth / 2 + grow)], [c[0] - uz * (depth / 2 + grow), c[2] + ux * (depth / 2 + grow)], [a[0] - uz * (depth / 2 + grow), a[2] + ux * (depth / 2 + grow)]]);
    const walls = rect(0);
    b.material('plaster_white', { tint: [1.0, 0.95, 0.82] }); prism(b, walls, y - 6, y + high);
    windowsOn(b, walls, y + high - 1.5, 0.6, 0.9, 1);
    let top = walls, ytop = y + high;
    if (timberH) { top = rect(0.35); framed(b, top, ytop, ytop + timberH); windowsOn(b, top, ytop + timberH * 0.55, 0.65, 0.65, 1); ytop += timberH; }
    hip(b, top, ytop, 0.6, roofH, Math.max(0, len / 2 - depth * 0.35));
  };
  /* curtain wall following the ground, with a roofed timber walk along its top */
  const curtain = (b, pts, high) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 6));
      for (let k = 0; k < n; k++) {
        const p = (t) => [ax + (bx - ax) * t, az + (bz - az) * t];
        const [x0, z0] = p(k / n), [x1, z1] = p((k + 1) / n);
        const g0 = SK.land.height(x0, z0), g1 = SK.land.height(x1, z1), t0 = g0 + high, t1 = g1 + high;
        const ux = (x1 - x0) / (len / n), uz = (z1 - z0) / (len / n), ox = uz * 0.75, oz = -ux * 0.75;
        b.material('plaster_white', { tint: [0.93, 0.87, 0.73] });
        for (const s of [1, -1]) { const q = [[x0 + ox * s, g0 - 2, z0 + oz * s], [x1 + ox * s, g1 - 2, z1 + oz * s], [x1 + ox * s, t1, z1 + oz * s], [x0 + ox * s, t0, z0 + oz * s]]; if (s > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[1], q[0], q[3], q[2]); }
        b.material('plank_dark', { tint: [0.62, 0.55, 0.47] });
        for (const s of [1, -1]) { const q = [[x0 + ox * 1.35 * s, t0, z0 + oz * 1.35 * s], [x1 + ox * 1.35 * s, t1, z1 + oz * 1.35 * s], [x1 + ox * 1.35 * s, t1 + 1.1, z1 + oz * 1.35 * s], [x0 + ox * 1.35 * s, t0 + 1.1, z0 + oz * 1.35 * s]]; if (s > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[1], q[0], q[3], q[2]); }
        b.material('shingle', { tint: [0.46, 0.41, 0.36] });
        const r0 = [x0, t0 + 2.5, z0], r1 = [x1, t1 + 2.5, z1];
        b.quad([x0 + ox * 1.9, t0 + 1.05, z0 + oz * 1.9], [x1 + ox * 1.9, t1 + 1.05, z1 + oz * 1.9], r1, r0);
        b.quad([x1 - ox * 1.9, t1 + 1.05, z1 - oz * 1.9], [x0 - ox * 1.9, t0 + 1.05, z0 - oz * 1.9], r0, r1);
      }
    }
  };

  SK.module({
    name: 'trosky', label: 'Trosky', order: 32,
    build({ engine, layout, land }) {
      const c = layout.castle, base = land.height(c.x, c.z) - 2;
      const b = SK.mesh(), green = SK.mesh();
      /* bushes and dry tufts rooted on the shelves of the rock */
      const plant = (p, n, r) => {
        const bush = r() < 0.55, s = bush ? 1.1 + r() * 1.9 : 0.8 + r() * 0.8;
        green.leaf(bush ? 'bush' : 'grass_dry', { wind: 0.2, flags: SK.F.UPLIGHT, tint: [0.9 + r() * 0.2, 0.92 + r() * 0.16, 0.85], ao: 0.75 });
        for (let k = 0; k < (bush ? 3 : 2); k++) green.card([p[0] + n[0] * 0.2, p[1] - 0.15, p[2] + n[2] * 0.2], s, s * (bush ? 0.8 : 0.55), { yaw: r() * 6.28, pitch: (r() - 0.5) * 0.5, normal: V.norm([n[0] * 0.5, 0.85, n[2] * 0.5]) });
      };
      const A = c.baba, P = c.panna;
      const hA = A.rise + 3, hP = P.rise + 8;
      const topA = crag(b, plant, A.x - 3, base - 4, A.z + 2, { rise: hA + 4, foot: A.radius * 2.0, head: A.radius * 0.52, curve: 0.8, tone: 1.02, seed: 5, lean: [3, -1] });
      crag(b, plant, A.x - 17, base - 6, A.z + 8, { rise: hA * 0.5, foot: A.radius * 1.25, head: A.radius * 0.3, curve: 0.9, tone: 0.94, seed: 17 });
      const topP = crag(b, plant, P.x + 3, base - 4, P.z, { rise: hP + 4, foot: P.radius * 2.05, head: P.radius * 0.46, curve: 0.62, tone: 0.62, seed: 31, lean: [-2.5, 0] });
      crag(b, plant, P.x - 7, base - 5, P.z + 5, { rise: hP * 0.66, foot: P.radius * 1.2, head: P.radius * 0.26, curve: 0.85, tone: 0.66, seed: 43 });
      crag(b, plant, P.x + 14, base - 6, P.z + 6, { rise: hP * 0.34, foot: P.radius * 1.1, head: P.radius * 0.25, curve: 0.9, tone: 0.7, seed: 57 });
      tower(b, topA[0], topA[1] - 1.2, topA[2], 5.6, 8, 0.39, 8.2, 3.2, 4.6);
      tower(b, topP[0], topP[1] - 1.0, topP[2], 4.6, 4, 0.62, 6.4, 2.6, 4.4);
      wing(b, [A.x + 9, base + 7, A.z + 7], [A.x + 26, base + 7, A.z + 12], 8, 7, 0, 5);
      wing(b, [P.x - 24, base + 8, P.z + 11], [P.x - 12, base + 8, P.z + 9], 8.5, 8.5, 3, 6.5);
      curtain(b, [[A.x + 4, A.z + 22], [A.x + 16, c.z + 24], [c.x + 3, c.z + 27], [P.x - 8, c.z + 22], [P.x + 4, c.z + 24]], 5.2);
      curtain(b, [[A.x - 22, A.z + 20], [A.x - 8, A.z + 27], [A.x + 4, A.z + 22]], 4.2);
      /* the gatehouse below the tall rock, under its great pyramid of a roof */
      const gx = P.x + 31, gz = P.z + 27, gy = land.height(gx, gz);
      const gate = withCentre(ring(gx, gz, 9.5, 4, 0.55));
      b.material('plaster_white', { tint: [0.95, 0.89, 0.76] }); prism(b, gate, gy - 5, gy + 5.5);
      windowsOn(b, gate, gy + 3.6, 0.6, 0.8, 1);
      const walk = withCentre(ring(gx, gz, 10.3, 4, 0.55));
      b.material('plank_dark', { tint: [0.65, 0.57, 0.48] }); prism(b, walk, gy + 5.5, gy + 7.6);
      windowsOn(b, walk, gy + 6.7, 0.7, 0.55, 1);
      hip(b, walk, gy + 7.6, 0.9, 11);
      curtain(b, [[P.x + 4, c.z + 24], [gx - 8, gz + 2]], 4.4);
      engine.add(b, { name: 'trosky', windAmp: 0 });
      engine.add(green, { name: 'trosky-green', windAmp: 0.02, castShadow: false });
    },
  });
})();
