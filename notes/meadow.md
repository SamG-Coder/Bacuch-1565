# Meadow helper: the island itself

Changed mid-task from a village meadow to the floating island. The standing-crop system, the
far-terrain rings and the old stone and straw plant kinds are deleted.

## Files
| file | what it does |
|---|---|
| `src/scene/21-ground.js` | One 7.5 cm grid over the top, baked on workers: height with carved ruts and their lips, boot and hoof prints, clods, turf hummocks, eased brook banks; maps for way, yard, water distance, litter, moss, rock, growth, flowers, rim, rut groove and print masks. Same data for CPU placement and every shader (`SK.GROUND`). `clearFootprints()` empties the sward under `SK.trees.footprints`. |
| `src/scene/20-terrain.js` | Top mesh cut exactly at the rim, lifted by the photo height maps. Photo turf, mud, hay, litter, soil, rock used in their own colour (turf tint 22%). Path: dust, gravel drifts, tracks, fine grit, straw, damp ruts, cracked crust, puddles. Pond shore and bed with caustics. Curvature shading from the height grid. |
| `src/scene/22-water.js` | Pond and brook (flow ripples, refraction, absorption, marched reflection plus sky, glints, lip white water) and the waterfall (three sheets on a thrown path, spray, mist). |
| `src/scene/22a-cliffs.js` | Overhanging turf lip with hanging blades, soil band, strata and jointed rock, hanging teeth, stones in the soil, eight floating pieces with grass, roots and rootlets, ivy. |
| `src/scene/26-groundcover.js` | Blades grown in the vertex shader from a cell grid: clumps, tussocks, undergrowth, seed stalks, gusts, rim overhang, tufts invading the path. No cards. |
| `src/scene/27-plants.js` | Modelled flowers, weeds, ferns, nettles, reeds, sedge, lily pads, moss cushions, garden vegetables. One draw per kind and detail level. |
| `src/scene/27a-scans.js` | Places the `SK.PLANTS` scans (near and light objects per clump). Bushes left to the trees helper. |
| `src/scene/27c-debris.js` | Real meshes on the ground: grit, pebbles, worn flat stones, cobbles, boulders, brook stones, crumbs, straw, leaves, twigs, wood chips, mushrooms. |

## Hooks into other people's code (check these if core changes)
- `27a-scans.js` wraps `engine.render` and rewrites `obj.instances`, `obj.instanceCount`,
  `obj.visible` and `obj.bounds` of its own renderer objects.
- `26` moves the grass to the front of `engine.customs`; `27` puts plants second.
- My plant tally is `SK.FLORA` (`SK.PLANTS` belongs to the asset pack).

## Measured (headless Chrome, M1 Pro GPU, render 2268 x 1290)
- Ground triangles: top 342k, cliffs and floating pieces 298k, debris about 70k in view: about
  0.71M (budget 1.5M).
- Vegetation triangles by view: blades 0.12M to 0.65M, scans 0.16M to 0.80M, modelled plants
  0.04M to 0.13M: at most about 1.6M (budget 3.5M).
- Whole scene: 156 draws in view 1, 282 in view 2.
- Boot, my build steps (terrain, cliffs, water, grass, plants, scans, debris): 0.7 s to 1.4 s in
  the runs used here, higher when the machine was busier. The old terrain step alone took 3.8 s.
- Frame time: **the 45 to 60 fps target is not shown.** Best of six short runs with a GPU sync
  each frame: 53 ms in view 4, 44 ms in view 1. Another headless Chrome (29 processes) was
  running on the Mac, and the baseline drifted from 46 ms to 106 ms inside one session, so
  these are upper limits, not a clean measurement. An empty scene took 5.5 ms. Measure again
  on an idle machine before tuning further.
- Paired on/off runs (noisy) put the ground shader, the scans, the cliffs and the trees at the
  top of the cost.

## Still weak
- Frame time (above). Next things to try: thinner scan foliage (alpha-tested overdraw), a
  cheaper ground shader far from the eye, fewer cliff vertices.
- View 5's camera stands inland and does not see the fall. A view that does:
  pos `[22.5, -0.2, 16.5]`, target `[14.4, -2.2, 10.9]`, fov 50, absolute heights.
  From the current camera the brook near the rim looks like a flat glassy sheet.
- White water on the lip still looks grainy.
- From the island view the sward reads as a fairly smooth carpet and flowers barely show.
- From far off the turf lip still reads as a rounded green edge.
- Near the lens in view 4 the tall grass on the right is thick and upright; some short blades
  along the path edge still look like dark strokes.
- Pale smooth humps between the ruts read a little like sand.
- Not tested: Safari/WebKit, phones.
