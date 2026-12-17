/* Where the walk ends. Every way runs on out of the valley, but one can follow it only so far:
   the high road is closed by a toll bar, the tracks by a barricade of felled trunks, and through
   the woods between them runs a zasek, the old border hedge of hacked-down trees and thorn. */
(() => {
  'use strict';
  const SK = window.SK, K = SK.kit, A = SK.parts, PI = Math.PI, D = SK.models.define;
  const { rnd, sym, mat } = K;
  const wood = (b, k, t) => { const g = rnd(0.82, 1.1) * k; mat(b, t || 'log', [g, g * 0.95, g * 0.87]); };
  const pole = (b, p, q, r, o, lod) => { if (lod >= 2) K.hewn(b, p, q, r, Object.assign({ sides: lod >= 3 ? 10 : 7, step: 0.35, bow: 0.03 }, o)); else b.tube([p, q], r, { sides: 5, caps: 'ab' }); };

  /* ---------- the toll bar: a long pole that swings on a forked post, weighted with a basket of
     stones, its thin end dropped in a notch and chained ---------- */
  D('tollbar', (b, q) => {
    for (const x of [-2.75, -2.39]) A.fencePost(b, x, 0, 1.5, 0.19, q);
    A.fencePost(b, 2.85, 0, 1.28, 0.21, q); A.fencePost(b, 2.85, 0.27, 1.02, 0.15, q);
    wood(b, 1.15); pole(b, [-4.5, 1.0, 0], [-0.6, 1.12, 0.02], 0.085, {}, q); wood(b, 1.15); pole(b, [-0.75, 1.115, 0.02], [3.15, 1.14, 0.12], 0.066, {}, q);
    wood(b, 0.7); pole(b, [-2.95, 1.06, 0], [-2.2, 1.06, 0], 0.032, {}, q);
    /* the weight */
    b.push({ at: [-4.2, 0.22, 0] }); A.woven(b, [0, 0, 0], 0.34, 0.4, 0.52, q, {}); for (let i = 0; i < (q >= 2 ? 11 : 4); i++) { mat(b, 'rock', A.stoneTone()); const a = rnd(0, 6.28), d = rnd(0, 0.22), s = rnd(0.13, 0.2); K.stone(b, [Math.cos(a) * d, 0.47 + rnd(0, 0.1), Math.sin(a) * d], [s, s * 0.8, s], { res: q >= 3 ? 4 : 2, power: 3, rough: 0.3, yaw: sym(1) }); } b.pop();
    wood(b, 0.6); for (const x of [-0.28, 0.28]) pole(b, [-4.2 + x, 0.7, 0], [-4.2 + x * 0.2, 1.02, 0], 0.014, {}, q);
    /* bands of lime on the pole, so a rider sees it at dusk */
    for (const x of [-0.2, 0.75, 1.7]) { mat(b, 'daub_white', [0.62, 0.55, 0.45]); b.tube([[x, 1.118, 0.04 + x * 0.02], [x + 0.36, 1.12, 0.05 + x * 0.02]], 0.0715, { sides: q >= 3 ? 14 : 6 }); }
    /* short wings, so no cart drives round it */
    for (const s of [-1, 1]) for (const y of [0.5, 0.98]) { wood(b, 1); pole(b, [s * (s < 0 ? 4.6 : 2.9), y, 0.05], [s * (s < 0 ? 7.0 : 5.6), y - 0.06, 0.2], 0.05, {}, q); }
    A.fencePost(b, -7.0, 0.2, 1.2, 0.16, q); A.fencePost(b, -4.75, 0.05, 1.2, 0.16, q); A.fencePost(b, 5.6, 0.2, 1.2, 0.16, q);
  }, { reach: [26, 70] });

  /* ---------- the barricade: trunks thrown across the ruts, stubs of boughs left on, stakes cut
     to a point and leant against them ---------- */
  D('barricade', (b, q) => {
    const logs = [[[-3.4, 0.22, 0.3], [3.2, 0.3, 0.05], 0.23], [[-3.0, 0.3, -0.42], [3.5, 0.2, -0.3], 0.2], [[-2.5, 0.62, -0.1], [3.0, 0.7, -0.12], 0.19], [[-3.5, 1.15, 0.25], [2.3, 0.36, -0.55], 0.14]];
    for (const [p, e, r] of logs) { const t = rnd(0.8, 1.05); mat(b, 'bark_oak', [t * 0.95, t * 0.95, t * 0.92]); pole(b, p, e, r, { sides: q >= 3 ? 14 : 8, caps: 'ab' }, q);
      if (q >= 2) for (let i = 0; i < 6; i++) { const u = rnd(0.12, 0.9), a = rnd(0, 6.28), l = rnd(0.2, 0.75), c = p.map((v, k) => v + (e[k] - v) * u), d = [sym(0.3), Math.abs(Math.cos(a)) + 0.1, Math.sin(a)]; mat(b, 'bark_oak', [t * 0.85, t * 0.85, t * 0.82]); pole(b, c, [c[0] + d[0] * l, c[1] + d[1] * l, c[2] + d[2] * l], rnd(0.018, 0.045), {}, q); } }
    for (let i = 0; i < 7; i++) { const x = -2.8 + i * 0.93 + sym(0.2), s = i % 2 ? 1 : -1; wood(b, rnd(0.9, 1.25)); pole(b, [x, -0.1, s * rnd(0.9, 1.2)], [x + sym(0.5), rnd(1.15, 1.6), -s * rnd(0.2, 0.5)], rnd(0.04, 0.06), {}, q); }
  }, { reach: [26, 70] });

  SK.module({
    name: 'bounds', label: 'the way out', order: 35.5,
    build({ land, layout: L }) {
      const put = SK.models.put, H = land.height; SK.BOUNDS = [];
      for (const w of L.roads) { if (w.quiet) continue;
        let was = null; const end = w.len[w.len.length - 1];
        for (let a = 0; a <= end; a += 0.5) {
          const q = SK.lineAt(w, a), out = Math.max(Math.abs(q.x - L.centre.x), Math.abs(q.z - L.centre.z)) > L.walk - 8;
          if (was !== null && out !== was) {
            const yaw = Math.atan2(-q.tz, q.tx) + PI / 2, big = w.width > 2.8;
            const c = Math.cos(yaw), s = Math.sin(yaw), tilt = Math.atan2(H(q.x + c * 2.5, q.z - s * 2.5) - H(q.x - c * 2.5, q.z + s * 2.5), 5);
            put(big ? 'tollbar' : 'barricade', { x: q.x, y: H(q.x, q.z) - 0.04, z: q.z, yaw, roll: tilt, sx: big ? 1 : Math.min(1, 0.55 + w.width * 0.17) });
            SK.BOUNDS.push({ road: w.id, x: q.x, z: q.z, tx: q.tx, tz: q.tz, along: a });
          }
          was = out;
        }
      }
    },
  });
})();
