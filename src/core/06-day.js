/* THE COURSE OF THE DAY. Where sun and moon stand over Bacúch at any hour, what colour their light has, and when people light their candles.
   48.86 north, 19.8 east; the clock shows true solar time, so the sun is highest at twelve. The day of the year is the one on which the sun stands in the afternoon where it has stood in this game from the beginning (SK.HOURS.day:
   32 degrees high in the south-west by west): the third of September, sun 7.4 degrees above the equator. x is east, z is south.
   The looks that were found by eye for three hours (SK.HOURS, 06-sky) stay what they are: at 15:14, 17:21 and 7:12 the light is exactly theirs. Between them it goes over from one to the next, and night is built on the same numbers */
(() => {
  'use strict';
  const SK = window.SK, LAT = 48.86 * Math.PI / 180, DEC = 7.4 * Math.PI / 180;
  const place = (hour, dec) => { const h = (hour - 12) * Math.PI / 12, up = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h), south = Math.sin(LAT) * Math.cos(dec) * Math.cos(h) - Math.cos(LAT) * Math.sin(dec), west = Math.cos(dec) * Math.sin(h); return [-west, up, south]; };
  SK.sunAt = (t) => place(t, DEC);
  /* a moon a day past full: it rises as the sun goes down and stands in the south an hour after midnight */
  SK.moonAt = (t) => place(t - 1.2 + 12, 12 * Math.PI / 180);
  /* the hours for which the light of the sun in the rooms has been baked (tools/bake): between them it is mixed (06g) */
  SK.SUN_STEPS = [6.2, 7.2, 9, 11, 13.2, 15.23, 17.1, 18.1];
  SK.HOUR_TIME = { day: 15.23, evening: 17.35, morning: 7.2, night: 0.5, dusk: 18.6, noon: 12 };
  /* candles: nobody burns tallow by day. Each house lights up at its own time as the sun sinks, and puts out when there is light enough. own: 0..1. Late at night most houses are dark: one in four keeps a light */
  SK.candles = (own) => { if (SK.sunY === undefined) return 1; const dusk = SK.smooth(0.0, 0.02, 0.12 + 0.14 * own - SK.sunY), t = SK.dayTime; if (t === undefined) return dusk; const f = own * 7.31 % 1, bed = f < 0.28 ? 30 : 21.3 + 2.0 * f, up = 4.4 + 0.9 * f, h = t < 12 ? t + 24 : t; return dusk * (h > 18 && h < 24 + up ? 1 - SK.smooth(bed, bed + 0.04, h) : 1); };

  /* what is set by hand along the day. t, sun (its strength beside that of the look it goes over from), seen: how bright the sky stands before the eye, lit: how much light it gives, both beside the photograph's own; exposure */
  const base = (n) => SK.HOURS[n], LOOK = ['day', 'evening', 'morning'];
  const keys = () => { const D = base('day'), E = base('evening'), M = base('morning'), one = [1, 1, 1];
    const night = { sun: [1, 0.45, 0.2], power: 0.4, exposure: 1.4, seen: [0.0085, 0.0115, 0.017], lit: [0.060, 0.070, 0.086], skyK: 3.2, haze: 0.8, air: [0.00020, 0.0011, 0.0004, 0.74], valley: [0.0006, 30, 10], fogTint: [0.95, 1.0, 1.08], white: [0.98, 1, 1.03], dark: [0.55, 0.36], nearAir: 0.15, beam: 3, shade: 0.5, fill: 1.5 };
    const at = (t, look, more) => Object.assign({ t, look }, base(look), { seen: one, lit: one }, more);
    return [
      at(-5.0, 'evening', night), at(3.2, 'evening', night), at(4.1, 'morning', Object.assign({}, night, { valley: [0.003, 29, 8], haze: 1.6 })),
      at(5.05, 'morning', { sun: [1, 0.56, 0.32], power: 1.2, exposure: 2.3, seen: [0.050, 0.055, 0.074], lit: [0.20, 0.21, 0.26], skyK: 2.2, white: [0.99, 0.98, 0.98] }),
      at(5.75, 'morning', { sun: [1, 0.60, 0.34], power: 2.4, exposure: 1.55, seen: [0.46, 0.42, 0.47], lit: [0.55, 0.52, 0.56], skyK: 1.8 }),
      at(7.2, 'morning'), at(9.4, 'day', { haze: 0.8, valley: [0.0006, 30, 12], shade: 0.7 }), at(12, 'day', { sun: [0.985, 0.895, 0.785], power: 11.1 }), at(15.23, 'day'), at(15.6, 'day'),
      /* THE GOLDEN HOUR. The sun goes down behind the hills in the west, so it is golden while it still stands some way up: from half past four it warms, by a quarter past five everything it touches is gold and the air glows toward it, then it turns to copper.
         The eye is not let take this colour for white (white stays near that of the day): that is what had made the evening grey */
      at(16.5, 'evening', { sun: [1, 0.755, 0.475], power: 9.0, exposure: 1.38, white: [0.99, 0.975, 0.955], haze: 1.2, valley: [0.0007, 30, 12], fogTint: [1.10, 1.02, 0.92], lit: [0.98, 0.90, 0.76], seen: [0.80, 0.77, 0.74], shade: 0.5 }),
      at(17.35, 'evening', { sun: [1, 0.625, 0.285], power: 11.0, exposure: 1.38, white: [0.955, 0.965, 0.985], haze: 1.8, valley: [0.0012, 30, 14], fogTint: [1.26, 1.0, 0.72], lit: [0.88, 0.75, 0.56], seen: [0.52, 0.49, 0.47], shade: 0.5 }),
      at(17.95, 'evening', { sun: [1, 0.50, 0.185], power: 9.5, exposure: 1.50, white: [0.955, 0.965, 0.985], haze: 2.0, valley: [0.0014, 30, 14], fogTint: [1.30, 0.96, 0.68], lit: [0.70, 0.58, 0.48], seen: [0.36, 0.32, 0.32], shade: 0.5 }),
      at(18.4, 'evening', { sun: [1, 0.40, 0.125], power: 6.0, exposure: 1.72, white: [0.975, 0.965, 0.96], haze: 1.8, valley: [0.0013, 30, 13], fogTint: [1.26, 0.94, 0.74], lit: [0.50, 0.42, 0.42], seen: [0.22, 0.19, 0.21] }),
      at(18.95, 'evening', { sun: [1, 0.48, 0.2], power: 1.2, exposure: 2.3, seen: [0.040, 0.040, 0.056], lit: [0.20, 0.21, 0.26], skyK: 3.2, white: [1, 0.97, 0.95], haze: 0.9 }),
      at(19.85, 'evening', night), at(28, 'evening', night)]; };
  const geo = (a, b, k) => (a > 1e-6 && b > 1e-6 && (a / b > 1.4 || b / a > 1.4) ? Math.exp(Math.log(a) * (1 - k) + Math.log(b) * k) : a + (b - a) * k);
  const mix = (a, b, k) => (a === undefined ? b : b === undefined ? a : typeof a === 'number' ? geo(a, b, k) : Array.isArray(a) ? a.map((v, i) => geo(v, b[i], k)) : a);
  const DEFAULT = { beam: 1.5, nearAir: 1, airLift: 1, cloud: 1, shade: 0 }; let K = null;
  const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  /* Usual weather: half of the days' hours are fair, the rest clouded, with a shower now and then and fog on some mornings. ?pocasie=jasno|oblacno|dazd|hmla holds one kind; without a running clock it is fair */
  const KINDS = { jasno: { cloud: 0, rain: 0, fog: 0 }, oblacno: { cloud: 0.85, rain: 0, fog: 0 }, dazd: { cloud: 1, rain: 1, fog: 0.12 }, hmla: { cloud: 0.92, rain: 0, fog: 1 }, /* the hour after: the clouds break, the sun comes through and everything gleams */ po_dazdi: { cloud: 0.5, rain: 0, fog: 0, wet: 1 } };
  SK.weather = { now: { cloud: 0, rain: 0, fog: 0, wet: 0 }, mode: 'auto', kind: 'jasno', hours: 0, KINDS,
    set(mode, atOnce) { this.mode = mode; if (KINDS[mode]) { this.kind = mode; if (atOnce) Object.assign(this.now, KINDS[mode], { wet: KINDS[mode].wet || KINDS[mode].rain }); } },
    /* hours: how many hours of the game went by; t: which hour it is */
    step(dt, hours, t) { this.hours += hours; if (this.mode === 'auto') { const n = Math.floor(this.hours / 2.5), h = Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5453) % 1; this.kind = n < 2 ? 'jasno' : h < 0.56 ? 'jasno' : h < 0.78 ? 'oblacno' : h < 0.91 ? 'dazd' : t > 3 && t < 9 ? 'hmla' : 'jasno'; }
      const w = this.now, to = KINDS[this.kind], go = (n, v, k) => { w[n] += Math.max(-k * dt, Math.min(k * dt, v - w[n])); }; go('cloud', to.cloud, 0.03); go('fog', to.fog, 0.015); go('rain', w.cloud > 0.75 ? to.rain : 0, 0.04); go('wet', to.wet || (w.rain > 0.3 ? 1 : 0), w.rain > 0.3 || to.wet ? 0.03 : 0.004); } };

  /* the whole state of the light at an hour, 0..24 */
  SK.skyAt = (time) => {
    const t = ((time % 24) + 24) % 24; K = K || keys(); let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++;
    const A = K[i], B = K[i + 1], k = Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))), s = {};
    for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) if (!['photo', 'label', 'look', 't', 'az', 'el'].includes(n)) s[n] = mix(A[n] === undefined ? DEFAULT[n] : A[n], B[n] === undefined ? DEFAULT[n] : B[n], k);
    const sun = SK.sunAt(t), moon = SK.moonAt(t), byMoon = sun[1] < -0.02; s.sunUp = sun[1]; s.moon = byMoon; s.moonDir = moon;
    s.sunDir = byMoon ? (moon[1] > 0.06 ? moon : SK.v3.norm([moon[0], 0.06, moon[2]])) : sun[1] > 0.02 ? sun : SK.v3.norm([sun[0], 0.02, sun[2]]);
    if (byMoon) { s.sun = [0.80, 0.90, 1.0]; s.power = 0.36 * SK.smooth(-0.03, -0.17, sun[1]) * SK.smooth(0.03, 0.20, moon[1]); } else s.power *= SK.smooth(-0.02, 0.045, sun[1]);
    /* WEATHER lies over the hour: cloud takes the sun and spreads an even grey light, rain thickens the air and wets what lies open, fog fills the valley */
    const w = SK.weather.now, c_ = w.cloud, grey = (a, k) => { const l = lum(a); return a.map((v, i) => v + (l * [0.95, 1.0, 1.07][i] - v) * k); };
    if (c_ > 0 || w.rain > 0 || w.fog > 0) { s.power *= Math.pow(1 - 0.985 * c_, 1.5) * (1 - 0.45 * w.fog); s.over = c_; s.lit = grey(s.lit, 0.4 * c_).map((v) => v * (1 + 0.55 * c_ - 0.35 * w.rain)); s.exposure *= 1 + 0.25 * c_; s.shade = (s.shade || 0) * (1 - c_);
      s.haze += 0.5 * c_ + 1.3 * w.rain + 2.4 * w.fog; s.fogTint = grey(s.fogTint, 0.8 * Math.max(c_, w.fog)); s.zenith = grey(s.zenith, 0.85 * c_).map((v) => v * (1 + 0.5 * c_)); s.horizon = grey(s.horizon, 0.85 * c_); if (w.fog > 0) { /* a drop of fog throws back every colour alike: it is white, not blue */ const pale = (v) => { const l = lum(v); return v.map((x, i) => x + (l * [1.03, 1.0, 0.95][i] - x) * 0.92 * w.fog); }; s.fogTint = pale(s.fogTint); s.horizon = pale(s.horizon); s.zenith = pale(s.zenith); s.lit = pale(s.lit); } if (s.air) s.air = [s.air[0] * (1 + 1.2 * w.rain + 2 * w.fog), s.air[1] * (1 + 0.8 * w.rain + 1.5 * w.fog), s.air[2] + 0.004 * w.fog, s.air[3]]; s.valley = [s.valley[0] * (1 - w.fog) + 0.034 * w.fog + 0.0012 * w.rain, s.valley[1] + 10 * w.fog, s.valley[2] + 22 * w.fog]; }
    s.wet = w.wet; s.rain = w.rain;
    s.sunColor = s.sun.map((v) => v * s.power); s.sun = s.sun.map((v) => v * Math.min(1, s.power / 3));
    for (const n of ['zenith', 'horizon', 'ground']) s[n] = s[n].map((v, c) => v * (n === 'ground' ? 1 : s.seen[c]));
    const part = (n) => { const h = base(n); return { name: n, sun: h.photo.sun, gain: h.photo.gain.map((v, c) => v * s.lit[c]), show: h.photo.show.map((v, c) => v * s.seen[c]) }; };
    s.photos = A.look === B.look ? [part(A.look)] : [part(A.look), part(B.look)]; s.photoMix = A.look === B.look ? 0 : k * k * (3 - 2 * k); s.stars = SK.smooth(-0.08, -0.21, sun[1]); s.dusk = SK.smooth(0.10, -0.02, sun[1]) * SK.smooth(-0.26, -0.10, sun[1]); s.towards = sun; s.gold = t > 12 ? SK.smooth(0.36, 0.20, sun[1]) * SK.smooth(-0.07, 0.02, sun[1]) * (1 - SK.weather.now.cloud) * (1 - 0.6 * SK.weather.now.fog) : 0.45 * SK.smooth(0.26, 0.12, sun[1]) * SK.smooth(-0.04, 0.03, sun[1]) * (1 - SK.weather.now.cloud);
    /* how much light there is to be thrown about, as one number: what was worked out a moment ago is brought up to now by it */
    s.over = s.over || 0; const g = s.photos[0].gain.map((v, c) => (s.photos[1] ? v + (s.photos[1].gain[c] - v) * s.photoMix : v)); s.level = s.skyK * lum(g) * 1.6 + lum(s.sunColor) * Math.max(0.06, s.sunDir[1]) * 0.09;
    s.name = 'at'; s.time = t; const hh = Math.floor(t), mm = Math.floor((t - hh) * 60); s.label = hh + ':' + String(mm).padStart(2, '0');
    /* the mountains know their own shade for three hours (20b): how much of each */
    s.hours = t < 5 || t > 19 ? { day: 1 } : t < 12 ? { morning: 1 - SK.smooth(7.2, 11, t), day: SK.smooth(7.2, 11, t) } : { day: 1 - SK.smooth(15.23, 17.35, t), evening: SK.smooth(15.23, 17.35, t) };
    s.mist = 0.012 * (t < 7.2 ? SK.smooth(2.5, 6, t) : 1 - SK.smooth(7.2, 9.4, t)) + 0.0026 * (t > 12 ? SK.smooth(15.6, 17.35, t) : t < 4 ? 1 : 0) * (t > 12 ? 1 : 1 - SK.smooth(2, 4, t)); s.mistUp = t > 3 && t < 9 ? 2.5 : 4;
    return s;
  };
})();
