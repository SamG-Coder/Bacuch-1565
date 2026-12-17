/* Numbers of what came over from iso-rpg-engine (docs/grafika/10): the same kind as in 05e. name: [value, least, most, what it does]; in a shader K_name.
   Whatever changes the look stands at nought until the owner has seen it beside the old */
(() => { const SK = window.SK; SK.DESK_MORE = Object.assign(SK.DESK_MORE || {}, {
  /* what is gathered over several pictures by itself, never the picture (09, 07) */
  ownCorner: [0.0, 0.0, 1.0, 'the shade in corners, the light thrown on from thing to thing and the short shadows are gathered over time by themselves, with fewer rays a picture and a filter that knows edges and how much has been gathered (09, OWN_TIME); 0 all rays anew in each picture and an even blur, as before'],
  ownSun: [0.0, 0.0, 1.0, 'the shadow of the sun on ground, plants and things is kept from picture to picture by itself: what lies well inside light or shade is asked again every fourth picture, edges in each (07, GLSL_SUN_OWN); 0 every point asks in each picture, as before'],
  sunLong: [10.0, 2.0, 40.0, 'over how many pictures at most a shadow is gathered'],
  cornerLong: [14.0, 2.0, 40.0, 'over how many pictures at most that is gathered'],
  /* crowns (06f, 07b, 25b, 06b, 07c) */
  crownTrue: [0.0, 0.0, 1.0, 'from some thirty steps on, how much sun and sky comes to a leaf: 0 by a line through an egg, 1 through the crown as its own leaves stand, cut into small cells (06f). The cells are cut when the trees are loaded: to try it open ?desk=1&set=crownTrue:1, from then on it can be turned either way'],
  crownNet: [0.0, 0.0, 1.0, 'the leaves in the nets of light (06b, 07c): 0 in rings round the stem, 1 as they stand on that tree. Read when the nets are built'],
  /* rooms (06g) */
  roomBaked: [1.0, 0.0, 1.0, 'light thrown about in a room: 0 as the game works it out for itself (06e), 1 as baked beforehand with the true colours of wood, clay and soot (bake/, tools/bake), where a house has been baked'],
  /* the film and the sun (09, 06) */
  filmAgx: [0.0, 0.0, 1.0, 'how much of the picture goes through the AgX film and not through our own (09, sk_agx); 0 ours alone, and nothing of it is compiled'],
  agxGain: [1.9, 0.3, 5.0, 'light on the AgX film: where on its curve the middle lies'],
  agxHard: [1.2, 1.0, 1.8, 'contrast of the AgX film; 1 as published, 1.2 as in iso-rpg-engine'],
  agxRich: [1.08, 0.8, 1.8, 'colour of the AgX film; 1 as published, 1.08 as in iso-rpg-engine'],
  sunAir: [0.0, 0.0, 1.0, 'the colour of the sun by how much air it comes through (air mass; red 0.10, green 0.17, blue 0.33 lost in each), its brightness left as set; 0 the colours set by hand (06)'],
  /* the water (22) */
  waterTrue: [0.0, 0.0, 1.0, 'the ripples: 0 one picture of crossing waves carried along by the stream, 1 single waves, each as fast as water lets its length go, carried by the same stream; with their own sparkle and their own net of light on the bed'],
  waterLens: [1.0, 0.0, 2.0, 'how strongly those waves gather the sun on the bed; 0 no net. Only with waterTrue'],
  waterSpark: [1.0, 0.0, 3.0, 'how bright the sun sparkles on their slopes; 0 none. Only with waterTrue'],
}); })();
