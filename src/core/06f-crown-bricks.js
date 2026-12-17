/* CROWNS AS THEY ARE, not as eggs (K_crownTrue). Twenty steps off and more, how much sun comes to a leaf was told by one line through an egg: every crown of a kind was dark on the same side in the same round way. Here each kind is
   cut into a small block of 20 x 28 x 20 cells, read off the leaves of its own model; through that block the sun is followed from eight sides, and the sky from all over, once an hour of the day. What is left in every cell goes into a
   volume, and leaves and tree pictures look it up where they asked the egg: one look in place of a sum.
   How much light a kind gets on the whole stays as it was with the egg, kind by kind; only where in the crown it falls is new.
   Based on voxelize.js of iso-rpg-engine by SamG-Coder, MIT License: samples spread over the leaves by the R2 sequence, leaf in a cell as 1 - exp(-cover), marching with leaps over the empty cells */
(() => {
  'use strict';
  const SK = window.SK;
  const kernel = () => {
    const X = 20, Y = 28, Z = 20, N = X * Y * Z, SIDES = 8, SKY = 14;
    /* tri: nine numbers a triangle, metres, the tree's foot at nought. leaf over every cubic metre, and the box it stands in */
    const voxelize = (tri) => {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], n = tri.length / 9; for (let i = 0; i < tri.length; i++) { const a = i % 3; if (tri[i] < lo[a]) lo[a] = tri[i]; if (tri[i] > hi[a]) hi[a] = tri[i]; }
      for (let a = 0; a < 3; a++) { const m = Math.max((hi[a] - lo[a]) * 0.03, 0.05); lo[a] -= m; hi[a] += m; } const size = hi.map((h, a) => h - lo[a]), D = [X, Y, Z], cell = size.map((s, a) => s / D[a]), V = new Float32Array(N), room = cell[0] * cell[1] * cell[2];
      const area = new Float32Array(n); let all = 0; for (let t = 0; t < n; t++) { const o = t * 9, ux = tri[o + 3] - tri[o], uy = tri[o + 4] - tri[o + 1], uz = tri[o + 5] - tri[o + 2], vx = tri[o + 6] - tri[o], vy = tri[o + 7] - tri[o + 1], vz = tri[o + 8] - tri[o + 2]; all += area[t] = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }
      const step = all / Math.max(60000, n); let r = 0.5, s = 0.5;
      for (let t = 0; t < n; t++) { const k = Math.max(1, Math.round(area[t] / step)), o = t * 9, w = area[t] / k / room; for (let i = 0; i < k; i++) { r = (r + 0.7548776662466927) % 1; s = (s + 0.5698402909980532) % 1; let a = r, b = s; if (a + b > 1) { a = 1 - a; b = 1 - b; } const c = 1 - a - b;
        const x = Math.floor((tri[o] * c + tri[o + 3] * a + tri[o + 6] * b - lo[0]) / cell[0]), y = Math.floor((tri[o + 1] * c + tri[o + 4] * a + tri[o + 7] * b - lo[1]) / cell[1]), z = Math.floor((tri[o + 2] * c + tri[o + 5] * a + tri[o + 8] * b - lo[2]) / cell[2]); if (x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z) V[(z * Y + y) * X + x] += w; } }
      return { V, lo, size, cell };
    };
    /* how many cells about an empty one are empty as well: so far a ray may leap at once */
    const leaps = (V) => { const J = new Uint8Array(N); for (let i = 0; i < N; i++) J[i] = V[i] > 0 ? 0 : 1; for (let d = 2; d <= 6; d++) for (let z = d - 1; z <= Z - d; z++) for (let y = d - 1; y <= Y - d; y++) for (let x = d - 1; x <= X - d; x++) { const i = (z * Y + y) * X + x; if (J[i] !== d - 1) continue; let ok = true; for (let c = -1; c <= 1 && ok; c++) for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) if (J[i + (c * Y + b) * X + a] < d - 1) { ok = false; break; } if (ok) J[i] = d; } return J; };
    /* leaf crossed from the middle of every cell toward d */
    const through = (b, J, d) => {
      const { V, cell } = b, out = new Float32Array(N), v = d.map((c, a) => c / cell[a]), m = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])), ds = 0.5 / m, sx = v[0] * ds, sy = v[1] * ds, sz = v[2] * ds;
      for (let z = 0, i = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) { let px = x + 0.5 + sx * 1.5, py = y + 0.5 + sy * 1.5, pz = z + 0.5 + sz * 1.5, sum = 0.25 * V[i]; for (let k = 0; k < 90; k++) { if (px < 0 || py < 0 || pz < 0 || px >= X || py >= Y || pz >= Z) break; const c = ((pz | 0) * Y + (py | 0)) * X + (px | 0), j = J[c]; sum += V[c]; const f = j > 1 ? (j - 1) * 2 : 1; px += sx * f; py += sy * f; pz += sz * f; } out[i] = sum * ds; }
      return out;
    };
    /* the egg it takes the place of (07b, tr_body), for the measure of light */
    const egg = (p, sun, e, at) => { const y = p[1] - at[1], k = Math.max(0, Math.min(1, (y / e[1] + 0.8) / 1.7)), slim = 1 + ((1 + (0.34 - 1) * k * k * (3 - 2 * k)) - 1) * e[2], r = [e[0] * slim, e[1], e[0] * slim], o = [(p[0] - at[0]) / r[0], y / r[1], (p[2] - at[2]) / r[2]], d = sun.map((c, a) => c / r[a]), l = Math.hypot(...o), c = Math.min(1, 0.97 / Math.max(l, 1e-3)); for (let a = 0; a < 3; a++) o[a] *= c; const A = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], B = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], q = Math.max(B * B - A * (o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 1), 0); return { own: Math.exp(-0.5 * Math.max((Math.sqrt(q) - B) / A, 0) / (2 * Math.min(e[0], e[1])) * e[3]), open: Math.max(0.006, (0.16 + 0.84 * ((t) => t * t * (3 - 2 * t))(Math.max(0, Math.min(1, (l - 0.35) / 0.65)))) * (0.4 + 0.6 * ((t) => t * t * (3 - 2 * t))(Math.max(0, Math.min(1, (o[1] + 0.9) / 1.7))))) }; };
    const fit = (want, T, W) => { let a = 0.001, b = 60; for (let i = 0; i < 26; i++) { const k = Math.sqrt(a * b); let s = 0, w = 0; for (let t = 0; t < T.length; t++) for (let i = 0; i < N; i++) if (W[i]) { s += Math.exp(-k * T[t][i]) * W[i]; w += W[i]; } if (s / w > want) a = k; else b = k; } return Math.sqrt(a * b); };
    /* what one kind gives: for every cell the sun's share as a0 + a1 cos + b1 sin + a2 cos2 + b2 sin2 of the side it comes from, and the sky's. up: the height of the sun */
    const bake = (tri, e, at, up) => {
      const b = tri.V ? tri : voxelize(tri), { V } = b, J = leaps(V), cu = Math.cos(up), su = Math.sin(up), T = [], O = []; for (let s = 0; s < SIDES; s++) { const a = s / SIDES * 2 * Math.PI; T.push(through(b, J, [Math.cos(a) * cu, su, Math.sin(a) * cu])); }
      for (let s = 0; s < SKY; s++) { const y = Math.sqrt((s + 0.5) / SKY), r = Math.sqrt(1 - y * y), a = s * 2.399963; O.push(through(b, J, [Math.cos(a) * r, y, Math.sin(a) * r])); }
      let wo = 0, wn = 0, ws = 0; for (let z = 0, i = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) if (V[i]) { const p = [b.lo[0] + (x + 0.5) * b.cell[0], b.lo[1] + (y + 0.5) * b.cell[1], b.lo[2] + (z + 0.5) * b.cell[2]]; for (let s = 0; s < SIDES; s += 2) { const a = s / SIDES * 2 * Math.PI, g = egg(p, [Math.cos(a) * cu, su, Math.sin(a) * cu], e, at); wo += g.own * V[i]; if (!s) ws += g.open * V[i]; wn += V[i]; } }
      const want = wo / wn, sky = ws / (wn / (SIDES / 2)), k = fit(want, T.filter((_, s) => s % 2 === 0), V), ks = fit(Math.min(sky, 0.95), O.filter((_, s) => s % 3 === 1), V), own = new Float32Array(N * 5), open = new Float32Array(N);
      for (let i = 0; i < N; i++) { for (let s = 0; s < SIDES; s++) { const a = s / SIDES * 2 * Math.PI, t = Math.exp(-k * T[s][i]); own[i * 5] += t / SIDES; own[i * 5 + 1] += t * Math.cos(a) * 2 / SIDES; own[i * 5 + 2] += t * Math.sin(a) * 2 / SIDES; own[i * 5 + 3] += t * Math.cos(2 * a) * 2 / SIDES; own[i * 5 + 4] += t * Math.sin(2 * a) * 2 / SIDES; } let o = 0; for (const q of O) o += Math.exp(-ks * q[i]); open[i] = o / SKY; }
      return { b, k, ks, want, sky, own, open, T };
    };
    return { X, Y, Z, N, SIDES, voxelize, leaps, through, egg, bake };
  };
  const ACROSS = 16, DOWN = 6, MAX = ACROSS * DOWN, K = kernel(), desk = (n) => SK.LIGHT.values[SK.LIGHT.names.indexOf(n)];
  /* every kind's cells go to a worker when the trees are read; the sun's way through them comes back for each hour */
  const worker = (src) => `const K = (${src})(), B = []; onmessage = (e) => { const m = e.data; if (m.b) { B[m.i] = m; return; }
    const W = K.X * ${ACROSS}, H = K.Y * ${DOWN}, out = new Uint8Array(W * H * K.Z * 2 * 4), q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (const b of B) { if (!b) continue; const r = K.bake(b.b, b.e, b.at, m.up), x0 = (b.i % ${ACROSS}) * K.X, y0 = (b.i / ${ACROSS} | 0) * K.Y; for (let z = 0, i = 0; z < K.Z; z++) for (let y = 0; y < K.Y; y++) for (let x = 0; x < K.X; x++, i++) { const o = ((z * H + y0 + y) * W + x0 + x) * 4, p = o + K.Z * H * W * 4, c = i * 5; out[o] = q(r.own[c]); out[o + 1] = q(r.own[c + 1] * 0.5 + 0.5); out[o + 2] = q(r.own[c + 2] * 0.5 + 0.5); out[o + 3] = q(r.open[i]); out[p] = q(r.own[c + 3] * 0.5 + 0.5); out[p + 1] = q(r.own[c + 4] * 0.5 + 0.5); } }
    postMessage({ hour: m.hour, out }, [out.buffer]); };`;
  let w = null, tex = null, ready = false, asked = '', lit = '', from = 0, busy = false, left = null; const UNIT = 17;
  SK.crownBricks = { kernel, UNIT, MAX, ms: 0,
    get wanted() { return desk('crownTrue') > 0 || desk('crownNet') > 0; }, get on() { return ready && desk('crownTrue') > 0.5 ? 1 : 0; }, get hour() { return lit; },
    /* vertices and indices of a kind as they lie in the file (25b): its first leaves are as good as any, they are laid out by chance */
    add(i, t, l) {
      const v = new DataView(l.vertices.buffer, l.vertices.byteOffset, l.vertices.byteLength), ix = new Uint32Array(l.indices.slice(l.woodTris * 12, l.woodTris * 12 + Math.min(14000, (l.indices.byteLength / 12 | 0) - l.woodTris) * 12).buffer); if (ix.length < 60 || i >= MAX) return;
      const tri = new Float32Array(ix.length * 3); for (let k = 0; k < ix.length; k++) for (let a = 0; a < 3; a++) tri[k * 3 + a] = v.getInt16(ix[k] * 28 + a * 2, true) * t.scale; const b = K.voxelize(tri); t.brick = b; t.brickLo = [b.lo[0] - t.eggAt[0], b.lo[1] - t.eggAt[1], b.lo[2] - t.eggAt[2], i]; t.brickSize = b.size;
      /* for the nets: as much leaf as its rings had (06b, leafProfile) */
      let all = 0, want = 0; const room = b.cell[0] * b.cell[1] * b.cell[2]; for (const q of b.V) all += q * room; for (let h = 0; h < 12; h++) for (let r = 0; r < 8; r++) want += t.profile[h * 8 + r] * Math.PI * ((r + 1) ** 2 - r ** 2) * (t.radius / 8) ** 2 * (t.height / 12); t.brickLeaf = want / all;
      if (!w) w = new Worker(URL.createObjectURL(new Blob([worker(kernel.toString())], { type: 'text/javascript' }))); w.postMessage({ i, b, e: t.egg, at: t.eggAt.slice(0, 3) });
    },
    /* leaf over a cubic metre, at a place in the tree's own metres */
    leafAt(t, x, y, z) { const b = t.brick, p = (x - b.lo[0]) / b.cell[0] - 0.5, q = (y - b.lo[1]) / b.cell[1] - 0.5, r = (z - b.lo[2]) / b.cell[2] - 0.5, i = Math.floor(p), j = Math.floor(q), k = Math.floor(r); if (i < -1 || j < -1 || k < -1 || i >= K.X || j >= K.Y || k >= K.Z) return 0; let s = 0; for (let c = 0; c < 8; c++) { const a = i + (c & 1), d = j + (c >> 1 & 1), e = k + (c >> 2); if (a < 0 || d < 0 || e < 0 || a >= K.X || d >= K.Y || e >= K.Z) continue; s += b.V[(e * K.Y + d) * K.X + a] * (c & 1 ? p - i : 1 - p + i) * (c & 2 ? q - j : 1 - q + j) * (c & 4 ? r - k : 1 - r + k); } return s * t.brickLeaf; },
    /* once a picture, by whoever draws trees */
    bind(gl, sky) {
      if (!w) return; const name_ = sky.time === undefined ? sky.name : 'up' + Math.round(Math.asin(sky.sunDir[1]) * 57.3 / 3); if (asked !== name_ && !busy) { asked = name_; busy = true; from = performance.now(); w.onmessage = (e) => { busy = false; if (e.data.hour !== asked) return; if (!tex) { tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + UNIT); gl.bindTexture(gl.TEXTURE_3D, tex); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, K.X * ACROSS, K.Y * DOWN, K.Z * 2); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, a, b); }
        gl.activeTexture(gl.TEXTURE0 + UNIT); gl.bindTexture(gl.TEXTURE_3D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (ready && sky.time !== undefined) { left = { data: e.data.out, z: 0 }; lit = e.data.hour; return; } gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, K.X * ACROSS, K.Y * DOWN, K.Z * 2, gl.RGBA, gl.UNSIGNED_BYTE, e.data.out); ready = true; lit = e.data.hour; SK.crownBricks.ms = performance.now() - from; }; w.postMessage({ hour: name_, up: Math.asin(sky.sunDir[1]) }); }
      if (tex) { gl.activeTexture(gl.TEXTURE0 + UNIT); gl.bindTexture(gl.TEXTURE_3D, tex); if (left) { const A = K.X * ACROSS, B = K.Y * DOWN, n = 4; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, left.z, A, B, n, gl.RGBA, gl.UNSIGNED_BYTE, left.data, left.z * A * B * 4); left.z += n; if (left.z >= K.Z * 2) left = null; } }
    },
  };
  /* own and open in place of the egg's (07b, tr_body), the same grain laid over them. lo.xyz: the corner of the block from the middle of the egg, lo.w: which kind */
  SK.GLSL_CROWN_BRICKS = `
uniform highp sampler3D uBricks; uniform float uBrickOn;
void tr_bricks(vec3 p, vec3 sun, vec4 lo, vec3 size, float ao, inout float open, inout float own){
  if (size.x <= 0.0) return; vec3 D = vec3(${K.X}.0, ${K.Y}.0, ${K.Z}.0), c = clamp((p - lo.xyz) / size * D, vec3(0.5), D - 0.5) + vec3(mod(lo.w, ${ACROSS}.0) * D.x, floor(lo.w / ${ACROSS}.0) * D.y, 0.0), all_ = vec3(${K.X * ACROSS}.0, ${K.Y * DOWN}.0, ${K.Z * 2}.0);
  vec4 a = textureLod(uBricks, c / all_, 0.0); vec2 b = textureLod(uBricks, (c + vec3(0.0, 0.0, D.z)) / all_, 0.0).rg * 2.0 - 1.0, w = normalize(sun.xz + 1e-5);
  float grain = mix(0.34, 1.42, smoothstep(0.08, 0.82, ao)); own = clamp((a.r + dot(a.gb * 2.0 - 1.0, w) + b.x * (w.x * w.x - w.y * w.y) + b.y * 2.0 * w.x * w.y) * grain, 0.0, 1.0); open = clamp(a.a * grain, 0.006, 1.0);
}`;
})();
