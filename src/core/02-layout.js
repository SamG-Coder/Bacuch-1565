/* THE LAND: Bacuch under the Low Tatras, 1:1. Metres; x east, z south, y = height above the sea - 580.
   This file is the single source of truth: geography, roads, plots, fields, woods, places. It also
   runs inside workers (21-ground.js), so it may only use window.SK.

   From where
     - ground, creek and both brooks: the state's laser scan (src/core/01z-heights.js,
       tools/land/lidar.py). \u00daGKK SR, DMR 5.0, CC-BY 4.0. Modern streets and the sports field are out.
     - roads, houses, church, gardens, woods: the military survey sheet. S(x, y) turns a pixel of
       that picture into metres; Q(x, y) does the same for the relief picture (1.5 px = 1 m).
     - Havran, a fortified manor on the spur above the north lane is ours; the survey has none.

   How the place hangs together
     - the village lies on the fan between two brooks that come out of the western hills;
       the creek holds the foot of the steep wooded bank to the east.
     - the high road comes in from the west over the south brook, passes the crossroads and the
       church and leaves by the stone bridge.
     - the north lane crosses the north brook among the oldest houses and climbs to the castle.
     - the valley way follows the creek upstream, right under the castle rock. */
(() => {
  'use strict';
  const SK = window.SK;

  /* ---------- seeded noise ---------- */
  SK.hash2 = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + (s || 0) * 74.7) * 43758.5453; return n - Math.floor(n); };
  SK.rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const ih = (i, j, s) => { let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801 | 0) ^ Math.imul(s | 0, 2798796415 | 0); n = Math.imul(n ^ (n >>> 15), 2246822519 | 0); n ^= n >>> 13; return (n >>> 0) / 4294967296; };
  SK.noise2 = (x, y, s) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, q = s || 0;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = ih(i, j, q), b = ih(i + 1, j, q), c = ih(i, j + 1, q), d = ih(i + 1, j + 1, q);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  SK.fbm = (x, y, octaves, s) => { let sum = 0, amp = 0.5, f = 1; for (let i = 0; i < octaves; i++) { sum += amp * SK.noise2(x * f + i * 17.3, y * f - i * 9.1, s); amp *= 0.5; f *= 2.03; } return sum / (1 - amp * 2 + 1e-9); };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  SK.clamp = clamp; SK.smooth = smooth; SK.mix = mix;
  const bump = (x, z, cx, cz, r) => Math.exp(-((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (r * r));
  SK.inPoly = (poly, x, z) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };

  /* ---------- curves: control points become a smooth line of 2 m steps, found by a grid ---------- */
  const spline = (pts, step) => {
    const out = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
        out.push([f(0), f(1)]);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  };
  const GRID = 16;
  class Lines {
    constructor(reach) { this.reach = reach; this.cells = new Map(); this.segs = []; }
    add(line, pts) {
      line.pts = pts; line.len = [0];
      for (let i = 1; i < pts.length; i++) line.len.push(line.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      for (let i = 0; i + 1 < pts.length; i++) {
        const id = this.segs.push([line, i, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]) - 1, R = this.reach;
        const x0 = Math.floor((Math.min(pts[i][0], pts[i + 1][0]) - R) / GRID), x1 = Math.floor((Math.max(pts[i][0], pts[i + 1][0]) + R) / GRID);
        const z0 = Math.floor((Math.min(pts[i][1], pts[i + 1][1]) - R) / GRID), z1 = Math.floor((Math.max(pts[i][1], pts[i + 1][1]) + R) / GRID);
        for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) { const k = a * 4096 + b; const l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]); }
      }
    }
    /* calls fn(line, distance, along, tx, tz, side) for the nearest point of every line in reach */
    nearest(x, z, fn) {
      const l = this.cells.get(Math.floor(x / GRID) * 4096 + Math.floor(z / GRID));
      if (!l) return;
      let line = null, best = 1e9, al = 0, tx = 1, tz = 0, side = 1;
      for (let q = 0; q < l.length; q++) {
        const s = this.segs[l[q]];
        if (s[0] !== line) { if (line && best < this.reach) fn(line, best, al, tx, tz, side); line = s[0]; best = 1e9; }
        const bx = s[4] - s[2], bz = s[5] - s[3], L2 = bx * bx + bz * bz || 1;
        const t = clamp(((x - s[2]) * bx + (z - s[3]) * bz) / L2, 0, 1), dx = x - s[2] - bx * t, dz = z - s[3] - bz * t, d = Math.sqrt(dx * dx + dz * dz);
        if (d < best) { const L = Math.sqrt(L2); best = d; al = line.len[s[1]] + t * L; tx = bx / L; tz = bz / L; side = bx * dz - bz * dx < 0 ? -1 : 1; }
      }
      if (line && best < this.reach) fn(line, best, al, tx, tz, side);
    }
  }
  const at = (line, along) => {            /* point and direction on a line */
    const L = line.len; let i = 0; while (i + 2 < L.length && L[i + 1] < along) i++;
    const t = clamp((along - L[i]) / (L[i + 1] - L[i] || 1), 0, 1), a = line.pts[i], b = line.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: mix(a[0], b[0], t), z: mix(a[1], b[1], t), tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, i, t };
  };
  SK.lineAt = at;

  const HALF = 500, PI = Math.PI;
  const S = (x, y) => [(x - 455) * 1.4134 - 30, (y - 1045) * 1.4134 + 26], Q = (x, y) => [x / 1.5 - 570, y / 1.5 - 514];
  const line = (...pts) => pts.map((p) => S(p[0], p[1])), way = (...pts) => pts.map((p) => Q(p[0], p[1]));
  /* the castle's shoulder: court level, its half sizes, how far its slopes reach */
  const CRAG = { x: -215, z: -415, top: 66, rx: 30, rz: 19, skirt: 40, r: 33 };
  /* the ground one walks on: a square about the green, closed by woods on every side */
  const WALK = { x: -130, z: -272, half: 205 }, MILL = [-15.8, -291, -1.25], WEIR = [-9, -311];
  const POND = { x: 0, z: 6000, rx: 2, rz: 2, level: -300, depth: 0.1 };

  /* type: see 30-buildings.js. front: where the door faces (0 = south, PI = north) */
  const plots = [
    { id: 'church', type: 'church', x: -169.9, z: -252, w: 17, d: 8, front: 0, seed: 6, open: true, flat: 6 },
    { id: 'mill', type: 'mill', x: MILL[0], z: MILL[1], w: 11.5, d: 7.6, front: MILL[2], roof: 'shingle', seed: 16 },
    { id: 'charcoal-hut', type: 'hut', x: -309, z: -301, w: 5.4, d: 4.4, front: 0.9, roof: 'thatch', seed: 29, worn: 1 },
  ];

  const LAYOUT = (SK.LAYOUT = {
    half: HALF, walk: WALK.half, centre: WALK, crag: CRAG,
    /* the castle wall: straight runs from one hold of the rock to the next, from the gate round to the gate; round towers at two of the corners */
    castleRing: [[-2.3, 14.4], [-18.8, 12.4], [-27.4, 3.6], [-25.6, -8.6], [-14, -15.8], [7.2, -17.8], [21.2, -12.9], [28, -2.2], [23.6, 10], [3.5, 14.4]], castleTowers: [[-18.8, 12.4], [23.6, 10]], pond: POND, plots, S, Q,
    crags: [{ rock: 'crag_b', x: -178, y: 45.8, z: -408, yaw: 2.5 }, { rock: 'crag_a', x: -186, y: 37.6, z: -436, yaw: 0.9 }, { rock: 'crag_b', x: -205, y: 47, z: -443, yaw: 0.4 }, { rock: 'crag_b', x: -250, y: 47.4, z: -432, yaw: 4.1 }, { rock: 'crag_b', x: -186, y: 41, z: -388, yaw: 5.2 }],
    /* the green in the corner of the two ways: the well and, over it, the linden the court sits under */
    green: { x: -111, z: -291, r: 8.5 }, linden: { x: -108, z: -294 }, well: { x: -115.5, z: -289.5 },
    churchyard: { x: -170, z: -252, rx: 19, rz: 13.5, yaw: 0 },
    /* market day along the green: model, x, z, yaw, and the room it takes (36b-market) */
    market: [['stallbread', -102.4, -286.2, 0.14, 2.4, 1.7], ['stallcloth', -107.2, -286.9, 0.10, 3.2, 2.0], ['stallgreens', -101.2, -292.2, -1.45, 2.9, 1.9]],
    waters: [{ width: 4.8, deep: 0.5 }, { width: 1.8, deep: 0.28 }, { width: 1.6, deep: 0.26 }],
    river: { points: SK.REAL.waters[0].pts, width: 4.8, weir: WEIR, drop: 1.3 },
    roads: [
      { id: 'high', name: 'High road', width: 3.6, kind: 'road', points: [[700, -60], [560, -84], [430, -78], [320, -86], [240, -110], [175, -146], [126, -186], [84, -226], [48, -254], [22, -265], [3, -268], [-16, -268.6], [-42, -272.4], [-70, -276.4], [-98, -280.5], [-122, -283]] },
      { id: 'lane', name: 'Ford lane', width: 2.8, kind: 'road', points: [[-122, -283], [-127, -258], [-133, -228], [-139, -192], [-140, -150], [-137, -100], [-135, -40], [-131, 60], [-129, 160], [-126, 260], [-131, 400], [-150, 560], [-150, 700]] },
      { id: 'valley', name: 'Valley way', width: 2.6, kind: 'track', points: [[-122, -283], [-128, -303], [-135, -331], [-142, -359], [-146, -386], [-143, -434], [-131, -501], [-110, -567], [-103, -647], [-100, -720]] },
      { id: 'castle', name: 'Castle road', width: 2.6, kind: 'road', grade: true, points: [[-122, -283], [-140, -290.5], [-158, -293], [-178, -304], [-197, -326], [-222, -340], [-244, -350], [-254, -367], [-245, -383], [-229, -388], [-217, -394], [-214, -404], [-214, -412]] },
      { id: 'postern', name: 'Postern stair', width: 1.2, kind: 'path', grade: true, points: [[-145, -452], [-165, -455], [-184, -450], [-200, -446], [-214, -437], [-216, -428]] },
      { id: 'fieldway', name: 'Field way', width: 2.0, kind: 'track', points: [[-133.5, -226], [-150, -225], [-172, -221], [-200, -222], [-240, -230], [-286, -238], [-340, -250], [-420, -262], [-560, -290], [-720, -300]] },
      /* nobody wades through high grass to church, to the tavern or to the smith: every door people go to has its own trodden way from the road (checked for every house by tools/look/cesty.js). quiet: no rails, stones or bushes are set along it */
      { id: 'churchpath', quiet: true, name: 'Church path', width: 1.6, kind: 'path', points: [[-128.2, -251], [-137, -251.6], [-146, -252], [-151, -252], [-155.5, -250.6], [-160.8, -247.0], [-165.4, -245.6]] },
      { id: 'tavernpath', quiet: true, name: 'Tavern door', width: 1.6, kind: 'path', points: [[-107.6, -281.8], [-107.4, -277], [-107, -271.4]] },
      { id: 'tavernyard', quiet: true, name: 'Tavern yard', width: 1.8, kind: 'path', points: [[-98.9, -280.6], [-98.9, -273], [-98.9, -265.6], [-98.9, -260], [-99.4, -256.4]] },
      { id: 'tavernstore', quiet: true, name: 'Tavern store', width: 1.1, kind: 'path', points: [[-98.6, -259], [-103.5, -257.4], [-107.5, -255.6], [-110.4, -253.8]] },
      { id: 'parsonpath', quiet: true, name: 'Parsonage', width: 1.2, kind: 'path', points: [[-157.9, -293], [-157.7, -290.5], [-157.3, -287.8]] },
      { id: 'smithpath', quiet: true, name: 'Smithy', width: 1.4, kind: 'path', points: [[-139.2, -184.6], [-136, -184.4], [-132.6, -184]] },
      { id: 'forgepath', quiet: true, name: 'Forge', width: 1.4, kind: 'path', points: [[-139.5, -172.6], [-135, -173.2], [-130.7, -173.4]] },
      { id: 'coalpath', quiet: true, name: 'Coal store', width: 1.1, kind: 'path', points: [[-139.4, -179.4], [-134, -178.6], [-126.6, -178], [-120.8, -178.5]] },
      { id: 'kiln', name: 'Burners\u2019 path', width: 1.1, kind: 'path', points: [[-290, -239], [-299, -255], [-300, -272], [-302, -288]] },
      { id: 'river', name: 'River path', width: 1.1, kind: 'path', points: [[-25, -270], [-26, -288], [-25, -305], [-25, -322], [-34, -348], [-45, -385], [-62, -420], [-98, -436], [-143, -432]] },
      { id: 'wash', name: 'Washing path', width: 1.1, kind: 'path', points: [[-36, -270], [-31, -257], [-21, -238], [-14, -212], [-32, -186], [-66, -170], [-100, -163], [-139, -164]] },
      /* through the western wood, over its brook by a woodcutters' bridge and home along the meadow */
      { id: 'brook', name: 'Brook path', width: 1.5, kind: 'path', points: [[-286, -238], [-295, -224], [-298, -208], [-292, -193], [-296, -179], [-291, -166], [-281, -153], [-283, -139], [-268, -129], [-236, -127], [-200, -121], [-168, -110], [-138, -104]] },
    ],
    fields: [], orchards: [], gardens: [],
    /* the cow pasture: wet ground by the river that no plough wants */
    pasture: { x: -28, z: -226, w: 34, d: 44, yaw: 0.1 },
    /* worn ground round doors and workplaces: x, z, radius, strength */
    yards: [[-121, -284, 7, 0.8], [-112, -290, 6, 0.6], [-102.4, -284.4, 2.5, 0.9], [-107.2, -285.0, 2.7, 0.9], [-102.8, -292.0, 3.0, 0.95], [-105.6, -288.6, 2.6, 0.8], [-112.6, -285.4, 2.5, 0.85], [-115.6, -291.0, 2.2, 0.8], [-112.6, -296.2, 2.2, 0.8], [-215, -415, 20, 0.8], [-303, -291, 9, 1]],
    /* the wood begins where the fields end. Its edge is a line people keep with the axe */
    woods: [
      { x: -352, z: -310, rx: 66, rz: 120, kind: 'mixed' }, { x: -330, z: -445, rx: 92, rz: 72, kind: 'spruce' }, { x: -300, z: -150, rx: 66, rz: 58, kind: 'birch' }, { x: -215, z: -500, rx: 90, rz: 46, kind: 'spruce' },
      { x: -75, z: -480, rx: 70, rz: 50, kind: 'mixed' }, { x: 60, z: -370, rx: 62, rz: 96, kind: 'mixed' }, { x: 100, z: -290, rx: 60, rz: 60, kind: 'mixed' }, { x: 40, z: -190, rx: 30, rz: 34, kind: 'mixed' }, { x: 100, z: -140, rx: 60, rz: 70, kind: 'mixed' },
      { x: -20, z: -90, rx: 44, rz: 40, kind: 'mixed' }, { x: -240, z: -40, rx: 90, rz: 30, kind: 'pine' }, { x: -60, z: -30, rx: 60, rz: 26, kind: 'mixed' },
    ],
    clearings: [[-304, -295, 17], [-215, -415, 46]],
    bridge: { id: 'stone', length: 13, width: 4.8 },
    kiln: { x: -303, z: -294 }, cross: { x: -144.6, z: -130.5 }, shrine: { x: -286, z: -243 },
  });

  /* ---------- the shape of the land, before people ---------- */
  const R = LAYOUT.river, rivers = new Lines(90);
  /* the scan of the brooks ends at the map's old rim: from there they follow the hollows of the
     wide survey on out of sight */
  const M_ = SK.REAL.mid, wide = (x, z) => { const u = clamp((x - M_.x0) / M_.step, 0, M_.w - 1.001), v = clamp((z - M_.z0) / M_.step, 0, M_.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * M_.w + i, d = M_.data; return ((d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + M_.w] * (1 - a) + d[k + M_.w + 1] * a) * b) / 64 - 80; };
  const onward = (p, q) => { const out = []; let a = Math.atan2(p[1] - q[1], p[0] - q[0]), [x, z] = p; for (let i = 0; i < 24 && Math.max(Math.abs(x), Math.abs(z)) < 668; i++) { let best = 1e9, to = a; const away = Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : PI) : z > 0 ? PI / 2 : -PI / 2; for (let k = -3; k <= 3; k++) { const c = a + k * 0.13, h = wide(x + Math.cos(c) * 26, z + Math.sin(c) * 26) + (1 - Math.cos(c - away)) * 7; if (h < best) { best = h; to = c; } } a = to; x += Math.cos(a) * 12; z += Math.sin(a) * 12; out.push([x, z]); } return out; };
  for (const w of SK.REAL.waters) {
    if (w.lead !== undefined) continue;
    const a = onward(w.pts[0], w.pts[2]).reverse(), b = onward(w.pts[w.pts.length - 1], w.pts[w.pts.length - 3]); w.lead = a.length;
    let h = w.h[0]; const ha = a.slice().reverse().map(([x, z]) => (h = clamp(wide(x, z) + 579, h + 0.05, h + 1.1))).reverse(); h = w.h[w.h.length - 1]; const hb = b.map(([x, z]) => (h = clamp(wide(x, z) + 579, h - 0.5, h - 0.03)));
    w.pts = [...a, ...w.pts, ...b]; w.h = [...ha, ...w.h, ...hb];
  }
  const waters = SK.REAL.waters.map((w, n) => {
    const l = Object.assign({ id: w.name, n }, LAYOUT.waters[n]); rivers.add(l, spline(w.pts, 3));
    /* its fall as measured, from point to point */
    let seg = 0; l.fall = w.pts.map((c, i) => { let best = 1e9, at_ = seg; for (let k = seg; k < l.pts.length; k++) { const d = Math.hypot(l.pts[k][0] - c[0], l.pts[k][1] - c[1]); if (d < best) { best = d; at_ = k; } } seg = at_; if (i === w.lead) l.lead = l.len[at_]; return [l.len[at_], w.h[i] - 580]; });
    return l;
  }), riverLine = waters[0];
  LAYOUT.riverLine = riverLine; LAYOUT.waterLines = waters;
  let weirAt = 0;
  { let best = 1e9; riverLine.pts.forEach((p, i) => { const d = Math.hypot(p[0] - R.weir[0], p[1] - R.weir[1]); if (d < best) { best = d; weirAt = riverLine.len[i]; } }); }
  R.weirAt = weirAt;
  const fallAt = (l, a) => { const F = l.fall; let i = 0; while (i + 2 < F.length && F[i + 1][0] < a) i++; const [a0, h0] = F[i], [a1, h1] = F[i + 1]; return mix(h0, h1, clamp((a - a0) / (a1 - a0 || 1), 0, 1)); };
  /* above the weir the water stands back almost level */
  const riverLevel = (a, l) => fallAt(l || riverLine, a) + (l && l.n ? 0.05 : R.drop * smooth(weirAt - 46, weirAt - 4, a) * (1 - smooth(weirAt - 0.6, weirAt + 1.8, a)) - 0.1);
  const valleyLevel = (a, l) => fallAt(l || riverLine, a) + (l && l.n ? 0.05 : R.drop * smooth(weirAt - 50, weirAt - 6, a) * (1 - smooth(weirAt - 2, weirAt + 16, a)) - 0.1);
  const riverWidth = (a, l) => { const w = l || riverLine; return w.width * (0.72 + 0.6 * SK.noise2((a - w.lead) / (w.n ? 9 : 26), 3 + w.n * 7, 301)) + (w.n ? 0 : 2.2 * Math.exp(-Math.pow((a - weirAt + 12) / 14, 2))); };

  /* the measured ground, read through a smooth (cubic) window */
  const cubic = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
  const read = (Q, x, z) => {
    const u = clamp((x - Q.x0) / Q.step, 1, Q.w - 2.001), v = clamp((z - Q.z0) / Q.step, 1, Q.h - 2.001), i = Math.floor(u), j = Math.floor(v), a = cubic(u - i), b = cubic(v - j), d = Q.data;
    let h = 0; for (let q = 0; q < 4; q++) { const o = (j - 1 + q) * Q.w + i - 1; h += b[q] * (a[0] * d[o] + a[1] * d[o + 1] + a[2] * d[o + 2] + a[3] * d[o + 3]); }
    return h;
  };
  const E = SK.REAL, W_ = SK.WIDE, far = (x, z) => {      /* the scan ends two kilometres off; from there the heights measured from space (01z-wide.js) go on, and they are no less true: whoever knows the valley knows these hills */
    const o = Math.max(Math.abs(x + 30), Math.abs(z - 26)), k = smooth(1560, 1900, o), h = k < 1 ? read(E.mid, x, z) / 64 - 80 : 0; return k > 0 ? mix(h, read(W_, x, z) / 32 - 180, k) : h;
  };
  /* how much of a place beyond the map is wood today */
  const woodland = (x, z) => { const u = clamp((x - W_.x0) / W_.step, 0, W_.w - 1.001), v = clamp((z - W_.z0) / W_.step, 0, W_.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W_.w + i, d = W_.wood; return ((d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + W_.w] * (1 - a) + d[k + W_.w + 1] * a) * b) / 255; };
  const real = (x, z) => {
    const o = Math.max(Math.abs(x), Math.abs(z)); if (o > 506) return far(x, z);
    const h = read(E.fine, x, z) / 64 - 80 + read(E.detail, x, z) * 0.03;
    return o < 470 ? h : mix(h, far(x, z), smooth(470, 506, o));
  };
  /* where people have lived, ploughed and driven for three hundred years the small humps are gone: long easy slopes are left. 1 out in the wild, near nothing in the village */
  const wildness = (x, z) => 0.22 + 0.78 * smooth(95, 190, Math.hypot((x + 115) * 0.85, z + 285));
  const macro = (x, z) => {
    const out = Math.max(Math.abs(x), Math.abs(z)), k = smooth(440, 620, out);
    let h = real(x, z);
    /* the scan knows everything down to two metres; the rest is tussock and hollow. Out in the
       mountains it knows forty, and folds must fill the gap */
    h += (SK.fbm(x / 7.5, z / 7.5, 3, 14) - 0.5) * 0.5 * wildness(x, z);
    if (k > 0) h += ((SK.fbm(x / 60 + 4, z / 60, 4, 13) - 0.5) * 13) * k;
    return h;
  };
  /* the castle's hill: how much of it, and how far from the middle of the court */
  const cragShape = (x, z) => {
    const dx = (x - CRAG.x), dz = (z - CRAG.z), w = (SK.fbm(x / 13, z / 13, 3, 31) - 0.5);
    const l = Math.hypot(dx / CRAG.rx, dz / CRAG.rz) || 1e-3, d = (l - 1) * Math.hypot(dx, dz) / l;
    if (d > CRAG.skirt) return null;
    const t = clamp(1 - (d - w * 5) / CRAG.skirt, 0, 1);
    return { k: t * t * (1.9 - 0.9 * t), d };
  };

  const pondShore = (x, z) => {            /* metres outside the pond's shore (negative: in it) */
    const dx = (x - POND.x) / POND.rx, dz = (z - POND.z) / POND.rz, l = Math.hypot(dx, dz) || 1e-6;
    return (l - 1) * Math.min(POND.rx, POND.rz) * (1 + 0.25 * Math.abs(dx / l)) + (SK.noise2(x / 9, z / 9, 37) - 0.5) * 5;
  };
  const natural = (x, z) => {
    let h = macro(x, z);
    const c = cragShape(x, z);
    if (c && c.k > 0) h = mix(h, CRAG.top, c.k);
    /* no bank may stand in the water's way */
    rivers.nearest(x, z, (l, d, a) => { if (d < 9) h = mix(Math.min(h, valleyLevel(a, l) + 0.35 + Math.max(0, d - l.width / 2) * 0.55), h, smooth(l.n ? 2 : 4, l.n ? 5 : 9, d)); });
    /* the pond lies behind its dam */
    return h;
  };

  /* ---------- what people have done to it ---------- */
  const riverDist0 = (x, z) => { let q = 1e3; rivers.nearest(x, z, (l, d) => { q = Math.min(q, d); }); return q; };
  const roadLines = new Lines(14); let wooded = null;
  /* in a wood no cart road: there every way draws in to a footpath that winds about the trunks, the stones and the wet places */
  const inWood = (x, z) => { let k = 0; for (const w of LAYOUT.woods) { const q = Math.hypot((x - w.x) / w.rx, (z - w.z) / w.rz); if (q < 1.12) k = Math.max(k, smooth(1.12, 0.86, q)); } for (const c of LAYOUT.clearings) k *= smooth(c[2] * 0.7, c[2] * 1.1, Math.hypot(x - c[0], z - c[1])); return k; };
  const gridded = [];
  for (const r of LAYOUT.roads) {
    const pts = spline(r.points, 2);
    /* nobody ever ruled these ways with a line: out in the country they swing round a wet place, a
       tree long gone, a stone too big to shift, and dip and climb with every fold of the land */
    const free = pts.map(([x, z], i) => r.grade || Math.max(Math.abs(x), Math.abs(z)) > 630 ? 0 : smooth(210, 290, Math.hypot(x - WALK.x, z - WALK.z)) * smooth(24, 46, riverDist0(x, z)) * smooth(0, 14, Math.min(i, pts.length - 1 - i)));
    { const was = pts.map((p) => p.slice()); for (let i = 1; i + 1 < pts.length; i++) { if (!free[i]) continue; const dx = was[i + 1][0] - was[i - 1][0], dz = was[i + 1][1] - was[i - 1][1], l = Math.hypot(dx, dz) || 1, o = ((SK.noise2(i / 13, r.width * 11 + 3, 109) - 0.5) * 7 + (SK.noise2(i / 5.5, r.width * 5 + 9, 113) - 0.5) * 2.2 + inWood(was[i][0], was[i][1]) * ((SK.noise2(i / 8.5, r.width * 13 + 7, 121) - 0.5) * 17 + (SK.noise2(i / 3.4, r.width * 9 + 2, 123) - 0.5) * 3.6)) * free[i] * (r.width > 4 ? 0.7 : 1); pts[i][0] -= dz / l * o; pts[i][1] += dx / l * o; } }
    roadLines.add(r, pts);
    let hs = pts.map(([x, z]) => natural(x, z));
    const N = hs.length, win = r.kind === 'path' ? 3 : 5;
    if (r.grade) {
      /* a built climb: even steepness between its ends, kept to the hill where it is gentle */
      const a = hs[0], b = r.id === 'castle' || r.id === 'postern' ? CRAG.top + 0.1 : hs[N - 1];
      let from = 0; while (from < N - 1 && hs[from] < a + 3) from++;
      if (r.id === 'castle') {
        /* the castle's road was never dug: it goes over the ground as it lies, only eased where a loaded cart would not get up */
        const low = hs.map((_, i) => { let s = 0, n = 0; for (let k = -5; k <= 5; k++) { s += hs[clamp(i + k, 0, N - 1)]; n++; } return s / n; }), steepest = 0.40;
        low[0] = a; low[N - 1] = b;
        for (let pass = 0; pass < 400; pass++) for (let i = 0; i + 1 < N; i++) { const d = low[i + 1] - low[i], over = d > steepest ? d - steepest : d < -0.1 ? d + 0.1 : 0; if (!over) continue; if (i > 0) low[i] += over / 2; if (i + 1 < N - 1) low[i + 1] -= over / 2; }
        hs = low;
      } else
      hs = hs.map((h, i) => (i <= from ? h : mix(hs[from], b, (i - from) / (N - 1 - from))));
    }
    for (let pass = 0; pass < 3; pass++) hs = hs.map((_, i) => { let s = 0, n = 0; for (let k = -win; k <= win; k++) { const j = clamp(i + k, 0, N - 1); s += hs[j]; n++; } return s / n; });
    /* centuries of wheels: outside the village the old ways have worn down into the land */
    if (!r.grade && r.kind !== 'path') hs = hs.map((h, i) => { const [x, z] = pts[i], w = riverDist0(x, z); return h - (1.5 - 1.0 * inWood(x, z)) * smooth(0.45, 0.72, SK.noise2(i / 34, r.width * 7, 107)) * smooth(230, 300, Math.hypot(x - WALK.x, z - WALK.z)) * smooth(18, 40, w); });
    if (!r.grade) hs = hs.map((h, i) => h + free[i] * ((SK.noise2(i / 7.5, r.width * 3 + 1, 117) - 0.5) * 0.95 + (SK.noise2(i / 3.2, r.width * 3 + 5, 119) - 0.5) * 0.32));
    r.h = hs;
    gridded.push(r);
  }
  const roadHeight = (r, along) => { const f = clamp(along / 2, 0, r.h.length - 1.001); let i = Math.floor(f); while (i > 0 && r.len[i] > along) i--; while (i + 2 < r.len.length && r.len[i + 1] < along) i++; const t = clamp((along - r.len[i]) / (r.len[i + 1] - r.len[i] || 1), 0, 1); return mix(r.h[i], r.h[i + 1], t); };
  SK.roadHeight = roadHeight;
  /* No way is the same for long. Every dozen steps it is another: here the ground holds water and cattle have churned it, there the wheels have bared a rib of stone,
     there it is so dry and little used that grass stands in the middle. One answer for the ground, its picture, its grass and the stones lying on it */
  SK.wayKind = (r, a) => { const id = r.width * 7.3 + r.id.length * 3.1, n = (s, l) => SK.noise2(a / l + id * 3.7, id + s * 11.3, 940 + s), wet = 0.95 * smooth(0.46, 0.68, n(1, 11)), stony = 0.75 * smooth(0.56, 0.80, n(2, 10)) * (1 - 0.8 * wet); return { wet, stony, green: smooth(0.46, 0.6, n(3, 12)) * (1 - 0.7 * wet) }; };
  /* where one way runs out into another they meet on one level: the lesser gives way, a cart's length or ten back along it */
  gridded.forEach((r, n) => { for (const last of [false, true]) { const N = r.h.length, [x, z] = r.pts[last ? N - 1 : 0]; let hit = null; for (let m = 0; m < n && !hit; m++) { const o = gridded[m]; let d0 = 6; for (let i = 0; i < o.pts.length; i++) { const d = Math.hypot(o.pts[i][0] - x, o.pts[i][1] - z); if (d < d0) { d0 = d; hit = { h: roadHeight(o, o.len[i]) }; } } } if (!hit) continue; const dh = hit.h - r.h[last ? N - 1 : 0]; r.h = r.h.map((h, i) => h + dh * (1 - smooth(0, Math.min(11, N - 1), last ? N - 1 - i : i))); } });

  const plotDistance = (p, x, z) => {
    const dx = x - p.x, dz = z - p.z, cs = Math.cos(p.front), sn = Math.sin(p.front);
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    return { d: Math.hypot(Math.max(Math.abs(lx) - p.w / 2, 0), Math.max(Math.abs(lz) - p.d / 2, 0)), lx, lz };
  };
  SK.plotDistance = plotDistance;
  SK.plotPoint = (p, lx, lz) => { const cs = Math.cos(p.front), sn = Math.sin(p.front); return [p.x + lx * cs + lz * sn, p.z - lx * sn + lz * cs]; };

  const roadDist = (x, z) => {
    let best = { d: 1e3, width: 0, along: 0, id: '', tx: 1, tz: 0, kind: '', line: null };
    roadLines.nearest(x, z, (r, d, a, tx, tz, side) => { if (r.quiet && LAYOUT.hush) return; if (d - r.width / 2 < best.d - best.width / 2) best = { d, width: r.width, along: a, id: r.id, tx, tz, side, kind: r.kind, line: r }; });
    if (best.line && best.line.id !== 'castle' && best.width > 1 && best.d < 14) { const k = Math.max(inWood(x, z), wooded ? wooded(x, z).k : 0); if (k > 0) best.width = mix(best.width, Math.min(best.width, 1.15 * (0.82 + 0.4 * SK.noise2(best.along / 9, best.line.width * 3, 127))), k); }
    return best;
  };
  const riverDist = (x, z) => { let out = { d: 1e3, along: 0, tx: 1, tz: 0, half: 0, level: -999, line: null }; rivers.nearest(x, z, (l, d, a, tx, tz, side) => { const half = riverWidth(a, l) / 2; if (out.line && d - half >= out.d - out.half) return; out = { d, along: a, tx, tz, half, side, level: riverLevel(a, l), line: l }; }); return out; };

  /* ---------- the village: every household a toft, measured out along the way ----------
     A toft is a long plot with its short side to the street, and everything on it has its place
     for a reason:
       - the house stands gable-end to the street on one side, its door on the yard: from the door
         one sees the gate, the well-trodden yard and the barn at once;
       - the byre or the granary faces it across the yard, away from the hearth and its sparks;
       - the barn closes the yard at the back, so that a loaded wain drives in from the street,
         unloads, and the sheaves are nearest to the field they came from;
       - the kitchen garden lies in front, under the eyes of the house, fenced from the hens;
       - behind the barn the orchard with the hay and the hives, then a gate, and then the
         household's own strips of ploughland running out to the common.
     In the toft's own metres: s along the street, t away from it. m = +1 the house on the right. */
  LAYOUT.farms = []; LAYOUT.walls = []; LAYOUT.gardensOf = []; LAYOUT.tofts = []; LAYOUT.trees = [];
  const fr = SK.rng(1403);
  const HOUSES = SK.HOUSES = {
    cot1: { L: 7.0, D: 5.2 }, cot1b: { L: 7.0, D: 5.2 }, cot2b: { L: 7.8, D: 5.6 }, cot3: { L: 6.4, D: 5.4 }, cot3b: { L: 6.4, D: 5.4 },
    log1b: { L: 10.6, D: 6.2 }, log2: { L: 11.6, D: 6.4 }, log3: { L: 9.2, D: 5.8 }, log3b: { L: 9.2, D: 5.8 }, log3c: { L: 9.2, D: 5.8 }, tim1: { L: 12.2, D: 7.2 }, tim2: { L: 11.4, D: 7.6 }, tall: { L: 12.2, D: 7.2 },
    pla1: { L: 12.8, D: 6.6 }, pla1b: { L: 12.8, D: 6.6 }, pla2: { L: 9.8, D: 6.6 }, long2: { L: 18.6, D: 6.8 },
    barn1: { L: 13.6, D: 7.4 }, barn2: { L: 10.4, D: 6.6 }, barn2b: { L: 10.4, D: 6.6 }, barn3: { L: 8.6, D: 6.0 }, barn3b: { L: 8.6, D: 6.0 }, hay: { L: 6.0, D: 4.8 }, gran: { L: 4.6, D: 4.2 },
    shed1: { L: 4.4, D: 3.2 }, shed2: { L: 6.2, D: 3.4 }, coop: { L: 2.2, D: 1.7 },
  };
  /* where a way meets water: bridges for carts, planks for feet */
  LAYOUT.crossings = [];
  for (const r of LAYOUT.roads) { let inside = null; for (let i = 0; i < r.pts.length; i++) { const [x, z] = r.pts[i], w = riverDist(x, z), hit = w.line && w.d < w.half + 0.3 && Math.max(Math.abs(x), Math.abs(z)) < HALF; if (hit && (!inside || w.d < inside.d)) inside = { d: w.d, x, z, along: r.len[i], road: r, w }; if (!hit && inside) { LAYOUT.crossings.push(inside); inside = null; } } }
  /* the brook crossing in the wood: a great beech came down there once, so the sun gets in over the water. Towards the
     sun a lane stays open through the crowns, and round the bridge nothing grows higher than a fern */
  { const c = LAYOUT.crossings.find((q) => q.road.id === 'brook'); LAYOUT.glade = c ? { x: c.x, z: c.z, sun: [-0.88, 0.48] } : null; }
  LAYOUT.inGlade = (x, z) => { const g = LAYOUT.glade; if (!g) return false; const dx = x - g.x, dz = z - g.z; if (Math.abs(dx) > 48 || Math.abs(dz) > 48) return false; const u = dx * g.sun[0] + dz * g.sun[1], v = dx * g.sun[1] - dz * g.sun[0]; return Math.hypot(dx, dz) < 7.5 || (u > 0 && u < 40 && Math.abs(v) < 3.4 + u * 0.05); };
  { const c = LAYOUT.crossings.find((q) => q.road.id === 'high' && q.w.line.n === 0); if (c) { LAYOUT.bridge.x = c.x; LAYOUT.bridge.z = c.z; LAYOUT.bridge.along = c.along; LAYOUT.bridge.y = SK.roadHeight(c.road, c.along); } }

  const E_ = PI / 2, wall = (kind, a, b, o) => LAYOUT.walls.push(Object.assign({ kind, a, b }, o));
  const streetPoint = (id, near, side) => { const w = LAYOUT.roads.find((r) => r.id === id); let best = null; for (let a = 0; a < w.len[w.len.length - 1]; a += 0.5) { const q = at(w, a), d = Math.hypot(q.x - near[0], q.z - near[1]); if (!best || d < best.d) best = { d, q }; } const q = best.q, nx = -q.tz * side, nz = q.tx * side, off = w.width / 2 + 1.7; return { x: q.x + nx * off, z: q.z + nz * off, front: Math.atan2(-nx, -nz) }; };
  const toft = (o) => {
    const n = LAYOUT.farms.length, F = streetPoint(o.road, o.near, o.rs), W = o.W, m = o.m, f0 = F.front, H = HOUSES[o.house], own = [], slots = [], seed = 100 + n * 7;
    /* to the world */
    const cs = Math.cos(f0), sn = Math.sin(f0), P = (s, t) => [F.x + s * cs - t * sn, F.z - s * sn - t * cs];
    const put = (type, s, t, front, extra) => { const M = HOUSES[type], [x, z] = P(s, t), p = Object.assign({ id: 'farm-' + n + '-' + type, type, x, z, w: M.L, d: M.D, front, seed: seed + plots.length, farm: n, flip: 1, flat: 3.2 }, extra); plots.push(p); own.push(p); return p; };
    const slot = (name, s, t, yaw, r, q) => { const [x, z] = P(s, t); slots.push(Object.assign({ name, x, z, yaw: f0 + (yaw || 0), r }, q)); };
    const edge = W / 2, in_ = 1.5;
    /* the house */
    const hs = m * (edge - in_ - H.D / 2), hd = H.L, house = put(o.house, hs, 2.4 + hd / 2, f0 - m * E_, { main: true }), hIn = m * (edge - in_ - H.D), yardEnd = o.D;
    let barn = null, shed = null;
    if (o.barn) { const B = HOUSES[o.barn]; barn = put(o.barn, -m * (edge - 1.4 - B.L / 2), o.D - 1.2 - B.D / 2, f0); }
    const gW = 6.2, gD = o.gran || o.shed ? 7.4 : 9.5;                 /* the garden before the byre */
    let t0 = 1.0 + gD + 1.6;
    if (o.gran) { const B = HOUSES.gran; put('gran', -m * (edge - 1.2 - B.D / 2), t0 + B.L / 2, f0 + m * E_); t0 += B.L + 2.2; }
    if (o.shed) { const B = HOUSES[o.shed]; shed = put(o.shed, -m * (edge - 1.2 - B.D / 2), t0 + B.L / 2, f0 + m * E_); t0 += B.L + 1.5; }
    if (o.coop) put('coop', m * (edge - 2.3), 2.4 + hd + 3.4, f0 - m * E_);
    /* the garden: beds inside a fence of its own */
    const garden = (s, t, w, d, crop, kind) => { const [x, z] = P(s, t); LAYOUT.gardensOf.push({ x, z, w, d, yaw: f0, crop, farm: n }); LAYOUT.fields.push({ kind: 'cabbage', crop, x, z, w: w - 1.3, d: d - 1.3, yaw: f0 }); const c = [[s - w / 2, t - d / 2], [s + w / 2, t - d / 2], [s + w / 2, t + d / 2], [s - w / 2, t + d / 2]]; return c; };
    const gs = -m * (edge - 0.25 - gW / 2), g = garden(gs, 0.2 + gD / 2, gW, gD, o.crop || 'cabbage', o.fence);
    const L_ = (a, b, kind, q) => wall(kind || o.fence, P(...a), P(...b), Object.assign({ farm: n }, q));
    const gi = -m * (edge - 0.25 - gW);            /* the garden's inner side */
    /* it opens on the yard through a wicket */
    L_([gi, 0.2], [gi, 0.2 + gD * 0.38]); L_([gi, 0.2 + gD * 0.38 + 1.1], [gi, 0.2 + gD]); L_([gi, 0.2 + gD], [-m * (edge - 0.25), 0.2 + gD]);
    /* the front: garden fence, gate, house */
    L_([-m * (edge - 0.25), 0.2], [gi, 0.2], o.front || o.fence);
    /* no way round the gate: from it the fence goes on before the gable to the boundary, or it turns back to the corner of the
       house and a short piece shuts the strip on the house's far side */
    { const a = gi, b = hIn, shared = m > 0 ? o.noRight : o.noLeft, lim = m * (edge - 0.05) + (shared ? m * (o.reach || 0.3) : 0);
      if (o.gate && Math.abs(b - a) > 2.2) L_([a, 0.2], [b, 0.2], o.gate, { gate: true, style: o.style || 0, wide: true });
      if (o.turn) { L_([b, 0.2], [b, 2.34], o.gate); L_([m * (edge - in_), 2.65], [lim, 2.65], o.fence); } else L_([b, 0.2], [lim, 0.2], o.strip || o.front || o.fence); }
    /* the sides: shared with a neighbour, so only one of the two puts up the fence */
    const back = o.D + (o.orchard || 0);
    if (!o.noLeft) L_([-edge + 0.05, 0.2 + (m > 0 ? gD + 0.1 : 0)], [-edge + 0.05, back], o.bound || 'rail', { low: true });
    if (!o.noRight) L_([edge - 0.05, 0.2 + (m < 0 ? gD + 0.1 : 0)], [edge - 0.05, back], o.bound || 'rail', { low: true });
    if (!o.noLeft && m > 0) L_([-edge + 0.05, 0.2], [-edge + 0.05, gD + 0.3]);
    if (!o.noRight && m < 0) L_([edge - 0.05, 0.2], [edge - 0.05, gD + 0.3]);
    /* between barn and boundary: the way through to the orchard */
    if (barn) { const b = -m * (edge - 1.4 - HOUSES[o.barn].L) + m * 0.3, t = o.D - 1.2 - HOUSES[o.barn].D / 2; if (Math.abs(m * (edge - 0.05) - b) > 2.2) L_([b, t], [m * (edge - 0.05), t], 'rail', { gate: true }); }
    /* a cottage has no orchard: its yard is shut behind, with a hurdle to the fields */
    if (!o.orchard) L_([-edge + 0.05, back], [edge - 0.05, back], o.fence, { gate: true });
    /* the orchard: fruit trees in rows, hay, hives on the sunny side, linen to dry */
    if (o.orchard) {
      const mid = o.D + o.orchard / 2, gap = 1.96, L1 = [-edge + 0.05, back], L2 = [edge - 0.05, back], gx = m * (edge - 4);
      L_(L1, [gx - gap / 2, back], 'rail'); L_([gx + gap / 2, back], L2, 'rail'); L_([gx - gap / 2, back], [gx + gap / 2, back], 'rail', { gate: true });
      if (o.D > 33 && (m > 0 ? o.noRight : o.noLeft)) L_([m * (edge - 0.05), back], [m * (edge - 0.05), back - 2.1], 'rail');   /* down to the neighbour's corner */
      const rows = Math.max(1, Math.floor((o.orchard - 3.5) / 4.6)), cols = Math.floor((W - 5) / 4.9);
      for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) { if ((i + 0.5) / cols * W - edge > (m > 0 ? edge - 6 : 1e9) || (m < 0 && (i + 0.5) / cols * W - edge < -edge + 6)) continue; const [x, z] = P(-edge + 2.6 + i * 4.9 + (fr() - 0.5) * 0.9, o.D + 2.7 + k * 4.6 + (fr() - 0.5) * 0.8); LAYOUT.trees.push({ kind: ['apple_a', 'apple_b'][Math.floor(fr() * 2)], x, z, s: 0.9 + fr() * 0.15 }); }
      if (o.orchard > 6) slot(o.hay || 'haystack0', m * (edge - 3.2), mid + 1.5, fr() * 6, 1.7); if (o.hives && o.orchard > 6) slot('hives', -m * (edge - 2.6), o.D + o.orchard - 2.0, PI, 1.2, { up: true });
    }
    /* the yard's own things, each by the work it belongs to */
    const hEnd = 2.4 + hd, ym = (gi + hIn) / 2;
    slot('chopping', hIn - m * 1.6, hEnd + 0.2, 0.6, 0.8); slot('woodpile', m * (edge - 2.6), hEnd + 0.9, 0, 0.8, { up: true });
    if (shed) { const st = 1.0 + gD + 1.6 + (o.gran ? HOUSES.gran.L + 2.2 : 0); slot('trough', -m * (edge - 1.2 - HOUSES[o.shed].D - 1.9), st + 2.2, E_, 0.9); if (o.gran && barn) slot('dung', m * (edge - 2.1), o.D - 8.4, 1, 1.3); else slot('dung', -m * (edge - 1.2 - HOUSES[o.shed].D - 0.9), st + HOUSES[o.shed].L + 1.3, 1, 1.3); }
    slot('barrow', gi + m * 1.2, gD + 1.2, 0.5 * m, 0.7);
    if (o.cart) slot(o.cart, ym + (barn ? m * 0.6 : 0), Math.max(hEnd + 2.5, (barn ? o.D - 1.2 - HOUSES[o.barn].D : o.D) - 4.6), 0.25 * m, 1.8);
    for (const e of o.extra || []) slot(...e.map((v, i) => (i === 1 ? v * m : v)));
    if (o.washing && !barn) slot('washing' + (n % 3 || ''), hIn - m * 2.3, hEnd + 4.6, 0.1, 1.6, { up: true, soft: true });
    /* trodden ground: gate, yard, barn floor, and the line people take from door to street */
    for (let t = 0.2; t < yardEnd - 2; t += 2.1) LAYOUT.yards.push([...P(mix(ym, hIn - m * 2.2, 0.35 + 0.3 * Math.sin(t)), t), Math.min(3.4, Math.abs(gi - hIn) / 2 + 0.3) * (t > gD + 2 ? 1.25 : 0.95), 0.86]);
    const yard = P(ym, (gD + yardEnd) / 2);
    /* the beaten way itself: in from the street through the gate, across the yard to the barn. A foot wide in the gate, broader where carts turn; it never grows over */
    { const pts = [[ym, -2.2], [ym, 0.2], [ym + m * 0.5, gD * 0.55], [mix(ym, hIn, 0.3), (gD + yardEnd) / 2], [ym - m * 0.3, yardEnd - 1.5]]; let s = 0; for (let i = 1; i < pts.length; i++) { const [a, c] = [pts[i - 1], pts[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1]); for (let t = 0; t <= l; t += 0.45, s += 0.45) { const u = mix(a[0], c[0], t / l) + Math.sin(s * 0.7 + n) * 0.25, v = mix(a[1], c[1], t / l); LAYOUT.yards.push([...P(u, v), i < 2 ? 0.75 : 1.05, 0.95, 1]); } } }
    LAYOUT.tofts.push({ x: P(0, back / 2)[0], z: P(0, back / 2)[1], w: W, d: back, front: f0, n });
    LAYOUT.farms.push({ house, barn, own, flip: m, rich: o.gran ? 1 : 0.4, yard, yaw: house.front, seed, big: barn ? 2 : 1, slots, toft: o });
    /* its ploughland: two strips as broad as the toft, parted by a balk */
    if (o.field) { const t1 = back + 3, n_ = o.field.length; o.field.forEach(([kind, len, crop], i) => { const w = (W - 1.4) / n_ - 1.1, s = -edge + 0.7 + (i + 0.5) * (W - 1.4) / n_, [x, z] = P(s, t1 + len / 2); LAYOUT.fields.push({ kind, crop, x, z, w, d: len, yaw: f0, strip: true, hedge: 0 }); }); }
    return { P, n, F };
  };
  const FARM = { W: 22, D: 33, orchard: 13, fence: 'wattle', front: 'picket', bound: 'wattle', gate: 'plank', m: 1 };
  /* along the high road, from the green down to the bridge: the old full farms, sunny side first */
  toft({ ...FARM, road: 'high', near: [-88.6, -279], rs: 1, D: 35, house: 'pla1', barn: 'barn1', gran: true, shed: 'shed2', coop: true, crop: 'beans', cart: 'haywain', washing: true, hives: true, noRight: true, field: [['wheat', 42], ['plough', 40]] });
  toft({ ...FARM, road: 'high', near: [-66.8, -276], rs: 1, house: 'log3', barn: 'barn3', shed: 'shed2', crop: 'cabbage', front: 'wattle', gate: 'wattle', style: 3, cart: 'cart', extra: [['grind', -1.5, 17, 0, 0.6]], noRight: true, field: [['stubble', 44], ['wheat', 46]] });
  toft({ ...FARM, road: 'high', near: [-45, -273], rs: 1, style: 1, turn: true, house: 'tim1', barn: 'barn2', gran: true, shed: 'shed1', coop: true, crop: 'herbs', hives: true, cart: 'haywain', field: [['flax', 34], ['beans', 32]] });
  toft({ ...FARM, road: 'high', near: [-72, -276], rs: -1, m: -1, style: 3, gate: 'picket', strip: 'wattle', house: 'log2', barn: 'barn2b', gran: true, shed: 'shed2', crop: 'roots', bound: 'picket', cart: 'haywainfull', washing: true, noLeft: true, field: [['wheat', 34], ['cabbage', 30, 'cabbage']] });
  toft({ ...FARM, road: 'high', near: [-50.2, -273], rs: -1, m: -1, style: 2, turn: true, house: 'pla1b', barn: 'barn3b', shed: 'shed1', coop: true, crop: 'flowers', bound: 'picket', cart: 'cart', hives: true, field: [['plough', 30], ['stubble', 30]] });
  /* the valley way: the reeve's house stands highest, under the castle, and is the only one with a gallery */
  toft({ ...FARM, road: 'valley', near: [-134.2, -328], rs: -1, D: 35, orchard: 3, gate: 'stone', turn: true, house: 'tall', barn: 'barn1', gran: true, shed: 'shed2', crop: 'herbs', fence: 'picket', bound: 'stone', cart: 'covered', hives: true, extra: [['dovecote', 1.5, 16.5, 0, 1.0, { up: true }]] });
  toft({ ...FARM, road: 'valley', near: [-139.5, -349.4], rs: -1, orchard: 11, gate: 'picket', style: 2, strip: 'wattle', house: 'log3b', barn: 'barn3', shed: 'shed1', coop: true, crop: 'beans', cart: 'cart', washing: true });
  toft({ ...FARM, road: 'valley', near: [-135.6, -333.5], rs: 1, m: -1, orchard: 10, style: 1, gate: 'wattle', strip: 'picket', reach: 1.25, house: 'log1b', barn: 'barn2', shed: 'shed2', crop: 'cabbage', cart: 'cart', noLeft: true });
  toft({ ...FARM, road: 'valley', near: [-141.4, -356.4], rs: 1, m: -1, D: 28, orchard: 10, house: 'cot2b', shed: 'shed2', coop: true, crop: 'roots', gate: 'picket', washing: true, hay: 'haystack1' });
  /* the lane to the ford: the longhouse with the byre under its own roof, and the cottagers */
  toft({ ...FARM, road: 'lane', near: [-139, -186], rs: 1, W: 24, D: 36, style: 1, gate: 'stone', strip: 'stone', house: 'long2', barn: 'barn2', coop: true, crop: 'beans', bound: 'stone', cart: 'haywain', hives: true });
  toft({ ...FARM, road: 'lane', near: [-131, -233], rs: -1, m: -1, D: 28, orchard: 7, house: 'log3c', barn: 'barn3', crop: 'cabbage', cart: 'cart', style: 3, gate: 'plank', strip: 'wattle' });
  toft({ ...FARM, road: 'lane', near: [-136, -211], rs: -1, m: -1, W: 20, D: 26, orchard: 10, house: 'cot1b', shed: 'shed1', coop: true, crop: 'herbs', gate: 'wattle', style: 3, strip: 'wattle', noLeft: true, reach: 1.55, washing: true, hay: 'haystack1' });
  for (const [x, house, crop, o] of [[-182, 'cot3', 'roots', { front: 'wattle', gate: 'wattle' }], [-198.5, 'cot1', 'beans', { turn: true }]]) toft({ ...FARM, road: 'fieldway', near: [x, -221], rs: -1, W: 16.5, D: 17, orchard: 0, house, crop, gate: 'picket', fence: 'wattle', extra: [['hives', 5.5, 13, 0, 1.1, { up: true }]], ...o });

  /* ---------- the houses that belong to everyone ---------- */
  const solo = (id, type, x, z, front, o) => { const M = HOUSES[type] || { L: 8, D: 6 }, p = Object.assign({ id, type, x, z, w: M.L, d: M.D, front, seed: 40 + plots.length, flip: 1, flat: 3.6, main: true }, o); plots.push(p); return p; };
  const lot = (own, yard, slots) => LAYOUT.farms.push({ house: own[0], barn: null, own, flip: 1, rich: 0.5, yard, yaw: own[0].front, seed: 100 + LAYOUT.farms.length * 7, big: 0, slots, toft: {} });
  const path = (pts, r) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= l; t += 1.5) LAYOUT.yards.push([mix(a[0], b[0], t / l), mix(a[1], b[1], t / l), r || 1.2, 0.8]); } };
  /* the tavern on the green: guests come in from the road, horses go to the stable behind */
  { const a = solo('tavern', 'tim2', -107, -266.5, PI), b = solo('tavern-stable', 'innwing', -93.9, -262.6, -E_, { w: 17.2, d: 5.4 }), c = solo('tavern-store', 'gran', -110.5, -250, PI); lot([a, b, c], [-102, -257], [{ name: 'covered', x: -104.6, z: -256.6, yaw: 1.35, r: 1.8 }, { name: 'trough', x: -97.6, z: -256.6, yaw: E_ + 0.05, r: 0.9 }, { name: 'barrel', x: -95.9, z: -272.3, yaw: 1, r: 0.36, up: true }, { name: 'barrel', x: -95.1, z: -272.5, yaw: 2, r: 0.36, up: true }, { name: 'barrel', x: -107.4, z: -253.5, yaw: 2, r: 0.36, up: true }]); for (let t = 0; t < 5; t++) LAYOUT.yards.push([-101 + (t % 2), -273 + t * 4.4, 3.2, 0.85]); LAYOUT.yards.push([-108, -272.5, 2.6, 0.8]); LAYOUT.yards.push([-105.8, -261, 3.6, 1], [-110.2, -258, 3.0, 1], [-103.5, -252.5, 3.4, 0.9], [-93.9, -273.2, 3.0, 0.8], [-98.9, -268, 3.0, 0.9]);
    wall('plank', [-89.6, -262], [-89.6, -246.6]); wall('plank', [-89.6, -246.6], [-114.5, -246.6]); wall('plank', [-114.5, -246.6], [-114.5, -262.4]); wall('plank', [-91.2, -262], [-89.6, -262]);
    /* a way in for wagons between the house and the fence, and the corner behind the kitchen shut */
    wall('plank', [-114.5, -262.5], [-112.75, -262.9]);
    /* before the house a plain fence of poles along the road (owner, 16 December), open where the guests walk in and where the wagons turn off to the gateway; nothing is let grow up in it */
    { const bare = { bare: true }; wall('rail', [-89.7, -276.9], [-96.2, -277.8], bare); wall('rail', [-101.6, -278.6], [-105.4, -279.1], bare); wall('rail', [-109.6, -279.6], [-119.6, -280.4], bare); wall('rail', [-119.6, -280.4], [-119.4, -268.4], bare); wall('rail', [-89.7, -276.9], [-89.6, -272.6], bare); }
    /* and the ground between them as guests, horses and wagons leave it: from the road to the door, to the gateway, along the porch to the stair, round the tables, through to the kitchen, the well, the store and the privy.
       The broad court is trodden thin, the ways in it are bare; grass stays only at the foot of the fence and in the dead corners. [points, half the width, how bare, a way] */
    { let s_ = 0; const worn = (pts, r, k, way) => { for (let i = 1; i < pts.length; i++) { const [a, c] = [pts[i - 1], pts[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1]), st = way ? 0.45 : 1.3; for (let t = 0; t <= l; t += st, s_ += st) { const nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l, w = Math.sin(s_ * 0.7) * 0.18 + Math.sin(s_ * 0.23 + 1) * 0.22; LAYOUT.yards.push([mix(a[0], c[0], t / l) + nx * w, mix(a[1], c[1], t / l) + nz * w, r * (1 + 0.16 * Math.sin(s_ * 0.41)), k, way ? 1 : 0]); } } };
      worn([[-112.5, -275.8], [-107.5, -276.2], [-102.5, -275.2], [-97.5, -275.2], [-93.6, -274.2]], 3.3, 0.93); worn([[-107.5, -279.4], [-107.4, -274]], 2.4, 0.95); worn([[-98.9, -279.2], [-98.9, -271], [-98.9, -262], [-99.4, -256]], 2.7, 0.96); worn([[-103.5, -255.5], [-108.5, -255]], 2.3, 0.92);
      worn([[-107.6, -281], [-107.4, -276.4], [-107, -271.6]], 1.15, 0.97, 1); worn([[-107.2, -274.2], [-111.6, -273.6], [-115.4, -272.6]], 0.8, 0.95, 1); worn([[-107.2, -274.4], [-103.2, -273.4], [-99.4, -270.4]], 0.9, 0.96, 1); worn([[-98.2, -280.6], [-98.4, -275], [-98.5, -266], [-98.8, -257.6]], 0.75, 0.97, 1); worn([[-99.9, -280.8], [-99.8, -275], [-99.7, -266], [-99.9, -258]], 0.75, 0.97, 1);
      worn([[-99.4, -275.6], [-95.4, -275.6], [-92.6, -276]], 0.8, 0.95, 1); worn([[-99.6, -257.6], [-103.5, -257.4], [-107.5, -255.6], [-110.4, -253.6]], 0.85, 0.96, 1); worn([[-99.4, -257], [-100.4, -252.6]], 0.8, 0.95, 1); worn([[-99, -256.6], [-95, -253.4], [-91.4, -252.4]], 0.65, 0.95, 1); } }
  /* the reeve: across the road from the tavern, behind the stalls; his yard opens on the valley way with a gate wide enough for a cart. Stable, sweep well, hitching rail, and the powder far from every fire */
  { const a = solo('rychtar', 'rych', -113.5, -306, 0, { w: 22, d: 9.5 }), b = solo('rychtar-stable', 'reevestable', -101.8, -316.2, -E_, { w: 9.6, d: 5.2 }), c = solo('rychtar-guard', 'guardhouse', -117.2, -321.0, 0, { w: 7.8, d: 4.6 }); lot([a, b, c], [-111, -315], [{ name: 'trough', x: -106.6, z: -315.8, yaw: E_ + 0.05, r: 0.9 }, { name: 'woodpile', x: -108.7, z: -310.95, yaw: 0, r: 0.9, up: true }, { name: 'barrel', x: -111.6, z: -310.8, yaw: 1, r: 0.36, up: true }, { name: 'barrel', x: -111.0, z: -310.9, yaw: 2, r: 0.36, up: true }, { name: 'cart', x: -104.6, z: -323.0, yaw: 0.06, r: 1.8 }]);
    LAYOUT.reeve = [['reevestable', -101.8, -316.2, -E_], ['guardhouse', -117.2, -321.0, 0], ['reevegate', -124.3, -317.2, E_], ['sweepwell', -109.8, -319.0, 2.2, 1.5, 1.5], ['powderhut', -108.6, -323.4, 0, 2.4, 2.2], ['hitch', -105.8, -311.4, 0.06, 4, 0.3], ['pell', -114.6, -315.2, 0.5, 0.3, 0.3], ['butt', -101.2, -323.1, -0.75, 1.2, 0.5]];
    wall('plank', [-121.25, -313.0], [-123.6, -314.7]); wall('plank', [-124.0, -319.8], [-123.2, -324.6]); wall('plank', [-123.2, -324.6], [-98.8, -325.0]); wall('plank', [-98.8, -325.0], [-98.8, -321.2]); wall('plank', [-98.8, -311.2], [-101.2, -306.2]);
    path([[-112.6, -295.5], [-113.4, -298.6]], 0.9); for (const [x, z] of [[-116.6, -301.2], [-115.2, -301.2], [-112, -301.2], [-110.4, -301.2], [-108.8, -301.2], [-107.2, -301.2], [-119.4, -300.2], [-113.5, -299.6]]) LAYOUT.yards.push([x, z, 1.0, 1]); LAYOUT.paved = [[-118.4, -299.2, 7.2, 5.6], [-111.6, -300.4, 8.6, 3.6]] /* middle and size: here the ground is left flat (21b) */; LAYOUT.nopath = [[-122.3, -308, 4.6, 17]] /* nobody squeezes along the gable of the reeve's house: the valley way goes by a few steps farther on */; LAYOUT.reeveBeds = [[-117.4, -297.2, -115.7, -298.2, 10], [-111.3, -299.3, -106.4, -299.5, 20], [-121.6, -297.4, -118.0, -297.5, 11]]; for (const [kind, x, z, s] of [['rose', -121.9, -298.3, 0.8], ['rose_b', -104.0, -298.6, 0.85], ['elder_b', -122.9, -303.6, 0.8], ['rose_c', -122.2, -306.6, 0.8], ['hazel_c', -123.2, -310.0, 0.75], ['rose', -106.0, -298.4, 0.7], ['rose_b', -100.1, -300.6, 0.8], ['elder', -99.6, -304.4, 0.7]]) LAYOUT.trees.push({ kind, x, z, s, gap: 0.6 }); path([[-130, -314.4], [-127.4, -316.6], [-124.3, -317.2], [-117, -316.3], [-107.5, -316.2]], 2.0); path([[-114.4, -311], [-113.5, -315]], 1.1); path([[-115.4, -316.2], [-116.0, -318.6]], 1.1); for (const [x, z, r] of [[-112, -315, 5.8], [-107, -316, 4.2], [-118, -314, 4.4], [-113, -319, 4.2], [-118, -317, 3.8], [-121.5, -317.0, 3.4], [-112, -312, 3.6], [-106.5, -312, 3.2], [-107, -320.5, 3.8], [-110.5, -313.2, 3.6], [-115, -311.8, 3.2], [-119.5, -311.6, 3.6]]) LAYOUT.yards.push([x, z, r, 1]); }
  /* the granary of the parish, by the castle road, where every cart can come to the door */
  { const a = solo('sypka', 'sypka', -140.5, -279.2, PI, { w: 8.2, d: 5.8 }); lot([a], [-140.5, -284], [{ name: 'barrow', x: -135.6, z: -283.8, yaw: 0.8, r: 0.8 }]); path([[-141, -290], [-140.6, -283.4]], 1.7); }
  /* the old adit in the slope under the castle; y is set when the land is known */
  LAYOUT.adit = { x: -156, z: -406, yaw: -1.88 + PI, y: 39.72 }; path([[-143.4, -409], [-149, -407.8], [-152.2, -407.2]], 1.5); LAYOUT.yards.push([-149.5, -407.8, 4.2, 0.85]); { const a = LAYOUT.adit, c = Math.cos(a.yaw), e = Math.sin(a.yaw); /* the cut before the mouth: bare, and no stone or bush is put in it */ LAYOUT.aditCut = (x, z, m) => { const dx = x - a.x, dz = z - a.z, u = dx * c - dz * e, v = dx * e + dz * c; return Math.abs(u) < 1.7 + (m || 0) && v > -0.6 && v < 7.5; }; for (let v = 0.4; v < 7; v += 1.1) LAYOUT.yards.push([a.x + v * e, a.z + v * c, 1.9, 1]); }
  /* the parson: halfway between the castle and the green, his garden running down to the church wall */
  { const a = solo('parsonage', 'pla2', -158, -283.2, -0.16 + PI); lot([a], [-150, -280], [{ name: 'hives', x: -166.8, z: -275.5, yaw: 0.2, r: 1.2, up: true }, { name: 'woodpile', x: -151.5, z: -279, yaw: E_, r: 0.8, up: true }]); const c = { x: -158, z: -273.8, w: 12.5, d: 7, yaw: -0.16, crop: 'flowers', farm: -1 }; LAYOUT.gardensOf.push(c); LAYOUT.fields.push({ kind: 'cabbage', crop: 'flowers', x: c.x, z: c.z, w: c.w - 1.3, d: c.d - 1.3, yaw: c.yaw }); const k = (u, v) => SK.plotPoint({ x: c.x, z: c.z, front: c.yaw }, u * 6.25, v * 3.5); wall('picket', k(-1, -1), k(-1, 1)); wall('picket', k(-1, 1), k(1, 1)); wall('picket', k(1, 1), k(1, -1)); wall('picket', k(-1, -1), k(0.1, -1)); wall('picket', k(0.3, -1), k(1, -1)); path([[-157.5, -287.4], [-156.8, -290]], 1.3); for (const [x, z, n] of [[-148.5, -271.5, 'apple_b'], [-168.5, -280, 'apple_a']]) LAYOUT.trees.push({ kind: n, x, z, s: 1 }); }
  /* the smith works by the ford: water at hand, and no thatch downwind of his sparks */
  { const a = solo('smithy', 'log3', -128.4, -184, -E_), b = solo('forge', 'smithyshop', -127.0, -172.4, -E_, { w: 9.8, d: 5.8 }), c = solo('smith-coal', 'shed1', -117.5, -178.5, -E_); lot([a, b, c], [-122.5, -178], [{ name: 'grind', x: -131.8, z: -176.6, yaw: 0.4, r: 0.6 }, { name: 'wheelold', x: -123.3, z: -169.6, yaw: 0.2, r: 0.6, up: true }, { name: 'cart', x: -121.5, z: -188.3, yaw: 0.1, r: 1.8 }, { name: 'trough', x: -132.3, z: -171.6, yaw: E_, r: 0.9 }, { name: 'charcoal', x: -117, z: -170.5, yaw: 1, r: 1.4, scale: 0.42, sink: 0.25 }, { name: 'logs', x: -117, z: -186.5, yaw: E_, r: 1.2 }]); for (const [x, z] of [[-133, -175], [-130.5, -179], [-124, -179], [-122.5, -174], [-121, -183], [-133.5, -183]]) LAYOUT.yards.push([x, z, 2.8, 0.85]); wall('plank', [-113.8, -192], [-113.8, -167]); wall('plank', [-113.8, -192], [-124.2, -192]);
    /* his fences end on his own buildings; carts come in from below, customers between house and forge */
    wall('plank', [-124.2, -192], [-125.5, -188.7]); wall('plank', [-113.8, -167], [-125.8, -170.5], { gate: true, style: 2 }); wall('picket', [-126.6, -179.35], [-126.6, -176.65], { gate: true }); }
  /* the mill yard: carts wait with their sacks in front of the door, never by the wheel */
  { const m = plots.find((p) => p.id === 'mill'), q = (u, v) => SK.plotPoint(m, u, v), S_ = (name, u, v, yaw, r, o) => { const [x, z] = q(u, v); return Object.assign({ name, x, z, yaw: m.front + yaw, r }, o); }; LAYOUT.millSlots = [S_('cart', 3.8, 8.6, 0.2, 1.8), S_('haywain', -4.2, 7.9, 0.1, 1.9), S_('sacks', 2.2, 4.75, 0, 0.5), S_('sacks', 4.0, 4.75, 0.3, 0.5), S_('barrel', -4.9, 4.45, 1, 0.36, { up: true }), S_('trough', -8, 6.2, E_, 0.9), S_('logs', -8.2, -0.6, E_, 1.3)]; for (const [u, v, r] of [[0, 5.6, 3], [3, 8.5, 3.4], [-4, 9, 3.4], [0, 11, 3]]) LAYOUT.yards.push([...q(u, v), r, 0.88]); const R0 = streetPoint('high', q(0, 12), 1); path([q(0, 9), [R0.x, R0.z]], 2); }
  /* the hens' house too: from the yard to its ladder */
  for (const F of LAYOUT.farms) for (const p of F.own) if (p.type === 'coop') { const d = SK.plotPoint(p, 0, p.d / 2 + 0.7); path([d, F.yard], 0.8); }
  /* from the gate to the porch, and on to the sexton's door in the tower, the grass is only trodden away: no bank, no cutting, wider where people stand about before mass */
  { let s_ = 3; const worn = (pts, r, k) => { for (let i = 1; i < pts.length; i++) { const [a, c] = [pts[i - 1], pts[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1]); for (let t = 0; t <= l; t += 0.45, s_ += 0.45) { const nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l, w = Math.sin(s_ * 0.7) * 0.12 + Math.sin(s_ * 0.23 + 1) * 0.16; LAYOUT.yards.push([mix(a[0], c[0], t / l) + nx * w, mix(a[1], c[1], t / l) + nz * w, r * (1 + 0.18 * Math.sin(s_ * 0.41)), k, 1]); } } };
    /* market day: people leave the road anywhere along the stalls and walk before them from one to the next; behind each the seller has trodden a place of his own, with a way out to the side */
    /* on 17 December these were bare earth, broad as a road; a market comes a few days in the year, and grass only lies down under it: thin, pale, with the sward showing through */
    worn([[-99.6, -283.2], [-102.6, -284.2], [-107.0, -284.7]], 0.62, 0.62); worn([[-102.9, -284.6], [-103.9, -288.2], [-103.5, -291.4]], 0.46, 0.50);
    for (const [, x, z, yaw, w, d] of LAYOUT.market) { const s = Math.sin(yaw), c = Math.cos(yaw), P = (u, v) => [x + u * c + v * s, z - u * s + v * c]; worn([P(-w * 0.30, -d / 2 - 0.40), P(w * 0.30, -d / 2 - 0.40)], 0.50, 0.55); }
    worn([[-163.6, -246.2], [-166.4, -245.0], [-169.2, -244.5], [-171.2, -244.9], [-171.6, -246.6]], 0.78, 0.96); worn([[-172.6, -245.3], [-170.6, -245.2]], 1.25, 0.82); worn([[-171.9, -245.2], [-174.4, -245.5], [-176.1, -246.8], [-176.45, -248.9]], 0.5, 0.86); }
  /* the churchyard: consecrated ground, so it has the only full ring of stone, and one gate, to the lane */
  { const c = LAYOUT.churchyard, x0 = c.x - c.rx, x1 = c.x + c.rx, z0 = c.z - c.rz, z1 = c.z + c.rz; wall('stone', [x0, z0], [x1, z0], { tall: 1.45 }); wall('stone', [x0, z1], [x0, z0], { tall: 1.45 }); wall('stone', [x1, z1], [x0, z1], { tall: 1.45 }); wall('stone', [x1, z0], [x1, c.z - 3.2], { tall: 1.45 }); wall('stone', [x1, c.z + 3.2], [x1, z1], { tall: 1.45 }); wall('stone', [x1, c.z - 3.2], [x1, c.z + 3.2], { gate: true }); const g = streetPoint('lane', [x1 + 6, c.z], 1); path([[c.x - 5.5, c.z + 5.4], [c.x + 4, c.z + 5.8], [x1 - 3, c.z + 1], [x1 + 1, c.z], [g.x, g.z]], 1.3); for (const [u, v, s] of [[-0.86, -0.8, 0.8], [0.84, -0.78, 0.74], [-0.86, 0.8, 0.78]]) LAYOUT.trees.push({ kind: 'linden', x: c.x + u * c.rx, z: c.z + v * c.rz, s, gap: 6 }); }

  /* ---------- the common fields ----------
     West of the houses the land rises evenly: there lies the open field, one great block of strips
     that follow the slope, so that the plough does not climb and the rain does not run off with
     the soil. Everyone has some of it, which is why no two neighbours grow the same */
  const open_ = (x0, z0, yaw, kinds, len, o) => { let u = 0; const c = Math.cos(yaw), s = Math.sin(yaw); kinds.forEach((k, i) => { const w = 6.4 + 2.8 * SK.hash2(i, x0, 5), [kind, crop] = Array.isArray(k) ? k : [k], l = typeof len === 'function' ? len(u + w / 2) : len, a = u + w / 2, b = l / 2; if (kind !== 'grass') LAYOUT.fields.push({ kind, crop, x: x0 + a * c + b * s, z: z0 - a * s + b * c, w, d: l, yaw, strip: true, hedge: (o && o.hedge === i) ? 2 : 0 }); u += w + 1.3; }); };
  open_(-283, -334, 0.05, ['wheat', 'plough', 'stubble', 'flax', 'wheat', ['cabbage', 'beans'], 'stubble', 'wheat', 'plough'], (u) => 84 - u * 0.06, { hedge: 4 });
  open_(-268, -216, 0.02, ['stubble', 'wheat', ['cabbage', 'roots'], 'plough', 'wheat'], 27);
  /* over the brook, on both sides of the lane */
  open_(-212, -132, 0.04, ['wheat', 'stubble', 'plough', 'wheat', 'flax', ['cabbage', 'cabbage'], 'stubble'], 56);
  open_(-126, -138, -0.03, ['stubble', 'wheat', 'wheat', 'plough', 'stubble'], 54);
  /* ground that is kept: the tavern's court, the smithy, the parson's garden, the churchyard, the burners' hut */
  for (const [x, z, w, d, front] of [[-102, -258, 26, 24, 0], [-123.5, -179.5, 20, 26, 0], [-158, -278.5, 20, 20, -0.16], [-170, -252, 38, 27, 0], [-309, -300, 15, 14, 0.9], [-111, -290, 13, 12, 0], [-112, -312, 22, 20, 0], [-150.6, -407.8, 9, 9, 1.26]]) LAYOUT.tofts.push({ x, z, w, d, front, n: 100 + LAYOUT.tofts.length });
  /* every strip that another thing already needs gives way */
  LAYOUT.fields = LAYOUT.fields.filter((f) => { if (!f.strip) return true; const c = Math.cos(f.yaw), s = Math.sin(f.yaw); let v0 = null, v1 = null; for (let v = -f.d / 2; v <= f.d / 2; v += 1) { const ok = [-0.5, 0, 0.5].every((e) => { const a = e * f.w, x = f.x + a * c + v * s, z = f.z - a * s + v * c, r = roadDist(x, z); return r.d > r.width / 2 + 2.2 && riverDist(x, z).d > 7 && !plots.some((p) => Math.abs(p.x - x) < 16 && plotDistance(p, x, z).d < 2.5) && !LAYOUT.tofts.some((t) => plotDistance(t, x, z).d < 1.2) && !(Math.hypot(x - CRAG.x, z - CRAG.z) < 62) && !LAYOUT.walls.some((w) => Math.abs(w.a[0] - x) < 26 && Math.abs(w.a[1] - z) < 26 && [0, 0.25, 0.5, 0.75, 1].some((q) => Math.hypot(mix(w.a[0], w.b[0], q) - x, mix(w.a[1], w.b[1], q) - z) < 1.3)); }); if (ok) { if (v0 === null) v0 = v; v1 = v; } else if (v0 !== null && v1 - v0 > 14) break; else v0 = null; } if (v0 === null || v1 - v0 < 14) return false; const m = (v0 + v1) / 2; f.x += m * s; f.z += m * c; f.d = v1 - v0; return true; });
  { const kept = []; for (const f of LAYOUT.fields) { if (f.strip && kept.some((g) => g.strip && [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0.5], [0, -0.5]].some(([a, b]) => { const p = SK.plotPoint({ x: f.x, z: f.z, front: f.yaw }, a * f.w, b * f.d); return plotDistance({ x: g.x, z: g.z, w: g.w, d: g.d, front: g.yaw }, p[0], p[1]).d < 0.6; }))) continue; kept.push(f); } LAYOUT.fields = kept; }
  const leaLines = new Lines(19); LAYOUT.leas = []; const leaNear = () => 99;
  /* the stones thrown off the land lie along the upper edge of the open field, and thorn has come up among them */
  LAYOUT.balks = [[], [], []]; for (let z = -336; z < -248; z += 3) LAYOUT.balks[0].push([-288.5 + (SK.noise2(z / 12, 3, 5) - 0.5) * 4, z]); for (let z = -132; z < -78; z += 3) LAYOUT.balks[1].push([-216 + (SK.noise2(z / 12, 7, 5) - 0.5) * 3, z]); for (let x = -82; x < -30; x += 3) LAYOUT.balks[2].push([x, -389 + (SK.noise2(x / 12, 9, 5) - 0.5) * 5]);
  SK.HEDGES = LAYOUT.balks;

  const worked = (x, z) => {
    let h = natural(x, z);
    const c = cragShape(x, z), rough = c ? clamp(c.k * 4, 0, 1) * (1 - smooth(0.9, 1, c.k)) : 0;
    { const w_ = wildness(x, z); h += (SK.noise2(x / 6.5, z / 6.5, 43) - 0.5) * 0.36 * w_ + (SK.noise2(x / 2.1, z / 2.1, 47) - 0.5) * 0.13 * (0.4 + 0.6 * w_); }
    if (rough > 0) {
      h += (SK.fbm(x / 5.2, z / 5.2, 3, 53) - 0.5) * 1.5 * rough;
      /* The hill is old rock in beds: where a bed comes to the day it stands as a step, and above it lies a shelf with earth and turf.
         The beds dip a little one way, swell and die out along the slope */
      const bed = 3.3, own = smooth(0.36, 0.6, SK.fbm(x / 17 + 5, z / 17, 2, 57)) * rough * smooth(1.5, 6, c.d + 3), tilt = (x * 0.05 - z * 0.035) + (SK.fbm(x / 10, z / 10, 2, 59) - 0.5) * 2.2, v = (h + tilt) / bed, n = Math.floor(v), f = v - n;
      h += (mix(f * 0.55, 1, smooth(0.5, 0.94, f)) - f) * bed * 0.82 * own;
    }
    /* each road lies in its own bed; several near one another share by closeness */
    let sum = 0, weight = 0, most = 0, near_ = 99;
    roadLines.nearest(x, z, (r, d, a) => {
      near_ = Math.min(near_, d - r.width / 2);
      const hw = r.width / 2, sh = (r.grade ? 3.2 : r.kind === 'path' ? 2.2 : 6) + (c && c.k > 0.02 && r.grade ? clamp((Math.abs(roadHeight(r, a) - h) - 1) * 1.5 * (0.6 + 0.8 * SK.noise2(x / 5, z / 5, 63)), 0, 6.5) * smooth(0.5, 4, c.d) : 0);      /* a deep cut has long since slid to the slope earth will stand at */
      const k = 1 - smooth(hw + 0.3, hw + 0.3 + sh, d);
      if (k <= 0) return;
      const w = k * k / (0.15 + d * 0.25);
      sum += roadHeight(r, a) * w; weight += w; if (k > most) most = k;
    });
    if (most > 0) {
      h = mix(h, sum / weight - 0.06, most);
      /* the ground beside a way was never levelled with it: from a step off it swells and dips as the rest of the land does */
      if (!(c && c.k > 0.02) && near_ > 0.1) h += most * smooth(0.1, 2.2, near_) * ((SK.noise2(x / 6.5, z / 6.5, 43) - 0.5) * 0.2 + (SK.noise2(x / 19 + 3, z / 19, 45) - 0.5) * 0.5) * wildness(x, z);
    }
    return h;
  };
  const PAD = 14, GRADE = 0.28;
  for (const p of plots) { let y = 0, n = 0; for (const u of [-0.45, 0, 0.45]) for (const v of [-0.45, 0, 0.45]) { const k = u || v ? 1 : 2; y += worked(...SK.plotPoint(p, u * p.w, v * p.d)) * k; n += k; } p.y = y / n + 0.05; p.y0 = p.y; p.give = 0.12 + smooth(5, 16, roadDist(p.x, p.z).d - Math.min(p.w, p.d) / 2); }
  /* who builds beside a way builds on its level: a knee or two above it, the further off the more */
  for (const p of plots) { p.way = null; for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) { const [x, z] = SK.plotPoint(p, u * p.w, v * p.d); roadLines.nearest(x, z, (r, d, a) => { const e = Math.max(0, d - r.width / 2); if (e < 16 && (!p.way || e < p.way.e)) p.way = { e, h: roadHeight(r, a) }; }); } }
  const byWay = (p) => { if (p.way && p.type !== 'mill') { const o = 0.22 + 0.15 * p.way.e; p.y = clamp(p.y, p.way.h - o, p.way.h + o); } };
  for (const p of plots) byWay(p);
  /* Neighbours agree on their levels: where two stand close, the upper one is dug in and the lower one raised, so that
     one can walk from door to door. The house by the road keeps to the road, what lies behind it gives way. gap: the open ground between the two */
  { const near = []; for (let i = 0; i < plots.length; i++) for (let j = i + 1; j < plots.length; j++) { const p = plots[i], q = plots[j]; if (Math.hypot(p.x - q.x, p.z - q.z) > 34) continue; let gap = 99; for (let k = 0; k < 16; k++) { const u = k < 8 ? (k & 1 ? 0.5 : -0.5) : (k >> 2) % 2 ? 0.5 : -0.5, t = ((k >> 1) % 4) / 3 - 0.5, a = k < 8 ? [u, t] : [t, u]; gap = Math.min(gap, plotDistance(q, ...SK.plotPoint(p, a[0] * p.w, a[1] * p.d)).d, plotDistance(p, ...SK.plotPoint(q, a[0] * q.w, a[1] * q.d)).d); } if (gap < 14) near.push([p, q, Math.max(0.12, (Math.max(0, gap) - 0.8) * GRADE)]); }
    for (let n = 0; n < 60; n++) for (const [p, q, most] of near) { const d = p.y - q.y, over = Math.abs(d) - most; if (over <= 0) continue; const m = Math.sign(d) * over * 0.9, f = p.give / (p.give + q.give); p.y -= m * f; q.y += m * (1 - f); byWay(p); byWay(q); } }
  { const m = plots.find((p) => p.id === 'mill'); const q = riverDist(m.x, m.z); m.y = Math.max(m.y, riverLevel(q.along - 24) + 0.55); }
  const plotCells = new Map();
  for (const p of plots) { const r = Math.hypot(p.w, p.d) / 2 + Math.max(p.flat || 5, PAD) + 2; for (let b = Math.floor((p.z - r) / 32); b <= Math.floor((p.z + r) / 32); b++) for (let a = Math.floor((p.x - r) / 32); a <= Math.floor((p.x + r) / 32); a++) { const k = a * 4096 + b; if (!plotCells.has(k)) plotCells.set(k, []); plotCells.get(k).push(p); } }
  const plotsNear = (x, z) => plotCells.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) || [];

  /* the finished surface (exact, slow); SK.land.height reads the baked map once it is there */
  const exact = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 30) return natural(x, z);
    let h = worked(x, z);
    /* The level a house stands on runs out into the slope: the more earth was moved, the longer the way, so
       no house stands on a steep little hill of its own. Neighbours share what lies between them by nearness;
       on a road the old short reach holds */
    { let sum = 0, weight = 0, most = 0; const rd = { v: -1 }, free = () => { if (rd.v < 0) { rd.v = 1; roadLines.nearest(x, z, (r, d) => { rd.v = Math.min(rd.v, smooth(r.width / 2 + 0.2, r.width / 2 + 4, d)); }); } return rd.v; };
      for (const p of plotsNear(x, z)) {
        const d = Math.max(0, plotDistance(p, x, z).d), near = p.flat || 5; if (d > PAD) continue;
        const y = p.y - 0.05, long = clamp(near + (Math.abs(y - h) - 0.35) * 5.2, near, PAD), f = long > near && d > 0.7 ? mix(near, long, free()) : near, e = clamp((d - 0.7) / (f - 0.7), 0, 1), k = 1 - mix(e, e * e * (3 - 2 * e), 0.35);
        if (k <= 0) continue; const w = k * k / (0.0015 + d * d * 0.12); sum += y * w; weight += w; if (k > most) most = k;
      }
      if (most > 0) h = mix(h, sum / weight + (SK.noise2(x / 2.1, z / 2.1, 47) - 0.5) * 0.06, most); }
    /* the castle's court is trodden rock and earth, humped a little */
    const dc = cragShape(x, z);
    if (dc && dc.d < 1) h = mix(CRAG.top + (SK.noise2(x / 5, z / 5, 59) - 0.5) * 0.7, h, smooth(-4, 1, dc.d));
    /* and nothing stands over a way like a wall: what is higher comes down to it in a slope that turf holds */
    if (!(dc && dc.k > 0.02)) roadLines.nearest(x, z, (r, d, a) => { const e = d - r.width / 2; if (e > 9) return; const b = Math.max(0, e - 0.15), o = 0.12 + (0.30 + 0.22 * SK.noise2(x / 7, z / 7, 49)) * b + 0.035 * b * b, v = h - roadHeight(r, a) + 0.06; if (Math.abs(v) > o) h -= Math.sign(v) * (Math.abs(v) - o) * (1 - smooth(5, 9, e)); });
    const w = riverDist(x, z);
    if (w.d < w.half + 11 && Math.abs(x) < HALF + 60) {
      const lv = w.level, deep = w.line.deep, bed = lv - 0.1 - deep * (1 - Math.pow(clamp(w.d / w.half, 0, 1), 2.2)) + (SK.noise2(x / 1.3, z / 1.3, 61) - 0.5) * 0.6 * deep;
      const edge = w.half + (SK.noise2(x / 3.3, z / 3.3, 67) - 0.5) * (w.line.n ? 0.6 : 1.3);
      /* here the water has undercut its bank, there cattle have trodden it down to a shelf: the higher it stands the further back it has slid */
      let house = 99; for (const p of plotsNear(x, z)) house = Math.min(house, plotDistance(p, x, z).d);
      const slid = clamp(h - lv - 0.5, 0, 3) * mix(0.5, 2.3, smooth(0.28, 0.66, SK.noise2(x / 12, z / 12, 73))) * smooth(1.5, 5, house);
      const k = smooth(edge - 0.4, edge + 1.1 + SK.noise2(x / 9, z / 9, 71) * 2.6 + slid, w.d);
      h = mix(bed, Math.max(h, lv + 0.22), k);
    }
    const p = pondShore(x, z);
    if (p < 4) h = mix(POND.level - 0.15 - POND.depth * smooth(0, 12, -p), Math.max(h, POND.level + 0.2), smooth(-1.6, 2.6, p));
    const f = fieldAt(x, z);
    if (f && f.k > 0) {
      const pace = f.kind === 'cabbage' || f.kind === 'plough' ? 4.2 : 7.5, deep = f.kind === 'cabbage' ? 0.04 : f.kind === 'plough' ? 0.055 : f.f.len ? 0.035 : 0.16;
      h += Math.cos((f.lx / pace) * 2 * PI) * deep * f.k;
    }
    return h;
  };
  /* long lists, looked up by squares of 32 m */
  const binned = (get, of) => { let n = -1, map = null; return (x, z) => { const l = get(); if (l.length !== n) { n = l.length; map = new Map(); for (const e of l) { const [ex, ez, R] = of(e); for (let j = Math.floor((ez - R) / 32); j <= Math.floor((ez + R) / 32); j++) for (let i = Math.floor((ex - R) / 32); i <= Math.floor((ex + R) / 32); i++) { const k = i * 4096 + j; if (!map.has(k)) map.set(k, []); map.get(k).push(e); } } } return map.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) || []; }; };
  const fieldsBy = binned(() => LAYOUT.fields, (f) => [f.x, f.z, Math.hypot(f.w, f.d) / 2 + 2]), yardsBy = binned(() => LAYOUT.yards, (y) => [y[0], y[1], y[2] * 1.5]);
  const fieldAt = (x, z) => {
    for (const f of fieldsBy(x, z)) {
      const dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz > 5600) continue;
      const cs = Math.cos(f.yaw), sn = Math.sin(f.yaw), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      /* the plough goes up and down: the long sides of its land are as straight as the furrow, only its ends are ragged */
      const till = f.kind === 'plough' || f.kind === 'cabbage', rag = (SK.noise2(x / 2.7, z / 2.7, 73) - 0.5) * 1.6;
      const e = till ? Math.min(f.w / 2 - Math.abs(lx) + (SK.noise2(lz / 9, f.x, 75) - 0.5) * 0.5 + rag * 0.08, f.d / 2 - Math.abs(lz) + rag * 1.2) : Math.min(f.w / 2 - Math.abs(lx), f.d / 2 - Math.abs(lz)) + rag;
      if (e > -0.5) return { kind: f.kind, k: smooth(-0.3, 1.1, e), lx, lz, f, e };
    }
    let lea = null; leaLines.nearest(x, z, (l, d, a, tx, tz, side) => { const e = l.w / 2 - d + (SK.noise2(x / 2.7, z / 2.7, 73) - 0.5) * 1.8 + (SK.noise2(x / 11, z / 11, 77) - 0.5) * 2; if (e > -0.5 && (!lea || e > lea.e)) lea = { kind: l.kind, k: smooth(-0.3, 1.1, e), lx: d * side, lz: a, f: l, e }; });
    return lea;
  };
  const rect = (o, x, z, m) => { const dx = x - o.x, dz = z - o.z, cs = Math.cos(o.yaw || 0), sn = Math.sin(o.yaw || 0); return Math.abs(dx * cs - dz * sn) < o.w / 2 + (m || 0) && Math.abs(dx * sn + dz * cs) < o.d / 2 + (m || 0); };
  SK.inRect = rect;

  /* how wooded a spot is, 0..1, and by what */
  const forest = wooded = (x, z) => {
    let best = 0, kind = 'mixed';
    const out = Math.max(Math.abs(x), Math.abs(z));
    /* no wood has a smooth outline: tongues run down the gullies, meadows bite deep into it */
    const wx = x + (SK.fbm(x / 60 + 2, z / 60, 3, 711) - 0.5) * 56 + (SK.fbm(x / 19, z / 19, 2, 713) - 0.5) * 18, wz = z + (SK.fbm(x / 60, z / 60 + 5, 3, 715) - 0.5) * 56 + (SK.fbm(x / 19 + 7, z / 19, 2, 717) - 0.5) * 18, box_ = Math.max(Math.abs(x - WALK.x), Math.abs(z - WALK.z));
    for (const w of LAYOUT.woods) {
      const d = Math.hypot((wx - w.x) / w.rx, (wz - w.z) / w.rz);
      if (d > 1.25) continue;
      const k = 1 - d + (SK.fbm(x / 40, z / 40, 3, 79) - 0.5) * 0.62;
      if (k > best) { best = k; kind = w.kind; }
    }
    const rim = smooth(166, 200, box_ + (SK.noise2(x / 20, z / 20, 83) - 0.5) * 30) * smooth(0.28, 0.42, SK.fbm(x / 62, z / 62, 2, 89)) * (1 - smooth(300, 460, box_));
    if (rim > best * 3) { best = Math.max(best, rim); }
    let k = smooth(0.1, 0.3, best), grove = 0;
    /* groves: a dozen trees here, sixty there, on every knoll and wet corner nobody cared to mow.
       What lies between them is truly open */
    if (k < 1 && out < 640) {
      let away = smooth(1, 1.15, Math.max(Math.abs(x - WALK.x), Math.abs(z - WALK.z)) / WALK.half) * (1 - smooth(570, 640, out));
      if (away > 0) for (const p of plotsNear(x, z)) away *= smooth(2, 7, SK.plotDistance(p, x, z).d);
      if (away > 0) for (const f of LAYOUT.fields) if (f.kind === 'cabbage' && rect(f, x, z, 5)) away = 0;
      if (away > 0) { const g = SK.fbm(x / 56 + 9, z / 56, 3, 721), q = smooth(0.575, 0.625, g) * away; if (q > k) { k = q; grove = q; const s = SK.noise2(x / 130 + 3, z / 130, 725); kind = s < 0.4 ? 'pine' : s < 0.56 ? 'birch' : 'mixed'; } }
    }
    for (const f of LAYOUT.fields) if (f.kind !== 'cabbage' && rect(f, x, z, 4 + 5 * SK.noise2(x / 7, z / 7, 727))) return { k: 0, kind };
    if (k > 0 && leaNear(x, z) < 3 + 5 * SK.noise2(x / 7, z / 7, 727)) return { k: 0, kind };
    if (LAYOUT.pasture && rect(LAYOUT.pasture, x, z, 4)) k = 0;
    for (const o of LAYOUT.orchards || []) if (rect(o, x, z, 5)) k = 0;
    if (out < HALF) {
      for (const c of LAYOUT.clearings) k *= smooth(c[2] - 4, c[2] + 5, Math.hypot(x - c[0], z - c[1]) + (SK.noise2(x / 8, z / 8, 97) - 0.5) * 8);
      const cs = cragShape(x, z); if (cs) k *= smooth(0.5, 0.12, cs.k);
      const p = pondShore(x, z); if (p < 10) k *= smooth(2, 10, p);
    }
    return { k, kind, grove };
  };
  /* the same for the country beyond the map, where woods and open land lie in broad tracts */
  const farWood = (x, z) => {
    const f = forest(x, z), r = Math.hypot(x, z), o_ = Math.max(Math.abs(x), Math.abs(z)), o = Math.max(501, o_ + (SK.fbm(x / 95, z / 95, 3, 729) - 0.5) * 320 * smooth(430, 560, o_));
    let k = Math.max(f.k, smooth(0.44, 0.54, SK.fbm(x / 260 + 5, z / 260, 4, 211)) * smooth(500, 640, o));
    if (r < 1100) { const w = riverDist(x, z), wide_ = 12 + 22 * SK.noise2(x / 26, z / 26, 733); if (w.d < wide_) k *= mix(1, smooth(3, wide_, w.d), smooth(430, 530, o_)); }
    /* the steep sides of the valley were never anything but forest; the bottoms are meadow */
    if (o > 501.5) { const e = 30, st = Math.hypot(real(x + e, z) - real(x - e, z), real(x, z + e) - real(x, z - e)) / (2 * e); k = Math.max(k * mix(1, smooth(0.04, 0.14, st), smooth(500, 600, o)), smooth(0.24, 0.36, st + (SK.fbm(x / 110, z / 110, 3, 219) - 0.5) * 0.2) * smooth(500, 600, o)); }
    /* and even the great woods are a patchwork: burnings, meadows, last year's felling */
    /* groves stand on the flat bottoms too */
    k = Math.max(k, smooth(0.54, 0.6, SK.fbm(x / 88 + 1, z / 88, 3, 731)) * smooth(560, 660, o_) * (1 - smooth(1500, 2200, o_)) * (r < 1100 ? smooth(8, 20, riverDist(x, z).d) : 1));
    k *= 1 - smooth(0.575, 0.625, SK.fbm(x / 165 + 3, z / 165, 3, 723)) * smooth(600, 760, o) * (1 - smooth(2600, 3600, o) * 0.6);
    /* and from a little beyond the map the woods and meadows lie where they lie in truth, the same clearings on the same slopes; only their edges are broken up, for the measure is sixty metres wide. Not a step sooner: every
       tree of the map is thrown after the one before it, and one more or less at the rim moved all the rest */
    { const t = smooth(670, 840, o_); if (t > 0) { const w_ = woodland(x, z) + (SK.fbm(x / 58 + 7, z / 58, 3, 735) - 0.5) * 0.75 * smooth(0.02, 0.3, woodland(x, z)); k = mix(k, smooth(0.42, 0.58, w_), t);
        /* seen from space a young wood is a wood like any other. On photographs the slopes over Bacúch are a patchwork: last year's felling, a burnt place, a glade on every rib */
        const c_ = SK.fbm(x / 150 + 9, z / 105 + 2, 3, 741); if (c_ > 0.585) k *= 1 - t * smooth(0.600, 0.635, c_) * (1 - smooth(2900, 3300, o_)); } }
    for (const q of LAYOUT.fields) if (o < 620 && q.kind !== 'cabbage' && rect(q, x, z, 4 + 5 * SK.noise2(x / 7, z / 7, 727))) k = 0;
    if (k > 0 && o < 620 && leaNear(x, z) < 3 + 5 * SK.noise2(x / 7, z / 7, 727)) k = 0;
    return { k, kind: o > 560 ? (SK.noise2(x / 190, z / 190, 217) + (o > 900 ? smooth(180, 520, real(x, z)) * 0.45 - 0.12 : 0) > 0.5 ? 'spruce' : 'mixed') : f.kind, grove: f.k >= k * 0.9 ? f.grove : 0 };
  };

  const trailAt = (x, z) => { let k = 0; for (const y of yardsBy(x, z)) { if (!y[4]) continue; const dx = x - y[0], dz = z - y[1], d = Math.sqrt(dx * dx + dz * dz) / y[2]; if (d < 1.6) k = Math.max(k, 1 - smooth(0.45, 1.25, d + (SK.noise2(x * 1.7, z * 1.7, 131) - 0.5) * 0.5)); } return k; };
  const yardAt = (x, z) => { let k = 0; for (const y of yardsBy(x, z)) { const dx = x - y[0], dz = z - y[1], d2 = dx * dx + dz * dz; if (d2 > y[2] * y[2] * 2.2) continue; k = Math.max(k, y[3] * (1 - smooth(0.45, 1.25, Math.sqrt(d2) / y[2] + (SK.fbm(x / 5, z / 5, 2, 101) - 0.5) * 0.7))); } for (const p of plotsNear(x, z)) { if (p.type === 'chapel') continue; const { d, lz } = plotDistance(p, x, z), front = smooth(-0.4, 0.3, lz - p.d / 2), side = smooth(0.38, 0.62, SK.noise2(x / 3.3, z / 3.3, 109) * 0.7 + SK.noise2(x / 1.1, z / 1.1, 111) * 0.3), foot = mix(0.35, 1, smooth(0.35, 0.9, d)); k = Math.max(k, 0.8 * (1 - smooth(0.3, 2.4, d + (SK.noise2(x / 1.9, z / 1.9, 103) - 0.5) * 2)) * mix(side * 0.7 * foot, 1, front)); }      /* feet go before the door; round the back and the sides the grass comes up to the wall in places */ return k; };

  SK.cartTracks = 0;

  SK.land = {
    height: exact, exact, natural, roadDist, roadsNear: (x, z, fn) => roadLines.nearest(x, z, LAYOUT.hush ? (r, ...q) => { if (!r.quiet) fn(r, ...q); } : fn), riverDist, riverLevel, riverWidth, pondShore, fieldAt, forest: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 430 ? forest(x, z) : farWood(x, z)), farWood, woodland, yardAt, trailAt, plotsNear, cragShape,
    edge: (x, z) => WALK.half + 14 - Math.max(Math.abs(x - WALK.x), Math.abs(z - WALK.z)),
    /* on somebody's plot, where nothing grows by itself */
    toftAt: (x, z) => LAYOUT.tofts.some((t) => Math.abs(t.x - x) < 40 && Math.abs(t.z - z) < 40 && plotDistance(t, x, z).d < 0.8),
    normal(x, z, e) {
      const k = e || 0.5, f = SK.land.height;
      const nx = f(x - k, z) - f(x + k, z), nz = f(x, z - k) - f(x, z + k), l = Math.hypot(nx, 2 * k, nz);
      return [nx / l, (2 * k) / l, nz / l];
    },
    /* true where nothing should be planted or put: buildings, ways, water */
    blocked(x, z, m) {
      const g = m || 0; if (LAYOUT.aditCut && Math.abs(x - LAYOUT.adit.x) < 14 && Math.abs(z - LAYOUT.adit.z) < 14 && LAYOUT.aditCut(x, z, g)) return true;
      for (const p of plotsNear(x, z)) if (plotDistance(p, x, z).d < 0.5 + g) return true;
      const r = roadDist(x, z);
      if (r.d < r.width / 2 + g) return true;
      const w = riverDist(x, z);
      if (w.d < w.half + 0.6 + g) return true;
      return pondShore(x, z) < 1 + g;
    },
  };

  /* ---------- places: they name regions, fill the map and reward the curious ---------- */
  SK.PLACES = [
    { id: 'village', name: 'Bac\u00fach', kind: 'region', x: -122, z: -272, r: 70, text: 'Sixteen hearths under the castle rock.' },
    { id: 'castle', name: 'Havran Castle', kind: 'region', x: -215, z: -415, r: 30, text: 'A white tower on the rock, and a lord who counts every log.' },
    { id: 'church', name: 'St Nicholas', kind: 'region', x: -170, z: -252, r: 19, text: 'Larch timber, not one iron nail.' },
    { id: 'mill', name: 'The mill', kind: 'region', x: -16, z: -291, r: 16, text: 'One wheel and no end of complaints about the toll.' },
    { id: 'kiln', name: 'Charcoal burners\u2019 clearing', kind: 'region', x: -303, z: -294, r: 16, text: 'A stack must be watched for nine days.' },
  ];})();
