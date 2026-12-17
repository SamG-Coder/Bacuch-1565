"""Whole leafy boughs, two a species: what a tree is made of between forty and a hundred and
forty metres, where a twig is too small to draw by itself and a flat picture of the tree is
still too coarse. Each is put together from the twigs of sprays.py at a third of their size,
laid left and right along a stem, the lower ones in the shade of the upper."""
import sys, math, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
dst = sys.argv[1]; names = json.load(open(dst + '/meta.json'))['species']; Q = 512; W = 1024
def turn_normals(n, a):
    x = n[..., 0] - 128; y = n[..., 1] - 128; c, s = math.cos(a), math.sin(a); o = n.copy(); o[..., 0] = 128 + x * c - y * s; o[..., 1] = 128 + x * s + y * c; return o
def bough(s, rnd):
    C = Image.open(f'{dst}/{s}_spray_c.png'); N = Image.open(f'{dst}/{s}_spray_s.png'); fir = s == 'spruce'
    col = Image.new('RGBA', (W, W), (0, 0, 0, 0)); sur = Image.new('RGBA', (W, W), (128, 128, 200, 225)); d = ImageDraw.Draw(col); put = []
    def limb(x, y, a, L, depth, w):
        n = max(3, int(L / (62 if depth else 74))); sd = rnd.choice((-1, 1)); px, py = x, y
        for i in range(n):
            t = (i + 1) / n; a += rnd.uniform(-.12, .12); nx, ny = px + math.cos(a) * L / n, py + math.sin(a) * L / n
            d.line([px, py, nx, ny], fill=(88, 76, 58, 255), width=max(3, int(w * (1 - .6 * t)))); px, py = nx, ny; sd = -sd
            for q in ((sd, -sd) if depth else (sd,)):
                env = math.sin(math.pi * min(1, .22 + .74 * t)) ** .6 if not fir else 1 - .72 * t
                if depth: limb(px, py, a + q * rnd.uniform(.6, 1.0), L * .5 * env * rnd.uniform(.6, 1.1), depth - 1, w * .5)
                else: put.append((px, py, a + q * rnd.uniform(.35, .9), t))
            if i == n - 1: put.append((px, py, a, 1.0))
    limb(W / 2, W - 8, -math.pi / 2 + rnd.uniform(-.1, .1), W * .72, 1, 12)
    size = int(W * .3); tip = lambda p: (p[0] + math.cos(p[2]) * size * .8, p[1] + math.sin(p[2]) * size * .8)
    # none may reach the rim, or the card shows its square; then thinned till sky stands between the shoots
    put = [p for p in put if 66 < tip(p)[0] < W - 66 and tip(p)[1] > 66 and 40 < p[0] < W - 40]; rnd.shuffle(put); put = put[:max(9, int(len(put) * (.5 if fir else .56)))]; n = len(put)
    for k, (x, y, a, t) in enumerate(put):
        v = rnd.randrange(4); box = (v % 2 * Q, v // 2 * Q, v % 2 * Q + Q, v // 2 * Q + Q); z = int(size * rnd.uniform(.78, 1.12)); shade = .5 + .62 * (k / n) ** .8 * rnd.uniform(.85, 1.12)
        c = C.crop(box).transpose(Image.FLIP_TOP_BOTTOM).resize((z, z), Image.LANCZOS); b = N.crop(box).transpose(Image.FLIP_TOP_BOTTOM).resize((z, z), Image.LANCZOS)
        if rnd.random() < .5: c = c.transpose(Image.FLIP_LEFT_RIGHT); b = b.transpose(Image.FLIP_LEFT_RIGHT)
        ca = np.array(c).astype(np.float32); ca[..., :3] *= shade; mask = Image.fromarray(np.where(ca[..., 3] > 105, 255, 0).astype(np.uint8)); c = Image.fromarray(np.clip(ca, 0, 255).astype(np.uint8))
        deg = -math.degrees(a) - 90; b = Image.fromarray(np.clip(turn_normals(np.array(b).astype(np.float32), math.radians(-deg)), 0, 255).astype(np.uint8))
        big = lambda im: im.rotate(deg, Image.BICUBIC, expand=True)
        c, b, mask = big(c), big(b), big(mask); at = (int(x + math.cos(a) * z * .42 - c.width / 2), int(y + math.sin(a) * z * .42 - c.height / 2))
        A0 = col.getchannel('A'); col.paste((12, 17, 8), (at[0] + 5, at[1] + 10), mask.filter(ImageFilter.GaussianBlur(6)).point(lambda q: int(q * .42))); col.putalpha(A0)
        col.paste(c.convert('RGB'), at, mask); A = col.getchannel('A'); A.paste(255, at, mask); col.putalpha(A); sur.paste(b, at, mask)
    a = np.array(col).astype(np.float32); edge = 10; a[:, :edge, 3] = 0; a[:, -edge:, 3] = 0; a[:edge, :, 3] = 0
    rgb, al = a[..., :3], a[..., 3:] / 255; g = lambda im: np.array(Image.fromarray(im.astype(np.uint8)).filter(ImageFilter.GaussianBlur(20))).astype(np.float32)
    fill = g(rgb * al) / np.maximum(g(a[..., 3])[..., None] / 255, .02); rgb = rgb * al + np.clip(fill, 0, 255) * (1 - al)
    down = lambda x: x.reshape(Q, 2, Q, 2, -1).mean((1, 3))
    return np.dstack([down(rgb), down(a[..., 3:])])[::-1], down(np.array(sur).astype(np.float32))[::-1]
for si, s in enumerate(names):
    if len(sys.argv) > 2 and s not in sys.argv[2].split(','): continue
    C = np.zeros((Q, W, 4), np.uint8); S = C.copy()
    for v in range(2): c, b = bough(s, random.Random(si * 31 + v)); C[:, v * Q:v * Q + Q] = np.clip(c, 0, 255); S[:, v * Q:v * Q + Q] = np.clip(b, 0, 255)
    Image.fromarray(C).save(f'{dst}/{s}_bough_c.png'); Image.fromarray(S).save(f'{dst}/{s}_bough_s.png'); print(s, (C[..., 3] > 110).mean().round(2))
