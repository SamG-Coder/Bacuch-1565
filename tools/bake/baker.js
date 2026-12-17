/* THE BAKER. A workshop tool, never part of the game: it needs WebGPU, the game does not. Give it triangles, what they throw back, where light comes from and where it is to be measured, and it says how much light arrives there and
   from where, for each kind of light by itself and for red, green and blue by themselves, after as many bounces as there are.

     const out = await PEC.bake({
       tris:   Float32Array,   nine numbers a triangle, metres
       alb:    Float32Array,   three a triangle: how much of red, green, blue it throws back, 0..1 (linear)
       glow:   Float32Array,   optional, three a triangle: light of its own (embers); counted in the kind 'glow'
       group:  Uint8Array,     optional, one a triangle: bits; a triangle is left out when (group & hide) is not 0
       hide:   number,         which groups are not there this time (an open door: hide the group its leaf is in)
       kinds:  [{ name, type: 'sky' },                     1 from everywhere above that is open to it
                { name, type: 'ground' },                  1 from below the horizon
                { name, type: 'sun', dir: [x, y, z] },     1 on a face square to it
                { name, type: 'fire', at: [x, y, z], r, i, size },   the game's own fall-off (06e): i (1 - d2/r2)^2 / (1 + 0.6 d2)
                { name, type: 'glow' }],                   at most eight; fires of one name add up
       rooms:  [{ at: [x, y, z], ax: [cos, sin], size: [sx, sy, sz], n: [nx, ny, nz], inside: (x, y, z) => true }, ...],   inside: optional, for a room under a slanting roof; boxes of points that light is handed on through: at is the corner, ax the way x runs on the level; a thin wall between two of
                                                                                         them keeps them apart. Where a ray ends outside of all of them it meets only light of the first hand
       points: Float32Array,   three a point: where the answer is wanted; nothing given: the points of the rooms themselves
       skip:   Uint8Array,     optional, one a point: 1 where the point is no part of any room
       direct: boolean,        true: the answer holds the open sky as well as what is thrown back (for a village); false: only what is thrown back (a room: windows, sun and fire are worked out in the game)
       stages, rays, last      how often the net is worked out from itself (8), rays a point each time (512), and for the answer (4096)
     });
     out: { data: Float32Array, points, kinds, ms }   data[point][kind][channel] = [mean, x, y, z]; mean is 1/pi times the light from all round, the rest the same light with the way it comes from: what falls on a face that looks
     along n is mean * 0.25 + 0.5 * (x, y, z) . n   (times pi, if it is wanted as irradiance) - the very measure src/core/06e-room-light.js keeps

   How it works: rays end in the net of points, and the net is worked out from itself again and again, so the light gains a bounce each time (cache.wgsl and radiance.wgsl of iso-rpg-engine by SamG-Coder, MIT License). Light from the
   sky and the sun is asked for by a ray of its own from every spot a ray ends on */
(() => {
  'use strict';
  /* ---------- a tree of boxes over the triangles: the split that costs least, twelve trials an axis ---------- */
  const tree = (tris) => {
    const n = tris.length / 9, idx = new Uint32Array(n), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), mid = new Float32Array(n * 3); for (let i = 0; i < n; i++) { idx[i] = i; for (let a = 0; a < 3; a++) { const p = tris[i * 9 + a], q = tris[i * 9 + 3 + a], r = tris[i * 9 + 6 + a]; lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r); mid[i * 3 + a] = (lo[i * 3 + a] + hi[i * 3 + a]) / 2; } }
    const F = new Float32Array(Math.max(1, 2 * n) * 8), U = new Uint32Array(F.buffer); let used = 1; const B = 12, stack = [[0, 0, n]]; let deep = 0;
    while (stack.length) {
      const [node, from, to] = stack.pop(), o = node * 8; let a0 = [1e30, 1e30, 1e30], a1 = [-1e30, -1e30, -1e30], c0 = [1e30, 1e30, 1e30], c1 = [-1e30, -1e30, -1e30]; deep = Math.max(deep, stack.length);
      for (let k = from; k < to; k++) { const i = idx[k] * 3; for (let a = 0; a < 3; a++) { if (lo[i + a] < a0[a]) a0[a] = lo[i + a]; if (hi[i + a] > a1[a]) a1[a] = hi[i + a]; if (mid[i + a] < c0[a]) c0[a] = mid[i + a]; if (mid[i + a] > c1[a]) c1[a] = mid[i + a]; } }
      for (let a = 0; a < 3; a++) { F[o + a] = a0[a] - 1e-4; F[o + 4 + a] = a1[a] + 1e-4; } const many = to - from; let best = 1e30, axis = -1, cut = 0;
      if (many > 3) for (let a = 0; a < 3; a++) { const w = c1[a] - c0[a]; if (w < 1e-6) continue; const b = Array.from({ length: B }, () => [1e30, 1e30, 1e30, -1e30, -1e30, -1e30, 0]); for (let k = from; k < to; k++) { const i = idx[k] * 3, q = b[Math.min(B - 1, Math.floor((mid[i + a] - c0[a]) / w * B))]; q[6]++; for (let d = 0; d < 3; d++) { if (lo[i + d] < q[d]) q[d] = lo[i + d]; if (hi[i + d] > q[3 + d]) q[3 + d] = hi[i + d]; } }
        const cost = (from_, step) => { const r = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30], out = []; let m = 0; for (let k = from_; k >= 0 && k < B; k += step) { const q = b[k]; m += q[6]; for (let d = 0; d < 3; d++) { r[d] = Math.min(r[d], q[d]); r[3 + d] = Math.max(r[3 + d], q[3 + d]); } const x = r[3] - r[0], y = r[4] - r[1], z = r[5] - r[2]; out[k] = m ? m * (x * y + y * z + z * x) : 0; } return out; }, L = cost(0, 1), R = cost(B - 1, -1); for (let k = 0; k < B - 1; k++) { const s = L[k] + R[k + 1]; if (s < best && L[k] && R[k + 1]) { best = s; axis = a; cut = c0[a] + w * (k + 1) / B; } } }
      if (axis < 0) { U[o + 3] = from; U[o + 7] = many; continue; }
      let i = from, j = to - 1; while (i <= j) { if (mid[idx[i] * 3 + axis] < cut) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; j--; } } if (i === from || i === to) i = (from + to) >> 1;
      const left = used; used += 2; U[o + 3] = left; U[o + 7] = 0; stack.push([left + 1, i, to], [left, from, i]);
    }
    return { nodes: F.slice(0, used * 8), idx, deep };
  };

  const SHADER = (K, rooms, G) => `
struct Tri { a: vec3f, group: u32, u: vec3f, alb: u32, v: vec3f, glow: u32 }
struct Node { lo: vec3f, first: u32, hi: vec3f, many: u32 }
struct Kind { dir: vec3f, kind: u32, r: f32, i: f32, size: f32, slot: u32 }
struct Room { at: vec3f, start: u32, ax: vec2f, pad: vec2f, size: vec3f, pad2: f32, n: vec3u, pad3: u32 }
struct Job { first: u32, many: u32, rays: u32, salt: u32, hide: u32, direct: u32, net: u32, kinds: u32 }
@group(0) @binding(0) var<storage, read> tris: array<Tri>;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> points: array<vec4f>;
@group(0) @binding(3) var<storage, read> was: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> sum: array<vec4f>;
@group(0) @binding(5) var<uniform> job: Job;
@group(0) @binding(6) var<uniform> kinds: array<Kind, 24>;
@group(0) @binding(7) var<uniform> rooms: array<Room, ${Math.max(1, rooms)}>;
const K = ${K}u; const PI = 3.14159265;
var<private> seed: u32;
fn rnd() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
fn rgb(c: u32) -> vec3f { let e = unpack4x8unorm(c); return e.rgb * e.rgb * select(1.0, 16.0, e.a > 0.5); }
struct Hit { t: f32, tri: u32, n: vec3f, back: bool }
fn box(n: Node, o: vec3f, inv: vec3f, far: f32) -> f32 { let a = (n.lo - o) * inv; let b = (n.hi - o) * inv; let lo = min(a, b); let hi = max(a, b); let s = max(max(lo.x, lo.y), max(lo.z, 0.0)); let e = min(min(hi.x, hi.y), min(hi.z, far)); return select(1e30, s, s <= e); }
fn trace(o: vec3f, d: vec3f, far: f32, any: bool) -> Hit {
  let inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9)); var h = Hit(far, 0xffffffffu, vec3f(0.0), false); var stack: array<u32, 48>; var top = 0; var at = 0u;
  for (var guard = 0; guard < 4000; guard++) {
    let n = nodes[at];
    if (n.many > 0u) { for (var i = n.first; i < n.first + n.many; i++) { let t = tris[i]; if ((t.group & job.hide) != 0u) { continue; } let p = cross(d, t.v); let det = dot(t.u, p); if (abs(det) < 1e-12) { continue; } let s = o - t.a; let u = dot(s, p) / det; if (u < 0.0 || u > 1.0) { continue; } let q = cross(s, t.u); let v = dot(d, q) / det; if (v < 0.0 || u + v > 1.0) { continue; } let w = dot(t.v, q) / det; if (w > 1e-4 && w < h.t) { h.t = w; h.tri = i; if (any) { return h; } } } }
    else { var a = n.first; var b = n.first + 1u; var da = box(nodes[a], o, inv, h.t); var db = box(nodes[b], o, inv, h.t); if (db < da) { let x = a; a = b; b = x; let y = da; da = db; db = y; } if (da < 1e29) { if (db < 1e29 && top < 48) { stack[top] = b; top++; } at = a; continue; } }
    if (top == 0) { break; } top--; at = stack[top];
  }
  if (h.tri != 0xffffffffu) { let t = tris[h.tri]; let n = normalize(cross(t.u, t.v)); h.back = dot(n, d) > 0.0; h.n = select(n, -n, h.back); }
  return h;
}
/* the net at p, for a face that looks along n: nought outside of all rooms */
fn net(p: vec3f, n: vec3f, out: ptr<function, array<vec3f, ${K}>>) {
  for (var r = 0u; r < ${rooms}u; r++) {
    let R = rooms[r]; let d = p - R.at; let g0 = vec3f(dot(d.xz, R.ax), d.y, dot(d.xz, vec2f(-R.ax.y, R.ax.x))) / R.size; if (any(g0 < vec3f(-0.03)) || any(g0 > vec3f(1.03))) { continue; }
    let g = clamp(g0 * vec3f(R.n) - 0.5, vec3f(0.0), vec3f(R.n) - 1.0); let i = vec3u(g); let f = g - vec3f(i); var all = 0.0;
    for (var k = 0u; k < 8u; k++) { let o = vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u); let q = min(i + o, R.n - 1u); let m = mix(1.0 - f, f, vec3f(o)); let id = R.start + q.x + R.n.x * (q.z + R.n.z * q.y); let good = was[id * (K * 3u + 1u)].x; let w = (m.x * m.y * m.z + 1e-4) * good; if (w <= 0.0) { continue; } all += w;
      for (var c = 0u; c < K; c++) { let at = id * (K * 3u + 1u) + 1u + c * 3u; let e = vec4f(0.25, 0.5 * n); (*out)[c] += w * max(vec3f(dot(was[at], e), dot(was[at + 1u], e), dot(was[at + 2u], e)), vec3f(0.0)); } }
    if (all > 0.0) { for (var c = 0u; c < K; c++) { (*out)[c] /= all; } } return;
  }
}
@compute @workgroup_size(${G})
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= job.many) { return; } let id = job.first + gid.x; let P = points[id].xyz; if (points[id].w > 0.5) { sum[id * (K * 3u + 1u)] += vec4f(1.0, 1.0, 0.0, 0.0); return; } seed = (id * 1973u + job.salt * 9277u) | 1u; for (var i = 0; i < 3; i++) { _ = rnd(); }
  let turn = vec2f(rnd(), rnd()); var got: array<array<vec4f, 3>, ${K}>; var shut = 0.0;
  for (var r = 0u; r < job.rays; r++) {
    let k = f32(r + job.salt * job.rays) + 1.0; let e = fract(turn + k * vec2f(0.7548776662466927, 0.5698402909980532)); let y = 1.0 - 2.0 * e.x; let s = sqrt(max(0.0, 1.0 - y * y)); let d = vec3f(cos(e.y * 2.0 * PI) * s, y, sin(e.y * 2.0 * PI) * s);
    let h = trace(P, d, 1e6, false); var L: array<vec3f, ${K}>;
    if (h.tri == 0xffffffffu) { if (job.direct == 0u) { continue; } for (var q = 0u; q < job.kinds; q++) { let o = kinds[q]; if ((o.kind == 0u && d.y > 0.0) || (o.kind == 1u && d.y <= 0.0)) { L[o.slot] += vec3f(1.0); } } }
    else {
      if (h.back || h.t < 0.03) { shut += 1.0; }
      let t = tris[h.tri]; let X = P + d * h.t + h.n * 0.004; var E: array<vec3f, ${K}>; net(X, h.n, &E);
      let a = rnd() * 2.0 * PI; let b = rnd(); let side = normalize(cross(h.n, select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), abs(h.n.x) > 0.7))); let up = cross(h.n, side); let c = normalize(side * cos(a) * sqrt(b) + up * sin(a) * sqrt(b) + h.n * sqrt(1.0 - b)); let open = trace(X, c, 1e6, true).tri == 0xffffffffu;
      for (var q = 0u; q < job.kinds; q++) { let o = kinds[q];
        if (o.kind == 0u) { if (open && c.y > 0.0) { E[o.slot] += vec3f(1.0); } } else if (o.kind == 1u) { if (open && c.y <= 0.0) { E[o.slot] += vec3f(1.0); } }
        else if (o.kind == 2u) { let m = dot(h.n, o.dir); if (m > 0.0 && trace(X, o.dir, 1e6, true).tri == 0xffffffffu) { E[o.slot] += vec3f(m); } }
        else if (o.kind == 3u) { let v = o.dir + (vec3f(rnd(), rnd(), rnd()) - 0.5) * o.size - X; let d2 = dot(v, v); let l = sqrt(d2); let z = d2 / (o.r * o.r); let m = dot(h.n, v) / l; if (z < 1.0 && m > 0.0 && trace(X, v / l, max(l - 0.12, 0.01), true).tri == 0xffffffffu) { E[o.slot] += vec3f(o.i * (1.0 - z) * (1.0 - z) / (1.0 + 0.6 * d2) * m); } } }
      let alb = rgb(t.alb); for (var q = 0u; q < K; q++) { L[q] = alb * E[q]; } for (var q = 0u; q < job.kinds; q++) { if (kinds[q].kind == 4u) { L[kinds[q].slot] += rgb(t.glow); } }
    }
    for (var q = 0u; q < K; q++) { for (var c = 0u; c < 3u; c++) { got[q][c] += vec4f(1.0, d) * L[q][c]; } }
  }
  let at = id * (K * 3u + 1u); let w = 4.0 / f32(job.rays); sum[at] += vec4f(shut / f32(job.rays), 1.0, 0.0, 0.0);
  for (var q = 0u; q < K; q++) { for (var c = 0u; c < 3u; c++) { sum[at + 1u + q * 3u + c] += got[q][c] * w; } }
}
/* one turn of the net is done: what was summed up becomes what is read */
@group(0) @binding(8) var<storage, read_write> next: array<vec4f>;
@compute @workgroup_size(64)
fn hand(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x + gid.y * 65535u; if (i >= arrayLength(&sum)) { return; } let first = i - i % (K * 3u + 1u); let turns = max(sum[first].y, 1.0);
  if (i == first) { next[i] = vec4f(select(1.0, 0.0, sum[i].x / turns > 0.30), 0.0, 0.0, 0.0); } else { next[i] = sum[i] / turns; }
}`;

  let dev = null; const TYPES = { sky: 0, ground: 1, sun: 2, fire: 3, glow: 4 };
  const bake = async (o) => {
    const t0 = performance.now(); if (!dev) { if (!navigator.gpu) throw Error('this browser has no WebGPU'); const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!a) throw Error('no graphics card for WebGPU'); const L = a.limits; dev = await a.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: Math.min(L.maxStorageBufferBindingSize, 1 << 30), maxBufferSize: Math.min(L.maxBufferSize, 1 << 30) } }); dev.addEventListener('uncapturederror', (e) => console.error('baker: ' + e.error.message)); }
    const n = o.tris.length / 9, T = o.tree || (o.tree = tree(o.tris)), F = new Float32Array(Math.max(1, n) * 12), U = new Uint32Array(F.buffer), pack = (a, i, k) => { let m = 0; const c = [0, 1, 2].map((d) => Math.max(0, a[i * 3 + d])); const big = Math.max(...c) > 1; for (let d = 0; d < 3; d++) m |= Math.round(Math.sqrt(Math.min(1, c[d] / (big ? 16 : 1))) * 255) << (8 * d); return (m | (big ? 255 << 24 : 0)) >>> 0; };
    for (let k = 0; k < n; k++) { const i = T.idx[k], s = i * 9, q = k * 12; for (let a = 0; a < 3; a++) { F[q + a] = o.tris[s + a]; F[q + 4 + a] = o.tris[s + 3 + a] - o.tris[s + a]; F[q + 8 + a] = o.tris[s + 6 + a] - o.tris[s + a]; } U[q + 3] = o.group ? o.group[i] : 0; U[q + 7] = pack(o.alb, i); U[q + 11] = o.glow ? pack(o.glow, i) : 0; }
    const names = [...new Set(o.kinds.map((k) => k.name))], K = names.length; if (K > 8 || o.kinds.length > 24) throw Error('too many kinds of light'); const kd = new Float32Array(24 * 8), ku = new Uint32Array(kd.buffer); o.kinds.forEach((k, i) => { kd.set(k.dir || k.at || [0, 0, 0], i * 8); ku[i * 8 + 3] = TYPES[k.type]; kd[i * 8 + 4] = k.r || 1; kd[i * 8 + 5] = k.i === undefined ? 1 : k.i; kd[i * 8 + 6] = k.size || 0.12; ku[i * 8 + 7] = names.indexOf(k.name); });
    const rooms = o.rooms || [], rd = new Float32Array(Math.max(1, rooms.length) * 16), ru = new Uint32Array(rd.buffer), pts = []; rooms.forEach((r, i) => { const ax = r.ax || [1, 0]; rd.set(r.at, i * 16); ru[i * 16 + 3] = pts.length / 4; rd.set(ax, i * 16 + 4); rd.set(r.size, i * 16 + 8); ru.set(r.n, i * 16 + 12); for (let y = 0; y < r.n[1]; y++) for (let z = 0; z < r.n[2]; z++) for (let x = 0; x < r.n[0]; x++) { const a = (x + 0.5) / r.n[0] * r.size[0], c = (z + 0.5) / r.n[2] * r.size[2]; const p = [r.at[0] + ax[0] * a - ax[1] * c, r.at[1] + (y + 0.5) / r.n[1] * r.size[1], r.at[2] + ax[1] * a + ax[0] * c]; pts.push(...p, r.inside && !r.inside(...p) ? 1 : 0); } });
    const inner = pts.length / 4, wanted = o.points ? o.points.length / 3 : 0; if (o.points) for (let i = 0; i < wanted; i++) pts.push(o.points[i * 3], o.points[i * 3 + 1], o.points[i * 3 + 2], o.skip ? o.skip[i] : 0); const many = pts.length / 4, W = K * 3 + 1;
    const S = GPUBufferUsage, buf = (data, use) => { const b = dev.createBuffer({ size: Math.max(16, data.byteLength), usage: use | S.COPY_DST }); dev.queue.writeBuffer(b, 0, data); return b; }, empty = () => dev.createBuffer({ size: many * W * 16, usage: S.STORAGE | S.COPY_SRC | S.COPY_DST });
    const G = 32, code = dev.createShaderModule({ code: SHADER(K, rooms.length, G) }), info = await code.getCompilationInfo(), bad = info.messages.filter((m) => m.type === 'error'); if (bad.length) throw Error('baker: ' + bad.map((m) => m.lineNum + ': ' + m.message).join('; '));
    const [main, hand] = await Promise.all(['main', 'hand'].map((e) => dev.createComputePipelineAsync({ layout: 'auto', compute: { module: code, entryPoint: e } }))), bT = buf(F, S.STORAGE), bN = buf(T.nodes, S.STORAGE), bP = buf(new Float32Array(pts), S.STORAGE), bK = buf(kd, S.UNIFORM), bR = buf(rd, S.UNIFORM), bJ = buf(new Uint32Array(8), S.UNIFORM), sum = empty(), net = empty();
    const E = (b, i) => ({ binding: i, resource: { buffer: b } }), used = [E(bT, 0), E(bN, 1), E(bP, 2), E(net, 3), E(sum, 4), E(bJ, 5), E(bK, 6), E(bR, 7)]; const gMain = dev.createBindGroup({ layout: main.getBindGroupLayout(0), entries: used }), gHand = dev.createBindGroup({ layout: hand.getBindGroupLayout(0), entries: [E(sum, 4), E(net, 8)] });
    let salt = 0; const clear = () => { const c = dev.createCommandEncoder(); c.clearBuffer(sum); dev.queue.submit([c.finish()]); };
    /* in small bites: the card also draws the screen, and a long job would be taken for a hung one */
    const go = async (from, to, rays) => { const bite = Math.max(G, Math.min(4096, Math.floor(6e5 / 64 / G) * G)), each = 64; for (let r = 0; r < rays; r += each, salt++) for (let i = from; i < to; i += bite) { dev.queue.writeBuffer(bJ, 0, new Uint32Array([i, Math.min(bite, to - i), each, salt, o.hide || 0, o.direct ? 1 : 0, 1, o.kinds.length])); const c = dev.createCommandEncoder(), p = c.beginComputePass(); p.setPipeline(main); p.setBindGroup(0, gMain); p.dispatchWorkgroups(Math.ceil(Math.min(bite, to - i) / G)); p.end(); dev.queue.submit([c.finish()]); await dev.queue.onSubmittedWorkDone(); } };
    const pass = () => { const c = dev.createCommandEncoder(), p = c.beginComputePass(), g = Math.ceil(many * W / 64); p.setPipeline(hand); p.setBindGroup(0, gHand); p.dispatchWorkgroups(Math.min(g, 65535 / 64 | 0), Math.ceil(g / (65535 / 64 | 0))); p.end(); dev.queue.submit([c.finish()]); };
    const steps = [], take = async (b, from, n_) => { const r = dev.createBuffer({ size: n_ * W * 16, usage: S.MAP_READ | S.COPY_DST }), c = dev.createCommandEncoder(); c.copyBufferToBuffer(b, from * W * 16, r, 0, n_ * W * 16); dev.queue.submit([c.finish()]); await r.mapAsync(GPUMapMode.READ); const v = new Float32Array(r.getMappedRange().slice(0)); r.destroy(); return v; };
    for (let s = 0; s < (o.stages === undefined ? 8 : o.stages); s++) { if (!inner) break; clear(); await go(0, inner, o.rays || 512); pass(); const v = await take(sum, 0, inner); let m = 0; for (let i = 0; i < inner; i++) for (let q = 0; q < K; q++) m += v[(i * W + 1 + q * 3 + 1) * 4] / Math.max(v[i * W * 4 + 1], 1); steps.push(m / inner); }
    const from = wanted ? inner : 0, size = wanted || inner; clear(); await go(from, many, o.last || 4096); const v = await take(sum, from, size), data = new Float32Array(size * K * 12), shut = new Float32Array(size); for (let i = 0; i < size; i++) { const t = Math.max(v[i * W * 4 + 1], 1); shut[i] = v[i * W * 4] / t; for (let q = 0; q < K * 12; q++) data[i * K * 12 + q] = v[(i * W + 1) * 4 + q] / t; }
    for (const b of [bT, bN, bP, bK, bR, bJ, sum, net]) b.destroy(); return { data, shut, points: size, kinds: names, steps, triangles: n, ms: performance.now() - t0 };
  };
  /* does it count right? A box shut on all sides whose walls throw back half and glow with 1 holds 1 + 1/2 + 1/4 ... = 2, so the mean is 8; and an open field under the sky: 2 from above */
  const check = async () => {
    const q = []; const face = (a, b, c, d) => q.push(...a, ...b, ...c, ...a, ...c, ...d), B = (x, y, z) => [x, y, z]; face(B(0, 0, 0), B(0, 0, 3), B(4, 0, 3), B(4, 0, 0)); face(B(0, 2, 0), B(4, 2, 0), B(4, 2, 3), B(0, 2, 3)); face(B(0, 0, 0), B(4, 0, 0), B(4, 2, 0), B(0, 2, 0)); face(B(0, 0, 3), B(0, 2, 3), B(4, 2, 3), B(4, 0, 3)); face(B(0, 0, 0), B(0, 2, 0), B(0, 2, 3), B(0, 0, 3)); face(B(4, 0, 0), B(4, 0, 3), B(4, 2, 3), B(4, 2, 0)); const n = q.length / 9;
    const a = await bake({ tris: new Float32Array(q), alb: new Float32Array(n * 3).fill(0.5), glow: new Float32Array(n * 3).fill(1), kinds: [{ name: 'glow', type: 'glow' }], rooms: [{ at: [0, 0, 0], size: [4, 2, 3], n: [4, 2, 3] }], stages: 14, rays: 256, last: 1024 });
    const f = []; f.push(-500, 0, -500, -500, 0, 500, 500, 0, 500, -500, 0, -500, 500, 0, 500, 500, 0, -500); const b = await bake({ tris: new Float32Array(f), alb: new Float32Array(6).fill(0.5), kinds: [{ name: 'sky', type: 'sky' }, { name: 'sun', type: 'sun', dir: [0, 1, 0] }], points: new Float32Array([0, 1, 0]), direct: true, last: 4096 });
    return { shut: a.data[0], shutShouldBe: 8, sky: b.data[0], skyShouldBe: 3, skyUp: b.data[2], skyUpShouldBe: 0.5, sun: b.data[12], sunShouldBe: 1, steps: a.steps.map((v) => +v.toFixed(3)), ms: Math.round(a.ms + b.ms) };
  };
  window.PEC = { bake, tree, check };
})();
