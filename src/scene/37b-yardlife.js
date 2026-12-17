/* Small life about the houses: hens that scratch in the yards, butterflies where something flowers. Nobody steers them: where each one is follows from the hour alone,
   worked out by the card, so a whole village of them costs two draws and no work for the processor (docs/grafika/KCD-ANALYZA.md) */
(() => {
  'use strict';
  const SK = window.SK, TAU = Math.PI * 2;
  /* a hen: 0 body and tail, 1 neck and head, 2 and 3 the legs. Walks a few steps, stands, looks, pecks three or four times, walks on */
  const VH = (G) => `#define G_BASE
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aN; layout(location = 2) in vec4 aHome; layout(location = 3) in vec4 aWay;
uniform mat4 uViewProj; uniform vec3 uCamPos; uniform float uTime; out vec3 vPos, vN, vC, vO; out float vAo; flat out float vK;
${G.GLSL.includes('uniform vec3 uWind') ? '' : 'uniform vec3 uWind;'}
${G.GLSL}
vec2 turn(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 spot(float n){ vec3 h = fract(sin(vec3(n, n + 7.3, n + 3.1) * vec3(12.9898, 78.233, 37.719) + aWay.x * 61.0) * 43758.5453); return vec2(cos(h.x * 6.2832), sin(h.x * 6.2832)) * aHome.w * sqrt(h.y); }
void main(){
  float T = 7.0 + 4.0 * aWay.y, at = uTime / T + aWay.x * 100.0, n = floor(at), f = at - n; vec2 a = spot(n), b = spot(n + 1.0); float L = distance(a, b), part = clamp(L / 0.55 / T, 0.15, 0.8), go = clamp(f / part, 0.0, 1.0), walk = go < 1.0 ? 1.0 : 0.0;
  vec2 dir = L > 0.05 ? (b - a) / L : vec2(1.0, 0.0), was = a - spot(n - 1.0); float yaw = atan(dir.x, dir.y), from = atan(was.x, was.y), d = mod(yaw - from + 3.14159, 6.2832) - 3.14159; yaw = from + d * smoothstep(0.0, 0.06, f);
  vec2 xz = aHome.xz + mix(a, b, go); vec2 gs; float y = g_height(xz, gs);
  float stride = go * L / 0.17 * 3.14159, rest = (f - part) / max(1.0 - part, 0.05), peck = walk > 0.5 ? 0.0 : smoothstep(0.10, 0.2, rest) * (1.0 - smoothstep(0.78, 0.88, rest)) * smoothstep(-0.2, 0.75, sin(uTime * 6.0 + aWay.x * 20.0)), nod = walk * sin(stride * 2.0) * 0.014;
  vec3 p = aP.xyz, m = aN.xyz;
  if (aP.w > 1.5) { float s = aP.w > 2.5 ? 1.0 : -1.0, sw = walk * sin(stride) * s; p.z += sw * 0.045 * (1.0 - p.y / 0.13); p.y += max(0.0, walk * cos(stride) * s) * 0.03 * (1.0 - p.y / 0.13); }
  else { float lean = -0.55 * peck; vec2 c = vec2(p.y - 0.15, p.z); c = turn(c, -lean * 0.8); p.yz = vec2(c.x + 0.15, c.y); m.yz = turn(m.yz, -lean * 0.8); if (aP.w > 0.5) { vec2 q = turn(vec2(p.y - 0.20, p.z - 0.07), 1.35 * peck); p.yz = q + vec2(0.20, 0.07); m.yz = turn(m.yz, 1.35 * peck); p.z += nod; } p.y += walk * abs(sin(stride)) * 0.006; }
  p *= aWay.w; p.xz = vec2(p.x * cos(yaw) + p.z * sin(yaw), -p.x * sin(yaw) + p.z * cos(yaw)); m.xz = vec2(m.x * cos(yaw) + m.z * sin(yaw), -m.x * sin(yaw) + m.z * cos(yaw));
  vPos = vec3(xz.x, y, xz.y) + p; vN = m; vAo = mix(0.45, 1.0, smoothstep(0.02, 0.2, aP.y)) * mix(0.75, 1.0, m.y * 0.5 + 0.5);
  vec3 coat = aWay.z < 0.62 ? mix(vec3(0.060, 0.026, 0.011), vec3(0.105, 0.052, 0.020), aWay.y) : aWay.z < 0.8 ? vec3(0.20, 0.18, 0.145) : vec3(0.016, 0.015, 0.016); vO = aP.xyz; vK = aN.w < 0.5 ? (aP.w > 0.5 ? 2.0 : 1.0) : aN.w > 2.5 ? 1.0 : 0.0; vC = aN.w < 0.5 ? coat * (aP.w > 0.5 ? mix(vec3(1.0), vec3(1.5, 1.35, 1.1), smoothstep(0.18, 0.28, aP.y)) : vec3(1.0)) : aN.w < 1.5 ? vec3(0.20, 0.018, 0.012) : aN.w < 2.5 ? vec3(0.17, 0.115, 0.04) : coat * vec3(0.28, 0.32, 0.4);
  gl_Position = distance(uCamPos.xz, aHome.xz) > 85.0 ? vec4(2.0, 2.0, 2.0, 1.0) : uViewProj * vec4(vPos, 1.0);
}`;
  const FH = `${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
in vec3 vPos, vN, vC, vO; in float vAo; flat in float vK; out vec4 outColor;
void main(){ SKSurface s; s.metal = 0.0; s.rough = 0.8; s.thin = 0.0; s.P = vPos; s.N = normalize(vN); s.Ng = s.N; s.rough = 1.0; s.albedo = vC; s.ao = vAo;
  /* feathers lie like tiles, each with a dark root and a paler rim; the hackle in long thin strokes */
  if (vK > 0.5) { vec2 q = vK > 1.5 ? vec2(atan(vO.x, vO.y - 0.21) * 9.0, vO.z * 34.0 + vO.y * 26.0) : vec2((vO.y + abs(vO.x) * 0.6) * 62.0, -vO.z * 44.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - vec2(0.5, 0.0), c = floor(q); float w = length(vec2(fwidth(q.x), fwidth(q.y))), e = length(vec2(f.x * 1.25, f.y - 0.15)), tone = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), on = 1.0 - smoothstep(0.35, 1.0, w); s.albedo *= mix(1.0, (0.55 + 0.75 * smoothstep(0.15, 0.75, e)) * (0.8 + 0.4 * tone), on); s.N = normalize(s.N + vec3(f.x, 0.25 - f.y * 0.5, 0.0) * 0.35 * on); } outColor = vec4(evaluateLighting(s), 1.0); }`;
  const VF = (G) => `
layout(location = 0) in vec3 aP; layout(location = 1) in vec4 aHome; layout(location = 2) in vec4 aWay;
uniform mat4 uViewProj; uniform vec3 uCamPos; uniform float uTime; out vec3 vPos, vC; out vec2 vU;
vec3 at(float t){ float r = aWay.x * 60.0; return aHome.xyz + vec3(sin(t * 0.31 + r) * 1.6 + sin(t * 0.83 + r * 2.0) * 0.6, 0.45 + 0.28 * sin(t * 0.57 + r * 3.0) + 0.10 * sin(t * 2.9 + r), cos(t * 0.27 + r * 1.3) * 1.6 + cos(t * 0.91 + r) * 0.55) * vec3(aHome.w, 1.0, aHome.w); }
void main(){ float t = uTime + aWay.x * 200.0; vec3 p = at(t), f = normalize(at(t + 0.12) - p + 1e-4); vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, side); float beat = sin(t * (17.0 + 5.0 * aWay.y)) * 0.95 + 0.25, s = sign(aP.x); vec3 o = f * aP.y + side * aP.x * cos(beat) + up * abs(aP.x) * sin(beat);
  vPos = p + o * 0.028; vU = aP.xy; vC = aWay.z < 0.45 ? vec3(0.62, 0.62, 0.55) : aWay.z < 0.75 ? vec3(0.62, 0.50, 0.12) : vec3(0.45, 0.15, 0.04); gl_Position = distance(uCamPos, p) > 34.0 ? vec4(2.0, 2.0, 2.0, 1.0) : uViewProj * vec4(vPos, 1.0); }`;
  const FF = `${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
in vec3 vPos, vC; in vec2 vU; out vec4 outColor;
void main(){ SKSurface s; s.metal = 0.0; s.rough = 0.9; s.thin = 0.4; s.P = vPos; s.N = vec3(0.0, gl_FrontFacing ? 1.0 : -1.0, 0.0); s.Ng = s.N; s.albedo = vC * mix(1.0, 0.25, smoothstep(0.75, 1.0, abs(vU.x))); s.ao = 1.0; outColor = vec4(evaluateLighting(s), 1.0); }`;
  const hen = () => {
    const v = [], push = (p, n, part, c) => v.push(p[0], p[1], p[2], part, n[0], n[1], n[2], c);
    /* rings along a spine: [z, y, half width, half height], smooth all round */
    const tube = (rings, part, c, sides) => { const pt = (r, a) => [Math.cos(a) * r[2], r[1] + Math.sin(a) * r[3], r[0]], nm = (i, a) => { const r = rings[i], p = rings[Math.max(0, i - 1)], e = rings[Math.min(rings.length - 1, i + 1)], l = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1, w = (e[2] - p[2]) / l; const n = [Math.cos(a) / Math.max(r[2], 0.004) * 0.01, Math.sin(a) / Math.max(r[3], 0.004) * 0.01, -w]; const q = Math.hypot(...n) || 1; return n.map((k) => k / q); };
      for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = k / sides * TAU, b = (k + 1) / sides * TAU; for (const [j, g] of [[i, a], [i + 1, a], [i + 1, b], [i, a], [i + 1, b], [i, b]]) push(pt(rings[j], g), nm(j, g), part, typeof c === 'function' ? c(j) : c); } };
/* body: low and long, deepest at the breast, rising to the tail; wings folded along its sides; the tail a steep fan of feathers; the hackle runs from the head broad over the shoulders */
    tube([[-0.150, 0.222, 0.006, 0.008], [-0.128, 0.208, 0.026, 0.030], [-0.095, 0.190, 0.045, 0.044], [-0.050, 0.170, 0.058, 0.056], [0.000, 0.156, 0.063, 0.064], [0.045, 0.156, 0.059, 0.066], [0.080, 0.168, 0.047, 0.056], [0.105, 0.184, 0.028, 0.036], [0.118, 0.195, 0.008, 0.012]], 0, 0, 14);
    for (const s of [-1, 1]) { const W = [[0.062, 0.186, 0.050], [0.040, 0.145, 0.066], [-0.030, 0.140, 0.069], [-0.110, 0.168, 0.048], [-0.135, 0.190, 0.030], [-0.060, 0.205, 0.050], [0.010, 0.208, 0.050]], c = [-0.02, 0.175, 0.071]; for (let i = 0; i < W.length; i++) { const a = W[i], b = W[(i + 1) % W.length]; for (const p of [c, a, b]) push([p[2] * s * 1.04, p[1], p[0]], [s, 0.25 + (p[1] - 0.17) * 8, (p[0]) * 2], 0, 0); } }
    for (let i = 0; i < 9; i++) { const g = i / 8, s = (i % 3) - 1, a = 0.55 + g * 0.75, L = 0.085 + 0.045 * Math.sin(g * 3.1), y0 = 0.205, z0 = -0.122, d = [0, Math.sin(a), -Math.cos(a)], n = [0, Math.cos(a), Math.sin(a)], w = 0.015, x0 = s * 0.010; const P = (u, v) => [x0 * (1 + u * 1.6), y0 + d[1] * L * u + n[1] * v, z0 + d[2] * L * u + n[2] * v]; for (const tr of [[P(0, -w * 0.5), P(0.75, -w), P(0.75, w)], [P(0, -w * 0.5), P(0.75, w), P(0, w * 0.5)], [P(0.75, -w), P(1, 0), P(0.75, w)]]) for (const p of tr) push(p, [s || 0.5, 0.35, 0.1], 0, i % 2 ? 3 : 0); }
    tube([[0.052, 0.178, 0.052, 0.054], [0.080, 0.212, 0.041, 0.041], [0.100, 0.246, 0.028, 0.028], [0.112, 0.274, 0.0195, 0.020], [0.122, 0.291, 0.0180, 0.0175], [0.136, 0.296, 0.0145, 0.0145], [0.149, 0.292, 0.006, 0.006]], 1, 0, 11);
    tube([[0.142, 0.297, 0.007, 0.006], [0.168, 0.289, 0.001, 0.001]], 1, 2, 5);
    for (const z of [0.108, 0.12, 0.132]) for (const p of [[-0.002, 0.312, z - 0.008], [0.002, 0.312, z + 0.008], [0, 0.334, z - 0.002]]) push(p, [0.8, 0.5, 0], 1, 1); for (const p of [[-0.004, 0.288, 0.138], [0.004, 0.288, 0.138], [0, 0.264, 0.141]]) push(p, [0, 0, 1], 1, 1);
    for (const s of [0, 1]) { const x = s ? 0.03 : -0.03, w = 0.0055; for (const [A, B, n] of [[[x - w, 0.13, 0], [x + w, 0, 0.004], [0, 0.1, 1]], [[x, 0.13, -w], [x, 0, w], [1, 0.1, 0]]]) { const q = [[A[0], A[1], A[2]], [A[0], B[1], A[2]], [B[0], B[1], B[2]], [A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0], A[1], B[2]]]; for (const p of q) push(p, n, 2 + s, 2); } for (const a of [-0.5, 0, 0.5]) for (const p of [[x, 0.006, 0], [x + Math.sin(a) * 0.045 + 0.004, 0.003, Math.cos(a) * 0.045], [x + Math.sin(a) * 0.045 - 0.004, 0.003, Math.cos(a) * 0.045]]) push(p, [0, 1, 0], 2 + s, 2); }
    return new Float32Array(v);
  };
  SK.module({
    name: 'yardlife', label: 'hens and butterflies', order: 38,
    build({ gl, engine, layout: L, land }) {
      const G = SK.GROUND, R = SK.rng(1401), H = [], F = [];
      for (const f of L.farms) { if (!f.toft || !f.toft.coop) continue; const [x, z] = f.yard; for (let i = 0, n = 4 + ((R() * 4) | 0); i < n; i++) H.push(x + (R() - 0.5) * 3, 0, z + (R() - 0.5) * 3, 2.2 + R() * 0.8, R(), R(), R(), 0.92 + R() * 0.22); }
      if (SK.HOMEPLANTS === undefined) SK.plantCell(0, 0); const bloom = SK.HOMEPLANTS ? SK.HOMEPLANTS.list.filter((q) => !/flagstone|swath/.test(q[0])) : []; for (let i = 0; i < bloom.length; i += 5) { if (R() < 0.4) continue; const q = bloom[i]; F.push(q[1], G.height(q[1], q[2]), q[2], 0.8 + R() * 0.8, R(), R(), R(), 0); }
      for (let i = 0; i < 120; i++) { const x = -300 + R() * 300, z = -400 + R() * 250; if (land.forest(x, z).k > 0.1) continue; const s = G.sample(x, z, {}); if (s.flower < 0.2) continue; F.push(x, G.height(x, z), z, 1 + R(), R(), R(), R(), 0); }
      const make = (verts, per, inst) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); SK.glx.buffer(gl, verts); for (let i = 0, o = 0; i < per.length; o += per[i++]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, per[i], gl.FLOAT, false, per.reduce((a, b) => a + b) * 4, o * 4); } SK.glx.buffer(gl, new Float32Array(inst)); for (const k of [0, 1]) { const i = per.length + k; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return [vao, verts.length / per.reduce((a, b) => a + b), inst.length / 8]; };
      const wing = []; for (const s of [-1, 1]) for (const [a, b, c] of [[[0.05, 0.35], [0.05, -0.1], [1, 0.75]], [[0.05, -0.1], [1, 0.75], [0.85, 0.0]], [[0.05, -0.1], [0.85, 0.0], [0.6, -0.65]], [[0.05, -0.1], [0.6, -0.65], [0.1, -0.5]]]) for (const p of [a, b, c]) wing.push(p[0] * s, p[1], 0);
      const hp = new SK.Program(gl, VH(G), FH, 'hens'), fp = new SK.Program(gl, VF(G), FF, 'butterflies'), hens = H.length ? make(hen(), [4, 4], H) : null, flies = F.length ? make(new Float32Array(wing), [3], F) : null; SK.YARDLIFE = { hens: H.length / 8, butterflies: F.length / 8, at: H };
      engine.addCustom({ name: 'yardlife', draw(frame) { const c = frame.camPos; if (c[0] < -420 || c[0] > 120 || c[2] < -520 || c[2] > -40) return; gl.disable(gl.CULL_FACE);
        if (hens) { hp.use(); engine.bindFrame(hp); G.bind(gl, hp, true); gl.bindVertexArray(hens[0]); gl.drawArraysInstanced(gl.TRIANGLES, 0, hens[1], hens[2]); engine.stats.drawCalls++; } if (flies) { fp.use(); engine.bindFrame(fp); gl.bindVertexArray(flies[0]); gl.drawArraysInstanced(gl.TRIANGLES, 0, flies[1], flies[2]); engine.stats.drawCalls++; } gl.bindVertexArray(null); } });
    },
  });
})();
