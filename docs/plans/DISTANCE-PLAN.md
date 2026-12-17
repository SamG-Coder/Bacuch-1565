ROUND: DISTANCE + SHADOW COVERAGE - MAKE IT IMPOSSIBLE TO MISS ANYTHING
WHAT HAPPENED
After the vegetation pass some trees look better, others didn't change, and in the distance NOTHING changed. Many objects still don't get shadows, and distant grass has no shadows at all. Fixes were applied per material, so some paths were missed.
Measured on the river camera (linear luminance):

* Near tree on the left: median 0.037. Correct, the near range works now.
* Distant meadow + trees: median 0.31, p90 0.99, saturation 0.15.
* Distant conifers: median 0.37, p90 1.0, saturation 0.14. Reference (Toni Macaroni, distant forest): median ~0.027, saturation ~0.38. => The distance is 10x too bright and nearly white. A milky haze/fog layer is overpowering everything beyond ~100 m, so any distant fix is invisible under it.
* The grassy river bank is a near-vertical wall covered in identical grass cards, uniformly lit, with no shadow from the trees on top.

THE APPROACH
Stop fixing materials one by one. Build engine infrastructure that (1) forces every material through one lighting path, (2) gives every pixel at every distance a sun visibility value, and (3) automatically detects anything that is missed.
STEP 0 - HAZE / FOG AUDIT (do first, stop and report)

* List EVERY system that adds distance haze, brightness or color: scene fog, aerial perspective LUT, height fog, volumetric froxels, sky blending at the horizon, any post-process "atmosphere"/haze/bloom pass, exposure. Show how each is combined. Check for STACKING (several systems each adding haze).
* Toggle each one ON/OFF on the river and village cameras and report the change in the distant regions.
* Physically calibrate: on a clear summer afternoon (visibility 20-40 km), haze at 1 km adds roughly 10-20% of the final color, not 90%. Distant forests stay darker than meadows, blue-green, with lit and shaded sides.
* In-scattering must be multiplied by sun visibility (sun part) and sky visibility (sky part). Shadowed valleys and forest masses keep darker haze.
* The sky near the horizon is bright but not clipped white (p99 < 0.95 sRGB in the sky, blue-white gradient).

STEP 1 - ONE LIGHTING FUNCTION FOR EVERYTHING

* Create a single shading module (e.g. `evaluateLighting(surface, view)`) that is the ONLY place where sun x shadow, ambient x sky visibility x AO x GI, specular x occlusion, translucency (masked), fog/aerial perspective are computed.
* Every material calls it: buildings, terrain, trees (all LODs), impostors, bushes, ferns, grass (all zones), far-field grass shader, water, rocks, props, particles, characters.
* Remove duplicated lighting code from material shaders. Add a check (grep/lint in the build) that fails if a shader samples the shadow map, ambient or fog outside the module.

STEP 2 - GLOBAL SUN VISIBILITY AT EVERY DISTANCE
Every pixel must get a sun visibility value, near to horizon:

* 0-20 m: high-res cascade + PCSS + screen-space contact shadows.
* 20-200 m: mid cascades (all vegetation casts, alpha-tested, wind-matched).
* 200 m - 1 km: cached far cascades (update round-robin) with shadow-only proxies (low-poly tree/building proxies or impostor depth).
* 1 km to horizon: a world-space far shadow map: terrain + canopy height field (from the canopy density/height map) rendered from the sun, updated only when the sun moves enough. Plus a terrain horizon map for hill self-shadowing.
* Screen-space shadows (Bend Studio / Days Gone style) on top at ALL distances: short ray march along the sun direction in screen space. Days Gone used it to greatly improve distant shadow detail. It adds shadow to distant grass, bushes and tree bases that the maps can't resolve.
* Smooth blend between all layers, no seams or popping.
* Distant grass (zones C and D, far-field terrain grass shader), impostors and terrain MUST read this sun visibility. A tree on a meadow at 300 m casts a visible shadow on the distant grass.

STEP 3 - LIGHTING VALIDATION MODE (catches everything missed)

* In a debug build, every material writes a bitmask of which lighting terms it evaluated (sun, shadow layer used, sky visibility, AO, GI, specular occlusion, translucency mask, aerial perspective) to a debug render target.
* Debug overlay: pixels missing a required bit turn red/magenta, with the material name on hover/click. Report a screenshot of every camera in this mode.
* Second overlay: sun visibility value per pixel (grey) and which shadow layer provided it (color), so gaps in coverage are visible at a glance.

STEP 4 - SHADOW TEST RANGE (automated coverage test)

* A test scene: a huge occluder wall casting a shadow band across rows of EVERY asset type (each tree species and LOD, impostor, bush, fern, grass zone A-D, far grass shader, flowers, rocks, props, terrain, water, a character, a building), placed at 5, 25, 80, 250, 1000 and 3000 m.
* Automatically measure each asset in sun vs in the shadow band. In shadow it must be 4-6x darker (minus translucency where allowed). Output a table: asset x distance -> ratio, PASS/FAIL.
* Run the range after every change. A round is done only when every cell passes.

STEP 5 - DISTANT VEGETATION LOOK (after Steps 0-4)

* Distant trees and impostors: crown AO, dark gaps between crowns (canopy sky visibility), lit/shaded sides, lower specular and translucency with distance.
* Distant grass: sun visibility from Step 2, darker in tree shadows and in valleys, matched color from the blade-field calibration, wind brightness waves.
* Targets on distant regions: forest median 0.025-0.045, p90 <= 0.16, saturation
= 0.30. Meadows in sun clearly brighter than forests, shadows visible on them.

STEP 6 - SLOPE RULES FOR VEGETATION

* No upright grass cards on steep banks. By slope: < 30 deg normal meadow, 30-45 deg sparser grass, moss and roots, > 45 deg exposed soil, roots, stones, ferns and grass overhanging from the top edge. Blades grow toward the sky (not along the surface normal) and bend downhill.
* River banks: wet darker soil near the water line, reeds/sedges only near water, undercut edges, overhanging grass shadows on the bank.

TARGETS

* River and village cameras: distant regions median <= 0.05, saturation >= 0.28, sky not clipped. Near range unchanged (no regression).
* Validation mode: zero red pixels on all cameras.
* Shadow test range: every asset x distance cell PASS.
* Tree shadows visible on grass at 300 m and in the 1 km view.
* Lighting metrics vs references stay in range. GPU ms per layer reported.

RULES

* Step 0 report first, then stop. Then Steps 1-6 in order, each with before/after on all cameras, validation-mode screenshots, the test-range table and GPU ms.
* Never hide problems with more fog, exposure changes or shorter view distance.
* Feature flags and one commit per step.
