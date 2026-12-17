"""Packs the baked rocks into assets/rocks.bin: u32 length, JSON, then the buffers.
   Vertex, 16 bytes: position u16x3 over the bounds, occlusion u8, edge wear u8, normal snorm16x4.
   Also per rock: the height of its top on a grid (for feet), and for crags the ledges where
   something can grow.   python3 pack.py DIR OUT [OLD]   (OLD: what DIR does not hold is taken from there)"""
import sys, json, struct, os, numpy as np
D, out = sys.argv[1:3]; old = open(sys.argv[3], 'rb').read() if len(sys.argv) > 3 else None; names = ['crag_a','crag_b','outcrop_a','outcrop_b','slab_a','slab_b','slab_c','boulder_a','boulder_b','boulder_c','boulder_d']
blob = bytearray(); rocks = []
def put(b):
    while len(blob) % 4: blob.append(0)
    at = len(blob); blob.extend(b); return [at, len(b)]
def read(p):
    b = open(p, 'rb').read(); nv, nt = np.frombuffer(b, np.uint32, 2); return np.frombuffer(b, np.float32, nv * 3, 8).reshape(-1, 3), np.frombuffer(b, np.uint32, nt * 3, 8 + nv * 12).reshape(-1, 3)
have = {}
if old: q = struct.unpack('<I', old[:4])[0]; have = {r['name']: r for r in json.loads(old[4:4 + q])['rocks']}; body = old[4 + q:]
for n in names:
    if not os.path.exists(f'{D}/{n}.0.raw') and n in have:
        r = have[n]; mv = lambda at: put(body[at[0]:at[0] + at[1]])
        for l in r['levels']: l['v'] = mv(l['v']); l['i'] = mv(l['i'])
        r['top']['at'] = mv(r['top']['at'])
        if 'ledges' in r: r['ledges']['at'] = mv(r['ledges']['at'])
        rocks.append(r); continue
    v0, _ = read(f'{D}/{n}.0.raw'); lo, hi = v0.min(0) - .05, v0.max(0) + .05; r = {'name': n, 'lo': [round(float(x), 4) for x in lo], 'hi': [round(float(x), 4) for x in hi], 'levels': []}
    for i in range(9):
        try: v, t = read(f'{D}/{n}.{i}.raw')
        except FileNotFoundError: break
        b = np.frombuffer(open(f'{D}/{n}.{i}.raw.baked', 'rb').read(), np.float32).reshape(-1, 5)
        a = np.zeros(len(v), np.dtype([('p', '<u2', 3), ('a', 'u1', 2), ('n', '<i2', 4)])); a['p'] = np.clip((v - lo) / (hi - lo) * 65535 + .5, 0, 65535); a['a'][:, 0] = np.clip(b[:, 3] * 255, 0, 255); a['a'][:, 1] = np.clip(b[:, 4] * 255, 0, 255); a['n'][:, :3] = np.round(np.nan_to_num(b[:, :3]) * 32767)
        # vertices in the order the triangles want them, triangles in patches: kinder to the cache
        c = v[t].mean(1); k = np.floor((c - lo) / (hi - lo + 1e-6) * 12).astype(int); o = np.lexsort((k[:, 0], k[:, 2], k[:, 1])); t = t[o]; u, first = np.unique(t.ravel(), return_index=True); order = u[np.argsort(first)]; re = np.empty(len(v), np.uint32); re[order] = np.arange(len(order)); t = re[t]; a = a[order]
        r['levels'].append({'v': put(a.tobytes()), 'i': put(t.astype('<u2' if len(a) < 65536 else '<u4').tobytes()), 'n': int(t.size), 'wide': len(a) >= 65536})
    v, t = read(f'{D}/{n}.0.raw'); cell = .4 if n[:4] == 'crag' else .2 if n[:4] in ('towe', 'outc') else .1
    w, d = int(np.ceil((hi[0] - lo[0]) / cell)) + 1, int(np.ceil((hi[2] - lo[2]) / cell)) + 1; top = np.full((d, w), -1e3, np.float32)
    P = v[t]
    for bary in [(1/3, 1/3), (.1, .1), (.8, .1), (.1, .8), (.45, .45), (.1, .45), (.45, .1)]:
        q = P[:, 0] * (1 - sum(bary)) + P[:, 1] * bary[0] + P[:, 2] * bary[1]; np.maximum.at(top, (((q[:, 2] - lo[2]) / cell).astype(int), ((q[:, 0] - lo[0]) / cell).astype(int)), q[:, 1])
    r['top'] = {'w': w, 'h': d, 'cell': cell, 'at': put(np.round(np.clip(top, -300, 300) * 100).astype('<i2').tobytes())}
    if n[:4] == 'crag':
        b = np.frombuffer(open(f'{D}/{n}.0.raw.baked', 'rb').read(), np.float32).reshape(-1, 5); N = b[t][:, :, 1].mean(1); A = b[t][:, :, 3].mean(1); c = P.mean(1); ok = (N > .72) & (A > .45); rng = np.random.default_rng(5); area = .5 * np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); ok &= rng.random(len(t)) < area * 5; s = np.c_[c[ok], N[ok], A[ok]]; r['ledges'] = {'n': len(s), 'at': put(s.astype('<f4').tobytes())}; print(n, 'ledge points', len(s))
    rocks.append(r)
h = json.dumps({'rocks': rocks}, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(out, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(len(blob) / 1e6, 'MB')
