"""hodnot.py OUT : reads what pravda.py took. Light 0..255, against the truth:
 chyba   mean distance from the truth        blik   how much that distance changes from picture to picture (flicker, without the wind and the walk, which the truth has too)
 zrno    spread of the Laplacian, truth = 1 (whole picture)      dalka  the same in the band of the far wood (30-55 % of the height)      hrana  width of strong edges in points, 10-90 % (middle value)"""
import sys, glob, os, re, numpy as np, cv2
D = sys.argv[1]; names = {}
for f in glob.glob(D + '/*-*-*-?.png'):
    m = re.match(r'(.+)-(\w+)-(.+)-(\d)\.png', os.path.basename(f)); names.setdefault((m[1], m[2]), {}).setdefault(m[3], {})[int(m[4])] = f
L = lambda f: cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2GRAY).astype(np.float32); lap = lambda g: float(cv2.Laplacian(g, cv2.CV_32F).var())
def pts(t):
    b = cv2.GaussianBlur(t, (0, 0), 1.5); gx, gy = cv2.Sobel(b, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(b, cv2.CV_32F, 0, 1) / 8; g = np.hypot(gx, gy); s = (g > 14) & (g >= cv2.dilate(g, np.ones((5, 5))) - 1e-6); s[:9] = s[-9:] = 0; s[:, :9] = s[:, -9:] = 0
    y, x = np.nonzero(s); k = np.random.default_rng(1).permutation(len(y))[:6000]; y, x = y[k], x[k]; return x, y, gx[y, x] / g[y, x], gy[y, x] / g[y, x]
def width(a, P):
    x, y, nx, ny = P; r = np.arange(-4, 4.01, .125, dtype=np.float32); p = cv2.remap(a, (x[:, None] + nx[:, None] * r).astype(np.float32), (y[:, None] + ny[:, None] * r).astype(np.float32), cv2.INTER_LINEAR); lo, hi = p[:, :12].mean(1), p[:, -12:].mean(1); ok = hi - lo > 40; p, lo, hi = p[ok], lo[ok][:, None], hi[ok][:, None]; q = (p - lo) / (hi - lo)
    m = 32; up = np.array([next((r[i] for i in range(m - 16, 65) if v[i] > .9), 4) for v in q]); dn = np.array([next((r[i] for i in range(min(m + 16, 64), -1, -1) if v[i] < .1), -4) for v in q]); return float(np.median(np.clip(up - dn, 0, 8)))
tot = {}
for (v, g), M in sorted(names.items()):
    T = {i: L(f) for i, f in M.pop('pravda').items()}; h = next(iter(T.values())).shape[0]; far = slice(int(h * .30), int(h * .55)); P = pts(T[0]); print(f'{v}-{g}: pravda zrno {lap(T[0]):.0f} hrana {width(T[0], P):.2f}')
    for m, F in sorted(M.items()):
        A = {i: L(f) for i, f in F.items()}; E = [A[i] - T[i] for i in sorted(A) if i in T]; r = (np.mean([np.abs(e).mean() for e in E]), np.std(E, 0).mean(), np.mean([lap(A[i]) / lap(T[i]) for i in A]), np.mean([lap(A[i][far]) / lap(T[i][far]) for i in A]), width(A[0], P)); tot.setdefault((g, m), []).append(r); print('   %-14s chyba %5.2f  blik %5.2f  zrno %5.2f  dalka %5.2f  hrana %4.2f' % ((m,) + r))
print('SPOLU'); [print('   %-5s %-14s chyba %5.2f  blik %5.2f  zrno %5.2f  dalka %5.2f  hrana %4.2f' % ((g, m) + tuple(np.mean(r, 0)))) for (g, m), r in sorted(tot.items())]
