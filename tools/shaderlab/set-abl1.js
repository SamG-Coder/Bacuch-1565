/* What each part of the light program costs to compile: the same program with one function at a time emptied. For measuring only: these change the picture */
(() => {
  const stub = (fs, head, body) => { const re = new RegExp('\\n[ \\t]*' + head.replace(/[()\[\]]/g, '\\$&').replace(/ +/g, '\\s+') + '\\s*\\{'), m = re.exec(fs); if (!m) throw new Error('not found: ' + head); let d = 1, j = m.index + m[0].length; while (d) { const c = fs[j++]; if (c === '{') d++; else if (c === '}') d--; } return fs.slice(0, m.index + m[0].length) + ' ' + body + ' }' + fs.slice(j); };
  const S = (head, body) => (fs) => stub(fs, head, body), both = (...f) => (fs) => f.reduce((s, g) => g(s), fs);
  const surf = S('vec3 sk_surfaceShadowed(SKSurface s, float shadow)', 'return s.albedo * shadow;'), fog = S('vec3 sk_fog(vec3 col, vec3 P)', 'return col;'), wet = S('void sk_wetten(inout SKSurface s, float open_)', ''), amb = S('vec3 sk_ambient(SKWorld w, vec3 P, vec3 n)', 'return vec3(0.1) + n * 0.01;');
  const looks = S('float sk_shadowLooks(vec3 P, vec3 Ng, float taps)', 'return 1.0;'), mir = S('vec4 mirror(vec3 P, vec3 R)', 'return vec4(0.0);');
  window.SET = [['whole', (fs) => fs], ['no surfaceShadowed', surf], ['no fog', fog], ['no wetten', wet], ['no ambient', amb], ['no shadowLooks', looks], ['no mirror', mir], ['no surface, fog, looks, mirror', both(surf, fog, looks, mir)]];
})();
