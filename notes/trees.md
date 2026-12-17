# Trees and bushes (floating island)

## Files
- `src/scene/24-trees.js`: placement, the swing, scanned shrubs, footprints, colliders, shade occluders.
- `src/scene/25-treegen.js`: birch, spruce, apple, hazel, thickets, sallow, plus the shared tools (`SK.treegen.tools`).
- `src/scene/25c-hero.js`: the great oak.
- `src/scene/25a-treerender.js`: renderer (depth pre-pass, lit pass, near/light meshes, shadow mesh).
- The forest, impostor and village-tree code is removed (`25b-impostors.js` deleted).

## What is there
- Great oak at `LAYOUT.tree`: fluted and furrowed bole (photo bark), buttresses running out as six roots
  (one reaches the rim and drops over it), hand-placed crooked limbs, four orders of branching, 2,423 leaf
  clumps of photo oak cards, its own shadow mesh. Near 187 k triangles, light 31 k, shadow 29 k.
- A swing on the low south limb: two ropes wrapped round the wood, a plank, a slow pendulum.
- Weeping birch, spruce (lowest boughs lifted so the woodpile stays clear), apple with fruit.
- Bushes round the cabin, rim, pond and roots, with `shrub_01` / `shrub_04` scans. Cleared: 1 m round
  the cabin walls, the woodpile, chopping block, well, garden, path, water and the view cameras.
- `SK.trees.footprints = [{x, z, r}]` for the grass to keep off.

## Measured (headless Chrome, M1 Pro, 1512x860 @2x, render 2268x1290)
| view | tree triangles | tree shadow triangles per frame | cost, trees only |
|---|---|---|---|
| 1 island | 296 k | 80 k | 3.8 ms |
| 2 way home | 288 k | 138 k | 4.2 ms |
| 3 under the oak | 306 k | 124-169 k | 6.2 ms |

Cost = frame with minus without my objects, in a build holding only the tree files
(`--only 24-trees,25-treegen,25a-treerender,25c-hero`), median of 5 interleaved runs of `__sk.bench(12)`.
The depth pre-pass saves 2.6 to 5.8 ms: keep it. Build step: 0.2 s (one full-scene run showed 0.5 s).
Full-scene bench times swung between about 33 and 100 ms across runs, also with the trees hidden,
so they are not a usable figure; not isolated.

## Lighting notes
- Leaves take sky, bounce and sky volume from `sk_surfaceShadowed(s, 0.0)` and add the sun themselves
  (face light + light through the leaf, no specular). The shared sun specular goes white on backlit
  leaves seen edge-on (grazing Fresnel). It showed as pale, speckled "ghost" leaves. A clamp for
  `thin > 0` surfaces in `07-lighting.js` would help grass too.
- Edge-on cards and cards within about 1 m of the lens are cut whole. A screen-door fade there showed
  as hatching.

## Still weak
- Close up with a long lens, some cards seen at a slant smear into streaks.
- Straight under the crown the deepest parts are nearly black.
- The hazels and thickets look like separate round tufts against the sky.
- The root over the rim is not fitted to the meadow's cliff shape; not checked from below.
- Wind and swing were judged on stills only, not on a recording.
- The spruce is almost hidden behind the cabin in view 2 (its spot comes from the layout).
