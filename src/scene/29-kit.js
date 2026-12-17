/* The small wooden and stone kit the cabin is dressed with: hewn logs, dressed stone, boards,
   shingles, straw, straps, and the props that stand in the yard (barrel, bench, lantern, well,
   woodpile, chopping block, wattle fence). Every builder takes a mesh builder `b` and works in
   LOCAL space: the ground is y = 0 at the origin, y is up, and the caller places the result
   with b.push({ at, yaw }). Nothing here reads land heights, plots, colliders or the cabin's
   constants. Contact shade is a builder state, so the caller sets it (b.contactShade).

   SK.kit.setDetail(v) lowers the tessellation: 1 is the original, 0.5 is about a third of
   the triangles for the props that use it. The random stream is shared and reseeded with
   SK.kit.seed(n). */
(() => {
  'use strict';
  const SK = window.SK;
  const V = SK.v3;
  const TAU = Math.PI * 2;

  /* ---------- small helpers ---------- */
  let R = SK.rng(14031);
  let detail = 1;
  const seed = (n) => { R = SK.rng(n); };
  const setDetail = (v) => { detail = SK.clamp(v, 0.2, 1); };
  /* a segment count at the current detail, never below `min` (and never above n) */
  const lod = (n, min) => Math.max(Math.min(n, min === undefined ? 2 : min), Math.round(n * detail));
  const rnd = (a, b) => a + (b - a) * R();
  const sym = (a) => (R() * 2 - 1) * a;
  const noise = (x, y, s) => SK.noise2(x, y, s);
  const setTint = (b, r, g, bl) => { b.state.tint = [r, g, bl].map((v) => SK.clamp(Math.round(v * 127.5), 0, 255)); };
  const mat = (b, name, t, o) => { const k = t === undefined ? 1 : t; return b.material(name, Object.assign({ tint: Array.isArray(k) ? k : [k, k, k] }, o || {})); };

  /* a grid of points becomes a surface; each triangle is wound to face its normal */
  const sheet = (b, rows, cols, at) => {
    const ids = [], pts = [];
    for (let i = 0; i <= rows; i++) {
      const row = [], prow = [];
      for (let j = 0; j <= cols; j++) {
        const q = at(i, j);
        if (q.tint) setTint(b, q.tint[0], q.tint[1], q.tint[2]);
        row.push(b.vertex(q.p, q.n, q.u, q.v, q.ao === undefined ? 1 : q.ao, 0));
        prow.push(q);
      }
      ids.push(row); pts.push(prow);
    }
    const tri = (a, c, d, qa, qc, qd) => {
      const g = V.cross(V.sub(qc.p, qa.p), V.sub(qd.p, qa.p));
      const n = V.add(V.add(qa.n, qc.n), qd.n);
      if (V.dot(g, n) >= 0) b.index(a, c, d); else b.index(a, d, c);
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      tri(ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], pts[i][j], pts[i][j + 1], pts[i + 1][j + 1]);
      tri(ids[i][j], ids[i + 1][j + 1], ids[i + 1][j], pts[i][j], pts[i + 1][j + 1], pts[i + 1][j]);
    }
  };

  /* a hewn log from p0 to p1: never quite round or straight, its outer face dressed flat,
     the ends chamfered and showing their rings. opts: sides, step, seed, bow, swell, taper,
     flat (a unit vector: the face dressed off), ao (fn of point), caps ('ab', 'a', 'b', ''),
     endLayer, draw {u0, v0, turn}, part [from, to] (0..1) to leave out a span of the log,
     room {along, axis, at, sign, lo, hi, face} to dress the inside face of a room */
  const hewn = (b, p0, p1, r, o) => {
    const q = o || {};
    const axis = V.sub(p1, p0), L = V.len(axis), a = V.norm(axis);
    if (L < 0.02) return;
    const s = V.norm(V.cross(Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a)), u = V.cross(a, s);
    const sides = lod(q.sides || 16, 4), step = (q.step || 0.2) / detail, n = Math.max(2, Math.ceil(L / step));
    const sd = q.seed === undefined ? Math.floor(R() * 997) : q.seed;
    const cham = Math.min(0.03, r * 0.28) / L;
    const ts = [0, cham];
    for (let i = 1; i < n; i++) ts.push(i / n);
    ts.push(1 - cham, 1);
    const ao = q.ao || (() => 1);
    const u0 = q.draw ? q.draw.u0 : R() * 4, v0 = q.draw ? q.draw.v0 : R() * 2;
    /* part [from, to] (0..1) leaves out the rest of the same log, as where a door is cut */
    const along = q.part ? [q.part[0], ...ts.filter((t) => t > q.part[0] + 1e-4 && t < q.part[1] - 1e-4), q.part[1]] : ts;
    const upright = [SK.MAT.bark_oak, SK.MAT.bark_spruce, SK.MAT.bark_birch].some((m) => m && m.layer === b.state.layer);
    const rings = along.map((t) => {
      const end = t === 0 || t === 1;
      const bowS = (noise(t * L * 0.9, sd * 0.37, 71) - 0.5) * (q.bow === undefined ? 0.03 : q.bow);
      const bowU = (noise(t * L * 0.8, sd * 0.51, 73) - 0.5) * (q.bow === undefined ? 0.022 : q.bow * 0.7);
      const c = V.add(V.add(V.lerp(p0, p1, t), V.scale(s, bowS)), V.scale(u, bowU));
      const rr = r * (1 + (noise(t * L * 1.6, sd, 75) - 0.5) * (q.swell === undefined ? 0.13 : q.swell)) * (1 + (q.taper || 0) * (0.5 - t));
      const ring = [], pos = [];
      for (let k = 0; k <= sides; k++) {
        const ang = ((k % sides) / sides) * TAU;
        const dir = V.add(V.scale(s, Math.cos(ang)), V.scale(u, Math.sin(ang)));
        let rk = rr * (1 + (noise((k % sides) * 0.9 + sd, t * L * 3.4, 77) - 0.5) * 0.1);
        if (q.flat) { const f = Math.max(0, V.dot(dir, q.flat)); rk *= 1 - 0.17 * f * f * f; }
        const p = V.add(c, V.scale(dir, rk * (end ? 0.86 : 1)));
        /* inside a room the logs are dressed flat (the crossed ends outside stay round) */
        const room = q.room;
        if (room) {
          const face = room.face === undefined ? 0.115 : room.face;
          if (p[room.along] > room.lo && p[room.along] < room.hi && (p[room.axis] - room.at) * room.sign > face) p[room.axis] = room.at + room.sign * face;
        }
        const nn = end ? V.norm(V.add(dir, V.scale(a, t === 0 ? -0.9 : 0.9))) : dir;
        ring.push(upright ? b.vertex(p, nn, v0 + (k / sides) * TAU * r, u0 + t * L, ao(p), 0) : b.vertex(p, nn, u0 + t * L, v0 + (k / sides) * TAU * r, ao(p), 0));
        pos.push(p);
      }
      return { ring, pos, c };
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const A = rings[i].ring, B = rings[i + 1].ring;
      b.index(A[k], A[k + 1], B[k + 1]).index(A[k], B[k + 1], B[k]);
    }
    if (q.checks && detail > 0.9 && rings.length > 4) checks(b, rings, sides, q.flat || [0, 0, 1], q.checks);
    const caps = q.caps === undefined ? 'ab' : q.caps;
    if (!caps) return;
    const keep = b.state.layer;
    b.state.layer = q.endLayer === undefined ? SK.MAT.endgrain.layer : q.endLayer;
    /* an end cut years ago has gone grey, each in its own time */
    const was = b.state.tint.slice(); if (q.old !== false && q.endLayer === undefined) { const k = rnd(0.5, 0.92), g = (was[0] + was[1] + was[2]) / 3, f = rnd(0.35, 0.95); b.state.tint = was.map((v, i) => SK.clamp(Math.round(SK.mix(v, g * [1.0, 1.0, 1.02][i], f) * k), 0, 255)); }
    const turn = q.draw ? q.draw.turn : R() * TAU, cs = Math.cos(turn), sn = Math.sin(turn);
    for (const which of caps) {
      const ringo = which === 'a' ? rings[0] : rings[rings.length - 1];
      const out = which === 'a' ? V.scale(a, -1) : a;
      const uvOf = (p) => { const d = V.sub(p, ringo.c); const x = V.dot(d, s), y = V.dot(d, u); return [0.25 + (x * cs - y * sn) * 1.12, 0.25 + (x * sn + y * cs) * 1.12]; };
      const centre = b.vertex(V.add(ringo.c, V.scale(out, 0.006)), out, 0.25, 0.25, ao(ringo.c), 0);
      const first = b.n;
      for (let k = 0; k <= sides; k++) { const p = ringo.pos[k], t = uvOf(p); b.vertex(p, out, t[0], t[1], ao(p), 0); }
      for (let k = 0; k < sides; k++) if (which === 'a') b.index(centre, first + k + 1, first + k); else b.index(centre, first + k, first + k + 1);
      /* drying splits it from the heart outwards */
      if (detail > 0.9 && r > 0.07) { const st = Object.assign({}, b.state), n = 1 + Math.floor(R() * 3.2); b.material('plank_dark', { tint: [0.2, 0.175, 0.15], ao: 0.5 }); for (let i = 0; i < n; i++) { const g = R() * TAU, l = r * rnd(i ? 0.3 : 0.72, i ? 0.7 : 0.84), w = rnd(0.004, i ? 0.007 : 0.013), d = V.add(V.scale(s, Math.cos(g)), V.scale(u, Math.sin(g))), e = V.cross(a, d), c0 = V.add(ringo.c, V.scale(out, 0.009)), p = V.add(c0, V.add(V.scale(d, l), V.scale(e, sym(0.012)))), f = r * rnd(0, 0.12), q0 = V.add(V.add(c0, V.scale(d, f)), V.scale(e, w * 0.3)), q1 = V.add(V.add(c0, V.scale(d, f)), V.scale(e, -w * 0.3)), m = V.add(p, V.scale(e, w * 0.5)), m1 = V.add(p, V.scale(e, -w * 0.5)); for (const t of [[q0, q1, m], [q1, m1, m]]) { const nn = V.cross(V.sub(t[1], t[0]), V.sub(t[2], t[0])); if (V.dot(nn, out) > 0) b.tri(t[0], t[1], t[2]); else b.tri(t[0], t[2], t[1]); } } b.state = st; }
    }
    b.state.layer = keep; b.state.tint = was;
  };

  /* long drying cracks in a log's face. rings: what hewn built; dir: the side one sees */
  const checks = (b, rings, sides, dir, n) => {
    const st = Object.assign({}, b.state); b.material('plank_dark', { tint: [0.2, 0.175, 0.15], ao: 0.5 });
    for (let c = 0; c < n; c++) {
      let best = 0, bd = -9; const aim = V.norm([dir[0], dir[1] + sym(0.55), dir[2]]); for (let k = 0; k < sides; k++) { const m = V.scale(V.add(rings[1].pos[k], rings[1].pos[k + 1]), 0.5), d = V.dot(V.norm(V.sub(m, rings[1].c)), aim); if (d > bd) { bd = d; best = k; } }
      const len = rings.length - 1, i0 = 1 + Math.floor(R() * Math.max(1, len - 3)), i1 = Math.min(len - 1, i0 + 1 + Math.floor(R() * 4)), f = rnd(0.2, 0.8), w = rnd(0.02, 0.055); let last = null;
      for (let i = i0; i <= i1; i++) { const r = rings[i], k = best, wd = (i === i0 || i === i1 ? 0.003 : w), ff = f + sym(0.1), at = (g) => { const p = V.lerp(r.pos[k], r.pos[k + 1], SK.clamp(g, 0, 1)); return V.add(p, V.scale(V.norm(V.sub(p, r.c)), 0.0025)); }, now = [at(ff - wd), at(ff + wd)]; if (last) { const n0 = V.norm(V.sub(now[0], r.c)), g = V.cross(V.sub(now[0], last[0]), V.sub(now[1], last[0])); if (V.dot(g, n0) > 0) b.quad(last[0], now[0], now[1], last[1]); else b.quad(last[0], last[1], now[1], now[0]); } last = now; }
    }
    b.state = st;
  };

  /* an irregular dressed or field stone: a rounded block pushed about by noise.
     opts: res (faces are res x res, lowered by detail), power, rough, yaw, pitch, roll,
     skipBottom */
  /* Real stones, cut down from scans (02b-stones.js), fitted to the size asked for and swelled a little towards its corners, so that
     courses close up as a mason would have had them close */
  const clamp_ = SK.clamp;
  const REAL = SK.SMALL_STONES.map((r) => ({ s: r.s, l: r.l.map(([v, n, t]) => { const u = (x) => Uint8Array.from(atob(x), (ch) => ch.charCodeAt(0)), V_ = new Int8Array(u(v).buffer), N_ = new Int8Array(u(n).buffer); return { v: V_, n: N_, t: u(t), c: V_.length / 3 }; }) }));
  const stone = (b, c, size, o) => {
    const q = o || {};
    if (!q.old) {
      const power = q.power || 3.6, half = size.map((v) => v / 2), long = half[0] >= half[2] ? 0 : 2, side = 2 - long, big = Math.max(...half), want = [1, half[1] / half[long], half[side] / half[long]];
      /* of three picked at random the one whose build is nearest */
      let R_ = null, bd = 1e9; for (let i = 0; i < 3; i++) { const r = REAL[Math.floor(R() * REAL.length)], e = Math.abs(r.s[1] - want[1]) + Math.abs(r.s[2] - want[2]); if (e < bd) { bd = e; R_ = r; } } void big;
      const M = R_.l[detail > 0.9 && (q.res || 5) > 2 ? 0 : 1], f = [R() < 0.5 ? -1 : 1, R() < 0.5 ? -1 : 1, R() < 0.5 ? -1 : 1], flip = f[0] * f[1] * f[2] * (long ? -1 : 1) < 0, close = q.close === undefined ? clamp_((power - 2) * 0.17, 0.12, 0.5) : q.close, ids = [], keep = [];
      b.push({ at: c, yaw: q.yaw || 0, pitch: q.pitch || 0, roll: q.roll || 0 }); const du = R() * 3, dv = R() * 3; if (b.state.layer === SK.MAT.rock.layer) b.state.flags = (b.state.flags & 63) | ((1 + Math.floor(du)) << 6);      /* which way round the rock lies in the photograph (08-renderer) */
      for (let i = 0; i < M.c; i++) {
        const u = [0, 1, 2].map((k) => (M.v[i * 3 + k] / 100) * f[k]), g = [0, 1, 2].map((k) => (M.n[i * 3 + k] / 127) * f[k]), e = long ? [u[2], u[1], u[0]] : u, m = long ? [g[2], g[1], g[0]] : g;
        const l = Math.pow(Math.pow(Math.abs(e[0]), power) + Math.pow(Math.abs(e[1]), power) + Math.pow(Math.abs(e[2]), power), 1 / power) || 1, k = SK.mix(1, 1 / l, close), p_ = [0, 1, 2].map((a) => Math.max(-1.06, Math.min(1.06, e[a] * k)) * half[a]), n = V.norm([m[0] / half[0], m[1] / half[1], m[2] / half[2]]), ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2;
        keep.push(n); ids.push(b.vertex(p_, n, p_[ax === 0 ? 2 : 0] + du, p_[ax === 1 ? 2 : 1] + dv, (0.74 + 0.26 * SK.smooth(-half[1], half[1] * 0.4, p_[1])) * (q.hide ? 0.22 + 0.78 * SK.smooth(-0.25, 0.72, -(p_[0] * q.hide[0] + p_[1] * q.hide[1] + p_[2] * q.hide[2]) / (Math.abs(q.hide[0]) * half[0] + Math.abs(q.hide[1]) * half[1] + Math.abs(q.hide[2]) * half[2])) : 1), 0));
      }
      for (let i = 0; i < M.t.length; i += 3) { const [x, y, z] = [M.t[i], M.t[i + 1], M.t[i + 2]], n = V.add(V.add(keep[x], keep[y]), keep[z]); if (q.skipBottom && n[1] < -2.4) continue; if (q.hide && V.dot(n, q.hide) > 2.4) continue; if (flip) b.index(ids[x], ids[z], ids[y]); else b.index(ids[x], ids[y], ids[z]); }
      b.pop(); return;
    }
    const res = lod(q.res || 5, 2), power = q.power || 3.6, rough = q.rough === undefined ? 0.22 : q.rough;
    const sd = Math.floor(R() * 991);
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2, small = Math.min(hx, hy, hz);
    b.push({ at: c, yaw: q.yaw || 0, pitch: q.pitch || 0, roll: q.roll || 0 });
    const du = R() * 3, dv = R() * 3;
    const FACES = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
    const shape = (cube) => {
      const l = V.len(cube), d = V.scale(cube, 1 / l);
      const r = 1 / Math.pow(Math.pow(Math.abs(d[0]), power) + Math.pow(Math.abs(d[1]), power) + Math.pow(Math.abs(d[2]), power), 1 / power);
      const p = [d[0] * r * hx, d[1] * r * hy, d[2] * r * hz];
      const k = (noise(d[0] * 1.9 + d[2] * 0.7 + sd, d[1] * 1.9 - d[2] * 1.3, 81) - 0.5) * 2 * rough * small + (noise(d[0] * 4.7 - d[1] * 2.1 + sd, d[2] * 4.7 + d[1], 83) - 0.5) * rough * small * 0.9;
      return V.add(p, V.scale(d, k));
    };
    for (const [nf, uf, vf] of FACES) {
      if (q.skipBottom && nf[1] < 0) continue; if (q.hide && V.dot(nf, q.hide) > 0.9) continue;
      const grid = [];
      for (let i = -1; i <= res + 1; i++) {
        const row = [];
        for (let j = -1; j <= res + 1; j++) {
          const s = (j / res) * 2 - 1, t = (i / res) * 2 - 1;
          row.push(shape([nf[0] + uf[0] * s + vf[0] * t, nf[1] + uf[1] * s + vf[1] * t, nf[2] + uf[2] * s + vf[2] * t]));
        }
        grid.push(row);
      }
      sheet(b, res, res, (i, j) => {
        const p = grid[i + 1][j + 1];
        let nn = V.norm(V.cross(V.sub(grid[i + 1][j + 2], grid[i + 1][j]), V.sub(grid[i + 2][j + 1], grid[i][j + 1])));
        if (V.dot(nn, p) < 0) nn = V.scale(nn, -1);
        const over = Math.abs(nf[0]) > 0.5 ? hx - Math.abs(p[0]) : Math.abs(nf[1]) > 0.5 ? hy - Math.abs(p[1]) : hz - Math.abs(p[2]), roll_ = (v) => v + Math.sign(v) * Math.max(0, over) /* the picture runs on round the rim, it is not drawn out */, uu = roll_(Math.abs(nf[0]) > 0.5 ? p[2] : p[0]), vv = roll_(Math.abs(nf[1]) > 0.5 ? p[2] : p[1]);
        return { p, n: nn, u: uu + du, v: vv + dv, ao: 0.74 + 0.26 * SK.smooth(-hy, hy * 0.4, p[1]) };
      });
    }
    b.pop();
  };

  /* a thin board with four corners on its face, given thickness along n */
  const board = (b, c, n, thick, aoK) => {
    const back = c.map((p) => V.sub(p, V.scale(n, thick)));
    const mid = V.scale(V.add(V.add(c[0], c[1]), V.add(c[2], c[3])), 0.25);
    const face = (p, outward, uvs) => {
      const g = V.cross(V.sub(p[2], p[0]), V.sub(p[3], p[1]));
      const flip = V.dot(g, outward) < 0;
      const P = flip ? [p[0], p[3], p[2], p[1]] : p;
      const U = uvs && (flip ? [uvs[0], uvs[3], uvs[2], uvs[1]] : uvs);
      const a = aoK === undefined ? 1 : aoK;
      b.quad(P[0], P[1], P[2], P[3], U, { ao: [a, a, a, a] });
    };
    face(c, n);
    face(back, V.scale(n, -1));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, p = [c[i], c[j], back[j], back[i]];
      const em = V.scale(V.add(c[i], c[j]), 0.5);
      face(p, V.sub(em, mid));
    }
  };

  /* a sawn or split plank from a to c, its grain running the way it lies. n: the way its face
     looks, w: breadth, t: thickness. Never quite straight, its edges rubbed round, its ends cut
     by eye. opts: bow (m), segs, mat, skew, ends (false: no end grain), wear (edges, m) */
  const plank = (b, a, c, n, w, t, o) => {
    const q = o || {}, ax = V.sub(c, a), L = V.len(ax), d = V.norm(ax); let N = V.sub(n, V.scale(d, V.dot(n, d))); N = V.norm(N); const S = V.cross(d, N);
    const fine = detail > 0.9, segs = fine ? (q.segs || Math.max(1, Math.min(5, Math.round(L / 0.8)))) : 1, bow = q.bow === undefined ? Math.min(0.006 * L, 0.016) /* a long board gave half a foot to one side and left holes in floors */ : q.bow, b0 = sym(bow), b1 = sym(bow * 0.7), wear = fine ? Math.min(q.wear === undefined ? 0.006 : q.wear, t * 0.3, w * 0.2) : 0, u0 = R() * 3, v0 = R() * 3, tw = sym(0.03);
    const ring = (f) => { const e = f === 0 ? -1 : f === 1 ? 1 : 0, k = Math.sin(f * Math.PI), hw = w / 2 * (1 + (fine ? (noise(f * L * 1.7, u0 * 9, 141) - 0.5) * 0.1 : 0)), o_ = V.add(V.add(V.lerp(a, c, f), V.scale(N, b0 * k)), V.scale(S, b1 * k)), g = tw * (f - 0.5), sk = e ? (q.skew === undefined ? 0.01 : q.skew) : 0, P = (x, y) => V.add(V.add(o_, V.scale(S, x - y * g)), V.add(V.scale(N, y + x * g), V.scale(d, e * sk * (x / hw) * (e > 0 ? 1 : -1) * Math.sin(u0 * 7)))), h = t / 2;
      return wear ? [P(-hw, -h), P(-hw, h - wear), P(-hw + wear * 1.4, h), P(hw - wear * 1.4, h), P(hw, h - wear), P(hw, -h)] : [P(-hw, -h), P(-hw, h), P(hw, h), P(hw, -h)]; };
    mat(b, q.mat || 'plank', q.tone === undefined ? rnd(0.75, 1.08) : q.tone, q.look); const rs = []; for (let i = 0; i <= segs; i++) rs.push(ring(i / segs)); const m = rs[0].length;
    for (let i = 0; i < segs; i++) { let s = 0; for (let k = 0; k < m; k++) { const k1 = (k + 1) % m, A = rs[i][k], B = rs[i][k1], C = rs[i + 1][k1], D = rs[i + 1][k], l = V.len(V.sub(B, A)), y0 = v0 + (i / segs) * L, y1 = v0 + ((i + 1) / segs) * L, g = V.cross(V.sub(C, A), V.sub(D, B)), mid = V.scale(V.add(V.add(A, B), V.add(C, D)), 0.25), cen = V.lerp(a, c, (i + 0.5) / segs), flip = V.dot(g, V.sub(mid, cen)) < 0, uv = [[u0 + s, y0], [u0 + s + l, y0], [u0 + s + l, y1], [u0 + s, y1]]; if (flip) b.quad(A, D, C, B, [uv[0], uv[3], uv[2], uv[1]]); else b.quad(A, B, C, D, uv); s += l; } }
    if (q.ends !== false) { const keep = Object.assign({}, b.state); b.state.layer = SK.MAT.endgrain.layer; b.state.tint = b.state.tint.map((v) => Math.round(v * 0.72)); for (const [r, o_] of [[rs[0], V.scale(d, -1)], [rs[segs], d]]) for (let k = 1; k + 1 < m; k++) { const T = [r[0], r[k], r[k + 1]], g = V.cross(V.sub(T[1], T[0]), V.sub(T[2], T[0])), uv = T.map((p) => [0.36 + V.dot(V.sub(p, r[0]), S), 0.3 + V.dot(V.sub(p, r[0]), N)]); if (V.dot(g, o_) > 0) b.tri(T[0], T[1], T[2], uv); else b.tri(T[0], T[2], T[1], [uv[0], uv[2], uv[1]]); } b.state = keep; }
    /* a split running in from one end */
    if (fine && q.split !== false && L > 0.6 && R() < 0.5) { const e = R() < 0.5 ? 0 : 1, E = e ? c : a, D = V.scale(d, e ? -1 : 1), x = sym(w * 0.3), l = rnd(0.1, 0.4) * Math.min(1, L), h = t / 2 + 0.0015, p = (y, z) => V.add(V.add(E, V.scale(D, y)), V.add(V.scale(S, x + z), V.scale(N, h + (y / L) * 0.001 + b0 * Math.sin(Math.PI * y / L)))), st = Object.assign({}, b.state); b.material('plank_dark', { tint: [0.2, 0.175, 0.15], ao: 0.5 }); const T = [p(0, -0.003), p(0, 0.003), p(l, 0.002)]; if (V.dot(V.cross(V.sub(T[1], T[0]), V.sub(T[2], T[0])), N) > 0) b.tri(...T); else b.tri(T[0], T[2], T[1]); b.state = st; }
  };
  /* a wooden peg's end, or a nail's head, standing a little proud of a face */
  const peg = (b, p, n, r, iron) => { if (detail < 0.9) return; const st = Object.assign({}, b.state); if (iron) mat(b, 'iron', rnd(0.6, 0.95)); else mat(b, 'endgrain', rnd(0.8, 1.25)); const N = V.norm(n), s = V.norm(V.cross(Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), u = V.cross(N, s), top = V.add(p, V.scale(N, r * (iron ? 0.5 : 0.9))), m = iron ? 5 : 6, pt = (i, c, k) => { const a = (i / m) * TAU; return V.add(c, V.add(V.scale(s, Math.cos(a) * r * k), V.scale(u, Math.sin(a) * r * k))); }; for (let i = 0; i < m; i++) { b.tri(top, pt(i, top, 0.75), pt(i + 1, top, 0.75)); b.quad(pt(i, p, 1), pt(i + 1, p, 1), pt(i + 1, top, 0.75), pt(i, top, 0.75)); } b.state = st; };

  /* one split wooden shingle: its thick lower end stands a little proud */
  const shingle = (b, top, down, side, nrm, w, len, thick) => {
    const lift = rnd(0.012, 0.03), skew = sym(0.012);
    const a = V.add(top, V.scale(side, -w / 2)), c = V.add(top, V.scale(side, w / 2));
    const low = V.add(V.add(top, V.scale(down, len)), V.scale(nrm, lift));
    const d = V.add(V.add(low, V.scale(side, -w / 2 + sym(0.008))), V.scale(down, sym(0.025) + skew));
    const e = V.add(V.add(low, V.scale(side, w / 2 + sym(0.008))), V.scale(down, sym(0.025) - skew));
    const u0 = R() * 2, v0 = R() * 2;
    const face = [a, c, e, d];
    const uv = [[u0, v0], [u0 + w, v0], [u0 + w, v0 + len], [u0, v0 + len]];
    const up = V.scale(nrm, thick);
    const T = face.map((p, i) => V.add(p, V.scale(up, i < 2 ? 0.35 : 1)));
    const quad = (p, out, t) => {
      const g = V.cross(V.sub(p[2], p[0]), V.sub(p[3], p[1]));
      if (V.dot(g, out) >= 0) b.quad(p[0], p[1], p[2], p[3], t); else b.quad(p[0], p[3], p[2], p[1], t && [t[0], t[3], t[2], t[1]]);
    };
    quad(T, nrm, uv);
    quad([T[3], T[2], face[2], face[3]], down);
    quad([T[0], T[3], face[3], face[0]], V.scale(side, -1));
    quad([T[2], T[1], face[1], face[2]], side);
  };

  /* rows of shingles over a slope: origin at the top left, `along` the eave, `down` the slope */
  const shingleRoof = (b, origin, along, down, nrm, width, length, expose) => {
    const rows = Math.ceil(length / expose);
    for (let row = rows - 1; row >= 0; row--) {
      let x = -rnd(0, 0.06);
      const y = row * expose;
      while (x < width) {
        const w = rnd(0.085, 0.165);
        const tone = rnd(0.74, 1.2);
        const moss = noise(x * 1.7 + row * 0.9, row * 1.3, 91) > 0.7 ? 1 : 0;
        mat(b, 'shingle', moss ? [tone * 0.84, tone * 0.98, tone * 0.66] : [tone * (1 + sym(0.05)), tone, tone * (1 - sym(0.05))], { ao: rnd(0.9, 1) });
        const top = V.add(V.add(origin, V.scale(along, x + w / 2)), V.add(V.scale(down, y - 0.06 + sym(0.015)), V.scale(nrm, row * 0.0015)));
        shingle(b, top, down, along, nrm, Math.min(w - 0.006, width - x + 0.04), Math.min(expose * 1.62, length - y + 0.12), rnd(0.012, 0.022));
        x += w;
      }
    }
  };

  /* a straw: one thin blade lying or hanging */
  const straw = (b, from, dir, len, wide, n) => {
    const d = V.norm(dir);
    const s = V.norm(V.cross(d, n));
    const mid = V.add(from, V.scale(d, len * 0.55));
    const bend = [sym(0.02), -rnd(0, 0.02), sym(0.02)];
    const tip = V.add(V.add(from, V.scale(d, len)), bend);
    const a = V.add(from, V.scale(s, wide / 2)), c = V.sub(from, V.scale(s, wide / 2));
    const m0 = V.add(mid, V.scale(s, wide * 0.38)), m1 = V.sub(mid, V.scale(s, wide * 0.38));
    const u = R() * 3, v = R() * 3;
    const i = b.vertex(a, n, u, v, 1, 0);
    b.vertex(c, n, u + wide, v, 1, 0); b.vertex(m1, n, u + wide, v + len * 0.55, 1, 0); b.vertex(m0, n, u, v + len * 0.55, 1, 0); b.vertex(tip, n, u + wide / 2, v + len, 1, 0);
    const g = V.cross(V.sub(c, a), V.sub(m0, a));
    if (V.dot(g, n) >= 0) b.index(i, i + 1, i + 2).index(i, i + 2, i + 3).index(i + 3, i + 2, i + 4);
    else b.index(i, i + 2, i + 1).index(i, i + 3, i + 2).index(i + 3, i + 4, i + 2);
  };

  /* a forged strap hinge at (x, y, z), its flat bar running `len` along x in direction dir
     (+1 or -1), with its nails */
  const strap = (b, x, y, z, len, dir) => {
    mat(b, 'iron', 0.9);
    const x1 = x + dir * len;
    const pts = [[x, y - 0.028, z], [x1 - dir * 0.09, y - 0.017, z], [x1, y, z], [x1 - dir * 0.09, y + 0.017, z], [x, y + 0.028, z]];
    for (const tri of [[0, 1, 3], [0, 3, 4], [1, 2, 3]]) {
      const [i, j, k] = dir > 0 ? tri : [tri[0], tri[2], tri[1]];
      b.tri(pts[i], pts[j], pts[k]);
    }
    for (let i = 0; i < 4; i++) b.box([x + dir * (0.05 + (i * (len - 0.18)) / 3), y, z + 0.006], [0.018, 0.018, 0.012], { bevel: 0.004 });
    b.tube([[x, y - 0.05, z + 0.004], [x, y + 0.05, z + 0.004]], 0.016, { sides: lod(7, 4), caps: 'ab', endGrain: false });
  };

  /* a split billet: two cloven faces, a bark back, rings on both ends. at = centre, dir = its
     length axis, len, rad = radius, roll = turn about the axis, span = arc of bark kept,
     bark = material name, tone = tint */
  const billet = (b, at, dir, len, rad, roll, span, bark, tone) => {
    const a = V.norm(dir);
    const s = V.norm(V.cross([0, 1, 0], a)), u = V.cross(a, s);
    const point = (t, ang, r) => V.add(V.add(at, V.scale(a, (t - 0.5) * len)), V.add(V.scale(s, Math.cos(ang) * r), V.scale(u, Math.sin(ang) * r)));
    /* the heart edge sits off centre so the wedge fills a round hole */
    const N = lod(4, 2);
    const arc = [];
    for (let i = 0; i <= N; i++) arc.push(roll + (i / N) * span);
    const mid = roll + span / 2;
    const off = (p) => V.add(p, V.add(V.scale(s, -Math.cos(mid) * rad * 0.5), V.scale(u, -Math.sin(mid) * rad * 0.5)));
    const heart = [off(point(0, 0, 0)), off(point(1, 0, 0))];
    const rim = arc.map((g) => [off(point(0, g, rad * rnd(0.92, 1.08))), off(point(1, g, rad * rnd(0.92, 1.08)))]);
    const outward = (g) => V.norm(V.add(V.scale(s, Math.cos(g)), V.scale(u, Math.sin(g))));
    mat(b, bark, tone);
    sheet(b, 1, N, (i, j) => ({ p: rim[j][i], n: outward(arc[j]), u: (j / N) * span * rad, v: i * len }));
    const split_ = rnd(1.05, 1.55);
    mat(b, 'log', [tone * split_, tone * split_ * 0.89, tone * split_ * 0.72]);
    for (const k of [0, N]) {
      const nn = outward(arc[k] + (k ? 1.5708 : -1.5708));
      sheet(b, 1, 1, (i, j) => ({ p: j ? rim[k][i] : heart[i], n: nn, u: i * len, v: j * rad }));
    }
    /* some ends are fresh and pale, others have weathered grey for a year */
    const age = R(), k = tone * rnd(0.72, 1.12);
    mat(b, 'endgrain', age < 0.45 ? [k * 0.82, k * 0.8, k * 0.78] : age < 0.8 ? [k * 1.04, k * 0.94, k * 0.8] : [k * 1.2, k * 1.1, k * 0.9]);
    const spin = R() * TAU, grow = rnd(0.9, 1.5), cx_ = 0.25 + sym(0.03), cy_ = 0.25 + sym(0.03);
    for (const e of [0, 1]) {
      const nn = V.scale(a, e ? 1 : -1);
      const uvOf = (p) => { const d = V.sub(p, heart[e]), x = V.dot(d, s) * grow, y = V.dot(d, u) * grow; return [cx_ + x * Math.cos(spin) - y * Math.sin(spin), cy_ + x * Math.sin(spin) + y * Math.cos(spin)]; };
      for (let i = 0; i < N; i++) {
        const p = [heart[e], rim[i][e], rim[i + 1][e]];
        const g = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]));
        if (V.dot(g, nn) >= 0) b.tri(p[0], p[1], p[2], p.map(uvOf)); else b.tri(p[0], p[2], p[1], [p[0], p[2], p[1]].map(uvOf));
      }
    }
  };

  /* a barrel of single staves bound with iron hoops. at = the foot's centre, h = height,
     r = radius, open = true for an open barrel of water (dark top, no lid) */
  const barrel = (b, at, h, r, open) => {
    const STAVES = lod(19, 10), RINGS = lod(8, 3), HOOP = lod(38, 12), RIM = lod(26, 10), turn = R() * TAU;
    const radius = (k) => r * (0.84 + 0.16 * Math.sin(Math.PI * (0.1 + 0.8 * k)));
    for (let s = 0; s < STAVES; s++) {
      const a0 = turn + (s / STAVES) * TAU + 0.008, a1 = turn + ((s + 1) / STAVES) * TAU - 0.008;
      const tone = rnd(0.76, 1.2), tall = h + sym(0.012);
      mat(b, 'plank', [tone * 1.04, tone * 0.98, tone * 0.9]);
      const u0 = R() * 2;
      sheet(b, RINGS, 2, (i, j) => {
        const k = i / RINGS, a = a0 + (a1 - a0) * (j / 2), rr = radius(k) * (1 + (j === 1 ? 0.012 : -0.006));
        return { p: [at[0] + Math.cos(a) * rr, at[1] + k * tall, at[2] + Math.sin(a) * rr], n: V.norm([Math.cos(a), (0.5 - k) * -0.25, Math.sin(a)]), u: u0 + (j / 2) * (a1 - a0) * r, v: k * tall, ao: 0.74 + 0.26 * SK.smooth(0, 0.35, k) };
      });
      /* the rim: stave tops, a finger thick */
      sheet(b, 1, 2, (i, j) => {
        const a = a0 + (a1 - a0) * (j / 2), rr = radius(1) - i * 0.032;
        return { p: [at[0] + Math.cos(a) * rr, at[1] + tall, at[2] + Math.sin(a) * rr], n: [0, 1, 0], u: u0 + j * 0.05, v: i * 0.03 };
      });
      sheet(b, 1, 2, (i, j) => {
        const a = a0 + (a1 - a0) * (j / 2), rr = radius(1) - 0.032;
        return { p: [at[0] + Math.cos(a) * rr, at[1] + tall - i * 0.1, at[2] + Math.sin(a) * rr], n: [-Math.cos(a), 0, -Math.sin(a)], u: u0 + j * 0.05, v: i * 0.1, ao: 0.6 };
      });
    }
    for (const k of [0.07, 0.22, 0.76, 0.93]) {
      mat(b, 'iron', 0.86);
      sheet(b, 1, HOOP, (i, j) => {
        const a = turn + (j / HOOP) * TAU, rr = radius(k + (i - 0.5) * 0.045) * 1.024;
        return { p: [at[0] + Math.cos(a) * rr, at[1] + (k + (i - 0.5) * 0.05) * h, at[2] + Math.sin(a) * rr], n: [Math.cos(a), 0, Math.sin(a)], u: a * r, v: i * 0.045 };
      });
    }
    if (open) {
      b.plain('#161c1a', { rough: -0.68 });
    } else mat(b, 'plank_dark', 1.0);
    const y = at[1] + h - (open ? 0.07 : 0.045), rr = radius(1) - 0.03;
    sheet(b, 1, RIM, (i, j) => { const a = (j / RIM) * TAU, k = i ? 1 : 0.001; return { p: [at[0] + Math.cos(a) * rr * k, y, at[2] + Math.sin(a) * rr * k], n: [0, 1, 0], u: Math.cos(a) * rr * k, v: Math.sin(a) * rr * k }; });
  };

  /* a plank bench: two boards on hewn legs. (x, y, z) is the seat's centre, len its length
     along x. y is the seat's own height above the ground */
  const bench = (b, x, y, z, len, drop) => {
    mat(b, 'plank', [1.1, 1.03, 0.92]);
    b.push({ at: [x, y + 0.43, z], roll: sym(0.012) });
    for (const [dz, w] of [[-0.085, 0.16], [0.085, 0.165]]) plank(b, [-len / 2 + sym(0.03), 0, dz], [len / 2 + sym(0.03), 0, dz], [0, 1, 0], w, 0.06, { wear: 0.016, bow: 0.02, tone: [rnd(0.88, 1.1), rnd(0.86, 1.02), rnd(0.8, 0.94)] });
    for (const sx of [-len / 2 + 0.17, len / 2 - 0.17]) for (const sz of [-0.08, 0.08]) peg(b, [sx * 0.94, 0.031, sz], [0, 1, 0], 0.02);
    b.pop();
    for (const sx of [-len / 2 + 0.17, len / 2 - 0.17]) for (const sz of [-0.1, 0.1]) {
      mat(b, 'log', rnd(0.8, 1.05));
      hewn(b, [x + sx * 1.1, y - (drop || 0.04), z + sz * (1.35 + (drop || 0))], [x + sx * 0.97, y + 0.41, z + sz * 0.8], 0.04, { sides: 7, step: 0.3 });
    }
    mat(b, 'log', 0.8);
    hewn(b, [x - len / 2 + 0.2, y + 0.17, z], [x + len / 2 - 0.2, y + 0.17, z], 0.026, { sides: 6, step: 0.5 });
  };

  /* an iron lantern with a tallow flame behind horn panes; (x, y, z) is the hanging point */
  const lantern = (b, x, y, z) => {
    const K = lod(10, 5);
    mat(b, 'iron', 0.7);
    for (let i = 0; i < 3; i++) {
      const ring = [];
      for (let k = 0; k <= K; k++) { const a = (k / K) * TAU; ring.push([x + (i % 2 ? Math.cos(a) * 0.014 : 0), y + 0.25 + i * 0.034 + Math.sin(a) * 0.024, z + (i % 2 ? 0 : Math.cos(a) * 0.014)]); }
      b.tube(ring, 0.0045, { sides: lod(4, 3) });
    }
    b.lathe([x, y + 0.13, z], [[0.085, 0], [0.095, 0.012], [0.05, 0.06], [0.014, 0.095], [0.001, 0.1]], { sides: lod(12, 6) });
    b.lathe([x, y - 0.125, z], [[0.001, 0], [0.05, 0.004], [0.075, 0.022], [0.072, 0.034]], { sides: lod(12, 6) });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.78; b.beam([x + Math.cos(a) * 0.068, y - 0.095, z + Math.sin(a) * 0.068], [x + Math.cos(a) * 0.068, y + 0.135, z + Math.sin(a) * 0.068], 0.012, 0.012, { caps: false }); }
    b.plain('#9a6a30', { glow: true });
    b.lathe([x, y - 0.09, z], [[0.052, 0], [0.058, 0.06], [0.056, 0.15], [0.048, 0.22]], { sides: lod(10, 5) });
    b.plain('#d9a860', { glow: true });
    b.blob([x, y - 0.015, z], [0.014, 0.04, 0.014], { rows: lod(6, 3), sides: lod(8, 4), lump: 0 });
  };

  /* the little shingled roof over a well: its beams and shingles, on the posts' tops */
  const wellRoof = (b) => {
    mat(b, 'beam', 0.95);
    b.beam([-1.12, 2.16, 0], [1.12, 2.16, 0], 0.13, 0.12, { bevel: 0.028 });
    const ridgeY = 2.78, eaveY = 2.2, run = 0.72;
    for (const s of [1, -1]) {
      const down = V.norm([0, eaveY - ridgeY, s * run]), nrm = V.norm([0, run, s * (ridgeY - eaveY)]), len = Math.hypot(ridgeY - eaveY, run);
      for (const x of [-0.94, 0, 0.94]) { mat(b, 'beam', 0.85, { ao: 0.7 }); b.beam(V.add([x, ridgeY, 0], V.scale(nrm, -0.06)), V.add([x, eaveY - 0.02, s * (run - 0.02)], V.scale(nrm, -0.06)), 0.07, 0.08); }
      mat(b, 'plank_dark', 0.55, { ao: 0.5 });
      board(b, [[-1.13, ridgeY - 0.02, 0], [1.13, ridgeY - 0.02, 0], [1.13, eaveY - 0.015, s * (run - 0.05)], [-1.13, eaveY - 0.015, s * (run - 0.05)]], nrm, 0.012, 0.5);
      shingleRoof(b, [-1.17, ridgeY + 0.005, 0], [1, 0, 0], down, nrm, 2.34, len + 0.04, 0.19);
    }
    for (const x of [-0.94, 0.94]) { mat(b, 'beam', 0.88); b.beam([x, 2.16, 0], [x, ridgeY - 0.05, 0], 0.09, 0.09); }
    mat(b, 'beam', 0.85);
    for (const s of [1, -1]) b.beam([-1.2, ridgeY + 0.03, s * 0.045], [1.2, ridgeY + 0.025, s * 0.045], 0.03, 0.1, { roll: s * 0.7, bevel: 0.006 });
  };

  /* a roofed well centred on the origin, ground at y = 0. Its contact shade is the caller's
     (b.contactShade), since shade is set in world height. */
  const well = (b) => {
    /* the shaft: dark inside, water far down */
    mat(b, 'stone_rubble', 0.3, { ao: 0.25 });
    const RIM = lod(28, 12), WATER = lod(20, 10);
    sheet(b, 3, RIM, (i, j) => { const a = (j / RIM) * TAU, py = -0.25 + (i / 3) * 0.98; return { p: [Math.cos(a) * 0.52, py, Math.sin(a) * 0.52], n: [-Math.cos(a), 0, -Math.sin(a)], u: a * 0.52, v: py, ao: 0.1 + 0.25 * (i / 3) }; });
    b.plain('#0a1210', { rough: -0.7 });
    sheet(b, 1, WATER, (i, j) => { const a = (j / WATER) * TAU, k = i ? 0.52 : 0.001; return { p: [Math.cos(a) * k, 0.12, Math.sin(a) * k], n: [0, 1, 0], u: 0, v: 0 }; });
    let cy = -0.06;
    for (let course = 0; course < 4; course++) {
      const h = [0.22, 0.2, 0.2, 0.17][course];
      let a = R();
      const end = a + TAU;
      while (a < end - 0.1) {
        let w = rnd(0.24, 0.46);
        if (end - a - w < 0.18) w = end - a;
        const mid = a + w / 2 / 0.68;
        const tone = rnd(0.76, 1.2);
        mat(b, 'stone_rubble', [tone * 1.03, tone, tone * 0.95]);
        stone(b, [Math.cos(mid) * 0.65, cy + h / 2 + sym(0.008), Math.sin(mid) * 0.65], [w, h, rnd(0.2, 0.27)], { yaw: Math.PI / 2 - mid + sym(0.05), res: 5, power: 3.8, rough: 0.2 });
        a += w / 0.68 + 0.012;
      }
      cy += h - 0.012;
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + sym(0.05), tone = rnd(0.9, 1.2);
      mat(b, 'stone_rubble', tone);
      stone(b, [Math.cos(a) * 0.64, cy + 0.045, Math.sin(a) * 0.64], [0.45, 0.1, 0.33], { yaw: Math.PI / 2 - a, res: 5, power: 4.6, rough: 0.13 });
    }
    /* posts, windlass, rope and bucket */
    for (const s of [-1, 1]) { mat(b, 'beam', rnd(0.9, 1.1)); b.beam([s * 0.86, -0.2, 0], [s * 0.84 + sym(0.015), 2.12, 0], 0.13, 0.13, { bevel: 0.03 }); }
    mat(b, 'log', 0.92);
    hewn(b, [-0.8, 1.42, 0], [0.8, 1.42, 0], 0.082, { sides: 12 });
    mat(b, 'cloth', [0.82, 0.74, 0.55]);
    const COIL = lod(14, 6);
    for (let k = 0; k < 11; k++) {
      const ring = [];
      for (let i = 0; i <= COIL; i++) { const a = (i / COIL) * TAU; ring.push([-0.12 + k * 0.021 + (i / COIL) * 0.021, 1.42 + Math.cos(a) * 0.093, Math.sin(a) * 0.093]); }
      b.tube(ring, 0.011, { sides: lod(5, 3) });
    }
    b.tube([[0.05, 1.37, 0.088], [0.08, 1.15, 0.2], [0.11, 0.98, 0.42], [0.13, 0.93, 0.58]], 0.01, { sides: lod(5, 3) });
    mat(b, 'iron', 0.85);
    b.tube([[0.9, 1.42, 0], [1.02, 1.42, 0], [1.02, 1.24, 0.06], [1.17, 1.24, 0.06]], 0.016, { sides: lod(6, 3), caps: 'b', endGrain: false });
    barrel(b, [0.14, cy + 0.09, 0.62], 0.27, 0.13, true);
    wellRoof(b);
    for (const x of [-0.94, 0.94]) { mat(b, 'beam', 0.88); b.beam([x, 2.16, 0], [x, 2.78 - 0.05, 0], 0.09, 0.09); }
  };

  /* a stack of split billets under a plank roof of boards, stones on top. len = length of the
     stack along x (default 2.3 m), high = number of courses of billets (default 7). The stack
     runs from the origin along x and its front faces +z. */
  const woodpile = (b, len, high) => {
    const LEN = len === undefined ? 2.3 : len;
    const rows = Math.max(1, Math.round(high === undefined ? 7 : high));
    const topY = 0.17 + rows * 0.122;   // top of the last course of billets
    const along = [1, 0, 0], out = [0, 0, 1];
    const W = (lx, ly, lz) => [lx, ly, lz];
    for (const s of [-0.13, 0.13]) { mat(b, 'log', 0.7); hewn(b, W(-LEN / 2 - 0.1, 0.05, s), W(LEN / 2 + 0.1, 0.05, s), 0.055, { sides: 8 }); }
    for (const s of [-LEN / 2 - 0.07, LEN / 2 + 0.07]) for (const f of [-0.12, 0.12]) { mat(b, 'log', 0.8); hewn(b, W(s, -0.1, f), W(s * 1.012, topY + 0.036 + sym(0.05), f), 0.045, { sides: 8 }); }
    let y = 0.17;
    for (let row = 0; row < rows; row++) {
      let x = -LEN / 2 + rnd(0.02, 0.09) + (row % 2) * 0.05;
      while (x < LEN / 2 - 0.07) {
        const rad = rnd(0.07, 0.122);
        const kind = R();
        const bark = kind < 0.16 ? 'bark_birch' : kind < 0.62 ? 'bark_spruce' : 'bark_oak';
        const at = W(x, y + sym(0.03), sym(0.05)), dir = V.add(V.add(out, V.scale(along, sym(0.08))), [0, sym(0.05), 0]);
        if (R() < 0.17) {
          /* a thin round pole among the cleft wood */
          const r = rad * rnd(0.55, 0.8), plen = rnd(0.32, 0.42), tone = rnd(0.7, 1.05);
          mat(b, bark, tone);
          hewn(b, V.add(at, V.scale(dir, -plen / 2)), V.add(at, V.scale(dir, plen / 2)), r, { sides: 9, step: 0.2, swell: 0.2 });
          x += r * 1.8 + rnd(0, 0.02);
        } else {
          billet(b, at, dir, rnd(0.31, 0.43), rad, sym(Math.PI), rnd(1.6, 3.9), bark, rnd(0.7, 1.12));
          x += rad * 1.36 + rnd(0, 0.03);
        }
      }
      y += 0.122;
    }
    /* a few boards against the rain, weighed with a stone */
    for (let i = 0; i < 3; i++) { mat(b, 'log', rnd(0.8, 1.05)); b.beam(W(-LEN / 2 - 0.16 + sym(0.05), topY + 0.046 + i * 0.006, -0.17 + i * 0.17), W(LEN / 2 + 0.16 + sym(0.05), topY + 0.021 + i * 0.004, -0.17 + i * 0.17 + sym(0.02)), 0.17, 0.028, { bevel: 0.008 }); }
    mat(b, 'stone_rubble', 0.95);
    const sp = W(rnd(-0.5, 0.5), topY + 0.116, 0);
    stone(b, sp, [0.34, 0.13, 0.26], { yaw: R() * TAU });
  };

  /* a chopping block with the axe sunk in it and split chips about; the block's top is at
     y = 0.47 and it stands on the origin. */
  const choppingBlock = (b) => {
    const x = 0, y = 0, z = 0;   // ground at y = 0 in local space
    const DISC = lod(24, 8), TUBE = lod(18, 6);
    mat(b, 'bark_oak', 0.92);
    b.tube([[x, y - 0.08, z], [x + 0.008, y + 0.25, z], [x + 0.012, y + 0.47, z + 0.006]], [0.34, 0.285, 0.275], { sides: TUBE, grain: 'v', wobble: 0.16, seed: 5 });
    mat(b, 'endgrain', [1.05, 0.98, 0.86]);
    sheet(b, 2, DISC, (i, j) => {
      const a = (j / DISC) * TAU, k = [0.001, 0.62, 1][i], rr = 0.274 * k * (1 + (noise((j % DISC) * 0.9, 3, 125) - 0.5) * 0.1 * k);
      const px = x + 0.012 + Math.cos(a) * rr, pz = z + 0.006 + Math.sin(a) * rr;
      return { p: [px, y + 0.47 + (i === 2 ? -0.012 : 0), pz], n: [0, 1, 0], u: 0.25 + Math.cos(a) * rr * 0.8, v: 0.25 + Math.sin(a) * rr * 0.8 };
    });
    /* the axe, its bit sunk in the block */
    const bit = [x - 0.05, y + 0.462, z + 0.02];
    const haft = [[bit[0] + 0.045, bit[1] + 0.075, bit[2]], [bit[0] + 0.25, bit[1] + 0.27, bit[2] + 0.005], [bit[0] + 0.44, bit[1] + 0.415, bit[2] + 0.012], [bit[0] + 0.57, bit[1] + 0.55, bit[2] + 0.02]];
    mat(b, 'log', [1.42, 1.18, 0.88]);
    b.tube(haft, [0.022, 0.019, 0.021, 0.027], { sides: lod(9, 4), caps: 'b' });
    mat(b, 'iron', 1.05);
    const e = [[bit[0] - 0.062, bit[1] - 0.03, bit[2]], [bit[0] + 0.036, bit[1] - 0.012, bit[2]], [bit[0] + 0.085, bit[1] + 0.1, bit[2]], [bit[0] + 0.01, bit[1] + 0.105, bit[2]], [bit[0] - 0.075, bit[1] + 0.045, bit[2]]];
    for (const s of [1, -1]) {
      const p = e.map((q, i) => [q[0], q[1], q[2] + s * (i === 0 || i === 4 ? 0.003 : 0.022)]);
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) if (s > 0) b.tri(p[i], p[j], p[k]); else b.tri(p[i], p[k], p[j]);
    }
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5, t = (q, s) => [q[0], q[1], q[2] + s * (q === e[0] || q === e[4] ? 0.003 : 0.022)];
      b.quad(t(e[i], -1), t(e[j], -1), t(e[j], 1), t(e[i], 1));
    }
    /* chips and a few billets waiting to be stacked */
    for (let i = 0; i < lod(40, 12); i++) {
      const a = R() * TAU, d = rnd(0.32, 0.95), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = 0;
      mat(b, 'log', [rnd(1.25, 1.7), rnd(1.1, 1.45), rnd(0.85, 1.1)]);
      b.box([px, py + 0.008, pz], [rnd(0.03, 0.09), rnd(0.008, 0.016), rnd(0.015, 0.035)], { yaw: R() * TAU, roll: sym(0.3), pitch: sym(0.3) });
    }
    for (let i = 0; i < 5; i++) {
      const a = 2.2 + i * 0.42 + sym(0.2), d = rnd(0.55, 0.95), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      billet(b, [px, 0.065, pz], [Math.cos(a + 1.5 + sym(0.8)), 0, Math.sin(a + 1.5 + sym(0.8))], rnd(0.33, 0.4), rnd(0.085, 0.11), sym(3), rnd(2, 3.4), R() < 0.3 ? 'bark_birch' : 'bark_spruce', rnd(0.85, 1.1));
    }
  };

  /* woven withies round pointed stakes. pts is a list of [x, z] the fence follows, ground at
     y = 0; the fence stands about 1 m high */
  const wattle = (b, pts) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / (0.34 / detail))), dx = (bx - ax) / len, dz = (bz - az) / len;
      const at = (t, off, y) => [ax + dx * t - dz * off, y, az + dz * t + dx * off];
      const SIDES = lod(7, 4), ROWS = lod(13, 7), STEP = 0.085 / detail;
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * len, high = rnd(0.82, 1.04), tone = rnd(0.8, 1.2);
        mat(b, R() < 0.6 ? 'bark_spruce' : 'bark_oak', [tone * 1.05, tone, tone * 0.93]);
        const lx = sym(0.025), lz = sym(0.025), top = at(t + lx, lz, high);
        b.tube([at(t, 0, -0.12), at(t + lx * 0.5, lz * 0.5, high * 0.55), top], [0.034, 0.03, 0.026], { sides: SIDES, grain: 'v', wobble: 0.25, seed: k });
        /* sharpened tops, pale where they were cut */
        mat(b, 'log', [1.15, 1.02, 0.82]);
        b.tube([top, [top[0] + sym(0.008), top[1] + rnd(0.04, 0.08), top[2] + sym(0.008)]], [0.026, 0.003], { sides: lod(7, 4) });
      }
      const gap = 0.053 * 13 / ROWS;   // the same fence height whatever the row count
      for (let row = 0; row < ROWS; row++) {
        const y = 0.075 + row * gap;
        let from = -0.04;
        while (from < len) {
          const to = Math.min(len + 0.04, from + rnd(0.9, 2.1));
          const tone = rnd(0.72, 1.32);
          const kind = R();
          mat(b, kind < 0.55 ? 'bark_spruce' : kind < 0.9 ? 'bark_oak' : 'log', [tone * 1.16, tone * 1.06, tone * 0.94]);
          const steps = Math.max(3, Math.round((to - from) / STEP)), path = [];
          const phase = (row % 2) * Math.PI, wob = rnd(0, 20);
          for (let s = 0; s <= steps; s++) {
            const t = from + ((to - from) * s) / steps;
            const weave = Math.cos((t / len) * n * Math.PI + phase) * 0.05;
            path.push(at(t, weave, y + (noise(t * 2.3 + wob, row, 127) - 0.5) * 0.045));
          }
          const r = rnd(0.016, 0.027);
          b.tube(path, path.map((_, s) => r * (s === 0 || s === steps ? 0.55 : 1 - (s / steps) * 0.25)), { sides: lod(5, 3), wobble: 0.2, seed: row });
          if (to >= len) break;
          from = to - rnd(0.04, 0.16);
        }
      }
    }
  };

  /* a squared timber like b.beam, its faces turned outwards. b.beam (core/04-mesh) winds its cross-section the wrong way round: one sees the far sides from within, lit from the wrong side.
     Should that be put right one day, nothing is turned here */
  const timber = (b, a, c, w, h, o) => {
    const n0 = b.n, i0 = b.idx.length; b.beam(a, c, w, h, o); const f = b.f32, I = b.idx, m = [0, 0, 0]; for (let i = n0; i < b.n; i++) for (let k = 0; k < 3; k++) m[k] += f[i * 8 + k] / (b.n - n0);
    let turn = 0; for (let i = i0; i < Math.min(I.length, i0 + 48); i += 3) { const p = I[i] * 8, q = I[i + 1] * 8, r = I[i + 2] * 8, u = [f[q] - f[p], f[q + 1] - f[p + 1], f[q + 2] - f[p + 2]], v = [f[r] - f[p], f[r + 1] - f[p + 1], f[r + 2] - f[p + 2]]; turn += (u[1] * v[2] - u[2] * v[1]) * (f[p] - m[0]) + (u[2] * v[0] - u[0] * v[2]) * (f[p + 1] - m[1]) + (u[0] * v[1] - u[1] * v[0]) * (f[p + 2] - m[2]); }
    if (turn < 0) { for (let i = i0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } for (let i = n0; i < b.n; i++) for (let k = 12; k < 15; k++) b.i8[i * 32 + k] = -b.i8[i * 32 + k]; }
    return b;
  };
  SK.kit = {
    seed, setDetail, detail: () => detail, lod,
    rnd, sym, mat, setTint,
    sheet, hewn, stone, plank, peg, board, shingle, shingleRoof, straw, strap, billet,
    barrel, bench, lantern, well, woodpile, choppingBlock, wattle, timber,
  };
})();
