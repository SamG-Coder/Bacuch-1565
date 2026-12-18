// node tools/shaderlab/recalltest.js src/core/01-gl.js
// The remembering of shader texts (01-gl), run against a made-up WebGL and a made-up IndexedDB: two visits, the second with one text changed.
const fs = require('fs'), src = fs.readFileSync(process.argv[2], 'utf8'), db = new Map(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const indexedDB = { open() { const o = {}; setTimeout(() => { o.result = { createObjectStore() {}, close() {}, transaction() { const t = {}; t.objectStore = () => ({ get(k) { const r = { result: undefined }; setTimeout(() => { r.result = db.get(k); t.oncomplete(); }, 1); return r; }, put(v, k) { const r = {}; setTimeout(() => { db.set(k, JSON.parse(JSON.stringify(v))); t.oncomplete(); }, 1); return r; } }); return t; } }; if (o.onupgradeneeded) o.onupgradeneeded(); o.onsuccess(); }, 1); return o; } };
const visit = async (texts, search = '') => {
  const log = { made: 0, deleted: 0, most: 0 }, live = new Set();
  const gl = new Proxy({ COMPLETION: 0x91B1, LINK_STATUS: 1, ACTIVE_UNIFORMS: 2, INVALID_INDEX: -1,
    getExtension: (n) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91B1 } : null), isContextLost: () => false, createShader: () => ({}), shaderSource() {}, compileShader() {}, attachShader() {}, flush() {}, deleteShader() {},
    createProgram() { const p = { at: Date.now(), ms: 60 }; log.made++; live.add(p); log.most = Math.max(log.most, [...live].filter((q) => Date.now() - q.at < q.ms).length); return p; }, linkProgram() {}, deleteProgram(p) { log.deleted++; live.delete(p); },
    getProgramParameter: (p, what) => (what === 0x91B1 ? Date.now() - p.at >= p.ms : what === 2 ? 0 : true), getUniformBlockIndex: () => -1 }, { get: (t, k) => (k in t ? t[k] : () => null) });
  const window = { SK: { PROFILE: { key: 'mobil' }, CARD: '' }, indexedDB }, location = { search }, navigator = { hardwareConcurrency: 12 };
  new Function('window', 'location', 'navigator', 'indexedDB', 'setTimeout', 'performance', src)(window, location, navigator, indexedDB, setTimeout, performance);
  const P = window.SK.Program; if (search === '?expect') P.expect(texts[2][1], texts[2][2], 'said beforehand'); const recalled = await P.recall(gl); await sleep(250);      /* the valley loads for a while */
  const programs = texts.map(([n, v, f]) => new P(gl, v, f, n)); await P.settle(gl); const said = P.remember(); await sleep(2200);
  return { recalled, said, made: log.made, deleted: log.deleted, most: log.most, same: programs.every((p) => p.p && p.names) };
};
(async () => {
  const texts = Array.from({ length: 14 }, (_, i) => ['p' + i, 'void main(){} // v' + (i % 3), 'void main(){ /* ' + 'x'.repeat(i * 50) + ' */ }']);
  texts.push(['twin', texts[3][1], texts[3][2]]);      /* two programs with one text */
  const a = await visit(texts); console.log('first visit ', JSON.stringify(a));
  const b = await visit(texts); console.log('second visit', JSON.stringify(b));
  const changed = texts.map((t) => t.slice()); changed[5][2] += ' // changed'; changed.pop();
  const c = await visit(changed); console.log('one changed ', JSON.stringify(c));
  const d = await visit(changed, '?recall=0'); console.log('?recall=0   ', JSON.stringify(d));
  db.clear(); const e = await visit(texts, '?expect'); console.log('expect, first visit', JSON.stringify(e));
  const ok = a.recalled === 0 && a.said.given === 0 && a.made === 15 && b.recalled === 15 && b.said.given === 14 /* the twin's text is made once beforehand, its second program when asked */ && b.made === 15 && b.deleted === 0 && b.most <= 6 && c.said.given === 13 && c.made === 15 && c.deleted === 1 && e.recalled === 0 && e.said.given === 1 && e.made === 15 && e.same && d.recalled === 0 && d.made === 14 && [a, b, c, d].every((x) => x.same);
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
