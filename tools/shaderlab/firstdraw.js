/* Scratch: times the first draw of every (program, framebuffer set-up) pair with a hard wait, so each compile that a first draw sets off is charged to the right program. Posts to /dump/firstdraw.json */
(() => {
  const SK = window.SK, proto = WebGL2RenderingContext.prototype, name = new WeakMap(), rows = (window.__first = []), seen = new Set(), ids = new WeakMap(); let nid = 1, cur = null, fb = null, t00 = performance.now();
  const Base = SK.Program; SK.Program = class extends Base { constructor(gl, vs, fs, n) { super(gl, vs, fs, n); name.set(this.p, this.name + ' #' + (nid++)); } };
  const up = proto.useProgram; proto.useProgram = function (p) { cur = p; return up.call(this, p); };
  const bf = proto.bindFramebuffer; proto.bindFramebuffer = function (t, f) { if (t !== this.READ_FRAMEBUFFER) fb = f; return bf.call(this, t, f); };
  const sig = new WeakMap(), db = proto.drawBuffers; proto.drawBuffers = function (a) { if (fb) sig.set(fb, a.map((x) => (x === this.NONE ? 'N' : x === this.BACK ? 'B' : x - this.COLOR_ATTACHMENT0)).join('')); return db.call(this, a); };
  const id = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, nid++); return ids.get(o); };
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = proto[n]; proto[n] = function (...a) {
    if (window.__firstOff || !cur) return f.apply(this, a);
    const vao = this.getParameter(this.VERTEX_ARRAY_BINDING), key = id(cur) + '|' + (fb ? sig.get(fb) || 'default' : 'canvas') + '|' + id(vao); if (seen.has(key)) return f.apply(this, a); seen.add(key);
    this.finish(); const t0 = performance.now(), v = f.apply(this, a); this.finish(); const ms = performance.now() - t0;
    if (ms > 20) rows.push([name.get(cur) || '?', fb ? sig.get(fb) || 'default' : 'canvas', Math.round(ms), Math.round((t0 - t00) / 1000), n]); return v; }; }
  const t = setInterval(() => { const k = window.__sk; if (!k) return; clearInterval(t); window.__firstOff = true; if (k.hold) k.hold(true);
    fetch('/dump/firstdraw.json', { method: 'POST', body: JSON.stringify({ ready: !!k.ready, errors: k.errors, timings: k.timings, rows }) }).then(() => { document.title = 'first draws ' + rows.length; }); }, 200);
})();
