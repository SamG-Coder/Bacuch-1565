/* An --extra script for build.mjs: times the first draw of every (program, framebuffer set-up, vertex array) with a hard wait, so whatever a first draw
   sets off is charged to the right program. gl.finish() does not wait in Chrome, so the wait is a one-pixel read from a framebuffer of its own.
   Each row: [program, draw buffers, ms the card still owed BEFORE this draw, ms this draw took, seconds since the page began, call]. Posts /dump/firstdraw.json */
(() => {
  const SK = window.SK, proto = WebGL2RenderingContext.prototype, name = new WeakMap(), rows = (window.__first = []), seen = new Set(), ids = new WeakMap(); let nid = 1, cur = null, fbDraw = null, fbRead = null, pack = null, mine = null; const t00 = performance.now();
  const Base = SK.Program; SK.Program = class extends Base { constructor(gl, vs, fs, n) { super(gl, vs, fs, n); name.set(this.p, this.name + ' #' + (nid++)); } };
  const up = proto.useProgram; proto.useProgram = function (p) { cur = p; return up.call(this, p); };
  const bf = proto.bindFramebuffer; proto.bindFramebuffer = function (t, f) { if (t !== this.READ_FRAMEBUFFER) fbDraw = f; if (t !== this.DRAW_FRAMEBUFFER) fbRead = f; return bf.call(this, t, f); };
  const bb = proto.bindBuffer; proto.bindBuffer = function (t, b) { if (t === this.PIXEL_PACK_BUFFER) pack = b; return bb.call(this, t, b); };
  const sig = new WeakMap(), db = proto.drawBuffers; proto.drawBuffers = function (a) { if (fbDraw) sig.set(fbDraw, a.map((x) => (x === this.NONE ? 'N' : x === this.BACK ? 'B' : x - this.COLOR_ATTACHMENT0)).join('')); return db.call(this, a); };
  const id = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, nid++); return ids.get(o); }, px = new Uint8Array(4);
  const wait = (gl) => {
    if (!mine) { const unit = gl.getParameter(gl.ACTIVE_TEXTURE), was = gl.getParameter(gl.TEXTURE_BINDING_2D), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); mine = gl.createFramebuffer(); bf.call(gl, gl.READ_FRAMEBUFFER, mine); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindTexture(gl.TEXTURE_2D, was); gl.activeTexture(unit); }
    bf.call(gl, gl.READ_FRAMEBUFFER, mine); if (pack) bb.call(gl, gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (pack) bb.call(gl, gl.PIXEL_PACK_BUFFER, pack); bf.call(gl, gl.READ_FRAMEBUFFER, fbRead);
  };
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = proto[n]; proto[n] = function (...a) {
    if (window.__firstOff || !window.__firstOn || !cur) return f.apply(this, a);
    const vao = this.getParameter(this.VERTEX_ARRAY_BINDING), layout = fbDraw ? sig.get(fbDraw) || 'default' : 'canvas', key = id(cur) + '|' + layout + '|' + id(vao); if (seen.has(key)) return f.apply(this, a); seen.add(key);
    const t0 = performance.now(); wait(this); const t1 = performance.now(), v = f.apply(this, a); wait(this); const t2 = performance.now();
    if (t1 - t0 > 20 || t2 - t1 > 20) rows.push([name.get(cur) || '?', layout, Math.round(t1 - t0), Math.round(t2 - t1), Math.round((t0 - t00) / 1000), n]); return v; }; }
  /* only the first pictures are of interest: the loader says when they begin */
  const t = setInterval(() => { const l = document.getElementById('loaderText'); if (l && /Opening the gates/.test(l.textContent)) window.__firstOn = true; const k = window.__sk; if (!k) return; clearInterval(t); window.__firstOff = true; if (k.hold) k.hold(true);
    fetch('/dump/firstdraw.json', { method: 'POST', body: JSON.stringify({ ready: !!k.ready, errors: k.errors, timings: k.timings, draws: seen.size, rows }) }).then(() => { document.title = 'first draws ' + rows.length + ' of ' + seen.size; }); }, 50);
})();
