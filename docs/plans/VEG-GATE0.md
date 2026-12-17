# Gate 0 of VEGETATION-LIGHT.md: where plants get light that walls do not (2026-12-13)

Nothing in the game's look was changed. Debug only: `SK.SWAP` (1 = everything that grows lit as a wall, 2 = the same without baked shade, 11-19 = one suspect taken away, 3 = does the sun reach here), `SK.STILL`, `engine.peek`. Tools in `tools/veg`.

## Verdict
1. **Near trees, bushes and plants: their own light is at fault.** Lit as walls they turn dark and believable at once (shots-light/veg-ako-steny.jpg). Walls and soil come out at 1.0x in the same test, so the test is sound.
2. **Far woods and hills: the air is at fault, not the leaves.** Lit as walls the far crowns are as bright as before. Of the light of a shaded crown past 300 m about nine tenths is air. With the air taken away the hill has a dark to bright ratio of 24 instead of 1.5 (shots-light/veg-vzduch.jpg). The wanted 4 lies between: less haze, not none.
3. **Shadow maps work** and are the same for all.
4. **Inside the wood it is already darker than the photoreal reference** (darkest quarter 0.67x, top of the picture 0.41x). Lit as walls it would fall to 0.42x and 0.13x. So gate 1 must not simply make every leaf a wall: sunlit leaves keep their light, only shaded ones lose it.

## What lights what (raw light before air, lens and film, all six cameras)
"full" of crowns over 300 m holds the far air as well.
```
                                  points |    full  direct ambient    glow | shadow     ao    sky |  as wall    times | ambient / albedo
wall                       shade   58222 |  0.0139  0.0000  0.0133  0.0000 |   0.00   0.76   0.07 |   0.0139     1.0x | 0.24
soil, road                 shade   62417 |  0.0224  0.0000  0.0197  0.0000 |   0.00   0.78   0.11 |   0.0236     0.9x | 0.27
broad leaf, mesh or near   shade   35222 |  0.0149  0.0004  0.0081  0.0000 |   0.01   0.34   0.03 |   0.0060     2.5x | 0.15
needle                     shade   22990 |  0.0074  0.0006  0.0052  0.0000 |   0.01   0.09   0.02 |   0.0025     3.0x | 0.09
crown over 300 m           shade   17014 |  0.0909  0.0006  0.0090  0.0000 |   0.01   0.26   0.04 |   0.0878     1.0x | 0.22
grass                      shade   14981 |  0.0305  0.0025  0.0243  0.0000 |   0.00   0.54   0.08 |   0.0222     1.4x | 0.27
herb, fern                 shade   18890 |  0.0103  0.0015  0.0068  0.0000 |   0.00   0.47   0.05 |   0.0124     0.8x | 0.14
wall                       sun     89252 |  0.9713  0.8695  0.0915  0.0000 |   0.83   0.84   0.18 |   0.9710     1.0x | 0.44
soil, road                 sun     33382 |  0.2189  0.1851  0.0279  0.0000 |   0.64   0.73   0.15 |   0.2197     1.0x | 0.40
broad leaf, mesh or near   sun     29080 |  0.1662  0.1289  0.0226  0.0092 |   0.81   0.43   0.08 |   0.1120     1.5x | 0.43
needle                     sun     20203 |  0.0596  0.0429  0.0118  0.0015 |   0.40   0.19   0.05 |   0.0446     1.3x | 0.23
crown over 300 m           sun     58669 |  0.2408  0.0450  0.0178  0.0001 |   0.35   0.32   0.07 |   0.3099     0.8x | 0.37
grass                      sun     67009 |  0.2126  0.1723  0.0409  0.0054 |   0.38   0.58   0.12 |   0.2205     1.0x | 0.37
herb, fern                 sun     13818 |  0.1692  0.1477  0.0241  0.0027 |   0.49   0.61   0.13 |   0.1708     1.0x | 0.42

whole crowns and fields, every point, median light now / as a wall
bridge    trees near 0.1017 / 0.0224 = 4.5x  trees far 0.6322 / 0.6356 = 1.0x  grass 0.2343 / 0.1838 = 1.3x 
forest    trees near 0.0143 / 0.0052 = 2.8x  trees far 0.6611 / 0.6611 = 1.0x  grass 0.0203 / 0.0169 = 1.2x 
overview  trees near 0.0963 / 0.1745 = 0.6x  trees far 0.6303 / 0.6303 = 1.0x  grass 0.2467 / 0.3254 = 0.8x 
shade     trees near 0.0857 / 0.0220 = 3.9x  trees far 0.6944 / 0.6944 = 1.0x  grass 0.0424 / 0.0425 = 1.0x 
slope     trees near 0.0448 / 0.0119 = 3.8x  trees far 0.6170 / 0.6164 = 1.0x  grass 0.1430 / 0.1581 = 0.9x 
valley    trees near 0.0429 / 0.0381 = 1.1x  trees far 0.1733 / 0.2170 = 0.8x  grass 0.1198 / 0.1535 = 0.8x 
```

## Suspects, one at a time, in places the sun does not reach
```
broad leaf  mean in shade now 0.0230, as a wall 0.0116, too much 0.0114
     gleam of the sky on leaves                         +0.0056  ( 24% of the light)
     second ambient, from the far side of the leaf      +0.0033  ( 14% of the light)
     soft see-through shadow instead of the map         +0.0044  ( 19% of the light)
     sun on leaves times 1.95                           +0.0032  ( 14% of the light)
     glow of blades, a floor of 0.12 in shade           +0.0000  (  0% of the light)
     feet of grass never darker than 0.44               +0.0000  (  0% of the light)
     light through the leaf                             +0.0012  (  5% of the light)
     quick, coarse look at the creases                  +0.0000  (  0% of the light)
     grass asks the shadow map from a step towards the sun +0.0000  (  0% of the light)
needle      mean in shade now 0.0134, as a wall 0.0067, too much 0.0068
     gleam of the sky on leaves                         +0.0009  (  7% of the light)
     second ambient, from the far side of the leaf      +0.0021  ( 16% of the light)
     soft see-through shadow instead of the map         +0.0045  ( 34% of the light)
     sun on leaves times 1.95                           +0.0029  ( 21% of the light)
     glow of blades, a floor of 0.12 in shade           +0.0000  (  0% of the light)
     feet of grass never darker than 0.44               +0.0000  (  0% of the light)
     light through the leaf                             +0.0006  (  5% of the light)
     quick, coarse look at the creases                  +0.0000  (  0% of the light)
     grass asks the shadow map from a step towards the sun +0.0000  (  0% of the light)
grass       mean in shade now 0.0445, as a wall 0.0317, too much 0.0128
     gleam of the sky on leaves                         +0.0000  (  0% of the light)
     second ambient, from the far side of the leaf      -0.0044  (-10% of the light)
     soft see-through shadow instead of the map         +0.0000  (  0% of the light)
     sun on leaves times 1.95                           +0.0000  (  0% of the light)
     glow of blades, a floor of 0.12 in shade           +0.0008  (  2% of the light)
     feet of grass never darker than 0.44               +0.0070  ( 16% of the light)
     light through the leaf                             +0.0011  (  3% of the light)
     quick, coarse look at the creases                  -0.0014  ( -3% of the light)
     grass asks the shadow map from a step towards the sun +0.0015  (  3% of the light)
```
For grass the second ambient takes light away, it does not add. About 0.005 of grass light in shade is not explained by any of these; the slope of the blade against the slope of the ground is the likely rest.

## The thirteen common faults
| # | fault | here | evidence |
|---|---|---|---|
| 1 | does not cast | partly | all trees cast in all four maps. Grass casts only within 8-9 m and only into the finest map. Short turf, far tufts and the far level of plants do not cast |
| 2 | no alpha test in the shadow | no | leaves, ferns and tree pictures are cut out, finer by mip |
| 3 | wind differs in the shadow | yes, trees | crown shadows are drawn at one fixed moment (uTime 40), leaves sway. Grass and plants match |
| 4 | does not receive | no | all receive; but crowns do not ask the same question as walls, see 9 |
| 5 | leaves lit from behind as from the front | no | plain N.L; a constant 0.03 is added, small |
| 6 | glow without shadow | nearly no | leaves: glow is tied to shadow and thickness, 5 %. Grass: glow never falls under 0.12 in shade, 2 % |
| 7 | ambient not occluded | partly | sky, baked shade and creases count, but creases only to 45 m, then a constant 0.72. Grass feet are lifted: never under 0.44, 16 % of its light in shade |
| 8 | light cells above the crowns | no | ambient per albedo in shade: leaf 0.15, wall 0.24 |
| 9 | bias, see-through shadow | **yes** | crowns use a soft shadow that fades with depth, 19 % of broad leaf and 34 % of needle light in shade; its slack grows to 0.55 m in the widest map |
| 10 | cascades end too near | no | four maps of 4096, half widths 12 / 46 / 128 / 320 m, beyond that a height map |
| 11 | far levels lit otherwise | partly | the same light at run time, but the shadow is remade (0.28-0.82 of it) and there is no crease. Far crowns are up to 45 % darker than the mesh, see LOD-AUDIT.md |
| 12 | silvery gleam | **yes** | sky mirrored on leaves without asking what stands in the way: 24 % of broad leaf light in shade |
| 13 | added light | **yes** | the sun on leaves is multiplied by 1.95, and through the soft shadow it reaches the shade: 14 % and 21 % |

## Settings asked for
Shadow edge: the sun's disc, 0.0093 of the way. Turf 30 m (full only to 4.4 m), tufts and tall grass 95 m, far tufts 380 m, then ground colour: the visible edge at about 25 m is the end of the turf. Far trees: pictures from 16 sides, lit at run time.
GPU ms (meadow / village / wood): trees 16 / 15 / 15, grass 9.7 / 5.8 / 6.0, plants 5.6 / 4.4 / 5.0, all shadows 1.0 / 1.2 / 1.3, light of the rest 11.7 / 14.5 / 13.4.

## Targets now (wood and hill: tree points only)
```
wood from outside  valley    median 0.232 (want 0.025-0.045) | p10 0.0783 (want <= 0.012) | p90 0.602 (want <= 0.16) | fine 0.446 (want <= 0.4) | mid 0.479 (want >= 0.5) | sat 0.185 (want >= 0.3)
wood from outside  slope     median 0.0376 | p10 0.00799 | p90 0.279 (want <= 0.16) | fine 0.584 (want <= 0.4) | mid 0.679 | sat 0.468
wood from outside  bridge    median 0.12 (want 0.025-0.045) | p10 0.0108 | p90 0.637 (want <= 0.16) | fine 0.446 (want <= 0.4) | mid 0.69 | sat 0.423
wood from outside  overview  median 0.187 (want 0.025-0.045) | p10 0.0429 (want <= 0.012) | p90 0.591 (want <= 0.16) | fine 0.419 (want <= 0.4) | mid 0.524 | sat 0.264 (want >= 0.3)
far hill           valley    sat 0.0837 (want >= 0.25) | ratio 1.51 (want >= 4)
far hill           bridge    sat 0.234 (want >= 0.25) | ratio 1.69 (want >= 4)
grass              slope     median 0.108 | p90 0.21 (want <= 0.2) | fine 0.382 (want 0.25-0.35) | hue 77.6 | sat 0.5 | ratio 4.57
grass              bridge    median 0.211 (want 0.09-0.13) | p90 0.378 (want <= 0.2) | fine 0.353 (want 0.25-0.35) | hue 71.4 (want >= 74) | sat 0.448 (want 0.45-0.52) | ratio 3.84
grass              valley    median 0.464 (want 0.09-0.13) | p90 0.659 (want <= 0.2) | fine 0.277 | hue 78.8 | sat 0.304 (want 0.45-0.52) | ratio 7.53 (want 3-5)
15 of 46 met
```
### lit as walls
```
wood from outside  valley    median 0.255 (want 0.025-0.045) | p10 0.0766 (want <= 0.012) | p90 0.577 (want <= 0.16) | fine 0.477 (want <= 0.4) | mid 0.49 (want >= 0.5) | sat 0.166 (want >= 0.3)
wood from outside  slope     median 0.0143 (want 0.025-0.045) | p10 0.00223 | p90 0.305 (want <= 0.16) | fine 0.754 (want <= 0.4) | mid 0.882 | sat 0.365
wood from outside  bridge    median 0.0489 (want 0.025-0.045) | p10 0.0037 | p90 0.641 (want <= 0.16) | fine 0.578 (want <= 0.4) | mid 0.864 | sat 0.333
wood from outside  overview  median 0.25 (want 0.025-0.045) | p10 0.106 (want <= 0.012) | p90 0.591 (want <= 0.16) | fine 0.361 | mid 0.431 (want >= 0.5) | sat 0.24 (want >= 0.3)
far hill           valley    sat 0.081 (want >= 0.25) | ratio 1.63 (want >= 4)
far hill           bridge    sat 0.117 (want >= 0.25) | ratio 1.97 (want >= 4)
grass              slope     median 0.109 | p90 0.221 (want <= 0.2) | fine 0.419 (want 0.25-0.35) | hue 76.4 | sat 0.486 | ratio 5.44 (want 3-5)
grass              bridge    median 0.202 (want 0.09-0.13) | p90 0.388 (want <= 0.2) | fine 0.412 (want 0.25-0.35) | hue 70.3 (want >= 74) | sat 0.438 (want 0.45-0.52) | ratio 4.64
grass              valley    median 0.486 (want 0.09-0.13) | p90 0.673 (want <= 0.2) | fine 0.257 | hue 77.9 | sat 0.305 (want 0.45-0.52) | ratio 5.33 (want 3-5)
13 of 46 met
```
### now, without air
```
wood from outside  valley    median 0.121 (want 0.025-0.045) | p10 0.0084 | p90 0.588 (want <= 0.16) | fine 0.958 (want <= 0.4) | mid 1.05 | sat 0.396
wood from outside  slope     median 0.0303 | p10 0.00641 | p90 0.134 | fine 0.607 (want <= 0.4) | mid 0.714 | sat 0.494
wood from outside  bridge    median 0.0903 (want 0.025-0.045) | p10 0.00858 | p90 0.575 (want <= 0.16) | fine 0.461 (want <= 0.4) | mid 0.706 | sat 0.48
wood from outside  overview  median 0.0976 (want 0.025-0.045) | p10 0.0145 (want <= 0.012) | p90 0.539 (want <= 0.16) | fine 0.705 (want <= 0.4) | mid 0.793 | sat 0.449
far hill           valley    sat 0.429 | ratio 25.5
far hill           bridge    sat 0.333 | ratio 23.8
grass              slope     median 0.11 | p90 0.213 (want <= 0.2) | fine 0.382 (want 0.25-0.35) | hue 77.5 | sat 0.505 | ratio 4.58
grass              bridge    median 0.214 (want 0.09-0.13) | p90 0.382 (want <= 0.2) | fine 0.353 (want 0.25-0.35) | hue 71.4 (want >= 74) | sat 0.448 (want 0.45-0.52) | ratio 3.81
grass              valley    median 0.488 (want 0.09-0.13) | p90 0.699 (want <= 0.2) | fine 0.415 (want 0.25-0.35) | hue 77.3 | sat 0.365 (want 0.45-0.52) | ratio 12.9 (want 3-5)
23 of 46 met
```
The picture's film curve also lifts the sunny grass: meadows in the sun are over the target in two of three places whatever the light.

## What gate 1 should do
- crowns ask the shadow map as walls do; the soft one stays only for the glow of sunlit leaves
- the sky's gleam on a leaf is cut by shade, as a wall's is; the 1.95 goes, and the lost light of sunlit crowns is checked against albedo, not made up
- the second ambient is cut by the crown's own shade; grass feet may go dark
- creases beyond 45 m; far pictures take the same shadow as the mesh
The plan forbids touching fog to hide a fault. Here the fog is the fault, so the haze of the far hills needs its own decision: lower until dark to bright reaches 4.
