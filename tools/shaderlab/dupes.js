// node dupes.js file.glsl : calls written twice with the very same arguments inside one function (each is pasted into the program again)
const s = require('./pre.js')(require('fs').readFileSync(process.argv[2], 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const re = /(?:^|\n)\s*(?:[a-zA-Z_]\w*\s+)+?([a-zA-Z_]\w*)\s*\(([^;{}]*)\)\s*\{/g, fns = {}; let m;
while ((m = re.exec(s))) { if (['if', 'for', 'while', 'switch'].includes(m[1])) continue; let d = 1, j = re.lastIndex; while (d && j < s.length) { const c = s[j++]; if (c === '{') d++; else if (c === '}') d--; } fns[m[1]] = (fns[m[1]] || '') + s.slice(re.lastIndex, j); re.lastIndex = j; }
const size = {}; for (const n in fns) size[n] = fns[n].length;
for (const n in fns) { const b = fns[n], seen = {}; const call = /\b(sk_\w+|tr_\w+|mirror)\s*\(/g; let c;
  while ((c = call.exec(b))) { if (!fns[c[1]] || size[c[1]] < 250) continue; let d = 1, j = call.lastIndex; while (d && j < b.length) { const ch = b[j++]; if (ch === '(') d++; else if (ch === ')') d--; } const text = b.slice(c.index, j).replace(/\s+/g, ' '); seen[text] = (seen[text] || 0) + 1; }
  for (const t in seen) if (seen[t] > 1) console.log(`${n}: x${seen[t]}  ${t.slice(0, 150)}`); }
