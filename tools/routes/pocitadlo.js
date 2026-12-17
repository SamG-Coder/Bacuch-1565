/* Runs before the page: a thin coat over WebGL that counts what the game asks of it, and what its memory holds (an estimate from the sizes asked for; the browser's own copies are not in it).
   It costs a little itself, so times are never taken with it on. */
(() => {
  const P = WebGL2RenderingContext.prototype, n = { draws: 0, programs: 0, textures: 0, targets: 0, states: 0, uniforms: 0, uploads: 0, uploadKB: 0, asks: 0 }, live = new Map(); let vram = 0, peak = 0, unit = 0; const on = {};
  const fat = (g, f) => ({ [g.RGBA16F]: 8, [g.RGBA32F]: 16, [g.RGBA32UI]: 16, [g.RGBA16UI]: 8, [g.RG16F]: 4, [g.RG32F]: 8, [g.R16F]: 2, [g.R32F]: 4, [g.R8]: 1, [g.RG8]: 2, [g.R16UI]: 2, [g.RGB16F]: 8, [g.DEPTH_COMPONENT16]: 2, [0x83F3]: 1, [0x83F2]: 1, [0x8C4F]: 1, [0x83F1]: 0.5, [0x83F0]: 0.5, [0x93B0]: 1 }[f] || 4);
  const keep = (o, b) => { if (!o) return; vram += b - (live.get(o) || 0); live.set(o, b); if (vram > peak) peak = vram; }, drop = (o) => { if (live.has(o)) { vram -= live.get(o); live.delete(o); } };
  const coat = (name, f) => { const d = P[name]; if (!d) return; P[name] = function (...a) { f(this, a); return d.apply(this, a); }; };
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) coat(k, () => { n.draws++; });
  for (const k of Object.getOwnPropertyNames(P)) { if (/^uniform\d|^uniformMatrix/.test(k)) coat(k, () => { n.uniforms++; }); if (/^(enable|disable|blend|depth|cull|colorMask|stencil|scissor|viewport|polygonOffset|vertexAttrib|drawBuffers|bindVertexArray)/.test(k)) coat(k, () => { n.states++; }); if (/^(getError|getParameter|readPixels|getBufferSubData|finish|checkFramebufferStatus|getProgramParameter|getUniformLocation)$/.test(k)) coat(k, () => { n.asks++; }); }
  coat('useProgram', () => { n.programs++; }); coat('bindFramebuffer', () => { n.targets++; }); coat('activeTexture', (g, a) => { unit = a[0]; });
  const box = (g, t) => unit + ':' + (t >= g.TEXTURE_CUBE_MAP_POSITIVE_X && t <= g.TEXTURE_CUBE_MAP_NEGATIVE_Z ? g.TEXTURE_CUBE_MAP : t);
  coat('bindTexture', (g, a) => { n.textures++; on[unit + ':' + a[0]] = a[1]; });
  const size = (a, i) => (typeof a[i] === 'number' ? a[i] : a[i] ? (a[i].byteLength || 0) : 0);
  coat('texStorage2D', (g, a) => { let b = 0; for (let l = 0; l < a[1]; l++) b += Math.max(1, a[3] >> l) * Math.max(1, a[4] >> l); keep(on[box(g, a[0])], b * fat(g, a[2]) * (a[0] === g.TEXTURE_CUBE_MAP ? 6 : 1)); });
  coat('texStorage3D', (g, a) => { let b = 0; for (let l = 0; l < a[1]; l++) b += Math.max(1, a[3] >> l) * Math.max(1, a[4] >> l) * (a[0] === g.TEXTURE_3D ? Math.max(1, a[5] >> l) : a[5]); keep(on[box(g, a[0])], b * fat(g, a[2])); });
  const flat = (g, a) => { const o = a.length > 6; return [o ? a[3] : a[5] && a[5].width || 0, o ? a[4] : a[5] && a[5].height || 0]; };
  coat('texImage2D', (g, a) => { const [w, h] = flat(g, a); n.uploads++; n.uploadKB += w * h * 4 / 1024; if (a[1] === 0) keep(on[box(g, a[0])], w * h * fat(g, a[2]) * 4 / 3); }); coat('texImage3D', (g, a) => { if (a[1] === 0) keep(on[box(g, a[0])], a[3] * a[4] * a[5] * fat(g, a[2])); });
  coat('texSubImage2D', (g, a) => { n.uploads++; n.uploadKB += (typeof a[4] === 'number' && a.length > 7 ? a[4] * a[5] * 4 : 0) / 1024; }); coat('texSubImage3D', (g, a) => { n.uploads++; n.uploadKB += a[5] * a[6] * a[7] * 4 / 1024; });
  coat('deleteTexture', (g, a) => drop(a[0])); const buf = {}; let elements = null;
  coat('bindBuffer', (g, a) => { buf[a[0]] = a[1]; }); coat('bindBufferBase', (g, a) => { buf[a[0]] = a[2]; });
  coat('bufferData', (g, a) => { const b = a.length > 4 && a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : size(a, 1); n.uploads++; if (typeof a[1] !== 'number') n.uploadKB += b / 1024; keep(buf[a[0]], b); }); coat('bufferSubData', (g, a) => { n.uploads++; n.uploadKB += (a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : size(a, 2)) / 1024; }); coat('deleteBuffer', (g, a) => drop(a[0]));
  let rb = null; coat('bindRenderbuffer', (g, a) => { rb = a[1]; }); coat('renderbufferStorage', (g, a) => keep(rb, a[2] * a[3] * fat(g, a[1]))); coat('renderbufferStorageMultisample', (g, a) => keep(rb, Math.max(1, a[1]) * a[3] * a[4] * fat(g, a[2]))); coat('deleteRenderbuffer', (g, a) => drop(a[0]));
  window.__gl = { read: () => Object.assign({ vram, peak }, n), zero: () => { for (const k in n) n[k] = 0; } };
})();
