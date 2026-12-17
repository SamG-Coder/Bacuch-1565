/* The material table: the names every builder uses. Each is one layer of two texture arrays
   (colour, and surface = normal.x, normal.y, roughness, height).
   size: metres one repeat covers (mesh uv is in metres). tone: the average colour the
   texture is brought to (sRGB); photo textures from assets/pack.js keep their own detail
   around it. rough: average roughness. sat / contrast: applied to the photo before the tone.
   Materials without a photo are painted by the Rust kernel. Add new materials at the END. */
(() => {
  'use strict';
  const SK = window.SK;
  const m = (name, tone, size, rough, o) => Object.assign({ name, tone, size, rough, normal: 1, sat: 1, contrast: 1 }, o || {});
  SK.MATERIALS = [
    /* ground (these keep true roughness in the surface texture) */
    m('grass', '#565b2e', 2.0, 0.92, { sat: 1.08, contrast: 1.12 }),
    m('dirt', '#85735a', 2.0, 0.94, { sat: 0.92 }),
    m('mud', '#4a3b2c', 2.2, 0.72, { sat: 0.95 }),
    m('pebbles', '#7d7262', 1.6, 0.86, { sat: 0.8 }),
    m('forest_floor', '#4b3f29', 2.2, 0.93, { contrast: 1.1 }),
    m('soil_furrow', '#514030', 2.0, 0.95),
    m('rock', '#5c564d', 5.0, 0.86, { sat: 0.42, contrast: 1.12, normal: 1.15 }),
    /* timber */
    m('log', '#57504a', 1.9, 0.84, { sat: 0.6, contrast: 1.1, normal: 1.25 }),     // weathered peeled log, grain along u
    m('beam', '#4b4137', 1.6, 0.84, { sat: 0.75, contrast: 1.1, normal: 1.35 }),       // squared dark oak, grain along u
    m('plank', '#4d4944', 1.5, 0.84, { sat: 0.6, contrast: 1.12, normal: 1.25 }),                 // vertical weathered boards (v up)
    m('plank_dark', '#3b3733', 1.5, 0.86, { sat: 0.7, contrast: 1.1, normal: 1.25 }),
    m('endgrain', '#544c41', 0.5, 0.92),                                             // growth rings; centred on the log end
    /* walls */
    m('daub_white', '#b0a898', 2.0, 0.94, { sat: 0.6, contrast: 1.08, normal: 1.4 }),             // limewashed clay between logs
    m('plaster_white', '#bfbaaf', 2.8, 0.93, { sat: 0.5, contrast: 1.0, normal: 1.3 }),
    m('plaster_ochre', '#aa9f8c', 2.8, 0.93, { sat: 0.35, contrast: 1.0, normal: 1.3 }),
    m('stone_rubble', '#7f7567', 1.8, 0.88, { sat: 0.65, contrast: 1.05, normal: 1.2 }),
    m('stone_block', '#8a8171', 2.4, 0.88, { sat: 0.6, contrast: 1.1, normal: 1.3 }),
    m('clay', '#8a6a55', 1.0, 0.9, { sat: 0.5 }),
    /* roofs */
    m('thatch', '#766a58', 1.15, 0.95, { sat: 1.0, contrast: 1.5, normal: 1.7 }),   // straw, strands run along v (down the slope)
    m('shingle', '#524c45', 1.1, 0.88, { sat: 0.6, contrast: 1.12, normal: 1.2 }),   // split wood: the grain face of one shingle
    m('tile_red', '#82422e', 1.8, 0.8),
    /* other */
    m('iron', '#3a3836', 1.0, 0.5, { metal: 0.85 }),
    m('wicker', '#51493d', 1.0, 0.88, { sat: 0.5, contrast: 1.15, normal: 1.4 }),          // woven withies (wattle fences, baskets)
    m('cloth', '#968d7d', 1.2, 0.95, { sat: 0.6, contrast: 1.1, normal: 1.35 }),
    m('leather', '#573a26', 1.0, 0.7),
    m('hay', '#696150', 1.4, 0.95, { sat: 0.45, contrast: 1.3 }),
    m('coal', '#1c1a18', 0.8, 0.75),
    /* bark: grain along v (up the trunk) */
    m('bark_oak', '#4e4335', 1.2, 0.95, { sat: 0.45, contrast: 1.15, normal: 1.25 }),
    m('bark_birch', '#ada798', 1.4, 0.85),
    m('bark_spruce', '#4d3c30', 1.2, 0.95, { sat: 0.38, contrast: 1.1, normal: 1.2 }),
    /* pictures: one layer each, laid once over the thing from corner to corner (assets/kostol: the painted boards of the church) */
    ...['sv1', 'sv2', 'sv3', 'sv4', 'kr1', 'kr2', 'kridla', 'strop', 'chor', 'ruch', 'mikulas', 'madona', 'rezby'].map((n) => m('pic_' + n, '#7a6248', 1, n === 'ruch' ? 0.95 : 0.72, { pic: `assets/kostol/${n}.webp` })),
  ];
  /* ---------- old wood, straw and loam: what years have done to them ----------
     Called by the shader of made things (08-renderer) and, for the ways, by the ground (20-terrain). A builder says how old a board is by the colour he gives it: red and blue alike, it has gone
     silver; much more red than blue, it is brown yet. So no two neighbours in a wall are of one colour, and nothing is tinted as a whole */
  SK.GLSL_TIMBER = `
/* Where the slope turns faster than the points of the picture can follow, a shine would jump from point to point. So it is laid out wider there, by as much as the slope turns between neighbours
   (Kaplanyan 2016, Tokuyoshi 2019): the same light, only not in sparks. Call it outside of every branch */
float sk_calm(vec3 N, float rough){ vec3 a = dFdx(N), b = dFdy(N); float k = min(0.5 * (dot(a, a) + dot(b, b)), 0.18) * K_calm, r2 = rough * rough; return sqrt(sqrt(min(r2 * r2 + k, 1.0))); }
/* Knots. Along the grain and across it lies a net of places, one in three of them taken; the grain runs round the knot. g: metres along and across. Gives how much of the heart shows, how much of the dark ring round it, how far the grain is pushed aside */
vec3 sk_knot(vec2 g, float px){
  vec2 c = g / vec2(0.71, 0.19), i = floor(c); float h = h21(i + 17.3); if (h > 0.34) return vec3(0.0);
  vec2 at = (i + 0.3 + 0.4 * vec2(h21(i + 3.1), h21(i + 7.7))) * vec2(0.71, 0.19), d = g - at; float r = mix(0.007, 0.021, h21(i + 11.9)), q = length(d * vec2(0.62, 1.0)) / r, soft = px / r;
  return vec3(1.0 - smoothstep(0.72 - soft, 0.95 + soft, q), exp(-(q - 1.05) * (q - 1.05) * 9.0), sign(d.y) * r * 1.5 * exp(-q * q * 0.16)) * (1.0 - smoothstep(0.35, 0.9, soft));
}
/* kind: 0 log, 1 hewn beam, 2 board, 3 dark board, 4 the end of a log. high: how far the spot stands out in the photograph's own relief */
void sk_timber(inout vec3 c, inout float rough, vec3 P, vec2 g, vec3 Ng, vec3 tint, float high, float ao, vec3 knot, float px, int kind){
  float l = dot(c, vec3(0.3, 0.6, 0.1)), up = 1.0 - smoothstep(0.35, 0.7, abs(Ng.y)), brown = smoothstep(1.00, 1.50, tint.r / max(tint.b, 1e-3)), fine = 1.0 - smoothstep(0.004, 0.016, px);
  /* sun and rain take the colour from the side that meets them, and the soft years go before the hard ones: grey and brown run side by side in threads */
  float met = smoothstep(0.1, 0.9, dot(Ng, vec3(-0.80, 0.35, 0.44))); brown = mix(brown * 0.85 + 0.15, brown * 0.72, met);
  float thread = vn2(vec2(g.x * 1.1, g.y * 46.0)) * 0.6 + vn2(vec2(g.x * 0.7 + 9.0, g.y * 13.0)) * 0.4, patch_ = vn(P * vec3(1.7, 1.1, 1.7) + 5.0); brown = clamp(brown + ((thread - 0.5) * 0.5 * fine + (patch_ - 0.5) * 0.45) * K_woodAge, 0.0, 1.0);
  vec3 hue = mix(vec3(1.22, 1.0, 0.69), vec3(1.50, 1.0, 0.43), brown), was = l * vec3(1.28, 1.0, 0.66);
  vec3 to = l * hue * (1.0 + (thread - 0.5) * 0.42 * fine) * mix(1.06, 0.80, met);      /* in full sun old wood stands at L 46 in the pictures it is held against, not at 58 */
  /* rain draws dirt down a wall: dark runs under nails, pegs and the eave, each a hand wide and as long as it likes */
  if (up > 0.0 && kind < 4) { float across = abs(Ng.x) > abs(Ng.z) ? P.z : P.x, w = mix(vn2(vec2(across * 11.0, P.y * 0.8 + 3.0)), 0.5, smoothstep(0.02, 0.07, px)) * 0.62 + vn2(vec2(across * 3.1 + 7.0, P.y * 0.35)) * 0.38; to *= mix(vec3(1.0), vec3(0.58, 0.56, 0.53), smoothstep(0.54, 0.76, w) * up * 0.75); }
  /* damp and a green breath near the ground, where boards stand in the splash of the eave */
  if (uOccOn > 0.5 && kind >= 2 && kind < 4) { float h = P.y - sk_occ(P.xz).a, wet = smoothstep(0.95, 0.05, h + (patch_ - 0.5) * 0.7); to *= mix(vec3(1.0), vec3(0.60, 0.62, 0.50), wet * 0.8); }
  /* dark joints, dark checks, dark knots with a foxy ring */
  to *= mix(1.0, smoothstep(0.02, 0.42, high) * 0.65 + 0.35, fine * 0.8) * mix(0.55, 1.0, smoothstep(0.38, 0.78, ao));
  to = mix(to, to * vec3(0.66, 0.50, 0.38), clamp(knot.y * 0.8, 0.0, 1.0)); to = mix(to, l * vec3(0.40, 0.27, 0.16), knot.x * 0.85);
  c = mix(mix(c, was, 0.74), to, K_woodAge); rough = mix(rough, max(rough, 0.86), K_woodAge);
}
/* The same wood within doors: no sun has bleached it and no rain has run down it. Tannin, hands and smoke have made it a full warm brown (Lab hue 52 to 64, chroma 20 and more at L 32), the checks no more than lines.
   worn: what hands and sleeves have rubbed, the top of a table, a bench, a rail: it shines a little (a builder says so by how smooth he makes it) */
void sk_dryWood(inout vec3 c, inout float rough, vec3 P, vec2 g, vec3 tint, float high, vec3 knot, float px, float worn){
  float l = dot(c, vec3(0.3, 0.6, 0.1)), brown = smoothstep(1.00, 1.50, tint.r / max(tint.b, 1e-3)), fine = 1.0 - smoothstep(0.004, 0.016, px), thread = vn2(vec2(g.x * 0.9, g.y * 38.0)) * 0.6 + vn2(vec2(g.x * 0.5 + 9.0, g.y * 11.0)) * 0.4, patch_ = vn(P * vec3(1.3, 0.9, 1.3) + 5.0);
  brown = clamp(brown * 0.8 + 0.12 + (patch_ - 0.5) * 0.35, 0.0, 1.0); c = l * mix(vec3(1.55, 0.83, 0.375), vec3(1.67, 0.77, 0.33), brown) * (1.0 + (thread - 0.5) * 0.30 * fine) * (0.90 + 0.22 * patch_);
  c *= mix(1.0, smoothstep(0.02, 0.30, high) * 0.50 + 0.50, fine * 0.9); c = mix(c, c * vec3(0.72, 0.60, 0.50), clamp(knot.y * 0.6, 0.0, 1.0)); c = mix(c, l * vec3(0.72, 0.36, 0.19), knot.x * 0.7); rough = mix(max(rough, 0.80), 0.50 + 0.16 * (1.0 - high) + 0.10 * patch_, worn);
}
/* Clay within doors. ruddy: how brown the builder made it, from lime (0) to the beaten floor (1). On the floor: crumbs trodden in, chaff and short bits of straw lying flat, hair cracks; all of it finer than the net of the mesh */
void sk_dryClay(inout vec3 c, inout float rough, vec3 P, vec3 Ng, float ruddy, float px){
  float l = dot(c, vec3(0.3, 0.6, 0.1)); c = l * mix(vec3(1.22, 0.96, 0.58), vec3(1.58, 0.81, 0.40), ruddy); float near_ = 1.0 - smoothstep(0.0030, 0.010, px); if (Ng.y < 0.75 || ruddy < 0.9 || near_ <= 0.0) return;
  float g1 = vn(P * 37.0), g2_ = vn(P * 11.0), g3 = vn(P * 120.0); c *= mix(1.0, (0.80 + 0.34 * g1) * (0.86 + 0.26 * g2_) * (0.92 + 0.16 * g3), near_);
  vec2 p = P.xz; for (int o = 0; o < 2; o++) { float cell = o == 0 ? 0.105 : 0.047; vec2 q = p / cell + float(o) * 5.3, i = floor(q); for (int k = 0; k < 4; k++) { vec2 n = i + vec2(float(k & 1), float(k >> 1)) - step(fract(q), vec2(0.5)); float h = h21(n + 1.7); float much = 0.20 + 0.30 * smoothstep(0.45, 0.75, vn(vec3(n * cell * 1.3, 3.0))); if (h > much) continue;
    float a = h21(n + 9.1) * 6.2832, len = (o == 0 ? 0.042 : 0.013) * (0.5 + h21(n + 4.4)), w = o == 0 ? 0.0011 + 0.0012 * h21(n + 6.6) : 0.0016; vec2 d = (q - n - 0.25 - 0.5 * vec2(h21(n + 2.2), h21(n + 7.3))) * cell, t = vec2(cos(a), sin(a)); float u = dot(d, t), v = dot(d, vec2(-t.y, t.x)) + u * u * 2.0 * (h21(n + 8.8) - 0.5);
    float on_ = smoothstep(w + px * 0.7, w - px * 0.7, abs(v)) * smoothstep(len + px, len - px, abs(u)), dark_ = smoothstep(w * 3.4 + px, w, abs(v - w * 1.3)) * step(abs(u), len); c = mix(c * (1.0 - 0.34 * dark_ * near_), mix(vec3(0.225, 0.135, 0.056), vec3(0.135, 0.076, 0.032), h21(n + 5.5)), on_ * near_ * 0.86); } }
}
/* Straw of many summers is no gold: what is left of it is a grey tan, and moss sits in it where the sun seldom comes. The photographed coat with its tint held more colour than any roof has that was not laid this year */
void sk_strawAge(inout vec3 c, vec3 P, vec3 Ng){
  float l = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, mix(vec3(l), c, 0.70), K_strawPale);
  float shy = smoothstep(0.25, -0.55, dot(Ng, vec3(-0.80, 0.10, 0.44))) * smoothstep(0.15, 0.5, Ng.y); if (K_strawMoss <= 0.0 || shy <= 0.0) return;
  float n = vn(P * 0.9 + 11.0) * 0.5 + vn(P * 3.7 + 5.0) * 0.3 + vn(P * 13.0) * 0.2, m = smoothstep(0.55, 0.72, n + 0.07 * shy) * shy * K_strawMoss, d = vn(P * 41.0);
  c = mix(c, mix(vec3(0.034, 0.040, 0.013), vec3(0.088, 0.096, 0.034), d * d * 1.3), m * 0.80);
}`;
  SK.MAT = {};
  SK.MATERIALS.forEach((mat, i) => { mat.layer = i; SK.MAT[mat.name] = mat; });
  SK.DRY = {}; for (const n of ['log', 'beam', 'plank', 'plank_dark', 'endgrain', 'daub_white', 'plaster_white', 'plaster_ochre', 'iron']) SK.DRY[SK.MAT[n].layer] = 1;
  /* which materials store true roughness (the ground shaders read it directly) */
  SK.GROUND_MATERIALS = ['grass', 'dirt', 'mud', 'pebbles', 'forest_floor', 'soil_furrow', 'rock', 'hay'];

  /* The foliage atlas: one array layer per card or plant atlas, with cut-out edges.
     Cards: uv 0..1, v = 0 at the BOTTOM of the card (where the stem is).
     plant_*: the scanned plants' own atlases, used by the geometry in SK.PLANTS.
     Append new layers at the END only. */
  SK.FOLIAGE = ['oak', 'linden', 'birch', 'apple', 'spruce', 'pine', 'bush', 'willow',
    'grass_tuft', 'flowers_white', 'flowers_yellow', 'flowers_red_blue', 'fern', 'nettle', 'reed_wheat', 'cabbage',
    'oak_dense', 'linden_dense', 'birch_dense', 'spruce_tip', 'grass_seed', 'clover', 'flowers_purple', 'grass_dry',
    'birch_weep', 'willow_strand', 'pine_clump',
    'plant_grass_medium_01', 'plant_grass_medium_02', 'plant_grass_bermuda_01', 'plant_fern_02', 'plant_nettle_plant',
    'plant_dandelion_01', 'plant_celandine_01', 'plant_weed_plant_02', 'plant_shrub_sorrel_01', 'plant_shrub_04', 'plant_shrub_01',
    'birch_leaf'];
  SK.LEAF = {};
  SK.FOLIAGE.forEach((n, i) => { SK.LEAF[n] = i; });

  /* flags in a vertex's params.z */
  SK.F = { ATLAS: 1, TRANSLUCENT: 2, UPLIGHT: 4, EMISSIVE: 8, PLAIN: 16, WATERY: 32 };
})();
/* scene modules register here: SK.module({ name, label, order, async build(ctx), update(ctx, t, dt) }) */
window.SK.modules = [];
window.SK.module = (m) => window.SK.modules.push(m);
