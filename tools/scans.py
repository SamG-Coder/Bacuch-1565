"""Photographed grounds, rocks and barks (Poly Haven, CC0) and last year's leaves (ambientCG, CC0)
packed into assets/scans.bin: for each a colour picture and one tall grey one that holds slope x,
slope y, roughness, height and hollows under one another (webp keeps only light at full size).
Colours are brought to what each thing throws back in daylight, so that no two of them fight.
python3 tools/scans.py <folder with tex/ and leaf/> assets/scans.bin
The floor of the woods is seen at one's feet: three pictures of it at full size go into a file of their own,
python3 tools/scans.py <folder> assets/floor.bin floor"""
import sys, io, json, struct
import numpy as np, cv2
from PIL import Image
src, out = sys.argv[1:3]; FLOOR = sys.argv[3:] == ['floor']; N = 2048 if FLOOR else 1024
# name, scan, metres across, mean colour (linear), how much of its own colour it keeps, how far broad blotches are evened out
L = [
 ('turf', 'sparse_grass', 1.6, (.07, .076, .03), .8, .5), ('dry', 'withered_grass', 1.7, (.2, .165, .098), .8, .5),
 ('leaves', 'forest_leaves_04', 1.5, (.12, .096, .067), .42, .55), ('mossleaves', 'forest_leaves_02', 2.6, (.092, .084, .05), .6, .35),
 ('moss', 'forrest_ground_01', 1.8, (.072, .078, .032), .85, .3), ('humus', 'brown_mud_dry', 1.3, (.09, .072, .054), .6, .5),
 ('road', 'stony_dirt_path', 1.5, (.168, .138, .105), .5, .5), ('dust', 'park_dirt', 2.4, (.195, .163, .122), .45, .7),
 ('verge', 'grass_path_2', 1.4, (.165, .145, .1), .8, .4), ('tilled', 'farm_soil', 1.6, (.118, .088, .062), .75, .4),
 ('gravel', 'river_small_rocks', 2.2, (.19, .175, .15), .6, .5), ('pale', 'rock_pitted_mossy', 1.6, (.225, .205, .17), .4, .6),
 ('face', 'rock_face_03', 2.7, (.185, .163, .135), .5, .5), ('lichen', 'mossy_rock', 2.4, (.145, .145, .11), .8, .4),
 ('dark', 'lichen_rock', 2.0, (.12, .112, .098), .6, .4), ('bark_oak', 'jolcham_oak_bark_01', 1.0, (.105, .096, .077), .75, .4),
 ('bark_skin', 'japanese_zelkova_bark', 1.4, (.142, .137, .117), .22, .3), ('bark_moss', 'tree_bark_03', 1.0, (.125, .12, .085), .8, .3),
 ('bark_willow', 'bark_willow_02', 1.6, (.14, .127, .108), .7, .4), ('bark_pine', 'pine_bark', 1.6, (.115, .083, .062), .75, .4), ('bark_brown', 'bark_brown_02', 1.0, (.105, .093, .07), .75, .5),
]
if FLOOR: L = [('needleleaf', 'forest_leaves_04', 1.45, (.150, .108, .068), .78, .4), ('mossfloor', 'forest_leaves_02', 2.1, (.098, .096, .042), .95, .25), ('crumb', 'brown_mud_dry', 1.2, (.098, .075, .053), .7, .45)]
lin = lambda v: np.where(v < .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); srgb = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
blur = lambda a, s: cv2.GaussianBlur(np.pad(a, [(N // 2, N // 2)] * 2 + [(0, 0)] * (a.ndim - 2), 'wrap'), (0, 0), s)[N // 2:-N // 2, N // 2:-N // 2]
blobs, at, meta = [], 0, []
def put(im, q):
    global at
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5); b = b.getvalue(); n = len(b); b += b'\0' * (-n % 4); blobs.append(b); r = [at, n]; at += len(b); return r
def add(name, size, c, parts):
    # rows bottom up: v grows up the picture, as everywhere here
    g = np.concatenate([np.clip(p, 0, 255).astype(np.uint8)[::-1] for p in parts]); c = np.clip(srgb(np.clip(c, 0, 1)) * 255 + .5, 0, 255).astype(np.uint8)[::-1]
    e = dict(name=name, size=size, c=put(Image.fromarray(c), 88), s=put(Image.fromarray(g), 84)); meta.append(e); print(name, e['c'][1] // 1024, e['s'][1] // 1024, 'KB')
for name, f, size, mean, sat, even in L:
    rd = lambda k: cv2.resize(cv2.imread(f'{src}/tex/{f}_{k}.jpg', cv2.IMREAD_COLOR), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32)
    w = np.array([.2126, .7152, .0722], np.float32); c = lin(rd('d')[..., ::-1] / 255).astype(np.float32); l = c @ w; c *= ((l.mean() / np.maximum(blur(l, 90), 1e-3)) ** even)[..., None]
    c = c / c.mean((0, 1)); l = (c @ w)[..., None]; c = (l + (c - l) * sat) * np.array(mean)      # neutral first, then its colour back in the right measure
    n = rd('n'); n = (n[..., ::-1] - 127.5); n = n * 1.0; h = rd('h')[..., 0]; lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1), 0, 1) * 255; r = rd('r')[..., 0]
    ao = 255 * np.clip(1 - np.maximum(blur(h, 5) - h, 0) / 255 * 2.2 - np.maximum(blur(h, 18) - h, 0) / 255 * .9, .25, 1)
    add(name, size, c, [n[..., 0] + 127.5, n[..., 1] + 127.5, r, h, ao])
# last year's leaves, sixteen, each in its own square of one picture
if FLOOR: head = json.dumps(dict(side=N, scans=meta)).encode(); head += b' ' * (-len(head) % 4); open(out, 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs)); print(at / 1e6, 'MB'); sys.exit()
d = f'{src}/leaf/LeafSet030/LeafSet030_2K-JPG_'; C = lin(cv2.imread(d + 'Color.jpg')[..., ::-1] / 255.).astype(np.float32); A = cv2.imread(d + 'Opacity.jpg', 0); G = cv2.imread(d + 'NormalGL.jpg')[..., ::-1].astype(np.float32)
k, lab, st, _ = cv2.connectedComponentsWithStats((A > 127).astype(np.uint8)); ids = [i for i in np.argsort(-st[1:, 4])[:16] + 1]; Q = N // 4; c = np.zeros((N, N, 3), np.float32); c[...] = (.12, .08, .045); n = np.full((N, N, 3), 127.5, np.float32); a = np.zeros((N, N), np.float32)
for j, i in enumerate(ids):
    x, y, w, h = st[i, :4]; m = (lab[y:y + h, x:x + w] == i).astype(np.float32); f = (Q - 10) / max(w, h); W, H = int(w * f), int(h * f); g = lambda v: cv2.resize(v, (W, H), interpolation=cv2.INTER_AREA); m2 = g(m); X, Y = j % 4 * Q + (Q - W) // 2, j // 4 * Q + (Q - H) // 2
    col = g(C[y:y + h, x:x + w] * m[..., None]) / np.maximum(m2, .05)[..., None]; l = col @ np.array([.3, .6, .1], np.float32); col = (l[..., None] * np.array((1.22, .96, .66)) * .5 + col * .5); col *= (.11 + .09 * ((j * 7) % 5) / 4) / max(l[m2 > .5].mean(), .01) * .9
    on = m2 > .4; c[Y:Y + H, X:X + W][on] = col[on]; n[Y:Y + H, X:X + W][on] = g(G[y:y + h, x:x + w])[on]; a[Y:Y + H, X:X + W] = np.maximum(a[Y:Y + H, X:X + W], m2 * 255)
add('fallen', 1, c, [n[..., 0], n[..., 1], np.full((N, N), 190.), a, np.full((N, N), 255.)])
head = json.dumps(dict(side=N, scans=meta)).encode(); head += b' ' * (-len(head) % 4); open(out, 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs)); print(at / 1e6, 'MB')
