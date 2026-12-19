/* sk_agx, OWN_TIME and FS_ATROUS below: based on iso-rpg-engine by SamG-Coder, MIT License */
/* Screen-space work (after the realm's): ambient occlusion (handed to the next frame's
   lighting, so it only ever dims sky and bounced light), sun shafts through the real shadow
   maps with low morning mist, HDR bloom, eye adaptation, a filmic grade, and a sharp
   enlargement to the screen. Nothing uses random grain that does not cancel itself. */
(() => {
  'use strict';
  const SK = window.SK;
  const LEVELS = 6;

  const GLSL_VIEWPOS = `
uniform vec4 uLens; uniform vec2 uDeep;      /* the lens undone by hand: this is asked a hundred times at every point */
vec3 viewPos(sampler2D depth, vec2 uv){ float d = uDeep.y / (textureLod(depth, uv, 0.0).r * 2.0 - 1.0 + uDeep.x); return vec3((uv * uLens.xy + uLens.zw) * d, -d); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

  /* one interleaved pattern of sixteen turns, 4 x 4 pixels: the blur that follows spans
     exactly one tile, so every pixel ends up having seen all sixteen and no grain is left */
  const GLSL_TILE = `
const float TURN[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float tile4(){ ivec2 c = ivec2(gl_FragCoord.xy) & 3; return (TURN[c.x + c.y * 4] + 0.5) / 16.0; }`;

  /* ambient occlusion: how much of the half-sphere above each point nearby things fill.
     red: what stays open, green: distance from the eye in metres (for finding it again),
     alpha, and the alpha of the second sheet: which way most of the view is left open, folded flat */
  /* THE SMALL PICTURES OF DISTANCE AND LIGHT. The questions below reach as far as four tenths of the picture, scattered, forty to a point, and each fell on another corner of a sheet of five million numbers: the card spent its time
     waiting for memory, not working (14.6 of 120 ms on the walk, M1 Pro, 16 December). So the distance is laid out twice more, half as wide and an eighth, by taking one point out of each square as it is and never a mean:
     what is read is a true point of the valley, only another one than was asked for, and where it lies is known (pickOf). The light is laid out a quarter as wide, as a mean: what a leaf throws back is the light of all of it */
  const GLSL_PICK = `
ivec2 pickOf(ivec2 c){ return ivec2((c.x + c.y) & 1, (c.x * 3 + c.y * 2 + (c.y >> 1)) >> 1 & 1); }
ivec2 pickFar(ivec2 e){ return ivec2(e.x * 3 + e.y * 2 + (e.y >> 2), e.x + e.y * 3 + (e.x >> 2)) & 3; }`;
  const FS_HALF = `
uniform highp sampler2D uDepth; uniform vec2 uDeep; layout(location = 0) out vec4 outColor;${GLSL_PICK}
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); float raw = texelFetch(uDepth, c * 2 + pickOf(c), 0).r; outColor = vec4(raw >= 0.99999 ? 1e6 : uDeep.y / (raw * 2.0 - 1.0 + uDeep.x), 0.0, 0.0, 1.0); }`;
  const FS_EIGHTH = `
uniform highp sampler2D uHalf; layout(location = 0) out vec4 outColor;${GLSL_PICK}
void main(){ ivec2 e = ivec2(gl_FragCoord.xy); outColor = vec4(texelFetch(uHalf, e * 4 + pickFar(e), 0).r, 0.0, 0.0, 1.0); }`;
  const FS_QUARTER = `
uniform mediump sampler2D uTex; in vec2 vUv; layout(location = 0) out vec4 outColor;
void main(){ vec2 t = 1.0 / vec2(textureSize(uTex, 0)); vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) s += min(textureLod(uTex, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * t, 0.0).rgb, vec3(6.0)); outColor = vec4(s * 0.25, 1.0); }`;

  /* OF ITS OWN TIME. What is dear and grainy here (how much nearby things shut a point in, the light they throw on it, the short shadows at their feet) is gathered over several pictures by itself, in these half-sized
     sheets; the picture itself never is. Each point of today is looked for where it lay in the last sheet and taken over only if it is the same spot: as far off, turned the same way. The fourth sheet holds which way it is
     turned and how many pictures are in it. What has few of them is smoothed with its neighbours, what has enough is left alone (FS_ATROUS) */
  const GLSL_OWN = `
vec2 ownFold(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); return n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0); }
vec3 ownOpen(vec2 f){ vec3 n = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y); if (n.y < 0.0) n.xz = (1.0 - abs(f.yx)) * vec2(f.x >= 0.0 ? 1.0 : -1.0, f.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }`;
  const fsAO = (own) => `${own ? '#define OWN_TIME\n' : ''}
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
uniform sampler2D uDepth;
uniform mat4 uInvViewProj;
uniform float uRadius, uProjScale;
uniform vec3 uSunView; uniform mat4 uProjM; uniform sampler2D uLitNow; uniform highp sampler3D uNetLit; uniform highp sampler2D uNetFloor, uNetLand; uniform vec4 uNetAt;
${GLSL_VIEWPOS}
${GLSL_TILE}
uniform highp sampler2D uHalf, uEighth;${GLSL_PICK}
/* a point of the valley at or beside uv: far looks take it from the smallest sheet, near ones from the one half as wide. d beyond all measure: sky */
vec3 pointNear(vec2 uv){ ivec2 c = ivec2(uv * vec2(textureSize(uHalf, 0))); float d = texelFetch(uHalf, c, 0).r; return vec3(((vec2(c * 2 + pickOf(c)) + 0.5) / vec2(textureSize(uDepth, 0)) * uLens.xy + uLens.zw) * d, -d); }
vec3 pointFar(vec2 uv){ ivec2 e = ivec2(uv * vec2(textureSize(uEighth, 0))), c = e * 4 + pickFar(e); float d = texelFetch(uEighth, e, 0).r; return vec3(((vec2(c * 2 + pickOf(c)) + 0.5) / vec2(textureSize(uDepth, 0)) * uLens.xy + uLens.zw) * d, -d); }
/* how many looks each question is worth. The turn of the pattern differs at sixteen neighbours and the blur that follows puts all of them together, so each point ends with sixty to eighty of every kind */
#define NEAR_ ${own ? 3 : SK.OLDAO ? 8 : 5}
#define WAYS_ ${own ? 2 : SK.OLDAO ? 8 : 4}
#define SUNLOOKS_ ${own ? 8 : SK.OLDAO ? 18 : 12}
#define UPWAYS_ ${own ? 2 : 4}
#define UPSTEPS_ ${own ? 5 : 6}
uniform float uRound, uKept, uLong;${GLSL_OWN}
in vec2 vUv; layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outBounce; layout(location = 2) out vec4 outGather;
#ifdef OWN_TIME
layout(location = 3) out vec4 outShape;
#endif
/* One ray out of this very point, through the net that goes along with the eye (07c): past stems and boughs, down on the lit floor, or out to
   where the wide nets know how bright it is. What the picture does not show, behind the eye or round the corner, is found here */
vec3 ray_(vec3 p, vec3 d, float dice){
  vec3 L = vec3(0.0), q = p; float T = 1.0, t = 0.10 + 0.35 * dice, ds = 0.42;
  for (int k = 0; k < 8; k++) {
    q = p + d * (t + ds * 0.5); vec2 u = (q.xz - uNetAt.xy) * ${(1 / (SK.NEAR_NET.M * SK.NEAR_NET.MC)).toFixed(7)}; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) break; float h = q.y - textureLod(uNetLand, u, 0.0).a - uNetAt.z; if (h > ${(SK.NEAR_NET.MH * SK.NEAR_NET.MY).toFixed(2)}) break;
    if (h < 0.0) return L + T * textureLod(uNetFloor, u, 0.0).rgb;
    vec4 s = textureLod(uNetLit, vec3(u.x, clamp(h / ${(SK.NEAR_NET.MH * SK.NEAR_NET.MY).toFixed(2)}, ${(0.5 / SK.NEAR_NET.MH).toFixed(5)}, ${(1 - 0.5 / SK.NEAR_NET.MH).toFixed(5)}), u.y), 0.0); float o = 1.0 - exp(-s.a * ds); L += T * o * s.rgb; T *= 1.0 - o; if (T < 0.03) return L; t += ds; ds *= 1.55;
  }
  SKWorld w = sk_wideWorld(q); vec4 e = vec4(1.0, 2.2 * d); return L + T * mix(d.y > 0.0 ? textureLod(uSkyCube, vec3(d.x, max(d.y, 0.02), d.z), 5.0).rgb * vec3(0.94, 1.0, 1.04) * uSkyK * sk_dark(0.0) : uGroundBounce * 0.3, max(vec3(dot(w.r, e), dot(w.g, e), dot(w.b, e)), 0.2 * vec3(w.r.x, w.g.x, w.b.x)), w.k);
}
/* what fills part of the view of the sky is itself lit, and sends that light on: grass throws green
   on the trunk beside it, a sunny road warms the wall over it. Where the occlusion is found, the
   light of whatever does the occluding is taken along */
vec3 sent(vec2 uv){ return min(textureLod(uLitNow, uv, 0.0).rgb, vec3(6.0)); }
void main(){
  outBounce = outGather = vec4(0.0);
  float raw = textureLod(uDepth, vUv, 0.0).r;
#ifdef OWN_TIME
  outShape = vec4(0.0, 0.0, 99.0, 0.0);
#endif
  if (raw >= 0.99999) { outColor = vec4(1.0, 2000.0, 0.0, 0.0); return; }
  vec2 texel = 1.0 / vec2(textureSize(uDepth, 0));
  vec3 P = viewPos(uDepth, vUv);
  /* the normal from whichever neighbour is closer, so edges stay clean */
  vec3 r = viewPos(uDepth, vUv + vec2(texel.x * 1.5, 0.0)) - P, l = P - viewPos(uDepth, vUv - vec2(texel.x * 1.5, 0.0));
  vec3 u = viewPos(uDepth, vUv + vec2(0.0, texel.y * 1.5)) - P, d = P - viewPos(uDepth, vUv - vec2(0.0, texel.y * 1.5));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float screen = min(uProjScale * uRadius / -P.z, 0.075);
  float turn = tile4();
#ifdef OWN_TIME
  turn = fract(turn + uRound);      /* the sixteen turns go round from picture to picture */
#endif
  vec2 aspect = vec2(texel.x / texel.y, 1.0);
  float sum = 0.0; vec3 gi = vec3(0.0);
  for (int i = 0; i < NEAR_; i++) {
    float k = (float(i) + 0.25 + 0.5 * fract(turn * 7.0)) / float(NEAR_);
    float a = float(i) * 2.399963 + turn * 6.283185;
    vec2 at = clamp(vUv + vec2(cos(a), sin(a)) * screen * k * aspect, 0.0, 0.9999); vec3 v = pointNear(at) - P;
    float vv = dot(v, v);
    float near = clamp(1.0 - vv / (uRadius * uRadius), 0.0, 1.0), o = near * max(dot(N, v) * inversesqrt(vv + 1e-4) - 0.13, 0.0);
    sum += o;
  }
  /* the same once more, a hand wide: what a leaf does to the earth a finger below it, a stem at its foot, a twig on the litter */
  float fine_ = 0.0, hand_ = max(0.11, -P.z * 0.012), small_ = min(uProjScale * hand_ / -P.z, 0.05);
  if (-P.z < 40.0) { for (int i = 0; i < NEAR_; i++) {
    float k = (float(i) + fract(turn * 3.0 + 0.5)) / float(NEAR_), a = float(i) * 2.399963 + turn * 12.566371 + 1.0; vec3 v = viewPos(uDepth, vUv + vec2(cos(a), sin(a)) * small_ * sqrt(k + 0.04) * aspect) - P; float vv = dot(v, v);
    fine_ += clamp(1.0 - vv / (hand_ * hand_ * 2.2), 0.0, 1.0) * max(dot(N, v) * inversesqrt(vv + 1e-6) - 0.16, 0.0); }
    fine_ = clamp(fine_ / float(NEAR_) * 2.6, 0.0, 0.85) * (1.0 - smoothstep(24.0, 40.0, -P.z)); }
  /* Under a tree no sun comes, yet a fern throws a shade there as well: a soft one, from the sky above. From each point four short looks go up and outward
     through the picture; as many as meet a leaf, so much of the sky is gone */
  float over_ = 0.0;
  if (-P.z < 60.0) { mat3 eye_ = transpose(mat3(uInvViewProj * uProjM)); float far_ = max(0.34, -P.z * 0.035); vec3 from2 = P + N * (0.004 + -P.z * 0.0012);
    for (int i = 0; i < UPWAYS_; i++) { float a = (float(i) + turn) * 6.2831853 / float(UPWAYS_); vec3 d2 = eye_ * normalize(vec3(cos(a) * 0.75, 1.0, sin(a) * 0.75)); if (dot(d2, N) < 0.05) continue;
      for (int j = 0; j < UPSTEPS_; j++) { float k = (float(j) + fract(turn * 5.0 + float(i) * 0.618)) / float(UPSTEPS_); vec3 q = from2 + d2 * far_ * (k * k * 0.94 + 0.03); vec4 c = uProjM * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5; if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) break;
        float gap = viewPos(uDepth, uv).z - q.z; if (gap > 0.003 + -P.z * 0.0009 && gap < 0.10 + far_ * 0.35) { over_ += 1.0 - 0.65 * k; break; } } }
    over_ *= (1.0 / float(UPWAYS_)) * (1.0 - smoothstep(40.0, 60.0, -P.z)); }
  float ao = clamp(1.0 - sum / float(NEAR_) * 2.5, 0.0, 1.0) * (1.0 - fine_) * (1.0 - 0.62 * over_);
  ao = mix(ao, 1.0, smoothstep(34.0, 60.0, -P.z));
  /* What stands round about, and the light it throws. Out from the point in eight directions over the picture, step by step: whatever
     rises above all that came before it takes that much more of the view away, and sends the light it has itself; what hides behind
     it sends nothing. The share of a strip of view between two heights is the difference of the squares of their sines. Where most
     of the view is left open is kept too: from there the light of the sky comes */
  float broad = min(uProjScale * 8.0 / -P.z, 0.42), shut = 0.0; vec3 keep_ = vec3(0.0); float topk_ = 0.0; vec3 lean = vec3(0.0), from_ = vec3(0.0); mat3 out_ = mat3(uInvViewProj * uProjM); vec3 Pw = uCamPos + out_ * P, Nw = out_ * N; vec2 net_ = (Pw.xz - uNetAt.xy) * ${(1 / (SK.NEAR_NET.M * SK.NEAR_NET.MC)).toFixed(7)}; float rim_ = uNetAt.w * smoothstep(0.02, 0.14, min(min(net_.x, 1.0 - net_.x), min(net_.y, 1.0 - net_.y)));
  if (-P.z < 500.0) for (int i = 0; i < WAYS_; i++) {
    float a = (float(i) + turn) * 6.2831853 / float(WAYS_), top = 0.03, roof = 0.0; vec2 way = vec2(cos(a), sin(a)), dir = way * broad * aspect; float off = fract(turn * 7.0 + float(i) * 0.618);
    for (int j = 0; j < 6; j++) {
      float k = (float(j) + off + 0.08) / 6.1; vec2 at = vUv + dir * k * k; if (at.x < 0.0 || at.x >= 1.0 || at.y < 0.0 || at.y >= 1.0) break;
      vec3 v = (broad * k * k > 0.022 ? pointFar(at) : pointNear(at)) - P; if (v.z < -2e5) continue; float vv = dot(v, v), e = dot(N, v) * inversesqrt(vv + 1e-5), near = clamp(1.0 - vv / 81.0, 0.0, 1.0), by = clamp(1.6 - vv / 10.0, 0.0, 1.0); near *= near;
      if (e > top) { gi += sent(at) * (e * e - top * top) * near; top = mix(top, e, near); }
      roof = max(roof, (e - 0.06) * by);
    }
    vec3 t = vec3(way, 0.0) - N * dot(N.xy, way); t *= inversesqrt(max(dot(t, t), 1e-4)); roof = min(roof * 1.06, 1.0); shut += roof * roof; lean += t * (1.0 - roof * roof);
    /* one such ray a point, and the sixteen neighbours the blur lays together send theirs into sixteen directions, evenly all round: two a point cost 4.5 ms and looked into two quarters of the round only */
    if (i == (int(turn * 16.0) & (WAYS_ - 1))) { keep_ = t; topk_ = top; }
  }
  if (rim_ > 0.0 && -P.z < 500.0) { float i_ = float(int(turn * 16.0) & 3), u_ = fract(turn * 5.0 + i_ * 0.3819), e_ = sqrt(mix(topk_ * topk_, 1.0, u_)); from_ = (1.0 - topk_ * topk_) * ray_(Pw + Nw * 0.62, normalize(out_ * (keep_ * sqrt(1.0 - e_ * e_) + N * e_)), fract(turn * 11.0 + i_ * 0.37)); }      /* after the loop, all points at once: sent from within it, each point in another round, the card waited four times */
  gi /= float(WAYS_); shut = mix(shut / float(WAYS_), 0.0, smoothstep(300.0, 500.0, -P.z)); ao *= max(1.0 - shut, 0.06);
  vec3 bent = mat3(uInvViewProj * uProjM) * normalize(N + lean * (2.0 / float(WAYS_)));
  bent /= abs(bent.x) + abs(bent.y) + abs(bent.z); vec2 fold_ = bent.y >= 0.0 ? bent.xz : (1.0 - abs(bent.zx)) * vec2(bent.x >= 0.0 ? 1.0 : -1.0, bent.z >= 0.0 ? 1.0 : -1.0);
  outBounce = vec4(gi, fold_.y); outGather = vec4(gi + from_, rim_);
  /* blue: the short shadow of small things. A few steps toward the sun through what is on
     screen find the stone, blade or plank that stands in the way, where the shadow maps are
     too coarse to hold it */
  float shade = 0.0, reach = clamp(-P.z * 0.07, 0.35, 3.0);
  if (-P.z > 150.0) reach = mix(3.0, clamp(-P.z * 0.034, 3.0, 60.0), smoothstep(150.0, 320.0, -P.z));      /* far off it is trees, hedges and whole groves that stand in the way, and their feet that the maps cannot hold */
  if (-P.z < 6000.0 && uSunView.x < 5.0) {
    vec3 from = P + N * (0.004 + -P.z * 0.0011);
    for (int i = 0; i < SUNLOOKS_; i++) {
      float k = (float(i) + turn) / float(SUNLOOKS_);
      vec3 q = from + uSunView * reach * (k * k * 0.92 + 0.02);
      vec4 c = uProjM * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) break;
      float gap = viewPos(uDepth, uv).z - q.z;
      if (gap > 0.003 + -P.z * 0.0009 && gap < 0.05 + reach * 0.2) { shade = 1.0 - k * k * 0.75; break; }
    }
    shade *= 1.0 - 0.35 * smoothstep(110.0, 300.0, -P.z);
  }
  outColor = vec4(ao, min(-P.z, 9000.0), shade, fold_.x);
#ifdef OWN_TIME
  /* the same spot in the last sheet: of the four nearest points those that lie as far off and are turned alike. Leaves change places in the wind; a neighbour leaf will do for this, but it counts for less */
  float many_ = 0.0; vec4 c0 = uAOViewProj * vec4(Pw, 1.0);
  if (uKept > 0.5 && c0.w > 0.1) { vec2 at = c0.xy / c0.w * 0.5 + 0.5; if (at.x > 0.0 && at.y > 0.0 && at.x < 1.0 && at.y < 1.0) {
    vec2 size_ = vec2(textureSize(uAOMap, 0).xy), q_ = at * size_ - 0.5, cell_ = floor(q_), f_ = q_ - cell_; vec4 A = vec4(0.0), B = A, C = A; float all_ = 0.0, n_ = 0.0, give_ = 0.012 + c0.w * 0.012;
    for (int i = 0; i < 4; i++) { vec2 o_ = vec2(i & 1, i >> 1), b_ = mix(1.0 - f_, f_, o_); ivec2 p_ = ivec2(clamp(cell_ + o_, vec2(0.0), size_ - 1.0)); vec4 a_ = texelFetch(uAOMap, ivec3(p_, 0), 0); float off_ = abs(a_.g - c0.w); if (off_ > give_) continue;
      vec4 s_ = texelFetch(uAOMap, ivec3(p_, 3), 0); float w_ = (b_.x * b_.y + 0.01) * (1.0 - 0.7 * off_ / give_) * smoothstep(-0.2, 0.9, dot(ownOpen(s_.xy), Nw)); if (w_ <= 0.0) continue; A += a_ * w_; B += texelFetch(uAOMap, ivec3(p_, 1), 0) * w_; C += texelFetch(uAOMap, ivec3(p_, 2), 0) * w_; n_ += min(s_.z, uLong) * w_; all_ += w_; }
    if (all_ > 0.04) { many_ = n_ / all_ * smoothstep(0.04, 0.45, all_); float k_ = 1.0 / (many_ + 1.0); A /= all_; outColor.rba = mix(A.rba, outColor.rba, k_); outBounce = mix(B / all_, outBounce, k_); outGather = mix(C / all_, outGather, k_); } } }
  outShape = vec4(ownFold(Nw), many_ + 1.0, 0.0);
#endif
}`;

  /* The filter that goes with it, with its nine looks one, two and four points apart (a trous): all three where everything is new, after that one a picture in turn, for what it smooths is what the next picture starts from. What has been gathered long enough goes through untouched. A neighbour counts by how near it lies, whether it is on the
     same face (depth along the slope, the eighth power of how alike the two are turned), by how many pictures are in it, and by how far its answer is from ours: at first nearly any will do, the more has been gathered the less.
     Based on filter.wgsl of iso-rpg-engine by SamG-Coder, MIT License */
  const FS_ATROUS = `
uniform highp sampler2DArray uTex; uniform int uApart; uniform float uEnough;${GLSL_OWN}
layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outBounce; layout(location = 2) out vec4 outGather; layout(location = 3) out vec4 outShape;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(uTex, 0).xy - 1; vec4 c = texelFetch(uTex, ivec3(p, 0), 0), s = texelFetch(uTex, ivec3(p, 3), 0), gi = texelFetch(uTex, ivec3(p, 1), 0), far_ = texelFetch(uTex, ivec3(p, 2), 0);
  outColor = c; outBounce = gi; outGather = far_; outShape = s; if (s.z >= uEnough || c.g > 1900.0) return;
  vec3 N = ownOpen(s.xy); float room = 4.0 / sqrt(s.z + 1.0), own = c.r + 0.3, trust0 = min(s.z, 16.0), w0 = 0.25 * trust0; vec4 A = c * w0, B = gi * w0, C = far_ * w0; float all_ = w0;
  /* a floor seen aslant runs away evenly: that is no edge */
  vec2 run; for (int a = 0; a < 2; a++) { ivec2 o = a == 0 ? ivec2(uApart, 0) : ivec2(0, uApart); float u = texelFetch(uTex, ivec3(clamp(p + o, ivec2(0), top), 0), 0).g - c.g, d = c.g - texelFetch(uTex, ivec3(clamp(p - o, ivec2(0), top), 0), 0).g; float r = u * d > 0.0 ? (abs(u) < abs(d) ? u : d) : 0.0; if (a == 0) run.x = r; else run.y = r; }
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue;
    ivec2 q = clamp(p + ivec2(i, j) * uApart, ivec2(0), top); vec4 t = texelFetch(uTex, ivec3(q, 0), 0); float off = abs(t.g - c.g - dot(run, vec2(i, j))) / (0.012 + c.g * 0.010); if (off > 4.0) continue;
    vec4 r = texelFetch(uTex, ivec3(q, 3), 0); float turn = max(dot(N, ownOpen(r.xy)), 0.0); turn *= turn; turn *= turn; turn *= turn;
    float w = (i == 0 || j == 0 ? 0.125 : 0.0625) * (turn + 0.02) * exp(-off - abs(t.r - c.r) / (room * own)) * min(r.z, 16.0);
    A += t * w; B += texelFetch(uTex, ivec3(q, 1), 0) * w; C += texelFetch(uTex, ivec3(q, 2), 0) * w; all_ += w; }
  outColor = vec4(A.r / all_, c.g, A.ba / all_); outBounce = B / all_; outGather = C / all_;
}`;

  const FS_AO_BLUR = `
uniform sampler2DArray uTex; uniform ivec2 uStep;
in vec2 vUv; layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outBounce; layout(location = 2) out vec4 outGather;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(uTex, 0).xy - 1;
  vec4 c = texelFetch(uTex, ivec3(p, 0), 0);
  vec3 sum = c.rba; vec4 gi = texelFetch(uTex, ivec3(p, 1), 0), far_ = texelFetch(uTex, ivec3(p, 2), 0); float weight = 1.0;
  /* a wall seen aslant runs away evenly: that slope is no edge, and is allowed for */
  float ahead = texelFetch(uTex, ivec3(clamp(p + uStep, ivec2(0), top), 0), 0).g - c.g, behind = c.g - texelFetch(uTex, ivec3(clamp(p - uStep, ivec2(0), top), 0), 0).g, slope = ahead * behind > 0.0 ? (abs(ahead) < abs(behind) ? ahead : behind) : 0.0;
  for (int i = -2; i <= 2; i++) {
    if (i == 0) continue;
    ivec2 q = clamp(p + uStep * i, ivec2(0), top); vec4 t = texelFetch(uTex, ivec3(q, 0), 0);
    float w = (i == -2 || i == 2 ? 0.5 : 1.0) * max(0.0, 1.0 - abs(t.g - c.g - slope * float(i)) / (0.012 + c.g * 0.010));
    sum += t.rba * w; gi += texelFetch(uTex, ivec3(q, 1), 0) * w; far_ += texelFetch(uTex, ivec3(q, 2), 0) * w; weight += w;
  }
  outColor = vec4(sum.x / weight, c.g, sum.y / weight, sum.z / weight); outBounce = gi / weight; outGather = far_ / weight;
}`;

  const FS_DOWN = `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThreshold; uniform vec2 uLeafHalo;
in vec2 vUv; out vec4 outColor;
vec3 tap(float x, float y){ return texture(uTex, vUv + uTexel * vec2(x, y)).rgb; }
void main(){
  vec3 a = tap(-2.0, 2.0), b = tap(0.0, 2.0), c = tap(2.0, 2.0);
  vec3 d = tap(-2.0, 0.0), e = tap(0.0, 0.0), f = tap(2.0, 0.0);
  vec3 g = tap(-2.0, -2.0), h = tap(0.0, -2.0), i = tap(2.0, -2.0);
  vec3 j = tap(-1.0, 1.0), k = tap(1.0, 1.0), l = tap(-1.0, -1.0), m = tap(1.0, -1.0);
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uThreshold > 0.0) {
    float bright = max(col.r, max(col.g, col.b));
    float soft = clamp(bright - uThreshold + 0.5, 0.0, 1.0);
    soft = soft * soft / 2.0;
    /* a leaf with the sun in it has a breath of light about it as well: it is far darker than the sky or wet stone, so it has a threshold of its own, told by its colour. Nothing is asked for a second time */
    float leaf_ = uLeafHalo.y * smoothstep(1.04, 1.16, col.g / max(col.r, 1e-4)) * smoothstep(1.7, 2.6, col.g / max(col.b, 1e-4)) * smoothstep(uLeafHalo.x, uLeafHalo.x * 2.6, bright);
    col *= max(max(soft, bright - uThreshold) / max(bright, 1e-4), leaf_);
    col = min(col, vec3(14.0));
  }
  outColor = vec4(col, 1.0);
}`;

  const FS_UP = `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uWeight;
in vec2 vUv; out vec4 outColor;
void main(){
  vec2 t = uTexel;
  vec3 s = texture(uTex, vUv).rgb * 4.0;
  s += (texture(uTex, vUv + vec2(t.x, 0.0)).rgb + texture(uTex, vUv - vec2(t.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, t.y)).rgb + texture(uTex, vUv - vec2(0.0, t.y)).rgb) * 2.0;
  s += texture(uTex, vUv + t).rgb + texture(uTex, vUv - t).rgb + texture(uTex, vUv + vec2(t.x, -t.y)).rgb + texture(uTex, vUv - vec2(t.x, -t.y)).rgb;
  outColor = vec4(s / 16.0 * uWeight, 1.0);
}`;

  const FS_LUM = `
uniform sampler2D uTex;
in vec2 vUv; out vec4 outColor;
void main(){
  float l = dot(texture(uTex, vUv).rgb, vec3(0.2126, 0.7152, 0.0722));
  vec2 c = vUv - 0.5;
  float w = (1.0 - dot(c, c) * 1.3) * (0.35 + 0.65 * smoothstep(0.02, 0.5, l));      /* what lies in the light counts three times what lies in shade */
  outColor = vec4(log2(max(l, 0.004)) * w, w, 0.0, 1.0);
}`;

  const FS_ADAPT = SK.GLSL_DESK + `
uniform sampler2D uLum, uPrev, uDepth, uScene; uniform float uWooded, uRate, uTop, uFlareRate, uAway, uLowSun, uRoomy; uniform vec3 uSunAt; uniform vec2 uSunSize;
in vec2 vUv; out vec4 outColor;
void main(){
  vec2 s = textureLod(uLum, vec2(0.5), uTop).rg;
  float avg = exp2(s.r / max(s.g, 1e-4));
  /* set for the sunlit things, as one sets a camera: the place (open land, a wood, a room) gives the exposure, and the eye
     only leans a little to either side of it. So shade stays shade, and nothing pumps when one turns round */
  float target = clamp(pow(0.104 / avg, 0.26), 0.70, 1.03) * (1.0 + 0.6 * smoothstep(0.013, 0.005, avg));      /* only in the heart of a thicket, where there is next to no light, does it open farther */
  /* a wood by day is a tenth as bright as the field beside it, and one who walks in sees its floor within a few steps: the pupil and the film both open. On nine photographs the middle tone of a wood lies at .024 of white; ours lay at half of that */
  target = mix(target, max(target, clamp(pow(K_eyeAim / avg, K_eyePow + K_eyeLow * uLowSun), 1.03, 2.6)), uWooded);
  /* out of a dark wood into a bright gap the eye closes: else the leaves against the sky lose their colour */
  if (uWooded > 0.0) { float bright = 0.0; for (int i = 0; i < 64; i++) { vec2 at = (vec2(i & 7, i >> 3) + 0.5 + 0.35 * vec2(sin(float(i) * 2.4), cos(float(i) * 2.4))) / 8.0; bright += smoothstep(0.5, 1.6, dot(textureLod(uScene, at, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722))); } target *= 1.0 - 0.14 * uWooded * smoothstep(0.04, 0.26, bright / 64.0); }
  /* With the sun in one's back every stem and leaf shows its lit side, and the picture held twice the light of the same wood seen against the sun: pale stems, no depth. One who sets a camera
     there closes it by what the sun strikes, not by the middle */
  target *= mix(1.0, K_sunBack, uAway * smoothstep(0.030, 0.085, avg));
  target = mix(target, 1.0, uRoomy);      /* in a room the camera is set once and stays: dark is dark, the eye goes to the islands of light */
  float prev = texture(uPrev, vec2(0.5)).r;
  if (prev <= 0.0) prev = target;
  /* green: how much of the sun's disc is seen past leaves, roofs and clouds. It follows
     quickly but not at once, as the eye and a lens do, so leaves make it flicker softly */
  float seen = 0.0;
  if (uSunAt.z > 0.0) {
    for (int i = 0; i < 32; i++) {
      float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 32.0);
      vec2 uv = uSunAt.xy + vec2(cos(a), sin(a)) * r * uSunSize;
      if (textureLod(uDepth, clamp(uv, 0.0, 1.0), 0.0).r >= 0.99999) seen += 1.0 / 32.0;
    }
    float disc = dot(textureLod(uScene, clamp(uSunAt.xy, 0.0, 1.0), 0.0).rgb, vec3(0.333));
    seen *= mix(0.25, 1.0, smoothstep(6.0, 26.0, max(disc, seen < 0.6 ? 26.0 : disc)));
  }
  outColor = vec4(mix(prev, target, 1.0 - pow(max(1.0 - uRate, 0.0), target > prev ? K_eyeOpen : K_eyeClose)), mix(textureLod(uPrev, vec2(0.5), 0.0).g, seen * uSunAt.z, uFlareRate), avg, 1.0);
}`;

  /* von Kries' turn in Bradford's cones: what light the eye takes for white (linear, as it falls on a grey card) becomes white, as a 3x3 for light */
  const keeper = () => { let whiteKey = '', whiteIs = null; return (w) => {
    if (whiteKey === w.join()) return whiteIs; whiteKey = w.join(); const mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((t, v, k) => t + v * b[k][j], 0))), on = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const X = [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]], Xi = [[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]];
    const B = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]], Bi = [[0.9869929, -0.1470543, 0.1599627], [0.4323053, 0.5183603, 0.0492912], [-0.0085287, 0.0400428, 0.9684867]];
    const y = on(X, w)[1], from = on(B, on(X, w.map((v) => v / y))), to = on(B, on(X, [1, 1, 1])), D = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? to[i] / from[i] : 0))), M = mul(Xi, mul(Bi, mul(D, mul(B, X))));
    return whiteIs = new Float32Array([M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]]);
  }; }, whiteOf = keeper(), whiteDay = keeper();

  const FS_FINAL = SK.GLSL_DESK + `
uniform sampler2D uScene, uBloom, uDepth, uExposureTex, uTone; uniform highp sampler3D uAirSum; uniform float uAirOff;
uniform float uNight; uniform mat3 uWhite, uWhiteDay; uniform mat4 uBack; uniform vec3 uCamPos;
${SK.GLSL_ROOMS}
uniform vec2 uLin; uniform float uDayLess, uRoomy, uBloomK, uBias, uWooded, uGrain, uLowSun;      /* uLowSun: 1 with the sun low; its light is red enough by itself, and the blue shade beside it would turn brown to mauve */
const float AIR_N = 0.4, AIR_F = 260.0;
float air_slice(float d){ return log(max(d, AIR_N) / AIR_N) / log(AIR_F / AIR_N) * 64.0; }
uniform int uShow;
uniform vec3 uSunAt, uSunTint;      /* the sun in the picture, and the picture's width to height */
/* what a lens and an eye make of the bare sun: a wide veil of glare, and a star of many
   uneven fine rays. No coloured rings or discs: those belong to a camera, not to eyes */
float ring(float a, float n, float s){ float x = a * n, i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(fract(sin(mod(i, n) * 91.7 + s) * 437.5), fract(sin(mod(i + 1.0, n) * 91.7 + s) * 437.5), f); }
vec3 flare(vec2 uv){
  vec2 wide = vec2(uSunAt.z, 1.0), p = (uv - uSunAt.xy) * wide;
  float r = length(p), a = atan(p.y, p.x) / 6.2831853 + 0.5;
  vec3 sum = vec3(0.0);
  sum += vec3(1.0, 0.95, 0.86) * (0.5 * exp(-r * 26.0) + K_sunGlow * mix(0.35, 1.0, uWooded) * (0.030 * exp(-r * 6.5) + 0.0025 * exp(-r * 2.2)));
  float rays = ring(a, 46.0, 3.1) * ring(a, 131.0, 7.7), star = pow(abs(cos((a * 6.2831853 + 0.31) * 4.0)), 260.0);
  sum += vec3(1.0, 0.93, 0.82) * (pow(rays, 2.2) * 0.42 * exp(-r * (9.0 + 12.0 * ring(a, 46.0, 1.3))) + star * 0.07 * exp(-r * 13.0)) * smoothstep(0.004, 0.03, r);
  return sum;
}
/* ONE FILM for the whole land. Until December two films lay over one another here (two thirds AgX, one third ACES), and nine small corrections over both, each to undo what another had done; between them the shade
   had lost a third of its colour. Now: the curve says how bright a thing is (Krzysztof Narkowicz's fit of ACES, laid on light alone, so no hue turns), and a print says how colour goes with brightness.
   The print is measured (tools/look/rozbor.py, eighteen pictures of three good woods): chroma and hue of greens and of browns at every tenth of lightness. In OKLab, so it moves no brightness */
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
vec3 coded(vec3 v){ return mix(12.92 * v, 1.055 * pow(max(v, 0.0), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), v)); }
float curve(float y){ y *= K_filmGain; return clamp((y * (2.51 * y + 0.03)) / (y * (2.43 * y + 0.59) + 0.14), 0.0, 1.0); }
vec3 film(vec3 v){ v = max(v, 0.0); float y = dot(v, LUMA); return coded(clamp(v * curve(y) / max(y, 1e-6), 0.0, 1.0)); }
/* For comparison only (K_filmAgx, off): AgX by Troy Sobotka, the curve in six terms by Benjamin Wrensch, contrast and colour after the curve as in iso-rpg-engine (MIT, see THIRD_PARTY_NOTICES.md). We had AgX
   until December and took it out, for it drew the colour out of the shade; this one stands by itself, with nothing laid over it */
vec3 sk_agx(vec3 v){
  v = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * max(v * K_agxGain, 0.0);
  vec3 x = clamp((log2(max(v, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0), q = x * x, f = q * q, y = 15.5 * f * q - 40.14 * f * x + 31.96 * f - 6.868 * q * x + 0.4298 * q + 0.1191 * x - 0.00232;
  y = pow(max(y, 0.0), vec3(K_agxHard)); y = mix(vec3(dot(y, LUMA)), y, K_agxRich);
  return clamp(mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * y, 0.0, 1.0);
}
vec3 sk_print(vec3 v){
  v = max(v, 0.0); float y = dot(v, LUMA), to = curve(y); to *= mix(1.0, 1.0 - exp(-pow(to / 0.00745, 1.53)), K_filmToe * mix(0.6, 1.0, uWooded) * (1.0 - uRoomy)); v *= to / max(y, 1e-6);      /* the toe: black paper is black. Nothing above L* 13 is touched */
  vec3 t = pow(max(vec3(dot(v, vec3(0.4122215, 0.5363325, 0.0514460)), dot(v, vec3(0.2119035, 0.6806995, 0.1073970)), dot(v, vec3(0.0883025, 0.2817188, 0.6299787))), 0.0), vec3(1.0 / 3.0));
  float L = dot(t, vec3(0.2104543, 0.7936178, -0.0040720)); vec2 ab = vec2(dot(t, vec3(1.9779985, -2.4285922, 0.4505937)), dot(t, vec3(0.0259040, 0.7827718, -0.8086758)));
  float C = length(ab), h = degrees(atan(ab.y, ab.x)); h += h < -60.0 ? 360.0 : 0.0;
  /* Within doors all light is of one colour; film takes it up less and less readily the fuller it is, so a board in the glow of the fire is brown and not orange paint */
  if (uRoomy > 0.0 && C > 0.080) { float C1 = 0.080 + (C - 0.080) / (1.0 + (C - 0.080) * 3.4); C1 = mix(C, C1, uRoomy); ab *= C1 / C; C = C1; }
  /* Browns. Bark, dead leaves, earth and old wood of ours all stood on the edge of yellow, in six woods out of six and in the village (74 to 77 degrees; eleven pictures of good woods and villages: 64 to 73; a fifth of every picture
     neither brown nor green but khaki, where theirs have a twentieth). One turn for all of them, a few degrees toward red; by 108 degrees, where leaves begin, nothing turns */
  { float a_ = radians(K_brownTurn * (1.0 - uRoomy) * mix(0.70, 1.0, uWooded) * mix(1.0, 0.15, uLowSun)) * mix(1.0, 0.5, smoothstep(0.55, 0.85, L)) * smoothstep(40.0, 66.0, h) * (1.0 - smoothstep(88.0, 108.0, h)); ab = mat2(cos(a_), -sin(a_), sin(a_), cos(a_)) * ab; h -= degrees(a_); }
  /* And a little less yellow in all that is yellow: straw, dry earth, sunlit leaves (owner, 16 December: the village b* 8 to 12, the wood 10 to 13). Only there, so neither the sky nor the cool shade moves */
  { float y_ = (1.0 - uRoomy) * smoothstep(38.0, 66.0, h) * (1.0 - mix(smoothstep(100.0, 120.0, h), smoothstep(122.0, 146.0, h), uWooded)) /* greens keep their yellow: without it shaded grass went emerald */; ab.y *= 1.0 - mix(mix(K_openLessShade, K_openLessSun + K_openLessWood * (1.0 - smoothstep(82.0, 100.0, h)), smoothstep(0.29, 0.47, L)), K_lessYellow, uWooded) * y_;      /* in the open it is taken out of the shade and left in the sun; in a wood out of both alike */ h = degrees(atan(ab.y, ab.x)); h += h < -60.0 ? 360.0 : 0.0; C = length(ab); }
  /* In a wood the light has come through leaves and off dead ones: what it strikes is golden green and russet. Eighteen pictures of three good woods, lit leaves 103 to 112 degrees and chroma 32 to 42, lit litter 26 to 32;
     ours stood at 120, 27 and 19. Most of the turn goes to what is lit, a third to the shade, which stays a cool deep green */
  if (uWooded > 0.01) { float lit_ = smoothstep(0.30, 0.58, L) * (1.0 - smoothstep(0.86, 0.97, L)), leafy_ = smoothstep(104.0, 120.0, h) * (1.0 - smoothstep(150.0, 172.0, h)), dead_ = smoothstep(34.0, 52.0, h) * (1.0 - smoothstep(88.0, 104.0, h)) * smoothstep(0.015, 0.04, C), a_ = -radians(K_woodTurn) * mix(0.34, 1.0, lit_) * leafy_ * uWooded;
    ab = mat2(cos(a_), sin(a_), -sin(a_), cos(a_)) * ab * (1.0 + K_woodRich * uWooded * (leafy_ * mix(0.25, 1.0, lit_) + dead_ * mix(0.30, 1.35, lit_))); C = length(ab); h = degrees(atan(ab.y, ab.x)); h += h < -60.0 ? 360.0 : 0.0; }
  /* for the rest the film has no say in what is brown, warm or cold: that is for light and paint. It holds the colour of greens, and gives them a roof as high as the fullest tenth of the measured leaves: nothing turns lime */
  float green = smoothstep(93.0, 106.0, h) * (1.0 - smoothstep(158.0, 184.0, h)) * (1.0 - 0.85 * uRoomy);      /* not within doors: lime and linen by a small window stand at that hue and were made mint */
  float gain = mix(1.0, mix(K_printShade, K_printLight, smoothstep(0.25, 0.65, L)) * mix(mix(K_openGrassDeep, K_openGrassSun, smoothstep(0.24, 0.52, L)), 1.0, max(uWooded, uRoomy)), green) * (1.0 - 0.55 * smoothstep(0.88, 1.0, L)), top = 0.030 + 0.155 * smoothstep(0.0, 0.62, L), C1 = C * gain; C1 = mix(C1, min(C1, top * (1.0 - exp(-C1 / top)) * 1.25), green); ab *= C1 / max(C, 1e-5);
  /* Open land by day (owner, 17 December: the greens were a grey yellow and the whole valley pale). Leaf and grass turn back from khaki to green and take up colour, the sunlit more than the shaded; sky, wood and straw get a share;
     and light stands clearer from shade, while the deepest shade stays where it was */
  { float open_ = (1.0 - uWooded) * (1.0 - uRoomy), leaf_ = smoothstep(84.0, 104.0, h) * (1.0 - smoothstep(128.0, 150.0, h)) * smoothstep(0.012, 0.035, length(ab)), a_ = radians(K_valleyTurn) * leaf_ * open_ * (1.0 - 0.8 * uLowSun); ab = mat2(cos(a_), sin(a_), -sin(a_), cos(a_)) * ab;
    ab *= 1.0 + open_ * (K_valleyLeaf * leaf_ * mix(0.15, 1.0, smoothstep(0.25, 0.58, L)) + K_valleyRest * (1.0 - leaf_) * (1.0 - smoothstep(0.10, 0.17, length(ab)))); L -= 0.10 * open_ * leaf_ * smoothstep(0.62, 0.86, L) /* a meadow in the noon sun is bright, not lime */; float d_ = L - 0.60; L += K_valleyPunch * open_ * d_ * (1.0 - smoothstep(0.0, 0.40, d_)) * (d_ < 0.0 ? smoothstep(0.14, 0.42, L) : 1.0); }
  ab *= K_rich;      /* the whole picture a tenth fuller in colour (owner, 16 December): light and hue stay */
  t = vec3(L) + vec3(dot(ab, vec2(0.3963378, 0.2158038)), dot(ab, vec2(-0.1055613, -0.0638542)), dot(ab, vec2(-0.0894842, -1.2914855))); t = t * t * t;
  v = vec3(dot(t, vec3(4.0767417, -3.3077116, 0.2309699)), dot(t, vec3(-1.2684380, 2.6097574, -0.3413194)), dot(t, vec3(-0.0041961, -0.7034186, 1.7076147)));
  /* what no screen can show grows paler, not another colour */
  float g = clamp(dot(v, LUMA), 0.0, 1.0), hi = max(v.r, max(v.g, v.b)), lo = min(v.r, min(v.g, v.b)); if (hi > 1.0) v = mix(vec3(g), v, (1.0 - g) / max(hi - g, 1e-4)); if (lo < 0.0) v = mix(vec3(g), v, g / max(g - lo, 1e-5));
  return coded(clamp(v, 0.0, 1.0));
}
in vec2 vUv; out vec4 outColor;
void main(){
  vec3 col = texture(uScene, vUv).rgb;
  if (uShow >= 30) { outColor = uShow == 31 || uShow == 32 ? vec4(film(col * textureLod(uExposureTex, vec2(0.5), 0.0).r * uBias), 0.0) : vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 0.0); return; }
  if (uShow > 12 && uShow < 20) { outColor = vec4(uShow == 17 ? col : pow(max(col, 0.0) / max(max(col.r, max(col.g, col.b)), 1e-6), vec3(1.0 / 2.2)), 0.0); return; }
  if (uShow > 2 && uShow < 20 && uShow != 6 && uShow != 7) { outColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 0.0); return; }
  if (uShow > 0 && uShow < 20 && uShow != 6 && uShow != 7) { outColor = vec4(film(col * textureLod(uExposureTex, vec2(0.5), 0.0).r * uBias), 0.0); return; }
  if (uShow == 20) { outColor = vec4(pow(max(col, 0.0) / max(max(col.r, max(col.g, col.b)), 1e-6), vec3(1.0 / 2.2)), 0.0); return; }
  /* what hangs in the air between the eye and this point */
  { float z_ = textureLod(uDepth, vUv, 0.0).r * 2.0 - 1.0, D_ = uLin.y / min(z_ + uLin.x, -1e-6), dice_ = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGrain, vec2(0.06711056, 0.00583715)))) - 0.5;
    float k_ = air_slice(D_) + dice_ * 0.9; vec4 v = textureLod(uAirSum, vec3(vUv, (k_ - 0.5) / 64.0), 0.0); v = mix(vec4(0.0, 0.0, 0.0, 1.0), v, smoothstep(0.0, 1.0, k_) * (1.0 - uAirOff) * (z_ > 0.99999 ? mix(1.0, K_skyAir, uWooded) : 1.0)); col = col * v.a + v.rgb; }      /* near by the air under trees is clear (09a): what hangs in it hangs between the farther stems */
  /* what the sun strikes glows a little, warm, into what is round it; only light gives it off, so the dark between stays dark */
  { vec3 g_ = texture(uBloom, vUv).rgb * uBloomK; float l_ = dot(col, vec3(0.2126, 0.7152, 0.0722)); col += g_ * vec3(1.06, 1.0, 0.86) * mix(0.25, 1.0, smoothstep(0.004, 0.14, l_)); }
  vec2 eye = textureLod(uExposureTex, vec2(0.5), 0.0).rg;
  if (eye.g > 0.0005) { /* behind leaves the sun shows in a hundred pin-pricks: little of its disc, but each is the whole sun, and the eye is dazzled more than by the share that is seen */
    float in_ = mix(eye.g, pow(eye.g, 0.45) * 0.6 * K_sunVeil, uWooded); vec2 p_ = (vUv - uSunAt.xy) * vec2(uSunAt.z, 1.0); float r_ = length(p_);
    col += flare(vUv) * uSunTint * max(in_, eye.g) * 4.5 + uSunTint * vec3(1.0, 0.94, 0.80) * uWooded * K_sunVeil * in_ * (0.030 * exp(-r_ * 3.2) + 0.05 * exp(-r_ * 9.0)); }
  if (uShow == 23) { outColor = vec4(pow(max(col, 0.0) / max(max(col.r, max(col.g, col.b)), 1e-6), vec3(1.0 / 2.2)), 0.0); return; }
  { float zt_ = textureLod(uDepth, vUv, 0.0).r * 2.0 - 1.0, off_t = uLin.y / min(zt_ + uLin.x, -1e-6), lift_ = mix(mix(K_toneOpen * (1.0 - uRoomy), K_toneLift, uWooded), K_toneLiftFar, uWooded * smoothstep(6.0, 22.0, off_t));      /* the eye makes out what lies in the shade before its feet; between the stems twenty steps off it sees dark. Lifted alike near and far, the depth of every wood was washed out */
    vec2 ab = textureLod(uTone, vUv, 0.0).rg; float here = clamp(log2(max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-5)), -14.0, 8.0), base = ab.x * here + ab.y, far_b = base + 3.4; col *= exp2((here - base) * mix(0.20, K_toneDetail, uWooded) + lift_ * clamp(-3.1 - base, 0.0, 3.4) + K_toneBase * far_b / (1.0 + 0.45 * abs(far_b))); }      /* the eye opens where it looks into broad shade; what the sun strikes it leaves alone */
  if (uShow == 24) { outColor = vec4(pow(max(col, 0.0) / max(max(col.r, max(col.g, col.b)), 1e-6), vec3(1.0 / 2.2)), 0.0); return; }
  /* white balance, before the film: the eye takes most of the hour's own colour for white (whiteOf), in light, not in paint */
  if (uRoomy > 0.0) { vec4 at_ = uBack * vec4(vec3(vUv, textureLod(uDepth, vUv, 0.0).r) * 2.0 - 1.0, 1.0); vec3 w_ = at_.xyz / at_.w; col = (sk_indoors(w_ + normalize(uCamPos - w_) * 0.02) ? uWhite : uWhiteDay * uDayLess) * col * eye.r * uBias; }      /* the day in a window is the day: a room's own white ends at its walls */
  else col = uWhite * col * eye.r * uBias;
  /* By night the eye sees grey: what the moon alone lights has lost two thirds of its colour and leans a little to the cool. What a lamp or a fire lights is bright enough and keeps its own */
  if (uNight > 0.0) { float l_ = dot(col, vec3(0.2126, 0.7152, 0.0722)), dim_ = uNight * (1.0 - smoothstep(0.08, 0.55, l_)) * (1.0 - smoothstep(2.0, 3.6, col.r / max(col.b, 1e-5))); col = mix(col, l_ * vec3(0.88, 0.99, 1.17), 0.56 * dim_);
    /* a poppy is red by day; by night the eye sees it nearly black. Firelight has green in it, a petal has not */ float red_ = uNight * smoothstep(0.36, 0.18, col.g / max(col.r, 1e-5)) * (1.0 - smoothstep(0.25, 0.6, l_)); col = mix(col, l_ * vec3(0.62, 0.58, 0.64), 0.9 * red_); }
  if (uShow == 21) { outColor = vec4(pow(max(col, 0.0) / max(max(col.r, max(col.g, col.b)), 1e-6), vec3(1.0 / 2.2)), 0.0); return; }
  if (K_filmAgx > 0.0) { vec3 raw_ = col; col = mix(sk_print(col), sk_agx(raw_), K_filmAgx); } else
  col = sk_print(col);
  if (uShow == 22) { outColor = vec4(col, 0.0); return; }
  /* carry the moving see-through share on to the temporal pass */
  outColor = vec4(clamp(col, 0.0, 1.0), clamp(1.0 - texture(uScene, vUv).a, 0.0, 1.0));
}`;

  /* 0: light on a doubling scale, and its square; 1: softened; 2: softened, then turned into the line
     (how much to follow the pixel, how much the surroundings) that best tells the broad light here */
  const FS_TONE = `
uniform sampler2D uTex; uniform int uMode; uniform vec2 uStep;
in vec2 vUv; out vec4 outColor;
void main(){
  if (uMode == 0) { float a = 0.0, b = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { float l = clamp(log2(max(dot(textureLod(uTex, vUv + (vec2(x, y) * 2.0 - 3.0) * uStep, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-5)), -14.0, 8.0); a += l; b += l * l; } outColor = vec4(a, b, 0.0, 0.0) / 16.0; return; }
  vec4 s = vec4(0.0); float w = 0.0; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 18.0); s += textureLod(uTex, vUv + uStep * float(i), 0.0) * k; w += k; } s /= w;
  if (uMode == 2) { float v = max(s.y - s.x * s.x, 0.0), a = v / (v + 0.5); s = vec4(a, s.x * (1.0 - a), 0.0, 0.0); }
  outColor = s;
}`;

  /* Temporal anti-aliasing. Every frame the whole picture is shifted by a different part of
     a pixel; here the frames are laid over one another at the screen's own resolution, so
     each screen pixel ends up built from many exact samples. That is what makes grass
     blades, twigs and thatch come out thin, sharp and still instead of stair-stepped or
     smeared. Last frame is found again through the depth, and clamped to what this frame
     shows nearby, so nothing leaves a trail. */
  const FS_TEMPORAL = `
uniform sampler2D uNow, uPast, uLast;      /* uLast: the picture before this one, by itself, not mixed with any older */
uniform highp sampler2D uBefore;      /* the picture before the water: its alpha holds what the wind moved */
uniform highp sampler2D uDepth;
uniform mat4 uThen;      /* from a place in this picture straight to its place in the last */
uniform vec2 uJitter, uWasJitter;
uniform vec2 uLin; uniform vec4 uKeen;      /* how keen the picture is made in the end (present): near at rest, far at rest, near and far on the move */
uniform float uReset, uTake, uTurning; uniform ivec4 uLoom; uniform int uView;      /* uView: what the pass itself sees, for looking at (SK.TAAVIEW, ?taa=): 1 how far each point has moved since the last picture, 2 how far away it is, 3 what became of its past, 4 how the past differs from now */
in vec2 vUv; out vec4 outColor;
/* Bark, shingle and cloth may be drawn keen; a far wood is all edges already and would turn to salt and pepper, and the sky is never touched. Set against the truth in tools/lod_lab */
float keenAt(float z, float go){ float D = uLin.y / min(z * 2.0 - 1.0 + uLin.x, -1e-6); vec2 k = mix(uKeen.xy, uKeen.zw, go); if (z > 0.9999995) return 0.0;
  return (floor(mix(k.x, k.y, smoothstep(40.0, 160.0, abs(D))) / 0.3 + fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) + 0.01) / 3.0; }      /* the sheet holds four steps of it: 0, 0.3, 0.6, 0.9; between them every point throws its own dice */
vec3 toY(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
/* drawn with a few points fewer than the screen has: this picture and the last, each read through the same keen curve where its own points truly fell. Their points lie between one another, so together
   the two hold more of them than the screen does */
vec3 keen(sampler2D t, vec2 uv){
  vec2 size = vec2(textureSize(t, 0)), p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, mid = (c + w2 / w12) / size, low = (c - 1.0) / size, high = (c + 2.0) / size;
  vec4 s = vec4(textureLod(t, vec2(mid.x, low.y), 0.0).rgb, 1.0) * (w12.x * w0.y) + vec4(textureLod(t, vec2(low.x, mid.y), 0.0).rgb, 1.0) * (w0.x * w12.y) + vec4(textureLod(t, mid, 0.0).rgb, 1.0) * (w12.x * w12.y)
         + vec4(textureLod(t, vec2(high.x, mid.y), 0.0).rgb, 1.0) * (w3.x * w12.y) + vec4(textureLod(t, vec2(mid.x, high.y), 0.0).rgb, 1.0) * (w12.x * w3.y);
  return clamp(s.rgb / s.a, 0.0, 1.0);
}
vec3 past(vec2 uv){
  vec2 size = vec2(textureSize(uPast, 0)), p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, mid = (c + w2 / w12) / size, low = (c - 1.0) / size, high = (c + 2.0) / size;
  vec4 s = vec4(texture(uPast, vec2(mid.x, low.y)).rgb, 1.0) * (w12.x * w0.y)
         + vec4(texture(uPast, vec2(low.x, mid.y)).rgb, 1.0) * (w0.x * w12.y)
         + vec4(texture(uPast, mid).rgb, 1.0) * (w12.x * w12.y)
         + vec4(texture(uPast, vec2(high.x, mid.y)).rgb, 1.0) * (w3.x * w12.y)
         + vec4(texture(uPast, vec2(mid.x, high.y)).rgb, 1.0) * (w12.x * w3.y);
  return clamp(s.rgb / s.a, 0.0, 1.0);
}
void main(){
  vec2 size = vec2(textureSize(uNow, 0));
  /* drawn with fewer points than the screen has, a sample speaks only for the screen pixel it fell in */
  float finer = clamp(float(textureSize(uPast, 0).x) / size.x, 1.0, 2.0);
  vec2 at = (vUv + uJitter) * size;                 /* where this pixel's point fell this frame */
  ivec2 here = ivec2(floor(at)), top = ivec2(size) - 1;
  vec3 wide_ = vec3(0.0); float wideW = 0.0; vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
  float weight = 0.0, close_ = 0.0, nearest = 1.0; ivec2 front = here; float near_ = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 t = clamp(here + ivec2(x, y), ivec2(0), top);
    vec3 c = toY(texelFetch(uNow, t, 0).rgb);
    vec2 d = vec2(here + ivec2(x, y)) + 0.5 - at;
    float q = dot(d, d), w = exp(-4.2 * finer * finer * q);
    sum += c * w; weight += w; { float v_ = exp(-1.5 * q); wide_ += c * v_; wideW += v_; } close_ = max(close_, exp(-3.4 * finer * finer * q));
    /* weighed by how near they lie, so what is allowed changes smoothly from one screen pixel to the next and no edge comes out in steps */
    { float g_ = exp(-0.65 * q); m1 += c * g_; m2 += c * c * g_; near_ += g_; }
    float z = texelFetch(uDepth, t, 0).r;
    if (z < nearest) { nearest = z; front = t; }
  }
  vec3 now_ = sum / weight, mean = m1 / near_, spread = sqrt(max(m2 / near_ - mean * mean, 0.0));
  /* movement of whatever is frontmost here, so thin edges keep their history */
  vec2 fuv = (vec2(front) + 0.5) / size;
  /* Not by way of the world: hundreds of metres from its middle the card rounds a place by a hundredth of a pixel, each row of the picture its own way. Added up over fifty pictures that was a whole pixel: a stem at rest wore
     teeth, and everything standing still was a little soft. Both cameras are taken together beforehand, exactly (below), and at rest nothing moves at all */
  vec4 was = uThen * vec4((fuv - uJitter) * 2.0 - 1.0, nearest * 2.0 - 1.0, 1.0);
  vec2 move = (was.xy / was.w * 0.5 + 0.5) - (fuv - uJitter);
  float code = texelFetch(uBefore, front, 0).a;
  float leafy = 0.0;
  if (code > 1.5) { leafy = 1.0; code -= 2.0; vec2 q = (vec2(floor(code / 45.0 + 1e-3), mod(code, 45.0)) - 22.0) / 22.0; move -= sign(q) * q * q * 6.0 / size; }
  vec2 uv = vUv + move;
  if (uReset > 0.5 || was.w <= 0.0 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { vec3 w_ = finer > 1.01 ? wide_ / wideW : now_; w_.x = clamp(w_.x, mean.x - spread.x * 1.2, mean.x + spread.x * 0.9); outColor = vec4(fromY(w_), keenAt(nearest, 1.0)); return; }
  vec3 old_ = toY(past(uv));
  float speed = length(move * vec2(textureSize(uPast, 0)));
  /* in motion there are too few frames to fill every screen pixel: each takes a soft look at this one, or edges break into dots */
  now_ = mix(now_, wide_ / wideW, (1.0 - close_) * 0.6 * smoothstep(0.25, 1.6, speed) * step(1.01, finer));
  /* a single bright point among leaves (a chink of sky that is gone the next frame) is what sparkles while one walks:
     it may be no brighter than its neighbours are */
  { float go_ = smoothstep(0.15, 1.2, speed), y_ = clamp(now_.x, mean.x - spread.x * 1.6, mean.x + spread.x * mix(1.5, 0.85, leafy)), n_ = mix(now_.x, y_, go_); now_.yz *= mix(1.0, n_ / max(now_.x, 1e-3), step(n_, now_.x)); now_.x = n_; }
  /* standing still the past is trusted more widely, so a hair-thin blade that only some
     frames catch stays whole instead of blinking; in motion it is held close to this frame */
  /* Drawn with fewer points than the screen has, the picture is built out of many, on the move as well: there the newest one alone was four blocks for every leaf (owner, 17 December: "as if it were 144p") */
  bool build_ = finer > 1.01; float ask_ = build_ ? max(min(uTake, 0.13), 0.02) : uTake;
  vec3 room = spread * mix(1.8, build_ ? mix(0.95, 1.2, leafy) : 1.0, clamp(speed * 0.35, 0.0, 1.0)) + 0.006, off = old_ - mean, k = abs(off) / room;
  float out_ = max(k.x, max(k.y, k.z));
  if (out_ > 1.0) old_ = mean + off / out_;
  /* trust a new sample more the nearer it fell to this pixel, and when things move */
  float take = mix(ask_ * 0.27 / (finer * finer), ask_, close_) + (build_ ? clamp(speed * 0.010, 0.0, 0.16) : clamp(speed * 0.05, 0.0, 0.4));
  /* light worked out at this very point counts for more than light the weave carried here (07, THE LOOM): at rest every point has its own turn, and what is gathered is the truth and not its neighbours' */
  if (uLoom.x > 1) { ivec2 l_ = (here - uLoom.zw) & 1; float still_ = 1.0 - smoothstep(0.05, 0.5, speed); 
    /* Not along an edge: there what counts is where the edge ran, and every picture knows that, whoever worked out its light. Given the louder voice, each of the four points in a block listened to its own three or four of the
       sixteen pictures, and a board against a dark gap came out with teeth, one row in, one row out */
    float edge_ = smoothstep(0.20, 0.45, spread.x / (mean.x + 0.02)); take *= mix(1.0, l_.x + l_.y == 0 ? 2.6 : 0.47, still_ * step(uTake, 0.3) * (1.0 - edge_)); }
  /* a crown is thousands of leaves sliding over one another: laid over many frames while one walks past
     it turns to wool. There the newest frame counts for more than half, and each leaf keeps its edge */
  take += leafy * smoothstep(0.6, 4.0, speed) * (build_ ? 0.04 : 0.1);
  /* falling water, spray and smoke change every frame: showing mostly the newest picture
     keeps their streaks and drops sharp instead of turning them to silk */
  float moving = smoothstep(0.04, 0.4, texelFetch(uNow, clamp(here, ivec2(0), top), 0).a);
  take = mix(take, 0.72, moving);
  /* while the head turns, the past is laid over the present again and again and goes soft: then the newest counts for half and more, and the one before only rounds off the steps */
  if (!build_) take = mix(take, mix(0.36, 0.48, leafy), uTurning);
  vec3 whole_ = mix(old_, now_, take);
  /* ON THE MOVE (after SMAA T2x, Jimenez, Sousa and others 2012, as CryEngine has it): laid over and over, the past goes soft like a drawing traced ten times. So this picture,
     and the one before it alone, each taken half a pixel apart, found again where it lay then and thrown away where it no longer fits. Standing, sixteen are gathered as before and stay still */
  float go2_ = build_ ? 0.0 : max(smoothstep(0.35, 1.5, speed), uTurning);
  if (go2_ > 0.0) {
    vec2 px_ = 1.0 / size; bool few_ = finer > 1.01; vec3 sharp_ = toY(few_ ? keen(uNow, vUv + uJitter) : texelFetch(uNow, ivec2(vUv * size), 0).rgb), last_ = toY(few_ ? keen(uLast, uv + uWasJitter) : texture(uLast, uv).rgb);      /* a quarter of a pixel to one side now, to the other before: neither is bent back into place, for that would blur it; the two together lie true */
    /* leaves finer than a pixel: a lone bright or black point is no leaf but chance. It is held to what its neighbours allow, and shares a little with them */
    { float y_ = clamp(sharp_.x, mean.x - spread.x * 1.05, mean.x + spread.x * 1.05); sharp_.yz *= y_ > 1e-3 ? clamp(y_ / max(sharp_.x, 1e-3), 0.0, 1.6) : 1.0; sharp_.x = y_; sharp_ = mix(sharp_, wide_ / wideW, few_ ? 0.18 : 0.42); }
    vec3 lim = spread * 0.95 + 0.006, o2 = last_ - mean, k2 = abs(o2) / lim; float m_ = max(k2.x, max(k2.y, k2.z)); if (m_ > 1.0) last_ = mean + o2 / m_;
    float fit = 1.0 - smoothstep(0.06, 0.30, abs(last_.x - sharp_.x) / (max(last_.x, sharp_.x) + 0.06)); whole_ = mix(whole_, mix(sharp_, last_, mix(0.36, 0.5, fit)), go2_);
  }
  if (uView == 1) { vec2 m_ = move * vec2(textureSize(uPast, 0)); outColor = vec4(0.5 + m_.x * 0.05, 0.5 + m_.y * 0.05, leafy * 0.6, 0.0); return; }      /* grey: at rest; redder: moved right, greener: moved up, ten points to the full; blue: a leaf, whose own sway is counted in */
  if (uView == 2) { float D_ = abs(uLin.y / min(nearest * 2.0 - 1.0 + uLin.x, -1e-6)); outColor = vec4(vec3(1.0 - exp(-D_ * 0.04)), 0.0); return; }      /* the nearest of the nine points about: black at the eye, white far off */
  if (uView == 3) { outColor = vec4(clamp(out_ - 1.0, 0.0, 1.0), take, go2_, 0.0); return; }      /* red: the past lay outside what its neighbours allow and was pulled back; green: how much the new picture counts; blue: the two-picture way of the move */
  if (uView == 4) { outColor = vec4(abs(fromY(old_) - fromY(now_)) * 4.0, 0.0); return; }
  outColor = vec4(clamp(fromY(whole_), 0.0, 1.0), keenAt(nearest, max(smoothstep(0.35, 1.5, speed), uTurning)));
}`;

  /* The sharp alternative: FXAA 3.11's quality path (T. Lottes) on the finished picture.
     Only this frame is used, so nothing smears in motion and nothing softens over time; the
     four real samples per pixel do the hard part, and this smooths the steps that are left.
     Its sub-pixel softening is held low (SUBPIX), as that is the part that blurs */
  const FS_FXAA = `
uniform float uLone; uniform sampler2D uTex;
in vec2 vUv; out vec4 outColor;
const float SUBPIX = 0.12;
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float at(vec2 uv){ return luma(textureLod(uTex, uv, 0.0).rgb); }
void main(){
  vec2 px = 1.0 / vec2(textureSize(uTex, 0));
  vec4 whole = textureLod(uTex, vUv, 0.0); vec3 here = whole.rgb;      /* alpha says what is falling water or smoke: it goes through as it is */
  float M = luma(here);
  float N = at(vUv + vec2(0.0, px.y)), S = at(vUv - vec2(0.0, px.y)), E = at(vUv + vec2(px.x, 0.0)), W = at(vUv - vec2(px.x, 0.0));
  float lo = min(M, min(min(N, S), min(E, W))), hi = max(M, max(max(N, S), max(E, W)));
  float range = hi - lo;
  if (range < max(0.0312, hi * 0.125)) { outColor = whole; return; }
  float NE = at(vUv + px), SW = at(vUv - px), NW = at(vUv + vec2(-px.x, px.y)), SE = at(vUv + vec2(px.x, -px.y));
  /* A chink between two shingles, narrower than a point of the screen: in one picture it fills a whole point with black, in the next none, and a roof one walks past crawled with dots. What is darker or lighter than
     all eight around it is chance and not a thing: it takes the share it truly has, a small one, and the rest from them */
  if (uLone > 0.0) { float lo8 = min(min(min(N, S), min(E, W)), min(min(NE, SW), min(NW, SE))), hi8 = max(max(max(N, S), max(E, W)), max(max(NE, SW), max(NW, SE))), off_ = M < lo8 ? lo8 - M : M > hi8 ? M - hi8 : 0.0;
    if (off_ > 0.0) { vec3 r_ = (2.0 * (textureLod(uTex, vUv + vec2(0.0, px.y), 0.0).rgb + textureLod(uTex, vUv - vec2(0.0, px.y), 0.0).rgb + textureLod(uTex, vUv + vec2(px.x, 0.0), 0.0).rgb + textureLod(uTex, vUv - vec2(px.x, 0.0), 0.0).rgb) + textureLod(uTex, vUv + px, 0.0).rgb + textureLod(uTex, vUv - px, 0.0).rgb + textureLod(uTex, vUv + vec2(-px.x, px.y), 0.0).rgb + textureLod(uTex, vUv + vec2(px.x, -px.y), 0.0).rgb) / 12.0;
      outColor = vec4(mix(here, r_, uLone * smoothstep(0.0, 0.06, off_)), whole.a); return; } }
  float across = abs(NW + SW - 2.0 * W) + 2.0 * abs(N + S - 2.0 * M) + abs(NE + SE - 2.0 * E);
  float upright = abs(NW + NE - 2.0 * N) + 2.0 * abs(W + E - 2.0 * M) + abs(SW + SE - 2.0 * S);
  bool flat_ = across >= upright;                 /* the edge lies level */
  float a = flat_ ? S : W, b = flat_ ? N : E;
  float ga = abs(a - M), gb = abs(b - M);
  float stride = flat_ ? px.y : px.x;
  float middle = 0.5 * ((ga >= gb ? a : b) + M), enough = 0.25 * max(ga, gb);
  if (ga >= gb) stride = -stride;
  vec2 start = vUv + (flat_ ? vec2(0.0, 0.5 * stride) : vec2(0.5 * stride, 0.0));
  vec2 along = flat_ ? vec2(px.x, 0.0) : vec2(0.0, px.y);
  /* walk both ways along the edge to find where it ends */
  const float PACE[9] = float[9](1.0, 1.0, 1.5, 2.0, 2.0, 2.0, 2.0, 4.0, 8.0);
  vec2 p1 = start, p2 = start;
  float e1 = 0.0, e2 = 0.0;
  bool d1 = false, d2 = false;
  for (int i = 0; i < 9; i++) {
    if (!d1) { p1 -= along * PACE[i]; e1 = at(p1) - middle; d1 = abs(e1) >= enough; }
    if (!d2) { p2 += along * PACE[i]; e2 = at(p2) - middle; d2 = abs(e2) >= enough; }
    if (d1 && d2) break;
  }
  float r1 = flat_ ? vUv.x - p1.x : vUv.y - p1.y, r2 = flat_ ? p2.x - vUv.x : p2.y - vUv.y;
  bool first = r1 < r2;
  float shift = 0.5 - min(r1, r2) / max(r1 + r2, 1e-6);
  if (((first ? e1 : e2) < 0.0) == (M < middle)) shift = 0.0;
  /* a lone bright or dark pixel is eased a little too */
  float round_ = (2.0 * (N + S + E + W) + NW + NE + SW + SE) / 12.0;
  float lone = clamp(abs(round_ - M) / range, 0.0, 1.0);
  lone = lone * lone * (3.0 - 2.0 * lone);
  shift = max(shift, lone * lone * SUBPIX);
  vec2 take = vUv + (flat_ ? vec2(0.0, shift * stride) : vec2(shift * stride, 0.0));
  outColor = vec4(textureLod(uTex, take, 0.0).rgb, whole.a);
}`;

  /* EDGES BY SHAPE, WHOLE (the idea of morphological smoothing: Reshetov 2009, Jimenez and others 2012; written here from the idea, the covered share worked out and not looked up in a table).
     Three looks: where light steps from one point to the next; how long each step runs and which way its ends turn, so how much of every point the true slanted edge covers; and the points mixed in that share.
     What is no edge is not touched at all, so bark, thatch and cloth keep every point */
  const FS_STEP = `
uniform sampler2D uTex; uniform float uLeast; in vec2 vUv; out vec4 outColor;
float lu(ivec2 p){ return dot(texelFetch(uTex, clamp(p, ivec2(0), textureSize(uTex, 0) - 1), 0).rgb, vec3(0.2126, 0.7152, 0.0722)); }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float c = lu(p), l = lu(p - ivec2(1, 0)), b = lu(p - ivec2(0, 1)); vec2 d = abs(vec2(l, b) - c), e = step(vec2(uLeast), d); if (e.x + e.y == 0.0) discard;
  float r = lu(p + ivec2(1, 0)), t = lu(p + ivec2(0, 1)), ll = lu(p - ivec2(2, 0)), bb = lu(p - ivec2(0, 2)); vec2 m = max(d, max(abs(vec2(r, t) - c), abs(vec2(l - ll, b - bb)))); e *= step(0.5 * max(m.x, m.y), d); outColor = vec4(e, 0.0, 1.0); }`;
  const FS_SHARE = `
uniform sampler2D uEdge; in vec2 vUv; out vec4 outColor; const int FAR = 12;
float ed(ivec2 p, int k){ return p.x < 0 || p.y < 0 ? 0.0 : texelFetch(uEdge, p, 0)[k]; }
/* half of a leaning edge, from its end (height s, half a point up or down) to the middle where it crosses: the part of it over this one point */
float lean(float s, float from, float L){ float h = 0.5 * L, a = min(from, h), b = min(from + 1.0, h); return s * ((b - a) - (b * b - a * a) / L) * 0.5; }
/* an edge between p and the point beyond it (one less along g); it runs along a */
vec2 share(ivec2 p, ivec2 a, ivec2 g, int k, int o){
  int n = 0, m = 0; for (; n < FAR; n++) { if (ed(p - a * (n + 1), k) < 0.5 || ed(p - a * n, o) + ed(p - a * n + g, o) > 0.5) break; } for (; m < FAR; m++) { if (ed(p + a * (m + 1), k) < 0.5 || ed(p + a * (m + 1), o) + ed(p + a * (m + 1) + g, o) > 0.5) break; }
  ivec2 q1 = p - a * n, q2 = p + a * (m + 1); float s1 = ed(q1, o) - ed(q1 + g, o), s2 = ed(q2, o) - ed(q2 + g, o), L = float(n + m + 1);
  float v = lean(s1, float(n), L) + lean(s2, float(m), L); return vec2(max(v, 0.0), max(-v, 0.0)); }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec2 e = texelFetch(uEdge, p, 0).rg; if (e.x + e.y < 0.5) discard; vec4 w = vec4(0.0);
  if (e.g > 0.5) w.rg = share(p, ivec2(1, 0), ivec2(0, -1), 1, 0); if (e.r > 0.5) w.ba = share(p, ivec2(0, 1), ivec2(-1, 0), 0, 1); outColor = w; }`;
  const FS_MIX = `
uniform sampler2D uTex, uShare; in vec2 vUv; out vec4 outColor;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(uTex, 0) - 1; vec4 c = texelFetch(uTex, p, 0), w = texelFetch(uShare, p, 0); float t = texelFetch(uShare, min(p + ivec2(0, 1), top), 0).g, r = texelFetch(uShare, min(p + ivec2(1, 0), top), 0).a;
  vec4 k = vec4(t, w.r, r, w.b); float most = max(max(k.x, k.y), max(k.z, k.w)); if (most < 0.004) { outColor = c; return; }
  vec2 tx = 1.0 / vec2(top + 1); vec3 a, b; float ka, kb; if (max(k.x, k.y) >= max(k.z, k.w)) { ka = k.x; kb = k.y; a = textureLod(uTex, vUv + vec2(0.0, ka * tx.y), 0.0).rgb; b = textureLod(uTex, vUv - vec2(0.0, kb * tx.y), 0.0).rgb; } else { ka = k.z; kb = k.w; a = textureLod(uTex, vUv + vec2(ka * tx.x, 0.0), 0.0).rgb; b = textureLod(uTex, vUv - vec2(kb * tx.x, 0.0), 0.0).rgb; }
  outColor = vec4((a * ka + b * kb) / (ka + kb), c.a); }`;

  /* to the screen, pixel for pixel: contrast-adaptive sharpening brings the fine grain of leaves,
     thatch and bark back without haloes; a whisper of dither hides banding in the sky */
  /* the finished picture, point for point. What is shown has been drawn: nothing is ever made up between two pictures */
  const FS_PRESENT = `
uniform sampler2D uTex; uniform float uSharp, uTime, uOwn, uBright;      /* uOwn: each point carries how keen it may be (FS_TEMPORAL, keenAt) */
in vec2 vUv; out vec4 outColor;
void main(){
  vec2 t = 1.0 / vec2(textureSize(uTex, 0)), at_ = vUv; vec4 c_ = texture(uTex, at_); vec3 c = c_.rgb;
  vec3 n = texture(uTex, at_ + vec2(0.0, t.y)).rgb, s = texture(uTex, at_ - vec2(0.0, t.y)).rgb;
  vec3 e = texture(uTex, at_ + vec2(t.x, 0.0)).rgb, w = texture(uTex, at_ - vec2(t.x, 0.0)).rgb;
  vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
  vec3 room = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, vec3(1e-4)), 0.0, 1.0));
  /* never past this: what is below is divided by 1 + 4k, and a picture built from few points asked for so much that it came to nought and under. Every point near by then jumped between black and a pure colour:
     the glitter on Medium and on the phone (17 December). Ultra never came near it */
  vec3 k = -room * min(0.185 * uSharp * (uOwn > 0.5 ? c_.a * 0.9 : 1.0), 0.185);
  vec3 col = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(0.06711056, 0.00583715))));
  col *= 1.0 - smoothstep(0.42, 0.95, length((vUv - 0.5) * vec2(0.909, 1.028))) * 0.10;      /* the lens, not the valley: it belongs to the screen and does not turn with the picture */
  if (uBright != 1.0) col = pow(col, vec3(1.0 / uBright));
  outColor = vec4(col + (grain - 0.5) / 255.0, 1.0);
}`;

  SK.createPost = (gl) => {
    const program = (fs, name) => new SK.Program(gl, SK.GLSL_FULLSCREEN_VS, fs, name);
    let ao = null, aoOwn = null, atrous = null, ownWas = false, ownRound = 0, atrousTurn = 0, halve = null, eight = null, fourth = null;
    const corners = (own) => { if (!(own ? aoOwn : ao)) { if (own) { aoOwn = program(fsAO(true), 'ambient-occlusion-own'); atrous = program(FS_ATROUS, 'occlusion-atrous'); } else ao = program(fsAO(false), 'ambient-occlusion'); } if (!halve) { halve = program(FS_HALF, 'distance-half'); eight = program(FS_EIGHTH, 'distance-eighth'); fourth = program(FS_QUARTER, 'light-quarter'); } };
    const aoBlur = program(FS_AO_BLUR, 'occlusion-blur');
    const desk_ = (n) => SK.LIGHT.values[SK.LIGHT.names.indexOf(n)], HALO_ = () => desk_('leafHalo');
    const down = program(FS_DOWN, 'bloom-down');
    const up = program(FS_UP, 'bloom-up');
    const lum = program(FS_LUM, 'luminance');
    const adapt = program(FS_ADAPT, 'eye-adaptation');
    const final = program(FS_FINAL, 'grade');
    const present = program(FS_PRESENT, 'present');
    const temporal = program(FS_TEMPORAL, 'temporal'), tone = program(FS_TONE, 'local-light');
    const fxaa = program(FS_FXAA, 'fxaa');
    let shape = null, edgeT = null, shareT = null;
    /* from one sheet to another, its steps made smooth by their shape */
    const smooth_ = (from, to) => {
      if (!shape) shape = [program(FS_STEP, 'edges-step'), program(FS_SHARE, 'edges-share'), program(FS_MIX, 'edges-mix')];
      if (!edgeT || edgeT.w !== from.w || edgeT.h !== from.h) { if (edgeT) { drop(edgeT); drop(shareT); } edgeT = target(from.w, from.h, true); shareT = target(from.w, from.h, true); }
      for (const t of [edgeT, shareT]) { into(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      into(edgeT); bind(8, from.tex); shape[0].use().set('uTex', 8).set('uLeast', SK.EDGE || 0.05); triangle();
      into(shareT); bind(9, edgeT.tex); shape[1].use().set('uEdge', 9); triangle();
      into(to); bind(9, shareT.tex); shape[2].use().set('uTex', 8).set('uShare', 9); triangle(); bind(9, null);
    };
    let wasJitter = [0, 0]; let calm_ = 1;      /* pictures since the head came to rest: the first stands alone, each next has an equal share, so nothing soft is left over from the turn */
    let shown = null;
    let air = null;
    let mips = [], aoA = null, aoB = null, toneA = null, toneB = null, half = null, eighth = null, quarter = null, graded = null, smoothed = null, lastOne = null;
    /* last frame's occlusion and the camera it was measured with, for this frame's lighting */
    const seen = { tex: null, viewProj: SK.m4.create(), ready: false };
    /* the picture built up over past frames, at the screen's own resolution */
    let trail = [], turn = 0, trailReady = false;
    const pastViewProj = SK.m4.create(), nowInverse = new Float64Array(16), then_ = new Float32Array(16);
    const deep = (w, h) => {
      gl.activeTexture(gl.TEXTURE15);
      const tex = SK.glx.texture(gl, { internal: gl.RGB10_A2, format: gl.RGBA, type: gl.UNSIGNED_INT_2_10_10_10_REV, width: w, height: h });
      gl.bindTexture(gl.TEXTURE_2D, null);
      const fbo = SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0));
      return { tex, fbo, w, h };
    };
    const invProj = SK.m4.create(), invViewProj = SK.m4.create();
    const empty = gl.createVertexArray();
    const target = (w, h, plain) => {
      gl.activeTexture(gl.TEXTURE15);
      const tex = SK.glx.texture(gl, plain ? { width: w, height: h } : { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, width: w, height: h });
      gl.bindTexture(gl.TEXTURE_2D, null);
      const fbo = SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0));
      return { tex, fbo, w, h };
    };
    const metres = (w, h) => {
      gl.activeTexture(gl.TEXTURE15); const tex = SK.glx.texture(gl, { internal: gl.R32F, format: gl.RED, type: gl.FLOAT, width: w, height: h, filter: gl.NEAREST }); gl.bindTexture(gl.TEXTURE_2D, null);
      return { tex, fbo: SK.glx.framebuffer(gl, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)), w, h };
    };
    const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (t.three) gl.deleteFramebuffer(t.three); } };
    const pair = (w, h) => {
      gl.activeTexture(gl.TEXTURE15); const tex = SK.glx.texture(gl, { target: gl.TEXTURE_2D_ARRAY, internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, width: w, height: h, depth: 4 }); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      const [fbo, three] = [4, 3].map((n) => SK.glx.framebuffer(gl, () => { const on = Array.from({ length: n }, (_, i) => gl.COLOR_ATTACHMENT0 + i); on.forEach((a, i) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, tex, 0, i)); gl.drawBuffers(on); }));      /* three sheets for the even blur, all four for what keeps its own time */
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fbo, three, w, h };
    };
    const lumTarget = target(64, 64);
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D, lumTarget.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    const exposure = [target(1, 1), target(1, 1)];
    let eye = 0, eyeReady = false;
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const into = (t, three) => { gl.bindFramebuffer(gl.FRAMEBUFFER, three ? t.three : t.fbo); gl.viewport(0, 0, t.w, t.h); };
    const triangle = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    /* the sun as the camera sees it: rows of the view matrix are its right, up and back */
    const viewSun = (frame) => { const v = frame.view, d = frame.sky && frame.sky.sunDir; return !v || !d ? [9, 0, 0] : [v[0] * d[0] + v[4] * d[1] + v[8] * d[2], v[1] * d[0] + v[5] * d[1] + v[9] * d[2], v[2] * d[0] + v[6] * d[1] + v[10] * d[2]]; };

    /* where the sun stands in the picture, and how far it counts (it fades at the frame's edge) */
    const sunOnScreen = (frame) => {
      const v = viewSun(frame), p = frame.proj; if (v[2] >= -0.02) return [0, 0, 0];
      const x = (v[0] * p[0] + v[2] * p[8]) / -v[2], y = (v[1] * p[5] + v[2] * p[9]) / -v[2];
      return [x * 0.5 + 0.5, y * 0.5 + 0.5, Math.max(0, Math.min(1, (1.04 - Math.max(Math.abs(x), Math.abs(y))) / 0.07))];
    };

    return {
      /* The programs of the corner shade and of the air were made at the first picture, and the page stood still for five seconds while the driver compiled them. Made at the end of loading
         instead, they are compiled beside everything else (99-main calls this before it waits for the shaders) */
      early() { corners(desk_('ownCorner') > 0.5); if (!air) air = SK.createAir(gl); if (air.early) air.early(); },
      occlusion: () => seen,
      /* how far the eye has opened */
      eyeNow() { const a = new Float32Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, exposure[eye].fbo); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return a[0]; }, eyeSees() { const a = new Float32Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, exposure[eye].fbo); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return Array.from(a); },
      resize(w, h) {
        trail.forEach(drop); trail = []; trailReady = false;
        [...mips, aoA, aoB, graded, smoothed, lastOne, toneA, toneB, half, eighth, quarter].forEach(drop); lastOne = null;
        mips = []; smoothed = null;
        let mw = w, mh = h;
        for (let i = 0; i < LEVELS; i++) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); mips.push(target(mw, mh)); }
        aoA = pair(Math.max(1, w >> 1), Math.max(1, h >> 1));
        aoB = pair(Math.max(1, w >> 1), Math.max(1, h >> 1));
        half = metres(Math.max(1, w >> 1), Math.max(1, h >> 1)); eighth = metres(Math.max(1, w >> 3), Math.max(1, h >> 3)); quarter = target(Math.max(1, w >> 2), Math.max(1, h >> 2));
        toneA = target(Math.max(1, w >> 3), Math.max(1, h >> 3)); toneB = target(toneA.w, toneA.h);
        graded = target(w, h, true);
        seen.tex = aoA.tex; seen.ready = false;
        shown = null;
      },
      /* the last finished picture to the screen, as it looks from where the eye is now. With the eye where it was, it is
         that picture itself, point for point */
      show(time, outW, outH) {
        if (!shown || (SK.PERF && SK.PERF.noPresent)) return false;
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(empty); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, outW, outH);
        /* The keenness was set by eye on a screen of two points to the CSS pixel, where a point is too small to see. On an ordinary desktop screen (one to one, 1440p) the same picture reads as soft (owner, 18 December):
           there it is made half as keen again, less in between. Measured on the high road, edges per point: 26.8 -> about 32; the menu's own measure is laid on top as before */
        const plain_ = 1 + 0.5 * Math.min(1, Math.max(0, 2 - (window.devicePixelRatio || 1)));
        bind(14, shown.tex); present.use().set('uTex', 14).set('uSharp', shown.sharp * plain_ * (SK.KEENNESS === undefined ? 1 : SK.KEENNESS)).set('uBright', SK.BRIGHT || 1).set('uOwn', shown.own ? 1 : 0).set('uTime', time); triangle(); bind(14, null); gl.bindVertexArray(null); return true;
      },
      *run(scene, frame, engine, outW, outH) {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(empty);
        for (let u = 8; u < 15; u++) bind(u, null);
        /* occlusion in corners and under things; the next frame's lighting reads it */
        const PF = SK.PERF || {}, mark = engine.prof.mark; mark('corner shade'); const reuseAO = seen.ready && !frame.cut && !frame.moves && (frame.tick & 1) === 1;      /* at rest every second picture will do; on the move it must be the last one */
        if (reuseAO) { /* last frame's still stands */ } else if (frame.occlusion && !PF.noAO) {
          SK.m4.invert(invProj, frame.proj);
          const own = desk_('ownCorner') > 0.5;
          corners(own);
          bind(8, scene.depth); into(half); halve.use().set('uDepth', 8).set('uDeep', [frame.proj[10], frame.proj[14]]); triangle();
          bind(13, half.tex); into(eighth); eight.use().set('uHalf', 13); triangle();
          bind(9, scene.color); into(quarter); fourth.use().set('uTex', 9); triangle(); bind(14, eighth.tex);
          into(own ? aoB : aoA, !own); const was_ = ao; if (own) ao = aoOwn;
          ao.use(); engine.bindFrame(ao); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); bind(9, quarter.tex); ao.set('uLitNow', 9).set('uHalf', 13).set('uEighth', 14); { const n = SK.NOGATHER ? null : engine.world.seen; engine.lighting.bindTextures(engine.sky, null, engine.world); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, n ? n.source : null); bind(11, n ? n.floor : null); bind(12, n ? n.land : null); ao.set('uNetLit', 10).set('uNetFloor', 11).set('uNetLand', 12).set('uNetAt', n ? n.at : [0, 0, 0, 0]); }
          ao.set('uInvViewProj', SK.m4.invert(invViewProj, frame.viewProj) || invViewProj).set('uDepth', 8).set('uLens', [2 / frame.proj[0], 2 / frame.proj[5], (frame.proj[8] - 1) / frame.proj[0], (frame.proj[9] - 1) / frame.proj[5]]).set('uDeep', [frame.proj[10], frame.proj[14]]).set('uRadius', 0.6).set('uProjScale', frame.proj[5] * 0.5).set('uProjM', frame.proj).set('uSunView', SK.on('contact') ? viewSun(frame) : [9, 0, 0]);
          if (own) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, aoA.tex); ownRound = (ownRound + 0.6180339887) % 1; ao.set('uRound', ownRound).set('uKept', ownWas && seen.ready && !frame.cut ? 1 : 0).set('uLong', desk_('cornerLong')); }
          triangle(); ao = was_;
          gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, null); bind(11, null); bind(12, null); bind(13, null); bind(14, null); engine.lighting.unbindShadow(); aoBlur.use().set('uTex', 8);
          bind(9, null); bind(8, null); const layers = (t) => { gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); };
          if (own) { atrous.use().set('uTex', 8).set('uEnough', 12); atrousTurn = (atrousTurn + 1) % 3; for (const [a, b, n] of SK.ATROUS3 || !ownWas || !seen.ready || frame.cut ? [[aoB, aoA, 1], [aoA, aoB, 2], [aoB, aoA, 4]] : [[aoB, aoA, [1, 2, 4][atrousTurn]]]) { layers(a.tex); into(b); atrous.set('uApart', n); triangle(); } layers(null); }
          else {
          layers(aoA.tex); into(aoB, true); aoBlur.set('uStep', [1, 0]); triangle();
          layers(aoB.tex); into(aoA, true); aoBlur.set('uStep', [0, 1]); triangle(); layers(null); } ownWas = own;
          for (let u = 0; u < 8; u++) bind(u, null);
          seen.viewProj.set(frame.viewProj); seen.ready = true; seen.tex = aoA.tex;
        } else seen.ready = false;
        mark('air'); if (!air) air = SK.createAir(gl);      /* both made already by early(), unless nobody called it */
        engine.lighting.bindTextures(engine.sky, null, engine.world); air.run(frame, engine); engine.lighting.unbindShadow(); for (let u = 0; u < 8; u++) bind(u, null);
        yield reuseAO ? 0.8 : 7; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(empty);
        mark('bloom'); if (!PF.noBloom) {
        down.use().set('uTex', 8);
        let src = { tex: scene.color, w: engine.size[0], h: engine.size[1] };
        for (let i = 0; i < LEVELS; i++) {
          bind(8, src.tex);
          into(mips[i]);
          down.set('uTexel', [1 / src.w, 1 / src.h]).set('uThreshold', i === 0 ? frame.bloomThreshold : 0).set('uLeafHalo', [0.014 * (frame.sky.sun[0] * 0.2126 + frame.sky.sun[1] * 0.7152 + frame.sky.sun[2] * 0.0722) + 1e-4, HALO_() * (frame.wooded || 0)]);
          triangle();
          src = mips[i];
        }
        up.use().set('uTex', 8);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = LEVELS - 1; i > 0; i--) {
          bind(8, mips[i].tex);
          into(mips[i - 1]);
          up.set('uTexel', [1 / mips[i].w, 1 / mips[i].h]).set('uWeight', 0.8);
          triangle();
        }
        gl.disable(gl.BLEND); }
        mark('exposure'); bind(8, scene.color);
        into(lumTarget);
        lum.use().set('uTex', 8);
        triangle();
        bind(8, lumTarget.tex);
        gl.generateMipmap(gl.TEXTURE_2D);
        const next = 1 - eye;
        into(exposure[next]);
        const sunAt = sunOnScreen(frame);
        bind(9, exposure[eye].tex); bind(10, scene.depth); bind(11, scene.color);
        adapt.use().set('uRoomy', SK.indoor ? SK.indoor.k : 0).set('uWooded', frame.wooded || 0).set('uLowSun', frame.sky.sunDir ? 1 - SK.smooth(0.25, 0.5, frame.sky.sunDir[1]) : 0).set('uAway', frame.sky.sunDir && frame.view ? (frame.woodish || 0) * SK.smooth(0.35, -0.55, -(frame.view[2] * frame.sky.sunDir[0] + frame.view[6] * frame.sky.sunDir[1] + frame.view[10] * frame.sky.sunDir[2])) : 0).set('uLum', 8).set('uPrev', 9).set('uTop', 6).set('uDepth', 10).set('uScene', 11).set('uSunAt', sunAt.slice(0, 3)).set('uSunSize', [0.014 * frame.proj[0] * 0.5, 0.014 * frame.proj[5] * 0.5]).set('uFlareRate', frame.snapExposure || frame.cut ? 1 : 1 - Math.exp(-Math.max(frame.dt, 1 / 120) * 12)).set('uRate', SK.SHOW > 5 ? 0 : eyeReady && !frame.snapExposure ? 1 - Math.exp(-Math.max(frame.dt, 1 / 60) * 1.7) : 1);
        triangle();
        eye = next; eyeReady = true;

        /* the eye does not take one exposure for the whole view: it looks into the shade and opens,
           looks at the clouds and closes. The broad light and dark of the picture is found apart from
           its detail (a guided filter, so it never bleeds over an edge) and only that is evened out */
        mark('evening out'); if (!PF.noTone) { tone.use().set('uTex', 8).set('uMode', 0); bind(8, scene.color); into(toneA); tone.set('uStep', [1 / engine.size[0], 1 / engine.size[1]]); triangle();
        const soft = (from, to, x, y, mode) => { bind(8, from.tex); into(to); tone.set('uMode', mode).set('uStep', [x / from.w, y / from.h]); triangle(); };
        soft(toneA, toneB, 1.6, 0, 1); soft(toneB, toneA, 0, 1.6, 2); soft(toneA, toneB, 1.6, 0, 1); soft(toneB, toneA, 0, 1.6, 1); }
        mark('grade'); into(graded); bind(13, toneA.tex); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, air.texture);
        bind(8, scene.color); bind(9, mips[0].tex); bind(11, scene.depth); bind(12, exposure[eye].tex);
        final.use(); engine.lighting.rooms(final, frame); final.set('uNight', (SK.noNight ? 0 : 1) * Math.max(frame.sky.stars || 0, 0.5 * (frame.sky.dusk || 0)) * (1 - 0.7 * (SK.indoor ? SK.indoor.k : 0))).set('uDayLess', SK.indoor && SK.indoor.k ? Math.pow(Math.max(1, SK.roomEye || 1), -0.65 * SK.indoor.k) : 1).set('uRoomy', SK.indoor ? SK.indoor.k : 0).set('uLowSun', frame.sky.sunDir ? 1 - SK.smooth(0.25, 0.5, frame.sky.sunDir[1]) : 0).set('uShow', SK.CHECK ? 3 : SK.SHOW || 0).set('uAirSum', 10).set('uGrain', (frame.tick % 32) * 5.588238).set('uTone', 13).set('uScene', 8).set('uBloom', 9).set('uDepth', 11).set('uExposureTex', 12)
          .set('uSunAt', [sunAt[0], sunAt[1], frame.proj[5] / frame.proj[0]]).set('uSunTint', frame.sky.sunDir ? frame.sky.sun.map((v) => v * (!SK.on('flare') ? 0 : frame.flare === undefined ? 1 : frame.flare)) : [0, 0, 0]).set('uAirOff', SK.on('air') ? 0 : 1).set('uBloomK', SK.on('bloom') ? frame.bloom : 0).set('uBias', frame.exposure).set('uWooded', frame.wooded || 0).set('uWhiteDay', whiteDay(SK.WHITE || frame.sky.white || [1, 1, 1])).set('uCamPos', frame.camPos).set('uBack', SK.m4.invert(invViewProj, frame.viewProj) || invViewProj).set('uWhite', whiteOf(((w, k) => (k > 0 ? w.map((v, i) => +(v + (SK.ROOM.white[i] - v) * k).toFixed(3)) : w))(SK.WHITE || frame.sky.white || [1, 1, 1], SK.indoor ? SK.indoor.k : 0))).set('uLin', [frame.proj[10], frame.proj[14]]);
        if (!PF.noGrade) triangle(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, null);
        const toScreen = (tex, sharp, own) => { shown = { tex, sharp, own }; };
        if (SK.AA === 'nic') { trailReady = false; toScreen(graded.tex, 0); return; }      /* bare, for the laboratory: many of these laid over one another are the truth (tools/lod_lab) */
        if (PF.noTemporal) { trailReady = false; toScreen(graded.tex, SK.SHARP === undefined ? 0.35 : SK.SHARP, false); return; }
        if (frame.aa === 'tvar') { mark('edges by shape'); if (!smoothed) smoothed = target(graded.w, graded.h, true); smooth_(graded, smoothed); trailReady = false; toScreen(smoothed.tex, SK.SHARP === undefined ? 0.35 : SK.SHARP); return; }
        if (frame.aa === 'fxaa') {
          if (!smoothed) smoothed = target(graded.w, graded.h, true);
          into(smoothed);
          bind(8, graded.tex); bind(9, null); bind(10, null); bind(11, null); bind(12, null);
          fxaa.use().set('uTex', 8).set('uLone', SK.LONE === undefined ? 0.8 : SK.LONE);
          triangle();
          trailReady = false;
          toScreen(smoothed.tex, 0.55);
          return;
        }
        { const few = engine.size[0] < outW, tw = few ? outW : graded.w, th = few ? outH : graded.h; if (!trail.length || trail[0].w !== tw || trail[0].h !== th) { trail.forEach(drop); trail = [deep(tw, th), deep(tw, th)]; trailReady = false; } }
        /* steps first: what is smoothed by its shape needs no history to hide it. Only on the move, at rest the sixteen do it better */
        if ((frame.moves || frame.turning > 0.02) && !frame.few && SK.HRANY !== 0) { mark('edges by shape'); if (!smoothed) smoothed = target(graded.w, graded.h, true); if (SK.HRANY === 2) smooth_(graded, smoothed); else { into(smoothed); bind(8, graded.tex); fxaa.use().set('uTex', 8).set('uLone', SK.LONE === undefined ? 0.8 : SK.LONE); triangle(); } const g = graded; graded = smoothed; smoothed = g; }
        mark('edges in time'); const kept = 1 - turn;
        into(trail[kept]);
        { const b = SK.m4.invert(nowInverse, frame.cleanViewProj || frame.viewProj) || nowInverse, a = pastViewProj; let off = 0; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k]; then_[c * 4 + r] = v; off = Math.max(off, Math.abs(v - (c === r ? 1 : 0))); } if (off < 1e-6) for (let i = 0; i < 16; i++) then_[i] = i % 5 ? 0 : 1; }
        bind(8, graded.tex); bind(9, trail[turn].tex); bind(10, scene.depth); bind(11, frame.before);
        temporal.use().set('uKeen', SK.KEEN || [0.55, 0.3, 0.6, 0.42]).set('uLin', [frame.proj[10], frame.proj[14]]).set('uBefore', 11).set('uNow', 8).set('uPast', 9).set('uDepth', 10).set('uThen', then_)
          .set('uJitter', frame.jitter || [0, 0]).set('uWasJitter', wasJitter).set('uTake', Math.max(frame.take || 0.11, (calm_ = frame.turning > 0.02 || frame.cut ? 1 : Math.min(calm_ + 1, 60)) < 2 ? 0.5 : 1 / calm_)).set('uTurning', frame.turning || 0).set('uView', SK.TAAVIEW || 0).set('uLoom', frame.loom || [1, 1, 0, 0]).set('uReset', !trailReady || frame.cut ? 1 : 0);
        bind(12, lastOne && trailReady ? lastOne.tex : graded.tex); temporal.set('uLast', 12); triangle(); bind(12, null);
        { const g = lastOne && lastOne.w === graded.w && lastOne.h === graded.h ? lastOne : target(graded.w, graded.h, true); if (lastOne && g !== lastOne) drop(lastOne); lastOne = graded; graded = g; }
        turn = kept; trailReady = true;
        wasJitter = frame.jitter || [0, 0]; pastViewProj.set(frame.cleanViewProj || frame.viewProj);
        bind(9, null); bind(10, null); bind(11, null);
        toScreen(trail[turn].tex, Math.max(0.2, 1 + (SK.SHARPUP === undefined ? (frame.moves || frame.turning > 0.02 ? -1 : 0) : SK.SHARPUP) * Math.max(0, outW / engine.size[0] - 1)), true);      /* at rest as keen as Ultra; on the move the less, the fewer points are drawn. Set against the truth while walking and turning (lod_lab, 17 December): grain 0.96 to 1.01 of the true one, where more keenness gave two and three times as much, and that was the glitter */
      },
    };
  };
})();
