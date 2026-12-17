# Owner's spec, 2026-12-13 ("adopt from a reference engine"), shortened
Still valid on top: one quality only (Ultra), 100 % resolution, no TAA added, the whole game including the grass, house colours stay, original or free assets only. In order, stop after each.

1. BAKED PATH-TRACED GI (top). Offline tool: C++ with Embree + Open Image Denoise, or Blender Cycles as fallback; 1024-2048 spp, 3-4 bounces.
   a) directional irradiance probes (L1 SH or ambient cube), about 1 m in villages and near the ground, 2-4 m in forests, sparse above the crowns; per-probe validity and visibility so light never leaks through walls or terrain.
   b) directional lightmaps (UV2) for buildings, large props, terrain macro, so normal maps still respond.
   c) reuse the sky-visibility bake, nothing counted twice.
   Time of day: sky once (normalised, scaled at run time) + sun bounce for about 6 sun positions + night, the two nearest blended.
   Foliage in the tracer lets light through. Small plants sample the probes. Half float or RGBM, streamed per tile; report bake time and size per tile.
   Run time: direct sun stays live, all indirect from probes and lightmaps.
   Accept: visible bounce in alleys, under eaves, at trunk bases, on the forest floor next to sunflecks. Shadows NOT lifted globally (darkest25 0.9-1.2x reference). ON/OFF on all fixed cameras.
2. CORRELATED WEATHERING. Per mesh curvature, AO, thickness; with normal-up, nearness to the ground and noise of 0.1, 1 and 10 m into masks. Each mask changes albedo, roughness and normal together: dirt darker and rougher, damp darker and smoother, moss on upward and shaded faces, edge wear lighter. Plaster, wood, thatch, stone, fences, carts.
3. REFLECTIONS. Parallax-corrected box probes for streets, yards, interiors, same tracer, blended, specular occluded. Planar reflection (half res) for larger water with depth-aware distortion; puddles from the screen or the probes.
4. EXPOSURE. Histogram log-average, EV clamped, slow.
5. CAMERA FEEL (a setting, subtle by default). Spring-based gait: footstep bob, landing, turn lag; 1-2 % barrel, natural vignette; noise only in dark scenes and barely visible.
Later, optional: one-bounce RSM near the camera.
Every step: ON/OFF pictures, light_metrics.py, GPU ms, memory and download size.
