// node calltree.js file.glsl : for the shader's main, how big every function becomes once everything it calls is pasted into it (what the HLSL compiler does), and who multiplies what
const s = require('./pre.js')(require('fs').readFileSync(process.argv[2], 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const re = /(?:^|\n)\s*(?:[a-zA-Z_]\w*\s+)+?([a-zA-Z_]\w*)\s*\(([^;{}]*)\)\s*\{/g, fns = {}; let m;
while ((m = re.exec(s))) { if (['if', 'for', 'while', 'switch'].includes(m[1])) continue; let d = 1, j = re.lastIndex; while (d && j < s.length) { const c = s[j++]; if (c === '{') d++; else if (c === '}') d--; } (fns[m[1]] = fns[m[1]] || []).push(s.slice(re.lastIndex, j)); re.lastIndex = j; }
const names = Object.keys(fns), body = (n) => fns[n].join('\n'), calls = {};
for (const n of names) { calls[n] = {}; const b = body(n); for (const k of names) { if (k === n) continue; const c = (b.match(new RegExp('\\b' + k + '\\s*\\(', 'g')) || []).length; if (c) calls[n][k] = c; } }
const memo = {}, size = (n, seen = []) => { if (memo[n] !== undefined) return memo[n]; if (seen.includes(n)) return 0; let t = body(n).length / fns[n].length; for (const k in calls[n]) t += calls[n][k] * size(k, seen.concat(n)); return (memo[n] = t); };
const reach = {}, walk = (n, mult) => { reach[n] = (reach[n] || 0) + mult; for (const k in calls[n]) walk(k, mult * calls[n][k]); };
walk('main', 1); console.log('main expands to', Math.round(size('main') / 1000), 'KB of source;', Object.keys(reach).length, 'functions reachable of', names.length);
const rows = Object.keys(reach).map((n) => [n, reach[n], Math.round(body(n).length / fns[n].length), Math.round(size(n)), Math.round(reach[n] * body(n).length / fns[n].length), (body(n).match(/\bfor\s*\(/g) || []).length]).sort((a, b) => b[4] - a[4]);
console.log('name  timesPasted  ownSize  expandedSize  own*times  loops'); for (const r of rows.slice(0, Number(process.argv[3] || 30))) console.log(r.join('  '));
if (process.argv[4]) { const n = process.argv[4]; console.log('\n' + n + ' calls:', JSON.stringify(calls[n])); }
