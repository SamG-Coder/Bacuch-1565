// strips what the preprocessor would strip: flag #defines with #ifdef / #ifndef / #else / #endif
module.exports = (src) => { const def = new Set(), out = [], st = []; for (const l of src.split('\n')) { const t = l.trim(); let m;
  if ((m = /^#\s*(ifdef|ifndef)\s+(\w+)/.exec(t))) { const on = def.has(m[2]) === (m[1] === 'ifdef'); st.push({ on, live: st.every((s) => s.on) }); continue; }
  if (/^#\s*if\b/.test(t)) { st.push({ on: true, live: st.every((s) => s.on), unknown: true }); continue; }
  if (/^#\s*else/.test(t)) { const s = st[st.length - 1]; if (!s.unknown) s.on = !s.on; continue; }
  if (/^#\s*endif/.test(t)) { st.pop(); continue; }
  if (!st.every((s) => s.on)) continue;
  if ((m = /^#\s*define\s+(\w+)/.exec(t))) def.add(m[1]);
  out.push(l); } return out.join('\n'); };
