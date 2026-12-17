/* A real sky over Bohemia, and the same sky as the scene's light source.
   Rayleigh/Mie/ozone scattering (a small sky-view table), ray-marched cumulus with
   self-shadow and silver linings, thin cirrus above. It is painted once into a large cube
   map whenever the hour changes, so it costs almost nothing per frame; its mips light
   rough reflections and an irradiance cube lights every surface. */
(() => {
  'use strict';
  const SK = window.SK;

  /* hours of the day. sun: azimuth (radians from +x east towards +z south), elevation.
     zenith and horizon are linear colours of the clear sky */
  SK.HOURS = {
    /* Day, 15 December. The eye does not take all of the sun's warmth for white: a grey stone in it is a little warm (255 : 240 : 225). And the light the sky lays in the shade is far less blue than the sky looks
       (gain, beside show, which is the sky one sees): on KCD2's roads shade gives 88 : 100 : 109 where the sun gives 115 : 100 : 86. Ours gave 75 : 100 : 149, and every roof and wall turned from the sun lost two thirds of its colour (tools/look/stopa.py) */
    day: { label: 'Summer afternoon', white: [1, 1, 0.985], dark: [1.0, 0.285], az: 2.64, el: 0.56, beam: 9.0, nearAir: 0.06, airLift: 0.64, photo: { sun: [0.59473, 48], gain: [0.314, 0.300, 0.260], show: [0.383, 0.587, 0.674] }, sun: [0.985, 0.872, 0.745], power: 10.8, zenith: [0.2, 0.365, 0.74], horizon: [0.56, 0.71, 0.92], coverage: 0.46, haze: 0.5, exposure: 0.74, fill: 1.12, valley: [0.00003, 30, 16], keep: 1.18, skyK: 2.9, air: [0.00026, 0.0014, 0.0, 0.78], ground: [0.13, 0.12, 0.075], cloud: 1.15, shade: 0.78, show: [0.94, 1.006, 1.25], showCloud: [1.874, 2.012, 2.46], fogTint: [0.807, 0.966, 1.24] },
    evening: { label: 'Golden evening', white: [1, 0.90, 0.78], dark: [0.48, 0.33], az: 2.82, el: 0.21, beam: 6.0, nearAir: 0.22, photo: { sun: [0.61279, 4.7], gain: [0.280, 0.250, 0.222], show: [0.42, 0.42, 0.42] }, sun: [1.0, 0.7, 0.4], power: 7.0, zenith: [0.2, 0.31, 0.52], horizon: [0.98, 0.69, 0.55], coverage: 0.36, haze: 1.0, exposure: 1.50, fill: 1.75, valley: [0.0004, 30, 11], keep: 0.94, skyK: 3.2, air: [0.00032, 0.0017, 0.0006, 0.74], ground: [0.1, 0.075, 0.048], cloud: 0.95, show: [1.12, 1.16, 1.3], showCloud: [2.1, 2.05, 2.25], fogTint: [1.02, 1.02, 1.06], shade: 0.7 },
    morning: { label: 'Misty morning', white: [1, 0.94, 0.86], dark: [0.58, 0.35], az: 0.42, el: 0.3, photo: { sun: [0.46973, 28.7], gain: [0.258, 0.274, 0.296], show: [0.56, 0.61, 0.57] }, sun: [1.0, 0.8, 0.6], power: 5.2, zenith: [0.3, 0.42, 0.66], horizon: [0.88, 0.76, 0.66], coverage: 0.42, haze: 3.0, exposure: 0.92, fill: 1.6, valley: [0.0085, 29, 8], keep: 0.94, skyK: 1.5, air: [0.0005, 0.0060, 0.010, 0.70], ground: [0.09, 0.085, 0.06], cloud: 0.9, show: [1.4, 1.42, 1.5], showCloud: [2.5, 2.34, 2.3], fogTint: [1.10, 1.32, 1.30], shade: 0.45 },
  };

  SK.skyState = (name) => {
    const h = SK.HOURS[name] || SK.HOURS.day;
    const dir = [Math.cos(h.az) * Math.cos(h.el), Math.sin(h.el), Math.sin(h.az) * Math.cos(h.el)];
    /* the colour the air itself would give the sun at this height (K_sunAir, off): the way through the air (Kasten and Young) and what each colour loses on it, the formula and the three numbers as in iso-rpg-engine
       by SamG-Coder (MIT). Side by side, red : green : blue, ours and that: noon 1 : .89 : .76 and 1 : .88 : .65, evening 1 : .70 : .40 and 1 : .72 : .34, morning 1 : .80 : .60 and 1 : .79 : .46 */
    const air = SK.LIGHT ? SK.LIGHT.values[SK.LIGHT.names.indexOf('sunAir')] : 0; let sun = h.sun;
    if (air > 0) { const way = 1 / (dir[1] + 0.15 * Math.pow(h.el * 180 / Math.PI + 3.885, -1.253)), t = [0.1, 0.17, 0.33].map((v) => Math.exp(-v * way)), lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, k = lum(h.sun) / lum(t); sun = h.sun.map((v, i) => v + (t[i] * k - v) * air); }
    return Object.assign({ name, sunDir: dir }, h, { sun, sunColor: sun.map((v) => v * h.power) });
  };

  const GLSL_NOISE = `
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p, int n){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { if (i >= n) break; s += a * n3(p); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }`;

  const PHOTO = `
/* The sky is a photograph (Poly Haven, CC0): sun and clouds as they stood, more rows near the horizon,
   brightness kept as x / (x + 0.6). It is turned and bent so that its sun stands where ours does */
uniform sampler2D uPhoto, uPhotoB; uniform vec4 uPhotoAt, uPhotoBt; uniform float uPhotoMix;      /* 1 when there is one (2 the one of the afternoon), its sun's place, our sun's azimuth, the bend; from one hour to the next one picture goes over into the other */
vec3 photoOf(sampler2D uPhoto, vec4 uPhotoAt, vec3 d){
  float el = pow(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, uPhotoAt.w), az = (atan(d.z, d.x) - uPhotoAt.z) / 6.2831853 + uPhotoAt.y;
  vec3 e = textureLod(uPhoto, vec2(az, pow(el, 0.625)), 0.0).rgb, c = min(e * 0.6 / (1.004 - e), vec3(40.0));
  /* more clouds on a summer's day: whole clouds of the same photograph, each set once more into the empty blue, turned round and larger or smaller.
     What is cloud in it is told by its want of blue; nothing is laid over a cloud that is there already */
  if (uPhotoAt.x > 1.5) {
    vec4 to_[5] = vec4[5](vec4(0.08250, 0.26231, 1.30000, -1.00000), vec4(0.45250, 0.42327, 1.70000, 1.00000), vec4(0.82000, 0.23250, 1.15000, -1.00000), vec4(0.96750, 0.32192, 1.25000, -1.00000), vec4(0.50500, 0.22654, 0.75000, -1.00000)), of_[5] = vec4[5](vec4(0.22400, 0.17646, 0.06100, 0.08585), vec4(0.40100, 0.16096, 0.05200, 0.09062), vec4(0.83000, 0.09777, 0.07300, 0.06677), vec4(0.40100, 0.16096, 0.05200, 0.09062), vec4(0.22400, 0.17646, 0.06100, 0.08585));
    float up_ = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, free_ = smoothstep(0.06, 0.24, (c.b - c.r) / max(c.b, 1e-3));
    for (int i = 0; i < 5; i++) {
      vec2 o = vec2(fract(az - to_[i].x + 0.5) - 0.5, up_ - to_[i].y) / to_[i].z, n = abs(o) / of_[i].zw; if (max(n.x, n.y) > 1.0) continue;
      n *= n; float in_ = 1.0 - smoothstep(0.72, 1.0, sqrt(sqrt(dot(n * n, vec2(1.0))))); vec2 at = vec2(of_[i].x + to_[i].w * o.x, pow(pow(clamp(of_[i].y + o.y, 0.0, 1.0), uPhotoAt.w), 0.625));
      vec3 q = vec3(0.0); for (int t = 0; t < 9; t++) { vec2 p = vec2(float(t % 3) - 1.0, float(t / 3) - 1.0); q += textureLod(uPhoto, at + p * 0.8 / vec2(8192.0, 2048.0), 0.0).rgb * (2.0 - abs(p.x)) * (2.0 - abs(p.y)) / 16.0; }
      q = q * 0.6 / (1.004 - q); float k = (1.0 - smoothstep(0.14, 0.50, (q.b - q.r) / max(q.b, 1e-3))) * in_ * free_; c = mix(c, q, k); free_ *= 1.0 - k;
    }
  }
  return c;
}`;

  const FS_LUT = `
uniform vec3 uSun;
in vec2 vUv; out vec4 outColor;
const float PI = 3.14159265;
const float RG = 6360.0, RA = 6460.0;
const vec3 BR = vec3(5.802, 13.558, 33.1) * 1e-3;
const float BMS = 3.996e-3, BMA = 4.4e-3;
const vec3 BOZ = vec3(0.65, 1.881, 0.085) * 1e-3;
vec2 sphere(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.0) return vec2(-1.0); h = sqrt(h); return vec2(-b - h, -b + h); }
vec3 densities(float h){ return vec3(exp(-h / 8.0), exp(-h / 1.2), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
vec3 sunTransmit(vec3 p){
  if (sphere(p, uSun, RG).x > 0.0) return vec3(0.0);
  float ds = sphere(p, uSun, RA).y / 8.0;
  vec3 od = vec3(0.0);
  for (int i = 0; i < 8; i++) { vec3 q = p + uSun * (float(i) + 0.5) * ds; od += densities(max(length(q) - RG, 0.0)) * ds; }
  return exp(-(BR * od.x + vec3((BMS + BMA) * od.y) + BOZ * od.z));
}
void main(){
  float v = vUv.y * 2.0 - 1.0;
  float el = sign(v) * v * v * PI * 0.5;
  float az = vUv.x * PI;
  vec3 sunLocal = normalize(vec3(length(uSun.xz), uSun.y, 0.0));
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  vec3 o = vec3(0.0, RG + 0.45, 0.0);
  float far = sphere(o, d, RA).y;
  vec2 g = sphere(o, d, RG);
  if (g.x > 0.0) far = g.x;
  float mu = dot(d, sunLocal);
  float phaseR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float k = 0.76, phaseM = 3.0 / (8.0 * PI) * ((1.0 - k * k) * (1.0 + mu * mu)) / ((2.0 + k * k) * pow(1.0 + k * k - 2.0 * k * mu, 1.5));
  vec3 light = vec3(0.0), through = vec3(1.0);
  float prev = 0.0;
  for (int i = 0; i < 32; i++) {
    float t = far * pow((float(i) + 1.0) / 32.0, 1.6);
    float ds = t - prev;
    vec3 p = o + d * (prev + ds * 0.5);
    prev = t;
    float h = max(length(p) - RG, 0.0);
    vec3 dens = densities(h);
    vec3 ext = BR * dens.x + vec3((BMS + BMA) * dens.y) + BOZ * dens.z;
    vec3 stepT = exp(-ext * ds);
    vec3 sunT = sunTransmit(vec3(0.0, length(p), 0.0));
    vec3 scatter = (BR * dens.x * phaseR + vec3(BMS * dens.y * phaseM)) * sunT;
    scatter += (BR * dens.x + vec3(BMS * dens.y)) * 0.014 * smoothstep(-0.18, 0.25, uSun.y) * vec3(0.75, 0.85, 1.0);
    light += through * (scatter - scatter * stepT) / max(ext, vec3(1e-6));
    through *= stepT;
  }
  outColor = vec4(light * 20.0, 1.0);
}`;

  const FS_CUBE = `
${GLSL_NOISE}
uniform sampler2D uLUT;
uniform highp sampler3D uNoise;
uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uGround;
uniform float uCoverage, uHaze, uCloudK;
uniform int uFace; uniform vec3 uPhotoGain, uPhotoGainB; uniform float uOver;
${PHOTO}
in vec2 vUv; out vec4 outColor;
const float PI = 3.14159265;
vec3 lut(vec3 d){
  float el = asin(clamp(d.y, -1.0, 1.0));
  float v = 0.5 + 0.5 * sign(el) * sqrt(abs(el) / (PI * 0.5));
  vec2 a = normalize(d.xz + vec2(1e-5)), s = normalize(uSunDir.xz + vec2(1e-5));
  return textureLod(uLUT, vec2(acos(clamp(dot(a, s), -1.0, 1.0)) / PI, v), 0.0).rgb;
}
vec3 clearSky(vec3 d){
  float e = max(d.y, 0.0);
  vec3 physical = lut(normalize(vec3(d.x, max(d.y, 0.004), d.z)));
  vec3 painted = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.62, e), 0.62));
  vec3 col = mix(physical, painted, 0.72);
  float toward = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (0.01 * pow(toward, 5.0) + 0.045 * pow(toward, 48.0) + 0.15 * pow(toward, 600.0));
  /* pale haze along the horizon, warmer under the sun */
  col = mix(col, uHorizon * 1.04 + uSunColor * 0.04 * pow(toward, 3.0), exp(-e * (13.0 / (0.5 + uHaze * 0.5))) * 0.6);
  return col;
}
float remap01(float v, float a){ return clamp((v - a) / max(1.0 - a, 1e-3), 0.0, 1.0); }
/* where clouds gather: broad clusters with clear sky between */
float weather(vec2 xz){
  float a = textureLod(uNoise, vec3(xz * 0.06 + 0.31, 0.17), 0.0).b;
  float b = textureLod(uNoise, vec3(xz * 0.024 + 0.73, 0.57), 0.0).r;
  return clamp(uCoverage + (a - 0.5) * 0.75 + (b - 0.55) * 0.55, 0.0, 0.92);
}
/* cumulus: billows with flat bases, taller where the weather is heavier */
vec2 gShift = vec2(0.0);
float cloudDensity(vec3 p, bool detail){
  p.xz += gShift;
  float h = (p.y - 1.0) / 0.95;
  if (h < 0.0 || h > 1.0) return 0.0;
  float cover = weather(p.xz);
  if (cover < 0.08) return 0.0;
  vec4 n = textureLod(uNoise, p * vec3(0.31, 0.4, 0.31), 0.0);
  float base = n.r * 0.72 + n.b * 0.28;
  float top = 0.22 + 0.78 * smoothstep(0.18, 0.78, cover);
  float profile = smoothstep(0.0, 0.055, h) * (1.0 - smoothstep(top * 0.5, top, h));
  float d = remap01(base * (0.62 + 0.38 * profile), 1.0 - cover * profile * 0.94);
  if (d <= 0.0 || !detail) return d;
  vec4 f = textureLod(uNoise, p * 1.45 + vec3(0.0, h * 0.21, 0.4), 0.0);
  float edge = mix(1.0 - f.g, f.g, clamp(h * 4.0, 0.0, 1.0));
  d = remap01(d, (1.0 - edge) * 0.52);
  vec4 f2 = textureLod(uNoise, p * 5.1 + 0.13, 0.0), f3 = textureLod(uNoise, p * 12.7 + 0.41, 0.0);
  d = remap01(d, (1.0 - f2.g) * 0.3 + (1.0 - f3.g) * 0.07);
  return d;
}
float hg(float mu, float g){ return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }
vec4 cumulus(vec3 d, vec3 air){
  if (d.y < 0.012) return vec4(0.0);
  float t0 = 1.0 / d.y, t1 = min(1.95 / d.y, 1.0 / d.y + 6.0);
  const int STEPS = 150;
  float dt = (t1 - t0) / float(STEPS);
  float jitter = 0.35 + 0.3 * h13(d * 731.7);
  float mu = dot(d, uSunDir);
  float phase = mix(hg(mu, 0.55), hg(mu, -0.18), 0.4) * 0.75 + 0.42;
  vec3 sunLit = uSunColor * 0.2 * uCloudK;
  vec3 skyLit = mix(uZenith, uHorizon, 0.55);
  vec3 col = vec3(0.0);
  float through = 1.0, dist = 0.0, weight = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jitter) * dt;
    vec3 p = d * t;
    float den = cloudDensity(p, true);
    if (den > 0.002) {
      float tau = 0.0, s = 0.022;
      for (int k = 0; k < 6; k++) { tau += cloudDensity(p + uSunDir * (s * 0.8), k < 2) * s; s *= 1.62; }
      tau *= 30.0;
      float transmit = max(exp(-tau), exp(-tau * 0.24) * 0.3);
      float height = clamp((p.y - 1.0) / 0.95, 0.0, 1.0);
      float powder = 1.0 - exp(-den * 9.0);
      /* bright sunlit crowns, soft blue-grey bellies */
      vec3 lit = sunLit * transmit * phase * mix(1.0, 0.45 + powder, 0.4)
               + skyLit * mix(0.2, 0.8, height * height * (3.0 - 2.0 * height)) + uSunColor * 0.012 + uGround * 0.22 * (1.0 - height);
      float a = 1.0 - exp(-den * dt * 70.0);
      col += through * a * lit;
      dist += through * a * t; weight += through * a;
      through *= 1.0 - a;
      if (through < 0.015) break;
    }
  }
  float alpha = 1.0 - through;
  if (alpha <= 0.0) return vec4(0.0);
  float far = dist / max(weight, 1e-4);
  float haze = 1.0 - exp(-max(far - 2.2, 0.0) * 0.075 * (0.7 + uHaze * 0.3));
  col = mix(col, air * alpha * 1.04, haze);
  float edge = smoothstep(0.012, 0.075, d.y);
  return vec4(col * edge, alpha * edge);
}
float cirrus(vec3 d){
  if (d.y < 0.04) return 0.0;
  vec2 uv = d.xz / (d.y + 0.1);
  vec2 w = vec2(fbm(vec3(uv * 0.55, 4.0), 4), fbm(vec3(uv * 0.55 + 7.0, 9.0), 4));
  float streak = fbm(vec3((uv.x + w.x * 1.7) * 0.75, (uv.y + w.y * 1.3) * 3.6, 2.0), 5);
  return smoothstep(0.5, 0.86, streak) * smoothstep(0.25, 0.7, fbm(vec3(uv * 0.35, 8.0), 3)) * smoothstep(0.04, 0.25, d.y);
}
void main(){
  vec2 c = vUv * 2.0 - 1.0;
  vec3 d = uFace == 0 ? vec3(1.0, -c.y, -c.x) : uFace == 1 ? vec3(-1.0, -c.y, c.x) : uFace == 2 ? vec3(c.x, 1.0, c.y)
         : uFace == 3 ? vec3(c.x, -1.0, -c.y) : uFace == 4 ? vec3(c.x, -c.y, 1.0) : vec3(-c.x, -c.y, -1.0);
  d = normalize(d);
  if (uPhotoAt.x > 0.5) {
    vec3 c_ = photoOf(uPhoto, uPhotoAt, vec3(d.x, max(d.y, 0.0), d.z)) * uPhotoGain; if (uPhotoMix > 0.0) c_ = mix(c_, photoOf(uPhotoB, uPhotoBt, vec3(d.x, max(d.y, 0.0), d.z)) * uPhotoGainB, uPhotoMix); if (uOver > 0.0) c_ = mix(c_, dot(mix(uPhotoGain, uPhotoGainB, uPhotoMix), vec3(0.2126, 0.7152, 0.0722)) * vec3(0.93, 1.0, 1.08) * mix(0.95, 1.65, smoothstep(0.0, 0.8, d.y)), uOver); float top = max(c_.r, max(c_.g, c_.b)), low = min(c_.r, min(c_.g, c_.b));
    /* under the horizon the same air, calmer and darker toward one's feet: it only lights undersides and deep water */
    if (d.y < 0.0) c_ = mix(c_, clearSky(normalize(vec3(d.x, 0.02 - d.y * 0.4, d.z))) * 0.8, smoothstep(0.0, 0.1, -d.y));
    outColor = vec4(min(c_, vec3(24.0)), smoothstep(0.55, 0.3, (top - low) / max(top, 1e-3))); return;
  }
  vec3 col = clearSky(d);
  vec3 air = clearSky(normalize(vec3(d.x, max(d.y, 0.03), d.z)));
  col = mix(col, uSunColor * 0.1 + uHorizon * 0.6, cirrus(d) * 0.42);
  vec4 cu = cumulus(d, air);
  col = col * (1.0 - cu.a) + cu.rgb;
  if (d.y < 0.0) {
    /* below the island: hazy depth, and clouds far beneath */
    vec3 up = vec3(d.x, -d.y, d.z);
    vec3 under = clearSky(normalize(vec3(d.x, max(-d.y * 0.4, 0.015), d.z)));
    under = mix(under, mix(uZenith, uHorizon, 0.6) * 0.92, smoothstep(0.05, 0.75, -d.y));
    gShift = vec2(13.7, 7.9);
    vec4 sea = cumulus(up, under);
    under = under * (1.0 - sea.a * 0.9) + sea.rgb * 0.9;
    col = mix(col, under, smoothstep(0.0, -0.02, d.y));
    cu.a = mix(cu.a, sea.a * 0.9, smoothstep(0.0, -0.02, d.y));
  }
  /* alpha keeps how much is cloud, so the sky and the clouds can be shown differently */
  outColor = vec4(min(col, vec3(24.0)), cu.a);
}`;

  const FS_IRRADIANCE = `
uniform samplerCube uSource; uniform int uFace;
in vec2 vUv; out vec4 outColor;
void main(){
  vec2 c = vUv * 2.0 - 1.0;
  vec3 N = normalize(uFace == 0 ? vec3(1.0, -c.y, -c.x) : uFace == 1 ? vec3(-1.0, -c.y, c.x) : uFace == 2 ? vec3(c.x, 1.0, c.y)
         : uFace == 3 ? vec3(c.x, -1.0, -c.y) : uFace == 4 ? vec3(c.x, -c.y, 1.0) : vec3(-c.x, -c.y, -1.0));
  vec3 T = normalize(cross(abs(N.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0), N)), B = cross(N, T);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 128; i++) {
    float u = (float(i) + 0.5) / 128.0, phi = float(i) * 2.39996323;
    float r = sqrt(u);
    vec3 dir = T * (cos(phi) * r) + B * (sin(phi) * r) + N * sqrt(1.0 - u);
    sum += textureLod(uSource, dir, 5.0).rgb;
  }
  outColor = vec4(sum / 128.0, 1.0);
}`;

  const VS_FAR = `
uniform mat4 uInvViewProj; uniform vec3 uEye;
out vec3 vDir;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  gl_Position = vec4(p, 0.99999, 1.0);
  vec4 far = uInvViewProj * vec4(p, 1.0, 1.0);
  vDir = far.xyz / far.w - uEye;
}`;
  const FS_DRAW = SK.GLSL_DESK + GLSL_NOISE + `
uniform samplerCube uSky; uniform vec3 uSunDir, uSunColor, uShow, uShowCloud, uPhotoShow, uPhotoShowB, uMoonDir; uniform vec3 uWent; uniform float uWooded, uStars, uTurned, uDusk, uDuskLight, uOver, uTime, uGold;
${PHOTO}
in vec3 vDir; out vec4 outColor;
float g_cloud = 0.0;
vec3 skyOf(sampler2D uPhoto, vec4 uPhotoAt, vec3 uPhotoShow, vec3 d){
  vec4 painted = textureLod(uSky, d, 0.0);
  /* what of it is cloud is told from the photograph itself, before any tint: a cloud in the sun is white, its belly grey, whatever blue is round it */
  vec3 raw_ = uPhotoAt.x > 0.5 ? photoOf(uPhoto, uPhotoAt, d) : vec3(1.0); float white_ = uPhotoAt.x > 1.5 ? 1.0 - smoothstep(0.20, 0.50, (raw_.b - raw_.r) / max(raw_.b, 1e-3)) : 0.0;
  vec3 col = uPhotoAt.x > 0.5 ? raw_ * mix(uPhotoShow, dot(uPhotoShow, vec3(0.25, 0.6, 0.15)) * vec3(1.08, 1.03, 0.93), white_ * 0.85) : painted.rgb * mix(uShow, uShowCloud, smoothstep(0.02, 0.75, painted.a));
  { float b_ = smoothstep(0.12, 0.6, (col.b - col.r) / max(col.b, 1e-4)) * (1.0 - white_); col *= mix(vec3(1.0), vec3(0.74, 1.0, 0.97), b_); }      /* the open blue leans to green, as it does at noon, not to violet; clouds are left white */
  /* summer air over woods is full of light: the blue pales, most of all low down; only straight up is it deep */
  /* (the whole of it is lifted alike, so a cloud always stays brighter than the blue behind it) */
  if (uPhotoAt.x > 1.5) {
    float low_ = 1.0 - smoothstep(0.05, 0.75, d.y), blue_ = smoothstep(0.0, 0.55, (col.b - col.r) / max(col.b, 1e-3)) * (1.0 - white_);
    col *= 1.95 - 0.55 * low_;      /* bright at the horizon, yet short of white: there is a slope from blue to pale, never a burnt sheet */
    float lum_ = dot(col, vec3(0.25, 0.6, 0.15));
    col = mix(col, lum_ * vec3(0.80, 1.02, 1.30), blue_ * (0.5 + 0.2 * low_));
    { float c_ = 1.0 - blue_, l_c = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(col, l_c * vec3(0.985, 1.0, 1.025), c_ * 0.8); }      /* a cloud is white where the sun is on it and cool grey beneath */
    { float h_ = 1.0 - smoothstep(0.0, 0.42, d.y), l_ = dot(col, vec3(0.25, 0.6, 0.15)); col *= mix(vec3(1.0), vec3(0.80, 0.92, 1.06), h_ * 0.8 * (0.25 + 0.75 * blue_)); col *= 1.0 / (1.0 + mix(0.22, 0.62, blue_) * max(l_ - 0.55, 0.0)); }      /* a cloud is white against the blue, warm where the sun is on it: tinted and pressed down with the sky it was a blue cut-out */
    /* and low down one looks through fifty times as much of the same air that pales the far woods: the blue ends in a light blue grey, on every side and not only under the sun */
    { float l_ = dot(col, vec3(0.25, 0.6, 0.15)); col = mix(col, max(l_ * 1.25, 0.34) * vec3(0.86, 1.0, 1.16), blue_ * (0.45 * exp(-max(d.y, 0.0) * 8.0) + 0.08)); }
  }
  /* round the sun the sky is brighter than the film can hold: left so, it stood between the stems as a white hole. The eye draws it in and still sees that it is blue */
  if (K_skyTop < 8.0) { const vec3 w_ = vec3(0.25, 0.6, 0.15); float l_ = dot(col, w_), over_ = max(l_ - K_skyTop, 0.0), to_ = K_skyTop * (1.0 - exp(-over_ / K_skyTop)) * 0.5 + min(l_, K_skyTop), near_ = smoothstep(0.55, 0.98, dot(d, uSunDir)); col *= to_ / max(l_, 1e-4);
    col = mix(col, to_ * vec3(0.84, 1.0, 1.22), 0.75 * near_ * smoothstep(0.0, 0.5, over_) * (1.0 - 0.25 * white_)); }
  /* and a cloud in the sun is the brightest thing in the sky, brighter than any blue: held down together with it, it stood there grey */
  /* The photograph knows four steps of light inside a cloud, from its grey belly to the heads in the sun. Drawn in with the blue they all came out as one, and clouds were cut from paper: so they are read once more from the
     photograph, step by step (log), belly cool, heads white and a little warm. Never darker than what is there already: a thin rim has no belly */
  if (white_ > 0.0) { const vec3 w_ = vec3(0.25, 0.6, 0.15); float away_ = 1.0 - smoothstep(0.55, 0.90, dot(d, uSunDir)), l_ = dot(col, w_), s_ = clamp((log2(max(dot(raw_, w_), 1e-3)) + 0.25) / 2.25, 0.0, 1.0); col *= mix(1.0, K_cloudLight, white_ * (1.0 - K_cloudForm) * smoothstep(0.16, 0.42, l_) * (0.2 + 0.8 * away_));
    float to_ = max(l_ * 0.96, K_cloudLight * mix(0.24, 0.66, s_ * (0.55 + 0.45 * s_))); col = mix(col, to_ * mix(vec3(0.90, 0.985, 1.10), vec3(1.035, 1.0, 0.955), smoothstep(0.15, 0.85, s_)), white_ * K_cloudForm * away_); }
  /* Over open land the sky turned from the sun stood darker than in any good picture of the same hour (lightness 0.71 there, 0.76 to 0.88 in six pictures), and its clouds with it. Under trees it is right as it is */
  col *= mix(1.0, K_skyOpen, (1.0 - uWooded) * step(1.5, uPhotoAt.x) * (1.0 - 0.75 * smoothstep(0.30, 0.95, dot(d, uSunDir))));
  /* the sun's disc, dimmed where the painted sky is cloud */
  float mu = dot(d, uSunDir);
  float disc = smoothstep(0.999935, 0.999968, mu);
  float covered = smoothstep(0.1, 0.7, painted.a);
  if (uPhotoAt.x < 0.5) col += uSunColor * disc * 9.0 * (1.0 - covered);
  g_cloud = uPhotoAt.x > 0.5 ? 1.0 - smoothstep(0.10, 0.42, (raw_.b - raw_.r) / max(raw_.b, 1e-3)) : painted.a; return col;
}
float st_h(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
/* the stars: each a point in a fine lattice about the eye, a few bright ones and very many faint; they go round with the hours */
vec3 stars(vec3 d, float px){
  float c = cos(uTurned), s = sin(uTurned); const vec3 k = vec3(0.0, 0.753, -0.658); d = d * c + cross(k, d) * s + k * dot(k, d) * (1.0 - c);
  vec3 sum = vec3(0.0); for (int l = 0; l < 2; l++) { float n = l == 0 ? 42.0 : 96.0; vec3 q = d * n, i = floor(q); if (st_h(i + float(l) * 17.0) > (l == 0 ? 0.93 : 0.955)) { vec3 o = vec3(st_h(i + 3.1), st_h(i + 7.7), st_h(i + 11.3)) * 0.6 + 0.2, at = normalize(i + o); float m = st_h(i + 23.9), r = length(cross(d, at)), w = max(px * 0.8, 0.00055); sum += exp(-r * r / (w * w)) * (l == 0 ? 0.30 + 2.2 * m * m * m * m : 0.10 + 0.25 * m) * mix(vec3(1.0, 0.88, 0.74), vec3(0.80, 0.90, 1.0), st_h(i + 41.0)); } }
  return sum;
}
void main(){
  vec3 d = normalize(vDir), col = skyOf(uPhoto, uPhotoAt, uPhotoShow, d); float cloud_ = g_cloud; if (uPhotoMix > 0.0) { col = mix(col, skyOf(uPhotoB, uPhotoBt, uPhotoShowB, d), uPhotoMix); cloud_ = mix(cloud_, g_cloud, uPhotoMix); }
  /* An overcast sky: one grey sheet with soft bellies, lighter where it is thin, its far rows drawn close together over the hills; it goes with the wind */
  if (uOver > 0.0) { vec2 u_ = d.xz / (max(d.y, 0.0) + 0.16) * 0.85 + uTime * vec2(0.006, 0.0035); float a_ = fbm(vec3(u_ * 1.1, 3.0), 4), b_ = fbm(vec3(u_ * 2.7 + a_ * 1.6, 11.0), 4), lum_ = mix(dot(uPhotoShow, vec3(0.2126, 0.7152, 0.0722)), dot(uPhotoShowB, vec3(0.2126, 0.7152, 0.0722)), uPhotoMix) * 1.25;
    float thick_ = smoothstep(0.30, 0.72, a_ * 0.62 + b_ * 0.38), sunny_ = pow(max(dot(d, uSunDir), 0.0), 6.0) * smoothstep(0.0, 0.1, uSunDir.y); vec3 o_ = lum_ * mix(vec3(1.02, 1.04, 1.06) * 1.18, vec3(0.60, 0.65, 0.72), thick_ * mix(0.55, 1.0, smoothstep(0.0, 0.35, d.y))) * (1.0 + 0.35 * sunny_); float k_ = smoothstep(0.0, 1.0, clamp(uOver * 1.7 - (1.0 - thick_) * 0.7, 0.0, 1.0)); col = mix(col, o_, k_); cloud_ = mix(cloud_, 1.0, k_); }
  /* After sunset the light stands where the sun went down: a low band of copper and straw, over it a pale greenish height, and the blue of the evening is grey, not that of noon */
  /* The golden hour: low over the hills the sky is gold, strongest where the sun goes down, and round the sun itself it glows; higher up it is a quiet, pale blue. Clouds are lit from below and from the side, gold toward the sun, rose away from it */
  if (uGold > 0.0) { float up_ = max(d.y, 0.0), mu_ = max(dot(d, uSunDir), 0.0), to_ = clamp(0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uWent.xz)), 0.0, 1.0), l_ = dot(col, vec3(0.2126, 0.7152, 0.0722)), low_ = exp(-up_ * 4.2), w_ = clamp(low_ * (0.30 + 0.70 * to_ * to_) + 0.40 * pow(to_, 5.0) * exp(-up_ * 2.6), 0.0, 1.0);
    vec3 clear_g = mix(vec3(0.76, 0.98, 1.30), mix(vec3(1.30, 0.98, 0.70), vec3(1.50, 0.97, 0.26), to_ * to_), w_), lit_g = mix(vec3(1.18, 0.95, 0.90), vec3(1.40, 0.99, 0.44), to_ * to_); float dim_ = mix(0.80, 1.0, max(w_, 0.6 * cloud_));
    col = mix(col, l_ * dim_ * mix(clear_g, lit_g, 0.75 * cloud_), 0.88 * uGold); col += uGold * uSunColor * (0.012 * pow(mu_, 7.0) + 0.050 * pow(mu_, 48.0) + 0.25 * pow(mu_, 700.0)) * (1.0 - 0.5 * cloud_); }
  if (uDusk > 0.0) { float up_ = max(d.y, 0.0), to_ = clamp(0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uWent.xz)), 0.0, 1.0), l_ = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, l_ * vec3(0.90, 0.98, 1.16), 0.55 * uDusk);
    float band_ = exp(-up_ * 9.0) * pow(to_, 3.0), over_ = exp(-up_ * 3.2) * pow(to_, 1.5); col += uDusk * uDuskLight * (band_ * vec3(1.0, 0.44, 0.16) * 1.15 + over_ * vec3(0.62, 0.50, 0.42) * 0.42) * (1.0 - 0.45 * cloud_); }
  if (uStars > 0.0) {
    /* by night the same clouds, lit by the moon and by nothing else: the sun's own glow in the photograph has no place there. Seen by the cooler eye of the night, yet not blue */
    float l_ = dot(col, vec3(0.2126, 0.7152, 0.0722)), up_ = max(d.y, 0.0), mu_ = dot(d, uMoonDir), far_ = acos(clamp(mu_, -1.0, 1.0)), moon_ = step(0.0, uMoonDir.y), clear_ = 1.0 - smoothstep(0.25, 0.85, cloud_) * 0.92;
    vec3 base_ = mix(vec3(0.0060, 0.0072, 0.0094), vec3(0.0026, 0.0036, 0.0058), smoothstep(0.0, 0.7, up_)), heap_ = vec3(0.0080, 0.0089, 0.0104) * (0.35 + 0.65 * smoothstep(0.0, 0.012, l_)) * (1.0 + 2.6 * exp(-far_ * 4.0) * moon_);
    vec3 n_ = mix(base_, heap_, smoothstep(0.15, 0.9, cloud_) * 0.75) + moon_ * vec3(0.0105, 0.0112, 0.0122) * exp(-far_ * 5.5);
    n_ += stars(d, length(fwidth(d))) * 0.24 * clear_ * smoothstep(0.02, 0.28, up_);
    float edge_ = fwidth(far_), disc_ = 1.0 - smoothstep(0.0082 - edge_, 0.0082 + edge_, far_); if (disc_ > 0.0 && moon_ > 0.0) { vec3 t_ = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), b_ = cross(t_, uMoonDir); vec2 p_ = vec2(dot(d, t_), dot(d, b_)) / 0.0082; float sea_ = smoothstep(0.40, 0.62, n3(vec3(p_ * 1.7 + 4.0, 2.0)) * 0.7 + n3(vec3(p_ * 4.1, 7.0)) * 0.3); n_ = mix(n_, vec3(1.0, 0.975, 0.92) * mix(0.62, 0.36, sea_) * (0.35 + 0.65 * clear_), disc_ * (1.0 - smoothstep(0.3, 0.8, uOver))); }
    col = mix(col, n_, uStars);
  }
  outColor = vec4(col, 1.0);
}`;

  const SIZE = 1024, IRR = 24;

  SK.createSky = (gl) => {
    const lutProg = new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, FS_LUT, 'sky-table');
    const cubeProg = new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, FS_CUBE, 'sky-cube');
    const irrProg = new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, FS_IRRADIANCE, 'sky-irradiance');
    const drawProg = new SK.Program(gl, VS_FAR, FS_DRAW, 'sky');
    const empty = gl.createVertexArray();
    /* The painted sky, small clouds blurred away, kept as the second size of the map of the light all round (textureLod(uIrradiance, V, 1.0)): the colour in which all that is far loses itself (07, sk_behind).
       It never leaves the card: read back, every answer held the game up for a third of a second */
    const RING = 64, FACE_ = (v) => `vec2 c_f = ${v} * 2.0 - 1.0; vec3 d = normalize(uFace == 0 ? vec3(1.0, -c_f.y, -c_f.x) : uFace == 1 ? vec3(-1.0, -c_f.y, c_f.x) : uFace == 2 ? vec3(c_f.x, 1.0, c_f.y) : uFace == 3 ? vec3(c_f.x, -1.0, -c_f.y) : uFace == 4 ? vec3(c_f.x, -c_f.y, 1.0) : vec3(-c_f.x, -c_f.y, -1.0));`;
    const ringProg = new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, 'uniform int uFace;\n' + FS_DRAW.replace('in vec3 vDir;', '').replace('vec3 d = normalize(vDir)', FACE_(`gl_FragCoord.xy / ${RING}.0`) + ' d = normalize(vec3(d.x, max(abs(d.y), 0.02), d.z)); vec3 none_ = vec3(0.0)'), 'sky-ring');
    const blurProg = new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, `uniform samplerCube uSource; uniform int uFace; in vec2 vUv; out vec4 outColor; void main(){ ${FACE_('vUv')} outColor = vec4(min(textureLod(uSource, d, 3.0).rgb, vec3(6.0)), 1.0); }`, 'sky-ring-blur');
    let ringCube = null, ringFbo = null, ringKey = ''; const ringOut = new Map();
    /* the photographs on the card: by day one, while one hour goes over into the next two */
    const pictures = new Map(), coming = new Set(); const A_ = 28, B_ = 29;
    const listOf = (s) => s.photos || (s.photo ? [{ name: s.name, sun: s.photo.sun, gain: s.photo.gain, show: s.photo.show }] : []);
    /* where a photograph's sun goes: turned under ours and bent to its height, within reason: near the horizon and near the top it stays a little off, and nobody sees it */
    const placed = (q, s) => [q.name === 'day' ? 2 : 1, q.sun[0], Math.atan2((s.towards || s.sunDir)[2], (s.towards || s.sunDir)[0]), Math.max(0.42, Math.min(1.5, Math.log(q.sun[1] / 90) / Math.log(Math.min(0.97, Math.asin(Math.max(0.03, (s.towards || s.sunDir)[1])) / 1.5707963))))];
    const photoTo = (p, s) => { const L = listOf(s), a = L[0] && pictures.get(L[0].name), b = L[1] && pictures.get(L[1].name), one = a || b, q = a ? L[0] : L[1], none = [0, 0, 0, 1], w = [1, 1, 1];
      p.set('uPhoto', A_).set('uPhotoB', B_).set('uPhotoAt', one ? placed(q, s) : none).set('uPhotoBt', a && b ? placed(L[1], s) : none).set('uPhotoMix', a && b ? s.photoMix : 0).set('uPhotoGain', one ? q.gain : w).set('uPhotoGainB', a && b ? L[1].gain : w).set('uPhotoShow', one ? q.show : w).set('uPhotoShowB', a && b ? L[1].show : w);
      for (const [u, t] of [[A_, one], [B_, b || one]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t || null); } return p; };
    const photoOff = () => { for (const u of [A_, B_]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); } };
    const lut = SK.glx.texture(gl, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, width: 192, height: 108 });
    const lutFbo = SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lut, 0));
    const cubeTexture = (size, levels) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA16F, size, size);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
      return t;
    };
    let cube = cubeTexture(SIZE, Math.log2(SIZE) + 1), irradiance = cubeTexture(IRR, 2), cubeB = null, irrB = null, fboB = null, irrFboB = null;
    const faces = (tex) => [0, 1, 2, 3, 4, 5].map((f) => SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, tex, 0)));
    let cubeFbo = faces(cube), irrFbo = faces(irradiance);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const triangle = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const unbind = () => { for (const u of [5, 6]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_CUBE_MAP, null); } };

    let noise = null;
    return {
      get cube() { return cube; }, get irradiance() { return irradiance; },
      /* the cloud shapes: n^3 RGBA8 from the light kernel */
      setNoise(data, n) {
        noise = SK.glx.texture(gl, { target: gl.TEXTURE_3D, width: n, height: n, depth: n, data, wrap: gl.REPEAT, filter: gl.LINEAR });
        gl.bindTexture(gl.TEXTURE_3D, null);
      },
      /* the photograph for an hour, if there is one; only the one in use stays on the card */
      async load(s, gently) {
        const want = listOf(s).map((q) => q.name).filter((n) => !pictures.has(n) && !coming.has(n)); if (!gently) for (const n of [...pictures.keys()]) if (!listOf(s).some((q) => q.name === n)) { gl.deleteTexture(pictures.get(n)); pictures.delete(n); }
        for (const name of want) { coming.add(name); try {
          const ask = async () => { const r = await fetch('assets/sky_' + name + '.webp'); if (!r.ok) throw new Error(r.status); return r; }, res = await ask().catch(() => new Promise((ok) => setTimeout(ok, 400)).then(ask));      /* once more, if it did not come */
          const map = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), picture = gl.createTexture(), own = () => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, picture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); };
          own(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB8, map.width, map.height); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
          /* in play a strip with every picture: the whole of it at one blow would be felt */
          const H = gently ? 128 : map.height; for (let y = 0; y < map.height; y += H) { own(); const h = Math.min(H, map.height - y); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, map.width, h, gl.RGB, gl.UNSIGNED_BYTE, map); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.bindTexture(gl.TEXTURE_2D, null); if (gently) await new Promise((ok) => requestAnimationFrame(ok)); }
          map.close(); pictures.set(name, picture);
        } catch (e) { console.warn('sky photograph did not come: ' + name + ', ' + e); /* without it the sky is worked out, as before */ } coming.delete(name); }
      },
      /* let go of what the next hours do not need */
      spare(names) { for (const n of [...pictures.keys()]) if (!names.includes(n)) { gl.deleteTexture(pictures.get(n)); pictures.delete(n); } }, has: (n) => pictures.has(n),
      /* mean light from straight above: to keep a new sky as bright as the one before */
      measure() { const a = new Float32Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, irrFbo[2]); gl.readPixels(IRR >> 1, IRR >> 1, 1, 1, gl.RGBA, gl.FLOAT, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return [...a]; },
      /* paint the whole sky for an hour (call when the hour changes) */
      paint(s) { const w = this.painting(s, 1e9, false); while (!w.next().done); let up = null; s.up = () => up || (up = this.measure()); },
      /* the same in small pieces, for a sun that moves: a few tiles with every picture, into a cube that nobody sees until it is whole. tiles: how many at once */
      *painting(s, tiles, apart) {
        if (apart && !cubeB) { cubeB = cubeTexture(SIZE, Math.log2(SIZE) + 1); irrB = cubeTexture(IRR, 2); fboB = faces(cubeB); irrFboB = faces(irrB); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
        const C = apart ? cubeB : cube, F = apart ? fboB : cubeFbo, I = apart ? irrFboB : irrFbo, begin = () => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); }, end = () => { photoOff(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_CUBE_MAP, null); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
        begin(); unbind(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, lutFbo); gl.viewport(0, 0, 192, 108); lutProg.use().set('uSun', s.sunDir); triangle();
        const ready = () => { begin(); cubeProg.use().set('uLUT', 15).set('uSunDir', s.sunDir).set('uSunColor', s.sunColor).set('uZenith', s.zenith).set('uHorizon', s.horizon).set('uGround', s.ground).set('uCoverage', s.coverage).set('uHaze', s.haze).set('uCloudK', s.cloud || 1).set('uOver', s.over || 0).set('uNoise', 30); photoTo(cubeProg, s); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, lut); gl.activeTexture(gl.TEXTURE30); gl.bindTexture(gl.TEXTURE_3D, noise); gl.enable(gl.SCISSOR_TEST); };
        const tile = SIZE / 4; let n = 0; ready();
        for (let f = 0; f < 6; f++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, F[f]); gl.viewport(0, 0, SIZE, SIZE); cubeProg.set('uFace', f);
          /* in tiles, so one huge draw never stalls the graphics chip */
          gl.scissor(x * tile, y * tile, tile, tile); triangle(); gl.flush(); if (++n % tiles === 0) { gl.disable(gl.SCISSOR_TEST); end(); yield; ready(); }
        }
        gl.disable(gl.SCISSOR_TEST); photoOff(); gl.activeTexture(gl.TEXTURE30); gl.bindTexture(gl.TEXTURE_3D, null); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, C); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); irrProg.use().set('uSource', 15); gl.viewport(0, 0, IRR, IRR);
        for (let f = 0; f < 6; f++) { gl.bindFramebuffer(gl.FRAMEBUFFER, I[f]); irrProg.set('uFace', f); triangle(); }
        if (apart) {      /* how bright it is overhead, asked without waiting for the answer */
          gl.bindFramebuffer(gl.FRAMEBUFFER, I[2]); const b = gl.createBuffer(), a = new Float32Array(4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ); gl.readPixels(IRR >> 1, IRR >> 1, 1, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); end();
          for (let i = 0; i < 200; i++) { yield; const r = gl.clientWaitSync(sync, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; } gl.deleteSync(sync); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); s.upNow = [...a];
        } else end();
      },
      /* the new sky takes the old one's place */
      swap() { [cube, cubeB] = [cubeB, cube]; [cubeFbo, fboB] = [fboB, cubeFbo]; [irradiance, irrB] = [irrB, irradiance]; [irrFbo, irrFboB] = [irrFboB, irrFbo]; }, get unseen() { return cubeB; },
      /* behind everything, in the main pass: depth test on, depth write off */
      /* painted anew whenever the clock or the weather has moved on */
      ring(s) {
        const key = [Math.round((s.time || 0) * 60), s.name, Math.round((s.over || 0) * 20), listOf(s).map((q) => q.name + (pictures.has(q.name) ? 1 : 0))].join(); let out = ringOut.get(irradiance);
        if (key === ringKey && out && out.key === key) return; ringKey = key;
        if (!ringCube) { ringCube = cubeTexture(RING, 7); ringFbo = faces(ringCube); }
        if (!out) { const t = irradiance; out = { fbo: [0, 1, 2, 3, 4, 5].map((f) => SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, t, 1))) }; ringOut.set(t, out); } out.key = key;
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.viewport(0, 0, RING, RING);
        const moonless = Object.assign({}, s, { moonDir: [0, -1, 0] });      /* its halo is narrower than a point of this map: it left an upright edge in the mist */
        for (let f = 0; f < 6; f++) { gl.bindFramebuffer(gl.FRAMEBUFFER, ringFbo[f]); ringProg.use().set('uFace', f); this.draw(moonless, null, null, 0, ringProg); }
        gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_CUBE_MAP, ringCube); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.viewport(0, 0, IRR / 2, IRR / 2); blurProg.use().set('uSource', 15);
        for (let f = 0; f < 6; f++) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo[f]); blurProg.set('uFace', f); triangle(); }
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, null); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST);
      },
      draw(s, invViewProj, eye, wooded, other) {
        /* the land's grade is a shade darker than the one the sky was approved under: give it back */
        const keep = (v) => v.map((x) => x * (s.keep || 1) * 1.24);
        const drawn = other || drawProg; drawn.use(); if (!other) drawn.set('uInvViewProj', invViewProj).set('uEye', eye); drawn.set('uWooded', wooded || 0).set('uSky', 5).set('uSunDir', s.sunDir).set('uSunColor', s.sunColor).set('uShow', keep(s.show)).set('uShowCloud', keep(s.showCloud)).set('uOver', s.over || 0).set('uTime', (s.time || 0) * 240).set('uDusk', (s.dusk || 0) * (1 - 0.8 * (s.over || 0))).set('uGold', s.gold || 0).set('uDuskLight', s.photos ? 0.95 * s.photos[0].show[1] : 0).set('uWent', s.towards || s.sunDir).set('uStars', s.stars || 0).set('uMoonDir', s.moonDir || [0, -1, 0]).set('uTurned', (s.time || 0) * 0.2618); photoTo(drawn, s);
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
        triangle(); photoOff();
      },
    };
  };
})();
