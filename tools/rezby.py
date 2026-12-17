# Carvings from a picture: the outline of each figure is cut out, the inside swells by its distance from the edge and by the
# light and dark of the folds, and the whole becomes a net of points that the game paints with the same picture.
# in: kostol-flow/rezby.png (our own generated picture); out: src/scene/34zz-carvings.js
import cv2, numpy as np, base64, sys
from scipy.spatial import Delaunay
src, out = sys.argv[1], sys.argv[2]
im = cv2.imread(src); S = im.shape[0]; g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(float)
sat = im.max(2).astype(int) - im.min(2)
solid = ((g < 160) | (sat > 34)).astype(np.uint8); solid[:, :12] = 0; solid[:, -12:] = 0; solid[:40] = 0; solid[-40:] = 0
solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
cs, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cs = sorted(sorted(cs, key=cv2.contourArea)[-3:], key=lambda c: c[:, 0, 0].mean())
fold = cv2.GaussianBlur(g, (0, 0), 4) - cv2.GaussianBlur(g, (0, 0), 26)
b64 = lambda a: base64.b64encode(a.tobytes()).decode(); txt = []
for name, c in zip(['maria', 'kriz', 'jan'], cs):
    m = np.zeros_like(solid); cv2.drawContours(m, [c], -1, 1, -1); gap = cv2.morphologyEx(((m > 0) & (g > 205) & (sat < 22)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8)); gap = cv2.dilate(gap, np.ones((5, 5), np.uint8)) if name == 'kriz' else gap * 0; m = (m & (1 - gap)).astype(np.uint8); holes = [h[:, 0, :][::9].astype(float) for h in cv2.findContours(gap, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]]; m = cv2.erode(m, np.ones((3, 3), np.uint8)); c = max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)
    swell = lambda M, R: R * np.sqrt(np.clip(1 - (1 - np.clip(cv2.distanceTransform(M, cv2.DIST_L2, 5) / R, 0, 1)) ** 2, 0, 1))
    if name == 'kriz':
        body = np.zeros_like(m); body[300:836, 490:632] = 1; body[640:836, 490:540] = 0; body[640:836, 605:632] = 0
        for a, e in [((535, 392), (372, 282)), ((605, 392), (755, 282))]: cv2.line(body, a, e, 1, 46)
        body &= m; z = np.minimum(swell(m, 10) * 1.6, 16) + cv2.GaussianBlur(swell(body, 52) * 1.25, (0, 0), 2.5)
    else: z = swell(m, 74) * 1.25
    z = np.maximum(0, z + np.clip(fold, -40, 40) * 0.30 * np.clip(cv2.distanceTransform(m, cv2.DIST_L2, 5) / 14, 0, 1)) * m
    z = cv2.GaussianBlur(z, (0, 0), 2)
    ring = cv2.approxPolyDP(c, 1.1, True)[:, 0, :].astype(float); P = []
    for i in range(len(ring)):
        a, e = ring[i], ring[(i + 1) % len(ring)]; n = max(1, int(np.hypot(*(e - a)) / 16)); P += [a + (e - a) * k / n for k in range(n)]
    ring = np.array(P); dt = cv2.distanceTransform(m, cv2.DIST_L2, 5); step = 11
    inner = [(x + (step / 2 if (y // step) % 2 else 0), y) for y in range(0, S, step) for x in range(0, S, step) if x + step / 2 < S and dt[y, int(x + (step / 2 if (y // step) % 2 else 0))] > 5.5]
    V = np.vstack([ring, np.array(inner)] + holes); T = Delaunay(V).simplices; mid = V[T].mean(1).astype(int); T = T[m[mid[:, 1], mid[:, 0]] > 0]
    A = V[T]; area = (A[:, 1, 0] - A[:, 0, 0]) * (A[:, 2, 1] - A[:, 0, 1]) - (A[:, 1, 1] - A[:, 0, 1]) * (A[:, 2, 0] - A[:, 0, 0]); T = T[np.abs(area) > 1]; area = area[np.abs(area) > 1]; T[area > 0] = T[area > 0][:, ::-1]      # seen from the front, y up
    zz = np.array([0 if i < len(ring) else z[int(v[1]), int(v[0])] for i, v in enumerate(V)])
    Q = np.stack([V[:, 0] / S * 65535, V[:, 1] / S * 65535, zz / S * 65535 * 4], 1).round().astype('<u2')
    txt.append(f"{name}: {{ ring: {len(ring)}, y0: {V[:,1].max()/S:.4f}, y1: {V[:,1].min()/S:.4f}, x: {(V[:,0].max()+V[:,0].min())/2/S if name!='kriz' else 565/S:.4f}, v: '{b64(Q)}', i: '{b64(T.astype('<u2'))}' }}"); print(name, len(V), len(T), zz.max().round())
open(out, 'w').write("/* The three carvings on the beam of the church as nets of points, made by tools/rezby.py: x, y in the picture pic_rezby, how far it swells, then the triangles. The first points go round the outline */\nwindow.SK.CARVED = { " + ',\n  '.join(txt) + ' };\n')
