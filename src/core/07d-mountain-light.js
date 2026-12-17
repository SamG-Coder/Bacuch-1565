/* LIGHT ON THE MOUNTAINS (20b-hory.js). They lie beyond every map of shadow and light the valley has, so what they need is known beforehand: the sun a place gets at this hour behind all other mountains (own) and how much sky it
   sees. What is worked out here is only how that light falls, and the many kilometres of air before it. */
(() => {
  'use strict';
  const SK = window.SK;
  SK.GLSL_MOUNTAIN_LIGHT = `
/* a: colour, own: sun by the hour's map, sky: how much of it is open, top: how light the tree tops stand over the dark between them, wood: how much is wood */
vec3 sk_mountain(vec3 a, vec3 P, vec3 N, float own, float sky, float top, float wood){
  float sun = own * sk_cloud(P), NoL = max(dot(N, uSunDir), 0.0); vec3 S = uSunColor * (sun * NoL / 3.14159265);
  if (uShow > 0) return uShow == 1 ? a * S : uShow == 3 ? vec3(sky) : uShow == 4 ? vec3(sun) : uShow == 13 ? a : a * sk_upSky() * uSkyK * 0.3183 * sky;
  vec3 c = a * (S * mix(1.0, 1.25 * top, wood) + sk_upSky() * uSkyK * 0.3183 * (0.55 + 0.45 * N.y) * sky * sky * mix(1.0, 0.35 + 0.65 * top, wood));
  /* To three and a half kilometres the air is the same as everywhere (sk_fog); beyond it the clear air of a summer day, which takes the red from what is far and gives it blue: Kráľova hoľa stands pale blue on the rim of
     the valley and one still makes out where its woods end */
  vec3 d = P - uCamPos; float dist = length(d); d /= dist; float way = max(dist - K_hillFrom * 1000.0, 0.0), thin_ = exp(-max(0.5 * (P.y + uCamPos.y), 0.0) / 2200.0);
  c *= mix(1.0 - K_cloudHill, 1.0, sk_cloud(P));
  /* The air that lies before it takes the colour of the sky it stands against, a fifth darker, in every hour. It had a colour of its own, and the mountains shone before the sky like foil: paler and bluer than it in the morning, straw yellow
     at sundown (owner, 17 December) */
  vec3 at_ = uCamPos + d * min(dist, 3500.0), near_ = sk_fog(vec3(0.0), at_), T = exp(-(vec3(5.8, 13.0, 30.0) * 1e-6 + K_hillHaze * 1e-5) * way * thin_ * K_hillThin) * clamp(sk_fog(vec3(1.0), at_) - near_, 0.0, 1.0);
  vec3 A = sk_behind(d); A = mix(A, vec3(dot(A, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.90, 0.99, 1.12), K_hillGrey) * K_hillAir * vec3(0.93, 0.99, 1.08);
  vec3 out_ = c * T + A * (1.0 - T); return out_ * min(1.0, 0.92 * sk_roof(d) / max(dot(out_, vec3(0.2126, 0.7152, 0.0722)), 1e-7));
}`;
})();
