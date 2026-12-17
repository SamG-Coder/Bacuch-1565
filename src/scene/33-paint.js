/* Pictures painted at load for the made things, where no photograph fits: straw that hangs in
   fringes, loose stalks, weed on wet wood. They join the foliage atlas as new cells (cut-out
   edges), before the texture workers start. v = 0 is the root, v = 1 the tips. */
(() => {
  'use strict';
  const SK = window.SK, N = 512;
  const cards = ((SK.assets = SK.assets || {}).cards = SK.assets.cards || {});
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true }); };
  const add = (name, seed, fill, paint) => {
    const g = canvas(), R = SK.rng(seed); g.lineCap = 'butt'; paint(g, R, (a, b) => a + (b - a) * R());
    const d = g.getImageData(0, 0, N, N), a = new Uint8ClampedArray(N * N * 4);
    for (let i = 0; i < a.length; i += 4) { a[i] = a[i + 1] = a[i + 2] = d.data[i + 3]; a[i + 3] = 255; }
    const A = canvas(); A.putImageData(new ImageData(a, N, N), 0, 0);
    /* colour spreads under the clear parts, so that far-off mips never fringe */
    const C = canvas(); C.fillStyle = fill; C.fillRect(0, 0, N, N); C.filter = 'blur(6px)'; C.drawImage(g.canvas, 0, 0); C.drawImage(g.canvas, 0, 0); C.filter = 'none'; C.drawImage(g.canvas, 0, 0);
    /* the picture's mean colour, linear: what lies under it is brought to the same */
    { let k = 0; const m = [0, 0, 0], d2 = d.data, lin = (v) => Math.pow(v / 255, 2.2); for (let i = 0; i < d2.length; i += 44 * 4) if (d2[i + 3] > 200) { k++; for (let c = 0; c < 3; c++) m[c] += lin(d2[i + c]); } (SK.CARD_MEAN = SK.CARD_MEAN || {})[name] = m.map((v) => v / k); }
    const b64 = (cv, type, q) => cv.canvas.toDataURL(type, q).split(',')[1];
    cards[name] = { c: b64(C, 'image/jpeg', 0.92), a: b64(A, 'image/png') };
    SK.LEAF[name] = SK.FOLIAGE.length; SK.FOLIAGE.push(name);
  };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  /* one stalk: a dark bed, the stalk, the light along its back, a joint or two */
  const stalk = (g, R, x, y, len, lean, w, h, s, l) => {
    const bend = (R() - 0.5) * len * 0.07, x1 = x + lean * len, y1 = y + len, cx = (x + x1) / 2 + bend, cy = (y + y1) / 2;
    const line = (dx, ww, col) => { g.strokeStyle = col; g.lineWidth = ww; g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(cx + dx, cy, x1 + dx, y1); g.stroke(); };
    line(w * 0.3, w + 0.9, hsl(h - 4, s * 0.9, l * 0.5)); line(0, w, hsl(h, s, l)); line(-w * 0.2, w * 0.3, hsl(h + 2, s * 0.85, Math.min(86, l * 1.16)));
    if (R() < 0.12) { const t = 0.2 + R() * 0.6, q = 1 - t; g.fillStyle = hsl(h - 8, s, l * 0.55); g.fillRect(q * q * x + 2 * q * t * cx + t * t * x1 - w / 2, q * q * y + 2 * q * t * cy + t * t * y1, w, 2.2); }
  };
  add('straw', 811, '#6e5c40', (g, R, r) => {
    const tip = (x) => 428 + 34 * Math.sin(x / 41 + 1) + 22 * Math.sin(x / 17 + 2) + 16 * Math.sin(x / 7.3), bed = g.createLinearGradient(0, 60, 0, 350);
    bed.addColorStop(0, 'rgba(84,72,54,0)'); bed.addColorStop(0.12, 'rgba(84,72,54,1)'); bed.addColorStop(0.75, 'rgba(76,64,46,1)'); bed.addColorStop(1, 'rgba(66,54,38,0)'); g.fillStyle = bed; g.fillRect(0, 60, N, 290);
    for (let k = 0; k < 2100; k++) { const f = k / 2100, x = r(-14, N + 14), end = Math.min(508, tip(x) + (R() < 0.1 ? r(10, 80) : r(-74, 26))), len = r(120, 330), y = Math.max(r(0, 70), end - len), old = R(); stalk(g, R, x, y, end - y, (R() - 0.5) * (R() < 0.12 ? 0.5 : 0.17), r(1.5, 3.3), r(31, 42), old < 0.35 ? r(8, 18) : r(18, 34), (34 + 24 * f) * r(0.74, 1.24)); }
  });
  /* a sheaf seen from its butt: cut stalks side by side, each a pale rim round a dark hole, here and there one lying over. Their upper edge is ragged */
  add('straw_ends', 814, '#5a4c36', (g, R, r) => {
    const rim = (x) => 13 + 9 * Math.sin(x / 23 + 1) + 7 * Math.sin(x / 9.1 + 2) + 5 * Math.sin(x / 4.3); g.fillStyle = '#2a2219'; for (let x = 0; x < N; x += 2) g.fillRect(x, rim(x), 2.5, N);
    for (let k = 0; k < 9200; k++) { const x = r(-4, N + 4), y = r(0, N + 4), d = r(2.6, 4.6), l = r(30, 62) * (R() < 0.25 ? 0.6 : 1); if (y < rim(x) - r(0, 9)) continue; const h = r(32, 42), s = R() < 0.4 ? r(8, 18) : r(16, 32), e = r(0.62, 1), a = r(0, 3.14);
      if (R() < 0.1) { const t = r(-0.5, 0.5), n = r(9, 26); g.strokeStyle = hsl(h - 4, s, l * 0.5); g.lineWidth = d * 0.95; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(t) * n, y - Math.cos(t) * n * 0.6 + n * 0.8); g.stroke(); g.strokeStyle = hsl(h, s, l); g.lineWidth = d * 0.6; g.stroke(); continue; }
      g.fillStyle = hsl(h - 6, s, l * 0.36); g.beginPath(); g.ellipse(x + 0.7, y + 0.9, d, d * e, a, 0, 6.3); g.fill(); g.fillStyle = hsl(h, s, l); g.beginPath(); g.ellipse(x, y, d * 0.86, d * 0.86 * e, a, 0, 6.3); g.fill(); g.fillStyle = hsl(h - 8, s, l * 0.28); g.beginPath(); g.ellipse(x + 0.3, y + 0.3, d * 0.42, d * 0.4 * e, a, 0, 6.3); g.fill(); }
  });
  /* the butts of an eave, seen from below and from the side: armfuls of coarse old straw, dense at the root (v = 0, where it comes out of the coat), each armful ending at its own length,
     the stalks in it a little fanned and crossed, grey-brown with weather on the outside and browner inside */
  add('straw_butts', 815, '#5d4f39', (g, R, r) => {
    /* it repeats along the eave without a seam: every stalk near a side is drawn again on the other, from the same dice; each ends at its own length round a slowly wandering line, so the hem is ragged stalk by stalk, never in steps */
    const P = Math.PI * 2, base = (x) => 300 + 50 * Math.sin(P * x / N * 2 + 1) + 34 * Math.sin(P * x / N * 5 + 2) + 20 * Math.sin(P * x / N * 11 + 0.5);
    for (let k = 0; k < 7800; k++) { const f = k / 7800, x = r(0, N), y0 = r(-30, 50), end = Math.min(506, base(x) + (r(-1, 1) + r(-1, 1)) * 70 + (R() < 0.07 ? r(30, 140) : 0)), lean = (R() - 0.5) * 0.14, w = r(1.4, 2.8), h = r(30, 40), sa = R() < 0.5 ? r(6, 14) : r(14, 26), l = (26 + 30 * f) * r(0.8, 1.25), sk = 9000 + k;
      for (const dx of [-N, 0, N]) if (x + dx > -60 && x + dx < N + 60) stalk(g, SK.rng(sk), x + dx, y0, end - y0, lean, w, h, sa, l); }
  });
  add('straw_loose', 812, '#7a6748', (g, R, r) => { for (let k = 0; k < 120; k++) { const x = r(40, N - 40); stalk(g, R, x, r(-10, 30), r(180, 470), (x - N / 2) / N * 0.5 + (R() - 0.5) * 0.35, r(1.5, 2.7), r(33, 43), r(24, 42), r(42, 66)); } });
  add('weed', 813, '#2c3a1c', (g, R, r) => { for (let k = 0; k < 420; k++) { const f = k / 420, x = r(0, N), len = r(80, 300) * (0.6 + 0.8 * Math.abs(Math.sin(x / 37 + 1))), w = r(2, 5); g.strokeStyle = hsl(r(62, 96), r(30, 52), (10 + 20 * f) * r(0.8, 1.2)); g.lineWidth = w; g.beginPath(); g.moveTo(x, -5); g.bezierCurveTo(x + r(-14, 14), len * 0.4, x + r(-18, 18), len * 0.7, x + r(-16, 16), Math.min(505, len * 1.2)); g.stroke(); } });
})();
