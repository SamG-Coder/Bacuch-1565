/* The creek and its brooks. The shape is cut by the land's own height, not by the mesh.
   Once, when the stones lie where they lie, the current is worked out round every one of them (bakeCurrent): which way it
   goes, how fast, how rough it is and where foam comes off and drifts. From then on nothing is simulated: the ripples
   ride that map in two turns that take over from one another.
   What a still sheet would give back is found by a march through the picture with half its points each way; where the picture
   does not show it, the sky and the trees about answer (aroundWater). Every ripple then looks into that sheet where its own
   slope sends the look, through the smaller pictures of it where a wave draws much together. Over it at full sharpness:
   clear water with its bed, darker and browner the deeper, foam, and the glitter of the sun.
   What stands a hand over the water is wet: darker, stronger in colour, and it shines.
   swell(), glitter() and lens() below: based on iso-rpg-engine by SamG-Coder, MIT License */
(() => {
  'use strict';
  const SK = window.SK;
  const AT = { s0: 0, ds: 0.22, NX: 1024, NV: 32 };      /* the map of the current: a hand's breadth along the stream, thirty-two places across, cut into sheets */
  const TILE = 2.6;      /* metres the coarse ripples repeat after; the fine ones after a third of that */

  /* a brook goes down in steps: a still pool behind a sill of stones, and over it a hand's breadth of white water.
     One answer for the mesh and for the current. No sill lies straight across: each place (v, -1 to 1) has its own, up to
     half a metre before or behind its neighbours', and its lip is round, so the light on it has no edge either */
  const stepAt = (s, n, v) => {
    if (!n) return { lift: 0, sill: 0, lean: 0 };
    const own = (SK.noise2(s * 0.21, (v || 0) * 1.6 + 11, 61 + n) - 0.5) * 1.9 + (SK.noise2(s * 0.5, (v || 0) * 4.3 + 5, 67 + n) - 0.5) * 0.5;
    const at = (q) => { const w = (q + own) / 6.4 + 0.35 * Math.sin(q * 0.21), k = Math.floor(w), f = w - k, amp = 0.05 + 0.07 * SK.hash2(k, n, 71); return [amp * (f < 0.88 ? f / 0.88 - 0.5 : 0.5 - SK.smooth(0.88, 1, f)), f]; };
    const [lift, f] = at(s), e = 0.10;
    return { lift, sill: Math.exp(-Math.pow((f - 0.95) / 0.055, 2)) + 0.55 * Math.exp(-f / 0.07), lean: (at(s + e)[0] - at(s - e)[0]) / (2 * e), pour: f > 0.885 ? SK.smooth(0.885, 0.93, f) : SK.smooth(0.06, 0.0, f) };
  };

  const VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aFlow;   /* direction x z, speed, white water */
layout(location = 2) in vec4 aRun;    /* metres along and across, -1 to 1 across, which stream */
layout(location = 3) in float aLean;   /* how steep it falls */
uniform mat4 uViewProj; uniform vec2 uWide;
out vec3 vPos; out vec4 vFlow; out vec4 vRun; out float vLean;
void main(){ vec3 p = aPos; p.xz += vec2(-aFlow.y, aFlow.x) * sign(aRun.z) * step(0.99, abs(aRun.z)) * uWide.x; p.y += uWide.y; vPos = p; vFlow = aFlow; vRun = aRun; vLean = aLean; gl_Position = uViewProj * vec4(p, 1.0); }`;

  /* the fourteen waves of swell(): six long ones for the swing of the water, eight short ones for its shiver. Spread all round, a little more the way the wind goes */
  const WAVES = Array.from({ length: 14 }, (_, i) => { const l = i < 6 ? 0.45 * Math.pow(3.6, (i + 0.5) / 6) : 0.055 * Math.pow(7.2, (i - 5.5) / 8), k = 2 * Math.PI / l, a = 0.40 + (((i * 0.6180339887) % 1) - 0.5) * 5.4, w = Math.sqrt(9.81 * k + 7.3e-5 * k * k * k); return `vec4(${[Math.cos(a) * k, Math.sin(a) * k, w, (i * 2.4) % 6.2832].map((v) => v.toFixed(4)).join(', ')})`; }).join(', ');

  const COMMON = (G, streams) => `
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
#define G_BASE
${G.GLSL}
uniform sampler2D uColor, uDepth, uWave; uniform mediump sampler2DArray uCurrent;
uniform mat4 uInvViewProj, uView_;
uniform vec2 uViewport; uniform vec2 uLens_;
uniform vec4 uStreams[${streams}];      /* of each: where its map begins, its first sheet, how many, 1 once it is worked out */
in vec3 vPos; in vec4 vFlow; in vec4 vRun; in float vLean;
out vec4 outColor;
const vec3 LUM_ = vec3(0.2126, 0.7152, 0.0722);
vec2 gX, gY;      /* how much of the water one point of the picture covers: asked before anything is thrown away */
vec3 worldAt(vec2 uv, float d){ vec4 q = uInvViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
float viewZ(float d){ const float n = 0.12, f = 4200.0; return 2.0 * n * f / (f + n - (d * 2.0 - 1.0) * (f - n)); }
/* the current here: across, speed, foam, how rough */
vec4 currentAt(){
  vec4 m = uStreams[int(vRun.w + 0.5)]; float white = vFlow.w; vec4 c = vec4(0.5, 0.5, 0.0, clamp(vFlow.z * 0.5, 0.0, 1.0));
  if (m.w > 0.5) { float u = (vRun.x - m.x) / ${AT.ds}, sheet = floor(u / ${AT.NX - 2}.0); if (sheet >= 0.0 && sheet < m.z) c = textureLod(uCurrent, vec3((u - sheet * ${AT.NX - 2}.0 + 0.5) / ${AT.NX}.0, vRun.z * 0.5 + 0.5, m.y + sheet), 0.0); }
  return vec4((c.x - 0.5) * 2.0, vFlow.z * c.y * 2.0, max(c.z, white * 0.9), max(c.w, white));
}
/* Ripples out of one picture of crossing waves (slope in x and y, height, and how much slope there is in all). Seen from afar its small sheets are the mean of the big
   one: the waves run out, and what is lost of them (sigma) makes the mirror wide instead of making it sparkle. They ride the current in two turns, neither
   long enough to be drawn out; the pond swings round, and turning the sheet with it would wind the waves into fans */
/* Two turns of the current take over from one another, every place a little before or behind its neighbour, so the stream never beats as one. How far each has run, the share of
   the first, and what gives their mixture back its full strength: halfway between two pictures of waves there is else only seven tenths of either, and the water pulses */
vec4 turns(vec2 xz, float rate, out vec2 leg){ float T = uTime * rate + g_noise(xz * 0.37 + 5.0) * 1.4 + g_noise(xz * 1.3 + 9.0) * 0.3, p0 = fract(T), k = 1.0 - abs(1.0 - 2.0 * p0); leg = floor(vec2(T, T + 0.5)); return vec4(p0, fract(T + 0.5), k, inversesqrt(k * k + (1.0 - k) * (1.0 - k))); }
vec3 wave_(vec2 p, vec2 d1, vec2 d2, inout float lost){ vec4 w = textureGrad(uWave, p, d1, d2); vec2 s = (w.xy * 2.0 - 1.0) * 1.6; lost += max(w.a * 2.56 - dot(s, s), 0.0); return vec3(s, w.z); }
vec3 ripples(vec2 xz, vec2 way, vec4 cur, float depth, out vec2 calm, out float sigma){
  vec2 leg, vel = (way + vec2(-way.y, way.x) * cur.x) * cur.y, dx = gX, dy = gY; vec4 tu = turns(xz, 0.55, leg); float p0 = tu.x, p1 = tu.y, k = tu.z, lost = 0.0, lostF = 0.0;
  vec2 t0 = vec2(leg.x, leg.x * 1.7) * 0.37, t1 = vec2(leg.y, leg.y * 1.3) * 0.43 + 0.5;
  const float A = ${(1 / TILE).toFixed(5)}, B = ${(3.1 / TILE).toFixed(5)}; const mat2 M = mat2(0.80, 0.60, -0.60, 0.80);
  vec3 big = mix(wave_((xz - vel * p1 * 1.82) * A + t1, dx * A, dy * A, lost), wave_((xz - vel * p0 * 1.82) * A + t0, dx * A, dy * A, lost), k);
  vec3 fine = mix(wave_(M * (xz - vel * p1 * 1.82) * B + t1, M * dx * B, M * dy * B, lostF), wave_(M * (xz - vel * p0 * 1.82) * B + t0, M * dx * B, M * dy * B, lostF), k); fine.xy = fine.xy * M * tu.w; big.xy *= tu.w; fine.z = 0.5 + (fine.z - 0.5) * tu.w; big.z = 0.5 + (big.z - 0.5) * tu.w;
  /* where the stream runs thin over its stones a part of the waves does not travel at all: it stands over what lies below, and the rest slides through it */
  { float thin_ = smoothstep(0.12, 0.45, cur.y) * (1.0 - smoothstep(0.12, 0.42, depth)); if (thin_ > 0.01) { const float S = A * 1.31; float lostS = 0.0; vec3 w = wave_(M * xz * S + vec2(0.71, 0.23), M * dx * S, M * dy * S, lostS); big = mix(big, vec3(big.xy * 0.75 + w.xy * M * 0.5, 0.5 + (big.z - 0.5) * 0.75 + (w.z - 0.5) * 0.5), thin_); lost = mix(lost, lost * 0.56 + lostS * 0.25, thin_); } }
  /* a breath of wind crosses still water in patches; running water is rough by its speed, its stones and its steps */
  float still = 1.0 - smoothstep(0.15, 0.5, cur.y), puff = smoothstep(0.50, 0.78, g_noise(xz * 0.35 - vec2(uTime * 0.21, uTime * 0.09)));
  float aBig = (0.010 + 0.020 * puff * still + 0.115 * cur.w * (0.35 + 0.65 * smoothstep(0.02, 0.18, depth))) * K_waterRipple, aFine = (0.004 + 0.016 * puff * still + 0.15 * cur.w * cur.w + 0.05 * smoothstep(0.25, 0.8, cur.y)) * K_waterRipple;
  calm = big.xy * aBig; sigma = sqrt(0.5 * lost * aBig * aBig + 0.5 * lostF * aFine * aFine + 1e-6); return vec3(calm + fine.xy * aFine, big.z * 0.6 + fine.z * 0.4);
}
/* WAVES THAT TRAVEL (K_waterTrue; after ripples.wgsl of iso-rpg-engine). No picture of water: fourteen single waves, two thumbs to a pace and a half long, each running as fast as real water lets that length go, long ones by their weight and
   the smallest by the skin of the water: w = sqrt(g k + 0.000073 k3). Their fronts are bent, so they never stand in a lattice. Over it all the stream carries them, in the same two turns as the picture: were they simply laid on
   the moving water, places of different speed would wind them up for ever. A wave too fine for a point of the picture is not drawn, and what it would have tilted goes into lost: the sparkle and the mirror grow broader by it.
   slope, the second slopes (xx, zz, xz), what is lost, how high */
struct Swell { vec2 slope; vec3 bend; float lost, high; };
const vec4 WAVE_[14] = vec4[14](${WAVES});      /* the way it runs times k (x, z), how fast (radians a second), where it begins */
void waves_(vec2 p, vec2 shift, float w, vec2 amp, vec2 gx, vec2 gy, inout Swell s, inout float lost){
  vec2 q = p + 0.22 * sin(p.yx * vec2(0.9, 1.1) + 1.3 * sin(p * 0.5)) + 0.035 * sin(p.yx * vec2(5.3, 6.1) + 0.9 * sin(p * 3.1)) + shift;
  for (int i = 0; i < 14; i++) { vec2 k = WAVE_[i].xy; float ph = dot(k, q) - WAVE_[i].z * uTime + WAVE_[i].w, seen = 1.0 - smoothstep(0.8, 2.4, max(abs(dot(k, gx)), abs(dot(k, gy)))), a = i < 6 ? amp.x : amp.y, l = length(k), c = cos(ph), n = sin(ph); vec2 d = k / l;
    s.slope += d * (c * a * seen * w); s.bend -= vec3(d * d, d.x * d.y) * (n * l * a * seen * w); s.high += n * a / l * seen * w; lost += 0.5 * a * a * (1.0 - seen * seen) * w; }
}
Swell swell(vec2 xz, vec2 way, vec4 cur, float depth, vec2 gx, vec2 gy){
  Swell s; s.slope = vec2(0.0); s.bend = vec3(0.0); s.lost = s.high = 0.0; vec2 leg, vel = (way + vec2(-way.y, way.x) * cur.x) * cur.y; vec4 tu = turns(xz, 0.55, leg);
  /* a gust crosses still water in patches that wander with the wind; running water is rough by its speed, its stones and its steps. The same shares as for the picture of waves, so the two can be compared */
  vec2 drift = xz - vec2(0.42, 0.18) * uTime; float still = 1.0 - smoothstep(0.15, 0.5, cur.y), gust = 0.5 + 0.5 * sin(drift.x * 0.23 + 1.7 * sin(drift.y * 0.13)) * sin(drift.y * 0.19 + 1.3 * sin(drift.x * 0.11)); gust *= gust;
  vec2 amp = vec2(0.010 + 0.024 * gust * still + 0.115 * cur.w * (0.35 + 0.65 * smoothstep(0.02, 0.18, depth)), 0.004 + 0.020 * gust * still + 0.15 * cur.w * cur.w + 0.05 * smoothstep(0.25, 0.8, cur.y)) * K_waterRipple * vec2(${(0.64 * Math.sqrt(2 / 6)).toFixed(4)}, ${(0.64 * Math.sqrt(2 / 8)).toFixed(4)});
  waves_(xz - vel * tu.y * 1.82, vec2(leg.y, leg.y * 1.3) * 3.1 + 5.0, (1.0 - tu.z) * tu.w, amp, gx, gy, s, s.lost); waves_(xz - vel * tu.x * 1.82, vec2(leg.x, leg.x * 1.7) * 2.7, tu.z * tu.w, amp, gx, gy, s, s.lost);
  return s;
}
/* how much of what is tilted within this point happens to throw the sun at the eye: the waves too fine to see, and the bend of those one does see */
float slopes_(Swell s, vec2 gx, vec2 gy){ vec2 a = vec2(s.bend.x * gx.x + s.bend.z * gx.y, s.bend.z * gx.x + s.bend.y * gx.y), b = vec2(s.bend.x * gy.x + s.bend.z * gy.y, s.bend.z * gy.x + s.bend.y * gy.y); return s.lost + 0.0833 * (dot(a, a) + dot(b, b)); }
float glitter(vec3 V, vec3 L, vec2 slope, float var){ vec3 h = normalize(V + L); vec2 miss = -h.xz / max(h.y, 0.05) - slope; float up = h.y * h.y, g = 1.0 - clamp(dot(V, h), 0.0, 1.0); return exp(-min(dot(miss, miss) / var, 40.0)) / (3.14159 * var * up * up) * (0.02 + 0.98 * g * g * g * g * g) / (4.0 * max(V.y, 0.10)); }
/* ripples are lenses: the bed is as bright as they press the sun together over it. Asked on the skin where the ray came in, not over the stone it lies on */
float lens(vec2 bed, float deep, vec2 way, vec4 cur, vec2 gx, vec2 gy){
  vec2 in_ = uSunDir.xz / 1.333, up = bed + in_ / sqrt(1.0 - dot(in_, in_)) * deep; float reach = min(deep, 1.5) * 0.25 * K_waterLens; Swell s = swell(up, way, cur, deep, gx, gy);
  vec2 q = 1.0 + s.bend.xy * reach; float c = s.bend.z * reach, d = abs(q.x * q.y - c * c); return min(1.0 / max(d, 0.16), 3.2);
}
/* What stands round the water, where the picture does not show it. Low rays meet the bank; higher ones the crowns, if there are any that way (the map of leaves, 06a), with ragged
   holes of sky between them that stay where they are overhead: so the mirror in a wood is dark green with light patches, and in the open it is the sky */
vec3 aroundWater(vec3 P, vec3 R, float sigma){
  vec3 at = P + vec3(0.0, 0.45, 0.0), about = vec3(dot(sk_skylight(at, normalize(R + vec3(0.0, 0.3, 0.0))), LUM_)), D = normalize(vec3(R.x, max(R.y, 0.05), R.z));
  vec3 sky = textureLod(uSkyCube, D, clamp(1.0 + log2(1.0 + sigma * 60.0), 0.0, 5.0)).rgb; vec3 leaves = about * vec3(0.24, 0.33, 0.14);
  vec2 l = sk_leaves(P, normalize(vec3(D.x, max(D.y, 0.16), D.z))), q = P.xz + D.xz * (11.0 / max(D.y, 0.14)); float n = g_noise(q * 0.31 + 3.0) * 0.46 + g_noise(q * 0.93 + 17.0) * 0.32 + g_noise(q * 2.7 + 29.0) * 0.22;
  float shut = smoothstep(0.04, 0.5, l.x), hole = smoothstep(0.46, 0.74, n + 0.22 * exp(-l.x * 0.8) - 0.04);
  sky = mix(dot(sky, LUM_) * vec3(0.94, 1.0, 1.08), sky, mix(0.80, 0.50, shut));      /* a chink between crowns is as pale as the sky one sees through it; over open water lies the blue */
  leaves *= 0.55 + 0.9 * n; vec3 c = mix(sky, mix(leaves, min(sky, about * 2.6), hole * 0.7), shut);
  vec3 bank = about * vec3(0.13, 0.165, 0.07) * (0.5 + n); return mix(bank, c, smoothstep(0.04, 0.26, R.y + (n - 0.5) * 0.16));
}`;

  /* The march, with half the points each way: what this water would give back if it lay still. The fourth number says that there is water here (0 none) and how far away
     the thing seen in it is against how far the water is (1/4 at hand, 1 far off): the ripples move an image by that */
  const MIRROR = (G, streams) => `${COMMON(G, streams)}
void main(){
  gX = dFdx(vPos.xz); gY = dFdy(vPos.xz); vec2 uv = gl_FragCoord.xy * 2.0 / uViewport; float own = viewZ(gl_FragCoord.z), front = 0.0;
  for (int i = 0; i < 4; i++) front = max(front, viewZ(texelFetch(uDepth, min(ivec2(gl_FragCoord.xy) * 2 + ivec2(i & 1, i >> 1), ivec2(uViewport) - 1), 0).r));
  if (front < own - 0.02 - own * 0.004) discard;      /* hidden at all four points */
  vec3 V = uCamPos - vPos; float dist = length(V); V /= dist; vec2 tilt; float depth = vPos.y - g_height(vPos.xz, tilt); if (depth < -0.05) discard;
  vec2 way = normalize(vFlow.xy + vec2(1e-4)); vec3 N = normalize(vec3(-way.x * vLean * 0.7, 1.0, -way.y * vLean * 0.7)), R = reflect(-V, N); R.y = max(R.y, 0.0) + 0.012; R = normalize(R);
  vec3 around_ = aroundWater(vPos, R, 0.02), got = around_; float around0 = 9.0 / (9.0 + dist * max(R.y, 0.2)), far_ = around0, step_ = 0.085 + dist * 0.008; vec3 p = vPos + R * step_ * 0.6;
  for (int i = 0; i < 24; i++) {
    vec3 before = p; p += R * step_; step_ *= 1.27; vec4 c = uViewProj * vec4(p, 1.0); if (c.w <= 0.1) break; vec2 at = c.xy / c.w * 0.5 + 0.5; if (at.x < 0.001 || at.x > 0.999 || at.y < 0.001 || at.y > 0.999) break;
    float z = viewZ(textureLod(uDepth, at, 0.0).r);
    if (z < 3800.0 && c.w > z + 0.02 && c.w - z < 0.5 + step_ * 1.5) {
      vec3 low = before, high = p; for (int k = 0; k < 4; k++) { vec3 mid = (low + high) * 0.5; vec4 m = uViewProj * vec4(mid, 1.0); if (m.w > viewZ(textureLod(uDepth, m.xy / m.w * 0.5 + 0.5, 0.0).r) + 0.02) high = mid; else low = mid; }
      vec4 h = uViewProj * vec4(high, 1.0); at = h.xy / h.w * 0.5 + 0.5; vec2 e = min(at, 1.0 - at); float sure = smoothstep(0.0, 0.06, min(e.x, e.y)) * K_waterSeen, t = length(high - vPos);
      got = mix(around_, min(textureLod(uColor, at, 0.0).rgb, vec3(8.0)), sure); far_ = mix(around0, t / (t + dist), sure); break;
    }
  }
  float w = 0.25 + 0.75 * min(far_, 1.0); outColor = vec4(got * w, w);
}`;

  const fragment = (G, streams) => `${COMMON(G, streams)}
uniform sampler2D uMirror; uniform float uMirrorOn;
void main(){
  gX = dFdx(vPos.xz); gY = dFdy(vPos.xz); vec2 tilt; float bed = g_height(vPos.xz, tilt), depth = vPos.y - bed; if (depth < -0.012) discard;
  vec3 toEye = uCamPos - vPos; float dist = length(toEye); vec3 V = toEye / dist;
  vec4 cur = currentAt(); vec2 way = normalize(vFlow.xy + vec2(1e-4)), calm; float sigma, glint_ = 1e-4; vec3 rip; if (K_waterTrue > 0.5) { Swell w_ = swell(vPos.xz, way, cur, depth, gX, gY); glint_ = slopes_(w_, gX, gY) + 0.00018; sigma = sqrt(0.5 * w_.lost + 1e-6); calm = w_.slope; rip = vec3(w_.slope, clamp(0.5 + w_.high * 9.0, 0.0, 1.0)); } else rip = ripples(vPos.xz, way, cur, depth, calm, sigma);
  vec2 uv = gl_FragCoord.xy / uViewport; float d0 = textureLod(uDepth, uv, 0.0).r; vec3 Q0 = worldAt(uv, d0); float own = viewZ(gl_FragCoord.z);
  /* a stone, a root or a post in the way of the current: a rim of small standing waves, steeper the nearer */
  float under0 = d0 < 0.99999 && textureLod(uColor, uv, 0.0).a < 1.5 ? vPos.y - Q0.y : 9.0, rim = (1.0 - smoothstep(0.01, 0.10, under0)) * smoothstep(0.06, 0.15, depth) * smoothstep(0.12, 0.6, cur.y);
  vec2 nr = rip.xy * (1.0 + 0.9 * rim); vec3 N0 = normalize(vec3(-way.x * vLean * 0.7, 1.0, -way.y * vLean * 0.7)), N = normalize(vec3(-nr.x - way.x * vLean * 0.7, 1.0, -nr.y - way.y * vLean * 0.7));
  mat3 eye = mat3(uView_); vec2 all_ = (eye * vec3(N.x, 0.0, N.z)).xy;

  /* the bed, bent by the ripples */
  vec2 bent = uv + all_ * uLens_ * clamp(depth * 2.5, 0.0, 0.5) * 0.30 / max(dist, 1.2); float db = textureLod(uDepth, bent, 0.0).r; vec3 Q = worldAt(bent, db);
  if (Q.y > vPos.y + 0.008 || viewZ(db) < own) { bent = mix(uv, bent, 0.4); db = textureLod(uDepth, bent, 0.0).r; Q = worldAt(bent, db); if (Q.y > vPos.y + 0.008 || viewZ(db) < own) { bent = uv; db = d0; Q = Q0; } }
  /* the picture below is this one frame, with all its grain, and nothing gathers it over time as it does on dry land: four looks round the point do it here */
  vec2 px_ = 0.9 / uViewport; vec3 under = 0.25 * (textureLod(uColor, bent + px_ * vec2(1.0, 0.45), 0.0).rgb + textureLod(uColor, bent + px_ * vec2(-0.45, 1.0), 0.0).rgb + textureLod(uColor, bent - px_ * vec2(1.0, 0.45), 0.0).rgb + textureLod(uColor, bent - px_ * vec2(-0.45, 1.0), 0.0).rgb), sun_ = sk_sunlight(vPos + vec3(0.0, 0.07, 0.0)), sky = sk_skylight(vPos + vec3(0.0, 0.4, 0.0), vec3(0.0, 1.0, 0.0)); float sunny = sk_sunSeen, thick = clamp(length(Q - vPos), 0.0, 6.0), low = clamp(vPos.y - Q.y, 0.0, 3.0);
  /* the skin of a stream is never still enough to let a fleck of sun down whole: on its way to the bed every ripple bends it another way, and what was cut out sharp by the leaves arrives soft, the softer the deeper */
  { float soft_ = smoothstep(0.08, 0.45, low); if (soft_ > 0.0) { vec2 r_ = uLens_ * (0.016 + 0.075 * soft_) / max(dist, 1.0); vec3 wide_ = vec3(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982 + rip.z * 3.0; wide_ += textureLod(uColor, bent + vec2(cos(a), sin(a)) * r_ * (i % 2 == 0 ? 1.0 : 0.55), 0.0).rgb; } under = mix(under, wide_ * 0.125, 0.80 * soft_); } }
  /* What lights the water itself goes from speck to speck in it: no leaf draws its edge there. Asked once and sharp, the shadow map laid flat pale tiles with a stepped rim on the stream; eight looks in a ring two hands wide, bent by the ripples, are a soft glow */
  vec3 sunWide_ = sk_sunlightWide(vPos + vec3(N.x * 0.4, -0.04, N.z * 0.4), 0.36, rip.z * 2.5); float sunnyWide_ = sk_sunSeen;
  /* the net of light on a sunlit bed: where two sets of ripples bring the sun together */
  if (K_waterTrue > 0.5) { if (K_waterLens > 0.0 && sunny > 0.02) { sunny = mix(sunny, sunnyWide_, 0.75); under *= 1.0 + sunny * 0.8 * smoothstep(0.015, 0.10, low) * exp(-low * 1.2) * (lens(Q.xz, low, way, cur, gX * 1.5, gY * 1.5) - 1.0); } }
  else if (K_waterNet > 0.0 && sunny > 0.02) { vec2 q = Q.xz + uSunDir.xz * low * 0.75, d1 = gX, d2 = gY; sunny = mix(sunny, sunnyWide_, 0.75); float T = uTime * 0.11, a = textureGrad(uWave, q * 0.62 + vec2(T, -T * 0.7), d1 * 0.62, d2 * 0.62).z, b = textureGrad(uWave, q.yx * 0.71 + vec2(-T * 0.8, T * 0.6) + 0.31, d1.yx * 0.71, d2.yx * 0.71).z, n = 1.0 - abs(a + b - 1.0) * 3.2;
    under *= 1.0 + K_waterNet * sunny * smoothstep(0.015, 0.10, low) * exp(-low * 1.6) * (n > 0.0 ? n * n * n * 1.9 - 0.30 : -0.30); }
  /* clear water with a little peat in it: takes blue first, then red */
  vec3 through = exp(-vec3(0.86, 0.90, 1.50) * thick * 2.1 * K_waterPeat), body = vec3(0.020, 0.024, 0.010) * (sky * 1.2 + sunWide_ * max(uSunDir.y, 0.0) * 0.3);
  under = under * through + body * (1.0 - through);

  /* The mirror. A ripple sends the look another way than a still sheet would: turned back over the still sheet, that way says where in the march's picture the same thing is
     to be found. Far things wander much, a stone's image hardly leaves its foot. Read through the smaller pictures by how far two neighbours part, so an image that a wave draws
     together is the mean of itself, not a row of teeth. Of a rough sheet one sees the slopes that face one: they send the look higher up */
  vec3 R1 = reflect(-V, N), mirror = vec3(0.0); R1.y = max(R1.y, 0.0) + 0.012 + sigma * 0.8; R1 = normalize(R1); float miss = 1.0;
  if (uMirrorOn > 0.5) {
    float far_ = clamp((textureLod(uMirror, uv, 2.0).a - 0.25) / 0.75, 0.0, 0.95); vec4 clip = uViewProj * vec4(vPos + reflect(R1, N0) * dist * far_ / (1.0 - far_), 1.0); vec2 at = clip.w > 0.1 ? clamp(clip.xy / clip.w * 0.5 + 0.5, 0.0, 1.0) : uv;
    vec2 ax_ = dFdx(at) * 2.2, ay_ = dFdy(at) * 2.2; ax_ *= min(1.0, 0.012 / max(length(ax_), 1e-6)); ay_ *= min(1.0, 0.012 / max(length(ay_), 1e-6));      /* along a fold of the ripples two neighbours look at places far apart: read as wide as that the whole picture came back as one mean, half of it empty, and the fold was drawn as a line of white dots */
    vec4 m = textureGrad(uMirror, at, ax_, ay_); miss = 1.0 - smoothstep(0.03, 0.22, min(m.a, textureLod(uMirror, at, 2.5).a)); mirror = m.rgb / max(m.a, 1e-3);
  }
  if (miss > 0.002) mirror = mix(mirror, aroundWater(vPos, R1, sigma), miss);      /* beside the water there is nothing to look into */
  /* how much it gives back: little from above, nearly all aslant; a rough sheet never quite all, and no slope one sees is turned quite away */
  float NoV = clamp(max(dot(N, V), dot(N0, V) * 0.45 + sigma * 0.4), 0.0, 1.0), g_ = 1.0 - NoV, F = 0.02 + 0.98 * g_ * g_ * g_ * g_ * g_ / (1.0 + 5.0 * sigma);
  vec3 col = mix(under, mirror, clamp(F, 0.0, 1.0));
  if (K_waterTrue > 0.5) col += sun_ * min(glitter(V, uSunDir, nr + way * vLean * 0.7, glint_) * K_waterSpark, 4.0);
  else { vec3 H = normalize(V + uSunDir); float a2_ = 0.00035 + 2.0 * sigma * sigma, c = max(dot(N, H), 0.0), e = c * c * (a2_ - 1.0) + 1.0; col += sun_ * min(0.25 * F * a2_ / (3.14159 * e * e) / max(NoV, 0.12), 3.0); }

  /* Foam: born where water falls over a sill or runs up against a stone, carried off by the current and gone within a few steps (bakeCurrent says how much there is, and it lies behind
     a stone and never round it); here it is torn into flecks and threads that ride along. Laid out by metres along and across the stream (vRun), not by place in the world: there a bend of
     the stream would draw the same picture out into scratches. Nowhere a curtain of even lines, and where the water meets a stone only here and there a torn bit of edge */
  float bubble = 1.0, foam = 0.0, froth = clamp(cur.z, 0.0, 1.0);
  if (under0 < 0.03) froth += (1.0 - smoothstep(0.003, 0.028, under0)) * smoothstep(0.05, 0.14, depth) * smoothstep(0.10, 0.45, cur.z) * smoothstep(0.50, 0.72, g_noise(vPos.xz * 7.0 - way * uTime * cur.y * 2.0)) * 0.4;
  froth *= K_waterFoam;
  vec2 run1_ = dFdx(vRun.xy), run2_ = dFdy(vRun.xy);
  if (froth > 0.02) {
    vec2 leg, vel = vec2(1.0, cur.x) * cur.y, d1 = run1_, d2 = run2_; vec4 tu = turns(vPos.xz + 40.0, 0.9, leg); float pour = clamp(abs(vLean) * 2.2, 0.0, 1.0), wob = (g_noise(vPos.xz * 2.3) - 0.5) * 0.22; const vec2 S1 = vec2(0.39, 0.78), S2 = vec2(0.22, 1.55);
    vec2 q0 = vRun.xy - vel * tu.x * 1.11, q1 = vRun.xy - vel * tu.y * 1.11, a0 = q0 * S1 + leg.x * 0.31 + wob, a1 = q1 * S1 + leg.y * 0.47 + 0.5 + wob, g1 = d1 * S1, g2 = d2 * S1;
    float n0 = textureGrad(uWave, a0, g1, g2).z * 0.58 + textureGrad(uWave, a0 * 2.7 + 0.2, g1 * 2.7, g2 * 2.7).z * 0.42, n1 = textureGrad(uWave, a1, g1, g2).z * 0.58 + textureGrad(uWave, a1 * 2.7 + 0.2, g1 * 2.7, g2 * 2.7).z * 0.42;
    if (pour > 0.02) { n0 = mix(n0, textureGrad(uWave, q0 * S2 + leg.x * 0.31 + wob, d1 * S2, d2 * S2).z, pour * 0.8); n1 = mix(n1, textureGrad(uWave, q1 * S2 + leg.y * 0.47 + wob, d1 * S2, d2 * S2).z, pour * 0.8); }
    float n = 0.5 + (mix(n1, n0, tu.z) - 0.5) * tu.w + (g_noise(vPos.xz * 21.0) - 0.5) * 0.08;
    /* bubbles: dense in the heart of a fleck, single ones at its rim. Falling water keeps dark strands between the white ones */
    float far_ = smoothstep(0.02, 0.09, length(d1) + length(d2)), seed = (mix(textureGrad(uWave, a1 * 8.3 + 0.4, g1 * 8.3, g2 * 8.3).z, textureGrad(uWave, a0 * 8.3 + 0.4, g1 * 8.3, g2 * 8.3).z, tu.z) - 0.5) * tu.w * 1.6 * (1.0 - far_), lo = mix(mix(0.86, 0.50, froth), 0.52, pour), body_ = smoothstep(lo, lo + 0.42, n + seed * 0.46);      /* a brook makes a thin froth one sees the water through, not white ribbons */
    foam = mix(body_, froth * froth * 0.45, far_ * (1.0 - 0.75 * pour)) * smoothstep(0.08, 0.34, froth) * mix(0.30, 0.66, froth * froth); bubble = clamp(0.62 + 0.5 * body_ + seed * 0.7, 0.3, 1.1);
  }
  if (foam > 0.0) { vec3 lit = mix(vec3(dot(sky, LUM_)) * vec3(0.98, 1.0, 0.96), sky, 0.25) + sun_ * max(uSunDir.y, 0.0) * 0.26; col = mix(col, lit * 0.72 * bubble, foam * 0.84); }

  /* the edge fades into the wet shore */
  float alpha = smoothstep(-0.006, 0.026, depth + (g_noise(vPos.xz * 11.0) - 0.5) * 0.018); if (under0 < 0.03) alpha *= smoothstep(-0.004, 0.022, under0);
  outColor = vec4(sk_airBefore(col, vPos) * alpha, alpha);
}`;

  /* Stones, roots and earth at the water: what the splashes reach and what has drawn water up. Wet, a rough thing lets light in and keeps it: darker, stronger in colour, and smooth
     enough to mirror the sky. Laid over what is painted, as far as it stands a hand over the stream; leaves and grass shed water and stay as they are */
  const WET = (G, streams) => `${COMMON(G, streams)}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport; float d = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r; vec4 was = texelFetch(uColor, ivec2(gl_FragCoord.xy), 0);
  vec3 P = worldAt(uv, d), Ng = cross(dFdx(P), dFdy(P)); if (was.a > 1.5 || d >= 0.99999) discard; vec3 toEye = uCamPos - P; float dist = length(toEye); if (dist > 70.0) discard;
  float h = P.y - (vPos.y - 0.36); if (h > 0.34 || h < -0.06) discard;
  vec4 cur = currentAt(); float n = g_noise(P.xz * 5.3 + P.y * 7.0) * 0.6 + g_noise(P.zx * 17.0 + P.y * 23.0) * 0.4, top = 0.05 + 0.11 * n + 0.13 * max(cur.w, cur.z) * n, k = (1.0 - smoothstep(top * 0.45, top, h)) * K_shoreWet * (1.0 - smoothstep(45.0, 70.0, dist)); if (k <= 0.004) discard;
  vec3 V = toEye / dist; Ng = dot(Ng, Ng) > 0.0 ? normalize(Ng) : vec3(0.0, 1.0, 0.0); if (dot(Ng, V) < 0.0) Ng = -Ng; Ng = normalize(Ng + vec3(n - 0.5, 0.2, 0.5 - n) * 0.5);
  float l = max(dot(was.rgb, LUM_), 1e-5); vec3 hue = was.rgb / l, c = l * 0.46 * pow(max(hue, 0.0), vec3(1.30)); vec3 R = reflect(-V, Ng); float rim = 1.0 - clamp(dot(Ng, V), 0.0, 1.0); rim *= rim; rim *= rim;
  vec3 at = P + vec3(0.0, 0.4, 0.0), about = sk_skylight(at, R); about = mix(dot(about, LUM_) * vec3(0.96, 1.0, 1.02), about, 0.30); c += about * vec3(0.95, 1.0, 0.92) * (0.02 + 0.20 * rim) * smoothstep(-0.2, 0.5, R.y);
  outColor = vec4(c * k, k);
}`;

  /* One sheet of crossing waves that meets itself at every side. Forty of them, long ones strong and short ones weak, as on water under a light wind */
  const waves = () => {
    const N = 256, r = SK.rng(2207), sx = new Float32Array(N * N), sy = new Float32Array(N * N), hh = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
    for (let w = 0; w < 44; w++) { let a, b, m; do { const l = 1.5 * Math.pow(11, r()), t = r() * 6.2832; a = Math.round(Math.cos(t) * l); b = Math.round(Math.sin(t) * l); m = Math.hypot(a, b); } while (m < 1);
      const p = r() * 6.2832, A = Math.pow(m, -1.35), sharp = 0.45, kx = (2 * Math.PI * a) / N, ky = (2 * Math.PI * b) / N, cx = new Float32Array(N), cy = new Float32Array(N); for (let i = 0; i < N; i++) { cx[i] = kx * i; cy[i] = ky * i + p; }
      for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const q = cx[i] + cy[j], s = Math.sin(q), c = Math.cos(q); hh[k] += A * (s - sharp * 0.5 * (1 - 2 * s * s)); const g = A * (c + sharp * 2 * s * c); sx[k] += g * a; sy[k] += g * b; } }
    let v = 0, h = 0; for (let k = 0; k < N * N; k++) { v += sx[k] * sx[k] + sy[k] * sy[k]; h += hh[k] * hh[k]; } const ks = 1 / Math.sqrt(v / (N * N)) / Math.SQRT2 * 0.9, kh = 0.19 / Math.sqrt(h / (N * N)), B = (x) => SK.clamp(Math.round(x * 255), 0, 255);
    for (let k = 0; k < N * N; k++) { const a = sx[k] * ks, b = sy[k] * ks; out[k * 4] = B(a / 3.2 + 0.5); out[k * 4 + 1] = B(b / 3.2 + 0.5); out[k * 4 + 2] = B(hh[k] * kh + 0.5); out[k * 4 + 3] = B((a * a + b * b) / 2.56); }
    return { N, data: out };
  };

  /* The current round the stones, once for good. Every place asks how high stone or ground stands there; the stream slides along what rises out of it, runs faster where it is pinched,
     slack behind a stone, and foam starts where it falls or strikes and goes down with it, thinner and wider with every step */
  const bakeCurrent = (line, n, level, half) => {
    const { NX, NV, ds } = AT, land = SK.land, { clamp, smooth, mix } = SK; let a = 1e9, b = -1e9; line.pts.forEach((p, i) => { if (Math.max(Math.abs(p[0]), Math.abs(p[1])) < 500) { a = Math.min(a, line.len[i]); b = Math.max(b, line.len[i]); } }); if (b - a < 20) return null;
    const sheets = Math.ceil((b - a) / ds / (NX - 2)), M = sheets * (NX - 2) + 2, S = new Float32Array(M * NV), U = new Float32Array(M * NV), st = new Array(M), hw = new Float32Array(M);
    for (let i = 0; i < M; i++) { const s = a + i * ds, q = SK.lineAt(line, Math.min(s, line.len[line.len.length - 1] - 0.01)), y = level(s), H = half(s); hw[i] = H; const in_ = s <= b, T = st[i] = [];
      for (let j = 0; j < NV; j++) { const v = (j + 0.5) / NV * 2 - 1, o = v * H; T[j] = stepAt(s, n, v); const yy = y + T[j].lift, x = q.x - q.tz * o, z = q.z + q.tx * o, top = in_ ? Math.max(SK.rockTop(x, z), SK.GROUND.height(x, z)) - yy : -1; S[i * NV + j] = smooth(-0.09, 0.02, top); U[i * NV + j] = smooth(-0.26, -0.04, top); } }
    const blur = (F, n_) => { let P = F; for (let t = 0; t < n_; t++) { const Q = new Float32Array(P.length); for (let i = 0; i < M; i++) for (let j = 0; j < NV; j++) { const k = i * NV + j, l = j ? k - 1 : k, r = j < NV - 1 ? k + 1 : k, u = i ? k - NV : k, d = i < M - 1 ? k + NV : k; Q[k] = P[k] * 0.36 + (P[l] + P[r]) * 0.16 + (P[u] + P[d]) * 0.16; } P = Q; } return P; };
    const R = blur(S, 4), out = new Uint8Array(sheets * NX * NV * 4), C = new Float32Array(M * NV * 4), F = new Float32Array(NV), G = new Float32Array(NV); let wild = new Float32Array(NV);
    for (let i = 0; i < M; i++) {
      let open = 0; for (let j = 0; j < NV; j++) open += 1 - S[i * NV + j]; const dj = 2 * hw[i] / NV, want = NV * 0.62, race = clamp(Math.pow(want / Math.max(open, 3), 0.8), 0.75, 2.1), sp = new Float32Array(NV), la = new Float32Array(NV), src = new Float32Array(NV), s = a + i * ds;
      for (let j = 0; j < NV; j++) { const k = i * NV + j, T = st[i][j], gs = (R[Math.min(i + 2, M - 1) * NV + j] - R[Math.max(i - 2, 0) * NV + j]) / (4 * ds), gt = (R[i * NV + Math.min(j + 1, NV - 1)] - R[i * NV + Math.max(j - 1, 0)]) / (2 * dj), g = Math.hypot(gs, gt); let vs = 1, vt = 0;
        if (g > 1e-4) { const ns = gs / g, nt = gt / g, by = smooth(0.08, 0.9, g) * (ns > 0 ? 1 : 0.55); vs -= ns * ns * by; vt -= nt * ns * by; } const lee = gs < 0 ? smooth(0.1, 0.9, -gs) : 0; vs = Math.max(vs, 0.08);
        la[j] = clamp(vt / vs, -1, 1); sp[j] = clamp(Math.hypot(vs, vt) * race * (1 - 0.65 * lee) * (1 - 0.8 * S[k]), 0, 2);
        const strike = smooth(0.15, 0.8, gs) * smooth(0.12, 0.4, R[k]) * (1 - S[k] * 0.5), flank = smooth(0.25, 1.0, Math.abs(gt)) * smooth(0.1, 0.4, R[k]) * 0.5, riff = U[k] * (1 - S[k]) * 0.30 * smooth(0.7, 1.3, race), tear = 0.35 + 0.65 * SK.noise2(s * 0.8, j * dj * 2.6 + 9, 73 + n), spill = T.sill * smooth(0.30, 0.62, SK.noise2(Math.floor(s / 6.4 + 0.35 * Math.sin(s * 0.21)) * 7.3, j * dj * 1.9, 79 + n) + 0.12);
        src[j] = clamp(Math.max(strike, flank, riff) * (n ? 1 : 0.6) * tear * race * 0.75 + spill * (0.55 + 0.45 * tear), 0, 1); }
      const keep = Math.exp(-ds / (n ? 1.15 : 2.2)), rough = Math.exp(-ds / (n ? 1.9 : 3.5)), G2 = new Float32Array(NV);
      for (let j = 0; j < NV; j++) { const from = clamp(j - la[j] * ds / dj, 0, NV - 1), e = Math.floor(from), f = from - e, at = (Q) => Q[e] * (1 - f) + Q[Math.min(e + 1, NV - 1)] * f; G[j] = Math.max(src[j], at(F) * keep); G2[j] = Math.max(clamp(src[j] * 1.1 + (n ? 0.34 : 0.22) * Math.min(sp[j], 1.5) * (1 - 0.4 * st[i][j].pour) + 0.35 * st[i][j].sill, 0, 1), at(wild) * rough); }
      for (let j = 0; j < NV; j++) { const l = G[Math.max(0, j - 1)], r = G[Math.min(NV - 1, j + 1)]; F[j] = G[j] * 0.8 + (l + r) * 0.1; wild[j] = G2[j] * 0.8 + (G2[Math.max(0, j - 1)] + G2[Math.min(NV - 1, j + 1)]) * 0.1; const k = (i * NV + j) * 4; C[k] = la[j] * 0.5 + 0.5; C[k + 1] = sp[j] * 0.5; C[k + 2] = F[j]; C[k + 3] = wild[j]; }
    }
    for (let q = 0; q < sheets; q++) for (let j = 0; j < NV; j++) for (let i = 0; i < NX; i++) { const k = ((q * NV + j) * NX + i) * 4, o = (Math.min(q * (NX - 2) + i, M - 1) * NV + j) * 4; for (let c = 0; c < 4; c++) out[k + c] = clamp(Math.round(C[o + c] * 255), 0, 255); }
    return { s0: a, sheets, data: out };
  };

  SK.module({
    name: 'water', label: 'the river and the pond', order: 22,
    build({ gl, engine }) {
      const G = SK.GROUND, land = SK.land, L = SK.LAYOUT, lines = L.waterLines, desk = (k) => SK.LIGHT.values[SK.LIGHT.names.indexOf(k)];
      const program = new SK.Program(gl, VS, fragment(G, lines.length), 'water'), march = new SK.Program(gl, VS, MIRROR(G, lines.length), 'water-mirror'), wet = new SK.Program(gl, VS, WET(G, lines.length), 'water-shore');
      const V = [], I = [], W = 12;
      const push = (...a) => { V.push(...a); return V.length / W - 1; };
      const halfOf = (s, line) => land.riverWidth(s, line) / 2 + (line.n ? 0.9 : 2.2);
      for (const line of lines) {
      const P = line.pts, across = 10, weirAt = line.n ? -1e4 : L.river.weirAt; let a = 0, before = null;
      for (let i = 0; i + 1 < P.length; i++) {
        const A = P[i], B = P[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const prev = P[Math.max(0, i - 1)], next = P[Math.min(P.length - 1, i + 2)];
        const mid = (A[0] + B[0]) / 2, midz = (A[1] + B[1]) / 2, near = Math.abs(a + len / 2 - weirAt) < 12, n = near ? 12 : line.n && Math.max(Math.abs(A[0] + 130), Math.abs(A[1] + 272)) < 225 ? 14 : 2;
        for (let k = 0; k < n; k++) {
          const t = k / n, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t, s = a + len * t;
          const d0 = [A[0] - prev[0] || B[0] - A[0], A[1] - prev[1] || B[1] - A[1]], d1 = [next[0] - B[0] || B[0] - A[0], next[1] - B[1] || B[1] - A[1]];
          let dx = SK.mix((d0[0] + B[0] - A[0]) / 2, (d1[0] + B[0] - A[0]) / 2, t), dz = SK.mix((d0[1] + B[1] - A[1]) / 2, (d1[1] + B[1] - A[1]) / 2, t); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const half = halfOf(s, line), y = land.riverLevel(s, line), fall = Math.exp(-Math.pow((s - weirAt - 1.6) / 2.6, 2)), row = [], slope = (near ? (land.riverLevel(s + 0.1, line) - land.riverLevel(s - 0.1, line)) / 0.2 : 0);
          for (let c = 0; c <= across; c++) {
            const v = (c / across) * 2 - 1, side = Math.abs(v), T = stepAt(s, n === 14 ? line.n : 0, v), lean = T.lean + slope;
            const slow = s < weirAt ? SK.mix(0.75, 0.22, SK.smooth(weirAt - 70, weirAt - 12, s)) : 0.95;
            row.push(push(x - dz * v * half, y + T.lift, z + dx * v * half, dx, dz, (slow + fall * 1.2 + T.sill * 0.7) * (1 - 0.6 * side * side), Math.max(fall * 0.95, 0.5 * Math.exp(-Math.pow((s - weirAt - 6) / 4.5, 2))), s, v * half, v, line.n, lean));
          }
          if (before) for (let c = 0; c < across; c++) I.push(before[c], row[c], before[c + 1], before[c + 1], row[c], row[c + 1]);
          before = row;
        }
        a += len;
      }
      }
      /* the river in reaches: only those in view are drawn */
      const reaches = []; for (let from = 0; from < I.length; from += 900) { const n = Math.min(900, I.length - from), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; for (let i = from; i < from + n; i++) for (let a = 0; a < 3; a++) { const v = V[I[i] * W + a]; min[a] = Math.min(min[a], v - (a === 1 ? 0.2 : 0.8)); max[a] = Math.max(max[a], v + (a === 1 ? 0.5 : 0.8)); } reaches.push({ from, n, min, max }); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      SK.glx.buffer(gl, new Float32Array(V));
      [[0, 3, 0], [1, 4, 12], [2, 4, 28], [3, 1, 44]].forEach(([at, size, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, W * 4, off); });
      SK.glx.buffer(gl, new Uint32Array(I), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE15); const w_ = waves(), wave = SK.glx.texture(gl, { width: w_.N, height: w_.N, data: w_.data, wrap: gl.REPEAT, mips: true }), keen = gl.getExtension('EXT_texture_filter_anisotropic'); if (keen) gl.texParameterf(gl.TEXTURE_2D, keen.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindTexture(gl.TEXTURE_2D, null);
      let current = SK.glx.texture(gl, { target: gl.TEXTURE_2D_ARRAY, width: 1, height: 1, depth: 1, data: new Uint8Array([128, 128, 0, 80]) }); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); const at = new Float32Array(lines.length * 4); let known = false;
      const bake = () => {
        known = true; const t0 = performance.now(), maps = lines.map((l) => bakeCurrent(l, l.n, (s) => land.riverLevel(s, l), (s) => halfOf(s, l))), all = maps.reduce((n, m) => n + (m ? m.sheets : 0), 0); if (!all) return; const data = new Uint8Array(all * AT.NX * AT.NV * 4); let o = 0; maps.forEach((m, i) => { if (!m) return; data.set(m.data, o * AT.NX * AT.NV * 4); at.set([m.s0, o, m.sheets, 1], i * 4); o += m.sheets; });
        gl.activeTexture(gl.TEXTURE15); gl.deleteTexture(current); current = SK.glx.texture(gl, { target: gl.TEXTURE_2D_ARRAY, width: AT.NX, height: AT.NV, depth: all, data }); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); SK.waterBake = Math.round(performance.now() - t0);
      };
      this.update = () => { if (!known && SK.rockTop) bake(); };
      let half = null; const halfSheet = () => { const [w, h] = engine.size, hw = (w + 1) >> 1, hh = (h + 1) >> 1; if (half && half.w === hw && half.h === hh) return half; if (half) { gl.deleteTexture(half.tex); gl.deleteFramebuffer(half.fbo); } gl.activeTexture(gl.TEXTURE15); const tex = SK.glx.texture(gl, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, width: hw, height: hh, mips: true }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 6); if (keen) gl.texParameterf(gl.TEXTURE_2D, keen.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.bindTexture(gl.TEXTURE_2D, null); return half = { w: hw, h: hh, tex, fbo: SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)) }; };
      const bind = (unit, target, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, tex); }, inverse = SK.m4.create(); let seen_ = [], scene = null, mirror = false;
      const strokes = () => { for (const r of seen_) gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_INT, r.from * 4); engine.stats.drawCalls += seen_.length; };
      const ready = (p, frame, wide) => { p.use(); engine.bindFrame(p); G.bind(gl, p, true); bind(14, gl.TEXTURE_2D, scene.color); bind(15, gl.TEXTURE_2D, scene.depth); bind(9, gl.TEXTURE_2D_ARRAY, current); bind(10, gl.TEXTURE_2D, wave); p.set('uColor', 14).set('uDepth', 15).set('uCurrent', 9).set('uWave', 10).set('uStreams', at).set('uInvViewProj', inverse).set('uView_', frame.view).set('uLens_', [frame.proj[0] * 0.5, frame.proj[5] * 0.5]).set('uViewport', engine.size).set('uWide', wide); gl.bindVertexArray(vao); };
      engine.addCustom({
        name: 'water', layer: 'transparent',
        /* the march for the mirror, on its own half-sized sheet, before the picture is taken up again */
        before(frame) {
          seen_ = reaches.filter((r) => SK.m4.visible(frame.planes, r.min, r.max)); scene = engine.sceneTextures(); mirror = false; if (!scene || !seen_.length) return;
          SK.m4.invert(inverse, frame.viewProj); if (!(desk('waterSeen') > 0)) return; mirror = true;
          const q = halfSheet(); gl.bindFramebuffer(gl.FRAMEBUFFER, q.fbo); gl.viewport(0, 0, q.w, q.h); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); ready(march, frame, [0, 0]); strokes(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, q.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null);
        },
        draw(frame) {
          if (!scene || !seen_.length) return;
          gl.depthMask(false); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
          if (desk('shoreWet') > 0) { gl.colorMask(true, true, true, false); ready(wet, frame, [0.7, 0.36]); strokes(); gl.colorMask(true, true, true, true); }
          ready(program, frame, [0, 0]); bind(8, gl.TEXTURE_2D, mirror ? half.tex : null); program.set('uMirror', 8).set('uMirrorOn', mirror ? 1 : 0);
          gl.depthMask(true); strokes(); gl.bindVertexArray(null);
          for (const u of [8, 10, 14, 15]) bind(u, gl.TEXTURE_2D, null); bind(9, gl.TEXTURE_2D_ARRAY, null);
          engine.stats.triangles += I.length / 3;
        },
      });
    },
  });
})();
