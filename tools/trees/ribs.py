"""Where every leaf in the pictures of twigs begins and ends. A picture of a leaf does not say which way it grows, so close by nothing could be drawn
on it that runs with the leaf: no rib, no side veins, no fold, no bite out of its edge. Here each leaf of each twig is found by itself and written down
as five numbers: the foot of its blade, its tip and how wide it is. 25b lays them out as a map when the game starts.
python3 ribs.py <trees.bin> <out.js> [folder for pictures to check by]"""
import sys, io, json, struct, base64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import ConvexHull
src, out = sys.argv[1:3]; show = sys.argv[3] if len(sys.argv) > 3 else None
f = open(src, 'rb'); n = struct.unpack('<I', f.read(4))[0]; meta = json.loads(f.read(n)); base = 4 + n
def pic(r): f.seek(base + r[0]); return np.array(Image.open(io.BytesIO(f.read(r[1]))).convert('RGBA')).astype(np.float32)
table = {}
for i, name in enumerate(meta['species']):
    if name in ('spruce', 'pine'): continue
    c, s = pic(meta['textures'][i]['c']), pic(meta['textures'][i]['s']); S = c.shape[0]; on = c[..., 3] > 110
    wood = on & (c[..., 1] - c[..., 0] < 7) & (np.abs(nd.median_filter(s[..., 3], 3) - np.median(s[..., 3][on & (c[..., 1] - c[..., 0] < 2)])) < 14)
    leaf = nd.binary_opening(on & ~wood, np.ones((3, 3)), iterations=2); wood = on & ~nd.binary_dilation(leaf, iterations=1)      # what is too thin for a blade is a stalk
    # two leaves that lie over one another differ in their own tone
    tone = nd.median_filter(s[..., 3], 9); cut = leaf & (nd.maximum_filter(tone, 3) - nd.minimum_filter(tone, 3) < 22); lab, k = nd.label(nd.binary_opening(cut, np.ones((3, 3)), iterations=1)); rows = []
    wl, wk = nd.label(wood, np.ones((3, 3))); size = nd.sum(wood, wl, range(wk + 1)); big = nd.binary_dilation((size[wl] > 400) & wood, iterations=12); reach = nd.maximum(big & wood, wl, range(wk + 1)); wood &= (size[wl] > 10) & (np.array(reach)[wl] > 0)
    for q, box in enumerate(nd.find_objects(lab), 1):
        y, x = np.nonzero(lab[box] == q); y = y + box[0].start; x = x + box[1].start
        if len(x) < 150 * (S / 1024) ** 2: continue
        p = np.stack([x, y], 1).astype(float); m = p.mean(0); w, v = np.linalg.eigh(np.cov((p - m).T)); ax = v[:, 1]; long_ = np.sqrt(w[1]) * 2; thin = 1 - np.sqrt(w[0] / w[1])
        # the foot is where a stalk meets the blade, at an end and not at a side, where a twig only passes behind it
        g = 24; b0 = max(0, box[0].start - g), min(S, box[0].stop + g); b1 = max(0, box[1].start - g), min(S, box[1].stop + g); mine = lab[b0[0]:b0[1], b1[0]:b1[1]] == q
        away = nd.distance_transform_edt(~mine); wd = wood[b0[0]:b0[1], b1[0]:b1[1]]; best = None
        for far in (5, 10, 22):
            yy, xx = np.nonzero((away <= far) & wd)
            for px, py in zip(xx + b1[0], yy + b0[0]):
                e = np.array([px, py]) - m; l = np.hypot(*e); k_ = min(l / long_, 1.15) + 1.2 * thin * abs(e @ ax) / max(l, 1) - .05 * away[py - b0[0], px - b1[0]]
                if best is None or k_ > best[0]: best = (k_, e / max(l, 1))
            if best is not None: break
        if best is None: best = (0, ax if abs(ax[1]) < .5 or ax[1] < 0 else -ax)
        d = -best[1]
        if thin > .35: d = ax * np.sign(ax @ d)
        t = (p - m) @ d; a, b = m + d * np.percentile(t, .4), m + d * np.percentile(t, 99.6); u = np.abs((p - m) @ np.array([-d[1], d[0]])); rows.append([*a, *b, np.percentile(u, 99) * 1.02, len(x), len(x) / ConvexHull(p).volume])
    # two that could not be told apart are left out: better no rib than a wrong one
    R = np.array(rows); L_ = np.hypot(R[:, 2] - R[:, 0], R[:, 3] - R[:, 1]); full = R[:, 5] / (L_ * R[:, 4] * 2); good = (R[:, 6] > np.median(R[:, 6]) * .925) & (full > np.median(full) * .80) & (R[:, 4] < np.median(R[:, 4]) * 1.75 * np.maximum(1, L_ / np.median(L_)) ** .6); rows = R[good][:, :5].tolist(); print(int((~good).sum()), 'left out of', len(R), end='   ')
    table[i] = np.array(rows); print(name, len(rows), 'mean length %.0f width %.0f' % (np.hypot(*(table[i][:, 2:4] - table[i][:, :2]).T).mean(), table[i][:, 4].mean() * 2))
    if show:
        from PIL import ImageDraw
        im = Image.new('RGB', (S, S), (90, 90, 120)); q = Image.fromarray(c.astype(np.uint8)); im.paste(q.convert('RGB'), (0, 0), q.split()[3]); d = ImageDraw.Draw(im)
        for x0, y0, x1, y1, w in rows: d.line([x0, y0, x1, y1], fill=(255, 60, 60)); d.ellipse([x0 - 3, y0 - 3, x0 + 3, y0 + 3], outline=(255, 255, 0))
        im.save(f'{show}/{name}.png')
# 1024 points a side: places in quarters of a point do not matter, eighths of the picture's thousandth do not either: 12 bits are plenty
data = b''.join(np.concatenate([[i, len(r)], np.round(r * 32).clip(0, 65535).ravel()]).astype('<u2').tobytes() for i, r in table.items()); code = base64.b64encode(data).decode()
open(out, 'w').write('/* written by tools/trees/ribs.py: where each leaf in the pictures of twigs begins and ends, and how wide it is */\nwindow.SK.LEAF_RIBS = ' + json.dumps(code) + ';\n'); print(len(code), 'letters')
