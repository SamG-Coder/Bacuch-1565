/* What moves in the air over the village: smoke from the hearths, leaning with the wind, and
   swallows hunting over the roofs, with a few crows above the fields. */
(() => {
  'use strict';
  const SK = window.SK;
  const VS = `
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aFrom;   /* where it leaves the chimney; its own beat */
uniform mat4 uViewProj; uniform vec3 uCamPos, uWind; uniform float uTime;
out vec3 vPos; out vec2 vUv; out vec4 vLife;
float h1(float n){ return fract(sin(n * 91.7) * 4375.5); }
void main(){
  float i = float(gl_VertexID / 4 * 0 + gl_InstanceID % 16), own = h1(i * 3.1 + aFrom.w * 17.0);
  float age = fract(uTime * 0.034 + (i + own * 0.8) / 16.0 + aFrom.w), up = age * (7.0 + 3.5 * aFrom.w);
  vec2 dir = normalize(uWind.xy);
  float lean = age * age * 9.5 + age * 1.6, sway = sin(uTime * 0.31 + aFrom.w * 40.0 + age * 5.0) * age * 1.5;
  vec3 c = aFrom.xyz + vec3(dir.x * lean - dir.y * sway, up * (1.0 - 0.35 * age), dir.y * lean + dir.x * sway) + (vec3(h1(i), h1(i + 9.0), h1(i + 21.0)) - 0.5) * age * 1.7;
  float size = 0.22 + 2.5 * pow(age, 0.8);
  vec3 V = normalize(uCamPos - c), R = normalize(cross(vec3(0.0, 1.0, 0.0), V)), U = cross(V, R);
  float a = own * 6.28 + uTime * (own - 0.5) * 0.12, cs = cos(a), sn = sin(a);
  vPos = c + (R * aQ.x + U * aQ.y) * size; vUv = mat2(cs, sn, -sn, cs) * aQ; vLife = vec4(age, own, size, aFrom.w);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const FS = `
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
in vec3 vPos; in vec2 vUv; in vec4 vLife;
out vec4 outColor;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 q = vUv * 1.6 + vLife.y * 37.0; float n = n2(q + uTime * 0.05) * 0.55 + n2(q * 2.3 - uTime * 0.07) * 0.3 + n2(q * 4.9) * 0.15;
  float r = length(vUv), a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.1);
  a *= smoothstep(0.0, 0.06, vLife.x) * pow(1.0 - vLife.x, 1.5) * 0.34 * smoothstep(0.6, 4.0, distance(uCamPos, vPos));
  if (a < 0.003) discard;
  vec3 V = normalize(uCamPos - vPos); float into = pow(max(dot(-V, uSunDir), 0.0), 6.0); vec3 sun_ = sk_sunlight(vPos);
  SKSurface s; s.metal = 0.0; s.rough = 1.0; s.thin = 0.0; s.P = vPos; s.N = vec3(0.0, 1.0, 0.0); s.Ng = s.N; s.albedo = vec3(0.40, 0.40, 0.40); s.ao = 1.0;
  vec3 col = evaluateLighting(s, 0.0) + vec3(0.40, 0.41, 0.43) * mix(vec3(dot(sun_, vec3(0.33))), sun_, 0.35) * (0.1 + 0.45 * into) * (0.6 + 0.5 * n); col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))) * vec3(0.98, 1.0, 1.04), 0.8); col *= mix(0.42, 1.0, uDayK);      /* wood smoke is grey; against a dark wood only a breath of blue */
  outColor = vec4(col * a, a);
}`;
  /* a bird is two wings and a body; the wings beat in bursts and then glide */
  const VB = `
layout(location = 0) in vec4 aPart;   /* along, out, which wing, tail */
layout(location = 1) in vec4 aHome; layout(location = 2) in vec4 aWay;   /* centre, radius; height, speed, beat, kind */
uniform mat4 uViewProj; uniform float uTime; out vec3 vPos; out float vUp;
vec3 at(float t){ float a = t * aWay.y; float r = aHome.w * (0.62 + 0.38 * sin(a * 0.37 + aWay.z * 9.0)); return vec3(aHome.x + cos(a + aWay.z * 6.28) * r + sin(a * 2.3 + aWay.z * 5.0) * r * 0.3, aHome.y + aWay.x + sin(a * 1.7 + aWay.z * 3.0) * aWay.x * 0.3, aHome.z + sin(a + aWay.z * 6.28) * r + cos(a * 1.9) * r * 0.26); }
void main(){
  float t = uTime + aWay.z * 100.0; vec3 p = at(t), q = at(t + 0.06), f = normalize(q - p), g = normalize(at(t + 0.4) - q);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), f)); float bank = clamp(dot(g - f, side) * 5.0, -1.0, 1.0);
  side = normalize(side + vec3(0.0, -bank, 0.0)); vec3 up = cross(f, side);
  float small = step(aWay.w, 0.5), beat = sin(t * mix(15.0, 38.0, small)) * smoothstep(-0.2, 0.5, sin(t * 1.3 + aWay.z * 20.0)) * 0.6, size = mix(0.46, 0.17, small); if (aWay.w > 1.5) { beat = 0.16 + 0.03 * sin(t * 0.9); size = 0.62; bank *= 0.4; }
  float fold = aPart.y * aPart.y * mix(0.25, 0.7, small);
  vec3 o = f * (aPart.x - fold) + side * aPart.y * aPart.z + up * (abs(aPart.y) * beat + 0.06 * aPart.y);
  vPos = p + o * size; vUp = up.y; gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const FB = `${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
in vec3 vPos; in float vUp; out vec4 outColor;
void main(){ SKSurface s; s.metal = 0.0; s.rough = 0.6; s.thin = 0.0; s.P = vPos; s.N = gl_FrontFacing ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0); s.Ng = s.N; s.albedo = vec3(0.018, 0.02, 0.026); s.ao = 1.0; outColor = vec4(evaluateLighting(s), 1.0); }`;

  /* Dust and pollen: nothing to see in the shade, a spark where the sun stands in the air. A box of it goes with the eye,
     and what leaves on one side comes in on the other */
  /* Rain: drops as they are seen, short bright threads, in a box that goes with the eye. They fall slantwise with the wind and are lit by the sky; under a roof there are none */
  const VR = `
uniform mat4 uViewProj; uniform vec3 uCamPos; uniform float uTime, uPx; flat out float vA; out float vX; out vec3 vAt;
float r(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float n = float(gl_InstanceID) + 1.0; vec3 q = vec3(r(n * 12.9898), r(n * 78.233), r(n * 37.719)), B = vec3(24.0, 13.0, 24.0); float own = r(n * 4.1414); vec3 v = vec3(1.3, -(8.0 + 2.5 * own), 0.6);
  vec3 p = uCamPos + mod(q * B + v * uTime - uCamPos, B) - B * 0.5; vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 a = normalize(v), side = normalize(cross(a, p - uCamPos)); float d = distance(p, uCamPos), w = max(0.0011, 0.55 * d / uPx);
  vec3 P = p + a * (c.y - 0.5) * mix(0.22, 0.42, own) + side * (c.x - 0.5) * 2.0 * w; vAt = p; vX = c.x * 2.0 - 1.0; vec3 e = abs(p - uCamPos) / (B * 0.5); vA = (1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.7, 2.2, d) * min(1.0, 0.0011 / w); gl_Position = uViewProj * vec4(P, 1.0);
}`;
  const FR = `
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
uniform float uMuch; flat in float vA; in float vX; in vec3 vAt; out vec4 outColor;
void main(){ float a = vA * (1.0 - vX * vX) * uMuch; int w_; if (a < 0.004 || (uRoomN > 0 && sk_inRoom(vAt, w_) > 0.3)) discard; outColor = vec4(sk_upSky() * uSkyK * vec3(0.95, 1.0, 1.04) * 0.42 * a, a * 0.12); }`;
  const VM = `
uniform mat4 uViewProj; uniform vec3 uCamPos; uniform float uTime, uPx; uniform vec3 uBox; flat out vec3 vAt; flat out vec2 vHow;
float r(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float n = float(gl_VertexID) + 1.0; vec3 q = vec3(r(n * 12.9898), r(n * 78.233), r(n * 37.719)); vec2 own = vec2(r(n * 4.1414), r(n * 93.97));
  vec3 p = q * uBox + vec3(uTime * 0.11, -uTime * 0.015, uTime * 0.05) + 0.22 * sin(vec3(0.53, 0.41, 0.61) * uTime * (0.5 + own.x) + q.yzx * 40.0);
  p = uCamPos + mod(p - uCamPos, uBox) - uBox * 0.5; vec3 e = abs(p - uCamPos) / (uBox * 0.5); float d = distance(p, uCamPos), big = mix(0.0016, 0.0042, own.x * own.x);
  vAt = p; gl_Position = uViewProj * vec4(p, 1.0); float px = big * uPx / max(gl_Position.w, 0.05); gl_PointSize = clamp(px, 2.4, 11.0);
  vHow = vec2((1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.35, 1.0, d) * min(1.0, px * px / 5.8) * (px > 11.0 ? 0.4 : 1.0) * (0.55 + 0.45 * sin(uTime * (1.0 + own.y * 2.0) + own.x * 60.0)), own.y);
}`;
  const FM = `
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
uniform float uMuch; flat in vec3 vAt; flat in vec2 vHow; out vec4 outColor;
void main(){
  float a = vHow.x * smoothstep(1.0, 0.2, length(gl_PointCoord * 2.0 - 1.0)); if (a < 0.01) discard;
  vec3 sun = sk_sunlightHoles(vAt); if (sun.g < 0.02) discard;
  float mu = dot(normalize(vAt - uCamPos), uSunDir), ph = 0.10 + 1.5 * pow(max(mu, 0.0), 5.0) + 0.35 * max(mu, 0.0);
  outColor = vec4(mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 1.0, 0.7), vHow.y) * sun * a * ph * uMuch, 0.0);
}`;
  SK.module({
    name: 'air', label: 'smoke from the hearths', order: 37,
    build({ gl, engine, land, layout: L }) {
      const from = []; let n = 0;
      for (const t of SK.models.list) { const c = SK.CHIMNEYS && SK.CHIMNEYS[t.k.name]; if (!c) continue; n++; if (SK.hash2(n, 3, 71) > 0.62) continue; const p = SK.m4.transformPoint(t.m, c); from.push([p[0], p[1], p[2], SK.hash2(n, 9, 73)]); }
      if (L.kiln) from.push([L.kiln.x, land.height(L.kiln.x, L.kiln.z) + 1.7, L.kiln.z, 0.4]);
      const smoke = new SK.Program(gl, VS, FS, 'smoke'), bird = new SK.Program(gl, VB, FB, 'birds');
      const vao = gl.createVertexArray(), buffer = gl.createBuffer(); gl.bindVertexArray(vao);
      SK.glx.buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(1, 16); gl.bindVertexArray(null);
      const bv = gl.createVertexArray(); gl.bindVertexArray(bv); const W = [];
      for (const s of [-1, 1]) { const w = [[0.18, 0], [0.3, 0.42], [0.06, 0.45], [-0.2, 0], [0.16, 1.15]].map((p) => [p[0], p[1], s, 0]); W.push(...w[0], ...w[1], ...w[3], ...w[1], ...w[2], ...w[3], ...w[1], ...w[4], ...w[2]); }
      W.push(0.62, 0, 1, 0, 0.1, 0.1, 1, 0, 0.1, 0.1, -1, 0, 0.1, 0.1, 1, 0, -0.75, 0.16, 1, 0, 0.1, 0.1, -1, 0, 0.1, 0.1, -1, 0, -0.75, 0.16, -1, 0, -0.35, 0, 1, 0);
      SK.glx.buffer(gl, new Float32Array(W)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
      const B = [], R = SK.rng(93); B.push(-205, 70, -330, 85, 125, 5.5 / 85, 0.37, 2);      /* one buzzard, very high, in slow rings over the fields */ for (let i = 0; i < 46; i++) { const crow = i > 33, f = L.farms[Math.floor(R() * L.farms.length)], x = crow ? -175 + (R() - 0.5) * 220 : f.house.x, z = crow ? -240 + (R() - 0.5) * 300 : f.house.z; B.push(x, land.height(x, z), z, crow ? 40 + R() * 50 : 16 + R() * 22, crow ? 24 + R() * 26 : 5 + R() * 8, (crow ? 0.11 : 0.32) * (R() < 0.5 ? -1 : 1) * (0.8 + R() * 0.4), R(), crow ? 1 : 0); }
      SK.glx.buffer(gl, new Float32Array(B)); for (const a of [1, 2]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, (a - 1) * 16); gl.vertexAttribDivisor(a, 1); } gl.bindVertexArray(null);
      const mote = new SK.Program(gl, VM, FM, 'motes'), none = gl.createVertexArray();
      engine.addCustom({ name: 'motes', layer: 'transparent', draw(frame) {
        if (!SK.on('motes')) return; const inside = SK.indoor ? SK.indoor.k : 0, wood = frame.wooded || 0, much = Math.max(inside, wood, frame.sky.motes || 0.3); mote.use(); engine.bindFrame(mote); mote.set('uPx', engine.size[1] * 0.5 * frame.proj[5]).set('uBox', [15, 8, 15]).set('uMuch', 0.5 * much * (1 + inside));
        gl.bindVertexArray(none); gl.drawArrays(gl.POINTS, 0, 5200); gl.bindVertexArray(null); engine.stats.drawCalls++; } });
      const out = new Float32Array(from.length * 4);
      engine.addCustom({ name: 'birds', draw(frame) { bird.use(); engine.bindFrame(bird); gl.disable(gl.CULL_FACE); gl.bindVertexArray(bv); gl.drawArraysInstanced(gl.TRIANGLES, 0, W.length / 4, B.length / 8); gl.bindVertexArray(null); engine.stats.drawCalls++; } });
      const rain = new SK.Program(gl, VR, FR, 'rain');
      engine.addCustom({ name: 'rain', layer: 'transparent', draw(frame) {
        const much = frame.sky.rain || 0; if (much < 0.02) return; rain.use(); engine.bindFrame(rain); rain.set('uPx', engine.size[1] * 0.5 * frame.proj[5]).set('uMuch', 0.35 + 0.65 * much); gl.disable(gl.CULL_FACE);
        gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(6500 * much)); gl.bindVertexArray(null); engine.stats.drawCalls++; } });
      engine.addCustom({
        name: 'smoke', layer: 'transparent',
        draw(frame) {
          const c = frame.camPos; from.sort((a, b) => Math.hypot(b[0] - c[0], b[2] - c[2]) - Math.hypot(a[0] - c[0], a[2] - c[2]));
          from.forEach((p, i) => out.set(p, i * 4)); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW);
          smoke.use(); engine.bindFrame(smoke); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, from.length * 16); gl.bindVertexArray(null); engine.stats.drawCalls++;
        },
      });
    },
  });
})();
