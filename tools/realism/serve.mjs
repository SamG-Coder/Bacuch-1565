// The comparing page, for this computer only: node tools/realism/serve.mjs [port]
// The owner's pictures and our renders lie outside the project (WORK); nothing of them is copied in.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync, statSync } from 'node:fs'; import { resolve, dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), WORK = process.env.WORK || join((await import('node:os')).tmpdir(), 'bacuch'), PORT = +(process.argv[2] || process.env.PORT || 5191);
const ROOTS = { '/shots/': join(WORK, 'shots'), '/ref/': join(WORK, 'ref'), '/runs/': join(WORK, 'realism'), '/': HERE };
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]), host = (q.headers.host || '').split(':')[0]; if (host !== 'localhost' && host !== '127.0.0.1') { s.writeHead(403); return s.end(); }
  if (q.method === 'POST' && /^\/save\/(real|kcd)$/.test(u)) { if (q.headers['sec-fetch-site'] && q.headers['sec-fetch-site'] !== 'same-origin') { s.writeHead(403); return s.end(); } let b = ''; q.on('data', (d) => { b += d; if (b.length > 4e6) q.destroy(); }); return q.on('end', () => { try { writeFileSync(join(HERE, u.slice(6) + '.json'), JSON.stringify(JSON.parse(b), null, 1)); s.writeHead(200); s.end('ok'); } catch { s.writeHead(400); s.end(); } }); }
  const k = Object.keys(ROOTS).find((r) => u.startsWith(r)), root = ROOTS[k]; let p = resolve(root, './' + (u.slice(k.length) || 'index.html')); if (p !== root && !p.startsWith(root + '/')) { s.writeHead(403); return s.end(); }
  try { statSync(p); s.writeHead(200, { 'Content-Type': TYPE[p.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(readFileSync(p)); } catch { s.writeHead(404); s.end(); }
}).listen(PORT, 'localhost', () => console.log('http://localhost:' + PORT));
