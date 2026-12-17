/* What makes a picture look like a photograph, in numbers. The same code measures our renders (in
   node), the owner's target pictures and real photographs (in the browser): nothing is compared
   that was not measured the same way. measure(rgba, w, h) -> { name: number }. */
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export const WIDE = 960;

/* area average to WIDE pixels across, in linear light: a large photograph and a small render lose the same */
export function shrink(d, w, h) {
  const W = Math.min(WIDE, w), H = Math.round((h * W) / w), o = new Float32Array(W * H * 3), s = w / W;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * s), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * s)));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * s), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * s))); let r = 0, g = 0, b = 0, n = 0;
      for (let j = y0; j < y1; j++) for (let i = x0, k = (j * w + x0) * 4; i < x1; i++, k += 4) { r += lin[d[k]]; g += lin[d[k + 1]]; b += lin[d[k + 2]]; n++; }
      const q = (y * W + x) * 3; o[q] = r / n; o[q + 1] = g / n; o[q + 2] = b / n;
    }
  }
  return { o, W, H };
}

export function lab(o, n) {
  const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = o[i * 3], g = o[i * 3 + 1], b = o[i * 3 + 2];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
  }
  return { L, A, B };
}

/* the sky, from the top edge down, column by column: it is left out, or a cloud would pass for a lit leaf */
export function skyMask(L, A, B, W, H) {
  const m = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) { let miss = 0; for (let y = 0; y < H; y++) { const i = y * W + x, c = Math.hypot(A[i], B[i]); if ((B[i] < -3 && L[i] > 38 && y < H * 0.7) || (L[i] > 80 && c < 14)) { m[i] = 1; miss = 0; } else if (++miss > 5) break; } }
  return m;
}
const pct = (a, p) => a[Math.max(0, Math.min(a.length - 1, Math.floor(p * a.length)))];

export function measure(d, w, h) {
  const { o, W, H } = shrink(d, w, h), n = W * H, { L, A, B } = lab(o, n), sky = skyMask(L, A, B, W, H), out = {};
  const land = []; for (let i = 0; i < n; i++) if (!sky[i]) land.push(i);
  const Ls = Float32Array.from(land, (i) => L[i]).sort();
  out.sky = 1 - land.length / n;
  for (const p of [2, 10, 25, 50, 75, 90, 98]) out['L' + p] = pct(Ls, p / 100);
  out.darkShare = land.reduce((s, i) => s + (L[i] < 14), 0) / land.length; out.lightShare = land.reduce((s, i) => s + (L[i] > 55), 0) / land.length;

  /* light in large shapes or in crumbs: how much the lightness varies at each size, from one pixel to 64.
     A wood in a photograph is a few big masses of dark and light; a game's is an even glitter */
  let cur = L, cw = W, ch = H, ok = Float32Array.from(sky, (s) => 1 - s); const band = [];
  for (let k = 0; k < 7; k++) {
    const nw = cw >> 1, nh = ch >> 1, nx = new Float32Array(nw * nh), no = new Float32Array(nw * nh); let e = 0, c = 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const q = [y * 2 * cw + x * 2, y * 2 * cw + x * 2 + 1, (y * 2 + 1) * cw + x * 2, (y * 2 + 1) * cw + x * 2 + 1]; let s = 0, m = 0; for (const i of q) { s += cur[i] * ok[i]; m += ok[i]; }
      if (m > 0) { const a = s / m; nx[y * nw + x] = a; no[y * nw + x] = m / 4; for (const i of q) { e += ok[i] * (cur[i] - a) ** 2; c += ok[i]; } }
    }
    band.push(Math.sqrt(e / Math.max(c, 1))); cur = nx; ok = no; cw = nw; ch = nh;
  }
  band.forEach((b, i) => { out['detail' + 2 ** i] = b; });
  out.massing = (band[4] + band[5] + band[6]) / (band[0] + band[1] + band[2]);

  /* colour: of what grows, of earth and wood, and of shade */
  const grows = [], earth = [], dark = []; const C = new Float32Array(n), Hh = new Float32Array(n);
  for (const i of land) { C[i] = Math.hypot(A[i], B[i]); Hh[i] = (Math.atan2(B[i], A[i]) * 57.29578 + 360) % 360; if (C[i] > 4 && Hh[i] > 88 && Hh[i] < 165) grows.push(i); else if (C[i] > 4 && Hh[i] > 35 && Hh[i] <= 88) earth.push(i); if (L[i] < pct(Ls, 0.25)) dark.push(i); }
  const cs = Float32Array.from(land, (i) => C[i]).sort(); out.chroma50 = pct(cs, 0.5); out.chroma90 = pct(cs, 0.9); out.chroma99 = pct(cs, 0.99);
  const mean = (a, v) => a.reduce((s, i) => s + v[i], 0) / Math.max(a.length, 1), sd = (a, v, m) => Math.sqrt(a.reduce((s, i) => s + (v[i] - m) ** 2, 0) / Math.max(a.length, 1));
  out.green = grows.length / land.length; out.earth = earth.length / land.length;
  grows.sort((a, b) => L[a] - L[b]);
  ['Dark', 'Mid', 'Light'].forEach((t, k) => { const g = grows.slice(Math.floor((grows.length * k) / 3), Math.floor((grows.length * (k + 1)) / 3)); out['greenHue' + t] = mean(g, Hh); out['greenChroma' + t] = mean(g, C); out['greenL' + t] = mean(g, L); });
  out.greenSpread = sd(grows, Hh, mean(grows, Hh)); out.earthHue = mean(earth, Hh); out.earthChroma = mean(earth, C); out.shadeA = mean(dark, A); out.shadeB = mean(dark, B);

  /* air: the darkest thing in each patch (the dark channel). Clear air leaves it black, haze lifts it.
     Taken in the far middle of the picture and along its near bottom edge */
  const P = 12, veil = (x0, x1, y0, y1) => { const v = []; for (let y = Math.floor(y0 * H); y + P <= y1 * H; y += P) for (let x = Math.floor(x0 * W); x + P <= x1 * W; x += P) { let m = 9, s = 0; for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const q = (y + j) * W + x + i; s += sky[q]; m = Math.min(m, o[q * 3], o[q * 3 + 1], o[q * 3 + 2]); } if (s < P) v.push(Math.sqrt(m)); } v.sort((a, b) => a - b); return v.length ? v : [0]; };
  const far = veil(0.3, 0.7, 0.2, 0.5), near = veil(0, 1, 0.75, 1), side = [...veil(0, 0.2, 0.1, 0.6), ...veil(0.8, 1, 0.1, 0.6)].sort((a, b) => a - b);
  out.airFar = 100 * pct(far, 0.7); out.airNear = 100 * pct(near, 0.7); out.airSide = 100 * pct(side, 0.5);
  /* where the eye is led: middle against the sides, and the ground against what stands over it */
  const box = (x0, x1, y0, y1) => { let s = 0, c = 0; for (let y = Math.floor(y0 * H); y < y1 * H; y++) for (let x = Math.floor(x0 * W); x < x1 * W; x++) { const i = y * W + x; if (!sky[i]) { s += L[i]; c++; } } return c ? s / c : 0; };
  out.middleOverSides = box(0.3, 0.7, 0.2, 0.6) - (box(0, 0.2, 0.2, 0.6) + box(0.8, 1, 0.2, 0.6)) / 2; out.nearL = box(0, 1, 0.8, 1); out.upperL = box(0, 1, 0, 0.3);
  return out;
}

/* what each number means, how far off is still the same (tol, in its own unit), how much it weighs */
export const ABOUT = {
  L2: ['deepest shade', 2, 1], L10: ['shade', 3, 1], L25: ['lower tones', 4, 1], L50: ['middle tone', 5, 1.5], L75: ['upper tones', 6, 1], L90: ['lit places', 6, 1], L98: ['brightest places', 7, 1], darkShare: ['share of near black', 0.06, 1], lightShare: ['share of bright', 0.07, 1],
  detail1: ['contrast 1 px', 0.7, 1], detail2: ['contrast 2 px', 0.8, 1], detail4: ['contrast 4 px', 0.8, 1], detail8: ['contrast 8 px', 0.8, 0.7], detail16: ['contrast 16 px', 0.9, 0.7], detail32: ['contrast 32 px', 1, 0.7], detail64: ['contrast 64 px', 1.2, 0.7], massing: ['large shapes over crumbs', 0.12, 1.5],
  chroma50: ['usual colourfulness', 2.5, 1], chroma90: ['strong colours', 4, 1], chroma99: ['strongest colours', 6, 1],
  greenHueDark: ['hue of greens, dark', 5, 1.2], greenHueMid: ['hue of greens, middle', 5, 1.2], greenHueLight: ['hue of greens, light', 5, 1.2], greenChromaDark: ['colour of greens, dark', 2.5, 1], greenChromaMid: ['colour of greens, middle', 3, 1], greenChromaLight: ['colour of greens, light', 4, 1], greenSpread: ['spread of greens', 2.5, 0.8],
  earthHue: ['hue of earth and wood', 5, 0.7], earthChroma: ['colour of earth and wood', 3, 0.7], shadeA: ['shade, green to red', 1.5, 0.8], shadeB: ['shade, blue to yellow', 2, 1],
  airFar: ['air, far middle', 4, 1.2], airNear: ['air, near ground', 2.5, 1], airSide: ['air, sides', 3, 0.6], middleOverSides: ['middle over the sides', 5, 1], nearL: ['near ground', 5, 0.8], upperL: ['tops', 6, 0.8],
};
/* target: { name: [mean, spread] } of a kind of scene. 1 = as far off as one photograph is from the next */
export function target(all) { const t = {}; for (const k of Object.keys(ABOUT)) { const v = all.map((m) => m[k]).filter(Number.isFinite), m = v.reduce((a, b) => a + b, 0) / v.length; t[k] = [m, Math.max(ABOUT[k][1], Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length))]; } return t; }
export function judge(m, t) {
  const rows = Object.keys(ABOUT).map((k) => ({ k, what: ABOUT[k][0], ours: m[k], want: t[k][0], spread: t[k][1], z: (m[k] - t[k][0]) / t[k][1], w: ABOUT[k][2] })); let s = 0, w = 0;
  for (const r of rows) { s += r.w * Math.exp(-0.5 * Math.max(0, Math.abs(r.z) - 0.5) ** 2); w += r.w; }
  return { score: Math.round((100 * s) / w), rows: rows.sort((a, b) => Math.abs(b.z) * b.w - Math.abs(a.z) * a.w) };
}
