# Credits

Everything not listed here (the engine, the shaders, the generators, every house, tree, plant and rock, the baked data in `bake/` and `game-data/`) was made for this project and falls under the MIT licence in `LICENSE`.

## Land

- **Terrain of the valley:** ÚGKK SR, DMR 5.0 laser scan, CC BY 4.0. Resampled to 8 m and 2 m grids (`src/core/01z-heights.js`, `tools/land/lidar.py`).
- **Mountains around it:** Copernicus DEM GLO-30, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA. Downsampled (`game-data/hory*.bin`, `src/core/01z-wide.js`, `tools/land/hory.py`).
- **Where woods and meadows lie:** ESA WorldCover 10 m 2021 v200, © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium, CC BY 4.0.

## Surfaces

- **Photo textures** of ground, bark, rock, plaster, wood and roofs: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0. They are recoloured and repacked into `game-data/pack.js`, `scans.bin`, `floor.bin`, `stones.bin` and `thatch_*.webp`.
- **Leaves on the trees:** cut from ambientCG leaf sets, CC0 (`tools/trees/leaves.py`).

## Code by others

- **ProcThreeTree** (TreeGen) by SamG-Coder, MIT. It grows the trees and plants; the licence is in `tools/trees/` and `tools/plants/`.
- **iso-rpg-engine** by SamG-Coder, MIT. Several lighting and water techniques are rewritten after it; see `THIRD_PARTY_NOTICES.md`.

## Pictures and type

- **Menu page:** a leaf from a psalter and prayer book, Hildesheim (?), around 1524, Cleveland Museum of Art, 2006.15, CC0. The text was removed and the painted border kept (`tools/book/list.py`).
- **Church paintings** (`game-data/kostol/`): generated with Google Flow for this project.
- **Loading screen pictures** (`game-data/loading/`): two paintings (`road.jpg`, `village.jpg`) and one picture of the game (`wood.jpg`).
- **Fonts:** Grenze Gotisch, Texturina and Manrope, SIL Open Font License 1.1 (texts beside the fonts).

## Research pictures

`research/interiery/` holds photographs of museum interiors and old prints from Wikimedia Commons, used only as reference for the rooms. Each one's author, licence and page are in `research/interiery/zdroje.json`; most are CC BY-SA or public domain. They are not in the game.
