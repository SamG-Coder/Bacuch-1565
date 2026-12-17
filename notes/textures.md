# Textures, plant scans and the cabin

## Asset pack (`tools/pack-assets.py` -> `assets/pack.js`, 20.9 MB)
`python3 -I tools/pack-assets.py --ext <ext dir>` (`--only materials|cards|plants` rebuilds one
part and keeps the others). Needs numpy, Pillow, scipy, OpenCV. Sources are CC0 from Poly Haven
and ambientCG only; the downloads are read as images, JSON and raw numbers.

- **Materials:** 22 materials from 15 photos (1K). Colour is matched to `03-materials.js`
  (`tone`, `sat`, `contrast`) when the page loads, so materials can share a photo. The timber
  photo has its board gaps removed (`log`, `beam`). Where a displacement map was flat, height is
  rebuilt from the normal map. Rows are stored bottom-up, so GL normals match the engine's v.
- **Foliage cards:** 26 composed from scanned leaves, grass blades, seed stalks and the plant
  atlases. Needles on spruce and pine are strips of blade photos. White, red-blue, purple and
  clover cards get their flower heads from the Rust kernel at load (`paint_foliage(cell + 100)`).
- **Plants:** `SK.PLANTS` has 11 scans (83 clumps), each with a near and a light version.
  Triangles were cut by quadric collapse plus thinning of whole pieces (`shrub_01`: 156k to
  3 x 3.6k).
- Without the pack, the Rust kernel paints every material and card (`rust/src/`).
- Texture step in headless Chrome: 0.9 to 1.3 s with the pack. Slowest jobs are the painted
  ones (end grain, iron, leather, birch bark: about 200 to 250 ms each).

## Cabin (`src/scene/30-village.js`, replaced entirely)
Hewn notched logs with end grain and broken lime chinking, a rubble footing, thatch with real
thickness, courses and about 9,000 loose straws, crossed ridge pegs, rafters, plank gables,
porch with its own shingles, strap-hinged door, shuttered glowing windows, stone chimney with
smoke, bench, barrels, woodpile, chopping block and axe, wattle fence, roofed well, lantern.
House 7.1 x 3.9 m; the porch fills the rest of the plot so grass does not grow through it.

- About 242k triangles, 7 draws, plus about 340k shadow triangles. Build 0.12 s on an idle
  machine (0.4 s seen under load).
- Frame time at view 2 with the cabin shown and hidden: 37.5 and 39.0 ms (no measurable cost).
  That is a forced-sync headless benchmark of the whole scene, with other modules still changing.
  One earlier run read 84.6 ms. 60 fps in a real window is **not verified**.

## Still weak
- Bushes (trees module) bury the woodpile; the trees helper has been asked to clear it.
- The terrain shader mostly keeps the ground photos' light and shade, not their colour. Using
  the albedo directly was suggested to the meadow helper.
- Only 1K sources were downloaded, so there are no 2K hero ground textures.
- Nettle card leaves are smoother than real nettle; birch bark, end grain and iron are painted.
- Smoke is thin against pale cloud.
