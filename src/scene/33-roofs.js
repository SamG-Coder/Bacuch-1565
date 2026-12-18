/* Roofs. Straw lies in courses: each a bolster a hand and a half thick whose ragged lower edge
   hangs over the one below and throws it into shade. Split shingles lie in rows, each piece its
   own: cupped, cracked, grown with lichen.
   A slope S comes from SK.parts.slope: S.at(x, t, h) with x along the ridge, t metres down, h
   out of the roof; S.L(t), S.R(t) its edges; S.hipL, S.hipR: t -> 1 where that edge is a hip. */
(() => {
  'use strict';
  const SK = window.SK, V = SK.v3, K = SK.kit, A = SK.parts, mix = SK.mix, clamp = SK.clamp, smooth = SK.smooth, n2 = SK.noise2;
  const { rnd, sym, mat } = K, add = V.add, mul = V.scale;

  /* ages of straw: this year's, three winters, ten winters, rotten under the trees */
  const STRAW = { fresh: [1.12, 1.06, 0.98], gold: [0.62, 0.6, 0.58], brown: [0.5, 0.49, 0.49], grey: [0.47, 0.485, 0.52], dark: [0.34, 0.34, 0.35] };

  /* the crown of a straw roof, over the ridge from x = a to c. top(x): height of the ridge line,
     dirs: how each side falls [cos, sin]. kind: 'stakes' pairs of sticks crossed over it, 'pole' the
     same with a long pole in their crutch, 'boards' a cap of split boards */
  const crown = (b, a, c, top, cs, sn, q, o) => {
    const w = o || {}, kind = w.kind || 'stakes';
    const up = (x) => top(x) + 0.18;
    if (kind === 'boards') {
      if (q >= 1) for (const s of [1, -1]) { let x = a - 0.12; while (x < c + 0.1) { const wd = q >= 3 ? rnd(0.12, 0.2) : q === 2 ? 0.5 : 2.4, x1 = Math.min(c + 0.14, x + wd), l = rnd(0.5, 0.64), y = (xx) => up(xx) + 0.13; mat(b, 'shingle', rnd(0.75, 1.25)); K.board(b, [[x + 0.004, y(x) + sym(0.012), 0], [x1 - 0.004, y(x1) + sym(0.012), 0], [x1 - 0.004, y(x1) - l * sn + 0.02, s * l * cs], [x + 0.004, y(x) - l * sn + 0.02, s * l * cs]], [0, cs, s * sn], 0.03); x = x1; } }
    }
    if (q < 1 || kind === 'boards') return;
    const dark = kind === 'pole' ? 0.42 : 0.85, gap = kind === 'pole' ? [0.9, 1.05] : [0.78, 0.9];
    for (let x = a + 0.35; x < c - 0.1; x += rnd(gap[0], gap[1]) * (q >= 2 ? 1 : 1.5)) for (const s of [1, -1]) { const y = up(x) + 0.13, xx = x + s * 0.05, l = rnd(0.82, 0.98), e = rnd(0.2, 0.27) * Math.min(1.15, w.tall || 1), r = rnd(0.03, 0.04), t = rnd(0.62, 0.85) * dark; mat(b, 'log', [t, t * 0.95, t * 0.88]); b.tube([[xx + sym(0.05), y + e * sn, -s * e * cs * 0.8], [xx, y + 0.03, s * 0.02], [xx + sym(0.05), y - l * sn + 0.1, s * (l * cs + 0.08)]], [r * 0.85, r, r * 0.9], { sides: q >= 3 ? 7 : 4, caps: q >= 2 ? 'ab' : 'a' }); }
    if (kind === 'pole') { const pts = []; for (let i = 0; i <= 6; i++) { const x = mix(a + 0.1, c - 0.1, i / 6); pts.push([x, up(x) + 0.2 + sym(0.012), sym(0.02)]); } mat(b, 'log', dark); b.tube(pts, 0.04, { sides: q >= 3 ? 7 : 4, caps: 'ab' }); }
  };

  /* split spruce, row over row. Each piece is cupped or curled by the weather, some have slipped,
     some split to the next row; lichen grows in patches where the sun comes late */
  const shingles = (b, S, q, o) => {
    const w = o || {}, expose = w.expose || 0.28, T = S.rows || (() => { const n = Math.max(2, Math.round(S.len / expose)); return Array.from({ length: n + 1 }, (_, i) => (i / n) * S.len); })(), rows = T.length - 1, ex = S.len / rows, seed = w.seed || 0, base_ = w.tone || [1, 1, 1], shade = S.n[2] < -0.2 || S.n[0] < -0.4 ? 1 : 0.6, nd = mul(S.n, -1);
    const hl = S.hipL || (() => 0), hr = S.hipR || (() => 0);
    /* what shows in the chinks is the row beneath, old wood in shade. Black boards there made black dots crawl over every roof one walked past (tools/lod_lab) */ A.under(b, S, q, -0.03, S.len, 'shingle', 0.7, q >= 3 ? [0.60, 0.70] : [0.78, 0.90]); if (q >= 3) A.under(b, S, q, -0.012, S.len, 'shingle', 0.6, [0.58, 0.58], true);
    /* no two roofs are of one year; and some years ago somebody mended a piece or two with new wood */
    const lot = (k) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, WL = S.R(S.len) - S.L(S.len), flip = S.d[2] + S.d[0] * 0.5 < 0 ? 40 : 0, DUSK = mix(0.84, 1.1, lot(1)), DRY = mix(-0.05, 0.07, lot(2)), fixes = w.expose ? [] : Array.from({ length: Math.round(lot(3 + flip) * 2.4) }, (_, i) => [S.L(S.len) + WL * mix(0.12, 0.88, lot(10 + i * 5 + flip)), S.len * mix(0.2, 0.85, lot(11 + i * 5 + flip)), mix(0.35, 1.1, lot(12 + i * 5)), mix(0.3, 0.9, lot(13 + i * 5)), mix(1.04, 1.1, lot(14 + i * 5))]), fix = (x, t, r) => { for (const [fx, ft, a, c, k] of fixes) if (Math.abs(t - ft) < c && Math.abs(x - fx + sym(0.05) + (n2(r * 2.3, fx, 747) - 0.5) * 0.7) < a) return k; return 1; };
    const tint = (p, k, t) => { const l = (w.lichen === undefined ? 1 : w.lichen) * shade, m = smooth(0.52, 0.7, n2(p[0] / 1.9 + seed * 2, p[2] / 1.6 + p[1] / 1.1, 711) * 0.6 + n2(p[0] / 0.35, p[1] / 0.22 + seed, 713) * 0.4) * l, al_ = V.dot(V.sub(p, S.o), S.u), g = smooth(0.6, 0.85, n2(p[0] / 1.1 + seed, p[1] / 0.9 + p[2], 715)) * l * (0.25 + 0.6 * smooth(0.45, 1, t)), wet = (1 - 0.14 * smooth(0.6, 1, t)) * (0.7 + 0.5 * n2(al_ / 0.6 + seed, t * 1.4, 759)) * (0.74 + 0.5 * n2(al_ / 2.6 + seed, t * 2.6, 761)), warm = (n2(p[0] / 2.6 + seed, p[1] / 1.4, 717) - 0.45) * 0.12; const base = [base_[0] * DUSK * (1 + DRY), base_[1] * DUSK, base_[2] * DUSK * (1 - DRY)]; const c = [base[0] * k * (1 + warm), base[1] * k * (1 + warm * 0.3), base[2] * k * (1 - warm * 0.5)].map((v) => v * 1.12 * wet); return [mix(mix(c[0], k * 1.06, m * 0.3), 0.42 * k, g * 0.6), mix(mix(c[1], k * 1.06, m * 0.3), 0.5 * k, g * 0.6), mix(mix(c[2], k * 0.74, m * 0.3), 0.28 * k, g * 0.6)]; };
    const calm_ = w.expose ? 0.6 : 1, wave = (x, r) => ((n2(x / 1.9 + seed, r * 0.55, 741) - 0.5) * 0.17 + (n2(x / 0.42, r * 1.7 + seed, 743) - 0.5) * 0.05) * calm_;
    if (q >= 2) {
      const fine = q >= 3;
      for (let r = rows - 1; r >= 0; r--) {
        const t0 = Math.max(S.from || 0, T[r] - 0.14), t1 = T[r + 1] + (r === rows - 1 ? 0.06 : 0.015), last = r === rows - 1, /* at a hip they are trimmed to the line of it, as far out as they are thick, and meet the other side's */ over = (f, t) => (f(t) ? (t === t0 ? 0.006 : 0.048) : 0.05), l1 = S.L(t1) - over(hl, t1), r1 = S.R(t1) + over(hr, t1), l0 = Math.min(S.L(t0), l1 + 9) - over(hl, t0), r0 = S.R(t0) + over(hr, t0), rise = fine ? 0.022 + 0.012 * n2(r * 1.7, seed, 745) : -0.016; let x = Math.min(l0, l1) - rnd(0, 0.06); const hi = Math.max(r0, r1);
        while (x < hi) {
          const wd = fine ? (rnd(0, 1) < 0.2 ? rnd(0.16, 0.235) : rnd(0.075, 0.155)) : rnd(0.22, 0.42), a = x + (fine ? rnd(0.001, 0.005) : 0), c = Math.min(x + wd - (fine ? rnd(0.001, 0.005) : 0), hi), luck = rnd(0, 1); x += wd; if (c - a < 0.025) continue; /* no piece missing: a hole showed the black boards under it as a stain */
          const slip = luck < (w.expose ? 0.02 : 0.04) ? rnd(0.04, 0.15) : 0, calm = smooth(0, 0.7, Math.min(hl(t1) ? a - l1 : 9, hr(t1) ? r1 - c : 9)), tip = (wave(a, r) + sym(fine ? 0.024 : 0.03) + slip) * calm + (last ? rnd(-0.03, 0.03) : 0), skew = sym(luck < 0.06 ? 0.045 : 0.014), th = fine ? rnd(0.016, 0.03) : 0.03, curl = luck > 0.91 ? rnd(0.02, luck > 0.975 && !w.expose ? 0.085 : 0.05) : rnd(0, 0.014), cup = sym(luck > 0.86 ? 0.02 : 0.008);
          const X = (v, l, h) => clamp(v, l, h), a0 = X(a, l0, r0), c0 = X(c, l0, r0), a1 = X(a, l1, r1), c1 = X(c, l1, r1); if (c1 - a1 < 0.01 && c0 - a0 < 0.01) continue;
          const low = fine ? 0.004 : -0.024, p0 = S.at(a0, t0, low), p1 = S.at(c0, t0, low), p2 = S.at(c1, t1 + tip + skew, rise + th + curl + cup), p3 = S.at(a1, t1 + tip - skew, rise + th + curl - cup);
          /* each has warped its own way, so each takes the sun a little differently: far off that is what one sees of a shingle roof */ const FN = V.norm(add(S.n, add(mul(S.u, sym(fine ? 0.08 : 0.1) + cup * 2), mul(S.d, sym(fine ? 0.06 : 0.09) - curl * 1.6)))); const K_ = (luck > 0.6 && luck < (w.expose ? 0.612 : 0.622) ? rnd(1.06, 1.14) : luck > 0.4 && luck < 0.45 ? rnd(0.82, 0.9) : fine ? rnd(0.88, 1.08) : rnd(0.86, 1.08)) * fix((a1 + c1) / 2, t1, r), col = tint(p2, K_, t1 / S.len), u0 = rnd(0, 2), v0 = rnd(0, 2), dl = t1 - t0, ao = rnd(0.9, 1);
          if (fine && (curl > 0.0125 || Math.abs(cup) > 0.009)) { const f = 0.62, tm = mix(t0, t1 + tip, f), hm = 0.004 + (rise + th) * f * 0.82, m0 = S.at(mix(a0, a1, f), tm, hm - cup * 0.5), m1 = S.at(mix(c0, c1, f), tm, hm + cup * 0.5); mat(b, 'shingle', col, { ao: ao * 0.8 }); A.face(b, [p0, p1, m1, m0], FN, [[u0, v0], [u0 + wd, v0], [u0 + wd, v0 + dl * f], [u0, v0 + dl * f]]); mat(b, 'shingle', col, { ao }); A.face(b, [m0, m1, p2, p3], FN, [[u0, v0 + dl * f], [u0 + wd, v0 + dl * f], [u0 + wd, v0 + dl], [u0, v0 + dl]]); }
          else { mat(b, 'shingle', col, { ao, flags: fine ? 0 : 64 }); A.face(b, [p0, p1, p2, p3], FN, [[u0, v0], [u0 + wd, v0], [u0 + wd, v0 + dl], [u0, v0 + dl]]); }
          const g2 = add(p2, mul(nd, th)), g3 = add(p3, mul(nd, th)); mat(b, 'endgrain', [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5]); A.face(b, [p3, p2, g2, g3], S.d, undefined, [0.9, 0.9, 0.6, 0.6]);
          if (fine) { if (luck > 0.78) { mat(b, 'shingle', [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55]); const m2 = S.at(c0, t0, 0); A.face(b, [p1, p2, g2, m2], S.u); A.face(b, [p0, p3, g3, S.at(a0, t0, 0)], mul(S.u, -1)); }
            if (luck > 0.7 && luck < 0.82 && wd > 0.11) { /* split from the end upwards */ const xm = mix(a1, c1, rnd(0.3, 0.7)), l = rnd(0.08, 0.2), wq = rnd(0.002, 0.005), h = rise + th + curl + 0.0035, st = Object.assign({}, b.state); b.material('plank_dark', { tint: [0.2, 0.175, 0.15], ao: 0.5 }); A.face(b, [S.at(xm - wq, t1 + tip + 0.001, h), S.at(xm + wq, t1 + tip + 0.001, h), S.at(xm + sym(0.006) + 0.001, t1 + tip - l, h - (rise + th) * l / dl * 0.9), S.at(xm, t1 + tip - l, h - (rise + th) * l / dl * 0.9)], S.n); b.state = st; } }
        }
      }
      /* the laths they are pegged to run out past the verge */
      for (const [E, s, hip] of [[S.L, -1, hl], [S.R, 1, hr]]) if (w.laths !== false) for (let r = 1; r < rows; r += fine ? 1 : 2) { const t = T[r] - 0.05; if (hip(t) || rnd(0, 1) < 0.3) continue; const x = E(t), l = rnd(-0.02, 0.15) + (rnd(0, 1) < 0.12 ? 0.12 : 0), k = rnd(0.5, 0.85), p = S.at(x - s * 0.1, t, -0.035), e = S.at(x + s * (0.05 + l), t + sym(0.012), -0.035 + sym(0.008)); mat(b, 'beam', [k * 1.5, k * 1.42, k * 1.3]); if (fine) b.beam(p, e, 0.05, 0.035, { bevel: 0.006 }); else b.tube([p, e], 0.024, { sides: 4, caps: 'ab' }); }
    } else {
      const n = Math.max(3, Math.round(rows / 2.2)), cols = Math.max(3, Math.min(9, Math.round(WL / 1.7)));
      for (let r = 0; r < n; r++) { const f_ = S.from || 0, t0 = mix(f_, S.len, r / n), t1 = mix(f_, S.len, (r + 1) / n); for (let i = 0; i < cols; i++) { const X = (t, f) => mix(S.L(t), S.R(t), f), f0 = i / cols, f1 = (i + 1) / cols, p = [S.at(X(t0, f0), t0, -0.024), S.at(X(t0, f1), t0, -0.024), S.at(X(t1, f1), t1, 0.012), S.at(X(t1, f0), t1, 0.012)]; mat(b, 'shingle', tint(p[2], rnd(0.8, 1.06) * 0.94 * mix(1, fix(X(t1, (f0 + f1) / 2), t1, r), 0.6), t1 / S.len), { flags: 128 }); const u0 = X(t0, f0), W = X(t0, f1) - X(t0, f0), ky = 0.28 / ex; A.face(b, p, V.norm(add(S.n, add(mul(S.u, sym(0.1)), mul(S.d, sym(0.1))))), [[u0, t0 * ky], [u0 + W, t0 * ky], [u0 + W, t1 * ky], [u0, t1 * ky]]); } }
    }
  };
  /* the ridge of a shingle roof: the weather side's last row stands up past the other */
  const comb = (b, a, c, top, cs, sn, q, o) => {
    const w = o || {}, t0 = w.tone || [1, 1, 1], windy = (w.seed || 0) % 2 ? 1 : -1; if (q < 2) return;
    for (const s of [1, -1]) { let x = a - 0.03; while (x < c + 0.03) { const wd = q >= 3 ? rnd(0.1, 0.2) : 0.6, x1 = Math.min(c + 0.06, x + wd), up = s === windy ? rnd(0.06, 0.085) : 0.0, l = rnd(0.3, 0.36), k = rnd(0.75, 1.2), h = s === windy ? 0.085 : 0.07, p = (xx, d) => [xx, top(xx) + h - d * sn, s * d * cs]; mat(b, 'shingle', t0.map((v) => v * k * 1.1)); K.board(b, [p(x + 0.003, -up), p(x1 - 0.003, -up + sym(0.012)), p(x1 - 0.003, l + sym(0.015)), p(x + 0.003, l + sym(0.015))], [0, cs, s * sn], 0.022); x = x1; } }
  };
  Object.assign(A, { crown, shingles, comb, STRAW });
})();
