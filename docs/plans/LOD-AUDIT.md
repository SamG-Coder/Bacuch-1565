# LOD audit (step 0 of LOD-PLAN.md), 2026-12-13

Measured on the owner's M1 Pro, 3024 x 1800, headless Chromium, build after the frame generator was removed. Not measured: RTX 3060, 1440p, Brave.

## Renderer
Plain JavaScript on WebGL2, no three.js. Instanced draws, deferred plates, TAA, 4 shadow maps. No WebGPU path, so no compute and no indirect draw: per-blade grass is made in the vertex shader.

## Speed
Real pictures a second, standing / walking: village 17.7 / 16.0, meadow 18.6 / 16.9, wood 16.9 / 14.9. Wanted: 20 to 30.

GPU ms by pass (the clock is slower than play, sums come to 73-78):
| | meadow | village | wood | budget in the plan |
|---|---|---|---|---|
| trees, all levels with their light | 16 | 15 | 15 | 3.0 |
| grass | 9.7 | 5.8 | 6.0 | 2.5 |
| ground plants | 5.6 | 4.4 | 5.0 | 1.0 |
| all shadows | 1.0 | 1.2 | 1.3 | 2.0 |
| light of everything else | 11.7 | 14.5 | 13.4 | - |

## What is drawn (one picture)
| | village | meadow | wood |
|---|---|---|---|
| all triangles | 10.3 M | 11.8 M | 10.5 M |
| grass | 4.6 M | 5.3 M | 4.9 M |
| ground plants | 1.9 M (was 3.0) | 2.8 M (was 4.8) | 1.8 M (was 3.0) |
| rocks | 1.3 M | 0.7 M | 0.9 M |
| models | 0.7 M | 0.5 M | 1.2 M |
| trees | 0.36 M, 291 draws | 0.38 M, 260 draws | 0.26 M, 241 draws |
| trees near / mid / as pictures (far ones beyond the map not counted) | 7 / 47 / 20441 | 5 / 28 / 15730 | 5 / 42 / 11860 |

## Levels today
- Trees: five. Full to 17-30 m, B to 34-60 m, B2 (55 % of leaves, larger), B3 (28 %), then pictures from 16 sides, from 48 to 155 m by size on screen. Crossfade in a third of a second, hysteresis 4 %. Crowns are drawn into the shadow maps at levels of their own, NOT in step with the picture.
- Grass: tufts of 56 / 36 / 20 / 11 blades, changes at 6.5 / 15 / 32 m, far tufts to 380 m, beyond that ground colour.
- Ground plants: two levels, shared out by distance. Rocks and models: 3-4 levels, crossfade by dither.
- No forest shell and no merged far village: beyond the map trees are single cards.

## Do the levels match? (dE < 3, light and cover within 5 %)
Parity sheet: shots-light/lod-porovnanie.jpg. Taken before the lime colour fix, which treats all levels alike. The other things in the scene were hidden, so cover holds a few stray points. Numbers on the left are the species index.
```
0                 22.7m  full > B        30m  dE   3.1  light  +11.9%  cover   -6.0%  FAIL
0                 22.7m  B > B2          60m  dE   0.7  light   +3.3%  cover  +22.6%  FAIL
0                 22.7m  B2 > B3        111m  dE   1.6  light   -4.4%  cover  +12.1%  FAIL
0                 22.7m  B3 > picture   139m  dE   4.7  light  +14.0%  cover +130.4%  FAIL
1                 20.1m  full > B        30m  dE   2.0  light  +10.8%  cover   -0.6%  FAIL
1                 20.1m  B > B2          60m  dE   1.9  light   -3.3%  cover   +4.8%  ok
1                 20.1m  B2 > B3         96m  dE   1.3  light   -2.1%  cover   +6.4%  FAIL
1                 20.1m  B3 > picture   120m  dE   5.3  light  -16.2%  cover   -2.2%  FAIL
2                 26.0m  full > B        30m  dE   1.5  light   +5.2%  cover   -4.0%  FAIL
2                 26.0m  B > B2          60m  dE   3.0  light   -4.4%  cover  +14.1%  FAIL
2                 26.0m  B2 > B3        124m  dE   2.2  light   -3.2%  cover  +18.6%  FAIL
2                 26.0m  B3 > picture   155m  dE   3.1  light   -6.5%  cover  +38.6%  FAIL
3                 21.5m  full > B        30m  dE   1.1  light   +3.1%  cover  -12.9%  FAIL
3                 21.5m  B > B2          60m  dE   2.0  light   -2.4%  cover  +11.6%  FAIL
3                 21.5m  B2 > B3         95m  dE   2.2  light   -1.3%  cover  +13.4%  FAIL
3                 21.5m  B3 > picture   119m  dE  14.4  light  -20.7%  cover +229.2%  FAIL
4                 26.0m  full > B        30m  dE   2.0  light   +9.7%  cover   +9.5%  FAIL
4                 26.0m  B > B2          60m  dE   1.0  light   +4.0%  cover  +15.6%  FAIL
4                 26.0m  B2 > B3        104m  dE   0.4  light   +1.9%  cover  +22.2%  FAIL
4                 26.0m  B3 > picture   130m  dE   1.5  light   -5.7%  cover   +9.7%  FAIL
5                 21.8m  full > B        30m  dE   1.5  light   +5.5%  cover   -7.0%  FAIL
5                 21.8m  B > B2          60m  dE   1.0  light   -3.2%  cover   +4.0%  ok
5                 21.8m  B2 > B3         94m  dE   1.4  light   -0.6%  cover  +15.4%  FAIL
5                 21.8m  B3 > picture   118m  dE   4.8  light  -13.6%  cover  +49.1%  FAIL
6                 11.4m  full > B        30m  dE   2.8  light  +13.0%  cover   +3.3%  FAIL
6                 11.4m  B > B2          60m  dE   5.9  light  -14.1%  cover  +16.5%  FAIL
6                 11.4m  B2 > B3         62m  dE   4.6  light  -12.1%  cover  +12.1%  FAIL
6                 11.4m  B3 > picture    78m  dE  12.1  light  -43.0%  cover   -5.6%  FAIL
7                 23.1m  full > B        30m  dE   2.2  light   +7.9%  cover   -7.8%  FAIL
7                 23.1m  B > B2          60m  dE   1.8  light   -4.1%  cover  +10.9%  FAIL
7                 23.1m  B2 > B3         96m  dE   1.6  light   -1.5%  cover  +13.2%  FAIL
7                 23.1m  B3 > picture   120m  dE   4.4  light   +8.0%  cover  +82.1%  FAIL
8                  9.4m  full > B        28m  dE   2.7  light   +9.9%  cover   -2.9%  FAIL
8                  9.4m  B > B2          56m  dE   5.3  light  -12.6%  cover  +14.5%  FAIL
8                  9.4m  B2 > B3         46m  dE   2.8  light   -7.1%  cover   +9.9%  FAIL
8                  9.4m  B3 > picture    57m  dE  14.4  light  -45.1%  cover   +6.1%  FAIL
9                  8.7m  full > B        27m  dE   1.8  light   +5.5%  cover   -3.7%  FAIL
9                  8.7m  B > B2          53m  dE  16.5  light  +48.4%  cover +307.4%  FAIL
9                  8.7m  B2 > B3         79m  dE   1.4  light   -0.4%  cover  +13.7%  FAIL
9                  8.7m  B3 > picture    99m  dE   1.1  light   -3.2%  cover  +21.6%  FAIL
10                14.8m  full > B        30m  dE   2.0  light   +5.7%  cover   -5.4%  FAIL
10                14.8m  B > B2          60m  dE   3.0  light   -6.0%  cover   +9.6%  FAIL
10                14.8m  B2 > B3         74m  dE   2.6  light   -6.6%  cover  +11.5%  FAIL
10                14.8m  B3 > picture    93m  dE   7.2  light  -26.6%  cover   +5.8%  FAIL
11                20.5m  full > B        30m  dE   1.8  light   +5.3%  cover   -2.7%  FAIL
11                20.5m  B > B2          60m  dE   3.5  light   -6.4%  cover  +14.5%  FAIL
11                20.5m  B2 > B3         92m  dE   2.7  light   -6.3%  cover  +17.7%  FAIL
11                20.5m  B3 > picture   116m  dE   5.2  light  -15.8%  cover  +12.6%  FAIL
12                 8.4m  full > B        26m  dE   1.9  light   +5.6%  cover   -4.1%  FAIL
12                 8.4m  B > B2          52m  dE   5.3  light   -8.1%  cover  +35.4%  FAIL
12                 8.4m  B2 > B3         56m  dE   4.3  light   -7.9%  cover  +21.6%  FAIL
12                 8.4m  B3 > picture    70m  dE   7.5  light  -18.4%  cover  +32.2%  FAIL
13                 4.7m  full > B        19m  dE   4.3  light  +15.0%  cover   +6.7%  FAIL
13                 4.7m  B > B2          39m  dE   7.4  light  +20.7%  cover +147.5%  FAIL
13                 4.7m  B2 > B3         38m  dE   2.7  light   -6.2%  cover   +9.6%  FAIL
13                 4.7m  B3 > picture    48m  dE  11.5  light  -33.0%  cover  +28.8%  FAIL
2 of 56 pass
```
The mesh levels are near each other in colour; cover grows by 10-20 % at each step. The picture is the bad one: up to 45 % darker and often far thicker, the holes in the crown are closed.

## Walk and flight, 20 s each
Trees changing level: 7 a second walking, 70 a second flying (at most 21 in one picture). The detector (tools/lod/pops.py) counts squares that jump, but it cannot yet tell a change of level from a branch passing the eye, and both paths ran through branches. So there is NO honest count of visible pops yet, nor timestamps. That needs the detector of step 1, which looks only where a level changed.

## Against earlier wishes of the owner
Quality tiers (step 6) are left out: there is only Ultra. Pictures are compared as stills and sequences, no videos.

## Order by weight
1. Pictures of far trees: open crowns, light equal to the mesh (step 2, system A).
2. Grass triangles: half of everything drawn (step 3, system B).
3. Shadow levels in step with the picture, and the real pop detector (step 1).
