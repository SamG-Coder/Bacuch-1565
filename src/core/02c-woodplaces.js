/* What sort of place a spot in the wood is. A wood's floor is a quilt: last year's leaves and
   little else under beech, a moss carpet in the spruces, bilberry and heather where it is poor
   and light, ferns only in the damp hollows, white-flowered herbs in good shade, hair grass and
   tall flowers where the sun gets down. Ground, ferns, herbs and scanned plants all ask here, so
   they agree. The answer is six shares, near 1 in the heart of a place and mixed along its rim:
   leaf, moss, berry, fern, herb, grass. The same object comes back every time: read it at once */
(() => {
  'use strict';
  const SK = window.SK, n2 = SK.noise2, smooth = SK.smooth;
  const NAMES = ['leaf', 'moss', 'berry', 'fern', 'herb', 'grass'], S = new Float64Array(6), W = { leaf: 0, moss: 0, berry: 0, fern: 0, herb: 0, grass: 0, sun: 0, wet: 0, life: 1, pool: 0.5, much: 1, rim: 0 };
  /* One kind to a patch. With every kind strewn at one fine grain the floor had no shape: the eye found nowhere to rest. A wood is a patchwork: sorrel holds this spot of three steps, ferns the next of six, and between
     them lies a patch where last year's leaves are all there is. The patches are cells round strewn points, each point drawing a wider or a narrower circle; which kind holds one is drawn by lot, but light and damp load the dice.
     The map of the ground is worked out by a helper that knows no desk of numbers: it takes the patches as they are meant to be */
  const PACE = 3.4, h3 = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483629)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let pi = 0, pj = 0, rim_ = 1, mixed = null; const patchAt = (x, z) => {
    const u = (x + (n2(x / 1.15, z / 1.15, 843) - 0.5) * 0.9) / PACE, v = (z + (n2(x / 1.15 + 7, z / 1.15, 844) - 0.5) * 0.9) / PACE, ci = Math.floor(u), cj = Math.floor(v); let a = 1e9, b = 1e9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const I = ci + i, J = cj + j, k = h3(I, J, 3), d = Math.hypot(I + 0.12 + 0.76 * h3(I, J, 1) - u, J + 0.12 + 0.76 * h3(I, J, 2) - v) / (0.6 + 0.9 * k * k); if (d < a) { b = a; a = d; pi = I; pj = J; } else if (d < b) b = d; } rim_ = smooth(0, 0.2, b - a);
  };
  SK.woodPlace = (x, z, f, water) => {
    const k = f.kind, spruce = k === 'spruce' ? 1 : k === 'pine' ? 0.6 : k === 'mixed' ? 0.5 : 0, pine = k === 'pine' ? 1 : 0, birch = k === 'birch' ? 1 : 0;
    const life = SK.lifeAt ? SK.lifeAt(x, z) : 0.5, sun = SK.lifeAt ? Math.max(life * life, 0.5 * (1 - smooth(0.26, 0.42, n2(x / 15, z / 15, 341)))) : 1 - smooth(0.26, 0.42, n2(x / 15, z / 15, 341)), dim = SK.lifeAt ? 1 - life : 0, wet = smooth(2.8, 0.7, water), pool = SK.lifeAt && SK.poolNow !== undefined ? SK.poolNow : 0.5, half = SK.lifeAt ? smooth(0.08, 0.25, life) * (1 - smooth(0.55, 0.85, life)) : 0; if (mixed === null) mixed = SK.sown ? 1 - SK.sown('patches') : 0;      /* the maps know water up to three metres off; the first is the noise that thins the trees in 25-forest */
    /* the rims wander: the question is asked a little beside the spot */
    const X = x + (n2(x / 5.5, z / 5.5, 811) - 0.5) * 5, Z = z + (n2(x / 5.5 + 9, z / 5.5, 812) - 0.5) * 5;
    S[0] = 0.09 + 0.09 * (1 - spruce) - 0.10 * wet; S[1] = 0.05 + 0.15 * spruce - 0.16 * sun; S[2] = 0.02 + 0.06 * spruce + 0.09 * pine - 0.25 * wet + 0.04 * sun;
    S[3] = 0.04 + 0.30 * wet - 0.12 * sun - 0.08 * pine; S[4] = 0.06 + 0.09 * (1 - spruce) + 0.10 * wet; S[5] = -0.07 + 0.36 * sun + 0.08 * birch;
    S[0] += 0.30 * dim * (1 - 0.6 * spruce); S[1] += 0.06 * dim * spruce; S[2] -= 0.12 * dim; S[4] -= 0.10 * dim; S[5] -= 0.16 * dim;      /* where the roof is closed the leaves have it, and under spruces the moss */
    S[3] += 0.09 * half; S[4] += 0.05 * half;      /* ferns and herbs of the shade where half the light comes down */
    if (mixed < 1) patchAt(X, Z);
    let a = -9, b = -9, at = 0; for (let i = 0; i < 6; i++) { S[i] += n2(X / 13 + i * 17.3, Z / 13 - i * 9.1, 801 + i) * (0.60 + 0.12 * mixed) + (mixed < 1 ? (1 - mixed) * 0.34 * h3(pi, pj, 11 + i) : 0) + (mixed > 0 ? mixed * n2(X / 4.3 - i * 5.7, Z / 4.3 + i * 3.3, 821 + i) * 0.28 : 0); if (S[i] > a) { b = a; a = S[i]; at = i; } else if (S[i] > b) b = S[i]; }
    for (let i = 0; i < 6; i++) W[NAMES[i]] = smooth(-0.09, 0.06, S[i] - (i === at ? b : a));
    W.pool = pool; W.sun = sun; W.wet = wet; W.life = life; W.much = mixed < 1 ? 1 + (1 - mixed) * rim_ * (h3(pi, pj, 21) < 0.30 ? -0.72 : 0.30) : 1;      /* how thick it grows here: a quiet patch, or one that makes up for it */
    W.rim = smooth(0.13, 0.20, pool) * (1 - smooth(0.32, 0.46, pool)); return W;
  };
})();
