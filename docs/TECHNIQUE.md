# Technique: what everyone who works on the game must know

> Working notes from the time the game was built by Claude agents, translated from Slovak. Some files and branches they name were not published.

## The engine is WebGL2, not WebGPU
The briefs mention WebGPU. The game runs on its own engine in **WebGL2** (deferred: G-buffer passes → light → air → film). The mapping is as follows:

| In the brief (WebGPU) | In our engine (WebGL2) |
|---|---|
| WGSL | GLSL ES 3.00 |
| `override` constant | a number on the light desk, in the shader as `K_name`; in the game a constant that costs nothing, with `?desk=1` a uniform |
| compute step | a fragment step into a texture, transform feedback, or Rust/WASM in a worker |
| `timestamp-query` | `__sk.prof(n)` (on Apple chips it waits after every step, see `08b-proof.js`) |
| MSAA attachment, `storeOp: discard` | `renderbufferStorageMultisample`, `blitFramebuffer`, `invalidateFramebuffer` |
| alpha-to-coverage | `gl.SAMPLE_ALPHA_TO_COVERAGE` |
| `rg11b10ufloat` | `gl.R11F_G11F_B10F` |

The main brief allows for this: "If it is not WebGPU, adapt the sketches." Moving the whole engine to WebGPU is not part of this stage.

### Five places where WebGL2 differs most (checked in the code on 15 Dec 2026)

1. **No compute and no atomic operations.** Volumes are filled by drawing into the layers of a 3D texture (`framebufferTextureLayer`): bounced light `06b`, house niches `06c`, air `09a`, lamps `07c`. Crown density is summed by blending with `ONE, ONE` in `06a`. Do the same for the crown field and the SH. Heavy one-off calculations belong in Rust/WASM in a worker. Transform feedback is not used yet.
2. **No indirect drawing.** Visibility is computed on the CPU per cluster and drawn instanced. Culling as in Nanite is not possible, so do not plan on it. `WEBGL_multi_draw` is not used; it would help only if the CPU were the bottleneck, not the GPU. Measure first.
3. **MSAA and alpha-to-coverage work, but we use deferred shading.** Today `samples = 1`, and time smooths the edges. The three material passes cannot simply be merged with `blitFramebuffer`: averaging two normals, material numbers or depths makes no sense. Only the finished light can be merged. The options are: (a) MSAA on the passes, with light per sample only on edges; (b) leaves and blades drawn directly with MSAA and alpha-to-coverage, the rest deferred; (c) MSAA only for coverage, with the edge built from it. Also, WebGL2 has no `texelFetch` per sample from a multisample texture; multisample exists only as renderbuffers. That makes option (a) expensive.
4. **GPU time.** `EXT_disjoint_timer_query_webgl2` works only where it exists, and on Apple chips it gives false readings (the steps overlap). That is why `__sk.prof` waits after every step there. `rychlost.py` measures the whole frame without the extension. The budget regulator must follow the time of the whole frame, not the extension, because the extension is missing on mobile and in Safari.
5. **Shader variants.** The numbers `K_…` become `#define`s at compile time; the value 0 switches a branch off. Do not create a new variant while the game is running; it causes a stutter. All shaders are created at load, compiled together, and `SK.Program.settle()` waits until they are all ready.

## Machine
MacBook Pro M1 Pro, 16 GB, 83 GB of free disk space (15 Dec). Do not copy `assets/`; in every worktree it is a symbolic link.

## Build and view
- `node build.mjs --out dev-a.html` is the test page. `node build.mjs` without a parameter overwrites the **live game** `index.html`: only the coordinator does that.
- The build rejects any file in `src/scene` that computes its own light. Light lives in one place (`07b-evaluate.js`).
- Files are joined by name. The GLSL from `SK.GLSL_CREST` sits before the declaration of `uSunDir`, so pass the sun in as a parameter.
- Code comments, documents and reports are in English.

## Measuring (only one game runs on the graphics card at a time)
`tools/shot.mjs` has one queue for the whole computer (`<work folder>`), so waiting is normal. Commands longer than 2 minutes run in the background. Always set your own `T` (a folder in your scratchpad).

| Command | What for |
|---|---|
| `T=… python3 tools/look/pokus.py dev-a.html cams=moj,dedina A="" B="SK.LIGHT.set('shadeGreen',1.2)"` | quick experiments from one page load, with metrics at once; screenshots in `$T/pokus/` |
| `T=… python3 tools/look/zlate.py NAME dev-a.html` | golden views at full size (DPR 2) and `report/zlate/NAME/cisla.json`; `cams=a,b` selects views |
| `T=… python3 tools/look/stopa.py dev-a.html` | where the colour is lost: hue and saturation step by step, village and forest |
| `python3 tools/forest_metrics.py picture.png` | the owner's script |
| `python3 tools/look/leto.py pictures…` | washed-out check: brightness, saturation and hue of green, ground and sky, in sun and in shade |
| `T=… python3 tools/look/rychlost.py dev-a.html` | speed: **coordinator only** |
| `T=… python3 tools/look/brana.py NEW dev-a.html pred-subagentmi attic/index/pred-subagentmi.html` | the gate after merging (speed in both orders, plus golden views, and what got worse): **coordinator only** |
| `python3 tools/look/kolaz.py BEFORE AFTER cams=moj,dedina` | pairs side by side with numbers |

Sign of a shader error: the screenshots show the painted opening screen and the metrics are the same in every trial. Look for the error in the run log (`$T/pokus/log.txt`).

Views (`tools/look/zlate.json`): `moj` (main: fallen trunk, stone, foxgloves), `husty` (dense), `okraj` (edge), `proti` (against the sun), `cistinka` (clearing: footbridge and stream), `dialka` (distance), `dedina` (village), `zblizka` (close-up: moss-covered stone and leaves seen from a metre away), `dvor` (sunny yard: wood, grass, path). The first view after loading has slightly darker crowns (the light is still settling), so compare in the same order.

## The owner's standing rules
- Never lime or neon leaves. Muted deep green.
- No milky haze. No frame generation and no reprojection of the whole image.
- Do not thin the vegetation without asking. Not too many evenly scattered ferns.
- Do not praise your own picture until you have compared it with the reference at full size.
- The KCD2, RDR2 and MAWI reference pictures are for looking at and for statistics only. Their pixels never go into the game.
- Only the coordinator downloads from the internet (the owner's consent of 15 Dec; the list is in `STIAHNUTE.md`). Write what you need into `ZIADOSTI.md`. Send nothing out (no push). Do not delete files; move them to `<work folder>/.Trash`.
- Stop only programs you started. Chrome on port 9501 and the servers on ports 5188 and 5177 are not yours.
