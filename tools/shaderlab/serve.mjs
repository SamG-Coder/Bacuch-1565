// Static server for the repo plus the scratch folder (/lab/...), and POST /dump/<name> to save what a page sends. Local only.
import { createServer } from 'node:http'; import { createReadStream, statSync, writeFileSync } from 'node:fs'; import { join, normalize, extname, dirname, resolve, sep } from 'node:path'; import { fileURLToPath } from 'node:url';
const lab = dirname(fileURLToPath(import.meta.url)), root = resolve(process.argv[2]), port = Number(process.argv[3] || 5193);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (req.method === 'POST' && path.startsWith('/dump/')) { const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => { const f = join(lab, 'dump-' + path.slice(6).replace(/[^\w.-]/g, '_')); writeFileSync(f, Buffer.concat(parts)); res.writeHead(200); res.end('ok'); console.log('saved', f); }); return; }
  const base = path.startsWith('/lab/') ? lab : root, rel = normalize(path.startsWith('/lab/') ? path.slice(5) : path).replace(/^([/\\]|\.\.)+/, ''), file = join(base, rel);
  if (!file.startsWith(base + sep)) { res.writeHead(403); res.end(); return; }
  try { const s = statSync(file); if (!s.isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-store' }); if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res); } catch (e) { res.writeHead(404); res.end(); }
}).listen(port, '127.0.0.1', () => console.log('serving', root, 'on', port));
