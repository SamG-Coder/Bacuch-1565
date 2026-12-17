"""The real country round Bacúch, from the rim of the laser scan out to forty kilometres.
   python3 tools/land/hory.py DIR        (needs numpy, scipy, rasterio; DIR holds the four Copernicus tiles and worldcover_20m.npy)

Sources: Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; ESA WorldCover 10 m 2021 v200, CC-BY 4.0.
out: src/core/01z-wide.js   SK.WIDE: heights and woods every 60 m, 4.7 km round the village, for the near hills
     assets/hory2.bin        the mountains beyond as one mesh: only what can be seen from the playable ground, sorted from the farthest to the nearest, with the shade they throw on one another at each hour of the day
Where the game's own ground lies in it was found by laying its laser scan over the same heights (best fit, 3 m in the middle)."""
import numpy as np, rasterio, base64, json, struct, sys, os
from scipy.ndimage import map_coordinates, gaussian_filter, binary_dilation
D = sys.argv[1].rstrip('/') + '/'; HERE = os.path.dirname(os.path.abspath(__file__)) + '/../../'
LA0, LO0, E0, N0, ROT, SC, ZERO = 48.8560, 19.8090, -162.952, 276.778, -9.36455953e-3, 0.993793498, 580.0
RE = 6371000 / (1 - .13)                                          # the earth's round, light's bend taken in
f = 1 / 298.257223563; e2 = f * (2 - f); s_ = np.sin(np.radians(LA0)); NN = 6378137 / np.sqrt(1 - e2 * s_ * s_); MM = 6378137 * (1 - e2) / (1 - e2 * s_ * s_) ** 1.5; TT = np.tan(np.radians(LA0))
T = {t: rasterio.open(D + f'Copernicus_DSM_COG_10_{t}_00_DEM.tif').read(1) for t in ('N48_00_E019', 'N48_00_E020', 'N49_00_E019', 'N49_00_E020')}
DEM = np.block([[T['N49_00_E019'], T['N49_00_E020']], [T['N48_00_E019'], T['N48_00_E020']]]).astype('f4'); COV = np.load(D + 'worldcover_20m.npy')
TREE = gaussian_filter((COV == 10).astype('f4'), 1.2); BARE = gaussian_filter((COV == 60).astype('f4'), 1.2); CROP = gaussian_filter(((COV == 40) | (COV == 50)).astype('f4'), 1.2)
c_, r_ = np.cos(ROT), np.sin(ROT)
def ll(x, z):
    X, Y = np.asarray(x, float) * SC, -np.asarray(z, float) * SC; e, n = E0 + c_ * X - r_ * Y, N0 + r_ * X + c_ * Y
    la = LA0 + np.degrees(n / MM) - np.degrees(e * e * TT / (2 * MM * NN)); return la, LO0 + np.degrees(e / (NN * np.cos(np.radians(la))))
def dem(x, z, src=None, o=1): la, lo = ll(x, z); return map_coordinates(DEM if src is None else src, [(50 - la) * 3600 - .5, (lo - 19) * 3600 - .5], order=o, mode='nearest')
def cov(x, z, A): la, lo = ll(x, z); return map_coordinates(A, [(49.16 - la) * A.shape[0] / .66 - .5, (lo - 19.25) * A.shape[1] / 1.17 - .5], order=1, mode='nearest')
# the far ridges a little higher than they are: 12 % from five kilometres on, nothing to three. Seen on a screen, mountains look lower than to one who stands there (owner, 16 December: rather a little up, but not much)
RAISE = .12
def lift(y, r): t = np.clip((r - 3000) / 2200, 0, 1); return 600 + (y - 600) * (1 + RAISE * t * t * (3 - 2 * t))
low = lambda x, z: (np.asarray(x) ** 2 + np.asarray(z) ** 2) / (2 * RE)
b64 = lambda a: base64.b64encode(a.tobytes()).decode()

# ---------- the near hills ----------
st, half = 60, 4740; g = np.arange(-half, half + 1, st); X, Z = np.meshgrid(g, g); wood = np.clip(cov(X, Z, TREE), 0, 1)
h = dem(X, Z, gaussian_filter(DEM, .7)) - 5.0 * wood - low(X, Z)      # the radar saw the roofs of the woods: some five metres over the ground, by the laser scan
open(HERE + 'src/core/01z-wide.js', 'w').write('''/* The country round about, beyond the laser scan: heights every %d m, %.1f km each way from the village, and how much of each place is wood. Written by tools/land/hory.py.
   Sources: Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; ESA WorldCover 2021 v200, CC-BY 4.0 */
(() => {
  const raw = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  window.SK.WIDE = { step: %d, x0: %d, z0: %d, w: %d, h: %d, data: new Uint16Array(raw('%s')), wood: new Uint8Array(raw('%s')) };
})();
''' % (st, half / 1000, st, -half, -half, len(g), len(g), b64(np.round((h - 400) * 32).astype('<u2')), b64(np.round(wood * 255).astype('u1'))))
print('near', h.min(), h.max(), 'wood', wood.mean())

# ---------- what is seen at all ----------
B, R0 = 60., 46000.; N = int(2 * R0 / B); seen = np.zeros((N, N), bool); az = np.radians(np.arange(0, 360, .05)); rr = [60.]
while rr[-1] < 42000: rr.append(rr[-1] * (1.0045 if rr[-1] < 6000 else 1.0032))
rr = np.array(rr); sx, sz = np.cos(az)[:, None] * rr, np.sin(az)[:, None] * rr; G = np.arange(-500, 501, 125); low_ = rr * rr / (2 * RE)
for z in G:
    for x in G:
        e = float(dem([x], [z])[0]); H = lift(dem(x + sx, z + sz), rr)
        for up in (2.5, 22.0, 60.0, 130.0):
            a = (H - low_ - e - up) / rr; v = (a >= np.maximum.accumulate(a, 1) - .0009) & (rr > 2300); i, j = ((x + sx + R0) / B).astype(int)[v], ((z + sz + R0) / B).astype(int)[v]; ok = (i >= 0) & (i < N) & (j >= 0) & (j < N); seen[j[ok], i[ok]] = True
seen = binary_dilation(seen, iterations=1); print('seen cells', seen.sum())

# ---------- the mesh: squares of 40, 60 and 90 m by how far off they lie ----------
P, Q, n0, big_ = [], [], 0, []
# finest where one really looks at it (the heights themselves were measured every thirty metres); what lies hidden behind a ridge is there too, in great squares, so that from a height no ridge has holes in it
hid = binary_dilation(~seen, iterations=2)
for step, a_, b_, soft, which in ((28, 2900, 7000, .5, seen), (96, 2900, 8000, 1.2, hid), (48, 6900, 14000, .7, seen), (80, 13850, 42000, 1.0, seen)):
    m = int(np.ceil(b_ / step)); g = np.arange(-m, m + 1) * float(step); W = len(g); cx, cz = np.meshgrid(g[:-1] + step / 2, g[:-1] + step / 2); d = np.hypot(cx, cz)
    k = (d > a_) & (d < b_) & which[np.clip(((cz + R0) / B).astype(int), 0, N - 1), np.clip(((cx + R0) / B).astype(int), 0, N - 1)]
    j, i = np.nonzero(k); q = np.stack([j * W + i, j * W + i + 1, (j + 1) * W + i, (j + 1) * W + i + 1], 1); u, inv = np.unique(q, return_inverse=True); q = inv.reshape(q.shape)
    x, z = g[u % W], g[u // W]; S_ = gaussian_filter(DEM, soft); y = dem(x, z, S_); e = step * .6; nx, nz = dem(x - e, z, S_) - dem(x + e, z, S_), dem(x, z - e, S_) - dem(x, z + e, S_); L = np.sqrt(nx * nx + nz * nz + 4 * e * e)
    big_.append(np.full(len(q), step)); P.append(np.stack([x, lift(y, np.hypot(x, z)) - low(x, z) - ZERO, z, nx / L, nz / L, cov(x, z, TREE), np.maximum(cov(x, z, CROP), 0), cov(x, z, BARE), y], 1)); Q.append(q + n0); n0 += len(u); print(step, 'm:', len(q), 'squares')
P, Q = np.concatenate(P), np.concatenate(Q); P = np.concatenate([P, np.zeros((len(P), 1))], 1)
# along every wooded crest a row of tree tops stands against what lies behind: upright strips that face the village; which part of a strip is tree the shader says
eye = float(dem([0.], [0.])[0]) + 25; C = P[Q].mean(1); r = np.hypot(C[:, 0], C[:, 2]); ux, uz = C[:, 0] / r, C[:, 2] / r; S_ = gaussian_filter(DEM, .6); big_ = np.concatenate(big_); edge_ = np.where(r < 7000, 36., 56.); ang = lambda k: (dem(C[:, 0] + ux * edge_ * k, C[:, 2] + uz * edge_ * k, S_) - (r + edge_ * k) ** 2 / (2 * RE) - eye) / (r + edge_ * k)
a0 = ang(0); crest = (big_ < 60) & (r < 13500) & (C[:, 5] > .5) & (C[:, 8] < 1560) & (a0 > ang(1.2)) & (a0 > ang(2.4)) & (a0 > ang(4)); print('crests', crest.sum())
n0 = len(P); F = []
for c, x_, z_, e_ in zip(C[crest], ux[crest], uz[crest], edge_[crest]):
    for s_x, t_ in ((-1, 0), (1, 0), (-1, 1), (1, 1)):
        x, z = c[0] - z_ * s_x * e_ * .72, c[2] + x_ * s_x * e_ * .72; F.append([x, 0, z, c[3], c[4], 1, 0, 0, 0, .004 + .996 * t_])
F = np.array(F); h = dem(F[:, 0], F[:, 2], S_); F[:, 8] = h; F[:, 1] = lift(h, np.hypot(F[:, 0], F[:, 2])) - low(F[:, 0], F[:, 2]) - ZERO - 5 + 27 * (F[:, 9] > .5); P = np.concatenate([P, F]); k = n0 + 4 * np.arange(crest.sum()); Q = np.concatenate([Q, np.stack([k + 2, k + 3, k, k + 1], 1)]); strip = np.arange(len(Q)) >= len(Q) - crest.sum()
# far to near, in forty sectors, so that what the camera does not face is not drawn
C = P[Q][:, :, [0, 2]].mean(1); ring = np.hypot(C[:, 0], C[:, 1]) - 30 * strip; sect = ((np.arctan2(C[:, 1], C[:, 0]) / (2 * np.pi) % 1) * 40).astype(int); o = np.lexsort((-ring, sect)); Q, sect = Q[o], sect[o]
tri = np.concatenate([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]], 1).reshape(-1)
rank = np.full(len(P), 1 << 30); np.minimum.at(rank, tri, np.arange(len(tri))); o = np.argsort(rank); back = np.empty_like(o); back[o] = np.arange(len(o)); P, tri = P[o], back[tri]
cuts = [int((sect < k).sum()) * 6 for k in range(41)]
# the shade of one mountain on the next, at each hour; and how much of the sky a place sees
SUN = dict(day=(2.64, .56), evening=(2.82, .21), morning=(.42, .30)); rise = np.cumsum(40 * 1.035 ** np.arange(100)); sh = []
def edge(dx, dz):
    t = np.full(len(P), -9.); 
    for r in rise: t = np.maximum(t, (dem(P[:, 0] + dx * r, P[:, 2] + dz * r) - P[:, 8] - 6 - r * r / (2 * RE)) / r)
    return t
for nme, (a, el) in SUN.items(): t = np.arctan(edge(np.cos(a), np.sin(a))); sh.append(np.clip((el - t) / .022 + .5, 0, 1)); print(nme, 'in the sun', sh[-1].mean())
sky = np.mean([1 - np.sin(np.clip(np.arctan(edge(np.cos(a), np.sin(a))), 0, 1.5)) ** 2 for a in np.arange(12) * np.pi / 6], 0); print('sky', sky.min(), sky.mean())
# 16 bytes a point: x z as quarter metres would not fit in 16 bits, so metres / 2 ; y in quarters
V = np.zeros(len(P), dtype=[('x', '<i2'), ('y', '<i2'), ('z', '<i2'), ('nx', 'i1'), ('nz', 'i1'), ('wood', 'u1'), ('crop', 'u1'), ('bare', 'u1'), ('sky', 'u1'), ('a', 'u1'), ('b', 'u1'), ('c', 'u1'), ('r', 'u1')])
V['x'], V['z'], V['y'] = np.round(P[:, 0] / 2), np.round(P[:, 2] / 2), np.round((P[:, 1]) * 8); V['nx'], V['nz'] = np.round(P[:, 3] * 127), np.round(P[:, 4] * 127)
for k, v in (('wood', P[:, 5]), ('crop', P[:, 6]), ('bare', P[:, 7]), ('sky', sky), ('r', P[:, 9]), ('a', sh[0]), ('b', sh[1]), ('c', sh[2])): V[k] = np.round(np.clip(v, 0, 1) * 255)
head = json.dumps(dict(points=len(V), indices=len(tri), cuts=cuts, hours=list(SUN))).encode(); head += b' ' * (-(len(head) + 4) % 4)
open(HERE + 'assets/hory2.bin', 'wb').write(struct.pack('<I', len(head)) + head + V.tobytes() + tri.astype('<u4').tobytes())
print('points', len(V), 'triangles', len(tri) // 3, 'bytes', os.path.getsize(HERE + 'assets/hory2.bin'), 'height', P[:, 8].max())
