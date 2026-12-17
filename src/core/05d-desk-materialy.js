/* Numbers of the village, the water and the cleanness of the picture: the same kind as in 05e, kept apart so that two people can work at once. name: [value, least, most, what it does]; in a shader K_name */
(() => { const SK = window.SK; SK.DESK_MORE = Object.assign(SK.DESK_MORE || {}, {
  /* water (22-water) */
  waterSeen: [1.0, 0.0, 1.0, 'how much of the picture itself water gives back (the march through the picture, half the points each way). 0: only the sky and the trees about, by rule, and the march is not drawn at all: the cheap water for phones'],
  waterFoam: [1.0, 0.0, 2.0, 'foam below the steps of a brook, behind and round its stones; 0 none'],
  waterRipple: [1.0, 0.0, 2.0, 'how rough running water is; 0 a sheet of glass'],
  waterPeat: [1.0, 0.0, 3.0, 'how fast water takes the light out of what lies in it, by its depth; 0 as clear as air'],
  waterNet: [0.55, 0.0, 1.5, 'the net of light the ripples throw on a sunlit bed; 0 none'],
  shoreWet: [1.0, 0.0, 1.0, 'how dark and shiny stones, roots and earth are a hand over the water; 0 dry, and nothing is drawn for it'],
  brookStone: [1.0, 0.0, 1.0, 'stones in a stream and at its side: sharp grain, no moss a hand over the water and only cushions of it above, smooth and brown where they are wet (23-rocks); 0 the same stone as in the wood'],
  /* the village (03-materials, called from 08-renderer; the ways in 20-terrain) */
  woodAge: [1.0, 0.0, 1.0, 'how far every board and log goes its own way: silver or brown, threads of both, knots, runs of rain, dark joints, a damp foot; 0 the one brown of before'],
  strawPale: [0.55, 0.0, 1.0, 'how far the gold has gone out of old straw; 0 as photographed'],
  strawMoss: [0.65, 0.0, 1.0, 'moss on the side of a straw roof the sun seldom reaches; 0 none beyond what the builder laid'],
  roadWarm: [0.9, 0.0, 1.0, 'how far the ways take the tan of summer loam, dark and brown where they are damp, dusty along their sides (20-terrain); 0 as photographed'],
  roadPacked: [0.95, 0.0, 1.0, 'how smooth ways and yards are trodden: one warm skin of pressed loam, stones only in drifts (20-terrain); 0 the rubble of the photograph everywhere'],
  roadStone: [0.8, 0.0, 1.5, 'small stones bared in the ways near by; 0 none (20-terrain)'],
  calm: [1.0, 0.0, 2.0, 'a shine is spread wider where the slope turns faster than the picture can follow: no sparks on roofs and walls far off (03-materials); 0 off'],
}); })();
