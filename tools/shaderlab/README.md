# Shader lab

Times how long the game's shader programs take to compile, away from the game. Made because under Direct3D
(Chrome and Edge on Windows) two programs take about 40 s each, and loading the whole game to measure one
change holds the machine for minutes.

```bash
node build.mjs --out dev-capture.html --extra tools/shaderlab/capture.js   # a page that collects every program's source and compiles none
node tools/shaderlab/serve.mjs . 5193                                      # serves the repo, this folder as /lab/, and takes POST /dump/<name>
```

Open `http://127.0.0.1:5193/dev-capture.html?profil=mobil` once: it writes `dump-shaders.json` here (not in git).

| Page | What it measures |
|---|---|
| `/lab/shaderlab.html?only=18,49` | link time and first-draw time of each program, one at a time (holds the page while it waits) |
| `/lab/ablate.html?i=18&set=abl1` | one program compiled several times, each with a change from `set-<name>.js`; waits without holding anything |
| `/lab/warm.html?i=16` | whether one draw into a 1x1 framebuffer with the same draw buffers pays for the compile the first real draw would set off (it does) |
| `/lab/variants.html?i=70` | one program drawn into framebuffers set up in different ways: which make Direct3D compile it again |

`node tools/shaderlab/calltree.js <file.glsl>` says how big a shader's `main` becomes once every call is pasted into it,
which is what the HLSL compiler does. `firstdraw.js` is another `--extra` script for the game itself: it times the first
draw of every program with a hard wait (a one-pixel read: `gl.finish()` does not wait in Chrome) and posts `firstdraw.json`.

Measured on an RTX 5080, 18 December 2026, Mobile profile: `plate-light` 42 s, `trees-light` 38 s, `ground-paint` 8 s
to link and 10 s more at its first draw, `smoke`/`birds` and the like 3 s; of `plate-light`'s 44 s, 37 are
`sk_surfaceShadowed` and about 20 of those its eight pasted copies of `sk_ambient`. Single timings vary by a quarter.

## What it found, and what was done

Direct3D compiles a program at link for its first output alone, on a thread of the driver's own. A program that writes several
outputs is compiled again, whole, at its first draw: that holds the card, and no cache keeps it. In the first picture that was
`ground-paint` 10.8 s, `terrain` 6.6 s, the two `standard` programs 2 s each, `air` 2.5 s and a dozen smaller ones; the programs of
the corner shade and the air were also made only then, which held the page 5 s more.

`src/core/01-gl.js` now draws once with each such program into a 1x1 framebuffer as soon as its link is through (Direct3D only),
and `09-post`/`09a-air` make their programs at the end of loading. Measured the same way before and after: the first picture
43.2 s -> 15.1 s, slow first draws 17 -> 0; the 35 warming draws took the card 24 s, beside the loading. What is left of the
first picture is about 13 s that the card still owes when the near light first draws: not a compile, not yet found.
