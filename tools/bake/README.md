# Light baker (a tool, not part of the game)

Works out with WebGPU how much light there is after all its bounces at every point of a room's grid, apart for each kind of source and apart for red, green and blue. The game does not need WebGPU: it only reads the finished files from `bake/`.

    node build.mjs --out dev.html
    T=/tmp/x python3 tools/bake/pec.py dev.html pla1          hours: day, morning, evening; CHECK=1 first a test of correctness, QUICK=1 a tenth of the rays

- `baker.js`: the general sum. Its input is triangles, their RGB reflectance, groups (a door leaf), kinds of light, the boxes of the grid and the points. The head of the file describes it.
- `scena.js`: takes a house from the running game (`SK.HOMES`, `SK.models`), in its own metres, with its furniture. Reflectance is the colour of the material times the vertex paint, put through the same steps as in the shader.
- `pec.py`: opens the game through `tools/shot.mjs` (the shared queue for the graphics card) and writes `bake/izby-HOUSE.bin` and `bake/izby.json`.

## The file

`izby-HOUSE.bin`: 16-bit floats, little end first. A room has 5 × 3 × 6 points, first x, then z, then y; a point lies at `0.04 + 0.92 · i / (n − 1)` of the room's width (as in `06e`). Each point holds the kinds of light one after another, and each kind has 12 numbers: red (mean, x, y, z), green, blue.

- `rooms[n].at`: where room n begins in the file (in bytes); kinds `sky, ground, door, fire, candle`. It holds for every house of that type.
- `suns[]`: for every house of the type and every hour; `at[n]` is where room n begins, kinds `sun, sunDoor`.

What falls on a surface with normal n: `mean · 0.25 + 0.5 · (x, y, z) · n`, times the colour of the source while the game runs. `door` and `sunDoor` are what a wide open door adds. Only bounced light is in it; direct light the game works out itself.
