# Light: audit and what changed (13 December 2026)

Measured on fixed cameras in `tools/look/eight.json` with the script `tools/look/cams.py` (log `tools/look/cams.jsonl`).
Only the forest camera has a reference. In the reference the low sun is directly in the frame; on our camera it is outside the frame, so the 3 × 3 grid cannot be matched fully.

## What the audit found

- **The forest was overlit because it lay outside the light grid.** The grid covered only the village; in the forest a rough estimate applied. Today there is a second, wider grid over the whole valley.
- **Shadows are cast by:** terrain (except the finest map), rocks, trees, models, grass up to 8 m, herbs and ferns up to 34 m, fallen wood. They are not cast by: water, fire, birds, smoke, fallen leaves. There are no characters in the game.
- **Shadow maps:** 4 × 4096 texels, half-widths 10, 34, 95 and 260 m. Beyond that, a map covering 4 km carries the shadows of hills and trees, one texel per metre.
- **False sun on thin plants in shade:** four neighbouring points shared a shadow sample even across the edge of another surface. Fixed.
- **Exposure lit the forest 1.75 times more than the village.** Today the place decides it, and the eye adapts only within a narrow range.

## Third round (sun through the crowns)

| Step | What is in the game |
|---|---|
| S1 | Shadow softness 0.0093 × obstacle distance (the real size of the sun) |
| S2 | Crown density map, 1024² over 1280 m, for each time of day; green light through leaves; small holes depending on density and with wind |
| S3 | Leaves facing the sun glow depending on how deep in the crown they hang |
| S4 | Already before: reflection in the grid at 1.65 and 3.5 m, computed for each time of day |
| S5 | Already before: shadows up to 4 km |
| S6 | Contact shadows 25 to 90 cm (previously 10 to 60) |
| S7 | Air 208 × 117 × 64, rays under the same holes as the spots on the ground |
| S8 | With a still camera, 0.1 to 0.3 % of points change more noticeably between frames, mainly the edges of ferns in wind |

Debug views: `?show=penumbra`, `canopy`, `glow`, `shadow`, `direct`, `ambient`, `ao`, `seen`, `nook`.
Levels: key X or `?sun=0` to `3`.

## What is not measured or finished yet

- Brightness of trees when switched to the distant form (target within 10 %) is not measured.
- Share of haze in the darkness under the crowns is not measured separately.
- Calm of the image when walking slowly is not measured, only with a still camera.
- Forest grid values: highest 1.73, lowest 0.42 (target 0.75 to 1.3).
- Time of individual steps in ms on an RTX 3060 cannot be measured here.
