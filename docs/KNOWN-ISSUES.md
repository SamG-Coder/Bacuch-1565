# Known issues

> Working notes from the time the game was built by Claude agents, translated from Slovak. Some files and branches they name were not published.

One place for all faults found. A new fault is written here as soon as someone sees it (the owner or me). A fault is done only when the check in the last column and a shot confirm it.

Status: ⬜ open, 🔧 in progress, ✅ fixed and verified, 👁 waiting for the owner's look.

| No. | Fault | Who and when | Cause | Fix | How it is verified | Status |
|---|---|---|---|---|---|---|
| 1 | Black seams between beams, boards and stones; walls look dirty | owner 16 Dec | Darkness baked into the objects was counted on top of the image shadow | `bakedShade` 0.22 outside (08) | `okno.py`: soft contrast in the shadow | 👁 |
| 2 | Black holes under roofs, in the passage, behind a corner | owner 16 Dec | Seven measurements of the same corner were multiplied | Only one counts (07, `sk_openOnce`, `sk_house`) | `tools/look/cierne.py`, whole map | 👁 |
| 3 | Boards in the sheds painted black (reflectance 0.2 %) | me 16 Dec | Too dark a shade when building | `leastPaint` 0.05 (08) | `cierne.py` | 👁 |
| 4 | Shadows are too bright after the fix | owner 16 Dec | Fix no. 2 raised ordinary shadows too, not only the holes | Replaced by number 13 | by eye in several places | 👁 |
| 5 | A bush or tree grows through a wall, roof or floor | owner 16 Dec | Plants were spread without regard to the real shape of the building | `25a-clear.js`: turn, move away, shrink, otherwise remove | `tools/checks/rastliny.js`: from 145 to 34; the rest are branches through gates and fences | 👁 |
| 6 | Roofs and walls of neighbouring buildings run into each other | owner 16 Dec | Buildings in the yard stand closer than their eaves allow | | check of buildings against buildings | 🔧 |
| 7 | Black stripe across a trunk on the trestle (saw blade), black hen | owner 16 Dec | Flat black paint without gloss | | close-up look | 👁 |
| 8 | Dormer window on the inn | owner 16 Dec | | Removed | shot | 👁 |
| 9 | Straw roof on the inn's wing | owner 16 Dec | | Wooden shingle | shot | 👁 |
| 10 | The gateway roof hung next to the houses | owner 16 Dec | Moved, and with its own gable | Runs into both houses | shot | 👁 |
| 11 | When switching the view, the graphics report WebGL errors | me 16 Dec | Unknown; it was also in an older version | | `getError` during switching, 0 errors | ⬜ |
| 13 | Shelter lit evenly from inside; black stripe under the eave | owner 16 Dec | Coarse light cells, an artificial lower limit of brightness and an imprint of the building on the ground | New calculation by rays: how much sky is visible and what the sunlit yard and walls reflect (06c, `sk_yardLight`) | shots `pris`, `s010`, morning and evening | 👁 |
| 14 | Oven has no chimney, the fire burns in front of the opening, a stool inside the oven | owner 16 Dec | Oven built in 34zb | helper, branch `ultra/interiery` | shot of each oven | 🔧 |
| 15 | Bed: mint-coloured sheet, smeared stripes, blanket cuts the side board | owner 16 Dec | 34zc and the cloth shade | helper | shot of each bed | 🔧 |
| 16 | There are fewer beds and places at the table in the houses than people living there | owner 16 Dec | Nobody counted it | household table in task 14 | table checked against the list of items | 🔧 |
| 17 | The rooms lack the soft haze from the fire and windows | owner 16 Dec | The air in the room did not know about fire or candles | Smoke lit by the window, fire and candles (09a) | shots of rooms | 👁 |
| 18 | Heap of stones in the air at the corner of the inn wing | me 16 Dec | | | shot `dvorkrcmy` | ⬜ |
| 12 | Bed missing: house `log3b`, `cot3`, bedroom `tall`, two in the inn's lodging room | me 16 Dec | It did not fit into any free place | Beds of normal size; the place is searched at all walls; some people sleep upstairs (35y) | list of unfound places has no beds | 👁 |
| 19 | Clay behind the oven ended in a straight cut, with a black stripe above | owner 16 Dec | `T.daubed` was a flat board | Clay thrown on the beams: at the edges it fades, in the joints it reaches further (34z) | close-up shot, both edges | 👁 |
| 20 | Pole went through the towel, towel like a board | owner 16 Dec | The cloth did not know the real pole | `T.cloth` lies around the same pole; the garment hangs on a loop, curtains on eyelets (34z, 34zc) | close-up shot | 👁 |
| 21 | Ovens, barrels and troughs lit from the opposite side | detector 17 Dec | Faces turned against their normals; the shader turns the light (08, `gl_FrontFacing`) | They are turned when the room is finished (35, `cell`) | `izby-oci.mjs`, kind `rub`: 0 | 👁 |
| 22 | Every beam from `b.beam` is inside out, throughout the game | me 16 Dec | `src/core/04-mesh.js:133-160`, reversed order of the cross-section | In rooms `K.timber`; outside, the core must be fixed, which changes the look of the village | `izby-oci.mjs`, kind `naruby` | 🔧 |
| 23 | Canvas and lime in the rooms turn mint | owner 16 Dec | `src/core/09-post.js:360-361` and the white in rooms (391, 760) | Warmer shades in the rooms; the cause in the core remains | shot `log3`, `cot3` | 🔧 |
| 24 | Curved, bent smoke ducts; chimneys away from the ovens | owner 17 Dec | `T.duct` led the smoke in an arc to an old chimney | Straight square `T.shaft`, chimney above the oven (34zb, 35y) | view of roofs | 👁 |
| 25 | Upper windows of house `tall` black; floors and attics without light | owner 17 Dec | Behind the windows in the board wall a black area (33-walls:99) and an uncut base | Windows cut out, horn lanterns (35y) | shots of floors | 👁 |
| 26 | Hay like a smooth sheet | owner 17 Dec | One surface with a stretched picture | `T.hay`: a heap of stalks (34zc) | shot of attic | 👁 |
| 27 | Stone floor and tiles look wrong | owner 17 Dec | Large slabs, blue shade | Removed; boards or clay | shots `log3_2`, `pla2`, `mill`, `tall` | 👁 |
| 28 | Black soot above the oven opening | owner 17 Dec | Soot painted up to the vault | Only a weak edge around the opening (34zb) | shots `log3`, `log1b` | 👁 |
| 29 | Halls `pla2` and `mill` almost black | me 17 Dec | The only light comes through the door | | shot of hall | ⬜ |
| 30 | Black oven vault with a sharp edge; blue smoke above it | owner 17 Dec | The oven obstacle was, for the room light (06e), a block 2.3 m high; the top of the oven lay inside it | The obstacle has its real height (35y, 35z, 35); smoke is thin and warm | shots `log1b`, `log3_2`, `pla1b` | 👁 |
| 31 | Grass in shadow almost black (cemetery, walls, yards) | owner 16 Dec | Four measurements of the same shadow were multiplied (trs, image, map from above, depth) | A blade in open country always keeps at least half the sky; light in shadow +25 % (`bladeLeast`, `bladeShade`) | `tools/look/cierne.py` over the whole map | 👁 |
| 32 | Mole hill black as a hole | me 17 Dec | Colour of the clay under 2 % reflectance | Clay 6 to 10 % | shot of cemetery | ✅ |
| 33 | Church tower without doors; door kept wide open behind the wing | owner 17 Dec | The wing was part of the building | Own wing; it opens on arrival | shot `dvere` | 👁 |
| 34 | Red and black boards outside on the tower | owner 16 Dec | Light of the room reached outside; the tower narrows | Room narrows with the tower | shot `zjuh` | ✅ |
| 35 | Greenish walls in the church | me 16 Dec | Colour of candles and window against white | Own candle colour; warmer lime | Lab of walls | 👁 |
| 36 | Church inside extremely bright | owner 17 Dec | Candles and daylight set by eye, not by numbers; in the evening double exposure, even in the room | Light cut to a third; baked reflections; in the room the same exposure every hour; mid brightness 9, highlights 29 | `jas.py`, target from task 11 | 👁 |
| 37 | Things under the stall's cover black | me 17 Dec | The map from above took the cover as a house roof without walls | `airy`: the cover casts shadow but does not make a dark room | shot `latky` | ✅ |
| 38 | Surfaces turned against their normal lit from behind | helper 17 Dec | Reversed vertex order | `28-models` turns each surface by its normal | village comparison | 👁 |
| 39 | Iron in the rooms white | owner/me 17 Dec | Rule for coal on the ground also applied to metal | `dry_ = true` for metal inside (08) | shots of rooms | ✅ |
| 40 | Black smudges on the gallery wall | me 17 Dec | Air for corners was taken from cavities in the house | Search for free air up to 13; cavities rejected (06c) | shot of gallery | ✅ |
| 41 | Haze weak and sky blue beside it | me 17 Dec | Few clouds and too little density | Cloudiness .92, white tone, denser haze in the valley (06-day) | weather shots | 👁 |
| 42 | Walls of the reeve's house dull; before, painted cubes | owner 17 Dec | Drawing instead of real wear | Peeled lime, clay, stones and cracks by cause (base, corners, sills, eaves); each wall different (35zc, 08) | shots `d1`, `d2`, `roh` | 👁 |
| 43 | Grass very green; shadow on it unreadable | owner 17 Dec | Stalks in shadow got too much light and colour | openGreen .22, bladeShade .98, bladeLeast .24, openLessShade .72, openGrassDeep .66, openGrassSun .93 (05e, 09) | Lab: shade L 17–20, sun L 32–46; 9 hours of day; forest not measured yet | 👁 |
| 44 | Clay next to the grass like a dark map with a sharp edge | owner 17 Dec | Ground under sparse grass had half the brightness; the border was a jump | Crumbled transition, same ground as the yard, lower turf (20, 21a) | shots `d1`, `d3` | 👁 |
| 45 | Dot grid on plaster under the gallery at 15.22 | me 17 Dec | A wall that the sun only grazes shades itself | Larger distance of shadow in flat sun (07) | shot `g` at 15.22 without grid | ✅ |
| 46 | Mouse click froze the game | owner 17 Dec | Floor height was missing when walking; every frame dropped | 10-camera | `zivo.py` with mouse, no error; the 0.4 s stall came only from taking the photo | 👁 |
| 47 | Straight line in trampled ground | owner 17 Dec | At the junction of two roads the road width jumped (1,123 places) | Width passes smoothly; the grass edge remained (21-ground, 20) | 5 places before and after | 👁 |
| 48 | Medium and mobile blocky in motion | owner 17 Dec | When moving, one small picture was shown enlarged | The picture is also assembled in motion, with more points (09, 08, 00z) | `hyb.py`, Medium 32 ms live | 👁 |
| 49 | Oversaturated, no haze; forest grainy and contrasty | owner 17 Dec | Haze was a third; crowns in sun too bright | Bluish-grey haze, weaker crowns (05e, 07, 07d) | `pasma.py`: forest L 24 to 50, C p90 16; mountains b −17 | 👁 |
| 50 | In darkness the haze in the distance white | owner 17 Dec | Haze light came from the map, which at night is brighter than the drawn sky | Ceiling follows the sky behind the object (`sk_under`, 07, 07d, 09a) | 8 hours, 2 directions | 👁 |
| 51 | Haze in the distance glossy by day and at sunset | owner 17 Dec | Haze had its own colour, brighter than the sky behind it | Takes the colour of the drawn sky, a quarter darker (`sk_behind`, 06, 07, 07d, 09a); reading back from the graphics card stuttered the game, so it stays on the card | 8 hours, 4 kinds of weather; mountains b −17; live without stutter | 👁 |
| 52 | Black dots crawling over roofs when walking; forest grainy | lod_lab 17 Dec | Joints and shingle fronts thinner than an image dot sometimes fall into a dot, sometimes not | Front becomes roof from a distance (08); base in shingle colour (33-roofs); lone dots get their share (09 FXAA); sharpness by distance | grain 0.85–1.12 of the reference (was 0.60–0.70) | 👁 |
| 53 | Distant trees like lumpy cushions; bushes in the village like heaps | owner 17 Dec | Tree image carried shadow in strips under the branches, and it was strengthened further; a full tree has nothing like that from far | Crown light from cells plus fine twigs (25b `sprigs`, `outOpen`); lone trees and bushes keep leaves longer | against full tree ΔE 0.7–1.5; contrast in all scales ±0.4; 5 hours | 👁 |
| 54 | Distant trees without shadows in the crowns | owner 17 Dec | Shadow between branches appeared from 170 to 320 m (07b `tr_crownFar`) | Viewed from open country it goes further (`outCarve`, `outMid`); sun stronger (`outSun` 2.1); shadow filled by sky | 6 hours, against full tree; speed the same | 👁 |
| 55 | Haze on distant mountain too strong; meadows on it flat spots | owner 17 Dec | Air counted fully (`hillThin` 1); forest edge a straight cut; meadow a single flat coat | `hillThin` 0.5 for mountains and foothills (07, 07d); meadows with boundaries, strips, trees along the edge and forest shadow (20b) | 12:00, 15:14, 17:24, telescope | 👁 |
| 56 | Medium and mobile: area near the viewer dotted with coloured dots; shimmering in motion | Sharpening (`FS_PRESENT`, 09-post) divided by 1 + 4k; with fewer than about 80 % of drawn points the divisor came out zero or negative | Strength has a cap of 0.185; verified on mobile from 0.46 mil. points and on Medium | 17 Dec 2026 | | |
