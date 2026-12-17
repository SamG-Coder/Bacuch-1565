/* Proof: every part of the light can be switched off by name, and every step of the picture tells what it cost the card.
     ?off=bounce,ao        parts left out from the start; __sk.flag('ao', false) in play
     ?prof=1 or the P key  a small table on the screen; __sk.prof(n) averages n whole pictures and gives it back
   Times come from the card's own clock (EXT_disjoint_timer_query_webgl2) or, on Apple chips, from waiting for each step.
   The clock stands still between the pieces a picture is drawn in. Nothing of this runs unless it is asked for */
(() => {
  'use strict';
  const SK = window.SK;
  /* name: what goes away without it */
  SK.FLAG_NAMES = { agx: 'the AgX film curve (without it: ACES alone)', bounce: 'light thrown back by ground and walls, and the sky seen from each place', ao: 'shade in corners', contact: 'short shadows close to things', canopy: 'sun through the crowns: spots and green light', glow: 'leaves lit from behind', air: 'haze, mist and shafts', beams: 'the stronger part of shafts in woods', clouds: 'shadows of clouds', valley: 'hills that darken far valleys and their air', grassShadow: 'shadows of grass', motes: 'dust and pollen in the sun', bloom: 'glow round bright things', flare: 'the eye dazzled by the sun' };
  const off = new Set(); SK.on = (n) => !off.has(n);
  SK.flag = (n, on) => { if (!(n in SK.FLAG_NAMES)) throw new Error('no such part: ' + n); if (on === false) off.add(n); else off.delete(n); return [...off]; };
  for (const n of (new URLSearchParams(window.location.search).get('off') || '').split(',')) if (n in SK.FLAG_NAMES) off.add(n);

  SK.createProfiler = (gl) => {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), info = gl.getExtension('WEBGL_debug_renderer_info'), card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    /* Apple's chips work on several steps at once and their clock counts each from its first stroke to its last: added up,
       one picture came to ten. There every step is waited for instead. It costs a little of its own, so it is measured first */
    const waits = !ext || /Apple/.test(card), spare = [], waiting = [], px = new Uint8Array(4); let tris = new Map(), from_ = 0, counter = null; let on = false, name = '', open = null, sums = new Map(), pictures = 0, since = 0, own = 0, fb = null, turn_ = 0;
    const settle = () => { if (!fb) { const was = gl.getParameter(gl.FRAMEBUFFER_BINDING), rb = gl.createRenderbuffer(); fb = gl.createFramebuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, was); }
      /* the point is painted anew each time: one that nothing has touched can be read without waiting for anybody */
      const r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), d = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), m = gl.getParameter(gl.COLOR_WRITEMASK), cut = gl.isEnabled(gl.SCISSOR_TEST); if (cut) gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.clearBufferfv(gl.COLOR, 0, [(turn_ = (turn_ + 1) % 200) / 255, 0, 0, 1]); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, d); gl.colorMask(...m); if (cut) gl.enable(gl.SCISSOR_TEST); return performance.now(); };
    const add = (k, v) => sums.set(k, (sums.get(k) || 0) + v);
    const stop = () => { if (!open) return; if (waits) add(open.name, Math.max(0, settle() - since - own)); else { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(open); } open = null; };
    const start = () => { if (!on || open || !name) return; if (waits) { since = settle(); open = { name }; return; } const q = spare.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); open = { q, name }; };
    const poll = () => { if (waits) return; if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { for (const w of waiting) spare.push(w.q); waiting.length = 0; return; } while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const w = waiting.shift(); add(w.name, gl.getQueryParameter(w.q, gl.QUERY_RESULT) / 1e6); spare.push(w.q); } };
    return {
      can: true, waits, card, get on() { return on; },
      set(v) { stop(); on = !!v; name = ''; sums = new Map(); pictures = 0; if (on && waits) { settle(); const t0 = performance.now(); for (let i = 0; i < 20; i++) settle(); own = (performance.now() - t0) / 20; } },
      mark(n) { if (!on) return; stop(); if (counter) { const c = counter(); if (c < from_) from_ = 0; if (name) tris.set(name, (tris.get(name) || 0) + c - from_); from_ = c; } name = n; start(); },
      set count(f) { counter = f; }, pause() { if (on) stop(); }, resume() { if (on) start(); },
      around(n, f) { if (!on) return f(); const was = name; stop(); name = n; start(); const v = f(); stop(); name = was; return v; },
      picture() { if (on) { pictures++; stop(); name = ''; } poll(); },
      poll, left: () => waiting.length,
      table() { const n = Math.max(1, pictures), out = {}; for (const [k, v] of sums) out[k] = +(v / n).toFixed(2); return { pictures, tri: Object.fromEntries([...tris].filter((e) => e[1] > 0).map(([k, v]) => [k, Math.round(v / n)])), ms: out, sum: +Object.entries(out).filter((e) => e[0] !== 'show').reduce((a, e) => a + e[1], 0).toFixed(1) }; },
      clear() { sums = new Map(); pictures = 0; tris = new Map(); from_ = 0; },
    };
  };
})();
