/* The sward, tuft by tuft.

   Real grass does not stand blade beside blade: it grows in tufts. From one foot a few dozen
   blades rise, lean out, arch over under their own weight and let their tips hang, and tuft
   lies into tuft until no soil is seen. So the unit here is the tuft.

   SK.TUFTS grows eight kinds of it once at the start, six plants of each: every blade is bent
   as a springy ribbon is bent by its weight, then the shade inside the standing tuft is worked
   out by sending rays through its neighbours. All of it lies in one small picture, four
   texels a blade. The fields of 26-groundcover.js set the tufts out, and the vertex shader
   reads each blade back, combs it with its neighbours and lets the wind into it. */
(() => {
  'use strict';
  const SK = window.SK;
  const BLADES = [56, 36, 20, 11], LODS = [6.5, 15, 32], KINDS = 8, PLANTS = 6;

  /* leaves, flowering stalks, length (in heights of the stand), width in metres, lean at the foot
     for the heart and the rim, curl, weight, share of last year's straw, foot in metres */
  const KIND = [
    { name: 'turf',      n: 56, culm: 0, L: [0.5, 1.45], W: [0.0040, 0.0068], lean: [0.10, 0.85], curl: 0.7, sag: 2.0, straw: 0.26, foot: 0.13 },
    { name: 'meadow',    n: 54, culm: 0, L: [0.6, 1.75],  W: [0.0062, 0.0122], lean: [0.06, 0.72],  curl: 0.8, sag: 2.9, straw: 0.20, foot: 0.12 },
    { name: 'cocksfoot', n: 48, culm: 1, L: [0.7, 1.8],   W: [0.0074, 0.0140], lean: [0.05, 0.66],  curl: 0.6, sag: 2.7, straw: 0.16, foot: 0.075 },
    { name: 'hay',       n: 46, culm: 1, L: [0.55, 1.4],   W: [0.0048, 0.0090], lean: [0.06, 0.78], curl: 0.7, sag: 2.8, straw: 0.46, foot: 0.12 },
    { name: 'lodged',    n: 56, culm: 0, L: [0.8, 1.9],   W: [0.0062, 0.0116], lean: [0.14, 0.82],  curl: 0.7, sag: 3.2, straw: 0.22, foot: 0.14 },
    { name: 'fescue',    n: 51, culm: 1, L: [0.65, 1.45],   W: [0.0030, 0.0050], lean: [0.08, 0.85],  curl: 0.6, sag: 2.0, straw: 0.30, foot: 0.06 },
    { name: 'trodden',   n: 56, culm: 0, L: [0.5, 1.5],   W: [0.0044, 0.0078], lean: [0.6, 1.40],  curl: 0.2, sag: 1.2, straw: 0.80, foot: 0.07 },
    { name: 'straw',     n: 48, culm: 1, L: [0.6, 1.45],   W: [0.0040, 0.0076], lean: [0.10, 0.95],   curl: 0.4, sag: 1.8, straw: 0.72, foot: 0.12 },
  ];

  const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* one ribbon from its foot: the further out along it, the less hangs on it; the further it
     leans, the harder its weight pulls. Walked in small steps, then kept as a cubic */
  const ribbon = (L, lean, curl, sag, way, from) => {
    const N = 24, ds = L / N; let th = lean, x = 0, y = 0; const pts = [[0, 0]];
    for (let i = 0; i < N; i++) { const s = (i + 0.5) / N; th += (curl * (0.4 + 1.2 * s) + sag * L * Math.sin(Math.max(th, 0.05)) * (1 - s * 0.55)) / N; th = Math.min(th, 2.55); x += Math.sin(th) * ds; y += Math.cos(th) * ds; y = Math.max(y, 0.012); pts.push([x, y]); }
    /* the cubic goes through the foot and the tip and, as near as it can, through the third points */
    const a = pts[8], b = pts[16], e = pts[N], q = [0, 1].map((k) => { const A = a[k] - e[k] / 27, B = b[k] - 8 * e[k] / 27; return [(A * 27 * 2 - B * 27) / 18, (B * 27 * 2 - A * 27) / 18]; });
    const out = (u, v) => [from[0] + way[0] * u, from[1] + v, from[2] + way[1] * u];
    return [out(q[0][0], Math.max(q[1][0], 0.005)), out(q[0][1], Math.max(q[1][1], 0.01)), out(e[0], e[1])];
  };
  const at = (b, t) => { const u = 1 - t; return [0, 1, 2].map((k) => (b.type === 3 ? b.P[0][k] * u * u * u : 0) + 3 * u * u * t * b.P[0][k] + 3 * u * t * t * b.P[1][k] + t * t * t * b.P[2][k]); };

  const grow = (K, plant, k) => {
    const r = dice(9173 * (k + 1) + plant * 131 + 7), list = [], mix = SK.mix;
    const main = r() * 6.2832, oneSided = 0.15 + 0.35 * r();
    for (let i = 0; i < K.n; i++) {
      const out = Math.sqrt((i + 0.5) / K.n), a = i * 2.39996 + r() * 0.9, foot = [Math.cos(a) * out, Math.sin(a) * out];
      let w = a + (r() - 0.5) * 2.2, way = [Math.cos(w) + Math.cos(main) * oneSided, Math.sin(w) + Math.sin(main) * oneSided]; const q = Math.hypot(...way) || 1; way = [way[0] / q, way[1] / q];
      const young = r(), L = mix(K.L[0], K.L[1], Math.pow(young, 1.25)) * mix(1.06, 0.78, out), old = r() < K.straw;
      const P = ribbon(old ? L * 0.8 : L, mix(K.lean[0], K.lean[1], out * (0.45 + 0.75 * r())) + (old ? 0.35 : 0), K.curl * (0.3 + 1.4 * r()), K.sag * (0.5 + 1.1 * r()) * (old ? 1.5 : 1), way, [0, 0, 0]);
      /* one in fourteen is broken and hangs from the break */
      if (r() < 0.07) { const b = P[1]; P[0] = [b[0] * 0.75, Math.max(b[1], 0.2) * 1.25, b[2] * 0.75]; P[1] = [b[0] * 1.15, Math.max(b[1], 0.2) * 1.2, b[2] * 1.15]; P[2] = [b[0] * 1.6 + way[0] * 0.16, Math.max(P[2][1] - 0.35, 0.04), b[2] * 1.6 + way[1] * 0.16]; }
      list.push({ type: old ? 1 : 0, foot, P, W: mix(K.W[0], K.W[1], Math.pow(r(), 1.5)) * mix(0.72, 1.1, young), dice: r(), key: r() * 56 });
    }
    const left = 56 - K.n, heads = K.culm ? Math.floor(left / K.culm) - 1 : 0;
    for (let c = 0; c < K.culm; c++) {
      const a = r() * 6.2832, out = r() * 0.6, foot = [Math.cos(a) * out, Math.sin(a) * out], way = [Math.cos(a), Math.sin(a)], L = 1.35 + 0.55 * r();
      const stalk = { type: 2, foot, P: ribbon(L, 0.05 + 0.12 * r(), 0.12, 0.28 + 0.3 * r(), way, [0, 0, 0]), W: 0.0021, dice: r(), key: r() * 18 }; list.push(stalk);
      for (let s = 0; s < heads; s++) {
        const u = 0.8 + 0.2 * (s + 0.5) / heads, p = at(stalk, u), b = a + s * 2.4 + r(), len = (0.1 - 0.05 * (u - 0.8) / 0.2) * (0.7 + 0.6 * r()), th = 0.3 + 0.45 * r(), e = [p[0] + Math.cos(b) * len * Math.sin(th), p[1] + len * Math.cos(th), p[2] + Math.sin(b) * len * Math.sin(th)];
        list.push({ type: 3, foot, P: [p, [SK.mix(p[0], e[0], 0.6), SK.mix(p[1], e[1], 0.6), SK.mix(p[2], e[2], 0.6)], e], W: 0.0026 + 0.0014 * r(), dice: r(), key: stalk.key + 3 + r() * 34 });
      }
    }
    while (list.length < 56) list.push({ ...list[Math.floor(r() * K.n)], dice: r(), key: 55, foot: [(r() - 0.5) * 1.6, (r() - 0.5) * 1.6] });
    list.sort((a, b) => a.key - b.key);

    /* the shade among them: the tuft stands in a field of its like, so the box it is measured
       in closes upon itself on every side */
    const G = 12, box = 0.2 / 0.3, top = 1.5, grid = new Float32Array(G * G * G), scale = K.foot / 0.3;
    const cell = (p) => { const f = (v) => { const q = v / box; return Math.min(G - 1, Math.floor((q - Math.floor(q)) * G)); }, y = Math.floor(p[1] / top * G); return y < 0 || y >= G ? -1 : (y * G + f(p[2])) * G + f(p[0]); };
    const put = (b, t) => { const p = at(b, t); return [p[0] + b.foot[0] * scale, p[1], p[2] + b.foot[1] * scale]; };
    const vol = (box / G) * (box / G) * (top / G);
    for (const b of list) for (let i = 0; i < 10; i++) { const p = put(b, (i + 0.5) / 10), q = put(b, (i + 1) / 10), c = cell(p); if (c >= 0) grid[c] += (b.W / 0.3) * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 2 * (b.type === 2 ? 0.5 : 1) / vol; }
    const rays = [[0, 1, 0, 1]]; for (let i = 0; i < 6; i++) { const a = i * 1.0472; rays.push([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6, 0.8], [Math.cos(a + 0.5) * 0.9, 0.436, Math.sin(a + 0.5) * 0.9, 0.436]); }
    const sum = rays.reduce((s, q) => s + q[3], 0);
    const open = (p) => { let light = 0; for (const d of rays) { let deep = 0; for (let s = 0.05; s < 2.2; s += 0.08) { const y = p[1] + d[1] * s; if (y > top) break; const c = cell([p[0] + d[0] * s, y, p[2] + d[2] * s]); if (c >= 0) deep += grid[c] * 0.08; } light += d[3] * Math.exp(-deep * 0.5); } return light / sum; };
    for (const b of list) b.ao = [0.12, 0.5, 0.95].map((t) => open(put(b, t)));
    return list;
  };

  let picture = null;
  const library = (gl) => {
    if (picture) return picture;
    const W = 56 * 4, H = KINDS * PLANTS, data = new Float32Array(W * H * 4);
    KIND.forEach((K, k) => { for (let p = 0; p < PLANTS; p++) grow(K, p, k).forEach((b, i) => {
      const o = ((k * PLANTS + p) * W + i * 4) * 4;
      data.set([b.foot[0] * K.foot, b.foot[1] * K.foot, b.W, b.type + b.dice * 0.96], o);
      for (let j = 0; j < 3; j++) data.set([...b.P[j], b.ao[j]], o + 4 + j * 4);
    }); });
    picture = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.FLOAT, data);
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return picture;
  };

  /* corners: t along, side, number of the blade, how much wider a coarse cut has to be */
  const shapes = () => {
    const wt = (t) => (t > 0.995 ? 0 : (1 - Math.pow(t, 2.1)) * (0.62 + 0.38 * SK.smooth(0, 0.3, t))), cuts = [[0, 0.2, 0.42, 0.64, 0.84], [0, 0.36, 0.72], [0, 0.6], [0]];
    const area = (ts) => ts.concat(1).reduce((s, t, i, a) => (i ? s + (t - a[i - 1]) * (wt(t) + wt(a[i - 1])) / 2 : 0), 0), full = area(cuts[0]);
    return cuts.map((ts, l) => {
      const v = [], i = [], more = full / area(ts) - 1;
      for (let b = 0; b < BLADES[l]; b++) { const a = v.length / 4; for (const t of ts) v.push(t, -1, b, more, t, 1, b, more); v.push(1, 0, b, more); for (let q = 0; q + 1 < ts.length; q++) { const c = a + q * 2; i.push(c, c + 1, c + 2, c + 2, c + 1, c + 3); } const c = a + (ts.length - 1) * 2; i.push(c, c + 1, c + 2); }
      return { v, i };
    });
  };

  const CUT = '  float t = aBlade.x, side = aBlade.y; int b_ = int(aBlade.z + 0.5);';
  const HELP = SK.GLSL_DESK + `uniform highp sampler2D uTufts;\n`;

  /* where a tuft stands, what it is, how high, how it is combed and coloured */
  const PLANT = `
  int id; uvec2 seed; float rank;
  vec2 xz = bladeSpot(id, seed, rank);
  if (fAt(distance(uCamPos.xz, xz)) <= rank || offScreen(xz)) { drop(); return; }
  vec4 h1 = g_hash4(seed, 2u), h2 = g_hash4(seed, 3u);
  xz += (h1.xy - 0.5) * 0.13;
  /* Seen from above a meadow lies in bands: crooked lines of tufts, a foot or two apart, that bend, run into one another and end. In one the blades lie
     this way, in the next that way, as the last wind and rain left them; between the lines it is open down to straw, clover and dead leaves */
  vec2 bandX = vec2(0.82, 0.57); float along_ = dot(xz, vec2(-bandX.y, bandX.x)), zig_ = abs(fract(along_ * 0.62 + g_noise(xz * 0.5 + 611.0) * 1.4) - 0.5) * 2.0;
  float band_ = dot(xz, bandX) / 0.82 + (g_noise(xz * 0.27 + 601.0) - 0.5) * 4.6 + (zig_ - 0.5) * 0.80 + (g_noise(xz * 1.3 + 607.0) - 0.5) * 0.75, bandN = floor(band_), offLine = (fract(band_) - 0.5), lane_ = smoothstep(0.17, 0.30, abs(offLine) + (g_noise(xz * 2.6 + 617.0) - 0.5) * 0.16) * smoothstep(0.24, 0.40, g_noise(xz * 0.43 + 619.0)), onLine = 1.0 - lane_, handed = mod(bandN, 2.0) < 0.5 ? 1.0 : -1.0;
  lane_ *= 1.0 - 0.6 * smoothstep(30.0, 60.0, distance(uCamPos.xz, xz)); onLine = 1.0 - lane_;
  if (g_inMap(xz) < 0.5) { drop(); return; }
  vec4 A = g_A(xz), B = g_B(xz), C = g_C(xz);
  float edge, crown, pg = g_pathGrass(xz, A, edge, crown), roadHalf = A.g * 4.0, roadD = A.r * 6.0, town = g_town(xz);
  float soil = (1.0 - smoothstep(0.2, 0.6, B.r)) * (1.0 - 0.42 * smoothstep(0.35, 0.95, B.g)) * (1.0 - 0.6 * smoothstep(0.3, 0.8, B.a));
  /* a tuft out on the road itself, trodden flat into a star: between the wheel lines and beside them, never in them */
  bool star = roadHalf > 0.4 && edge < -0.04 && h2.x < mix(0.015, 0.16, smoothstep(0.42, 0.68, g_noise(xz * 0.31 + 71.0))) * (1.0 - 0.85 * town) && abs(g_rutOff(xz, roadD, roadHalf)) > 0.2;
  bool invader = edge > -0.3 && edge < 0.08 && h2.x > 0.86 && A.b < 0.45;
  float cover = max(C.r * pg, smoothstep(-0.05, 0.12, edge) * step(0.03, C.r) * (1.0 - smoothstep(0.25, 0.55, A.b))) * soil;
  if (invader) cover = max(cover, 0.7 * C.r);
  if (star) cover = 0.9;
  /* in the closed wood grass stands in a few places where light falls, or not at all */
  cover = mix(cover, 0.9 * smoothstep(0.58, 0.68, g_noise(xz * 1.1 + 57.0)) * smoothstep(0.10, 0.70, g_W(xz).w), smoothstep(0.10, 0.34, B.g));
  if (h1.z >= cover) { drop(); return; }
  vec4 nz = g_noise4(xz / 3.1 + 11.0), np = g_noise4(xz / 0.95 + 5.0);
  GMeadow m = g_meadow(xz);
  vec2 gs; float y = g_height(xz, gs); vec3 R = vec3(xz.x, y, xz.y), ground = normalize(vec3(-gs.x, 1.0, -gs.y));
  float dB = distance(uCamPos, R), f = fAt(dB), grown = clamp((f - rank) / (f * 0.3 + 0.0004), 0.0, 1.0);
  if (grown <= 0.0) { drop(); return; }

  /* ---- how high the stand is ---- */
  float tall = C.g, H = mix(0.075, 0.37, smoothstep(0.06, 0.90, tall));
  vec2 S = g_stand(xz + (h2.zw - 0.5) * 0.9).xy; float big = g_stand(xz).x; int kind = int(S.y + 0.5); if (kind == 0 || kind > 6) big = 0.0;
  float standH = kind == 2 ? 0.62 : kind == 3 ? 0.44 : kind == 4 ? 0.38 : kind == 1 ? 0.34 : 0.2;
  H = mix(H, standH, big * 0.9) * mix(0.66, 1.4, nz.r) * mix(0.82, 1.18, np.r) * mix(0.55, 1.24, onLine) * (1.0 - m.dry * 0.15);

  /* ---- what it is: the kinds keep to drifts of a step or two across, a few strays among them ---- */
  float q = np.g * 0.62 + nz.b * 0.28 + (h2.y - 0.5) * 0.34 + 0.05; int sort_;
  if (big > 0.3 && h2.z < big) sort_ = kind == 1 ? (q < 0.55 ? 3 : 1) : kind == 2 ? 4 : kind == 3 ? (q < 0.5 ? 4 : 2) : kind == 4 ? (q < 0.6 ? 2 : 1) : kind == 5 ? 5 : 7;
  else if (H < 0.13) sort_ = q < 0.66 ? 0 : q < 0.82 ? 5 : 1;
  else sort_ = q < 0.24 + 0.16 * m.lush ? 4 : q < 0.52 ? 1 : q < 0.6 + 0.07 * m.lush ? 2 : q < 0.72 ? 3 : q < 0.9 - 0.2 * m.dry ? 5 : 7;
  if (sort_ == 2) H *= 1.18; else if (sort_ == 5) H *= 0.84; else if (sort_ == 0) H *= 0.95;
  float spread = 1.0;
  /* last year's tufts, fallen outward into stars of straw, lie all through the sward between the green ones: more of them where it is dry */
  bool old_ = !star && h2.x < mix(1.0, 0.07, onLine) + 0.12 * smoothstep(0.35, 0.65, nz.b * 0.6 + np.r * 0.4) + 0.10 * m.dry + 0.26 * smoothstep(1.7, 0.2, edge) && big < 0.5;
  /* half of them are this year's: short broad blades lying flat on one another in stars, green, between the bands that stand */
  bool flat_ = old_ && fract(h2.x * 41.0 + h1.w * 3.0) < mix(0.72, 0.25, smoothstep(0.35, 0.7, m.dry + 0.25 * smoothstep(1.4, 0.2, edge)));
  if (star) { sort_ = 6; H = 0.07 + 0.09 * h1.w; }
  else if (old_) { sort_ = 6; H = (0.060 + 0.070 * h1.w) * mix(0.6, 1.0, smoothstep(0.0, 0.4, edge)); spread = 1.3; }
  else {
    if (invader || edge < 0.35) { if (sort_ == 2 || sort_ == 3 || sort_ == 4) sort_ = edge < 0.12 ? 0 : 1; }
    H *= invader && edge < 0.05 ? 0.4 : mix(0.3, 1.0, smoothstep(0.0, 0.75, edge)); if (crown > 0.01) H = mix(0.06, 0.25, smoothstep(0.35, 1.0, crown) * smoothstep(0.25, 0.75, nz.b * 0.6 + np.r * 0.4));
    H *= mix(1.0, 0.5, smoothstep(0.18, 0.5, A.b)); H = max(H, 0.045);
    spread = mix(0.6, 1.0, smoothstep(-0.05, 0.5, edge));
  }
  /* where the ground breaks off before it, the sward hangs over the edge: long, uncut, bent down the bank */
  float slope_ = length(gs), lip = 0.0; vec2 fall_ = slope_ > 0.04 ? -gs / slope_ : vec2(0.0);
  if (slope_ > 0.04 && dB < 70.0) { vec2 no_; lip = smoothstep(0.55, 1.15, (y - g_height(xz + fall_ * 0.9, no_)) / 0.9) * (1.0 - smoothstep(0.95, 1.5, slope_)); }
  H = mix(H, max(H, 0.24) * 1.25, lip);
  H *= mix(0.78, 1.2, h1.w); H *= grown;
  H *= smoothstep(0.2, 0.75, distance(uCamPos, R + vec3(0.0, min(H, max(uCamPos.y - y, 0.0)) * 0.8, 0.0)));
  if (H < 0.02) { drop(); return; }
  /* fewer tufts farther off, so each is broader */
  float swell = min(pow(1.0 / max(f, 0.002), 0.5), 4.0); spread *= mix(1.0, swell, 0.75);

  /* ---- how it is combed: neighbours lie one way, in slow swirls, as wind and rain have laid them ---- */
  vec2 windDir = normalize(uWind.xy + vec2(1e-4)); float comb = nz.g * 9.0 + np.b * 2.4;
  vec2 flow = normalize(vec2(cos(comb), sin(comb)) * 0.55 + windDir * 0.35 + (bandX * 0.62 + vec2(-bandX.y, bandX.x) * (zig_ > 0.5 ? 0.75 : -0.35)) * handed * 1.15);
  float laid = (sort_ == 4 ? 0.75 : sort_ == 2 ? 0.28 : sort_ == 7 ? 0.5 : 0.3) * mix(0.75, 1.5, nz.a) * smoothstep(0.05, 0.22, H);
  float gust = g_gust(xz, uTime), calm = 1.0 - smoothstep(14.0, 46.0, dB), stiff = smoothstep(0.05, 0.3, H);
  vec2 lean = flow * laid + (windDir * (gust * 0.26 - 0.05) + vec2(-windDir.y, windDir.x) * sin(uTime * 1.1 + h1.w * 17.0) * 0.016) * stiff * uWind.z * calm;
  /* on a slope each blade still grows up towards the sky, and its own weight bends it downhill */
  lean += fall_ * (0.55 * smoothstep(0.22, 0.8, slope_) + 1.25 * lip);
  /* it parts about one's legs */
  { vec2 leg = xz - uCamPos.xz; float d = length(leg); lean += leg / max(d, 0.05) * 0.8 * smoothstep(0.85, 0.25, d) * (1.0 - smoothstep(2.1, 2.6, uCamPos.y - y)); }
  float phase = mod(uTime * 2.7 + dot(xz, vec2(2.1, 1.3)), 6.28318530718), shake = 0.02 * (0.35 + gust) * stiff * uWind.z * (1.0 - smoothstep(4.0, 12.0, dB));

  /* ---- colour: one family of greens, the drifts a little warmer or cooler ---- */
  vec3 col = m.tone;
  if (big > 0.0) col = g_leafTone(m, vec2(big, float(kind)));
  float l_ = dot(col, vec3(0.3, 0.6, 0.1)); vec3 own = sort_ == 2 || sort_ == 4 ? vec3(0.90, 1.09, 0.42) : sort_ == 5 ? vec3(1.0, 1.04, 0.54) : sort_ == 3 || sort_ == 7 ? vec3(1.12, 1.0, 0.46) : vec3(0.98, 1.06, 0.42);
  col = mix(col, own * l_, 0.3) * mix(0.9, 1.12, h2.w) * mix(0.9, 1.1, np.a) * (1.0 + (gust - 0.45) * 0.14 * stiff);
  /* and no tuft is quite the green of the next: one olive, one fresh yellow green, one blue with wax, one gone to straw */
  { float f_ = fract(h1.z * 7.13 + h2.w * 3.7); vec3 kin = f_ < 0.30 ? vec3(1.02, 1.03, 0.54) : f_ < 0.56 ? vec3(0.96, 1.07, 0.46) : f_ < 0.82 ? vec3(0.86, 1.07, 0.56) : vec3(1.44, 0.94, 0.60) * 1.15; col = mix(col, kin * l_, 0.50); }
  if (star) col = mix(col, vec3(0.15, 0.138, 0.06), 0.4);
  if (old_) col = flat_ ? col * vec3(1.22, 1.20, 0.94) : mix(col, vec3(0.160, 0.130, 0.068) * (0.75 + 0.5 * h1.w), 0.78);

  /* the shadow of the neighbours: how far the sun gets down into the stand from the side */
  /* the tuft next door on the side of the sun; and every few steps a thicker clump that lays its shade over all that is behind it */
  float lying0 = dB < 34.0 ? g_tuftShade(xz, uSunDir, H * 1.1) * (1.0 - smoothstep(20.0, 34.0, dB)) : 0.0, clump0 = g_tuftShade(xz / 2.7 + 37.0, uSunDir, 0.30) * (1.0 - smoothstep(60.0, 95.0, dB));
  float deep = smoothstep(0.08, 0.34, H), turn_ = h1.w * 43.0 + h2.x * 6.2832; vec2 gxz = ground.xz; float plant_ = floor(h2.w * 5.999), what = float(sort_) * 6.0 + plant_ + (flat_ ? 100.0 : 0.0), dryness = m.dry, hue = h2.z;
`;

  const BLADE = `
  bool flatG = what > 99.0; int row_ = int(what + 0.5) - (flatG ? 100 : 0), sort = row_ / 6; float dB_ = distance(uCamPos, R);
  float born = b_ >= ${BLADES[1]} ? 1.0 - smoothstep(${(LODS[0] * 0.5).toFixed(1)}, ${LODS[0].toFixed(1)}, dB_) : b_ >= ${BLADES[2]} ? 1.0 - smoothstep(${(LODS[1] * 0.5).toFixed(1)}, ${LODS[1].toFixed(1)}, dB_) : b_ >= ${BLADES[3]} ? 1.0 - smoothstep(${(LODS[2] * 0.5).toFixed(1)}, ${LODS[2].toFixed(1)}, dB_) : 1.0;
  if (born <= 0.02) { NONE; return; }
  vec4 T0 = texelFetch(uTufts, ivec2(b_ * 4, row_), 0), T1 = texelFetch(uTufts, ivec2(b_ * 4 + 1, row_), 0), T2 = texelFetch(uTufts, ivec2(b_ * 4 + 2, row_), 0), T3 = texelFetch(uTufts, ivec2(b_ * 4 + 3, row_), 0);
  float type = floor(T0.w), dice = (T0.w - type) / 0.96; bool straw = type == 1.0 && !(flatG && dice > 0.22), culm = type == 2.0, spike = type == 3.0;
  float cs = cos(turn_), sn = sin(turn_); mat2 tm = mat2(cs, sn, -sn, cs);
  vec2 foot = tm * T0.xy * spread;
  float bit = 0.86 + 0.28 * fract(dice * 13.0 + turn_), hb = H * bit * mix(0.55, 1.0, born);
  vec3 P1 = T1.xyz * hb, P2 = T2.xyz * hb, P3 = T3.xyz * hb; P1.xz = tm * P1.xz; P2.xz = tm * P2.xz; P3.xz = tm * P3.xz;
  /* the stand is combed and blown as one: the higher, the further over, and lower for it */
  vec2 way = lean * (0.7 + 0.6 * fract(dice * 7.0)); vec2 shiver = vec2(sin(phase + dice * 6.28), cos(phase * 1.0 + dice * 17.0)) * shake;
  vec3 hi = vec3(P1.y, P2.y, P3.y) / H; vec3 k_ = hi * hi * H, down = 1.0 - clamp(dot(way, way) * 0.34 * hi, 0.0, 0.5);
  /* A stalk leans, it does not grow: what the wind and the slope push its tip aside is taken from its height, so never much more than that height. The push grows with the square of the height, and on the steep bank of
     the river, where slope, overhang and one's own legs all push one way, flowering stalks were drawn out to ten metres and more, thin lines right across the sky. What leans less than that stands as it stood */
  { vec3 far_ = length(way) * k_, own_ = max(vec3(P1.y, P2.y, P3.y), vec3(1e-4)) * 1.15, more_ = max(far_ - own_, 0.0); k_ *= mix(vec3(1.0), (own_ + own_ * 0.3 * (1.0 - exp(-more_ / (own_ * 0.3)))) / max(far_, vec3(1e-5)), step(own_, far_)); }
  P1.xz += way * k_.x; P2.xz += way * k_.y; P3.xz += way * k_.z + shiver * H; P1.y *= down.x; P2.y *= down.y; P3.y *= down.z;
  float lip = smoothstep(1.05, 1.8, length(lean)); if (lip > 0.01 && !culm && !spike) { P2.y -= lip * H * 0.16; P3.y -= lip * H * (0.55 + 0.5 * fract(dice * 11.0)); }
  vec3 P0 = spike ? P1 : vec3(0.0); float u = 1.0 - t;
  vec3 c = P0 * u * u * u + P1 * 3.0 * u * u * t + P2 * 3.0 * u * t * t + P3 * t * t * t;
  vec3 tg = normalize((P1 - P0) * u * u + (P2 - P1) * 2.0 * u * t + (P3 - P2) * t * t + vec3(0.0, 1e-5, 0.0));
  vec3 base = R + vec3(foot.x, -dot(gxz, foot) / max(sqrt(1.0 - dot(gxz, gxz)), 0.3), foot.y);
  vec3 flat_ = P3 - P0; vec2 dir = normalize(flat_.xz + vec2(1e-4));
  vec3 sd = vec3(-dir.y, 0.0, dir.x); float tw = (dice - 0.5) * 1.5 * (0.4 + t);
  sd = normalize(sd * cos(tw) + cross(tg, sd) * sin(tw));
  vec3 n = normalize(cross(sd, tg)), toCam = normalize(uCamPos - (base + c)), facing = cross(tg, toCam); float fl = length(facing);
  if (fl > 0.06) { facing /= fl; if (dot(facing, sd) < 0.0) facing = -facing; sd = normalize(mix(sd, facing, culm || spike ? 0.95 : clamp((0.5 - abs(dot(n, toCam))) * 1.3, 0.0, 0.6))); n = normalize(cross(sd, tg)); }
  if (dot(n, toCam) < 0.0) n = -n;
  /* blades that are left out farther off leave their breadth to the rest */
  float many = ${BLADES[3]}.0 + ${BLADES[2] - BLADES[3]}.0 * (1.0 - smoothstep(${(LODS[2] * 0.5).toFixed(1)}, ${LODS[2].toFixed(1)}, dB_)) + ${BLADES[1] - BLADES[2]}.0 * (1.0 - smoothstep(${(LODS[1] * 0.5).toFixed(1)}, ${LODS[1].toFixed(1)}, dB_)) + ${BLADES[0] - BLADES[1]}.0 * (1.0 - smoothstep(${(LODS[0] * 0.5).toFixed(1)}, ${LODS[0].toFixed(1)}, dB_));
  float wide = T0.z * mix(0.7, 1.12, smoothstep(0.05, 0.4, H)) * born * (culm ? 1.0 : spike ? mix(1.0, swell, 0.5) : pow(${BLADES[0]}.0 / many, 0.8) * mix(1.0, swell, 0.7));
  wide = max(wide, dB_ * uPixel * (culm ? 0.8 : spike ? 1.0 : mix(1.25, 1.9, smoothstep(10.0, 32.0, dB_)) * mix(0.45, 1.0, smoothstep(0.05, 0.17, H))) * born);      /* never finer than the screen can hold, farther off never near it */
#ifdef CASTER
  wide = max(wide, 0.0085) * born;      /* a stem finer than a point of the map would cast nothing at all */
#endif
  float wt = t > 0.995 ? 0.0 : culm ? 1.0 - 0.4 * t : spike ? sin(3.14159 * clamp(t * 0.8 + 0.12, 0.0, 1.0)) : (1.0 - pow(t, 2.1)) * (0.62 + 0.38 * smoothstep(0.0, 0.3, t));
  vec3 pos = base + c + sd * (side * wide * (1.0 + aBlade.w) * 0.5 * wt); pos.y -= 0.012;
#ifdef CASTER
  gl_Position = uViewProj * vec4(pos, 1.0);
  return;
#endif
  float ao = t < 0.5 ? mix(T1.w, T2.w, smoothstep(0.1, 0.5, t)) : mix(T2.w, T3.w, smoothstep(0.5, 0.95, t));
  /* a tall stand is dark at the foot; short turf has little above it */
  ao = mix(1.0, ao, mix(0.55, 1.0, deep));

  float l0 = dot(col, vec3(0.3, 0.6, 0.1)); vec3 c0 = col * (0.74 + 0.54 * fract(dice * 29.0)) * mix(vec3(0.95, 1.02, 0.94), vec3(1.07, 0.99, 1.0), fract(dice * 5.0));
  if (straw) c0 = mix(c0, vec3(0.178, 0.146, 0.078) * (0.65 + 0.6 * dice), 0.86);
  else if (culm) c0 = mix(c0 * 1.1, vec3(0.2, 0.172, 0.078), 0.35 + 0.5 * t);
  else if (spike) c0 = mix(col * 1.1, mix(vec3(0.2, 0.162, 0.088), vec3(0.15, 0.108, 0.066), step(0.6, hue)), 0.72) * (0.8 + 0.4 * dice);
  else {
    /* pale sheath at the foot, full green in the middle, some tips burnt */
    c0 *= mix(vec3(1.06, 0.9, 0.82), vec3(1.0), smoothstep(0.0, 0.35, t));
    c0 = mix(c0, vec3(0.2, 0.165, 0.085), smoothstep(0.62, 1.0, t) * (dice > 0.72 - 0.3 * dryness ? 0.6 : 0.12));
  }
  float apart = smoothstep(9.0, 34.0, dB_);
  /* How many points of the screen a blade is wide decides how much of itself it may show. Once it is finer than one, every blade for itself is only
     grain that jumps with each step: there it takes the colour, the shade and the lie of its whole tuft, which is what the eye sees of it in truth.
     The drifts from tuft to tuft stay, so the meadow is not flat */
  float fine_ = smoothstep(0.9, 4.2, dB_ * uPixel / T0.z);
  c0 = mix(c0, col * mix(0.90, 1.12, t), max(apart * 0.45, fine_ * 0.86));
  ao = mix(ao, mix(0.42, 1.0, smoothstep(0.0, 0.75, t)), fine_ * 0.75);

  /* the upper half of a blade stands in the sun and the sun shines through it: that fresh, light green over the dark foot is what makes a tuft of it */
  if (!culm && !spike) c0 *= mix(0.95, straw ? 1.35 : 1.62, smoothstep(0.12, 0.72, t)) * mix(vec3(1.0), vec3(0.96, 1.02, 0.86), smoothstep(0.3, 1.0, t));

  vec3 lie = vec3(gxz.x, sqrt(max(1.0 - dot(gxz, gxz), 0.0)), gxz.y);
  /* a tuft is round: its far side from the sun lies in its own shade */
  vec2 sunWay = normalize(uSunDir.xz + vec2(1e-4)), bodyAt = (foot + c.xz * 0.8) / max(0.16 * spread, 0.05); float lit_ = dot(bodyAt, sunWay);
  float self_ = (1.0 - smoothstep(-0.9, 0.5, lit_)) * (1.0 - smoothstep(0.55, 1.05, c.y / H)) * deep;
  vPos = pos;
  vNormal = normalize(n + sd * side * 0.55);
  vGround = normalize(lie + vec3(bodyAt.x, 0.0, bodyAt.y) * 0.16);
  vColor = c0;
  vData = vec4(side, mix(0.16, 1.0, ao) * (1.0 - 0.2 * self_), (culm || spike ? 0.18 : straw ? 0.2 : 0.46) * smoothstep(-0.1, 0.5, t), mix(0.7, 0.94, max(apart * 0.75, fine_)));
  /* The sun reaches into a stand only so far. What stands in it: the way its light has come down through the blades, the tuft next door on the side of the sun,
     and every few steps a thicker clump that lays its shade over all that is behind it. Without these a meadow is one flat green */
  float way_in = exp(-max(H * 1.02 - c.y, 0.0) / max(uSunDir.y, 0.3) * mix(min(1.5, K_tuftWay), K_tuftWay, (1.0 - sk_grassNear(dB_)))), low_ = 1.0 - smoothstep(0.45, 1.2, c.y / H), lying_ = 0.0, clump_ = 0.0;
  lying_ = lying0 * low_; clump_ = clump0 * mix(0.55, 1.0, low_) * deep;
  float near_ = sk_grassNear(dB_);      /* the shared rule (01-gl) */
  vMore = vec2(mix(max(mix(0.15, 1.0, way_in) * mix(0.85, 1.0, smoothstep(0.08, 0.42, ao)) * (1.0 - 0.45 * self_) * (1.0 - mix(0.15, K_tuftLying, (1.0 - sk_grassNear(dB_))) * lying_) * (1.0 - mix(0.15, K_tuftClump, (1.0 - sk_grassNear(dB_))) * clump_), 0.04), mix(K_tuftFoot, 1.12, smoothstep(0.02, 0.45, c.y / H)), near_), mix(0.66, 0.95, apart));
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

  SK.TUFTS = {
    BLADES, LODS, KIND, library, shapes, cut: CUT, plant: PLANT, blade: BLADE, help: HELP,
    keep: [['float', 'what'], ['float', 'H'], ['float', 'spread'], ['float', 'turn_'], ['vec2', 'lean'], ['float', 'phase'], ['float', 'shake'], ['float', 'swell'], ['vec3', 'col'], ['vec2', 'gxz'], ['float', 'deep'], ['float', 'dryness'], ['float', 'hue'], ['float', 'lying0'], ['float', 'clump0']],
    none: 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vPos = vec3(0.0); vNormal = vec3(0.0, 1.0, 0.0); vGround = vec3(0.0, 1.0, 0.0); vColor = vec3(0.0); vData = vec4(0.0); vMore = vec2(0.0)',
  };
})();
