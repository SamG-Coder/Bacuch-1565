/* The castle's ramparts. A wall for holding, not for keeping sheep in: thick field stone with a spreading foot, a walk
   along its top behind a breast wall with teeth, boards hung inward where the stone is too narrow to pass, and round
   towers at the two corners an enemy would choose. The lime has mostly come off; it holds on in patches. */
(() => {
  'use strict';
  const SK = window.SK, V = SK.v3, K = SK.kit, A = SK.parts, PI = Math.PI, mix = SK.mix, clamp = SK.clamp, smooth = SK.smooth, n2 = SK.noise2;
  const { rnd, sym, mat } = K, { beam, face } = A, D = SK.models.define;
  const H = 5.3, TH = 1.3, BREAST = 0.8, TOOTH = 1.75, PT = 0.48;      /* the walk's height, the wall's thickness; how high the breast wall and its teeth stand over the walk, how thick they are */
  SK.RAMPART = { H, TH, TOOTH };
  const OLD = [0.7, 0.67, 0.61];      /* lime that has stood five hundred winters: grey, dirty, never paper white */
  const foot = (y) => 0.42 * Math.pow(smooth(2.6, -0.6, y), 1.5), stone = (t) => A.stoneTone().map((v) => v * (t || 1)), CORE = [0.8, 0.73, 0.61];
  const patchy = (u, y, w) => (n2(u * 0.8 + w * 7.7, y * 0.7 + w * 3.1, 967) - 0.5) * 2 + (n2(u * 3.4 + w * 5, y * 3.4, 969) - 0.5) * 0.45 + (n2(u * 8 + w, y * 8, 971) - 0.5) * 0.14;
  /* a slab that sheds the rain, over a tooth or in the gap between two */
  const slab = (b, x, y, z, l, d, q, o) => { mat(b, 'rock', stone(rnd(1.0, 1.3))); K.stone(b, [x + sym(0.012), y, z], [l, 0.13, d], { res: q >= 3 ? 5 : 2, power: 8, rough: 0.2, pitch: (o || 0) + sym(0.03), yaw: sym(0.03), roll: sym(0.025) }); };
  const void_ = (b, S, N, u0, u1, y0, y1, d) => { b.plain('#0c0a08'); face(b, [S(u0, y0, d), S(u1, y0, d), S(u1, y1, d), S(u0, y1, d)], N, undefined, [0.2, 0.2, 0.1, 0.1]); };

  /* ---------- a run of two metres. Its outer side is -z; door: a way through for one man, stooping ---------- */
  const run = (v, door) => (b, q) => {
    const GAP = [door ? { u0: 0.46, u1: 1.54, y0: -0.6, y1: 2.0 } : null].filter(Boolean); b.contactShade(0, 1.1, 0.14);
    for (const s of [1, -1]) {
      const N = [0, 0, s], U = [s, 0, 0], S = (u, y, d) => [s * (u - 1), y, s * (TH / 2 + d + (s < 0 ? foot(y) : foot(y) * 0.35))], top = s < 0 ? H + BREAST : H, w = v + (s > 0 ? 0 : 11), ragged = (y) => Math.min(0.1, (y - 1.5) * 0.3) + (n2(y * 2.6, 4.4, 991) - 0.5) * 0.3;
      const mask = (u, y) => { const m = Math.min(u, 2 - u); return mix(ragged(y) - 0.22, patchy(u, y, w) + [-0.75, -0.95, -0.6, -1.05, -0.85][v] + (s > 0 ? 0.2 : 0) + smooth(0.8, top, y) * 0.5 - smooth(1.6, 0.1, y) * 0.8, smooth(0, 0.5, m)); };
      const ys = [-4.5, -0.6, 0.3, 1.1, 2, top], cut = (y0, y1) => (door && y1 <= 2.001 && y0 >= -0.61 ? [[0, 0.46], [1.54, 2]] : [[0, 2]]);
      for (let i = 0; i + 1 < ys.length; i++) for (const [a, c] of cut(ys[i], ys[i + 1])) { mat(b, q >= 2 ? 'daub_white' : 'stone_rubble', q >= 2 ? CORE : [0.65, 0.68, 0.73]); face(b, [S(a, ys[i], 0), S(c, ys[i], 0), S(c, ys[i + 1], 0), S(a, ys[i + 1], 0)], N, [[a, ys[i]], [c, ys[i]], [c, ys[i + 1]], [a, ys[i + 1]]], [0.65, 0.65, 0.75, 0.75]); }
      const pole = q >= 3 && v !== 2 && !door ? [{ u0: 0.82, u1: 0.97, y0: 2.5, y1: 2.66 }, { u0: 0.86, u1: 1.0, y0: 4.2, y1: 4.35 }] : [];
      if (q >= 1) A.rubble(b, S, N, U, q, { l: 2, y0: -0.6, y1: top + 0.03, mask, tile: true, seed: w * 3.3, rock: 1, eave: 0.6, size: 1.3, lime: OLD, thick: 0.03, holes: GAP, grid: q >= 3 ? 0.14 : undefined });
      
      /* what has come off it lies at the foot, grown into the ground */
      if (q >= 2) for (let i = 0; i < 5 + v * 2; i++) { const r = rnd(0.07, 0.3); mat(b, 'rock', stone()); K.stone(b, [sym(0.95), r * 0.05, s * (TH / 2 + foot(0) + rnd(0.02, 0.3) + (i % 4 === 0 ? rnd(0.1, 0.8) : 0))], [r * rnd(1.2, 1.8), r, r * 1.2], { res: q >= 3 ? 4 : 2, power: 3, rough: 0.3, yaw: rnd(0, 6) }); }
    }
    if (door) { const z = TH / 2 + foot(0.6); for (const e of [-1, 1]) { mat(b, 'stone_rubble', [0.6, 0.55, 0.48]); face(b, [[e * 0.54, -0.6, z], [e * 0.54, -0.6, -z], [e * 0.54, 2.0, -z], [e * 0.54, 2.0, z]], [-e, 0, 0], undefined, [0.45, 0.45, 0.45, 0.45]); if (q >= 2) for (const s of [1, -1]) for (let y = -0.1, j = e > 0 ? 0 : 1; y < 1.95; j++) { const h = Math.min(rnd(0.3, 0.44), 2.0 - y), l = j % 2 ? 0.46 : 0.28; A.block(b, [e * (0.54 + l / 2 - 0.02), y + h / 2, s * (TH / 2 + foot(y) * (s < 0 ? 1 : 0.35) - 0.1)], [l, h - 0.012, 0.36], [1, 0, 0], [0, 0, s]); y += h; } } mat(b, 'stone_rubble', [0.4, 0.37, 0.33]); face(b, [[-0.54, 2.0, z], [0.54, 2.0, z], [0.54, 2.0, -z], [-0.54, 2.0, -z]], [0, -1, 0]); if (q >= 2) for (const s of [1, -1]) beam(b, [-0.9, 2.08, s * (TH / 2 - 0.02)], [0.9, 2.1, s * (TH / 2 - 0.02)], 0.28, 0.2, 0.9, { bevel: 0.02 }); }
    /* the walk: worn flags, and the breast wall's inner face */
    const zi = -TH / 2 + PT; mat(b, q >= 2 ? 'daub_white' : 'stone_rubble', q >= 2 ? CORE : [0.65, 0.68, 0.73]); face(b, [[-1, H, zi], [1, H, zi], [1, H, TH / 2], [-1, H, TH / 2]], [0, 1, 0]); face(b, [[-1, H, zi], [1, H, zi], [1, H + BREAST, zi], [-1, H + BREAST, zi]], [0, 0, 1], undefined, [0.6, 0.6, 0.9, 0.9]); face(b, [[-1, H + BREAST, -TH / 2], [1, H + BREAST, -TH / 2], [1, H + BREAST, zi], [-1, H + BREAST, zi]], [0, 1, 0]);
    if (q >= 2) { A.rubble(b, (u, y, d) => [u - 1, y, zi + d], [0, 0, 1], [1, 0, 0], q, { l: 2, y0: H, y1: H + BREAST + 0.02, tile: true, seed: v * 5 + 2, rock: 1, size: 1.2 }); let x = -1; while (x < 0.97) { let l = rnd(0.4, 0.7); if (1 - x - l < 0.2) l = 1 - x; mat(b, 'rock', stone(0.95)); K.stone(b, [x + l / 2, H + 0.01, (zi + TH / 2) / 2 + 0.05], [l - 0.015, 0.12, TH / 2 - zi + 0.06], { res: q >= 3 ? 4 : 2, power: 9, rough: 0.16, roll: sym(0.02) }); x += l; } }
    /* the tooth, and the sill of the gap beside it. One has lost its head */
    const broken = v === 3, hw = [0.64, 0.6, 0.68, 0.62, 0.66][v], cx = [0.02, -0.04, 0.0, 0.05, -0.02][v], y0 = H + BREAST, y1 = H + (broken ? 1.22 : TOOTH), zo = -TH / 2, zc = (zo + zi) / 2, slit = (v === 1 || v === 4) && q >= 2;
    for (const [N, U, at, l] of [[[0, 0, -1], [-1, 0, 0], (u, y, d) => [cx + hw - u, y, zo - d], 2 * hw], [[0, 0, 1], [1, 0, 0], (u, y, d) => [cx - hw + u, y, zi + d], 2 * hw], [[1, 0, 0], [0, 0, -1], (u, y, d) => [cx + hw + d, y, zi - u], PT], [[-1, 0, 0], [0, 0, 1], (u, y, d) => [cx - hw - d, y, zo + u], PT]]) {
      mat(b, q >= 2 ? 'daub_white' : 'stone_rubble', q >= 2 ? CORE : [0.68, 0.71, 0.76]); face(b, [at(0, y0, 0), at(l, y0, 0), at(l, y1, 0), at(0, y1, 0)], N); if (q >= 2) A.rubble(b, at, N, U, q, { l, y0, y1: y1 + (broken ? 0.12 : 0), seed: v * 9 + l * 3, rock: 1, size: 1.25, lime: OLD, thick: 0.03, mask: broken ? undefined : (u, y) => patchy(u, y, v + 31) - 0.6 - smooth(0.25, 0.05, Math.min(u, l - u)) * 0.6, grid: q >= 3 ? 0.14 : undefined, holes: slit && l > 1 ? [{ u0: l / 2 - 0.06, u1: l / 2 + 0.06, y0: y0 + 0.2, y1: y0 + 0.72 }] : [] }); if (slit && l > 1) void_(b, at, N, l / 2 - 0.055, l / 2 + 0.055, y0 + 0.2, y0 + 0.72, 0.006);
    }
    if (broken) { if (q >= 2) for (let i = 0; i < 9; i++) { const r = rnd(0.1, 0.22); mat(b, 'rock', stone(1.1)); K.stone(b, [cx + sym(hw - 0.1), y1 + rnd(-0.02, 0.16) * (1 - Math.abs(i - 4) / 5), zc + sym(0.12)], [r * 1.7, r, r * 1.4], { res: q >= 3 ? 4 : 2, power: 3.5, rough: 0.3, yaw: rnd(0, 6) }); } else { mat(b, 'rock', stone(1.1)); b.box([cx, y1, zc], [2 * hw, 0.1, PT]); } }
    else if (q >= 2) { slab(b, cx - hw / 2 - 0.02, y1 + 0.05, zc, hw + 0.06, PT + 0.22, q, -0.1); slab(b, cx + hw / 2 + 0.02, y1 + 0.06, zc, hw + 0.06, PT + 0.22, q, -0.1); } else { mat(b, 'rock', stone(1.15)); b.box([cx, y1 + 0.05, zc], [2 * hw + 0.1, 0.13, PT + 0.2]); }
    const l0 = cx - hw + 1, l1 = 1 - cx - hw; if (q >= 2) { slab(b, -1 + l0 / 2, y0 + 0.03, zc, l0 + 0.02, PT + 0.14, q, -0.12); slab(b, 1 - l1 / 2, y0 + 0.03, zc, l1 + 0.02, PT + 0.14, q, -0.12); }
  };
  for (const v of [0, 1, 2, 3, 4]) D('cwall' + v, run(v), { reach: [20, 85] });
  D('cpostern', run(2, true), { reach: [20, 85] });

  /* boards hung on the court side, on beams let into the wall, so that two can pass */
  D('cwalk', (b, q) => {
    const z0 = TH / 2 - 0.25, z1 = TH / 2 + 1.0, y = H - 0.02; for (const x of q >= 2 ? [-0.55, 0.5] : [0]) { beam(b, [x, y - 0.16, z0], [x + sym(0.02), y - 0.16 + sym(0.02), z1 + 0.08], 0.17, 0.19, 0.95, { bevel: 0.016 }); beam(b, [x, y - 1.15, TH / 2 - 0.02], [x, y - 0.24, z1 - 0.2], 0.13, 0.13, 0.95, { bevel: 0.012 }); }
    if (q < 2) { mat(b, 'plank', 0.8); b.box([0, y - 0.03, (TH / 2 + z1) / 2], [2, 0.06, z1 - TH / 2]); return; }
    let z = TH / 2 + 0.02, i = 0; while (z < z1 - 0.04) { const w = Math.min(rnd(0.18, 0.27), z1 - z), c = A.boardTone(i * 3 + 1, 23, 1.0, 0.05); K.plank(b, [-1.0 + sym(0.01), y - 0.03 + sym(0.008), z + w / 2], [1.0 + sym(0.01), y - 0.03 + sym(0.008), z + w / 2], [0, 1, 0], w - 0.012, 0.055, { tone: c, bow: 0.008, segs: 2 }); z += w; i++; }
    beam(b, [0.5, y - 0.2, z1], [0.5 + sym(0.03), y + 1.02, z1 + 0.02], 0.11, 0.11, 0.95, { bevel: 0.012 }); for (const h of [0.52, 0.96]) { mat(b, 'log', rnd(0.75, 0.95)); K.hewn(b, [-1.02, y + h + sym(0.012), z1 + 0.05], [1.02, y + h + sym(0.012), z1 + 0.05], 0.042, { sides: 7, step: 0.6 }); }
  }, { reach: [22, 80] });
  /* the stair up to it: two strings against the wall, treads worn in the middle */
  D('cstair', (b, q) => {
    const n = 17, rise = (H - 0.05) / n, go = 0.3, z0 = TH / 2 + 0.16, z1 = z0 + 0.92, X = (i) => (n / 2 - i) * go; for (const z of [z0, z1]) beam(b, [X(0) + 0.18, -0.1, z], [X(n) - 0.05, H - 0.16, z], 0.09, 0.26, 0.95, { bevel: 0.012 });
    for (let i = 0; i < n; i++) { const y = (i + 1) * rise - 0.04, x = X(i + 0.5); if (q >= 2) K.plank(b, [x, y, z0 - 0.06], [x + sym(0.01), y, z1 + 0.06], [0, 1, 0], 0.29, 0.05, { tone: A.boardTone(i, 31, 1.0, 0.05), bow: 0.006, segs: 2 }); else { mat(b, 'plank', 0.8); b.box([x, y, (z0 + z1) / 2], [0.29, 0.05, 1]); } }
    if (q >= 2) { for (const i of [0.4, 8, 15.6]) { const y = i * rise; beam(b, [X(i), y - 0.1, z1 + 0.06], [X(i) + sym(0.02), y + 1.0, z1 + 0.08], 0.1, 0.1, 0.95, { bevel: 0.012 }); } mat(b, 'log', 0.85); K.hewn(b, [X(0), 0.98, z1 + 0.1], [X(n) + 0.1, H + 0.86, z1 + 0.1], 0.045, { sides: 7, step: 0.6 }); for (const i of [6, 12]) beam(b, [X(i), -0.3, z1 - 0.02], [X(i), i * rise - 0.16, z1 - 0.02], 0.15, 0.15, 0.95, { bevel: 0.014 }); }
  }, { reach: [22, 80] });

  /* where two runs meet: big stones laid long and short, and the corner's own tooth */
  D('cpier', (b, q) => {
    const R = 0.74, side = (k, hgt, y0, Rz, cz) => { const a = (k * PI) / 2, N = [Math.sin(a), 0, Math.cos(a)], U = [Math.cos(a), 0, -Math.sin(a)], rn = k % 2 ? R : Rz, ru = k % 2 ? Rz : R, S = (u, y, d) => { const t = y0 < 1 ? foot(y) * (k === 2 ? 1 : 0.5) : 0, e = u - ru; return [U[0] * e * (1 + t / ru) + N[0] * (rn + d + t), y, cz + U[2] * e * (1 + t / ru) + N[2] * (rn + d + t)]; };
      for (const [p, r] of y0 < 1 ? [[-4.5, -0.6], [-0.6, 0.4], [0.4, 1.4], [1.4, hgt]] : [[y0, hgt]]) { mat(b, q >= 2 ? 'daub_white' : 'stone_rubble', q >= 2 ? CORE : [0.66, 0.70, 0.75]); face(b, [S(0, p, 0), S(2 * ru, p, 0), S(2 * ru, r, 0), S(0, r, 0)], N); } if (q < 2) return; A.rubble(b, S, N, U, q, { l: 2 * ru, y0: Math.max(-0.6, y0), y1: hgt, seed: k * 9 + 4 + y0, rock: 1, size: 1.3, skip: (u) => Math.abs(u - ru) > ru - 0.14 });
      let y = Math.max(-0.6, y0), j = k; while (y < hgt - 0.05) { const h = Math.min(rnd(0.3, 0.44), hgt - y), l = j % 2 ? 0.56 : 0.3; A.block(b, S(l / 2 - 0.03, y + h / 2, -0.11), [l, h - 0.014, 0.32], U, N); y += h; j++; } };
    b.contactShade(0, 1.0, 0.12); for (let k = 0; k < 4; k++) side(k, H + 0.06, -4.5, R, 0); mat(b, 'rock', stone(1)); b.box([0, H + 0.05, 0], [2 * R - 0.05, 0.06, 2 * R - 0.05]);
    for (let k = 0; k < 4; k++) side(k, H + TOOTH + 0.12, H, 0.3, -R + 0.3); if (q >= 2) { slab(b, -0.37, H + TOOTH + 0.19, -R + 0.3, 0.8, 0.86, q, -0.08); slab(b, 0.38, H + TOOTH + 0.2, -R + 0.3, 0.8, 0.86, q, -0.08); } else { mat(b, 'rock', stone(1.15)); b.box([0, H + TOOTH + 0.18, -R + 0.3], [1.56, 0.13, 0.8]); }
  }, { reach: [20, 85] });

  /* ---------- the round towers: the wall's own stone, a timbered top under a cone of shingles ---------- */
  D('cturret', (b, q) => {
    const R = 2.75, h1 = 8.1, h2 = 9.7, round = 2 * PI * R, fl = (y) => 0.65 * Math.pow(smooth(3.4, -0.6, y), 1.4); b.contactShade(0, 1.2, 0.14);
    /* the stone goes round in one piece: u is measured along the curve, and the face turns with it */
    const turn = (u) => { const a = u / R; return [[Math.sin(a), 0, Math.cos(a)], [Math.cos(a), 0, -Math.sin(a)]]; }, S = (u, y, d) => { const a = u / R, r = R + fl(y) + d; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    const parts = q >= 3 ? 96 : q === 2 ? 48 : 24, loops = []; for (let k = 0; k < 14; k++) { const c = ((k + 0.5) / 14) * round; if (k % 3 === 0) loops.push({ u0: c - 0.07, u1: c + 0.07, y0: 2.6 + (k % 2) * 1.7, y1: 3.4 + (k % 2) * 1.7 }); else if (k % 5 === 1) loops.push({ u0: c - 0.22, u1: c + 0.22, y0: 6.3, y1: 7.0 }); }
    const lines = (v, more) => [...v, ...(q >= 2 ? more : [])].sort((m, z) => m - z).filter((m, i, l) => !i || m - l[i - 1] > 1e-4), us = lines(Array.from({ length: parts + 1 }, (_, i) => (i / parts) * round), loops.flatMap((h) => [h.u0, h.u1])), ys = lines([-5, -0.6, 0.1, 0.8, 1.6, 2.5, 3.4, h1], loops.flatMap((h) => [h.y0, h.y1]));
    mat(b, q >= 2 ? 'daub_white' : 'stone_rubble', q >= 2 ? CORE : [0.66, 0.69, 0.74]);
    const hoops = ys.map((y) => us.map((u) => b.vertex(S(u, y, 0), turn(u)[0], u, y, 1, 0)));
    for (let k = 0; k + 1 < ys.length; k++) for (let i = 0; i + 1 < us.length; i++) { const um = (us[i] + us[i + 1]) / 2, ym = (ys[k] + ys[k + 1]) / 2; if (q >= 2 && loops.some((h) => um > h.u0 && um < h.u1 && ym > h.y0 && ym < h.y1)) continue; const [p, r] = [hoops[k], hoops[k + 1]]; b.index(p[i], p[i + 1], r[i + 1]).index(p[i], r[i + 1], r[i]); }
    /* the openings go right into the wall, splayed a little, and it is night behind them */
    if (q >= 2) for (const h of loops) { const c = (h.u0 + h.u1) / 2, [N, U] = turn(c), w = (h.u1 - h.u0) / 2, D_ = 0.55, p = (e, y, d) => V.add(S(c, y, d), V.scale(U, e * (d < -0.1 ? w * 1.5 : w))); mat(b, 'daub_white', [0.62, 0.56, 0.46]);
      for (const e of [-1, 1]) face(b, [p(e, h.y0, 0), p(e, h.y1, 0), p(e, h.y1, -D_), p(e, h.y0, -D_)], V.scale(U, -e), undefined, [0.75, 0.75, 0.15, 0.15]); face(b, [p(-1, h.y0, 0), p(1, h.y0, 0), p(1, h.y0, -D_), p(-1, h.y0, -D_)], [0, 1, 0], undefined, [0.8, 0.8, 0.2, 0.2]); face(b, [p(-1, h.y1, 0), p(1, h.y1, 0), p(1, h.y1, -D_), p(-1, h.y1, -D_)], [0, -1, 0], undefined, [0.6, 0.6, 0.1, 0.1]);
      mat(b, 'coal', 0.25); face(b, [p(-1, h.y0, -D_), p(1, h.y0, -D_), p(1, h.y1, -D_), p(-1, h.y1, -D_)], N, undefined, [0.05, 0.05, 0.02, 0.02]); }
    /* the last two metres lead back into the first, so no line shows where the round closes */
    const spot = (u, y) => { const k = smooth(round - 2, round, u); return mix(patchy(u, y, 41), patchy(u - round, y, 41), k) - 0.62 + smooth(1.5, h1, y) * 0.55 - smooth(1.8, 0.2, y) * 0.8; };
    if (q >= 1) A.rubble(b, S, turn(0)[0], turn(0)[1], q, { l: round, turn, tile: 1, y0: -0.6, y1: h1, seed: 5, rock: 1, size: 1.35, holes: loops, eave: 1, grid: q >= 3 ? 0.13 : undefined, lime: OLD, thick: 0.03, mask: spot });
    for (const o of loops) { const c = (o.u0 + o.u1) / 2, [N, U] = turn(c), F = (u, y, d) => V.add(S(c, y, d), V.scale(U, u - c)); if (q < 2) void_(b, F, N, o.u0, o.u1, o.y0, o.y1, 0.006); if (q >= 2) { A.block(b, F(c, o.y1 + 0.1, -0.06), [o.u1 - o.u0 + 0.34, 0.18, 0.26], U, N); A.block(b, F(c, o.y0 - 0.09, -0.05), [o.u1 - o.u0 + 0.3, 0.14, 0.28], U, N); for (const e of [-1, 1]) A.block(b, F(c + e * ((o.u1 - o.u0) / 2 + 0.08), (o.y0 + o.y1) / 2, -0.06), [0.16, o.y1 - o.y0 + 0.02, 0.26], U, N); } }
    /* the top storey: boards on a ring of beams that stick out over the stone, a dark gap to shoot from under the eaves */
    const n = q >= 2 ? 28 : 20, half = PI / n, r2 = R + 0.42, l2 = 2 * r2 * Math.tan(half);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * PI, N = [Math.sin(a), 0, Math.cos(a)], U = [Math.cos(a), 0, -Math.sin(a)];
      const T = (u, y, d) => [N[0] * (r2 + d) + U[0] * (u - l2 / 2), y, N[2] * (r2 + d) + U[2] * (u - l2 / 2)]; if (q >= 2 && k % 2 === 0) beam(b, [N[0] * (R - 0.4), h1 - 0.06, N[2] * (R - 0.4)], [N[0] * (r2 + 0.16), h1 - 0.06, N[2] * (r2 + 0.16)], 0.18, 0.22, 0.95, { bevel: 0.016 });
      mat(b, 'plank_dark', 0.35); face(b, [T(0, h1 + 0.02, -0.05), T(l2, h1 + 0.02, -0.05), T(l2, h2, -0.05), T(0, h2, -0.05)], N); face(b, [T(0, h1 + 0.02, 0.02), T(l2, h1 + 0.02, 0.02), [U[0] * l2 / 2 + N[0] * (R - 0.3), h1 + 0.02, U[2] * l2 / 2 + N[2] * (R - 0.3)], [-U[0] * l2 / 2 + N[0] * (R - 0.3), h1 + 0.02, -U[2] * l2 / 2 + N[2] * (R - 0.3)]], [0, -1, 0]);
      if (q >= 2) { const m = 4, w = l2 / m; for (let i = 0; i < m; i++) { const u = i * w, gap = k % 4 === 0 && (i === 1 || i === 2), c = A.boardTone(k * 4 + u, 37, 1.0, 0.05), y0 = h1 - 0.16 - rnd(0, 0.09); for (const [p, r] of gap ? [[y0, h1 + 0.62], [h2 - 0.42, h2]] : [[y0, h2]]) K.plank(b, T(u + w / 2, p, 0), T(u + w / 2, r, 0), N, w - 0.006, 0.045, { tone: c, bow: 0.006, segs: 2 }); } beam(b, T(-0.015, h2 - 0.08, 0.06), T(l2 + 0.015, h2 - 0.08, 0.06), 0.1, 0.16, 0.95, { bevel: 0.012 }); beam(b, T(-0.015, h1 + 0.1, 0.06), T(l2 + 0.015, h1 + 0.1, 0.06), 0.08, 0.14, 0.95, { bevel: 0.012 }); }
      const E = r2 + 0.55, top = h2 + 5.1, len = Math.hypot(E, top - h2 + 0.45), P = A.slope([0, top, 0], U, V.norm([N[0] * E, -(top - h2 + 0.45), N[2] * E]), len, (t) => -Math.max(0.02, (t ? t / len : 0) * E * Math.tan(half) * 1.004), (t) => Math.max(0.02, (t ? t / len : 0) * E * Math.tan(half) * 1.004), 0); A.shingles(b, P, q, { seed: 90, tone: [0.93, 0.92, 0.92] });
    }
    mat(b, 'iron', 0.9); b.lathe([0, 14.55, 0], [[0.2, 0], [0.26, 0.12], [0.13, 0.32], [0.05, 0.42], [0.1, 0.56], [0.1, 0.66], [0.03, 0.78], [0.016, 1.7], [0.002, 1.8]], { sides: 12 }); if (q >= 2) { b.beam([-0.05, 16.0, 0], [0.52, 16.0, 0], 0.014, 0.2, {}); }
  }, { reach: [30, 120] });

  /* ---------- the line it takes over the rock, and everything set along it ---------- */
  SK.module({ name: 'ramparts', label: 'the castle wall', order: 35, build({ land, layout: L }) {
    const C = L.crag, ring = L.castleRing, put = SK.models.put, y = land.height(C.x, C.z) - 0.15; if (!ring) return; const near = (x, z, r) => L.castleTowers.some((t) => Math.hypot(t[0] - x, t[1] - z) < r);
    /* what stands close to the wall inside: there the boards stop */
    const built = [[-12.5, -3.5, 8.2], [12.5, -8, 8.4], [20, 6, 4.2], [-14, 8.2, 3.6], [0.6, 14.4, 4.4]], free = (x, z) => !built.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2]) && !near(x, z, 3.5); let stair = false;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], c = ring[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(l / 2), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, yaw = Math.atan2(-uz, ux), inx = Math.sin(yaw), inz = Math.cos(yaw);
      for (let k = 0; k < n; k++) { const t = ((k + 0.5) / n) * l, x = a[0] + ux * t, z = a[1] + uz * t; if (near(x, z, 2.2)) continue; const gate = Math.hypot(x - 1, z + 17.1) < 1.05, w = { x: C.x + x, y, z: C.z + z, yaw, sx: l / n / 2 }; put(gate ? 'cpostern' : 'cwall' + [0, 4, 1, 0, 3, 1, 4, 2, 1][Math.floor(SK.hash2(i, k, 3) * 9)], w); if (!gate) SK.colliders.addBox(C.x + x, C.z + z, l / n, 1.5, yaw); if (free(x + inx * 1.2, z + inz * 1.2)) put('cwalk', w); }
      const s = l * 0.5, sx = a[0] + ux * s, sz = a[1] + uz * s; if (!stair && l > 11 && free(sx + inx * 2.6, sz + inz * 2.6) && free(sx + ux * 3 + inx * 2.6, sz + uz * 3 + inz * 2.6) && free(sx - ux * 3 + inx * 2.6, sz - uz * 3 + inz * 2.6)) { stair = true; put('cstair', { x: C.x + sx + inx * 1.0, y, z: C.z + sz + inz * 1.0, yaw }); SK.colliders.addBox(C.x + sx + inx * 2.1, C.z + sz + inz * 2.1, 5.4, 1.1, yaw); }
      if (i < ring.length - 1 && !near(c[0], c[1], 1)) { const p = ring[i + 1]; put('cpier', { x: C.x + c[0], y, z: C.z + c[1], yaw: Math.atan2(-(p[1] - a[1]), p[0] - a[0]) }); SK.colliders.addCircle(C.x + c[0], C.z + c[1], 0.9); }
    }
    for (const [x, z] of L.castleTowers) { put('cturret', { x: C.x + x, y, z: C.z + z, yaw: 0.3 + x }); SK.colliders.addCircle(C.x + x, C.z + z, 3.1); }
  } });
})();
