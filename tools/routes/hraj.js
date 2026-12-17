/* Plays a recorded way (hrac.js) and clocks it. Two manners:
   steady: the way in even steps of game time, every picture waited for: the same pictures on every machine, so two builds can be held against one another to the percent
   live:   as it is played: the clock on the wall decides where on the way one stands, so a slow picture shows as a jump */
window.HRAJ = (() => {
  const at = (W, t) => { const f = Math.min(W.path.length - 1.001, Math.max(0, t * W.hz)), i = Math.floor(f), k = f - i, a = W.path[i], b = W.path[i + 1]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 2) return a; return a.map((v, n) => v + (b[n] - v) * k); };
  const stand = (W, t) => { const c = __sk.camera, q = at(W, t); if (c.mode !== 'free') c.look([q[0], q[1], q[2]], [q[0], q[1], q[2] - 1], 51); c.fov = 51; c.pos[0] = q[0]; c.pos[1] = q[1]; c.pos[2] = q[2]; c.yaw = q[3]; c.pitch = q[4]; return q; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), worst = (a, share) => { const s = [...a].sort((x, y) => y - x), n = Math.max(1, Math.round(s.length * share)); return mean(s.slice(0, n)); }, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const sum = (ms, cpu, where, extra) => Object.assign({ pictures: ms.length, ms: +mean(ms).toFixed(2), median: +mid(ms).toFixed(2), worst1: +worst(ms, 0.01).toFixed(1), worst01: +worst(ms, 0.001).toFixed(1), cpu: +mean(cpu).toFixed(2), cpuWorst1: +worst(cpu, 0.01).toFixed(1), slowest: ms.map((v, i) => [+v.toFixed(0), +where[i].toFixed(1)]).sort((a, b) => b[0] - a[0]).slice(0, 8) }, extra);
  return {
    async steady(W, hz = 10, from = 0, to = 1e9) {
      const c = __sk.camera, e = __sk.engine, ms = [], cpu = [], where = [], draws = [], tri = []; __sk.hold(true); SK.STILL = 0; __sk.time(100 + from); stand(W, from); for (let i = 0; i < 12; i++) __sk.turn(1 / hz); e.finish(); __sk.time(100 + from); if (window.__gl) __gl.zero();
      const g0 = window.__gl && __gl.read();
      for (let t = from, i = 0; t < Math.min(to, W.seconds - 0.1); t += 1 / hz, i++) { stand(W, t); const a = performance.now(); __sk.turn(1 / hz); const b = performance.now(); e.finish(); ms.push(performance.now() - a); cpu.push(b - a); where.push(t); draws.push(e.stats.drawCalls); tri.push(e.stats.triangles + e.stats.shadowTriangles); if (i % 12 === 0) await new Promise((r) => setTimeout(r, 0)); }
      const g = window.__gl && __gl.read(), per = g && Object.fromEntries(Object.entries(g).filter(([k]) => typeof g[k] === 'number' && k !== 'vram' && k !== 'peak').map(([k, v]) => [k, +((v - g0[k]) / ms.length).toFixed(1)]));
      return sum(ms, cpu, where, { draws: Math.round(mean(draws)), tri: +(mean(tri) / 1e6).toFixed(2), size: e.size.join('x'), gl: per, vram: g && Math.round(g.vram / 1048576), vramPeak: g && Math.round(g.peak / 1048576), errors: __sk.errors.length });
    },
    async live(W, from = 0, to = 1e9) {
      const ms = [], cpu = [], where = []; __sk.hold(true); SK.STILL = 0; __sk.time(100 + from); stand(W, from); for (let i = 0; i < 6; i++) __sk.turn(0.1); __sk.engine.finish(); const end = Math.min(to, W.seconds - 0.1);
      await new Promise((done) => { let last = performance.now(), t = from; const go = (now) => { const d = now - last; last = now; t += d / 1000; if (t >= end) return done(); ms.push(d); where.push(t); stand(W, t); const a = performance.now(); __sk.turn(Math.min(0.1, d / 1000)); cpu.push(performance.now() - a); requestAnimationFrame(go); }; requestAnimationFrame(go); });
      return sum(ms.slice(1), cpu.slice(1), where.slice(1), { size: __sk.engine.size.join('x') });
    },
  };
})();
