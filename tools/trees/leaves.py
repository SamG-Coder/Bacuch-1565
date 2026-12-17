"""Real leaves for the twigs. Cuts single leaves out of photographed sets (ambientCG, CC0), stands
each on its stalk and writes four a species in the form sprays.py reads, in place of the
generator's drawn ones. Each keeps its veins, bites and worn edges; only its mean is brought to the
green of a leaf in high summer, for the sets were scanned against the light.
python3 leaves.py <folder of sets> <outDir>, after bake.mjs, before sprays.py"""
import sys, json, math
import numpy as np, cv2
from PIL import Image
src, out = sys.argv[1:3]; Q = 256
# set, how the stalk points in it (degrees to turn it down), width of the leaf against its scan
USE = dict(oak=('LeafSet016', 0, 1), linden=('LeafSet023', 90, 1), beech=('LeafSet024', 0, .92), birch=('LeafSet014', 0, 1.12), willow=('LeafSet022', 0, .42), alder=('LeafSet024', 0, 1.12),
           apple=('LeafSet022', 0, 1.1), hazel=('LeafSet014', 0, 1.2), maple=('LeafSet010', 0, 1), thorn=('LeafSet022', 0, 1), ash=('LeafSet022', 0, .8), rowan=('LeafSet014', 0, .62))
# what a leaf of the kind throws back, linear: after field spectra, dulled by a dusty summer
MEAN = dict(oak=(.052, .085, .026), linden=(.062, .1, .03), beech=(.047, .08, .024), birch=(.07, .105, .034), willow=(.08, .104, .056), alder=(.04, .07, .024), apple=(.058, .088, .032),
            hazel=(.062, .098, .031), maple=(.05, .08, .028), thorn=(.05, .076, .027), ash=(.052, .084, .028), rowan=(.054, .084, .032))
lin = lambda v: np.where(v < .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); srgb = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
cache = {}
def cut(name, deg):
    if name in cache: return cache[name]
    rd = lambda k, f=1: cv2.imread(f'{src}/{name}/{name}_2K-JPG_{k}.jpg', f)
    c = rd('Color')[..., ::-1].astype(np.float32) / 255; n = rd('NormalGL')[..., ::-1].astype(np.float32) / 127.5 - 1; a = rd('Opacity', 0).astype(np.float32) / 255
    k, lab, st, _ = cv2.connectedComponentsWithStats((a > .5).astype(np.uint8)); got = []
    for i in np.argsort(-st[1:, 4])[:9] + 1:
        if st[i, 4] < st[1:, 4].max() * .5: continue
        x, y, w, h = st[i, :4]; p = 4; y0, y1, x0, x1 = max(0, y - p), y + h + p, max(0, x - p), x + w + p
        m = (lab[y0:y1, x0:x1] == i) * a[y0:y1, x0:x1]; pc = lin(c[y0:y1, x0:x1]); pn = n[y0:y1, x0:x1]
        if deg == 90: m = np.rot90(m); pc = np.rot90(pc); pn = np.rot90(pn); pn = np.dstack([-pn[..., 1], pn[..., 0], pn[..., 2]])      # stalk at the left: turned down
        # the bare stalk is drawn by the twig: the blade alone fills the picture
        wide = (m > .5).sum(1); ys = np.nonzero(wide > wide.max() * .1)[0]; m, pc, pn = (v[ys[0]:ys[-1] + 1] for v in (m, pc, pn)); xs = np.nonzero((m > .5).sum(0))[0]; m, pc, pn = (v[:, xs[0]:xs[-1] + 1] for v in (m, pc, pn))
        got.append((m, pc, pn))
    # whole ones first, one that something has eaten of last
    full = lambda g: (g[0] > .5).mean() / (cv2.contourArea(cv2.convexHull(np.argwhere(g[0] > .5)[:, ::-1].astype(np.int32))) / g[0].size); got.sort(key=full, reverse=True)
    cache[name] = got; return got
def one(g, w, h):
    m, c, n = g; f = lambda v: cv2.resize(np.ascontiguousarray(v).astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); m2 = f(m); c2 = f(c * m[..., None]) / np.maximum(m2, .02)[..., None]; return m2, c2, f(n)
shape = {}
for s, (name, deg, fit) in USE.items():
    L = cut(name, deg); C = np.zeros((2 * Q, 2 * Q, 4), np.float32); S = np.zeros((2 * Q, 2 * Q, 4), np.float32); S[...] = (128, 128, 200, 225); shape[s] = []
    for q in range(4):
        H = Q - 6; m = np.zeros((Q, Q), np.float32); c = np.zeros((Q, Q, 3), np.float32); n = np.dstack([m, m, m + 1])
        if s in ('ash', 'rowan'):
            # many small leaves on one stalk
            pairs = 4 if s == 'ash' else 6; lh = int(H * (.34 if s == 'ash' else .27)); lw = max(8, int(lh * L[0][0].shape[1] / L[0][0].shape[0] * fit)); cv2.line(c, (Q // 2, Q), (Q // 2, int(Q * .2)), (.09, .12, .04), 3); cv2.line(m, (Q // 2, Q), (Q // 2, int(Q * .2)), 1, 3)
            for k in range(pairs * 2 + 1):
                sd = 0 if k == pairs * 2 else (-1 if k % 2 else 1); y = Q * .24 + (k // 2) * Q * .7 / pairs if sd else Q * .22; g = L[(k + q) % len(L)]; pm, pc, pn = one(g, lw, lh); ang = -sd * (58 + 7 * math.sin(k * 3.1 + q)); R = int(math.hypot(lw, lh)) + 4
                M_ = cv2.getRotationMatrix2D((lw / 2, lh), ang, 1); M_[:, 2] += (Q / 2 - lw / 2, y - lh); w_ = lambda v: cv2.warpAffine(v, M_, (Q, Q), flags=cv2.INTER_LINEAR); pm, pc, pn = w_(pm), w_(pc * pm[..., None]), w_(pn); on = pm > .5
                c[on] = (pc / np.maximum(pm, .02)[..., None])[on] * (1 + .16 * math.sin(k * 2.3 + q)); r = math.radians(ang); n[on] = np.dstack([pn[..., 0] * math.cos(r) - pn[..., 1] * math.sin(r), pn[..., 0] * math.sin(r) + pn[..., 1] * math.cos(r), pn[..., 2]])[on]; m = np.maximum(m, pm)
            shape[s].append(.8)
        else:
            g = L[q % len(L)]; asp = g[0].shape[1] / g[0].shape[0] * fit; pm, pc, pn = one(g, H, H); m[3:3 + H, 3:3 + H] = pm; c[3:3 + H, 3:3 + H] = pc; n[3:3 + H, 3:3 + H] = pn; shape[s].append(round(float(asp), 3))
        on = m > .5; mean = c[on].mean(0); c = c * (np.array(MEAN[s]) / mean); l = c @ np.array([.3, .6, .1], np.float32)
        # what tells one part of a leaf from the next, veins and blades, stands out a little more than a flat scan shows
        low = cv2.GaussianBlur(l * m, (0, 0), 9) / np.maximum(cv2.GaussianBlur(m, (0, 0), 9), .02); c *= np.clip(l / np.maximum(low, 1e-3), .4, 2.2)[..., None] ** .7
        x, y = q % 2 * Q, q // 2 * Q; C[y:y + Q, x:x + Q, :3] = np.clip(srgb(c), 0, 1) * 255; C[y:y + Q, x:x + Q, 3] = m * 255
        S[y:y + Q, x:x + Q, 0] = 128 + n[..., 0] * 110; S[y:y + Q, x:x + Q, 1] = 128 + n[..., 1] * 110
        C[y:y + Q, x:x + Q] = C[y:y + Q, x:x + Q][::-1]; S[y:y + Q, x:x + Q] = S[y:y + Q, x:x + Q][::-1]      # the stalk at row 0
    C.clip(0, 255).astype(np.uint8).tofile(f'{out}/{s}_leaf_c.raw'); S.clip(0, 255).astype(np.uint8).tofile(f'{out}/{s}_leaf_s.raw'); print(s, name, len(L), shape[s])
json.dump(shape, open(f'{out}/leaf_shape.json', 'w'))
