# STATE: Ultra graphics of Bacúch

> Working notes from the time the game was built by Claude agents, translated from Slovak. Some files and branches they name were not published.

You can pick up work from this file at any time. Reading order: `00…` (doctrine) → [TECHNIQUE.md](TECHNIQUE.md) → `Zadanie les masterpiece WebGPU.md` → the task for your own area → this file. The coordinator also reads `CELY-PLAN.md`.

Last change: 16 Dec 2026, morning, coordinator. **The live game = `dev-z26.html` from branch `ultra/zlucene`.**

## Branches
| Branch | Who | Worktree | Port |
|---|---|---|---|
| `bohemia-realism` | coordinator, **main game branch** | `exports/terraria-world/bohemia` | 5188 (live game) |
| `ultra/svetlo` | 01A | `exports/bacuch-ultra/svetlo/bohemia` | 5211 |
| `ultra/vegetacia` | 01B | `exports/bacuch-ultra/vegetacia/bohemia` | 5212 |
| `ultra/materialy` | 01C | `exports/bacuch-ultra/materialy/bohemia` | 5213 |

The `main` branch in this repository belongs to another game (Starless Choir). Where a task says `main`, `bohemia-realism` is meant. Nothing is pushed. Return point: tag `pred-subagentmi`.

## Who owns which files
| Area | Files |
|---|---|
| 01A light | `src/core/`: `05b`, `05e-light-desk`, `05f-pools`, `06-sky`, `06a-crest`, `06b-world-light`, `06c-nooks`, `07-lighting`, `07b-evaluate`, `07c-near-light`, `09-post`, `09a-air`; `src/scene/37-air` |
| 01B vegetation | `src/core/`: `02c-woodplaces`, `05c-scans`, `05d-desk-vegetacia`; `src/scene/`: `20-terrain` (except the path block), `21-ground`, `21a-relief`, `23-rocks`, `24-deadwood`, `25-forest`, `25b-trees`, `25d-tufts`, `26…`, `27…` |
| 01C materials | `src/core/`: `03-materials`, `05-textures`, `05d-desk-materialy`; `src/scene/`: `22-water`, `28-models`, `29-kit`, `30` to `36`, in `20-terrain` only the path block (`onPath`, `earth`); smoothing steps in `09-post` agreed with 01A |
| coordinator | `src/core/`: `00`, `01-gl`, `02-layout`, `04-mesh`, `08-renderer`, `08b-proof`, `10-camera`, `97`, `98`, `99-main`; `build.mjs`, `tools/`, `docs/STATE.md`, `index.html` |

New numbers go on the desk: light into `05e`, vegetation into `05d-desk-vegetacia.js`, materials into `05d-desk-materialy.js`.

## Done before the subagents
1. **Light-pool map** (`05f-pools.js`): one map of holes in the crowns is applied to shadows, reflected light, distant crowns and trunks. It applies only in the forest (`sk_trueWood`), so a lone spruce in the village has no cut-out shadow. The map offset is chosen so that a patch of light falls in the centre of the main view.
2. **Sun as a disc**: shadows widen with distance and are sharp at the ground.
3. **One film** (`09-post.js`): brightness curve and a cap on the green colour. Brown, warm and cool colours are not changed by the film. AgX and the nine patches are gone.
4. **Green forest shade** (`sk_underRoof` in `06b`): under the crowns the leaves hold back red and sky light is added. The shade in the village does not change.
5. **Warm village**: sun R > G > B, shade without excess blue, wood and soil back to brown.
6. **Ground**: darker leaf litter without orange, a band of sorrel, ivy and seedlings (`greenLayer` in `20-terrain`), more moss and wild ginger.
7. **Young beeches** have bark with spots, script lichen and cracks (`27e-beech`).
8. **Teeth on the trunks** removed: the order of lit points no longer runs in step with the image flicker (`SPOTS` in `08-renderer`).

## Numbers: start of the subagents
| Metric | `moj` | `husty` | `okraj` | `proti` | `cistinka` | `dialka` | `dedina` | Target (`moj`) |
|---|---|---|---|---|---|---|---|---|
| sun / shadow on the ground | 4.84 | 6.51 | 7.10 | 4.12 | 4.75 | 2.54 | 3.42 | 4.5–6 |
| contrast of large areas | 28.5 | 25.2 | 31.8 | 33.3 | 28.1 | 43.1 | 58.0 | 28–40 |
| share of fine detail | 1.03 | 1.13 | 0.86 | 1.06 | 1.03 | 0.58 | 0.42 | 0.8–1.0 |
| below brightness 20, % | 20.6 | 33.4 | 28.5 | 10.5 | 19.3 | 0.5 | 16.3 | 8–12 |
| nearly black in the crowns, % | 15.0 | 11.3 | 15.0 | 2.4 | 13.8 | 0.0 | 18.9 | < 3 |
| crowns, 90th percentile | 80 | 135 | 88 | 111 | 91 | 172 | 58 | 110–140 |
| a* tint | -4.2 | -4.8 | -3.0 | -3.7 | -4.2 | -3.0 | -3.2 | −3 to −4.5 |
| b* tint | 9.0 | 7.7 | 5.7 | 9.9 | 8.9 | -1.6 | 4.6 | 9–11 |
| green in the sun, chroma | 31.2 | 29.5 | 25.9 | 30.3 | 29.0 | 22.0 | 29.6 | 28–33 |
| green in shade, hue ° | 130 | 129 | 132 | 128 | 130 | 121 | 133 | 125–135 |
| share of brown, % | 6.4 | 1.9 | 2.9 | 10.0 | 5.5 | 5.6 | 6.7 | < 8 |
| sharpness (Laplacian) | 2555 | 2262 | 1596 | 3484 | 2174 | 1017 | 1444 | not less |
| distant trunks | 39 | 39 | 47 | 39 | 46 | 106 | 45 | 50–80 |
| median brightness | 37 | 29 | 31 | 49 | 40 | 107 | 57 |  |

Screenshots: `report/zlate/pred-subagentmi/` (only in the main folder, not in git).

**Speed** at full size 3024 × 1800, measured back to back in both orders (ms per frame, live game → new state): `moj` 147 → 150, `husty` 131 → 144, `dedina` 111 → 132. The new state is slower, mainly in the village. Until the coordinator evens this out, it does not go into the live game.


## State after the night of 16 Dec

**What to watch out for:** until 6:30 the speed was measured against `zive.html`, which is the pre-subagents version (15 Dec 21:30), not the game the owner actually had running (`index-n40-pred-ultra.html`, 17:59). Older sentences saying "as fast as the live one" therefore did not hold. Since then it has been measured against `ozajstna.html`, always in both orders (`zluc/pravda.sh`).

| View, walking, 3024 × 1800 | Yesterday | Now (z24) | Difference |
|---|---|---|---|
| `moj` | 126.1 ms | 127.2 ms | +0.9 % |
| `husty` | 119.9 | 121.3 (z23) | +1.2 % |
| `dedina` | 108.5 | 109.3 (z23) | +0.7 % |
| `potok` | 125.8 | 128.6 | +2.2 % |
| `cistinka` | 128.1 | 128.6 | +0.4 % |

Noise of one measurement is about ±4 %. There are 16 to 39 % fewer triangles.

### Routes (`tools/look/trasa.py`, 90 steps, z25 / yesterday, average in ms)
| Route | 3024 × 1800 | 1920 × 1080 | phone 1688 × 780 | CPU, median |
|---|---|---|---|---|
| forest | 146 / 143 | 75.5 / 77.6 | 63 / 66 | 17–23 |
| village | 116 / 117 | 70 / 70 | 61 / 61 | 14–17 |
| turning in dense forest | 154 / 150 | 76 / 76 | 66 / 64 | 19–46 |
| view | 72 / 68 | 42 / 39 | 35 / 34 | 13–16 |

Frame cost = fixed part + cost per point: forest 35 ms + 20 ms per million points, village 43 + 13, view 23 + 9. **The fixed part (geometry, shadows, CPU) alone is larger than 16.6 ms**, so 60 frames per second cannot be reached by a lower resolution alone.

**Estimate for other machines, not a measurement.** An ordinary notebook with integrated graphics has roughly a third of the M1 Pro's power: at 1080p about 4 to 5 frames per second in the forest. A newer high-end phone is similar, 5 to 6. The graphics cannot be slowed down for the test, so this is a recalculation by the power ratio.

### What was added and what it costs
| Feature | Where | Cost | Switch |
|---|---|---|---|
| Corners from reduced depth, one ray per point | `09-post` | 14.6 → 8.7 ms when walking | – |
| Exact lookup of the previous frame (`uThen`) | `09-post` | 0 | – |
| Browns from khaki to red | `09-post`, `brownTurn` 9.5° | not measurable | 0 |
| Sky brightness over open countryside | `06-sky`, `skyOpen` 1.4 | not measurable | 1 |
| Deep shadow in front of the feet | `toneLift` 0.12 | 0 | 0 |
| Light from the crowns under the forest canopy | `roofGlow` 0.50 | not measurable | 0 |
| Rocks and trunks down to the grass, moss from outside inward | `08-renderer`, `23-rocks` | −2 to −4 ms | `SK.OFF.order` |
| Real mountains | `20b-hory` | 0.2–0.4 ms | module `mountains` |
| Forest from workers, tree images all at once at the end | `21-ground`, `25b-trees` | loading −7 s | – |

### What does not match the targets
- `husty` has 24 % and `potok` 22 % nearly black points (target 15–20). `moj_vecer` is flat, `moj_rano` has a dark foreground.
- Ground in the sun has L* 62–70 instead of 72–75: the owner wanted the sun less bright, and that takes priority.
- The sun-to-shadow ratio is 3.9 to 4.9, target about 5.5.
- Flicker in the village when walking is 9 % larger than yesterday.
- In `moj`, foxgloves and ferns in the foreground are gone (the plant draw has shifted).

## Decisions
- The engine stays WebGL2 (see [TECHNIQUE.md](TECHNIQUE.md)).
- `midtone_saturation` is not a target. The b* target has been 9–11 since the evening of 15 Dec (before, 3–7), crowns 110–140 (before, 95–115).
- The yardstick is in `LATKA.md`: a real summer, not washed out; imitate KCD2 where it is better, and go a bit further elsewhere.
- Only one game runs on the graphics card at a time; shared queue in `tools/shot.mjs`.

## Open problems
- **Crowns without light and colour** (the owner, 15 Dec): glowing green is 1–2 % in the upper half, target 6–9 % (MAWI 9 %). In `husty` the light is the opposite, pale (4 % pale areas, at most 2), and it has an even, slanted edge. Attempt: `poolCrown` 1 instead of 2.5 removes about a third, `crownFleck` nothing, the edge stays; suspects are the holes in the shadow map (`sk_poolOpen`) and `woodSun`. Targets in `LATKA.md`, measured by `leto.py koruny`. Handled by 01A.
- **Washed-out look:** ground in the sun L 65–76 (should be 52–62), wood and soil in shade C 5–8 (should be 11–14). Measured by `tools/look/leto.py`.
- Crowns: too many nearly black points, too little light in the leaves.
- The path in the sun has saturation 23 %, target is 30–38 %.
- Loading takes 40.7 s (yesterday 47.7): ground 12.4 s, trees 6.3, world light 4.8, first frame 3. Page memory after cleanup 660 MB, same as yesterday.
- Speed: we are far from 60 frames per second at 1080p (today 13 to 24).

## Next stage
`02 Zamrazenie Ultra stavu.md` is saved. Work starts with it only once Ultra meets the targets. `tools/porovnaj.py` is ready.

`02.5` (Blueprint Bin research) is done: `BLUEPRINTBIN-PLAN.md`, ten steps for task 03. Main gaps: hidden things are not removed, corners read full depth, there is no measurement on the route, and the game downloads 331 MB.

`03` (massive optimisation) is saved and belongs at the very end. **The full order and checklist of all tasks is in `CELY-PLAN.md`**; read it before each round and before declaring a stage done.

## Log
- 15 Dec 2026: created, tag `pred-subagentmi`. In the evening round 1 started for all three areas.
- Round 1 extra: 01A got too dark a foreground in `husty` (below brightness 20 is 33 %); 01B should bring foxgloves and ferns back into `moj` (the draw of species moved them after the share changes).
- Next step for the coordinator: after the reports, merge in the order materials → vegetation → light, run `brana.py`, match the speed with the live game, and only then overwrite `index.html`.

- 16 Dec night: all three areas merged, real mountains, water, sharpness at rest, cheaper corners, browns, sky, loading. Deployed to the live game. No subagents.
- 16 Dec evening: task 10 (port from iso-rpg-engine) on branch `ultra/prevod`, result point by point in `PREVOD-ISO-RPG.md`. Only not drawing under the map is switched on; the rest is behind switches set to zero and waits for the owner.

## 16 Dec evening: room with an oven (tasks 11 and 12), waiting for the owner's approval
- Build `dev-m1.html`, branch `ultra/zlucene`. The live game did not change. The other rooms have new colours and light, but are neither baked nor checked.
- Numbers (target / KCD2 / table / oven): L centre 7–12 / 8.0 / 9.0 / 9.6; p95 18–30 / 23.7 / 28.2 / 31.5; p10 2–4 / 3.2 / 2.0 / 2.4; L<10 45–65 % / 58.5 / 55.8 / 52.0; saturation 16–22 / 21.3 / 22.1 / 23.2; a 9–14 / 13.0 / 13.4 / 14.1; b 12–18 / 16.4 / 17.4 / 18.4; hue 48–55 / 51.6 / 52.4 / 52.6; brightest towards the centre ≥5 / 6.7 / 5.0 / 5.3.
- Reflected light from the oven and the candle is boosted compared with the calculation (`SK.ROOM.flameBack`, `candleBack`); reflectances are adjusted to warm brown.
- Check `tools/checks/izby.py dev-X.html OUT pla1 jizba`: no findings. Rocks are excluded from the check (UV and up to 60 rotated scan patches), and patches together under 6 dm².
- Speed in the room (3024 × 1800, walking): 109.8 → 118.0 ms toward the table, 142.7 → 147.4 ms toward the oven.
- **Finding:** the room draws 9 to 11.7 million triangles, most of them outside the walls (grass 3.3 M, plants, trees). The outside should be drawn only through windows and doors.
- Branch `ultra/prevod` (14df35c) is merged; everything except point 7 is switched off. The room image did not change with the merge; the trees sit correctly.
- Missing: a museum photo of a dark interior for comparison (Wikimedia search was overloaded), walking up stairs and across lofts, the room in the morning, evening and at night.

## 17 Dec 2026 night: church, market, rooms (tasks 13 to 15)
- Build `dev-x1.html`, branch `ultra/zlucene`. The live game did not change.
- **Church:** paintings from Flow as texture layers, carvings, a tower with seven easy stair flights and a door, a gothic bell, candles lit, light baked (`bake/izby-church.bin`), mid brightness 9.
- **Market:** `36b-market.js`, six stalls, four gables, a merchant's display. `SK.MARKET` says where the seller and the buyer will stand.
- **Rooms:** branch `ultra/interiery` merged. The light must be baked again every time the furniture changes: `tools/bake/pec.py`.
- **In the core:** exposure in the room is the same every hour; the green film does not apply in the room; surfaces rotate by their normal (`28-models`); grass in shade has a lower bound (`bladeLeast`, `bladeShade`); `airy` for the awnings.

## 17 Dec 2026 evening: mobile, Medium and menu
- Coloured dots on Medium and mobile were a sharpening bug ([KNOWN-ISSUES.md](KNOWN-ISSUES.md), item 56). When moving, less sharpening is done, and the grain is at the level of the true image (lod_lab: mobile 2.0 → 1.0, Medium 2.9 → 1.0).
- Default resolution: mobile 0.8 million points (was 0.46), Medium 1.6 million; the game changes it by itself depending on speed. View from the castle on M1 Pro: mobile 20.9 ms standing and 23.3 walking, Medium 33.7 and 36.5. Not measured on a phone.
- The profile is chosen by graphics card (NVIDIA, AMD, Intel, Apple). Not tested on a real NVIDIA or AMD card.
- Menu on Esc: `src/core/98d-menu.js`; the list in `book/` is built by `tools/book/list.py`; tests `tools/look/menu.py` and `menu_mys.py`. There is no sound in the menu; the game does not have it yet.
- Next: the rest of task 09, then 17 and 16.
