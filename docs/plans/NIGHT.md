# Overnight order, 2026-12-13 (owner asleep, work alone, ask nothing)

Verbatim:
"ok, and one more thing, an overnight run, I'm going to sleep, I need total improvement and polish of the low quality stuff, you must find on your own what has low quality, what is ugly, for example the grass blades again look strangely odd in the last screenshots you sent, I don't know why, I need realistic top-quality furnishings and interiors with proper lighting like in KCD2, study everything on the internet on how to do it properly. Trees must not be just blurry clumps, but their leaves and lighting must be nicely visible, as in KCD2, study the visuals of trees, including the distant ones from KCD2!, sun light tones that flash from above, total masterpiece real life graphics. extreme realism, I understand that performance will be lower, but I want Unreal Engine 5.5 quality of everything possible. world class, do not skip a single one of my requests, recreate the graphics from the pictures 1:1. Focus on the shadows of the grass etc., lighting, and then forests, totally realistic forests, keep going until the graphics are realistic at the level of the UE5.5 graphic demo or the reference screenshots. graphics masterpiece. Massively improve this project, implement improvements I'd never think to ask for, and iterate until gains are marginal. With the shrubs focus on what is next to them, how it is built, as in the last photo, a masterpiece, simply. Interiors then realism and realistic graphics of this period, without flying or bugged elements. For each thing do not guess, but adjust the engine, use special tricks so you achieve the best agentic result, everything is up to you, do it and build proper systems. rocks make insanely more realistic too, rocks are ez and everybody likes their realism. high res textures ideally for everything. but still keep things optimized without changing visual quality, only improve visual quality always."

References: the owner's own pictures (in $T/ref/n*.jpeg, taken from the chat). Look only; never copy pixels into the project.
- n: three forest pictures: beech and spruce trunks a metre thick with mossy root flares, ivy up the trunks, warm sun shafts through mist from high behind, a dark near wood against a pale lit gap, brown damp path with roots, puddles and leaves, brook with mossy boulders and small falls, log bridge with rails, fallen mossy trunks with bracket fungi, ferns, clover carpet, split-rail fence, wayside cross with a little roof.
- n: road picture: wide way with two worn ruts, middle strip of tufts, beds of pebbles of every size, grass one colour with paler tips and seed heads, bushes with visible twigs.
- n: meadow picture and its crop: trees built of separate leafy boughs with sky between them; bushes are open, twigs show, feet grow out of tall weeds, nettles and bramble at a fence and a hut; thatch grey-brown in tiers, moss in patches.
- n: our own bad boulder and crowns: leaves like round scales, yellow green, smeared.

Rules: no downloads without asking, no subagents, nothing committed, Slovak to the owner, full-size pictures at the end, quality never down for speed.

## Log

- Grass: narrower, longer, bent blades with dry tips; sky, shafts and wood grade measured against the references.
- Trees: leaf light (sky fill, light through the leaf); brook path with bridge and boulders.
- Moss as shells (SK.GLSL_PELT): rocks 23, dead wood 24, tree feet 25b; within 9 m.
- Interiors: src/scene/35-interiors.js, 18 houses enterable, swinging doors, window light (sk_windows in 07), dust beams in 09, flames, colliders and floors. Walk test: 41 ways, none stuck.
- Thickets: SK.THICKETS in 25-forest, undergrowth in 27-plants; leaves are cut away inside rooms (SK.GLSL_ROOMS).
- Houses are meshed while the land workers run (SK.models.raise). Boot 33 -> 31 s headless, of which 8 s is baking tree pictures on the card.
- tools/shot.mjs waited 45 s for another game's flag; fixed.
- Speed at 1905x1134: 36-38 ms walking, 26 ms in a room, 33 ms in the wood. Unchanged from before the night.
- Open: tree picture bake could be cached; church, castle tower and barns have no interior.

## Grass rebuilt, 2026-12-13 (owner: "grass engine must be entirely reworked", "tone of trees and vegetation more unified")
- src/scene/25d-tufts.js: eight kinds of tuft, six plants each, 56 bent blades with shade worked out by rays; one texel row a tuft plant. 26-groundcover.js only sets tufts out. Old blade engine: attic/pre-tufts.
- Tufts and their shadows are worked out once each (sheet, sunSheet); leaving that out costs 2-5 ms.
- g_drift (21-ground): straw and lush drifts in the meadow tone, used by tufts, carpet, far tufts and ground alike.
- sk_among (07): shade among leaves is warm green. Grade (09): one common green outside woods. tr_leafLight (25b): far beech and spruce drawn together.
- Measured with scratch veg.py: grass red/green 0.94-1.02, blue/green 0.49-0.56; references 0.94-1.04 and 0.33-0.59.
- tools/shot.mjs kills its browser when it is stopped; an orphan had held graphics memory for two hours.

## 2026-12-13, light and forest after KCD2
- Light and haze are reworked (06b-world-light, 09a-air). The forest colours hold to the measured shots from KCD2 (tools/realism/kcd.json), somewhat more saturated on request. Meadows have a light haze into the distance.
- New fern 27d-fern (own, drawn at startup), deep bark with shadows in the cracks and moss, sculpted forest floor, lighter young spruces, matt branches with bark.
- Backups: attic/new-light-1 to 7, attic/forest-1 to 3 (the last one = this state).
- Speed in the forest at full quality: about 51 ms per frame (46 ms before the forest work).
- Not finished: the final measurement of all 14 views and a check of the page tools/realism/index.html.

## 2026-12-13, look calibration, steps 1 and 2 (branch bohemia-realism, one commit a step)
- Measuring: `python3 tools/look/run.py <label> "<note>"` takes six fixed views (views.json) and logs to tools/look/log.jsonl. Green saturation here is HSV; the owner's 0.45 is about 0.53 on this scale.
- Parts of the light alone: `?show=direct|ambient|ao|shadow|stops`, or `__sk.show('ao')`.
- The old film curve was the main cause of black shade: it turned 0.05 into 0.009. Now AgX (FS_FINAL in 09-post.js), no S-curve, no black taken away.
- Baked AO no longer darkens the sun on ferns, plants and crowns. The short on-screen shadow (sk_contact) still does: it is a shadow, not AO.
- Deep forest median 0.020 -> 0.067, below 0.01: 29.7 -> 3.8 %. Meadow 0.183 -> 0.170, 9.7 -> 3.9 %.
- Open: meadow green hue spread 21 (target 25), street 6.0 % below 0.01, aerial view paler than before, some flat bright patches on the forest floor.
- Never two copies of the game at once: Brave and the app's hidden browser pane together crashed the graphics process of both, and Brave then refused WebGL. Close the pane, reload.

## 2026-12-13, light structure and sun in the woods (round 3)
- Report: LIGHT-AUDIT.md. Cameras: tools/look/eight.json (1 to 8, a to f), run with tools/look/cams.py.
- Derivatives across unlike pixels gave thin plants false sun in the shade: share a shadow sample only inside one family (see `alike` in 07-lighting.js).
- Canopy density lives in layer 5 of uOcc, made in 06a-crest.js for each hour; sk_leaves, sk_canopy and sk_pinholes read it, and the air (09a) uses the same holes.

## 2026-12-13, the wood's floor: places, new plants
- `src/core/02c-woodplaces.js` (SK.woodPlace) says what sort of place a spot is: leaf, moss, berry, fern, herb, grass. Ground (21, in a worker: the file list there is a regular expression), plants (27), ferns (27d) and scans (27a) all ask it.
- `src/scene/26b-wood-plants.js`: 18 new kinds modelled in code (oxalis, mossbed, hairgrass, lily, woodruff, heather, horsetail, fireweed, foxglove, sprout, youngtree, windflower, wildberry, five mushrooms, anthill). Kind options: tall (depth of its own shade), lie (follows the slope), cast (throws a shadow).
- The grown `sapling`, `anemone` and `strawberries` are no longer used in woods: big dark leaves, plate-sized flowers.
- Stone runs in 23-rocks have their own dice (`late`), so trees elsewhere stay where they were. To look at one kind alone set SK.TRY.
