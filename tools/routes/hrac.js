/* A player made of rules, for recording the ways we measure on (tools/routes/nahraj.py). It presses the game's own keys and turns the game's own head, so it walks
   as a person would: the same steps, the same walls, a glance aside now and then. Nothing is drawn meanwhile. What comes out is kept as
   [x, y, z, yaw, pitch] twenty times a second, with the keys pressed, and played back the same for ever (hraj.js). */
window.HRAC = (way) => {
  const c = __sk.camera, H = SK.land.height, rnd = SK.rng(way.seed || 7), dt = 1 / 60, S = [], keys = [], held = new Set(), notes = [];
  let t = 0, n = 0, yaw = 0, pitch = 0, vy = 0, vp = 0, glance = [0, 0], next = 3, until = 0;
  const key = (code, down) => { if (held.has(code) === down) return; down ? held.add(code) : held.delete(code); keys.push([+t.toFixed(2), code, down ? 1 : 0]); window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code })); };
  const near = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  /* a head on a spring: it starts softly, hurries and settles */
  const step = (wantYaw, wantPitch, quick = 6) => {
    if (t > next) { glance = [(rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.5), (rnd() - 0.35) * 0.35]; until = t + 0.6 + rnd() * 0.9; next = until + 3 + rnd() * 5; }
    if (t > until || quick > 12) glance = [0, 0];
    const k = quick * quick, d = 2 * quick; vy += (k * near(wantYaw + glance[0] - yaw) - d * vy) * dt; vp += (k * (wantPitch + glance[1] - pitch) - d * vp) * dt; yaw += vy * dt; pitch = Math.max(-1.4, Math.min(1.4, pitch + vp * dt));
    c.yaw = yaw; c.pitch = pitch; c.update(dt); t += dt; if (n++ % 3 === 0) S.push([c.pos[0], c.pos[1], c.pos[2], yaw, pitch].map((v, i) => +v.toFixed(i < 3 ? 3 : 4)));
  };
  const put = (x, z, tx, tz) => { for (const k of [...held]) key(k, false); c.look([x, H(x, z) + 1.68, z], [tx, H(tx, tz) + 1.4, tz], 51); yaw = c.yaw; pitch = c.pitch; vy = vp = 0; keys.push([+t.toFixed(2), 'put', [x, z]]); c.mode = 'free'; };
  const DO = {
    put: ([x, z, tx, tz]) => put(x, z, tx, tz),
    follow: ([id, a, b, run]) => {
      const r = SK.LAYOUT.roads.find((q) => q.id === id), L = r.len[r.len.length - 1], dir = b > a ? 1 : -1; let s = a, stuck = t, was = [c.pos[0], c.pos[2]]; key('KeyW', true); key('ShiftLeft', !!run);
      while ((b - s) * dir > 0.5) {
        const p = c.pos; for (let i = 0; i < 40; i++) { const q = SK.lineAt(r, Math.max(0, Math.min(L - 0.1, s))); if (Math.hypot(q.x - p[0], q.z - p[2]) < (run ? 5 : 3.5)) s += 0.25 * dir; else break; if ((b - s) * dir <= 0.5) break; }
        const q = SK.lineAt(r, Math.max(0, Math.min(L - 0.1, s))), side = Math.sin(t * 0.37 + 1) * 0.6, dx = q.x - p[0], dz = q.z - p[2], want = Math.atan2(-dx, -dz) + side * 0.05; step(want, -0.06 + 0.05 * Math.sin(t * 0.23));
        if (t - stuck > 2.5) { if (Math.hypot(p[0] - was[0], p[2] - was[1]) < 1.2) { notes.push(`stuck at ${t.toFixed(0)} s: ${p[0].toFixed(1)}, ${p[2].toFixed(1)} on ${id}`); const k = rnd() < 0.5 ? 'KeyA' : 'KeyD'; key(k, true); for (let i = 0; i < 70; i++) step(want, 0); key(k, false); if (notes.length > 12) break; } was = [p[0], p[2]]; stuck = t; }
      }
      key('KeyW', false); key('ShiftLeft', false);
    },
    /* stand and look round: [degrees, seconds, degrees up] one after another */
    look: (list) => { for (const [deg, sec, up] of list) { const from = yaw, to = yaw + deg * Math.PI / 180, e = t + sec; const t0 = t; while (t < e) { const k = Math.min(1, (t - t0) / (sec * 0.8)), m = k * k * (3 - 2 * k); step(from + (to - from) * m, (up || 0) * Math.PI / 180); } } },
    /* sudden turns: [degrees, seconds to rest after it] */
    flick: (list) => { for (const [deg, rest] of list) { const to = yaw + deg * Math.PI / 180, e = t + 0.35 + rest; next = 1e9; while (t < e) step(to, 0, 18); } next = t + 4; },
  };
  for (const [what, ...a] of way.plan) DO[what](what === 'look' || what === 'flick' ? a[0] : a);
  for (const k of [...held]) key(k, false);
  return { name: way.name, hz: 20, seconds: +(S.length / 20).toFixed(1), keys, notes, path: S };
};
