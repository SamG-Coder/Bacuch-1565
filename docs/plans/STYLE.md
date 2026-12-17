# How this map gets its look

Read before the next screenshot. Colours are sRGB means measured from the reference pictures; the pictures themselves never enter the project.

## Targets
| what | sRGB |
|---|---|
| road in sun / shade | 162 141 118 / 57 54 50 |
| shingle roof in sun / shade | 101 96 91 / 33 35 38 |
| thatch | 96 80 67 |
| grass | 86 89 48 |
| tree crown, shade / middle / sun | 18 25 21 / 37 45 35 / 104 113 95 |
| open shade on earth | 41-52, sunlit earth 10-20 times brighter (linear) |
| under eaves, inside sheds' doorways | 15-35 |
| log wall, shade | 46 44 45 |
| sky, middle | 139 174 235 |
| wood interior, median brightness | 40 of 255, brightest 5 % at 138 |

## What made the difference
- **Light first.** Tune exposure, sky and fog until a grey-brown road reads right, then touch materials.
- **Nature is less green than you think.** Every leaf and grass colour here is duller than its first version.
- **Grass has a dark foot.** Blades are lit at the tip and nearly black at the root; that is what gives a meadow depth.
- **Roads are packed dust**, pale, with stones in clusters at the edge. Mud cracks only in a few spots.
- **Plaster is dirty**: rain streaks below eaves, older coats, patches where the rubble shows.
- **Moss grows on upward stone**, never evenly.
- **A wood's floor is leaves, moss and ferns.** Tall grass only where no tree stands: `21-ground.js` and `25-forest.js` share one noise for that.
- **A crown is a third gaps.** Shadows need holes (`uThin`) or a wood turns flat black.
- **Mist lies relative to the ground**, not at a fixed height.
- **Nothing evenly spaced**: houses, trees, stones and haycocks all go through noise, not steps.

- **Pale leaves are held down in the light code.** Linden and ash turn to mint in full sun unless bright greens are compressed (`tr_leafLight`).
- **A spray alone in the air looks like a fault.** `tools/trees/bake.mjs` drops leaf cards with no neighbours; its twig is too thin to see from afar.
- **Real bark beats painted bark**: trunks use the same scanned textures as the rest of the map, only tinted.
- **The wood floor needs small things**: dead leaves, twigs, cones, bilberry, one seedling. Ferns only in drifts (at most one per square metre).
- **Verges are never clean**: burdock, mugwort, thistle, white umbels, tussocks (`27-plants.js`), climbers on walls and fences (`plantClimbers`).
- **Field stones take the plain `rock` texture.** A photo of a stone wall on each stone gives stones within stones.
- **Boughs start inside the trunk.** Each first point is led back to the middle of its bearer (`tools/trees/bake.mjs`); otherwise cut ends stick out of beech and hornbeam.
- **The next wood comes up under the old one**: thickets of young spruce, rowan and hazel between the trunks, bare floor elsewhere (`25-forest.js`).
- **No tree stands on bare grass.** Open land gets thickets, low grazed bushes, and shrubs crowding one side of each lone trunk (`25-forest.js`); `G.letGrow` raises the grass and weeds round them. Leave some glades open.
- **Big clouds, hard shade.** Small even clouds look cheap; low noise frequency and dark bellies look like the references.

- **One film curve, nothing stacked on it** (`film()` in `09-post.js`). Contrast, black and white live in its three numbers; a second S-curve or lifted black makes haze.
- **Shade is dark where the sky is hidden.** Open shade was right long before the picture was: what lacked was the dark under eaves, carts, hedges and inside crowns (wide ring in the occlusion pass, `creases` squared, low `sk_sideFill`).
- **Shadow edges soften with distance from what casts them** (a hundredth of the way): crisp at a stone, a few centimetres for a roof, melted for a tall crown.
- **A leaf glows only where the sun reaches it.** A glow term that ignored shadow made every crown look lit from inside and killed all depth. Leaves are grey-olive (`sk_leaf`), far duller than grass.
- **Crowns are gathered in boughs** (`boughs()` in `tools/trees/bake.mjs`), each a dome: bright on top, dark under. Leaves spread evenly are noise.
- **Ruts are wide and worn.** Narrow grooves with painted darkness look drawn on; let the shadow do it.

## Engine traps
- One mesh of 170k triangles slowed the cliff view from 30 to 88 ms. Big rocks are cut into blocks of about 9k triangles, unseen blocks skipped.
- Never queue many frames without `engine.finish()`: graphics memory went from 4 to 10 GB and everything stayed four times slower. `__sk.advance` now waits.
- The middle shadow map is drawn every fourth frame, sooner when the walker turns or runs.
- A texture's layout is raw bytes in `rocks.bin`: make a `Uint32Array` before reading indices.
- `?mem=1` then `SK.memory()` lists what every buffer and texture takes.

## Checking
`leafq.py`-style check for crowns: compare the 5, 25, 50, 75 and 95 % brightness of one crown with a reference crown, not whole pictures. Look at every part at full size before calling it good. Frame timings mean nothing while another render runs on the same machine.

`tools/compare.sh <ref> <label>` puts a reference beside our saved camera (`tools/refs.json`). Judge speed at running pace, not flying: flying rebuilds the grass all the time.
