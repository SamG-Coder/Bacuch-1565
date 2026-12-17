/* Thin WebGL2 helpers: programs with typed uniform setters, buffers, textures. */
(() => {
  'use strict';
  const SK = window.SK;

  SK.GLSL_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
precision highp sampler2DArrayShadow;
precision highp samplerCube;
`;

  const numbered = (src) => src.split('\n').map((l, i) => `${String(i + 1).padStart(4)} ${l}`).join('\n');

  /* A program is only handed to the driver here. Nobody asks how it went until it is first used or until settle() at the end of
     loading: asking at once makes the driver finish one before it may start the next, and it can do several side by side */
  const born = [];
  SK.Program = class {
    constructor(gl, vs, fs, name) {
      this.gl = gl;
      this.name = name || 'program';
      const compile = (type, body) => { const src = SK.GLSL_HEAD + body, s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return { s, src }; };
      const p = this.p = gl.createProgram();
      this.parts = [compile(gl.VERTEX_SHADER, vs), compile(gl.FRAGMENT_SHADER, fs)];
      for (const q of this.parts) gl.attachShader(p, q.s);
      gl.linkProgram(p);
      this.names = null; born.push(this);
      if (SK.oneByOne) this.finish();      /* ?shaders=one: as it was before, for comparing */
    }
    /* did it work, and what are its numbers called */
    finish() {
      if (this.names) return;
      const gl = this.gl, p = this.p, parts = this.parts; this.parts = null; this.names = new Map(); born.splice(born.indexOf(this), 1);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
        this.p = null;      /* drawing with it draws nothing */
        for (const q of parts) if (!gl.getShaderParameter(q.s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(q.s); console.error(`Shader "${this.name}" failed:\n${log}\n${numbered(q.src)}`); throw new Error(`shader ${this.name}: ${log}`); }
        throw new Error(`link ${this.name}: ${gl.getProgramInfoLog(p)}`);
      }
      for (const q of parts) gl.deleteShader(q.s);      /* the program keeps what it needs */
      { const b = gl.getUniformBlockIndex(p, 'SkRooms'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0); }      /* the light of the rooms (06e) */
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        const key = info.name.replace(/\[0\]$/, '');
        if (info.name.startsWith('uProbe')) continue; const loc = gl.getUniformLocation(p, info.name);
        if (loc !== null) this.names.set(key, { loc, type: info.type, size: info.size });
      }
    }
    /* waits, without holding the page up, until the driver is through with all of them; gives back what went wrong */
    static async settle(gl) {
      const ext = gl.getExtension('KHR_parallel_shader_compile'), wrong = [];
      while (ext && !gl.isContextLost() && born.some((q) => !gl.getProgramParameter(q.p, ext.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 4));
      for (const q of born.slice()) try { q.finish(); } catch (e) { wrong.push(e); }
      return wrong;
    }
    get u() { if (!this.names) this.finish(); return this.names; }
    use() { if (!this.names) this.finish(); this.gl.useProgram(this.p); return this; }
    has(name) { return this.u.has(name); }
    /* set(name, value): the GL type is looked up, unknown names are ignored */
    set(name, v) {
      const info = this.u.get(name);
      if (!info) return this;
      const gl = this.gl, { loc, type } = info;
      switch (type) {
        case gl.FLOAT: if (typeof v === 'number') gl.uniform1f(loc, v); else gl.uniform1fv(loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(loc, false, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(loc, false, v); break;
        case gl.INT_VEC2: gl.uniform2iv(loc, v); break;
        case gl.INT_VEC3: gl.uniform3iv(loc, v); break;
        case gl.INT_VEC4: gl.uniform4iv(loc, v); break;
        case gl.UNSIGNED_INT: if (typeof v === 'number') gl.uniform1ui(loc, v); else gl.uniform1uiv(loc, v); break;
        default: if (typeof v === 'number' || typeof v === 'boolean') gl.uniform1i(loc, v); else gl.uniform1iv(loc, v);
      }
      return this;
    }
  };

  /* ?mem=1 only: what every live buffer and texture takes, and which module asked for it */
  SK.memoryLedger = (gl) => {
    const live = new Map(), bound = {}, unit = { n: 0 }, wrap = (name, f) => { const d = gl[name].bind(gl); gl[name] = (...a) => { const q = d(...a); f(a, q); return q; }; };
    const who = () => { const l = (new Error().stack || '').split('\n').slice(3).map((x) => (/at (?:async )?([\w.$<>\[\] ]+)? ?\(?.*?:(\d+):\d+\)?$/.exec(x.trim()) || []).slice(1, 3).join('@')).filter(Boolean); return l.slice(0, 4).join(' < '); };
    const FAT = { [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.RGBA32UI]: 16, [gl.RG16F]: 4, [gl.RG32F]: 8, [gl.R16F]: 2, [gl.R8]: 1, [gl.RG8]: 2, [gl.RGB16F]: 8, [gl.R11F_G11F_B10F]: 4, [gl.DEPTH_COMPONENT32F]: 4, [gl.DEPTH_COMPONENT24]: 4, [gl.DEPTH_COMPONENT16]: 2 }, bytes = (f) => FAT[f] || 4;
    const add = (o, size, tag) => { if (o) live.set(o, { size, tag, by: who() }); };
    wrap('bindBuffer', (a) => { bound[a[0]] = a[1]; }); wrap('bindVertexArray', () => { bound[gl.ELEMENT_ARRAY_BUFFER] = null; });
    wrap('bufferData', (a) => add(bound[a[0]], typeof a[1] === 'number' ? a[1] : a[1] ? a[1].byteLength : 0, 'buffer')); wrap('deleteBuffer', (a) => live.delete(a[0]));
    wrap('activeTexture', (a) => { unit.n = a[0]; }); wrap('bindTexture', (a) => { bound[unit.n + ':' + a[0]] = a[1]; }); const tex = (t) => bound[unit.n + ':' + (t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? gl.TEXTURE_CUBE_MAP : t)];
    wrap('texStorage2D', (a) => add(tex(a[0]), a[3] * a[4] * bytes(a[2]) * (a[1] > 1 ? 4 / 3 : 1) * (a[0] === gl.TEXTURE_CUBE_MAP ? 6 : 1), 'texture ' + a[3] + 'x' + a[4])); wrap('texStorage3D', (a) => add(tex(a[0]), a[3] * a[4] * a[5] * bytes(a[2]) * (a[1] > 1 ? 4 / 3 : 1), 'texture ' + a.slice(3, 6).join('x')));
    wrap('texImage2D', (a) => { if (a[1] === 0) { const w = a.length > 6 ? a[3] : a[5].width, h = a.length > 6 ? a[4] : a[5].height; add(tex(a[0]), w * h * bytes(a[2]), 'texture ' + w + 'x' + h); } }); wrap('texImage3D', (a) => { if (a[1] === 0) add(tex(a[0]), a[3] * a[4] * a[5] * bytes(a[2]), 'texture ' + a.slice(3, 6).join('x')); }); wrap('deleteTexture', (a) => live.delete(a[0]));
    wrap('bindRenderbuffer', (a) => { bound.rb = a[1]; }); wrap('renderbufferStorage', (a) => add(bound.rb, a[2] * a[3] * bytes(a[1]), 'renderbuffer')); wrap('renderbufferStorageMultisample', (a) => add(bound.rb, a[1] * a[3] * a[4] * bytes(a[2]), 'renderbuffer')); wrap('deleteRenderbuffer', (a) => live.delete(a[0]));
    SK.memory = () => { const by = {}; let all = 0; for (const v of live.values()) { const k = v.tag.split(' ')[0] + ' ' + v.by, e = by[k] = by[k] || { mb: 0, n: 0, tag: v.tag }; e.mb += v.size / 1048576; e.n++; all += v.size / 1048576; } return { all: Math.round(all), list: Object.entries(by).sort((x, y) => y[1].mb - x[1].mb).slice(0, 26).map(([k, v]) => `${v.mb.toFixed(0)} MB  x${v.n}  ${v.tag}  ${k}`) }; };
  };

  SK.glx = {
    context(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) return null;
      if (!gl.getExtension('EXT_color_buffer_float')) return null;
      gl.getExtension('OES_texture_float_linear');
      /* What is the same over a whole triangle ("flat") WebGL takes from its last corner, Metal from its first: to keep the rule
         the browser writes every index list anew for every draw, here some hundred and seventy megabytes a picture. Told that the first will do, it draws
         straight from what lies on the card. Nothing here differs from corner to corner */
      { const p = /[?&]oldflat=1/.test(location.search) ? null : gl.getExtension('WEBGL_provoking_vertex'); if (p) p.provokingVertexWEBGL(p.FIRST_VERTEX_CONVENTION_WEBGL); SK.firstCorner = !!p; }
      gl.getExtension('KHR_parallel_shader_compile'); SK.oneByOne = /[?&]shaders=one/.test(location.search);
      if (/[?&]mem=1/.test(location.search)) SK.memoryLedger(gl);
      return gl;
    },
    buffer(gl, data, usage, target) {
      const b = gl.createBuffer();
      const t = target || gl.ARRAY_BUFFER;
      gl.bindBuffer(t, b);
      gl.bufferData(t, data, usage || gl.STATIC_DRAW);
      return b;
    },
    /* opts: target, internal, format, type, width, height, depth, data, filter, wrap, mips, compare */
    texture(gl, o) {
      const target = o.target || gl.TEXTURE_2D;
      const tex = gl.createTexture();
      gl.bindTexture(target, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      const internal = o.internal || gl.RGBA8, format = o.format || gl.RGBA, type = o.type || gl.UNSIGNED_BYTE;
      if (target === gl.TEXTURE_3D || target === gl.TEXTURE_2D_ARRAY) {
        gl.texImage3D(target, 0, internal, o.width, o.height, o.depth, 0, format, type, o.data || null);
      } else if (o.source) gl.texImage2D(target, 0, internal, format, type, o.source);
      else gl.texImage2D(target, 0, internal, o.width, o.height, 0, format, type, o.data || null);
      const filter = o.filter || gl.LINEAR, wrap = o.wrap || gl.CLAMP_TO_EDGE;
      if (o.mips) gl.generateMipmap(target);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? (filter === gl.NEAREST ? gl.NEAREST_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_LINEAR) : filter);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
      if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
      if (o.compare) {
        gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      }
      return tex;
    },
    framebuffer(gl, setup) {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      setup(f);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('framebuffer incomplete 0x' + status.toString(16));
      return f;
    },
  };

  /* one triangle covering the screen, no vertex buffers needed */
  SK.GLSL_FULLSCREEN_VS = `
out vec2 vUv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
})();
