"""Eight old boards out of two photographs, side by side in one sheet: photos/dosky_{d,n,rh}.webp   (python3 tools/dosky.py FOLDER_WITH_POLY_HAVEN_TEXTURES)
Every wood of the village came from one photograph (rough_wood), and its black streak with the knot was to be seen on every third board. These are boards of their own, cut between their joints out of
weathered_brown_planks and weathered_planks (Poly Haven, CC0). Only light and dark matter: the colour is given by age (sk_timber). Each strip is an eighth of the sheet, its grain runs along v;
the builder of a wall (33-walls) lays a board on one strip and never over two"""
import sys, numpy as np, cv2
B = sys.argv[1]; N = 1024; S = N // 8
BOARDS = [('weathered_brown_planks', 237, 394), ('weathered_planks', 343, 572), ('weathered_brown_planks', 552, 710), ('weathered_brown_planks', 869, 1025), ('weathered_planks', 1031, 1262), ('weathered_brown_planks', 710, 869), ('weathered_brown_planks', 1496, 1653), ('weathered_planks', 1262, 1493)]
def sheet(name, what):
    a = cv2.imread(f'{B}/{name}/{name}_{what}_2k.jpg').astype(np.float32)
    if name != 'weathered_brown_planks': return a
    a = np.rot90(a, 1).copy()      # its boards lie: stand them up, and turn the slopes with them
    if what == 'nor_gl': x, y = a[..., 2].copy(), a[..., 1].copy(); a[..., 2], a[..., 1] = 255 - y, x
    return a
D, NR, RH = [np.zeros((N, N, 3), np.float32) for _ in range(3)]
for i, (name, p, q) in enumerate(BOARDS):
    if name == 'weathered_brown_planks': p, q = p, q      # rot90 counter-clockwise: rows become columns in the same order
    cut = lambda what: cv2.resize(sheet(name, what)[:, p + 9:q - 9], (S, N), interpolation=cv2.INTER_AREA)
    d, n, r, h = cut('diff'), cut('nor_gl'), cut('rough'), cut('disp')
    l = d.mean(2); wide = cv2.GaussianBlur(np.concatenate([l, l, l]), (0, 0), 70)[N:2 * N]; d *= ((96.0 / np.maximum(wide, 8)) ** 0.75 * (96.0 / l.mean()) ** 0.25)[..., None]      # no blotch broader than two hands: those would come back
    d *= 96.0 / d.mean(); hh = h.mean(2); hh = 128 + (hh - cv2.GaussianBlur(np.concatenate([hh, hh, hh]), (0, 0), 60)[N:2 * N]) * 1.3
    D[:, i * S:(i + 1) * S] = d; NR[:, i * S:(i + 1) * S] = n; RH[:, i * S:(i + 1) * S, 2] = r.mean(2); RH[:, i * S:(i + 1) * S, 1] = hh
for k, a, q in (('d', D, 88), ('n', NR, 86), ('rh', RH, 86)): cv2.imwrite(f'photos/dosky_{k}.webp', np.clip(a, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
