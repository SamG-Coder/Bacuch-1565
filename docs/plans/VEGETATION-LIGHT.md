# VEGETATION LIGHTING BIBLE - EVERYTHING WE LEARNED, IN ONE PLACE

## CONTEXT (read first)
Buildings already have correct, realistic shadows. Vegetation does not: forests seen
from outside are 3-7x too bright, crowns are evenly lit, there are no dark gaps
between trees, leaves sparkle in the distance, and grass is flat, silvery and
despawns after ~25 m.

**Key conclusion:** global lighting, exposure and the shadow system basically work
(buildings prove it). The problem is the VEGETATION SHADING PATH: something in the
foliage/grass materials, their shadow casting/receiving, their ambient/AO/GI
sampling or their LOD/impostor materials adds light that buildings don't get, or
misses occlusion that buildings get. Fix that path so vegetation goes through the
same lighting pipeline as buildings, then add the foliage-specific effects on top,
correctly masked.

This document supersedes the vegetation parts of earlier prompts. Work very
carefully: measure, prove, then change. Stop at every gate.

---

## GATE 0 - PARITY AUDIT (stop and report, change nothing)

### 0.1 Material swap test (most important)
Temporarily render ALL vegetation (trees all LODs, impostors, bushes, ferns, grass)
with the BUILDING material path: same lit model, alpha-tested, opaque, no wind, no
translucency, no foliage-specific terms. Capture all cameras.
- If vegetation now has correct, dark, realistic shadows -> the foliage shaders are
  the culprit. List exactly which terms differ.
- If it still looks wrong -> the problem is in shadow casting/receiving, LOD,
  culling or probe sampling. Investigate those.

### 0.2 Term-by-term comparison
Pick a shaded building wall and a shaded leaf (and a shaded grass blade) at similar
distance. Debug view each term per pixel: direct sun, shadow factor, ambient/sky,
sky visibility, AO (SSAO/GTAO + baked), GI probes, specular, translucency,
emissive, fog/aerial in-scatter. Report a table: term | wall | leaf | grass.
Any term that lights a shadowed leaf but is ~0 on a shadowed wall is a bug unless
it is translucency through a sunlit leaf (rare in deep shade).

### 0.3 Check every common foliage bug (report yes/no with evidence)
1. Foliage, grass or impostors not in the shadow caster pass (castShadow off,
   or culled from shadow cameras, or only nearest LOD casts).
2. Shadow pass without alpha test (solid rectangles) or with mip-blurred alpha
   (holes close, or everything disappears at distance).
3. Shadow pass without the same wind displacement (shadows don't match leaves).
4. Foliage/grass/impostors not RECEIVING shadows (receiveShadow off, custom
   ShaderMaterial without shadow sampling, lost shader chunks in instancing code).
5. Two-sided lighting done with abs(N.L) or excessive wrap, so leaves facing
   away from the sun are lit. Correct: flip the normal on back faces
   (gl_FrontFacing), wrap <= ~0.3, and always multiplied by the shadow factor.
6. Translucency/transmission added WITHOUT the shadow factor or thickness mask
   (shadowed leaves glow).
7. Ambient on foliage not multiplied by sky visibility, crown AO and SSAO
   (screen-space AO is unreliable on thin alpha-tested foliage).
8. Foliage samples GI probes that sit above or outside the canopy, or invalid
   probes, so it gets open-sky bounce.
9. Shadow bias / normal offset too large for thin geometry (light leaks through
   leaves), or PCSS kernel so wide that distant foliage shadows blur away.
10. Cascades end too close, so mid/far trees get no shadows at all.
11. LOD meshes or impostors use a simpler/unlit/baked material with no shadows,
    no AO and different normals.
12. Specular too high on leaves/grass (silvery sheen), no specular occlusion.
13. Emissive or "fill light" hacks added to vegetation to fix an earlier darkness.

Also report: shadow cascade count/resolution/distances, foliage shadow bias settings,
grass ranges and despawn distance, how distant trees are shaded, GPU ms per category.

---

## GATE 1 - SAME LIGHTING PIPELINE AS BUILDINGS
Fix every bug found in Gate 0 so that vegetation obeys exactly the same rules:
- Direct sun x shadow factor (same cascades, same filtering) on all LODs, impostors
  and grass.
- Ambient = sky irradiance x sky visibility x (baked AO, crown AO, SSAO) x GI, the
  same formula as buildings plus foliage-specific occlusion.
- Specular x specular occlusion. Low leaf and grass specular (roughness ~0.5-0.7).
- No emissive, no fill-light hacks on vegetation.
Acceptance: material swap test and real vegetation materials look the same in
shade (within ~10% luminance). Only then continue.

---

## GATE 2 - VEGETATION SHADOWS DONE RIGHT
- ALL vegetation casts: every tree LOD, impostors (from their depth atlas), bushes,
  ferns, tall grass and flowers in the near range. Cull mode none in the shadow pass.
- Alpha test in the shadow pass with the same cutoff, mip-aware alpha (holes stay
  open, coverage stays at distance). Same wind displacement as the main pass.
- Each object uses the SAME LOD in a given shadow cascade (no shadow popping).
- Bias: slope-scaled + small normal offset suited to thin geometry. Receiving
  offset uses the flipped normal on back faces.
- Cascades: near 2048-4096 px over ~0-15/20 m, coverage out to 500 m - 1 km
  (cached far cascades updated round-robin), texel snapping, cascade blending.
  Terrain horizon map for hills. Canopy density map as the shadow for far forests.
- PCSS with the sun's real size (~0.27 deg): penumbra ~0.0093 x (receiver depth -
  blocker depth). Contact shadows near, ~10-20 cm soft sunflecks under a canopy,
  clamped kernel so distant foliage shadows don't blur away.
- Canopy light: sunVis = V_shadowmap + (1 - V_shadowmap) * T_leaf * leafTint
  (T_leaf ~0.05-0.15, only added where shadowed; never multiply the shadow map by
  canopy density in the near range).
- Screen-space contact shadows (Bend-style) for grass, ferns, small plants, roots.
- Targets: sunlit vs shadowed open ground 4-6x, forest sunflecks 6-10x the shade.

---

## GATE 3 - OCCLUSION AND DEPTH INSIDE VEGETATION
- Sky visibility: canopy density/height map + baked sky visibility. Under dense
  canopy, ambient is ~15-30% of open field. Apply it to trunks, undergrowth, grass
  and the LOWER and INNER parts of distant trees too.
- Crown AO baked per vertex in all LODs and impostors: inner leaves 40-60% darker
  than outer ones. Spherized canopy normals. Conifers: darken by distance to the
  branch tip, so branch ends catch light and layers show.
- Height AO in grass (base ~30-40% of tip brightness), fern clumps (base 50-70%
  darker, lit tips), bushes (dark interior).
- Junction darkening where trunks, logs, rocks, walls and posts meet the ground.
- Distant forests: dark gaps between crowns, lit sun side and shaded side visible.

---

## GATE 4 - FOLIAGE-SPECIFIC LIGHT (only after Gates 1-3 pass)
- Translucency: backlit leaves and grass glow warm/fresh green (hue ~85-95), masked
  by the shadow factor AND light-space thickness. Leaves deep inside a crown or in
  shade don't glow. Never from front lighting.
- Sheen: subtle, sky-colored, occluded. Tips never white or silvery.
- With distance: lower specular and translucency, blend normals toward the canopy
  sphere/terrain, so distant foliage doesn't sparkle (TAA tuned for thin geometry).

---

## GATE 5 - COLOR AND EXPOSURE (locked targets, verify no regression)
- Exposure via grey card: 18% grey in sun -> sRGB 0.46-0.50, in deep forest shade
  -> 0.15-0.25. White card in sun 0.85-0.90. Forest auto-exposure opens at most
  +1 to +1.5 EV.
- Hue-preserving tonemapper (Khronos PBR Neutral or AgX punchy). Tonemap once.
- Albedo (linear): foliage hue 85-100 deg (HSV), never below ~78. Leaf litter
  0.08-0.18, bark 0.06-0.15, moss 0.08-0.15 (green, not lime), grass 0.08-0.15.
- Rendered greens: foliage/grass median hue 74-85, Lab a* <= -10, shaded greens
  95-140 (cool), brightest 10% of foliage hue >= 70 and saturation >= 0.38.
- Warm sun / cool sky: warm_cool_split_b >= 15.

---

## GATE 6 - LOD AND IMPOSTOR PARITY
- Every LOD and impostor is lit at runtime by the same model (sun x shadow, sky
  visibility, GI, translucency, AO). No baked lighting in impostors.
- At each swap distance: LOD n vs n+1 average dE < 3, luminance within 5%, alpha
  coverage within 5%. Dithered crossfade, hysteresis 5-10%, same wind.
- Far forest layers (impostor clusters -> canopy shell -> terrain macro color)
  keep lit/shaded sides, dark gaps and species colors. No obvious "HLOD jump".

---

## GATE 7 - GRASS LOOK AND LOD TO THE HORIZON (grass never despawns)
- Two-layer meadow: dense short base layer hides the ground; sparser taller stalks,
  seed heads and flowers on top. Ground visible only on paths/trampled/dry spots.
- Ghost of Tsushima style blades with clumping (height, color, facing, lean per
  clump), ~85% fresh green, 10-15% dry blades in clumps.
- Blue-noise + clumped placement, flowers in species patches, no rows or grids.
- Zones: A 0-25 m full blades (~15 verts) + interaction; B 25-80 m ~7 verts, half
  count, double width, geomorph; C 80-250 m tuft impostors/clump cards; D 250 m+
  terrain grass shader with the same average color, anisotropic sheen, wind waves.
  Overlap 10-20%, lower LODs remove a subset of blades (spatial dithering).
  Auto-calibrate zone C/D color from rendered blade fields (match within 5%).
- Grass receives sun shadows, contact shadows and sky visibility in every zone.

---

## TARGETS (all from our measurements, linear luminance unless noted)
| Region | Targets |
|---|---|
| Forest seen from outside | median 0.025-0.045, p10 <= 0.012, p90 <= 0.16, saturation >= 0.30, mid-scale contrast >= 0.5, fine-scale <= 0.40 |
| Distant hill | dark/bright >= 4x, saturation >= 0.25 |
| Forest interior vs photoreal reference | darkest25 0.9-1.2x, middle-band p10 0.8-1.3x, light structure >= 0.75, floor p95/p50 >= 6, fine floor structure >= 0.52, warm/cool >= 15 |
| Grass near/mid | median 0.09-0.13, p90 <= 0.20, fine-scale 0.25-0.35, hue 74-85, saturation 0.45-0.52, dark/bright 3-5x |
| Vegetation vs buildings in shade | within ~10% luminance (material swap test) |
| LOD parity | dE < 3, luminance +-5%, coverage +-5% |
| Grass | zero visible edge in village overview, meadow and a 20 s walk |

Tools: light_metrics.py for full frames vs references, plus region measurements
(median/p10/p90, fine-scale = std of log luminance blur 1.2 minus blur 5, mid-scale =
blur 5 minus blur 25, hue/saturation of green pixels).

## CAMERAS
Meadow slope by the village path, village overview with the hillside forest, stone
bridge with the forest behind, forest interior (Bacuch), a Toni-style valley view,
and a building + tree side by side in shade (parity check). Same bookmarks every time.

## RULES
- Gate order: 0 -> 1 -> 2 -> 3 -> 4 -> 5 (verify) -> 6 -> 7. Stop after every gate
  with before/after on all cameras, debug views, the metric table and GPU ms.
- Never fix vegetation darkness or brightness with exposure, grading, fog or
  emissive hacks. Fix the term that is wrong.
- Never shorten view distance or grass range to hide problems.
- Feature flags for every change, one commit per gate.
- If something needs a new asset or a browser limit blocks it, say exactly what.
