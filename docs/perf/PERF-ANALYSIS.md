# Bacúch 1565 — Performance Analysis (Ultra, M1 Pro, 16 GB)

Analyst report. Repository analysed: `exports/bacuch-ultra/verejne`, commit `15221dc` (`fix/light-shadows` == `main` == `origin/main`). Profiling hooks live on branch `perf/analysis` in the same repository; default rendering is unchanged when no `?perf=` key is set.

## 0. Executive summary

At 3024 × 1800 (1512 × 900 CSS at devicePixelRatio 2, 5.44 M pixels) Ultra takes **208–245 ms per frame** (median of repeated runs; ≈4–5 FPS), depending on view and machine heat. That reproduces the reported “about 5 FPS / 200 ms” on this MacBook Pro M1 Pro 16 GB. At a true 1920 × 1080 drawing buffer it is **110–117 ms** (8.6–9 FPS); at 1920 × 1080 CSS × DPR 2 (3840 × 2160, 8.29 M pixels) it is **296–329 ms** (~3 FPS).

This is not one slow effect. Two facts dominate:

1. **Two full-resolution, monolithic lighting passes cost 120–137 ms (55–60 % of the frame).** `plate-light` (main surfaces) and `trees-light` (leaves/bark/crowns) evaluate `evaluateLighting()` at every one of the 5.44 M pixels. Replacing `evaluateLighting()` with a constant (`?perf=1,flatLight`) drops the frame from **227.7 → 91.2 ms** in the forest (`moj`) and **215.8 → 95.1 ms** in the village (`dedina`): −137 ms (2.50×) and −121 ms (2.27×). The lighting passes are already deferred once per pixel (plates), so this is **per-pixel shader cost**, not forward-shading overdraw.
2. **A large, partly resolution-independent bill on top:** material plate shaders (terrain 14–22 ms, models 13–18 ms in the village, tree leaf/bark/card plates 16–32 ms), post 16–19 ms (air alone 5.4–6.3 ms fixed at 208×117×64), shadows 4–13 ms steady (more while moving), AO 20–30 ms on the move, CPU cell building/gathering during walking (≈16 ms/frame median, 10 MB/frame allocations, 97 minor GCs + 84 ms major GC per 10 s walk in a `rest=0` stress run), and **7.2 GB of GPU allocations on a 16 GB unified-memory machine already swapping 2.8–3.2 GB**.

The ranking, fixes and verification steps are in §3. Quick wins plus structural lighting work give a credible 3–6× path; the 60 FPS 1080p Ultra target needs the moonshots in §4/§5 (decoupled low-frequency shading, cached sun visibility, specialized material/crown variants, aggressive geometry/impostor LOD, merged post, and CPU precomputation).

### Measurement method and caveats

- Harness: `tools/shot.mjs` headless Chromium 151, `--use-angle=metal --enable-gpu`, 1512 × 900 at DPR 2 unless stated, `?pause=1&hud=0&rest=0`. Camera fixed to `tools/look/zlate.json` golden views: `okraj` (forest edge), `cistinka` (glade/meadow), `dedina` (village centre), `dialka` (distant view), `moj` (dense wood).
- `__sk.bench(4)` measures whole-frame wall time with `gl.finish` (1×1 `readPixels`) every frame; reported values are the median of 3 calls. `__sk.prof(3)` gives per-pass GPU times. On Apple GPUs the engine’s profiler uses a readback barrier per pass because `EXT_disjoint_timer_query_webgl2` timestamps overlap on tile GPUs (`src/core/08b-proof.js:17-21`), so profiler sums are slightly higher and serialized compared with bench. Both are reported.
- Other programs were running on the machine during the runs (two leftover headless Chromium processes using about 30 % CPU were stopped at the start). Runs drift 5–10 % with heat/load; treat single-digit ms differences as noise. Every claim below is tagged MEASURED or INFERRED with confidence.
- Overdraw was measured with a profiling-only additive plate pass (`?perf=1,overdraw`): plate writers output 1/255 red, blend ONE ONE, depth test and depth write disabled, lighting/sky/post skipped, then the plate target is read back. It counts fragments after alpha discard reaching the plate fragment shader; for opaque non-discard geometry early-Z could cull hidden layers in the real pass, so those numbers are upper bounds. For alpha-tested leaves/grass/cards discard disables hidden-surface removal on Apple tile GPUs, so they approximate real shaded fragments.
- All new profiling hooks are behind `SK.PERF` (`?perf=key,key` or `SK.perf('key', true)`); default with empty `SK.PERF` is unchanged (verified by baseline numbers matching `dev.html`).

---

## 1. Step 0 — Environment check results

| Check | Result | Evidence / consequence |
|---|---|---|
| WebGL backend | **Hardware accelerated ANGLE over Metal**, `ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)`. WebGL2 context OK, `EXT_color_buffer_float` required and present, `WEBGL_debug_shaders` available, 8 draw buffers, 16 texture units. Not SwiftShader/software. | `tools/gpu/probe.html` run via `tools/shot.mjs`; boot eval `gl.getParameter(UNMASKED_RENDERER_WEBGL)`. Probe compute 160×90×128×8 noise boxes: WebGL2 1.67 ms, WebGPU 1.15 ms (hardware confirms). |
| Real drawing-buffer size | At viewport 1512×900 DPR 2: canvas **3024 × 1800**, `gl.drawingBufferWidth/Height` 3024/1800, `engine.size` [3024,1800]. At 1080p DPR 1: 1920×1080. At 1080p DPR 2: **3840×2160** (8.29 M px). | This is the “1080p is 200 ms” trap: a 1080p Retina window is 8.3 M px, 1.52× the 3024×1800 used in the project’s own tools; it measured 296–329 ms here. Even true 1080p is 110–117 ms, nowhere near 60 FPS. |
| Memory / swap / VRAM | GPU allocation ledger **7169 MB** at boot (`?mem=1`): trees **2267 MB** (4× 2048²×49), painted material atlases **1045 MB** (6× 1024²×22), buffers 525 MB + 213 MB, terrain ground sheets **320 MB** (2× 2048²×10 RGBA8), world light volume **309 MB** (288×32×288×3 layers RGBA16F), shadow stack **256 MB** (8× 4096² depth16), other atlases 229 MB×2, etc. JS heap after a 10 s walk **1.06 GB** (performance.memory). System: 15 GB used, 592 MB unused in `top`, swap used **2.8–3.2 GB**, heavy swapouts. | Physical memory pressure is real; other programs were running. GPU memory alone is 45 % of RAM. Closing other GPU apps and shrinking tree/material atlases/shadow stack is part of the fix; numbers were still reproduced with this load. |
| Low Power Mode / thermal / DevTools | `pmset -g`: `lowpowermode 0`. No thermal warning recorded (`pmset -g therm`). DevTools not open (headless CDP). Machine was warm after long runs; GPU pass times drifted up to ~20 % within a 6-minute ablation session before a later session returned to baseline. | Benchmark in short interleaved runs (base/toggle/base) and take medians; do not compare toggles minutes apart. |
| Debug leftovers in hot paths | Steady frame: `pocitadlo` counts **asks = 1** per frame, and that one is our benchmark’s `engine.finish()` `readPixels`. No `getError`, `getParameter`, `finish`, `checkFramebufferStatus` or `console.log` in the steady frame path; `checkFramebufferStatus` only at FBO creation; `gl.generateMipmap` **every frame** on the 64×64 luminance target (`src/core/09-post.js:812`, small but avoidable); `src/scene/28-models.js:105` calls `gl.getParameter(DRAW_FRAMEBUFFER_BINDING)` and `gl.getParameter(DRAW_BUFFER0)` on every model `drawShadow` (active when shadow maps repaint while walking). `?slow` / `SK.STEPLOG` / `engine.peek` are opt-in only. | Keep `?rest=0` for raw measurement; default `rest=1` adds the card-sharing fence/rest logic in `99-main.js:205-229`. Fix models’ `getParameter` by caching the bound draw buffer / using a dedicated depth-only FBO state. |
| Safari vs Chrome | **Not measured.** `safaridriver` exists but Safari Remote Automation is not enabled (`AllowRemoteAutomation` absent); enabling it requires system changes/authorisation I did not make. Chromium/ANGLE Metal is measured; Safari uses WebKit/Metal and may lack `EXT_disjoint_timer_query_webgl2` (the engine already falls back to waits). | Gap: enable Safari Remote Automation or use Playwright WebKit and run the same `zlate.json` view + bench path; compare GPU backend string and frame time. |

Additional environment numbers from `tools/routes/pocitadlo.js` (1 frame, steady rest, counts include shadows/post):

| View | GL draws | useProgram | bindFramebuffer | state calls | uniform calls | uploads | upload KB | texture binds | VRAM estimate |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| okraj | 1022–1133 | 107–121 | 65–74 | 2950–3223 | 6547–6750 | 17–24 | 378–453 | 344–421 | 6.23 GB |
| dedina | 1160–1239 | 139–141 | 65–74 | 3537–3716 | 4597–4743 | 20–22 | 1418–1625 | 379–390 | 6.23 GB |
| moj | 989–1121 | 87–101 | 66–75 | 2758–3050 | 6464–6860 | 18–25 | 389–413 | 346–423 | 6.23 GB |
| dialka | 630–636 | 56–61 | 58–64 | 2424–2430 | 2960–2992 | 13 | 896–1020 | 298–336 | 6.23 GB |

---

## 2. Frame budget table

Medians at 3024 × 1800, Ultra, steady rest after 45 settle frames, `?pause=1&hud=0&rest=0`. Pass times from `__sk.prof(3)` (serialized readback per mark; sums ≈ bench + 1–4 %). Subsystem rows add up to the pass sum; bench is the end-to-end wall number.

### Forest (`moj`) — bench 227.7 ms, prof sum 230.9 ms

| Subsystem (prof mark / source) | GPU ms | CPU ms | Notes / method |
|---|---:|---:|---|
| Tree light pass (`tree light`, `FS_LIGHT` + `evaluateLighting` crowns) | **101.7** | — | `prof`; `?perf=flatLight` drops this to 1.3 ms |
| Main surface light pass (`light`, `plate-light`) | **35.8** | — | `prof`; `?perf=flatLight` drops to 0.8 ms |
| Tree geometry plates: bark / leaves / pictures | 10.3 / 14.1 / 7.3 = **31.7** | — | `prof`; 829k + 1.93M leaf tris, 143k card tris; overdraw below |
| Terrain ground plates | 13.9 | ~0 | `prof` (`VS_PATCH`/`FS_LIT`, 2164-line FS) |
| Plants plates | 8.0 | ~0.1 ms *(8–11 ms during gather)* | `prof`; CPU `gather` spikes on movement |
| Grass (4 fields) | 2.1 | ~0.1 (+prep gather/bake in `edges in time`/prep) | `prof`; `prep` mark ≈ 2.1 ms GPU |
| Deadwood / rocks / litter / fern / models | 1.8 / 1.5 / 2.7 / 0.5 / 1.1 = **7.6** | — | `prof` |
| Shadows (cascade overlays/skyEye/job) | 4.2 | ~1.5 | `prof`; 2.06M shadow tris steady; 10–23 ms saved walking with `noShadowMaps` |
| Near light volume | 0.0 steady, 4.3 transient | — | 0 after 30+ frames at rest; runs while moving/refining |
| Sky + mountains + water/smoke | 0.7 + 0.2 + 1.9 = **2.8** | — | `prof` |
| Post: corner shade / air / bloom / exposure / evening out / grade / temporal (edges in time) / present | 3.4 / 5.7 / 1.0 / 0.2 / 0.5 / 2.3 / 4.4 / 0.6 = **18.1** | ~1.5–2.5 | `prof`; after separating `prep`, temporal ≈ 3.2 and prep ≈ 2.1 |
| **Total GPU passes (prof sum)** | **230.9** | | serialized sum ≈ bench |
| **End-to-end bench** | **227.7** | JS submit ~9.8 ms steady | `bench(4)`; `?perf=noPresent` bench = 9.8 ms (pure JS/GL submission) |

### Village (`dedina`) — bench 215.8 ms, prof sum 217.5 ms

| Subsystem | GPU ms | CPU ms | Notes |
|---|---:|---:|---|
| Main surface light pass (`light`) | **65.2** | — | `prof`; `flatShadow` removes 16.1, `flatWorld` removes 23.9 (interaction with drift; bench gains 20 / 44 ms) |
| Tree light pass (`tree light`) | **42.2** | — | `prof`; `flatCrownShadow` removes 10.8 more |
| Models plates (village houses/objects) | 13.1 | ~1.1 | `prof`; 3.99M tris; 29.1M overdraw fragments; `bufferData` every frame |
| Terrain ground plates | 21.4 | ~0 | `prof` |
| Grass | 7.6 | ~0.1 + prep | `prof`; 5.25M tris submitted (mostly clipped in VS — see F9) |
| Plants | 5.8 | ~0.1 *(gather CPU when moving)* | `prof` |
| Rocks / deadwood / fern / litter | 3.0 / 0 / 0 / 0 | — | `prof` |
| Tree geometry: bark / leaves / pictures | 2.5 / 5.7 / 8.1 = **16.2** | — | `prof` |
| Shadows | 11.3 | ~1.5 | steady rest includes per-frame sway overlay; walking `noShadowMaps` saves 11.5 ms, `noSway` 11–16 ms, `noSkyEye` up to 12–20 ms (noisy) |
| Near light volume | 0 steady, 11.0 transient | — | `?sk.NONEAR` saves ~24 ms while walking in the village |
| Sky/mountains/water | 0.7 + 0.0 + 2.8 = **3.5** | — | `prof` |
| Post (corner 2.9, air 5.5, bloom 0.7, grade 1.7, temporal 4.9, show 0.5) | **~16.3** | ~1.5–2.9 | `prof` |
| **Total GPU passes** | **217.5** | | |
| **End-to-end bench** | **215.8** | JS ~9.8 ms rest | `bench(4)` |

### Resolution scaling (manual canvas size, same golden view, bench median)

| Canvas pixels | `moj` ms | `dedina` ms | Notes |
|---|---:|---:|---|
| 1512×900 (25 %, 1.36 M px) | 84.9 | 92.0 | `?p_px` not used; canvas resized and `engine.resize()` |
| 2138×1272 (50 %, 2.72 M px) | 141.7 | 128.1 | linear fit `32 + 39 ms/Mpx` (moj), `50 + 31 ms/Mpx` (dedina) |
| 3024×1800 (100 %, 5.44 M px) | 244.8 | 217.4 | baseline |
| 1920×1080 (true 1080p, 2.07 M px) | 109.5 | 116.7 | 8.6–9.1 FPS |
| 3840×2160 (1080p@2x, 8.29 M px) | 328.7 | 296.3 | 3.0–3.4 FPS |

Slope ~30–39 ms/Mpx means fragment/shading/bandwidth dominates the variable part (lighting passes scale ~linearly), but the intercept **32–50 ms** is vertex/CPU/shadow/post/fixed-volume work; resolution reduction alone cannot reach 60 FPS. Tree LOD also changes with resolution (`focal = proj[5]*size[1]*0.5` in `25b-trees.js`), so lower sizes also drew 6.2–6.6 M vs 7.7 M triangles; pure fragment scaling would be slightly steeper.

### Walking / turning (fixed 14-frame scripted walk with yaw ±0.5 rad; median)

| View | Total ms | CPU ms (inside `turn`) | Range across repeats |
|---|---:|---:|---|
| okraj straight | 254 | 11.3 | 240–270 |
| okraj walk+turn | 259 | 26.7 | 230–270 |
| dedina walk+turn | 245 | 21.5 | 220–262 |
| moj walk+turn | 249 | 27.0 | 230–260 |

`CPU` here is main-thread time including GL submission stalls; steady-rest JS submission is ~9.8 ms/frame. Individually observed frames spiked to **260–465 ms** total while walking (max per-run arrays), coinciding with procedural plant cell construction/terrain sheet repaint (F10).

---

## 3. Ranked findings

Ordered by expected ms saved. Each finding has evidence, tag/confidence, root cause, fix, expected saving, quality risk/ΔE plan, effort/dependencies, verification.

### F1 — Two full-resolution lighting passes spend 120–137 ms in `evaluateLighting()` (structural, dominant)

- **Evidence:** `src/core/08-renderer.js:620-758` (`paint`): tree `FS_LIGHT` (`src/scene/25b-trees.js:378-396`) calls `engine.light(lightP,11)` at `25b-trees.js:849`; main `plate-light` runs at `08-renderer.js:723-727`; both use `SK.GLSL_PLATE_LIGHT()`/`SK.GLSL_EVALUATE` (`src/core/07-lighting.js:203-258`, `src/core/07b-evaluate.js:298-480`).
  - `?perf=1,flatLight` replaces `evaluateLighting(m)` with `vec3(0.18)` in both light programs (`src/core/01-gl.js` Program ctor transform): **moj bench 227.7 → 91.2 ms (−136.6 ms, 2.50×), prof tree light 101.7 → 1.3, light 35.8 → 0.8; dedina 215.8 → 95.1 ms (−120.7 ms, 2.27×), tree light 42.2 → 0.7, light 65.2 → 1.0.**
  - Three independent component ablations at steady rest (control sessions): `flatWorld` (zero 3-D light volume) moj **227.7→199.8 (−28.5 ms)** dedina **214.2→170.4 (−43.8 ms)**; `flatShadow` (no `sk_shadowLooks/sk_shadowFast`) −18.8 / −20.1 ms; adding `flatCrownShadow` (no `tr_deep/tr_glow` taps) total **−38.9 / −37.1 ms**.
- **Status:** MEASURED, high confidence.
- **Root cause:** At Ultra every pixel evaluates path-heavy `evaluateLighting()` at 5.44 M px: 52–84 static texture taps in the compiled shaders, 19 dynamic loops (`sk_lookIn` blocker + PCF loops, `tr_deep` 3–6 taps, `tr_glow` 3 taps, `sk_screenAO` 4+8 taps, `sk_world` 3–9 volume taps, `sk_leaves`, `sk_cloud`, `sk_wax`/`sk_sheen`), ~272 branches. The existing half-resolution “loom” path is disabled on Ultra (`loom()` returns `[1,1,0,0]` when `!frameNow.few`, `08-renderer.js:569`) and both temporal caches are default 0 (`ownSun`, `ownCorner` in `05d-desk-prevod.js:5-8`). There is also a second full-screen light pass for trees that cannot use the main pass’s sun cache.
- **Fix:**
  1. **Decouple low-frequency lighting from direct sun/specular.** Evaluate sky irradiance + 3-D volume ambient/indirect (`sk_ambient`/`sk_world`), AO, and far fog at half or quarter resolution with a depth+normal-aware bilateral upsample (do not reuse the current all-or-nothing `weave` for direct shadows/specular). Keep direct sun + shadow + specular at full resolution so edges/specular stay sharp with no TAA.
  2. **Material/kind specialized `#define` variants.** Split `plate-light` into surface / foliage (grass/herb/fern) variants and `trees-light` into near-leaf / far-crown / bark variants, eliminating dead branches and reducing register pressure/occupancy. (Tested `#define NO_CROWNS` on main only: −0–2 %, within noise — rejected as insufficient; true per-kind specialization is required.)
  3. **Shrink what full-res direct lighting must do:** reuse the sun visibility sheet at full-res (`ownSun` ported), hardware-PCF taps reduced by cascade, precomputed LUTs for GGX/env BRDF where possible, avoid repeated `sk_world`/`sk_ambient` calls per pixel.
- **Expected saving:** 60–100 ms at 3024×1800 (2.5–3.5× overall), ~30–45 ms at true 1080p. Theoretical ceiling measured by `flatLight` is 120–137 ms; quality-preserving plan keeps direct terms exact and targets ≥75 % of that ceiling on indirect/occlusion terms.
- **Quality risk & ΔE plan:** high if done like the existing half-res loom (see F3; forest mean ΔE76 5.1, 47 % pixels >2). Split-shading (indirect half-res only) must be gated by automated ΔE on golden views (`tools/look/vykon.py` / PYTHON image diff), target mean ΔE < 2 and p99 < 5; keep sharpness metric ratio ≥0.98 (Laplacian energy) and temporal stability check while moving; A/B `tools/look/trasa.py` plus screenshot diff of same view.
- **Effort / dependencies:** L. Depends on F3/F4/F5/F2 (they are components of the same shader budget), but can be staged: first ownCorner/ownSun/sun cache, then half-res indirect, then variants.
- **How to verify:** build `dev-perf.html` on `perf/analysis`; run `?pause=1&hud=0&rest=0&perf=1,flatLight` vs `perf=1` at `okraj/dedina/moj` with `__sk.bench(4)` ×3 + `__sk.prof(3)`. Component checks: `?perf=1,flatWorld`, `?perf=1,flatShadow`, `?perf=1,flatShadow,flatCrownShadow`. For a candidate fix verify `prof` marks `tree light` and `light` drop while `tools/look/` image diff stays mean ΔE < 2.

### F2 — Tree crown lighting pass (`trees-light`) is 43–114 ms and evaluates expensive per-leaf lighting + crown shadow taps

- **Evidence:** `src/scene/25b-trees.js:378-396` (`FS_LIGHT`, `ONLY_CROWNS`), `src/core/07b-evaluate.js:36-60` (`tr_deep`, 3–6 `textureLod(uShadowZ)` taps + leaf look), `07b-evaluate.js:62-172` (`tr_leafLight`: `sk_world`, two `sk_ambient`, `sk_screenAO` loops, `sk_wax`, `sk_sheen`, `sk_leafOver`, `sk_cloud`, `sk_pinholes`), `07b-evaluate.js:174-219` (`tr_crownFar` calls `tr_deep` + `sk_poolBough` + `sk_ambient`), `07b-evaluate.js:223-250` (`sk_wax`).
  - Measured: `tree light` 101.7 ms moj, 42.2 ms dedina at 3024×1800; 43.7 / 21.8 ms at 1080p; `SK.OFF={light:true}` saves ~104 ms end-to-end in `moj`. `flatCrownShadow` removes 23.6 ms of `tree light` at moj and 10.8 ms at dedina on top of `flatShadow`; `flatWorld` removes 11.7 / 7.1 ms of `tree light`.
  - No sun cache: `engine.sunOwn()` is only called in main light (`08-renderer.js:725`), not before `engine.light(lightP...)` in trees; `FS_LIGHT` compiles with `SUN_HERE=1` (`07b-evaluate.js:294`).
- **Status:** MEASURED for costs; root-cause breakdown INFERRED from code, high confidence.
- **Root cause:** The crown shader is the single most expensive per-pixel program in the woods; `tr_leafLight` is ~110 lines with many branches/trig/pow and several texture probes, `tr_deep`/`tr_glow` do raw shadow-map marches, and `sk_wax`/`sk_sheen`/`sk_underLeaves` repeat ambient/probe work. It runs over every tree pixel (most of the forest screen) at full resolution with no cached sun visibility.
- **Fix:** distance/kind `#define` variants (`near leaf`, `far crown`, `bark`); move `tr_deep`/`tr_glow` to cached quantised crown visibility texture or half-res sheet with full-res edge refinement; reduce `tr_leafLight` duplicate `sk_ambient`/`sk_world` (reuse `SKWorld` struct already cached), fold constant `K_*` expressions, remove `sk_wax` from far crowns; call a crown-specific sun cache (the existing `GLSL_SUN_OWN` approach can be extended to tree plates before their light pass); consider rendering crowns at half-res with depth/normal-aware upsampling where crowns are far (>30 m) since leaf lighting is soft there.
- **Expected saving:** 30–60 ms at 3024×1800 (tree light 2–3× faster); 15–25 ms at 1080p.
- **Quality risk:** crown brightness/glow and soft shadow edges could shift; verify ΔE < 2 on `moj/husty/okraj/dialka`, check ground/crown sun/shade metrics (`tools/look/kontrola.py`, `leto.py`).
- **Effort / dependencies:** L (shader refactor + cache plumbing). Depends on F1 sun-cache architecture and F4 shadow taps.
- **How to verify:** `__sk.prof(3)` mark `tree light`; `SK.OFF={light:true}` end-to-end delta; `?perf=1,flatCrownShadow` component; force `?desk=1&set=ownSun:1` only affects main pass today — confirm after implementation that both `tree light` and `light` drop.

### F3 — The existing half-resolution “loom” saves 29–53 ms end-to-end but currently fails the quality bar in foliage; don’t enable it blindly — split it

- **Evidence:** `src/core/08-renderer.js:555-599` (`loom()`, `engine.light()` low path, `FS_WEAVE` at `08-renderer.js:200-223`); comment at `08-renderer.js:553-558` explains Ultra deliberately disables it because moving grass went dark/speckled.
  - Measured `SK.LOOMGO=1` (half-res light + full-res weave): moj **227.7 → 178.4 ms** (−49 ms; `prof` tree light 104.3→32.7, light 38.6→10.7, weave +7.5); dedina **198–214 → 169–176 ms** (−29 to −38 ms; `prof` 42→13.6, 66→21, weave +7.2). `ownSun` only works with loom and saved ~2 ms of `light` at half-res (`10.7→8.3` moj); shader compile on first use caused bench artifact until warmed.
  - Quality (`?aa=nic`, single-frame exact, same camera, 3024×1800): without temporal smoothing, static loom vs base: okraj PSNR 23.3 dB, Lab Euclidean ΔE76 mean **4.78**, p95 20.2, 46.8 % px >2; moj mean **5.11**, p95 22.4, 47 % >2; dedina mean **1.55**, p95 6.2, 17 % >2. Moving loom okraj mean 6.8, moj 6.8, dedina 2.4. Sharpness ratio 0.90–0.93 in forest (softens foliage). (Diffs use ΔE76; re-run with CIEDE2000 before accepting a fix.)
- **Status:** MEASURED, high confidence (bench, prof, PSNR/ΔE).
- **Root cause:** The loom lights 1 of 4 pixels spatially; `FS_WEAVE` then borrows neighboring light only when kind/depth/normal match; in dense grass/leaf edges this fails (falls back to different kind weight 0.04), causing dark/speckled grass and ~5 ΔE in woods. It is a good engine for **smooth indirect terms**, wrong for direct sun/shadows/specular.
- **Fix:** Use the weave/loom only for low-frequency terms (sky/ambient volume/AO/bounce/diffuse sky) and reconstruct with depth+normal-aware bilateral filter; keep direct sun+shadow and specular at full resolution. Never let a thin flickering blade borrow another blade's direct sun. For far crowns (>30–50 m) where the leaf normal/silhouette is sub-pixel, half-rate crown shading is acceptable if validated by ΔE.
- **Expected saving:** 25–45 ms at 3024×1800 for the indirect part alone; ~15–25 ms at 1080p; adds weave ~5–7 ms (can be merged into grade/temporal pass).
- **Quality risk:** current implementation fails mean ΔE<2 in forest; split approach target <2 with p99<5. Verify with `?aa=nic` exact diff and with temporal on while walking/turning; use `SK.PERF.noTemporal`/`SK.AA='nic'` to separate.
- **Effort / dependencies:** M–L; depends on decomposing `sk_surfaceShadowed`/`tr_leafLight` (F1/F2).
- **How to verify:** toggle `SK.LOOMGO=1` (or `SK.NOLOOM=1`) live; `SK.PROFWEAVE=1` reveals weave mark; compare `okraj/moj/dedina` screenshots at fixed `aa=nic` + `SK.STILL=1` via Python CIEDE diff; target mean ΔE<2.

### F4 — 3-D light volume sampling (`sk_world`/`sk_ambient`) costs 28–44 ms

- **Evidence:** `src/core/06b-world-light.js:34-100` (`SK.GLSL_WORLD`: `sk_net` does 3 `textureLod(uWorld)` per net; `sk_worldAsk` can blend up to 3 nets = 9 taps; `sk_world` caches only within 0.03 m; `sk_ambient` also calls `sk_openLight`→`uIrradiance`+`sk_occ`), volume built at `N=288, TALL=136, depth=864` RGBA16F (`06b-world-light.js:10,204-209`) ≈258 MiB.
  - `?perf=1,flatWorld` (returns zero `SKWorld`): moj **227.7→199.8 ms (−28.5)**, main `light` 36.5→28.3, tree `light` 107.7→96.0; dedina **214.2→170.4 ms (−43.8)**, main `light` 67.5→43.6 (−23.9), tree `light` 43.8→36.7 (−7.1). Earlier independent session: moj 228.3→199.8, dedina 229.9→190.1.
- **Status:** MEASURED, high confidence.
- **Root cause:** Each lit pixel reads up to 9 3-D texture samples (`sk_world`) plus irradiance/occlusion probes; the volume is 258 MiB and sampled with trilinear filtering across a deep 3-D texture, cache-unfriendly; `sk_world` is requested for surface and tree passes separately.
- **Fix:** Pack RGB SH into a single fetch or two fetches instead of three z-slices (e.g., RGBA16F per coefficient set or half-float two fetches; or compact RGBA8 scale like doctrine §5h); blend only the 1–2 nets that actually matter (currently all 3 are sampled whenever inside any); use nearest for far nets/skip far nets when near; compute ambient in a coarse grid at half-res with depth/normal-aware upsample (F1/F3); cache per-pixel `SKWorld` across both light terms and stages; avoid `sk_occ` repeated 1 m lookups (cache/neighbourhood). Also reduce volume size/update frequency when sun static.
- **Expected saving:** 15–30 ms at 3024×1800, 8–15 ms at 1080p; without visible loss if packing/upsample is accurate.
- **Quality risk:** SH bleeding/blockiness if coarsened too much; verify ΔE<2 across forest/village/glade and shadow/ambient probe metrics (`tools/look/light_metrics.py`, `kontrola.py`).
- **Effort / dependencies:** M; independent of F1 but stacks with it.
- **How to verify:** `?perf=1,flatWorld` upper bound; after change check `light`/`tree light` prof marks and compare `?perf=1` total; inspect source for 3→1 taps in `sk_net`.

### F5 — Shadow evaluation costs 37–39 ms (main 10–16 ms, crowns ~11–24 ms) and shadow maps redo too much; `ownSun` is off

- **Evidence:** `src/core/07-lighting.js:360-443` (`sk_shadowLooks`, `sk_lookIn`: up to 7 blocker taps + 10 PCF taps = 17 taps, doubled across cascade bands; early-break at i==4 helps; hardware compare `sampler2DArrayShadow` is already used with LINEAR/LEQUAL at `07-lighting.js:769`); `src/core/07b-evaluate.js:36-37,58-60` (`tr_deep` 3–6 raw taps, `tr_glow` 3 taps); `src/core/07-lighting.js:886-915` (`renderShadows`: 4096²×8 depth16 =256 MiB; per frame `copyDepth(still, layer[0])` + sway overlay; skyEye every 3rd frame; progressive slices `tick % 3`; `STEP=[2,4,9,28]`, `SLICES=[3,5,7,12]`).
  - `?perf=1,flatShadow`: moj **−18.8 ms**, dedina **−20.1 ms** (main `light` −9.6/−16.1, tree light −7/−5, air −1.2); adding `flatCrownShadow`: total **−38.9 / −37.1 ms**. `ownSun` default 0 (`05d-desk-prevod.js:6`) and gated on `loom.x>1` (`08-renderer.js:572`), so Ultra has no temporal sun cache at all.
  - Shadow map rendering itself: steady rest `shadows` mark 4.2 ms moj / 11.3 ms dedina; walking `noShadowMaps` saves 10–23 ms; `noSway` saves 11–16 ms at dedina/okraj; `noSkyEye` saves up to 12–20 ms (noisy); `noShadowJob` saves 3–15 ms; `grassShadow` off / `noGrassShadow` removes ~7 ms steady at dedina and 4–11 ms walking (noisy). Scene `shadowTriangles` 2.06 M moj, 3.53 M okraj, 11.54 M dedina; residual 4096² map density vs 1080p is oversized for far cascades.
- **Status:** MEASURED (ablation, prof); map texel-density/shadow caching assessment INFERRED high confidence.
- **Root cause:** No temporal sun cache on Ultra; 4096² far cascades re-rendered by progressive slices; per-frame depth copy + sway overlay + skyEye; grass casters in cascades 0–1 and skyEye (recent fix) add significant shadow-pass work; PCF taps at edges are heavy and cascade bands double the query.
- **Fix:**
  1. Enable/port `ownSun` (already written) to Ultra at full-res using half-res or tile-quantised visibility sheet with edge detection; cache settled sun visibility over `sunLong` frames, always re-evaluate edges/penumbra; this alone attacks the main-light shadow component (~10–16 ms) and can be extended to crown `tr_deep`.
  2. Match far cascade map resolution/texel density to screen: e.g., 4096 for cascade 0, 2048 for cascades 2–3 (or 3072→2048), and update far cascades on sun/camera movement only (already partly done with STEP/SLICES; make sure `slice=-1` sway overlay does not redraw grass/tall/carpet on cascade 0 every frame unless wind movement matters there — test cost/benefit, see F6).
  3. Cache static casters in shadow maps (render buildings/static terrain once; dynamic overlay only for sway foliage) and use toroidal strip updates for far cascades; drop skyEye redraw to every 4–6 frames or reduce grass casters to cascade 0/1 only; grass shadow beyond ~15 m as analytic/terrain sward shade (already `sk_grassCast` blend at 34 m) or coarse blob proxy.
  4. Reduce `tr_deep` by using 2–3 wide taps or a cached crown shadow visibility texture; early-out when fully lit/shadowed already exists in part; keep hardware compare filtering.
- **Expected saving:** 15–30 ms at 3024×1800 (11–25 ms at 1080p), with exact sun/shadow image preserved by cache where stable and re-evaluated at edges.
- **Quality risk:** shadow lag/flicker under wind/moving sun, cascades seams; verify with moving path screenshots/flicker metric (`tools/look/hyb.py`, `pohyb.py`, `trasa.py`) and ΔE<2 on static; ensure `grassShadow` visual improvement retained.
- **Effort / dependencies:** M–L; `ownSun` exists, needs port to full-res + tree pass.
- **How to verify:** `?perf=1,flatShadow` and `?perf=1,flatShadow,flatCrownShadow` upper bounds; `?perf=1,noShadowMaps/noSway/noSkyEye/noShadowJob/noGrassShadow` components; `SK.flag('grassShadow',false)`; `SK.LOOMGO=1` + set `ownSun` value 1 (or `?desk=1&set=ownSun:1`); measure `shadows` mark and walking `noShadowMaps` delta.

### F6 — Corner-shade / AO pass: 4–7 ms steady rest, **20–30 ms while walking**; temporal AO switcher is off

- **Evidence:** `src/core/09-post.js:47-180` (`fsAO`: default `NEAR_=5, WAYS_=4, SUNLOOKS_=12, UPWAYS_=4, UPSTEPS_=6` at lines 61-65, nested loops up to 5+5 near, 4×6 =24 way steps, 4×6 =24 up steps, 12 sun looks, plus `ray_` 8 steps reading 3-D nets); `09-post.js:763` (`reuseAO` only when stationary and every 2nd tick); `ownCorner` default 0 (`05d-desk-prevod.js:5`).
  - At rest `corner shade` 3.4–7.2 ms; `?perf=1,noAO` saves 7–10 ms steady, but walking: `noAO` **okraj 258.9→233.0 ms (−25.9), dedina 245.2→215.8 (−29.4), moj 249.1→218.8 (−30.3)** (includes downstream AO texture dependence in lighting).
  - `ownCorner=1` (existing `OWN_TIME` path, warmed): walking saves **15.5 ms okraj, 8.1 ms dedina**; static bench 206.2→204.7 okraj, 209.5→199.5 dedina; static single-frame ΔE mean 1.32/1.02, p95 4.9/4.8, >2 ~12 %, >5 ~5 %.
- **Status:** MEASURED, high confidence.
- **Root cause:** AO is computed on half-res (`aoA/aoB` w>>1,h>>1) but with ~100 depth/volume probes per pixel and recomputed every frame while moving; temporal accumulation/reprojection path exists but is default-off and only used at rest every 2nd frame.
- **Fix:** Turn on `ownCorner` (with longer warm-up and edge handling, validate moving artifacts); further reduce ray counts at distance/screen edges; move AO to quarter-res for far pixels or reuse reprojected history with normal/depth rejection; avoid reading AO map from far tree crowns if contribution small (F2); consider monocular depth-based AO only for near/mid.
- **Expected saving:** 8–25 ms while walking (2–10 ms steady); immediate quality verified at mean ΔE ~1.
- **Quality risk:** AO noise/temporal ghosting on moving leaves; mean ΔE ~1–1.3 is within target but p95 ~5 -> inspect edges and moving motion; verify with `tools/look/vykon.py` and `?perf=1,noAO` image diff.
- **Effort / dependencies:** S (switch + warmup/validation), M for further downsample; independent.
- **How to verify:** set `SK.LIGHT.values[SK.LIGHT.names.indexOf('ownCorner')]=1` (or `?desk=1&set=ownCorner:1`), warm 4 frames, compare; `?perf=1,noAO` upper bound; walking script from §2.

### F7 — Terrain ground plate shader: 14–22 ms, 2164-line fragment shader; synthesis/repaint also stalls walking

- **Evidence:** `src/scene/20-terrain.js:682-1120` (`FS_LIT`: 2164 GLSL lines, 93 static texture taps, 36 loops, 220 ifs; translated Metal fragment source 6529 lines / 288 KB; procedural sheets `uSheetA/B` sampled up to 6 taps at `20-terrain.js:794`, standing-sward ray-march up to `PROFILE.ray=9` taps at 802-810; `scanAt` layers). `prof` terrain mark 13.9–21.4 ms at 3024×1800 (6.4–12.1 ms at 1080p); `noTerrainVisible` saves ~21 ms at moj and similar at dedina (also removes its main-light share).
  - Ground sheet painting: `20-terrain.js:10` `SIDE=2048, SHEETS=10, BUDGET=190000` points/frame; `20-terrain.js:1092-1115` `follow`: if `lost>4` paints up to 4e6 points in one frame; on first view/force `all=true` paints all 10 sheets; `21a-relief.js:165-190` repaints entire 1536² relief window whenever camera moves 4 m.
- **Status:** MEASURED cost; shader tap/loop counts MEASURED from registry; walking repaint spikes INFERRED/partly MEASURED (spikes in walk max 260–465 ms).
- **Root cause:** Enormous monolithic procedural material shader with many dynamic branches (empty `.d`/`?` branches etc.) and per-pixel ray marches/texture layer scans; separate ground-paint brush has same complexity. Walking triggers periodic large repaints (relief every 4 m full 2.36 M px window; ground sheet budget 190 k px/frame continuously; first/lost>4 up to 4M points).
- **Fix:** Split terrain FS into near/mid/far variants via distance `#define` (far branch drops `ray=9` sward walk, fine relief, mast cones, close clods, small stones; keep same mean colour), reduce `uSheetA/B` taps based on pixel footprint, bake far sheet color+normal into a 2D atlas updated only after paint changes (or sample lower mip); replace `scanAt` dynamic branching with prefiltered LUT/mip pyramid; for ground sheets increase finest sheet grid cell size / paint in worker? Move painting to GPU at low res? At minimum cap `lost>4` spike (amortize 4e6 across frames, or allow temporary low-res sheet), reduce relief window update to when moved >8 m or rebuild only new strips rather than full 1536², and cache sun-derived bands rather than full repaint.
- **Expected saving:** terrain draw 5–10 ms at 3024×1800 (3–5 ms at 1080p), plus removing 260–465 ms walking hitches; quality preserve via far ΔE<2 check.
- **Quality risk:** far sward/mast/roots visible pop if cut too early; verify ΔE<2 across `dialka/okraj/dedina` and screenshots; check Normals/roughness not just color.
- **Effort / dependencies:** M–L; independent.
- **How to verify:** `prof` mark `terrain`; hide custom via `__sk.engine.customs.find(c=>c.name==='terrain').visible=false` vs true; shader registry (`?perf=1,registry`) returns `fsLines/taps/loops/ifs`; walking max spikes via scripted walk; capture screenshot diffs with new variants.

### F8 — Models (village houses) cost 13–18 ms; gigantic shared standard shader, 29 M overdraw fragments, per-frame buffer upload, `getParameter` in shadow path

- **Evidence:** `src/core/08-renderer.js:70-330` (`FS` standard: 1881 lines, 66 static taps, 23 loops, 190 ifs; translated Metal 4996 lines / 216 KB); used by `src/scene/28-models.js:80-106` (`engine.programs.litInst/litSolid`), with `flush()` doing `gl.bufferData(..., STREAM_DRAW)` every frame (`28-models.js:72`), `drawShadow` calls `gl.getParameter` (`28-models.js:105`). At `dedina`: `models` prof 13.1–17.9 ms, 3.99 M triangles, overdraw additive pass **29.1 M fragments, 36.5 % coverage, 14.6 avg fragments/covered px, max 95**; `noModelsVisible` saves ~7–12 ms in early runs (noisy later due heat).
- **Status:** MEASURED cost/overdraw/shader stats; getParameter per shadow-draw INFERRED hot during updates.
- **Root cause:** One mega-shader implements strawCoat (7-tap loop), splitWood, plaster flakes, daub stones 3×3 search, lichen 2×3×3, etc., with runtime branches for every material layer; all models draw solid+cutout through same two programs; many overlapping triangles (roofs/walls) and high overdraw; per-frame instance buffer upload; repeated GL state query in shadow draw.
- **Fix:** Split standard FS into a small set of `#define`-specialised programs by material class (timber/stone/thatch-daub/foliage) or two passes (simple plaster/wood vs procedural roofs) — select per model/submesh; reduce procedural layers by screen-space LOD (use mip/mean when pixel footprint large; many procedures already fade but code/branches remain); split solid/cutout already exists; decimate model LODs earlier (use coarser levels at smaller screen size, cull small props earlier); keep instance buffers persistent with `bufferSubData`/region updates; fix `getParameter` by tracking state or binding a known depth-only FBO.
- **Expected saving:** 6–12 ms at dedina 3024×1800 (3–6 ms at 1080p), plus vertex/overdraw reduction globally.
- **Quality risk:** material look changes if variants wrong; verify per-material ΔE<2 and shadows/cutouts; check `tools/look/realism` and `kontrola`.
- **Effort / dependencies:** M (shader split) + S (buffer/getParameter); independent.
- **How to verify:** prof `models` mark at `dedina`; `__sk.cost`/visible toggle; `?perf=1,overdraw` with only `models` visible; count `fsLines/taps/ifs` via `?perf=1,registry`; pocitadlo upload KB in dedina frame.

### F9 — Tree geometry plates: 16–32 ms and extreme foliage overdraw (55 M fragments at okraj, cards 22–27 fragments per covered pixel)

- **Evidence:** `25b-trees.js:201-366` (FS_LEAF/FS_BARK/FS_CARD), `25b-trees.js:804-852` (`trees` custom; bark / leaves / pictures passes; `scratch` hand writes rows and `gl.bufferData(STREAM_DRAW)` every frame at lines 756-762); prof moj bark 10.3 + leaves 14.1 + pictures 7.3 = **31.7 ms**; dedina 2.5+5.7+8.1=16.2 ms; 1080p moj 5.1+7.8+4.8=17.7 ms.
  - Additive overdraw (`?perf=1,overdraw`): `okraj` trees total **55.4 M fragments** (28.7 M covered px, avg 19.3/covered px, max 221; 10.2 fragments per full-screen pixel), bark+leaves 28.1 M (avg 10.5, max 109), pictures 27.3 M (avg 22.6, max 213); `dedina` trees 27.2 M (avg 21.3, max 152), pictures 22.9 M (avg 26.6, max 146). Shader stats: trees-leaves 802 translated Metal lines/21 samples, trees-bark 1743 lines/32 samples, trees-far 1234/28, trees-distant 1194/28.
- **Status:** MEASURED.
- **Root cause:** Many layers of alpha-tested cards/twigs per pixel; discard prevents hidden-surface removal on Apple tile GPUs; far tree pictures are rendered as overlapping quads and ray-marched in `FS_CARD` + `look()` (`~19–27 fragments/px`); bark/leaves shaders are heavy procedural (bark `bs_skin` + multi-tap `textureGrad` + `uTreeC/S` samples). Sub-pixel triangles (thousands of tiny twigs/needles per crown) cause quad overshading (2×2 fabric shading per covered point); triangle counts 1.9–2.5 M leaf tris.
- **Fix:** Particle-trimmed card geometry (tighter silhouettes around alpha, fewer transparent pixels), fewer/larger cards at distance with matched alpha coverage (avoid more, wider cards changing silhouette), reduce picture layers / avoid overlapping cards via depth prepass or sorted/cutout opaque cards? On tile GPUs: depth prepass with alpha test still discards and kills HSR; instead reduce layers/overdraw and use `gl.SAMPLE_ALPHA_TO_COVERAGE` only if MSAA (currently samples=1; doctrine prefers 4x MSAA but cost); for far trees, bake lighting/impostor depth and render single front-most shell or atlas sprites with early depth test, reduce `look()` steps; split tree passes by LOD and view distance; skip bark micro-skin at >a few m; replace leaf shader procedural vein net (tr_net loops) with LUT/mip; cache tree instance buffer (only reorder/upload when camera moves >threshold).
- **Expected saving:** 10–20 ms at 3024×1800 (5–11 ms at 1080p); plus shadow pass triangles.
- **Quality risk:** silhouette thinning/popping, loss of bark/leaf detail close-up; verify ΔE<2 on golden views + close-up `zblizka`, `stena`, `les` and temporal walking stability; measure sharpness/coverage.
- **Effort / dependencies:** M–L; independent; interacts with F2 (tree light pixels) and F5 (shadow casters).
- **How to verify:** prof marks `tree bark/leaves/pictures`; `SK.OFF={mesh:true}`/`{card:true}` and custom visible toggle; overdraw mode per subset (`trees`, `trees` with `SK.OFF={card:true,...}`/`{mesh:true}`); triangle counts per mark; screenshot diffs.

### F10 — Groundcover & plants: 5–9 ms GPU + huge clipped-triangle waste; CPU `gather`/`sunGather` and procedural cell building dominate walking CPU/allocations

- **Evidence:**
  - GPU: `26-groundcover.js:536-612` (`gather` + `bake` of RGBA32UI blade sheets every other frame per field, **all fields twice per frame when `frame.swing`** via `08-renderer.js:688,758` and `26-groundcover.js:699`; sheets sizes rows 64/360/120/160; `bufferData` per draw at line 607/630; `sways:true` draws grass/tall into cascade 0 every frame and skyEye every 3rd frame `07-lighting.js:909-913`). Prof `grass` 7.6–9.1 ms dedina, 2.1–4.4 moj; `plants` 5.8–9.8 ms; 27d-fern / 27a-scans small.
  - Grass triangle counts: 2.1–2.3 M okraj; **5.25 M dedina** (`prof` tri) while additive overdraw `grass` at dedina covers only **113 px** (0.002 % screen; sum 123 fragments!) — almost all submitted triangles are clipped/dropped in the VS; at okraj grass covers 11.8 % with 3.0 avg fragments/covered px, max 69. `plants` okraj covers 11 % with 2.78 avg/max 31; dedina 7.7 % avg 3.0/max 33.
  - CPU (10 s scripted walk, `rest=0`, 295 frames): `loop` 15.9 ms/frame active; `paint` 13.3 ms/frame; `cellAt` 1751 ms, `buildCell` 1600 ms, plants `gather` 1523 ms inclusive (453 ms self), `beforehand` 848 ms, scans `layCell` 593 ms, scans `gather` 629 ms, `farWood` 1882 ms inclusive, `wooded/forest/fbm/noise2/riverDist` allocations. Allocation sampling: **2.96 GB allocated in 10 s = ~10 MB/frame**; top sites plants `buildCell`/`lifeAt`/`woodPlace` (`27-plants.js:1013`, `farWood`→`forest` returns new `{k,kind,grove}` each call at `02-layout.js:609,629`, allocating hundreds of MB), scans `layCell` (`27a-scans.js:79`), plants `gather`/`sunGather` (`27-plants.js:1381,1436`, `bufferData` at 1428/1457). GC trace: 97 MinorGC (82 ms total, avg 0.84 ms), 1 MajorGC 84 ms in 10 s.
  - `pocitadlo`: 13–25 uploads/frame, 0.38–1.62 MB/frame (dedina highest), 67–75 FBO binds, ~3k state changes, ~6.5k uniforms/frame.
- **Status:** MEASURED (GPU prof, tri counts, overdraw, CPU profile/allocation/GC); clipped-triangle cause INFERRED medium-high; terrain geometry 5.25 M vs 113 px observation needs verification with a targeted counter (`standing()`/`tally`).
- **Root cause:** (a) Grass fields are baked on GPU every frame/alternating frames including a second `sunSheet` bake with wind ("live wind in shadows") and double work on swing; (b) far/close cell granularity 3 m and CPU sieve only tests blades at positions, not whether cell is below/behind view or occluded, so huge triangle counts are sent and dropped in VS (4 `texelFetch` per vertex from RGBA32UI sheet); (c) plants/scans/fern build cells lazily on main thread while walking, calling expensive `land.forest`/`farWood`/`lifeAt`/`woodPlace` and allocating objects, then copy instance arrays and `bufferData` every frame in both eye and sun gathers.
- **Fix:**
  1. CPU: memoize `land.forest`/`farWood` into precomputed grid (e.g., 1–2 m `Uint8` k/kind/grove arrays over the map) or return reusable typed struct (no `{}` allocation); batch/build plant/scans cells in workers (already workers exist for ground/trees); avoid synchronous `cellAt` when `f.d<=14` or budget exceeded — prefetch rings with larger budget/worker; preallocate/update instance buffers persistently with subranges; merge eye+sun gather loops where possible; throttle `beforehand` while stationary; avoid re-uploading unchanged lists.
  2. Groundcover: skip `sunSheet` bake unless sun/grass shadow actually needs update (wind can be applied in vertex shader at read time using `uTime`, avoiding per-frame sheet re-bake!) — bake static blade geometry once per cell, animate wind in `grow` VS; use smaller cells near camera or CPU screen-space bounds test on cell footprint (drop cells below screen); reduce `SHARES`/kmax or LOD thresholds; ensure `swing` doesn't call `ahead_()` twice per frame; cache cell lists while view direction moves < threshold instead of rebuilding every frame; reduce `sunSheet` row count / cascade casters.
  3. Fix `26-groundcover.js` double prepare on swing: compute next-frame data once at end of frame, not again before render on `frame.swing` if available; reuse prepared lists if camera delta small.
- **Expected saving:** 4–10 ms GPU at 3024×1800 (2–5 ms at 1080p) + CPU walking 8–15 ms/frame + remove 10 MB/frame allocation/GC spikes and 260–465 ms hitches.
- **Quality risk:** wind shadows lag/shimmer if baked static; blade density/coverage at distance; verify screenshots ΔE<2 and grass shadow test (`grassShadow` flag / visual walking), check no popping in `kvílenie` path.
- **Effort / dependencies:** M–L; plants/scans/gather CPU independent; groundcover wind-in-VS depends on sheet format refactor.
- **How to verify:** prof `grass`/`plants`, `SK.PERF.no_grass/no_tallgrass/no_fartufts/no_carpet/noGrassPrep/noGrassSun/noGrassShadow` (our hooks in `26-groundcover.js`); `SK.COVER.grass.tally` / `.standing()` counters; overdraw `?perf=1,overdraw` with `grass`/`plants` subsets; CPU trace `tools/perf/trace.mjs` (allocation/GC/profile); walking `max` frame times.

### F11 — Post chain 16–19 ms steady (air 5.4–6.3 ms fixed, corner 3–7, temporal+present 4–5, grade 2–3, bloom 1, tone 0.2–1.6) plus full-res copies/FBO switches

- **Evidence:** `src/core/09-post.js:763-862` (`post.run`), `09-post.js:628-646` (`FS_PRESENT` 5-tap sharpening), `09-post.js:426-628` (`FS_TEMPORAL`: 9 `texelFetch` now + 9 depth + past 5-tap + FXAA branch on move; `SK.HRANY!==0` runs FXAA full-res on move), `09-post.js:812` mipmap generation 64×64 every frame, `08-renderer.js:740` full color+depth blit to copy for water/transparent (≈130 MB round-trip at 3024×1800), bloom 6 down + 5 up passes. Air: `09a-air.js:11` dims `[208,117,64]` RGBA16F (W*H*D=1.56M voxels ×3 volumes), `FS_FILL` 8-row loops with occlusion/shadow/sky/world probes, `uKeep` reuses 3 of 4 slices per frame (`uShare=3`), rendered every frame even in clear daylight (`09-post.js:786`); prof air 5.4–6.3 ms independent of screen resolution (6.1 ms at 1080p).
  - Post total at 3024×1800: **16.3–18.1 ms**; at 1080p ~13.4 ms (air 6.1 + corner 2.0 + temporal 2.7 + grade 0.8 + bloom/exposure/tone ~1.6 + show 0.3). `SK.PERF.noTemporal` walking saves 10–16 ms (includes FXAA); `noTone`/`noBloom` etc 1–4 ms (noisy).
- **Status:** MEASURED pass costs; bandwidth/FBO switch assessment INFERRED (65–75 `bindFramebuffer`/frame from pocitadlo).
- **Root cause:** Many serial full-screen passes/rendertargets without merging/invalidation; air volume runs every frame at fixed 3-D size even in clear air; temporal pass always reads 9 now + 9 depth + past with 5-tap resample; present separate pass; move adds FXAA full-res; per-frame mipmap; full-res color+depth copy for water; grade huge film math per pixel; corner AO heavy (F6).
- **Fix:**
  1. Air: adapt volume size/update rate to weather/daylight (skip/quarter-res/cheaper fill in clear air; lower Ultra to e.g. 160×90×48 or 128×72×40 — Medium already uses 128×72×40; stale slices reuse `uShare=7`); reduce fill taps (skip `sk_leaves`/`sk_pinholes` where no wood; reuse world probes); target ≤2 ms.
  2. Merge post: present sharpening into temporal or grade output? (present is required for DPR sharpening; can merge grading+present if sampling scene; maybe keep present but skip separate SMAA/FXAA on Ultra or use temporal-only shape); merge bloom threshold into first down; reduce bloom levels to 5; disable per-frame `generateMipmap` (compute 6×6 exposure via single pass or shader reduction); invalidate unused depth/color attachments after passes (`gl.invalidateFramebuffer`) to avoid tile stores; avoid full `blit` color+depth copy when water not in view or only copy needed attachments; use `copyTexSubImage`? no—prefer water sampling resolve color directly if feedback avoided; merge tone passes (4 passes at 1/8 res are cheap; could stay); reduce temporal to fewer bandwidth reads using RGBA16F storage? currently trail RGB10_A2 4B; okay.
  3. Grade: keep exact math but consider precomputing white balance matrix/room constants already cached; code fine.
- **Expected saving:** 5–9 ms at 3024×1800 (4–6 ms at 1080p), mainly air (~3–4 ms) + temporal/FXAA/present merge (~2–3 ms) + copy/mipmap (~1 ms). Critical for 60 FPS since fixed air is 37 % of a 16.6 ms budget.
- **Quality risk:** air low-res/update lag changes haze/mist look; verify ΔE<2 and beam/shaft screenshots (`cistinka`, `dialka`, `moj`, `husty`), run `tools/look/onoff.py` air/beams checks; temporal merge must not blur (sharpness metric).
- **Effort / dependencies:** S–M; `SK.noAir`, `SK.AIR2`, our `noBloom/noTone/noGrade/noTemporal/noPresent/noAO` hooks verify each item.
- **How to verify:** prof marks `corner shade/air/bloom/exposure/evening out/grade/edges in time/show`; `SK.noAir=1`; our `?perf=1` toggles; `pocitadlo` framebuffer binds/uploads; bandwidth calc in §2.

### F12 — Near light volume updates cost 4–11 ms while moving/refining (0 at steady rest)

- **Evidence:** `src/core/07c-near-light.js:63-120`, `DIRS=40`, 18 march steps (`FS_GATHER` lines 50-61), 12 yields per turn (`A=2, B=12`, lines 96-105); `step()` starts whole turn on jump/cut and then two refinement passes (`again=2→1→0`) at `07c-near-light.js:112-118`. `prof` near light: 0 after 45 settle frames; 4.3–10.7 ms during refinement after view; at 1080p/dedina/dialka 10.7–11.0 ms; walking `SK.NONEAR=1` dedina **245.2→221.5 (−23.7 ms)**, okraj/moj ~0 in that session (noisy; near window size 45 m).
- **Status:** MEASURED.
- **Root cause:** Full volume recomputed in chunks after any camera move >3 m/cut (`off>3` / `moved` triggers `again` loops) with expensive 40×18 gather shader; near volume feeds AO `ray_` (3-D taps) and volume ambient.
- **Fix:** Reduce gather directions/steps for near volume or reuse wide net for far shells; update only shell layers affected by camera motion (toroidal/local dirty region) instead of whole 45 m volume over 15 frames; stop doing 3 full refinements after cut (`again=2`); skip near rebuild for small moves/sun changes; lower precision/format (RGBA16F source; reach R8) or static cache per cell; make AO `ray_` fall back to wide net when near volume stale.
- **Expected saving:** 5–15 ms while walking (up to 24 ms in village); 0 quality change if volume stays identical at rest.
- **Quality risk:** local GI shift / glow if stale; ΔE<2 check at walking path and rest views.
- **Effort / dependencies:** M; independent.
- **How to verify:** `SK.NONEAR=1` walking delta; instrument `nearLight.step` or use `SK.STEPLOG` `near*` arrays; prof mark `near light` during first 30 frames after `__sk.view`.

### F13 — Resolution / Retina and memory environment

- **Evidence:** §0/§2 tables; `00z-profile.js:10` Ultra map 4096/air 208×117×64/ray9/taps6; `engine.size`/canvas; `?mem=1` ledger output; performance.memory during trace 1.06 GB; `pocitadlo` VRAM 6.23 GB; swap 2.8–3.2 GB.
- **Status:** MEASURED (sizes, bank times), INFERRED (swap contribution not isolated; we did not have a clean 16 GB machine to compare).
- **Root cause / implication:** The reported “1080p Ultra 5 FPS” is explained by 3024×1800 (5.44 Mpx) at 215–245 ms or 3840×2160 (8.29 Mpx) at 296–329 ms, not a 1920×1080 buffer (110–117 ms). Memory pressure from 7.2 GB VRAM + 1.06 GB JS heap + browser/agents + swap makes GPU overcommit/page migration likely and adds noise.
- **Fix (quick/environment):** Close GPU-heavy apps / other browsers before measuring; cap DevTools; for native Retina, dynamic resolution only via sharp spatial upscaler (doctrine allows FSR1 EASU+RCAS, no TAAU) or reduce internal target while preserving sharpness; reduce VRAM: compress/downscale tree atlases (2.27 GB!) e.g. lower layers/BC3/ATC, pack material atlases (1.05 GB), compress terrain ground sheets or reduce SHEETS/layers, shadow maps 2048 for far cascades; eliminate per-frame allocations (F10) to cut JS heap/GC.
- **Expected saving:** VRAM from ~7.2 GB to <3 GB (stability/less swap); resolution scaling is not a substitute for fixing lighting (linear 30–39 ms/Mpx + 32–50 ms fixed).
- **How to verify:** `?mem=1` ledger, `performance.memory`, `sysctl vm.swapusage`, viewport/DPR read of `gl.drawingBufferWidth/Height`; repeat at 1512×900@2, 1920×1080@1, 1920×1080@2.

### F14 — CPU frame overhead / draw calls / states / uniforms (baseline ~9.8 ms/frame rest, 16 ms/frame walking)

- **Evidence:** `?perf=1,noPresent` bench **9.8 ms/frame** at rest = pure JS/GL submission; pocitadlo table (≈1k draws, 3k state calls, 6.5k uniform calls, 17–24 uploads, 65–75 FBO binds/frame); walk trace: `loop` 15.9 ms/frame active, `engine.steps`/`paint` generator overhead 0.8 ms/frame; `uniform*` calls 38+34+32 ms/10s; `set()` called per uniform; no UBOs used; `28-models.js` `bufferData` + `getParameter`; `27-plants.js`/`27a-scans.js` gathers + bufferData; `26-groundcover.js` per-draw cell bufferData; `25b-trees.js` per-frame scratch bufferData.
- **Status:** MEASURED counts; allocation attribution MEASURED; UBO/state cache fixes INFERRED standard.
- **Root cause:** No state cache; thousands of individual uniform calls per frame; many small dynamic buffer uploads; per-frame sort/gather; lots of draw calls (grass fields × LOD buckets, shadow slices, models, tree buckets) that matter more once GPU gets under 30 ms.
- **Fix:** UBO for common frame/lighting constants (std140; doctrine requires), cache redundant GL state/texture binds/program binds (sort draws by program/texture/framebuffer), preallocate/persist instance buffers; reduce draw calls via merged cell batches / multi-draw where available; avoid re-upload of unchanged lists; move `bufferData` to `bufferSubData`.
- **Expected saving:** 4–8 ms CPU/frame, more critical at 60 FPS (16.6 ms budget); reduces driver overhead and spikes.
- **Quality risk:** none if state cache correct; verify screenshots identical and unit-test state wrapper.
- **Effort / dependencies:** M; independent, but F10/F8 reductions help.
- **How to verify:** `?perf=1,noPresent` bench; pocitadlo counts before/after; Chrome CPU profile (`tools/perf/trace.mjs`).

### F15 — Low-return findings verified and rejected/deferred (honesty)

- **`NO_CROWNS` on main plate-light:** `?perf=1,noCrownsMain`: bench moj 228.3→222.0 (−2.8 %, within noise; prof light 36.5→36.8 unchanged), dedina 214.2→208.9 (−2.5 %, prof light 67.5→67.0). Compiler/driver already avoids most crown cost in main pass; not a meaningful win by itself.
- **Sky draw:** prof 0.7–1.4 ms; `noSky` saves ~0–1 ms steady; mountains 0.2–0.8 ms. Not worth breaking look.
- **Near light at true rest:** 0 ms after settle (45 frames); only matters during movement (F12).
- **Shadows at steady forest rest:** 4.2 ms; village rest 11.3 ms due to sway overlay/skyEye (F5), not cascades alone.
- **`breathe()` land.forest calls:** `99-main.js:137` runs 24 `land.forest` calls per frame; direct timing of 24 calls at okraj = **0.1–0.2 ms** (cheap, allocates tiny objects); the large `wooded/farWood` CPU/alloc times in the trace belong to plant/scan cell builders, not `breathe`. Still worth caching/throttling to remove allocations but not a top ms item.
- **Safari:** unmeasured (see §0).

---

## 4. Three groups of fixes

### A. Quick wins (hours, no visible quality change)

1. **F6: enable `ownCorner` temporal AO** (already implemented, default 0 in `05d-desk-prevod.js:5`; benchmark warmed: −8 to −15.5 ms walking; mean ΔE 1.0–1.3; validate moving artifacts, warm 4 frames, keep `atrous` filter). Also add edge/residual test; keep fallback for cut.
2. **F10/F14 CPU quick fixes:** replace per-call `{k,kind,grove}` allocations and recomputation in `02-layout.js` `forest`/`farWood` with a precomputed grid/lookup (or cached typed results); hoist `wooded` grid for `lifeAt`/placement; avoid re-running `sunGather` when VP unchanged (already partly); remove `gl.getParameter` in `28-models.js:105`; remove per-frame `generateMipmap` at `09-post.js:812`; use `bufferSubData`/persistent buffers; cap/amortize ground sheet `lost>4` 4 M point spike (`20-terrain.js:1095`) and relief full repaint (`21a-relief.js:165` status+repaint only moved strips).
3. **F11 post quick cuts:** reduce air volume to Medium-like 160×90×48 or 128×72×40 for Ultra, skip air in clear conditions, increase `uShare` decay, match `00z-profile.js`; merge/skip FXAA on Ultra moving if temporal+hardware AA suffice; avoid full color+depth `blit` when no transparent visible or copy only necessary; `invalidateFramebuffer` after passes; make bloom 5 levels.
4. **F5 shadow quick cuts:** measure and, if quality holds, reduce per-frame `slice=-1` sway overlay/skyEye cadence (skyEye every 4–6 frames, cascade 0 sway only when wind > threshold), skip grass casters beyond cascade 1 or use cheaper proxy; lower `PROFILE.map` for Ultra? Not identical quality; instead use 4096 only cascade 0, 2048 for far cascades (tiny visual difference, check ΔE). Add full-res `ownSun` port (already written; gate/quality-test) — effectively a quick win with moderate plumbing.
5. **F8 models quick:** cache GL draw-buffer state; reduce model LOD switch distances (`28-models.js` reach) and small-prop cutoff; convert `flush` bufferData to subData; use `models` animated? none. Remove `getParameter`.
6. **F9 tree quick:** cache tree instance buffer upload when camera/selection unchanged, reduce `look()` steps at far trees, skip bark micro-skin/leaf vein net for distance with existing LOD thresholds; test coverage-preserving particle trimming. Zero look change if only distance thresholds verified.

### B. Structural changes (days, large gains)

1. **F1/F3 lighting architecture:** split direct (full-res: sun, shadows, specular) from indirect/low-frequency (half/quarter-res: sky irradiance, 3-D volume ambient/bounce, AO, far fog) with depth+normal-aware bilateral upsample; specialized `#define` programs per material/kind; merge weave into grade/temporal; preserve sharpness (no global TAA blur; use `?aa=nic` + ΔE/sharpness gate).
2. **F2 crown lighting rewrite:** distance/kind variants, crown sun/shadow caching at full-res, remove redundant sk_world/sk_ambient, simplify tr_leafLight/tr_crownFar; bark separate cheap pass.
3. **F4 3-D light volume compression + sampling:** reduce 9 taps to ≤3 (pack SH/format, blend 1–2 nets, skip far nets when near), reduce dimensions/update rate; optionally bake a coarse ambient field into 2D/LUT for surfaces.
4. **F5 shadow architecture:** full-res sun visibility cache (tile-stamped, edges each frame), static caster caching + dynamic overlay, toroidal/strip far cascades, 2048 far maps, blocker search selective, PCF taps distance-adaptive; keep grass shadow proxy beyond few metres.
5. **F7 terrain shader specialization + precomputation:** near/mid/far FS variants, mip/prefiltered lookups, remove per-pixel scan branches, far baked color/normal atlas; ground/relief updates incremental/worker.
6. **F8/F9 material/tree overdraw + LOD:** per-material variants for models; particle trimming/card reduction for leaves/tree cards; subpixel triangle LOD crushing (fewer wider blades/leaves at equal coverage); draw-call/state batching/UBOs.
7. **F10 vegetation CPU/GPU pipeline:** static blade bake + wind in vertex shader (no per-frame sheet re-bake), CPU view/occlusion culling of cells/subcells, worker-built plant/scan cells, persistent instance buffers, gather throttling; remove double `ahead_()` on swing.

### C. Moonshots (rethink, toward 60 FPS 1080p Ultra and native Retina)

1. **Visibility/ID buffer (WebGL2-friendly):** render triangle/instance IDs into RGBA32UI/float target with early-Z (alpha-test prepass or conservative), resolve material/lighting once per pixel from ID + data texture (or two-pass plates as today) to eliminate foliage overdraw and per-fragment material branching; in WebGL2 no compute/SSBO, so resolve via fragment shader with vertex data textures; evaluate cost/benefit (plates already deferred lighting once, but plate-writing overdraw is 12–19×/px on foliage).
2. **Decoupled shading rates with edge-aware reconstruction:** quarter-rate diffuse/indirect + full-rate direct/specular, stochastic per-pixel rotation without TAA blur? Use spatial checkerboard + per-material stability; or stencil-masked variable shading (doctrine §5e). Must pass sharpness & ΔE<2 tests.
3. **Fully baked/precomputed static world lighting + dynamic overlay:** for static sun/time slices, bake SH/ambient/visibility per cell/probe and sample with 1 texture fetch; dynamic wind/sun handled by small overlay/cached sheets. Since scene is static historical village, 90 % of lighting is static per sun hour; download/IndexedDB cache (doctrine §5i). Could collapse `sk_world`, shadow taps and crown probes to lookups.
4. **Impostor/point-cloud far forest with baked lighting and per-tree visibility; GPU culling via transform feedback + async occlusion queries (doctrine §4);** reduce millions of tiny triangles and draw calls; native Retina 60fps uses temp-independent sharp spatial upscale only if internal res reduced, otherwise decoupled shading needed.
5. **Dedicated sky/atmosphere LUT + fog/froxel precompute:** update only when sun moves (sky/air/crest already partly amortized but air fill runs every frame; make fully temporal/stale-slice reuse; air volume static for fixed sun hour).
6. **CPU/worker architecture:** OffscreenCanvas WebGL2 in worker? Doctrine §5j; move all procedural plant/scans/fern cell generation to workers with SharedArrayBuffer/typed arrays; use WASM SIMD for placement; eliminate GC.

---

## 5. Path to target

All numbers below are for Ultra at 1512×900@2 (3024×1800) unless noted; true 1080p is 2.63× fewer pixels.

**Current:** 208–245 ms (4–5 FPS) at 3024×1800; 110–117 ms (8.6–9 FPS) at true 1080p; 296–329 ms (3 FPS) at 1080p Retina 3840×2160.

**20–30 FPS target (33–50 ms/frame at 1080p; ~105–160 ms at 3024×1800 equivalent):**
- Combine F6 (walking AO), F5 sun visibility cache + shadow map/caster trimming, F14/F10 CPU/allocation fixes, F11 air/post trims, F8/F7/F9 shader/LOD/overdraw reductions, and F1/F2/F3/F4 lighting decoupling + specialized crown/volume.
- Measured upper bounds: flatLight saves 120–137 ms at 3024×1800 (translating to ~52 ms at 1080p); flatShadow+CrownShadow ~37–39 ms (~15 ms at 1080p); flatWorld 28–44 ms (~11–17 ms at 1080p); ownCorner 8–15 ms walking; air ~3–4 ms; terrain/models/tree geometry ~20–35 ms at 3024 (~8–13 ms at 1080p); CPU cell/gather ~8–15 ms/frame and hitches.
- A realistic implementation (indirect half-res with bilateral upsample preserving direct terms, crown variants + sun cache, volume tap reduction, material/tree LOD/overdraw, air/post merge, CPU fixes) should bring 1080p Ultra to **~30–50 ms (20–33 FPS)** and 3024×1800 to roughly **90–140 ms (7–11 FPS)**; the 3–6× minimum target is credible with full structural set, while 60 FPS needs moonshots.
- **Medium profile:** already caps `px` via `steps` (0.9–3.4 M px), `veg 0.42`, `far 0.58`, `map 2048`, `fog 8`, `every 2`, air 128×72×40, near 2.2, ray 6, taps 4 (`00z-profile.js:11`); the same F1–F11 fixes (especially lighting evaluation, CPU cell building/GC, air fixed cost) should push Medium comfortably to 60 FPS on M1 Pro at 1080p; verify with `?profil=medium` (project README reports Medium ~34 ms / mobile ~21 ms before these fixes).

**60 FPS target (16.6 ms/frame at 1080p true, 2.07 M px; ~44 ms at 3024×1800):**
- Current 1080p budget breakdown (moj): lighting 58 ms (tree 44 + main 14), tree plates 18, terrain 6.4, plants 6.3, grass 1.9, shadows 3.4, post 13.5 (incl air 6.1 fixed), rest 5–8 → 110–117 ms. To reach 16.6 ms requires ~7× reduction.
- Required (all of): decoupled shading (indirect at half/quarter res; direct full-res cached), lighting per-pixel evaluation ≤ ~5–7 ms, tree plates ≤ ~4–5 ms (less overdraw/LOD/impostors), terrain ≤2–3 ms, plants/grass ≤2–3 ms, shadows ≤2–3 ms cached, post+air ≤3–4 ms (air 1–1.5 ms), CPU ≤4 ms with no GC/allocation hitches. This is only plausible with moonshots C1/C2/C3 (visibility/ID or baked lighting fields/probe lookup, decoupled rates, shadow/sky/fog precompute/caching) plus LOD/overdraw work; incremental shader micro-optimisations alone will land around 25–35 ms at 1080p, not 16.6.
- At **native Retina 3024×1800** (2.63× 1080p pixels) 60 FPS needs ~2.6× more efficiency than 1080p 60 FPS: realistically requires the moonshot precomputed/visibility architecture plus either native-res decoupled shading or sharp spatial upscaling (FSR1-style EASU/RCAS, not TAAU; doctrine allows). Target 30 FPS native Retina after structural changes; 60 FPS is a longer-term moonshot.
- **iPhone/mobile:** profile already reduces pixels/steps, `map 1024`, `casts false`, `air 80×45×32`, `veg 0.15`, `far 0.34`, `near 2.6`, `ray 4`, `taps 2`; biggest mobile obstacles are 7 GB-class VRAM (must drop atlases/shadows/ground sheets), CPU cell-building/GC allocations, shader compile time (Direct3D/ANGLE), and per-pixel lighting; the same structural specialization + precomputed fields + worker/typed-array CPU pipeline are required for stable 30 FPS phone play. Verify with `?profil=mobil` and real-device memory cap; README’s 21 ms mobile measurement was on this M1 Pro, not phone.

**Order of implementation (suggested):**
1. Quick wins (F6, F10 CPU, F14 state/buffers/getParameter/mipmap, F11 air/volume/post invalidation, F8/F9 distance LOD thresholds, shadow overlay cadence) — measure with interleaved base/toggle/base after thermal rest; expect ~1.3–1.6× + huge hitch removal.
2. F1/F3/F4 lighting decomposition + F2 crown specialization + F5 sun visibility cache — biggest ms; validate ΔE<2 and sharpness.
3. F7/F8/F9 material variants/LOD/overdraw + remaining F10/F11/F12.
4. Moonshots for 60 FPS native/1080p: baked/precomputed static lighting, visibility/ID or multi-rate shading, far forest impostors/GPU culling, worker pipeline.
