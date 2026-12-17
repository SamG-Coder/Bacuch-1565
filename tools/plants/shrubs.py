"""Low shrubs of the wood's floor: bilberry, bramble and young beech undergrowth. Built the way the
trees' crowns are: a painted atlas of four leafy twigs (from tools/trees/sprays.py, leaves at their
true size) on small bent cards, gathered on real stems, shaded as one soft dome.
python3 shrubs.py <treesBakeDir> <floraBakeDir>, after bake.mjs, before pack.py"""
import sys, json, math, random, importlib.util, os
import numpy as np
from PIL import Image
trees, fl = sys.argv[1:3]; here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '../trees/sprays.py')).read().split("for si, s in enumerate(meta['species']):")[0]
sys.argv = ['sprays', trees, trees]; G = {}; exec(compile(src, 'sprays.py', 'exec'), G)
# which leaf, its share of the picture, its linear tint
KIND = dict(
    bilber=dict(leaf='beech', size=.135, tint=(.80, .94, .80), high=.30, R=.46, stems=34, card=(.17, .27), lean=.55, seeds=(3, 19, 77)),
    bramble=dict(leaf='hazel', size=.20, tint=(.74, .86, .78), high=.48, R=.66, stems=26, card=(.28, .42), lean=.85, seeds=(9, 28)),
    thicket=dict(leaf='beech', size=.115, tint=(.86, .98, .80), high=.85, R=.52, stems=24, card=(.32, .5), lean=.4, seeds=(4, 31)))
meta = json.load(open(fl + '/meta.json')); meta['plants'] = [p for p in meta['plants'] if p['name'] not in KIND]
used = {p['layer'] for p in meta['plants']}; assert max(used) < 64
meta['layers'] = [l for l in meta['layers'] if not l['file'].startswith('shrub_')]
enc = lambda c: int(round(255 * min(1, max(0, c) ** (1 / 2.2) / 2)))
def norm(v): v = np.array(v, float); return v / (np.linalg.norm(v) + 1e-9)
for name, o in KIND.items():
    s = o['leaf']; G['SPEC'][s] = (o['size'], 200); C, N = G['load'](s, 'c'), G['load'](s, 's'); big = np.zeros((1024, 1024, 4), np.uint8)
    for v in range(4):
        a, _ = G['broad'](s, random.Random(hash_ := (sum(map(ord, name)) * 10 + v)), 0, C, N); Q, SS = 512, 2
        rgb = a[..., :3].astype(np.float32).reshape(Q, SS, Q, SS, 3); al = a[..., 3:].astype(np.float32).reshape(Q, SS, Q, SS, 1) / 255; cov = al.mean((1, 3)); col = (rgb * al).mean((1, 3)) / np.maximum(cov, 1e-3)
        x, y = v % 2 * Q, v // 2 * Q; big[y:y + Q, x:x + Q] = np.clip(np.dstack([col, cov * 255]), 0, 255)[::-1]
    layer = len(meta['layers']); f = f'shrub_{name}'; open(f'{fl}/{f}.raw', 'wb').write(big.tobytes()); meta['layers'].append(dict(file=f, size=1024))
    for vi, seed in enumerate(o['seeds']):
        levels = []
        for lod in (0, 1):
            r = random.Random(seed); V, F, I = [], [], []; n = o['stems']
            def vert(p, nn, uv, c, ao, kind, wind): V.append((*p, nn, uv, c, ao, kind, wind)); return len(V) - 1
            def card(at, d, up, L, w, ao0, c, tile):
                d = norm(d); side = norm(np.cross(d, up)); nn = norm(np.cross(side, d)); rows = 2 if lod else 3; base = len(V); tx, ty = tile % 2 * .5, tile // 2 * .5; fl_ = r.random() < .5
                for y in range(rows):
                    t = y / (rows - 1); mid = at + d * L * t - np.array((0, 1, 0)) * L * .22 * t * t
                    for x in (-1, 1):
                        p = mid + side * x * w * .5 - nn * .08 * L * (1 - abs(t - .4)); p[1] = max(p[1], .004)
                        # one soft dome: the light sees a shrub, not a heap of cards
                        dome = norm((p[0] / o['R'] * .9, .75 + p[1] / o['high'] * .5, p[2] / o['R'] * .9)); h = min(1, p[1] / o['high'])
                        vert(p, norm(dome + nn * .35), (tx + (.5 + (-x if fl_ else x) * .49) * .5, ty + (.006 + t * .985) * .5), c, ao0 * (.34 + .66 * h), 9, .12 + .75 * h * h)
                for y in range(rows - 1): b = base + y * 2; I.extend((b, b + 1, b + 3, b, b + 3, b + 2))
            for i in range(n):
                q = math.sqrt((i + r.random()) / n); a = i * 2.39996 + r.uniform(-.3, .3); foot = np.array((math.cos(a) * q * o['R'] * .62, 0, math.sin(a) * q * o['R'] * .62)); H = o['high'] * (1.05 - .5 * q * q) * r.uniform(.68, 1.08)
                out = np.array((math.cos(a + r.uniform(-.7, .7)), 0, math.sin(a + r.uniform(-.7, .7)))); top = foot + out * H * o['lean'] * (.35 + q) + np.array((0, H * .78, 0)); knee = (foot + top) * .5 + np.array((0, H * .14, 0)) - out * H * .08
                if not lod and i % 2 == 0:
                    w = .0035 + .004 * o['high'] * r.random() * 2; sd = norm(np.cross(top - foot, (out[2], .2, -out[0]))) * w; sd2 = norm(np.cross(top - foot, sd)) * w; rows = []
                    for p, k in ((foot, 1.), (knee, .8), (top, .45)): rows.append([vert(p + (sd * math.cos(u) + sd2 * math.sin(u)) * k, norm(sd * math.cos(u) + sd2 * math.sin(u)), (0, 0), (.06, .042, .026), .5, 0, .1 + .6 * (p[1] / o['high']) ** 2) for u in (0, 2.094, 4.189)])
                    for A, B in zip(rows, rows[1:]):
                        for k in range(3): I.extend((A[k], A[(k + 1) % 3], B[(k + 1) % 3], A[k], B[(k + 1) % 3], B[k]))
                many = 2 if lod else 4
                if lod and i % 3 == 2: continue
                for k in range(many):
                    t = .42 + .58 * (k + r.random() * .6) / many if not lod else (.55, .95)[k]; at = foot * (1 - t) ** 2 + knee * 2 * t * (1 - t) + top * t * t; yaw = a + k * 2.1 + r.uniform(-.6, .6); L = r.uniform(*o['card']) * (1.35 if lod else 1)
                    d = norm((math.cos(yaw), r.uniform(.15, .75) + (.5 if k == many - 1 else 0), math.sin(yaw))); g = r.uniform(.86, 1.12); y_ = r.uniform(-.06, .08); c = (o['tint'][0] * g * (1 + y_), o['tint'][1] * g, o['tint'][2] * g * (1 - y_))
                    # turned every way about its own twig, mostly outwards: cards that all lie flat are streaks to a walker's eye
                    face = norm(at * np.array((1, 0, 1)) + 1e-6) * r.uniform(.1, 1.1) + np.array((r.uniform(-.6, .6), r.uniform(.35, .9), r.uniform(-.6, .6)))
                    card(at - d * L * .12, d, face, L, L * .95, 1.0, c, r.randrange(4))
            b = np.zeros(len(V), dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('u', '<f4', 2), ('c', 'u1', 4), ('q', 'u1', 4)])
            for i, (x, y, z, nn, uv, c, ao, kind, wind) in enumerate(V): b[i] = ((x, y, z), (*(int(v * 127) for v in nn), 0), uv, (enc(c[0]), enc(c[1]), enc(c[2]), int(min(1, ao) * 255)), (kind, int(min(1, wind) * 255), layer, 0))
            open(f'{fl}/{f}_{vi}_{lod}v.raw', 'wb').write(b.tobytes()); open(f'{fl}/{f}_{vi}_{lod}i.raw', 'wb').write(np.array(I, '<u4').tobytes()); levels.append(len(I) // 3)
        meta['plants'].append(dict(name=name, variant=vi, layer=layer, card=-1, radius=o['R'], high=o['high'], file=f'{f}_{vi}', tris=levels[0])); print(name, vi, levels)
json.dump(meta, open(fl + '/meta.json', 'w'))
