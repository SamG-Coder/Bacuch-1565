# WORLD-CLASS LOD, VEGETATION AND GRASS - MASTER PROMPT

## MISSION
Make LOD in our browser KCD-style game indistinguishable from AAA open worlds
(KCD2, Horizon, Ghost of Tsushima, UE5). The player must never see a pop, a cardboard
tree, a grass edge or a "fake" distant forest. Forests must read as dense, lit,
three-dimensional volumes at 20 m, 200 m and 5 km. Build real systems, measure them,
and prove every claim with captures.

Known AAA pitfall to beat: in KCD2, players and modders complain that the switch from
full trees to the far "HLOD" trees is too obvious. Our far-field transition must be
better than that.

## PRINCIPLES
1. **LOD by screen-space error, not fixed distance.** Pick LOD from projected size /
   geometric error in pixels, scaled by resolution, FOV and quality tier.
2. **No visible pops.** Every LOD change crossfades (dithered/screen-door, resolved by
   TAA) with hysteresis. Grass geomorphs. Shadows switch LOD in sync.
3. **Lighting parity across LODs.** Same albedo, normals (spherized canopy normals),
   crown AO, translucency, specular and wind on every level including impostors.
   Brightness and color must match at the swap distance.
4. **Silhouette and coverage parity.** Lower LODs keep the outline and the alpha
   coverage of the higher ones. Distant trees must not shrink, thin out or darken.
5. **Same wind everywhere.** One wind field drives LOD0 to impostors (impostors sway
   subtly) and grass.
6. **Data-driven, deterministic placement.** The same seed and maps always give the
   same world, stable when you move.
7. **Proof-driven.** Feature flags, debug views (LOD level colors, crossfade masks,
   impostor frame index, culling stats), captures and metrics for every step.

## STEP 0 - AUDIT (stop and report)
- Renderer (three.js version, WebGL2 or WebGPU), how vegetation is drawn now
  (InstancedMesh, BatchedMesh, merged meshes), draw calls, triangles on screen,
  instance counts per type, GPU ms for vegetation, grass and shadows.
- Current LOD levels per asset, switch distances, transition method, shadow LOD.
- Record a 20 s walk and a 20 s fly-over. Mark every visible pop, grass edge,
  shadow change and color/brightness jump with timestamps.
- Measure: brightness difference between each tree's LOD levels at the swap distance.

## SYSTEM A - TREES (KCD2/Horizon quality chain)
Per species (beech, spruce, fir, pine, oak, birch, alder, bushes):
- **LOD0** full mesh (near). **LOD1** ~50% (fewer small branches, merged leaf cards).
  **LOD2** ~25% (bigger cards, simplified trunk). **LOD3** crown shell (cards on the
  crown hull + trunk). **LOD4** octahedral impostor. **LOD5** far-field forest
  representation (see System E).
- Generate automatically: meshoptimizer simplification (MIT) with attribute-aware
  error for trunks/branches. For leaves, cluster cards into larger cards with
  re-baked textures (alpha, normal, thickness, AO), preserving coverage.
- **Octahedral impostors** (Ryan Brucks / Fortnite approach):
  - Hemi-octahedral capture (trees are seen from above/side), ~12x12-16x16 frames,
    atlas with albedo+alpha, normal+depth (plus AO/translucency mask).
  - 3-frame blending, depth-based parallax, pixel-depth offset so impostors intersect
    terrain and fog correctly. Mip-safe alpha (keep holes open), alpha-to-coverage.
  - Impostors are LIT at runtime with the same lighting model (sun, sky visibility,
    GI probes, translucency), not baked lighting.
  - Shadows: impostors cast shadows from their depth atlas in near/mid cascades,
    canopy density map in the far range.
  - Reference: agargaro/octahedral-impostor (three.js, MIT, work in progress) and
    Godot/Unity implementations. Evaluate, reuse or write our own.
- **Transitions:** dithered crossfade over ~10-15% of the switch range, hysteresis
  5-10%, TAA to smooth the dither. Each object uses the SAME LOD in a given shadow
  cascade (Horizon does this to avoid shadow popping).
- Acceptance: at each swap distance, LOD n vs n+1 average color difference
  dE < 3, luminance within 5%, alpha coverage within 5%. No visible pop in captures.

## SYSTEM B - GRASS (Ghost of Tsushima class)
- **Per-blade procedural grass**: blades generated in the vertex shader from instance
  ID (no stored geometry), cubic Bezier shape, taper, side curve, tilt and bend
  per blade.
- **Clumping**: Voronoi/noise clumps that drive height, color, facing and lean per
  clump, so grass looks like real tufts instead of random noise.
- **Blade LOD**: high LOD ~15 verts, low LOD ~7 verts, vertex geomorph between them
  near the switch point (no pop). With distance: fewer blades but wider ones
  (about half the count, twice the width) so coverage stays.
- **View-space thickening**: blades seen edge-on get widened in view space so the
  field never looks sparse.
- **Wind**: scrolling noise sampled at the blade anchor, gusts traveling across fields,
  per-clump phase. **Interaction**: player, horses and NPCs bend grass with recovery.
- **Lighting**: translucency, sheen, AO toward the base, ground color at the root,
  normals blended toward the terrain normal at distance (no glittering).
- **Far field**: beyond the blade range, the terrain shader shows "grass" (matching
  color, anisotropic sheen, normal noise, wind-driven brightness waves), so there is
  NO visible grass edge. Density fades by thinning blades, never by alpha.
- **Spatial dithering of LODs**: lower LODs remove a subset of the higher-LOD blades
  instead of a separate set, so transitions are invisible.
- Implementation:
  - WebGPU: compute pass for placement, culling and LOD per tile, indirect draw.
  - WebGL2 fallback: tile-based instanced chunks, CPU/worker frustum culling and
    per-tile density LOD, blade generation in the vertex shader.
- Budget reference: Ghost of Tsushima renders tens of thousands of blades on screen
  in a few ms on PS4. Target <= 2.5 ms for grass on High.

## SYSTEM C - GROUND COVER, FERNS, FLOWERS, SAPLINGS, DEBRIS
- Horizon-style **density-based procedural placement**: ecotope/biome maps
  (moisture, slope, canopy openness, distance to path, soil) drive which assets and
  how dense. Deterministic and locally stable, streamed per world tile.
- Clustered placement (patches and gaps), size/rotation/tilt/color variation,
  rules (ferns in shade, flowers in clearings, saplings at forest edges, debris under
  trees, nothing on paths).
- 2-3 LODs per asset + cross-billboard far LOD, dithered transitions, cull by
  screen size (small things disappear by thinning, never popping).

## SYSTEM D - CULLING AND INSTANCING INFRASTRUCTURE
- WebGL2 path: @three.ez/instanced-mesh (InstancedMesh2: per-instance frustum
  culling with BVH, LOD with hysteresis, shadow LOD) and/or BatchedMesh with
  @three.ez/batched-mesh-extensions (WebGL and WebGPU builds). Culling and LOD
  selection in workers. Separate shadow-pass culling per cascade.
- WebGPU path: GPU-driven culling + LOD selection in compute, indirect draw,
  Hi-Z occlusion culling from the previous frame's depth.
- Terrain/hill occlusion for far forests (horizon-based), so hidden valleys aren't drawn.
- Report draw calls, instances submitted vs visible, triangles, GPU ms.

## SYSTEM E - FAR FIELD (where KCD2 struggles)
- **Forest far field** beyond impostor range: clustered impostor batches per forest
  cell, transitioning into a canopy heightfield/shell layer (crown-shaped bumps with
  normal, color and AO from the actual trees) and finally into terrain macro color
  at many km. Optionally voxel/billboard clouds of canopy.
- The far forest must keep: lit sun side vs shaded side, darker gaps between crowns,
  species color variation (beech vs spruce), clearings and edges, aerial perspective.
- Crossfade between far-field layers with dithering, matched brightness and color.
- **Village HLOD**: merge distant village clusters into proxy meshes with baked
  textures (roofs, walls, silhouettes, chimneys and smoke kept), dithered swap.
- **Terrain**: CDLOD/geomorphing clipmaps without cracks or popping, far normal maps,
  macro color that matches the vegetation at distance.

## SYSTEM F - STREAMING AND MEMORY
- World tiles loaded asynchronously by distance and view priority, no frame hitches
  (budget per frame for uploads, workers for decoding).
- Compressed assets: meshopt-compressed geometry, KTX2/Basis textures, impostor
  atlases with mips. Memory budget per tier, eviction by distance.

## BUDGET (1440p, RTX 3060 class, High)
| Category | GPU budget |
|---|---|
| Trees (all LODs incl. impostors) | 3.0 ms |
| Grass | 2.5 ms |
| Ground cover | 1.0 ms |
| Vegetation shadows | 2.0 ms |
| Far field + terrain | 1.0 ms |
Tiers Low/Medium/High/Ultra change blade range/density, impostor resolution,
LOD bias, shadow LOD bias. Never change the look of a transition, only distances.

## VERIFICATION (every phase)
- Captures at 50 m, 200 m, 1 km and 5 km from fixed bookmarks, plus the 20 s walk
  and 20 s fly-over. Zero visible pops, edges or brightness jumps.
- Automated pop detector: per-frame difference spikes in regions where an LOD
  changed. Report the count before/after.
- LOD parity sheet per species: LOD0..LOD4 side by side at their swap distances,
  with dE, luminance and coverage numbers.
- Debug view screenshots: LOD colors, crossfade mask, culling.
- Lighting metrics (light_metrics.py) must not regress.
- GPU ms per category, draw calls, instances, triangles, memory.

## PHASES
0. Audit (stop and report).
1. Infrastructure: culling, screen-space-error LOD selector, hysteresis, dithered
   crossfade, shadow LOD sync, debug views, pop detector.
2. Trees: LOD chains for all species + octahedral impostors with full lighting parity.
3. Grass: per-blade system, clumping, geomorph LOD, terrain far-field grass.
4. Ground cover and procedural placement with ecotope maps.
5. Far field: forest layers, village HLOD, terrain LOD.
6. Streaming, memory, tiers, performance pass.
Stop after each phase with before/after captures, parity sheets and metrics.

## RULES
- Study the references before coding: Ghost of Tsushima procedural grass (GDC,
  Eric Wohllaib), Horizon Zero Dawn GPU procedural placement (GDC 2017, Jaap van
  Muijden) and vegetation (GDC 2018, Gilbert Sanders), Ryan Brucks' octahedral
  impostors, UE5 Nanite Foliage/Voxels notes, meshoptimizer docs.
- If a browser limit blocks a technique, say which and implement the closest one.
- No hiding pops with fog or by shortening view distance.
- Feature flags, commit per system, no gameplay changes.
