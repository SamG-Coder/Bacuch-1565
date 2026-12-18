/* Scratch: collects the source of every shader program the game makes, WITHOUT compiling any of them (so the card has nothing to do), and posts the list to /dump/shaders.json */
(() => {
  const SK = window.SK, list = (window.__shaders = []), proto = WebGL2RenderingContext.prototype;
  proto.compileShader = function () {}; proto.linkProgram = function () {};
  const gp = proto.getProgramParameter; proto.getProgramParameter = function (p, what) { if (what === this.LINK_STATUS) return true; if (what === this.ACTIVE_UNIFORMS) return 0; if (what === 0x91B1) return true; return gp.call(this, p, what); };
  proto.getShaderParameter = function () { return true; }; proto.getUniformBlockIndex = function () { return this.INVALID_INDEX; };
  proto.useProgram = function () {}; for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) proto[n] = function () {};
  const Base = SK.Program;
  SK.Program = class extends Base { constructor(gl, vs, fs, name) { super(gl, vs, fs, name); list.push({ name: this.name, vs: SK.GLSL_HEAD + vs, fs: SK.GLSL_HEAD + fs, at: Math.round(performance.now()) }); } };
  const t = setInterval(() => { const k = window.__sk; if (!k) return; clearInterval(t); setTimeout(() => { if (k.hold) k.hold(true); const body = JSON.stringify({ ready: !!k.ready, errors: k.errors, profile: SK.PROFILE && SK.PROFILE.name, programs: list }); fetch('/dump/shaders.json', { method: 'POST', body }).then(() => { window.__dumped = list.length; document.title = 'dumped ' + list.length; }); }, 1500); }, 200);
})();
