/* The air. Everything in front of the eye out to a quarter of a kilometre is cut into boxes, 160 across, 90 up and 64
   deep, small near by and long far off. In each box there is so much dust, damp or smoke, and it is lit: by the sun
   where the sun really gets in between the leaves (the shadow maps say where), and by the light worked out for the
   valley (06b) everywhere else. Then the boxes are summed up from the eye outward, once, and any point of the picture
   asks what lies before it. So a beam stands where there is a gap in the crowns, far trunks grow pale because there is
   lit air before them, and nothing is ever painted over the picture. Frames are gathered, each looking at another spot
   of its box. */
(() => {
  'use strict';
  const SK = window.SK;
  const [W, H, D] = SK.PROFILE.air, NEAR = 0.4, ROWS = 8;

  SK.GLSL_AIR = `
const float AIR_N = ${NEAR}, AIR_F = ${SK.AIR_FAR || 260}.0;
float air_slice(float d){ return log(max(d, AIR_N) / AIR_N) / log(AIR_F / AIR_N) * ${D}.0; }
float air_depth(float k){ return AIR_N * pow(AIR_F / AIR_N, k / ${D}.0); }`;
  const VS = `out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const OUTS = Array.from({ length: ROWS }, (_, i) => `layout(location = ${i}) out vec4 o${i};`).join(' ');
  const FS_FILL = () => `
${SK.GLSL_FRAME}
${SK.GLSL_LIGHTING}
${SK.GLSL_AIR}
uniform float uNave; uniform highp sampler3D uPastAir; uniform mat4 uInvViewProj, uPastVP; uniform int uFirst; uniform int uOdd, uShare; uniform vec3 uDice, uAhead, uPastEye, uPastAhead; uniform float uKeep, uNearAir, uBeam;
in vec2 vUv; ${OUTS}
float hash3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hg(float mu, float g){ return (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * mu, 1.5)); }
vec4 fill(vec3 ray, float k, vec3 dir, float phase){
  vec3 p = uCamPos + ray * air_depth(k); vec4 oc = uOccOn > 0.5 ? sk_occ(p.xz) : vec4(0.0, 0.0, 0.0, uCamPos.y - 1.7); float over = p.y - oc.a;
  /* how much there is in it. Dust everywhere, thinning out upward; in a wood the damp and the pollen the crowns hold in,
     in slow drifts; mist that lies on the ground of the valley at dawn */
  float dust = uAir.x * 0.58 * exp(-max(p.y - uValley.y, 0.0) * 0.0035);      /* the first quarter kilometre is clear summer air: a village seen from a hill does not stand behind milk; the far hills keep their haze (sk_fog) */
  vec4 eye_ = uOccOn > 0.5 ? sk_occ(uCamPos.xz) : vec4(0.0); float inside_ = textureLod(uOcc, vec3(uCamPos.xz / 1280.0 + 0.5, 5.0), 0.0).a * (1.0 - smoothstep(0.6, 1.2, (uCamPos.y - eye_.a) / max(eye_.b, 8.0)));
  float wood = inside_ * sk_inWood(p.xz) * (1.0 - smoothstep(0.55, 1.15, over / max(oc.b, 5.0))), drift = 1.0;
  if (wood > 0.02 || uAir.z > 0.0) drift = noise3(p * vec3(0.085, 0.14, 0.085) + vec3(uTime * 0.05, 0.0, uTime * 0.03)) * 0.65 + noise3(p * 0.27 + vec3(uTime * 0.09, -uTime * 0.02, 3.0)) * 0.35;
  dust *= 1.0 - 0.65 * wood; float much = dust + uAir.y * wood * mix(0.4, 1.0, smoothstep(40.0, 4.0, uCamPos.y - oc.a)) * (0.75 + 0.5 * drift) + uAir.z * exp(-max(over, 0.0) / 1.6) * smoothstep(0.35, 0.75, drift);
  if (uValley.x > 0.0002) { vec2 b = p.xz * 0.011 + uTime * vec2(0.006, 0.003); float bank = 0.62 + 0.38 * sin(b.x * 1.7 + 1.4 * sin(b.y * 1.3 + 0.6)) * sin(b.y * 2.3 + 1.1 * sin(b.x * 0.9)) + 0.25 * sin(b.x * 5.1 + b.y * 3.3); much += uValley.x * exp(-max((p.y - uValley.y) / uValley.z, -1.0)) * max(bank, 0.12); }
  /* clear air round about, filling slowly from sixty metres on: near by it shows only where a shaft of sun stands in it */
  float off_ = smoothstep(45.0, 190.0, air_depth(k)), clear_ = mix(uNearAir, 1.0, off_);
  /* some twenty steps in, the breath of the wood begins to show: the sun stands in it in shafts, the farther stems grow pale one behind the other. Before that the air is clear and shade is black */
  float deep_ = wood * smoothstep(22.0, 70.0, air_depth(k)) * (1.0 - smoothstep(0.35, 0.95, over / max(oc.b, 5.0))); much *= 1.0 + 0.32 * deep_ * (0.9 + 0.2 * drift);
  int room_; float in_ = uRoomN > 0 ? sk_inRoom(p, room_) : 0.0; if (in_ > 0.0) { drift = noise3(p * vec3(0.9, 1.5, 0.9) + vec3(uTime * 0.05, -uTime * 0.07, uTime * 0.03)) * 0.6 + noise3(p * 2.3 + vec3(0.0, -uTime * 0.12, 5.0)) * 0.4; much = mix(much, K_roomSmoke * mix(1.0, 1.5, uNave) * (0.55 + 0.9 * drift) * (0.75 + 0.5 * smoothstep(0.3, 2.2, p.y - uRoomA[room_].y)), in_ * uEyeIn); }      /* the smoke of a hearth that never goes out: in slow drifts, more of it under the ceiling */
  /* between the trunks a beam stands under every hole in the crowns, the same holes that lie as spots on the ground; and what
     comes through the leaves lights the rest of the air a little, green. Beams are seen by the dust in them: only the sun's
     part is made more, the shade between them stays clear, so it is never a veil */
  float sun = sk_shadowFast(p), beam_ = 0.0, under_ = 0.0, needle_ = 0.5; vec3 leaf_ = vec3(0.0);
  if (wood > 0.05) { vec2 k_ = sk_leaves(p, uSunDir); under_ = smoothstep(0.3, 1.6, k_.x); needle_ = k_.y / max(k_.x, 0.05); if (k_.x > 0.15 && sun < 0.99) { beam_ = sk_pinholes((uShadowView[0] * vec4(p, 1.0)).xy, k_.x, uTime, 0.3) * sk_fleckHere(sk_poolRank(p, uSunDir)); leaf_ = vec3(dot(sk_canopy(k_), vec3(0.3, 0.6, 0.1))) * vec3(0.94, 1.0, 0.90) * 0.3; } }
  sun = max(sun, beam_) * sk_cloud(p); vec3 around = sk_airLight(sk_world(p), p); around = mix(vec3(dot(around, vec3(0.3, 0.5, 0.2))) * vec3(0.90, 1.0, 1.10), around, 0.15) * mix(1.0, mix(0.35, 0.60, deep_), smoothstep(0.02, 0.4, wood)); around = mix(around, vec3(dot(around, vec3(0.3, 0.5, 0.2))) * vec3(0.80, 0.98, 1.20), 0.9 * deep_);      /* in the shade of a wood the air is clear and dark: what is seen of it is the sun in it */
  vec3 L = uSunColor * (vec3(sun) * (1.0 + 0.80 * uBeam * wood * under_ * smoothstep(3.0, 14.0, air_depth(k))) * mix(1.0, smoothstep(0.5, 7.0, air_depth(k)) * K_beam, wood) + leaf_ * (1.0 - sun) * wood) * clamp(phase, 0.085 * deep_, mix(9.0, K_shaft, wood)) * mix(1.0, mix(K_airSide, 1.0, smoothstep(0.15, 0.80, dot(normalize(dir), uSunDir))), wood) * mix(wood, 1.0, max(off_, uNearAir)) + around * mix(clear_, 0.34 * K_airDeep, deep_);
  /* and here the same: toward the sun the air is gold, away from it blue; under spruces bluer, under beech and oak greener */
  { float mu_ = dot(normalize(dir), uSunDir), conifer_ = wood > 0.05 ? clamp(needle_, 0.0, 1.0) : 0.5; L *= sk_airHue(max(mu_, 0.0), sun) * mix(vec3(1.0), mix(vec3(0.98, 1.02, 0.97), vec3(0.97, 0.99, 1.05), conifer_), wood); }
  /* Within doors the smoke is lit by what lights the room and by nothing else: the sun in the window, the sheet of sky that each window is, the fire and the candles (each throws its own shade into it, so a beam stands
     behind a post), and what walls and floor give back. Round a flame it glows, in the corners there is hardly any of it to see */
  /* a mist by night is no brighter than the night: without this the valley fog stood white before a black sky */
  { float night_ = mix(0.6, 1.0, 1.0 - smoothstep(0.80, 1.0, uDayK)) * (1.0 - in_) * (1.0 - wood); if (night_ > 0.0) L = mix(L, sk_under(L, normalize(dir), 1.15), night_); }
  if (in_ > 0.0) { vec3 d_ = normalize(dir), up3 = vec3(0.0, 1.0, 0.0), R_ = (sk_roomBounce(p, up3, room_) + sk_roomBounce(p, -up3, room_) + sk_roomBounce(p, -d_, room_)) * 0.333 * K_roomBounce * sk_roomGain() * K_smokeRound, sky_ = textureLod(uIrradiance, up3, 0.0).rgb; sky_ = mix(dot(sky_, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.16, 1.0, 0.74), sky_, 0.25) * mix(0.15, 1.0, smoothstep(-0.02, 0.22, uSunDir.y));      /* the eye that opened for the candles made grey fog of the night in the window */      /* smoke, not mist: what it scatters is yellowish */
   
    for (int i = int(uRoomC[room_].z); i < int(uRoomC[room_].z + uRoomC[room_].w); i++) { vec3 n = vec3(uWinB[i].x, 0.0, uWinB[i].y), d = uWinA[i].xyz - p; float gain = uWinB[i].w; int slot_ = int(gain * 0.5); gain -= 2.0 * float(slot_); if (gain < 0.004) continue; float area = 4.0 * uWinA[i].w * uWinB[i].z, d2 = dot(d, d), l = sqrt(d2), from_ = max(dot(d, n) / l, 0.0); if (from_ <= 0.0) continue;
      R_ += sky_ * gain * sk_roomGain() * area * from_ / (3.14159 * d2 + area) * (0.20 + 0.55 * pow(max(dot(d_, d / l), 0.0), 6.0)) * mix(K_smokeDay, 6.0, uNave) * (slot_ > 0 ? sk_lampSeen(p, vec3(0.0), slot_ - 1, uWinA[i].xyz + n * 0.05, 0.05, 0.06) : 1.0); }
    for (int i = 0; i < uPtCount; i++) { vec3 d = uPtPos[i].xyz - p; float d2 = dot(d, d), q = d2 / (uPtPos[i].w * uPtPos[i].w); if (q >= 1.0) continue; int own_ = int(uPtCol[i].a); if (own_ < 0 && room_ != -own_ - 1) continue; float l = sqrt(d2 + 1e-4);
      R_ += uPtCol[i].rgb * (1.0 - q) * (1.0 - q) / (0.22 + d2 * 1.5) * (0.18 + 0.40 * pow(0.5 + 0.5 * dot(d_, d / l), 8.0)) * K_smokeGlow * (own_ > 0 ? sk_lampSeen(p, vec3(0.0), own_ - 1, uPtPos[i].xyz, 0.02, 0.06) : 1.0); }
    L = mix(L, uSunColor * vec3(1.0, 0.92, 0.78) * sun * (phase * 1.1 + 0.05 + 0.10 * uNave) * K_smokeSun * mix(1.0, 2.2, uNave)      /* in the church there is incense in the air: the sun stands in it in beams */
 + R_ * vec3(1.16, 1.0, 0.72), in_); }
  /* and the air itself, in the shade of the wood: from a dozen steps on it lies before the stems, the green of the light that is under leaves, and lifts their
     black a little, row behind row. It is no mist: the sun does not show in it */
  float far_ = smoothstep(55.0, 150.0, air_depth(k)), row_ = 0.0009 * wood * smoothstep(34.0, 90.0, air_depth(k)) * (1.0 + 0.9 * far_) * (1.0 - in_); vec3 hush_ = dot(sk_airLight(sk_world(p), p), vec3(0.3, 0.5, 0.2)) * mix(vec3(0.63, 1.0, 0.72) * 0.26, vec3(0.84, 0.98, 0.98) * 1.05 * K_airDeep, far_);      /* olive gold toward the sun, deep blue green away from it */
  { float away_ = smoothstep(0.35, -0.5, dot(normalize(dir), uSunDir)) * wood * (1.0 - in_); float r_ = 0.0016 * K_rowAir * away_ * smoothstep(12.0, 45.0, air_depth(k)); hush_ = mix(hush_, dot(sk_airLight(sk_world(p), p), vec3(0.3, 0.5, 0.2)) * mix(vec3(0.97, 1.0, 0.98), vec3(0.82, 0.98, 1.16), K_airBlue) * 0.9 * K_airDeep, r_ / max(r_ + row_, 1e-6)); row_ += r_; }
  vec4 air_ = vec4(L * much, mix(much * mix(mix(clear_, 0.75, deep_), 1.0, in_), much, 0.15)); if (row_ > 0.0) air_ += vec4(hush_ * row_, row_); air_ *= mix(1.0, K_woodAir, wood) * mix(1.0, 0.93, wood * smoothstep(25.0, 70.0, air_depth(k)));      /* the far air of a wood a shade thinner (asked for, 15 December) */
  /* the open air between here and there, the same clean air everywhere, thinning out upward. In a wood there is less of it to see: there the sky does not light it */
  float veil_ = mix(K_veil, 1.3, sk_inWood(uCamPos.xz)) * mix(K_openVeil, 1.0, max(inside_, sk_inWood(p.xz))) * HAZE * exp(-max(p.y - uValley.y, 0.0) * 0.005) * smoothstep(5.0, 30.0, air_depth(k)) * (1.0 - mix(0.25, 1.0 - K_airWood, inside_) * sk_inWood(p.xz) * (1.0 - smoothstep(0.55, 1.15, over / max(oc.b, 5.0)))) * (1.0 - in_) * mix(1.0, 0.92, inside_ * sk_inWood(p.xz));
  return air_ + vec4(sk_under((sk_hazeLight(normalize(dir)) * mix(1.0, mix(0.35, 1.12, sun), K_airShade) + uSunColor * sun * clamp(phase - 0.05, 0.0, 0.6) * 0.07) * sk_airHue(max(dot(normalize(dir), uSunDir), 0.0), sun), normalize(dir), 0.70) * veil_, veil_);
}
void main(){
  vec4 far_ = uInvViewProj * vec4(vUv * 2.0 - 1.0 + uDice.xy, 1.0, 1.0); vec3 ray = far_.xyz / far_.w - uCamPos; ray /= max(dot(ray, uAhead), 1e-4); vec3 dir = normalize(ray); float mu = dot(dir, uSunDir), phase = mix(hg(mu, uAir.w), hg(mu, 0.15), 0.35);
  vec4 c0 = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 mid = c0.xyz / c0.w - uCamPos; mid /= max(dot(mid, uAhead), 1e-4); float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uDice.z);
  vec4 q[${ROWS}];
  for (int i = 0; i < ${ROWS}; i++) {
    float k = float(uFirst + i); vec4 now_;
    /* one sheet in four is looked at anew, in turn; the rest are carried over from where they stood: it is laid over many pictures in any case */
    if (uKeep > 0.0 && ((uFirst + i + uOdd) & uShare) != 0) { vec3 m = uCamPos + mid * air_depth(k + 0.5); vec4 was = uPastVP * vec4(m, 1.0); vec3 at = vec3(was.xy / was.w * 0.5 + 0.5, air_slice(dot(m - uPastEye, uPastAhead)) / ${D}.0); if (was.w > 0.0 && all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)))) { q[i] = textureLod(uPastAir, at, 0.0); continue; } }
    now_ = fill(ray, k + dice, dir, phase);
    if (uKeep > 0.0) { vec3 m = uCamPos + mid * air_depth(k + 0.5); vec4 was = uPastVP * vec4(m, 1.0); vec3 at = vec3(was.xy / was.w * 0.5 + 0.5, air_slice(dot(m - uPastEye, uPastAhead)) / ${D}.0); if (was.w > 0.0 && all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)))) now_ = mix(now_, textureLod(uPastAir, at, 0.0), uKeep); }
    q[i] = now_;
  }
  ${Array.from({ length: ROWS }, (_, i) => `o${i} = q[${i}];`).join(' ')}
}`;
  const FS_SUM = `
${SK.GLSL_AIR}
uniform highp sampler3D uBoxes; uniform int uFirst; uniform vec2 uLean; in vec2 vUv; ${OUTS}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); float slant = length(vec3((vUv * 2.0 - 1.0) * uLean, 1.0)), T = 1.0; vec3 L = vec3(0.0); vec4 q[${ROWS}];
  for (int i = 0; i < uFirst + ${ROWS}; i++) {
    vec4 s = texelFetch(uBoxes, ivec3(c, i), 0); float ds = (air_depth(float(i + 1)) - (i == 0 ? 0.0 : air_depth(float(i)))) * slant, t = exp(-s.a * ds);
    L += T * s.rgb * (1.0 - t) / max(s.a, 1e-7); T *= t; if (i >= uFirst) q[i - uFirst] = vec4(L, T);
  }
  ${Array.from({ length: ROWS }, (_, i) => `o${i} = q[${i}];`).join(' ')}
}`;

  SK.createAir = (gl) => {
    let fill = null, sum = null, boxes = null, total = null, turn = 0, ready = false, tick = 0; const pastVP = SK.m4.create(), inv = SK.m4.create(); let pastEye = [0, 0, 0], pastAhead = [0, 0, -1], fbo = null;
    const make = () => { gl.activeTexture(gl.TEXTURE15); const t = SK.glx.texture(gl, { target: gl.TEXTURE_3D, internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, width: W, height: H, depth: D }); gl.bindTexture(gl.TEXTURE_3D, null); return t; };
    const all = Array.from({ length: ROWS }, (_, i) => gl.COLOR_ATTACHMENT0 + i);
    const through = (tex, p) => { for (let z = 0; z < D; z += ROWS) { for (let i = 0; i < ROWS; i++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, all[i], tex, 0, z + i); p.set('uFirst', z); gl.drawArrays(gl.TRIANGLES, 0, 3); } for (let i = 0; i < ROWS; i++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, all[i], null, 0, 0); };
    const begin = () => { if (!boxes) { boxes = [make(), make()]; total = make(); fill = new SK.Program(gl, VS, FS_FILL(), 'air'); sum = new SK.Program(gl, VS, FS_SUM, 'air-sum'); fbo = gl.createFramebuffer(); } };
    return {
      get texture() { return total; },
      early: begin,      /* its programs are made while the valley loads, not at the first picture (09-post) */
      run(frame, engine) {
        if (SK.noAir && ready) return;      /* for measuring what it costs */
        begin();
        const halton = (i, b) => { let f = 1, v = 0; while (i > 0) { f /= b; v += f * (i % b); i = Math.floor(i / b); } return v; }, k = (tick++ % 32) + 1, v = frame.view, ahead = [-v[2], -v[6], -v[10]], vp = frame.cleanViewProj || frame.viewProj;
        const next = 1 - turn; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H); gl.drawBuffers(all);
        /* a cut: the first frame stands by itself, a few laid over it at once */
        const still = !ready || frame.cut;
        fill.use(); engine.bindFrame(fill); SK.m4.invert(inv, vp);
        fill.set('uInvViewProj', inv).set('uPastVP', pastVP).set('uPastAir', 8).set('uAhead', ahead).set('uPastEye', pastEye).set('uPastAhead', pastAhead).set('uDice', [(halton(k, 2) - 0.5) * 2 / W, (halton(k, 3) - 0.5) * 2 / H, halton(k, 5)]).set('uKeep', still ? 0 : SK.AIR2 ? 0.87 : 0.76).set('uShare', SK.AIR2 ? 1 : 3).set('uOdd', SK.AIR2 ? tick & 1 : [0, 2, 1, 3][tick & 3]).set('uBeam', !SK.on('beams') ? 0 : frame.sky.beam === undefined ? 1.5 : frame.sky.beam).set('uNearAir', frame.sky.nearAir === undefined ? 1 : frame.sky.nearAir);
        gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_3D, boxes[turn]); through(boxes[next], fill);
        gl.bindTexture(gl.TEXTURE_3D, boxes[next]); sum.use().set('uBoxes', 8).set('uLean', [1 / frame.proj[0], 1 / frame.proj[5]]); through(total, sum); gl.bindTexture(gl.TEXTURE_3D, null);
        pastVP.set(vp); pastEye = Array.from(frame.camPos); pastAhead = ahead; turn = next; ready = true;
      },
    };
  };
})();
