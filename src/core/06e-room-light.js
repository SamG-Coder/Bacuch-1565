/* The light that is thrown about in a room. It is worked out beforehand, for each house by itself and off the main thread: floor, walls and ceiling are cut into
   squares of half a metre; sky and lit ground through every window, the sun's patch, the open door and the fire each light the squares they can see; the squares light
   one another (four times to and fro, with partitions, stove and chests standing in between), and through a doorway the light goes on into the next room. What comes of
   it is kept on a net of 6 x 3 x 6 points a room, how much and from where. At run time only the shares are added up: how far the door stands open, how the fire flickers.
   The picture reads it from a uniform block, for all sixteen texture places are taken. */
(() => {
  'use strict';
  const SK = window.SK, NX = 5, NY = 3, NZ = 6, N = NX * NY * NZ, KINDS = 6, ROOMS = (SK.ROOMS = 5);      /* sky, lit ground, door, sun, sun through the door, fire */

  SK.GLSL_PROBES = `
#ifndef NO_ROOMS
layout(std140) uniform SkRooms { vec4 uProbe[${N * 2 * ROOMS}]; };
/* what falls on a face at P that looks along N_, thrown back by floor, walls and things of room r */
vec3 sk_roomBounce(vec3 P, vec3 N_, int r){
  vec3 d = P + N_ * 0.12 - uRoomA[r].xyz; vec2 a = uRoomB[r].xy, b = vec2(-a.y, a.x); vec3 n = vec3(dot(N_.xz, a), N_.y, dot(N_.xz, b));
  vec3 g = clamp((vec3(dot(d.xz, a) / (2.0 * uRoomB[r].z) + 0.5, d.y / uRoomA[r].w, dot(d.xz, b) / (2.0 * uRoomB[r].w) + 0.5) - 0.04) / 0.92, 0.0, 1.0) * vec3(${NX - 1}.0, ${NY - 1}.0, ${NZ - 1}.0);
  ivec3 i = ivec3(min(floor(g), vec3(${NX - 2}.0, ${NY - 2}.0, ${NZ - 2}.0))); vec3 f = g - vec3(i); vec3 c = vec3(0.0), v = vec3(0.0);
  for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2); vec3 w3 = mix(1.0 - f, f, vec3(o)); float w = w3.x * w3.y * w3.z; ivec3 q = i + o; int at = (r * ${N} + q.x + ${NX} * (q.z + ${NZ} * q.y)) * 2; vec4 s = uProbe[at]; c += w * s.rgb; v += w * s.a * uProbe[at + 1].xyz; }
  float m = dot(c, vec3(0.2126, 0.7152, 0.0722)); return c * max(0.25 + 0.5 * dot(v, n) / max(m, 1e-9), 0.04);
}
#endif
`;

  function worker() {
    const solve = (H) => {
      const { NX, NY, NZ, KINDS } = H, S = H.S, boxes = S.rooms.map(() => []);
      const roomOf = (x, y) => { for (let i = 0; i < S.rooms.length; i++) { const r = S.rooms[i]; if (x >= r.x0 - 0.1 && x <= r.x1 + 0.1 && Math.abs(y - r.y0) < 0.3) return i; } return -1; };
      for (const [x, z, w, d, h, y] of S.blocks) { const i = roomOf(x, y); if (i >= 0 && h > 0.3) boxes[i].push([x - w / 2 + 0.03, y, z - d / 2 + 0.03, x + w / 2 - 0.03, y + h, z + d / 2 - 0.03]); }
      const free = (B, p, q) => { for (const b of B) { let a = 0.001, c = 0.999; for (let k = 0; k < 3; k++) { const d = q[k] - p[k]; if (Math.abs(d) < 1e-9) { if (p[k] < b[k] || p[k] > b[k + 3]) { a = 2; break; } continue; } let s = (b[k] - p[k]) / d, t = (b[k + 3] - p[k]) / d; if (s > t) { const o = s; s = t; t = o; } if (s > a) a = s; if (t < c) c = t; if (a > c) break; } if (a < c) return false; } return true; };
      const inBox = (B, p) => B.find((b) => p[0] > b[0] && p[0] < b[3] && p[1] > b[1] && p[1] < b[4] && p[2] > b[2] && p[2] < b[5]);
      const sun = H.sun, up = sun[1] > 0.02;
      /* does the sun come through this opening to p: through the hole at the inner and the outer face of the wall, and in under the eaves */
      const sunny = (v, p) => {
        const s = v.n[0] * sun[0] + v.n[2] * sun[2]; if (!up || s < 0.05) return 0;
        const t0 = ((v.c[0] - p[0]) * v.n[0] + (v.c[2] - p[2]) * v.n[2]) / s; if (t0 <= 0) return 0;
        for (const [far, ex] of [[0, 0.05], [S.deep || 0.25, 0]]) { const t = t0 + far / s, x = p[0] + sun[0] * t - v.c[0], y = p[1] + sun[1] * t - v.c[1], z = p[2] + sun[2] * t - v.c[2], u = Math.abs(v.n[0]) > 0.5 ? z : x; if (Math.abs(u) > v.hw + ex || Math.abs(y) > v.hh + ex) return 0; }
        const y = p[1] + sun[1] * t0; if (Math.abs(v.n[2]) > 0.5 && (S.eave - y) / sun[1] * s < S.over + 0.15) return 0;
        return 1;
      };
      const P = S.rooms.map((r, ri) => {
        const RHO = { w: r.rho[0], f: r.rho[1], c: r.rho[2] }, gap = (x, z, down) => r.gates.some((g) => g.n[1] && Math.abs(x - g.c[0]) < g.hw && Math.abs(z - g.c[2]) < g.hh), L = [], add = (p, n, a, rho, o) => { if (inBox(boxes[ri], [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02])) return; L.push(Object.assign({ p, n, a, rho }, o)); }, grid = (a, b, s) => { const n = Math.max(2, Math.round((b - a) / s)), d = (b - a) / n; return Array.from({ length: n }, (_, i) => [a + (i + 0.5) * d, d]); };
        const gx = grid(r.x0, r.x1, 0.5), gz = grid(r.z0, r.z1, 0.5), gy = grid(r.y0, r.y1, 0.52), cx = grid(r.x0, r.x1, 0.8), cz = grid(r.z0, r.z1, 0.8);
        const top = (x, z) => (r.tan ? Math.min(r.y1 - Math.abs(z) * r.tan, r.hipE && x > 0 ? r.y1 - (x - r.hipAt) * r.tan : 1e9, r.hipW && x < 0 ? r.y1 - (-x - r.hipAt) * r.tan : 1e9) : r.y1);
        for (const [x, a] of gx) for (const [z, b] of gz) if (top(x, z) > r.y0 + 0.15 && !(r.upper && gap(x, z))) add([x, r.y0, z], [0, 1, 0], a * b, RHO.f);
        if (r.tan) { const l = Math.hypot(1, r.tan); for (const [x, a] of cx) for (const [z, b] of cz) { const y = top(x, z); if (y < r.y0 + 0.1) continue; const hip = y < r.y1 - Math.abs(z) * r.tan - 1e-6; add([x, y, z], hip ? [-Math.sign(x) * r.tan / l, -1 / l, 0] : [0, -1 / l, -Math.sign(z) * r.tan / l], a * b * l, RHO.c); } }
        else if (!r.open) for (const [x, a] of cx) for (const [z, b] of cz) if (!gap(x, z)) add([x, r.y1, z], [0, -1, 0], a * b, RHO.c);
        const hole = (p, n) => r.wins.some((v) => Math.abs(v.n[0] + n[0]) + Math.abs(v.n[2] + n[2]) < 0.2 && Math.abs(v.n[0] ? p[2] - v.c[2] : p[0] - v.c[0]) < v.hw && Math.abs(p[1] - v.c[1]) < v.hh), dark = (y) => 1 - 0.8 * Math.min(1, Math.max(0, ((y - r.y0) / (r.y1 - r.y0) - r.soot + 0.15) / 0.3)), gate = (p, n) => r.gates.some((g) => !g.n[1] && Math.abs(n[0]) > 0.5 && Math.abs(p[0] - g.c[0]) < 0.4 && Math.abs(p[2] - g.c[2]) < g.hw && Math.abs(p[1] - g.c[1]) < g.hh);      /* black with smoke from a height of its own */
        for (const [y, a] of gy) { for (const [x, b] of gx) for (const s of [-1, 1]) { const p = [x, y, s > 0 ? r.z1 : r.z0], n = [0, 0, -s]; if (!hole(p, n) && !(r.tan && y > top(x, s > 0 ? r.z1 : r.z0))) add(p, n, a * b, RHO.w * dark(y)); } for (const [z, b] of gz) for (const s of [-1, 1]) { const p = [s > 0 ? r.x1 : r.x0, y, z], n = [-s, 0, 0]; if (!hole(p, n) && !gate(p, n) && !(r.tan && y > top(p[0] * 0.999, z))) add(p, n, a * b, RHO.w * dark(y)); } }
        /* the doorways to the next rooms: what falls on one side goes on from the other */
        for (const g of r.gates) { const k = g.a === ri ? 1 : -1, to = g.a === ri ? g.b : g.a, up = g.n[1] > 0, nu = Math.max(1, Math.round(2 * g.hw / 0.6)), nv = Math.max(1, Math.round(2 * g.hh / 0.6)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = ((i + 0.5) / nu * 2 - 1) * g.hw, v = ((j + 0.5) / nv * 2 - 1) * g.hh, n = g.n.map((q) => -k * q); L.push({ p: up ? [g.c[0] + u, (k > 0 ? r.y1 : r.y0) - k * 0.02, g.c[2] + v] : [(k > 0 ? r.x1 : r.x0) - k * 0.02, g.c[1] + v, g.c[2] + u], n, a: 4 * g.hw * g.hh / nu / nv, rho: 0, way: to, key: g.id + ':' + i + ':' + j }); } }
        return L;
      });
      P.forEach((L, i) => L.forEach((q) => { if (q.way !== undefined) q.twin = (P[q.way] || []).find((o) => o.way === i && o.key === q.key); }));
      /* light of the first hand on a point that looks along n; with n null: [total, x, y, z] for a net point, then only what comes from this very room's fire and windows is left out (the shader gives that itself) */
      const first = (ri, p, n, out) => {
        const r = S.rooms[ri], B = boxes[ri];
        for (const v of r.wins) { const nx = Math.max(1, Math.round(v.hw * 2 / 0.4)), ny = Math.max(1, Math.round(v.hh * 2 / 0.4)), a = 4 * v.hw * v.hh / nx / ny;
          for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = ((i + 0.5) / nx * 2 - 1) * v.hw, y = ((j + 0.5) / ny * 2 - 1) * v.hh, q = [v.c[0] + (v.n[0] ? 0 : u), v.c[1] + y, v.c[2] + (v.n[0] ? u : 0)], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], l = Math.sqrt(l2) || 1e-3, ct = (d[0] * v.n[0] + d[2] * v.n[2]) / l, cs = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l; if (ct <= 0 || cs <= 0 || !free(B, p, q)) continue;
            const e = a * ct * cs / (Math.PI * l2 + a), sky = Math.min(1, Math.max(0, d[1] / l * 4 + 0.35)) * (Math.abs(v.n[2]) > 0.5 ? 0.6 : 0.85); if (v.door) out[2] += e * 0.5; else { out[0] += e * sky; out[1] += e * (1 - sky); } }
          const s = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]; if (s > 0 && sunny(v, p) && free(B, p, [p[0] + sun[0] * 9, p[1] + sun[1] * 9, p[2] + sun[2] * 9])) out[v.door ? 4 : 3] += s; }
        for (const f of r.fires) { const l_ = f.lamp || f.p, d = [l_[0] - p[0], l_[1] - p[1], l_[2] - p[2]], d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], l = Math.sqrt(d2) || 1e-3, q = d2 / (f.r * f.r); if (q >= 1) continue; const cs = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l; if (cs <= 0) continue; const b = B.filter((o) => !(l_[0] > o[0] && l_[0] < o[3] && l_[2] > o[2] && l_[2] < o[5] && l_[1] < o[4])); if (free(b, p, l_)) out[5] += f.i * (1 - q) * (1 - q) / (1 + d2 * 0.6) * cs; }
      };
      /* which squares see which */
      const FF = P.map((L, ri) => { const n = L.length, F = new Float32Array(n * n), B = boxes[ri]; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = L[i], b = L[j], d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], ca = d[0] * a.n[0] + d[1] * a.n[1] + d[2] * a.n[2], cb = -(d[0] * b.n[0] + d[1] * b.n[1] + d[2] * b.n[2]); if (ca <= 1e-4 || cb <= 1e-4) continue; const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; if (B.length && !free(B, a.p, b.p)) continue; const k = ca * cb / l2; F[i * n + j] = k * b.a / (Math.PI * l2 + b.a); F[j * n + i] = k * a.a / (Math.PI * l2 + a.a); } return F; });
      const E = P.map((L, ri) => { const e = new Float32Array(L.length * KINDS); L.forEach((q, i) => { const o = [0, 0, 0, 0, 0, 0]; first(ri, [q.p[0] + q.n[0] * 0.01, q.p[1] + q.n[1] * 0.01, q.p[2] + q.n[2] * 0.01], q.n, o); for (let k = 0; k < KINDS; k++) e[i * KINDS + k] = o[k]; }); return e; });
      const give = (get) => P.map((L, ri) => { const b = new Float32Array(L.length * KINDS); L.forEach((q, i) => { for (let k = 0; k < KINDS; k++) b[i * KINDS + k] = q.way !== undefined ? (q.twin ? get[q.way][P[q.way].indexOf(q.twin) * KINDS + k] : 0) : get[ri][i * KINDS + k] * q.rho; }); return b; });
      let B = give(E); const sum = B.map((b) => b.slice());
      for (let t = 0; t < 4; t++) { const got = P.map((L, ri) => { const n = L.length, F = FF[ri], b = B[ri], g = new Float32Array(n * KINDS); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const f = F[i * n + j]; if (f) for (let k = 0; k < KINDS; k++) g[i * KINDS + k] += f * b[j * KINDS + k]; } return g; }); B = give(got); B.forEach((b, r) => b.forEach((v, i) => { sum[r][i] += v; })); }
      /* and what comes of it at the points of the net: how much from all round, and the way it comes */
      return S.rooms.map((r, ri) => { const out = new Float32Array(NX * NY * NZ * KINDS * 4), L = P[ri], bx = boxes[ri], at = (i, n, a, b) => a + (0.04 + 0.92 * i / (n - 1)) * (b - a), bad = [];
        for (let y = 0; y < NY; y++) for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { const id = x + NX * (z + NZ * y), p = [at(x, NX, r.x0, r.x1), at(y, NY, r.y0, r.y1), at(z, NZ, r.z0, r.z1)]; if (inBox(bx, p)) { bad.push([id, p]); continue; }
          for (let j = 0; j < L.length; j++) { const q = L[j], d = [q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], l = Math.sqrt(l2) || 1e-3, c = -(d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2]) / l; if (c <= 0 || (bx.length && !free(bx, p, q.p))) continue; const e = c * q.a / (Math.PI * l2 + q.a); for (let k = 0; k < KINDS; k++) { const v = e * sum[ri][j * KINDS + k]; if (!v) continue; const o = (id * KINDS + k) * 4; out[o] += v; out[o + 1] += v * d[0] / l; out[o + 2] += v * d[1] / l; out[o + 3] += v * d[2] / l; } } }
        /* a point of the net inside the stove takes after the nearest one that is not */
        for (const [id, p] of bad) { let best = 1e9, who = -1; for (let y = 0; y < NY; y++) for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { const o = x + NX * (z + NZ * y); if (bad.some((b) => b[0] === o)) continue; const d = Math.hypot(at(x, NX, r.x0, r.x1) - p[0], at(y, NY, r.y0, r.y1) - p[1], at(z, NZ, r.z0, r.z1) - p[2]); if (d < best) { best = d; who = o; } } if (who >= 0) out.copyWithin(id * KINDS * 4, who * KINDS * 4, (who + 1) * KINDS * 4); }
        return out; });
    };
    self.onmessage = (e) => { const out = solve(e.data); self.postMessage({ id: e.data.id, key: e.data.key, out }, out.map((o) => o.buffer)); };
  }

  /* what walls, floor and ceiling throw back: lime is pale, logs and beaten earth dark, a smoked ceiling next to nothing */
  const rhoOf = (S, r) => r.rho || (r.loft ? [0.16, 0.26, 0.13] : r.up ? [0.46, 0.20, 0.17] : r.kind === 'jizba' || r.kind === 'one' ? [S.poor && S.log ? 0.16 : 0.42, 0.19, S.log ? 0.035 : 0.12] : r.kind === 'hall' ? [0.15, 0.19, 0.06] : [S.log ? 0.17 : 0.36, 0.19, 0.12]);
  SK.createRoomLight = (gl) => {
    const data = new Float32Array(N * 2 * ROOMS * 4), ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    let w = null, key = '', tell = null; SK.roomLightReady = null;
    const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    return {
      bind() { gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); },
      /* every house anew when the sun has moved: the nearest first */
      work(homes, sunDir, eye) {
        const k = SK.daylight ? sunDir.map((v) => v.toFixed(1)).join() : sunDir.map((v) => v.toFixed(3)).join(); if (k === key || !homes.length) return; if (SK.daylight && SK.bakedRooms && SK.bakedRooms.ready) homes = homes.filter((h) => !SK.bakedRooms.has(h.key)); if (!homes.length) return; key = k;
        if (!w) { w = new Worker(URL.createObjectURL(new Blob([`(${worker.toString()})()`], { type: 'text/javascript' }))); w.onmessage = (e) => { const h = homes[e.data.id]; if (e.data.key !== key) return; h.net = e.data.out; if (--w.left <= 0 && tell) tell(); }; w.onerror = (e) => console.error('room light: ' + e.message); }
        SK.roomLightReady = new Promise((r) => { tell = r; }); w.left = homes.length;
        const D = (h) => Math.hypot(h.at[0] - eye[0], h.at[2] - eye[2]);
        for (const h of homes.slice().sort((a, b) => D(a) - D(b))) { const m = h.t.m, s = SK.v3.norm([sunDir[0] * m[0] + sunDir[1] * m[1] + sunDir[2] * m[2], sunDir[1], sunDir[0] * m[8] + sunDir[1] * m[9] + sunDir[2] * m[10]]), S = h.S;
          w.postMessage({ id: homes.indexOf(h), key, NX, NY, NZ, KINDS, sun: s, S: { y0: S.y0, blocks: S.blocks, deep: S.log ? 0.3 : 0.55, eave: S.w.H + 0.1, over: S.w.over === undefined ? 0.6 : S.w.over, rooms: S.rooms.map((r) => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0: r.z0, z1: r.z1, open: !!r.open, upper: !!(r.up || r.loft), tan: r.slope ? S.tan : 0, hipE: r.hipE, hipW: r.hipW, hipAt: S.X - S.Z, rho: rhoOf(S, r), soot: r.kind === 'jizba' ? 0.74 : r.kind === 'hall' ? 0.7 : 1.4, gates: r.gates, wins: r.wins.map((v) => ({ c: v.c, n: v.n, hw: v.hw, hh: v.hh, door: !!v.door, })), fires: r.fires.filter((f) => !f.night && !f.only).map((f) => ({ p: f.p, lamp: f.lamp, r: f.r, i: f.i })) })) } }); }
      },
      /* the shares added up for the rooms about the eye. of: the light of each kind, in colours */
      fill(R, of) {
        if (!R.length) return; data.fill(0);
        R.forEach((r, n) => { const net = r.h.net && r.h.net[r.h.rooms.indexOf(r)]; if (!net) return; const open = r.h.open * 0.95, c = [of.sky, of.ground, of.door.map((v) => v * open), of.sun, of.sun.map((v) => v * open), of.fire.map((v) => v * (r.h.flick === undefined ? 1 : r.h.flick))], m = c.map(lum);
          for (let i = 0; i < N; i++) { const o = (n * N + i) * 8; let L = 0, x = 0, y = 0, z = 0, a = 0, b = 0, d = 0; for (let k = 0; k < KINDS; k++) { const q = (i * KINDS + k) * 4, e = net[q]; if (!e) continue; a += e * c[k][0]; b += e * c[k][1]; d += e * c[k][2]; L += e * m[k]; x += net[q + 1] * m[k]; y += net[q + 2] * m[k]; z += net[q + 3] * m[k]; } data[o] = a; data[o + 1] = b; data[o + 2] = d; data[o + 3] = 1; data[o + 4] = x; data[o + 5] = y; data[o + 6] = z; } });
        gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data, 0, R.length * N * 8); gl.bindBuffer(gl.UNIFORM_BUFFER, null);
      },
    };
  };
})();
