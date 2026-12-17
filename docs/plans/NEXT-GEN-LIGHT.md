# Owner's decisions on top of this spec (2026-12-13)
- NO TAA and NO TAAU: the picture is fine as it is. Resolution stays 100 %. Wherever the text below says render at 67-75 %, TAA or TAAU, that part is void.
- ONE quality only, the best one (Ultra). No Low, Medium or High, no button, no automatic lowering, even if it runs slower. The tiers in S10 are void.
- It is for the whole game, not only for the forest, and the grass on the ground is part of it.
- Histories inside a system's own buffer (fog grid, clouds) are allowed, a history of the finished picture is not.
- Stop after every phase with a report.

---

# NEXT-GEN LIGHTING FOR THE BROWSER - MASTER PROMPT

## MISSION
Our KCD-style medieval game stays in the browser. The goal is lighting on the level
of KCD2, RDR2, Ghost of Tsushima and UE5: volumetric light shafts, living clouds and
cloud shadows, real bounce light, physically correct sky and haze, soft and crisp
shadows at every distance. The browser can do most of this through **WebGPU compute**,
**temporal amortization** and **smart caching**. Be bold, build real systems, not
post-process fakes. Be honest when a browser limit blocks something, and propose the
next-best technique instead of silently skipping it.

## PRINCIPLES (apply to everything)
1. **WebGPU-first.** Compute shaders, storage buffers and 3D storage textures are the
   platform. If the renderer is still WebGL2, migrate the render core to WebGPU
   (if we use three.js: `WebGPURenderer` from `three/webgpu` + TSL, latest stable
   release). Keep WebGL2 only as the Low tier.
2. **One physical world.** One sun, one atmosphere, one set of shadow data. Surfaces,
   fog, clouds, particles and GI all read the same sun shadow, canopy transmittance,
   cloud shadow and sky visibility. Nothing gets its own fake light.
3. **Amortize everything.** Half/quarter resolution + temporal accumulation,
   blue-noise jitter, round-robin updates, caching of anything static.
   Render internally at ~67-75% and upscale temporally (TAAU) to buy the budget.
4. **Proof-driven.** Every system gets a feature flag, a debug view, an ON/OFF
   comparison with a x4 difference image, light_metrics.py numbers and a GPU timestamp
   (`timestamp-query`) cost. A feature that shows no difference doesn't exist.
5. **No regressions.** Shadow depth, sky visibility, AO, exposure and color that already
   match the references are locked. Re-run all fixed cameras after every system.
6. **No faking with grading.** Contrast, color and mood come from light, not LUTs.

## FRAME ARCHITECTURE (target pass order)
1. Atmosphere LUTs: transmittance + multi-scattering (only when the sun moves),
   sky-view LUT (low-res, every frame), aerial-perspective froxel LUT (~32x32x32).
2. Clouds: quarter-res raymarch + temporal reconstruction. Top-down cloud shadow map.
3. Shadows: SDSM-fitted cascades (near ones every frame, far ones cached/round-robin),
   canopy density maps, terrain horizon map.
4. Depth prepass + Hi-Z pyramid.
5. Opaque pass (existing G-buffer or forward+).
6. Screen-space shadows (Bend), GTAO with bent normals.
7. GI: voxel cone tracing clipmap (static voxels pre-baked, sun injected per frame).
8. Lighting resolve (direct + GI + sky x sky visibility + specular occlusion).
9. Froxel volumetrics: inject -> temporal reprojection -> integrate.
10. Composite volumetrics onto opaque, transparent and particles. Aerial perspective
    beyond froxel range.
11. Lit particles (dust motes, pollen, smoke) sampling the froxel light.
12. TAA/TAAU -> physical bloom -> exposure -> tonemap.

## SYSTEMS

### S1 - Physically based sky and aerial perspective
- Hillaire 2020, "A Scalable and Production Ready Sky and Atmosphere Rendering
  Technique" (the UE sky). MIT-licensed WebGPU reference:
  github.com/JolifantoBambla/webgpu-sky-atmosphere (npm `webgpu-sky-atmosphere`).
- Sun disk with limb darkening. Sun color and illuminance at ground level come from the
  transmittance LUT and drive ALL direct lighting.
- Sky irradiance as SH/low-res cubemap -> ambient, always multiplied by sky visibility.
- Aerial perspective from the froxel LUT, shadowed by sun visibility beyond froxel
  range (mountains in shadow get less in-scatter).
- Acceptance: sunrise to noon to sunset sweep looks right with no manual color tweaks.
  Distant hills go bluer and lighter, stronger toward the sun.

### S2 - Volumetric clouds and cloud shadows
- Nubis approach (Schneider, "The Real-time Volumetric Cloudscapes of Horizon Zero
  Dawn", 2015/2017) + Hillaire 2016 Frostbite clouds.
- Weather map (coverage, type, precipitation), 3D Perlin-Worley base noise (~128^3)
  + detail noise (~32^3), curl-noise distortion, wind scroll.
- Raymarch at quarter resolution, temporal reconstruction (update 1 of 16 pixels per
  frame, reproject the rest), early exit at opacity 0.99.
- Lighting: 6-step light march, multi-scattering octaves approximation, powder term,
  dual-lobe phase (silver lining toward the sun). Clouds receive aerial perspective.
- **Cloud shadow map** (top-down transmittance texture following the camera):
  modulates the sun on terrain, buildings, foliage AND inside the froxels. Moving
  cloud shadows over the landscape are one of the strongest realism cues there is.
  Crepuscular rays through cloud gaps come for free from S3.
- Acceptance: clouds drift, sunlight dims and brightens as shadows pass, no blobby
  or noisy look, <= 1.5 ms on High.

### S3 - Froxel volumetric fog and light (the core of this prompt)
- Wronski 2014 (AC4, compute-based volumetric fog) + Hillaire 2015 (Frostbite,
  physically based unified volumetrics).
- Grid: High 160x90x128, Medium 128x72x64, exponential depth slices out to
  ~200-300 m. Hand off to the S1 aerial perspective beyond that range.
- **Participating media:** global height fog (exponential), 3D noise for uneven density,
  and **local fog volumes** (boxes/ellipsoids with falloff): valley mist at dawn,
  ground fog on the forest floor, mist over water, chimney smoke, dusty barn interiors.
- **Light injection per froxel:**
  - sun x cascaded shadow (low-res PCF) x canopy transmittance x cloud shadow,
  - dual-lobe Henyey-Greenstein (forward g~0.75 + small back lobe g~-0.2),
  - sky ambient x sky visibility (dark under the canopy and inside buildings),
  - GI irradiance from S5 (so fog in shade picks up bounce light),
  - local lights (fires, lanterns, windows at night).
- Blue-noise jitter per frame + temporal reprojection (history ~0.9-0.95, reject on
  disocclusion and fast-moving lights), energy-conserving integration (Hillaire).
- Apply to opaque, transparent (water, glass) and particles in one consistent way.
- If we use three.js, look at its existing `webgpu_volume_lighting` example and
  volumetric lighting model first. Reuse what fits, but the sun path needs real
  froxels with shadow-map injection.
- Acceptance: in the forest toward a low sun, shafts form between trunks with dark
  gaps between them. Shafts through barn wall cracks. No uniform veil, no flicker
  with a still camera, no light leaking through walls. <= 1.5 ms on High.

### S4 - Shadows, next-gen
- **SDSM** (Lauritzen 2011, sample distribution shadow maps): compute depth min/max
  from the depth buffer and fit cascades tightly, a big effective-resolution gain.
- Texel-snapped cascades, cascade blending, far cascades cached and updated
  round-robin (like UE virtual shadow-map caching and CryEngine cached cascades).
- PCSS with the sun's real angular radius (~0.27 deg), clamped kernel, temporal
  blue-noise filtering.
- Sun visibility near range: `V_shadowmap + (1 - V_shadowmap) * T_leaf * leafTint`.
  Far range: canopy density map. Terrain: horizon map.
- **Bend Studio screen-space shadows** (Graham Aldridge, Days Gone, also used in Ghost
  of Tsushima). Public code and SIGGRAPH 2023 slides at bendstudio.com. Port the
  compute shader to WGSL. It adds fine shadows from grass, pebbles, plank gaps and
  fingers that shadow maps miss, near and far.
- Capsule shadows for characters and animals (directional soft shadow + AO).
- Foliage: alpha-tested, wind-matched shadow pass. Alpha mips that keep holes open.

### S5 - Global illumination ("SVOGI-lite")
- Voxel cone tracing (Crassin 2011), the same family as CryEngine SVOGI used by KCD2.
- If we use three.js r186 or newer, start from its `VXGIVolume` addon
  (`three/addons/lighting/vxgi/`): WebGPU voxel cone tracing, diffuse only, single grid
  (resolution <= 256), sun injection from existing shadow maps, 0-2 bounces,
  `directionalRadiance` option against leaking. Then extend it:
  - camera-centered **clipmap**, 3-4 levels (e.g. 0.5 m -> 1 m -> 2 m -> 4 m voxels),
  - **static world voxelized offline or async and streamed per tile** (CryEngine also
    voxelizes static geometry asynchronously). At runtime only re-inject sun light
    (cheap, follows time of day), plus dynamic objects at low res,
  - foliage voxelized with partial opacity from leaf density,
  - outputs: diffuse indirect, large-scale occlusion (multiply with the baked sky
    visibility, take the darker), optional rough specular.
- Medium tier fallback: irradiance probes baked for 4-6 sun positions, interpolated.
- Acceptance: sunlit ground lights nearby trunks and walls from below, alleys pick up
  warm bounce from sunlit walls, forest shade gets a subtle green bounce. NO global
  lift of shadows (light_metrics darkest25 stays within 0.9-1.2x reference).

### S6 - Specular and reflections
- Hi-Z screen-space reflections for puddles, water, wet mud. Fall back to probes/sky.
- Specular occlusion from bent normals + sky visibility, horizon occlusion.
  No glowing edges in dark crevices.

### S7 - Foliage light response (keep and finish)
- Two-sided transmission masked by light-space thickness, sky-colored sheen, per-leaf
  normal bend, crown AO, per-instance variation. Leaves deep in a crown don't glow.

### S8 - The "AAA tricks" layer
- **Dust motes / pollen in light shafts:** GPU particles whose brightness is the froxel
  in-scatter at their position. Invisible in shade, sparkling in shafts.
- Falling leaves and seeds, insects over water, drifting smoke with self-shadowing.
- **Dawn valley mist** and evening ground fog via local fog volumes tied to time of day.
- Sun glints on wet surfaces and water (bloomed specular).
- Light through barn and house cracks into interiors with visible shafts.
- Night: fire and lantern light with flicker, volumetric glow, warm bounce through S5.
- Sun occlusion by clouds dims the whole scene and exposure adapts slowly, like a camera.

### S9 - Camera and post (physical, subtle)
- Physically based bloom (Jimenez 2014, CoD:AW downsample/upsample chain), low intensity.
- Histogram auto exposure in EV100 with tight limits and slow adaptation.
- TAA/TAAU tuned for thin foliage (thin-geometry handling, reactive mask for particles
  and transparent).
- Subtle natural vignette only. Grain, chromatic aberration and lens dirt off by default.

### S10 - Performance strategy and tiers
- GPU timestamp per pass, on-screen profiler overlay, captured in every report.
- Tiers:
  - **Low (WebGL2):** cascades + PCF, SSAO, screen-space light shafts fallback,
    2D sky, no clouds volume (skydome), baked probes.
  - **Medium (WebGPU):** S1, S3 Medium grid, S4 without SDSM, probes instead of S5,
    clouds at reduced steps.
  - **High:** everything, S5 2 clipmap levels.
  - **Ultra:** larger froxel grid, S5 3-4 levels with 2 bounces, full-res SSS.

## BUDGET (1440p output, RTX 3060 class, 60 FPS = 16.6 ms)
| Pass | High budget |
|---|---|
| Atmosphere LUTs + sky | 0.3 ms |
| Clouds + cloud shadow | 1.5 ms |
| Shadows (SDSM, cascades, canopy, horizon) | 3.0 ms |
| Bend screen-space shadows | 0.4 ms |
| GTAO + bent normals | 0.8 ms |
| GI (VXGI clipmap) | 2.0 ms |
| Froxel volumetrics | 1.5 ms |
| Particles | 0.3 ms |
| TAA/TAAU + bloom + exposure + tonemap | 1.0 ms |
| Geometry, materials, everything else | ~5.8 ms |

If a system exceeds its budget, propose a cheaper version (lower res, fewer steps,
more temporal) instead of dropping it.

## PHASES AND GATES
- **Phase 0 - platform and proof harness (STOP and report):** renderer and version,
  WebGPU status, current pass list with GPU ms per pass, feature flags + debug views +
  ON/OFF diff tool + light_metrics.py integration + timestamp overlay. List any browser
  limitation you expect to hit, with a workaround.
- **Phase 1:** S1 atmosphere + S3 froxels (sun + sky only) + S4 SDSM/caching/Bend SSS.
- **Phase 2:** S2 clouds + cloud shadows (wired into surfaces and froxels).
- **Phase 3:** S5 GI (start from VXGIVolume if three.js, clipmap + baked static voxels).
- **Phase 4:** S6, S7, S8 tricks layer.
- **Phase 5:** S9 post, S10 tiers, performance pass on all tiers.
Stop after each phase with the report below.

## VERIFICATION AND REPORT (every phase)
- Fixed cameras + new ones: dawn valley with mist, forest toward a low sun, village
  street at low sun, barn interior with wall cracks, aerial view with cloud shadows,
  night village with fires.
- light_metrics.py vs the photoreal references (same targets as before).
- ON/OFF images + x4 difference for every new system.
- 10-second camera-path capture: no flicker, crawling shadows or ghosting
  (also a still-camera capture: frame-to-frame luminance noise must be minimal).
- GPU ms per pass vs budget, FPS on each tier.

## RULES
- Build real systems from the cited techniques. Read the papers/code before writing.
- Feature flags for everything, commit per system, no gameplay code changes.
- If a WebGPU limitation blocks a technique, say exactly which one and implement the
  closest alternative.
- Don't tune color or grading to hide lighting problems.
