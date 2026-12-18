/* Shares the game, and nothing else, with other computers on the same network:
     node tools/lan.mjs [port]
   Only the files named here can be fetched, read only. Stop it and the link is gone. */
import { createServer } from 'node:http'; import { createReadStream, statSync } from 'node:fs'; import { networkInterfaces } from 'node:os'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), port = Number(process.argv[2] || 5189), local = process.argv[3] === 'local';      /* node tools/lan.mjs 5189 local: this computer only, nobody else on the network */
const FILES = { '/': ['index.html', 'text/html; charset=utf-8'], '/assets/fonts/manrope-latin-wght-normal.woff2': ['assets/fonts/manrope-latin-wght-normal.woff2', 'font/woff2'], '/assets/pack.js': ['assets/pack.js', 'text/javascript'], '/assets/scans.bin': ['assets/scans.bin', 'application/octet-stream'], '/assets/trees_hero4.bin': ['assets/trees_hero4.bin', 'application/octet-stream'], '/assets/floor.bin': ['assets/floor.bin', 'application/octet-stream'], '/assets/rocks.bin': ['assets/rocks.bin', 'application/octet-stream'], '/assets/stones.bin': ['assets/stones.bin', 'application/octet-stream'], '/assets/rocks_scanned.bin': ['assets/rocks_scanned.bin', 'application/octet-stream'], '/assets/slama_a.webp': ['assets/slama_a.webp', 'image/webp'], '/assets/slama_b.webp': ['assets/slama_b.webp', 'image/webp'], '/assets/hory2.bin': ['assets/hory2.bin', 'application/octet-stream'], '/assets/sky_day.webp': ['assets/sky_day.webp', 'image/webp'], '/assets/sky_evening.webp': ['assets/sky_evening.webp', 'image/webp'], '/assets/sky_morning.webp': ['assets/sky_morning.webp', 'image/webp'], '/assets/flora.bin': ['assets/flora.bin', 'application/octet-stream'], '/assets/beech.bin': ['assets/beech.bin', 'application/octet-stream'], '/assets/loading/village.jpg': ['assets/loading/village.jpg', 'image/jpeg'], '/assets/loading/road.jpg': ['assets/loading/road.jpg', 'image/jpeg'], '/assets/loading/wood.jpg': ['assets/loading/wood.jpg', 'image/jpeg'] };
createServer((req, res) => {
  const hit = (req.method === 'GET' || req.method === 'HEAD') && FILES[req.url.split('?')[0]];
  if (!hit) { res.writeHead(404); res.end(); return; }
  try {
    const st = statSync(root + hit[0]), tag = `"${st.size}-${st.mtimeMs}"`;
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, { ETag: tag }); res.end(); return; }
    res.writeHead(200, { 'Content-Type': hit[1], 'Content-Length': st.size, ETag: tag, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(root + hit[0]).on('error', () => res.destroy()).pipe(res);
  } catch (_) { res.writeHead(503); res.end(); }
}).listen(port, local ? '127.0.0.1' : '0.0.0.0', () => { if (local) { console.log(`http://localhost:${port}/ (this computer only)`); return; } for (const l of Object.values(networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`http://${l.address}:${port}/`); });
