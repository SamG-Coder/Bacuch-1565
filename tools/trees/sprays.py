"""Turns each species' four leaves into four leafy twigs (a 1024 atlas of 512 quarters). The
generator puts one leaf on a card; on a full-grown tree that leaf would be a third of a metre
long, so each card carries the last few leaves of a shoot instead, at their true size."""
import sys, math, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, dst = sys.argv[1:3]
meta = json.load(open(src + '/meta.json'))
import os
SHAPE = json.load(open(src + '/leaf_shape.json')) if os.path.exists(src + '/leaf_shape.json') else {}      # photographed leaves: how wide each is for its length
Q = 512; SS = 2
def load(s, c): return Image.frombytes('RGBA', (512, 512), open(f'{src}/{s}_leaf_{c}.raw', 'rb').read())
# leaf length as a share of the card, how many, spread of the twig
SPEC = dict(oak=(.42, 0), linden=(.37, 0), beech=(.36, 0), birch=(.31, 0), willow=(.46, 0), alder=(.35, 0), apple=(.35, 0), hazel=(.42, 0), maple=(.42, 0), ash=(.74, 0), rowan=(.68, 0), thorn=(.29, 0))
def conifer(s, rnd, pine):
    W = Q * SS; col = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(col)
    nor = Image.new('RGB', (W, W), (128, 128, 200)); dn = ImageDraw.Draw(nor)
    base = np.array((46, 74, 40) if not pine else (74, 98, 58)); wood = (84, 62, 42, 255)
    def needle(x, y, a, L, w, shade):
        c = tuple(int(max(0, min(255, v * shade + rnd.uniform(-7, 7)))) for v in base) + (255,)
        x1, y1 = x + math.cos(a) * L, y + math.sin(a) * L
        d.line([x, y, x1, y1], fill=c, width=w); n = (int(128 - math.sin(a) * 60), int(128 + math.cos(a) * 60), 190); dn.line([x, y, x1, y1], fill=n, width=w + 1)
    def twig(x, y, a, L, depth):
        """a bough's end: side twigs in two ranks, each its own brush of needles with air between"""
        n = int(L / (6 if not pine else 7)); px, py = x, y; sd_ = rnd.choice((-1, 1)); wait = rnd.randint(4, 9); bend = rnd.uniform(-.004, .004)
        for i in range(n):
            t = i / n; a += rnd.uniform(-.03, .03) + bend; nx, ny = px + math.cos(a) * L / n, py + math.sin(a) * L / n
            d.line([px, py, nx, ny], fill=wood, width=max(2, int(7 * (1 - t) * (1 if depth else .5))))
            if not pine:
                for sd in (-1, 1):
                    for k in range(2): needle(nx, ny, a + sd * rnd.uniform(.55, 1.2), rnd.uniform(15, 25) * (1 - .3 * t), 3, rnd.uniform(.5, 1.25) + .35 * t * (0 if depth else 1))
            elif t > .35:
                for sd in (-1, 1):
                    for k in range(2): needle(nx, ny, a + sd * rnd.uniform(.25, .95), rnd.uniform(62, 98), 4, rnd.uniform(.6, 1.35))
            wait -= 1
            if depth and wait <= 0 and t < .94:
                if pine:
                    for sd in (-1, 1): twig(nx, ny, a + sd * rnd.uniform(.75, 1.0), L * .46 * (1 - .8 * t) * rnd.uniform(.8, 1.1) + 40, depth - 1)
                    wait = 9
                else:
                    sd_ = -sd_; wait = rnd.randint(4, 8) if depth == 2 else rnd.randint(5, 9)
                    if rnd.random() < .9: twig(nx, ny, a + sd_ * rnd.uniform(.6, .95), (L * (.56 if depth == 2 else .3) * (1 - .78 * t) + 22) * rnd.uniform(.6, 1.15), depth - 1)
            px, py = nx, ny
    if pine:
        # needles stand in brushes at the ends of crooked shoots, with air between
        shoots = []
        def grow(x, y, a, L, w, depth):
            n = 9; px, py = x, y
            for i in range(n):
                t = (i + 1) / n; a += rnd.uniform(-.13, .13); nx, ny = px + math.cos(a) * L / n, py + math.sin(a) * L / n; d.line([px, py, nx, ny], fill=wood, width=max(3, int(w * (1 - .6 * t))))
                if depth and i in (2, 4, 5, 7): grow(nx, ny, a + rnd.choice((-1, 1)) * rnd.uniform(.5, 1.05), L * rnd.uniform(.38, .6) * (1.1 - .45 * t), w * .6, depth - 1)
                px, py = nx, ny
            shoots.append((px, py, a, L))
        grow(W / 2, W - 4, -math.pi / 2 + rnd.uniform(-.1, .1), W * .78, 11, 2); rnd.shuffle(shoots)
        for k, (x, y, a, L) in enumerate(shoots):
            deep = .5 + .75 * k / len(shoots); B_ = rnd.uniform(80, 130); n = int(B_ * 1.5)
            for j in range(n):
                t = j / n; bx, by = x - math.cos(a) * B_ * (1 - t), y - math.sin(a) * B_ * (1 - t); side = rnd.uniform(-1, 1); needle(bx, by, a + side * (1.25 - .75 * t), rnd.uniform(62, 92) * (1 - .25 * abs(side)), 3, deep * rnd.uniform(.6, 1.3) * (.8 + .35 * t))
    else: twig(W / 2, W - 4, -math.pi / 2 + rnd.uniform(-.08, .08), W * .88, 2)
    al = col.getchannel('A'); rgb = np.array(col.convert('RGB')); surf = np.dstack([np.array(nor)[..., 0], np.array(nor)[..., 1], np.full((W, W), 200, np.uint8), np.full((W, W), 225, np.uint8)])
    return np.dstack([rgb, np.array(al)]), surf
def broad(s, rnd, v, C, N):
    """A leafy bough's end, grown the way a real one is: shoots leave the stem now left, now
    right, shorter towards the tip; leaves sit at every node, alternate, each on its own small
    stalk, laid out flat to the light. Sky shows between the shoots. Pictures 2 and 3 carry
    smaller, closer leaves: they are for trees further off, whose sprays are drawn larger."""
    size = SPEC[s][0] * (.52 if s not in ('ash', 'rowan', 'thorn', 'birch') else .72); W = Q * SS;   # true leaves are a finger long, not a hand
    far = v >= 2; L0 = W * size * (.78 if far else .96); shrubby = s in ('thorn', 'rowan')
    if s in ('ash', 'rowan'): L0 *= .8
    col = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(col); sur = Image.new('RGBA', (W, W), (128, 128, 200, 225))
    leaves = []; edge = L0 * .72
    inside = lambda x, y: edge < x < W - edge and edge < y
    def shoot(x, y, a, L, w, depth):
        step = L0 * (.62 if s not in ('ash', 'rowan') else .5); n = max(3, int(L / step)); px, py = x, y; sd = rnd.choice((-1, 1)); bend = rnd.uniform(-.09, .09) + (.05 if s == 'willow' else 0); path_ = []
        for i in range(n):
            t = (i + 1) / n; a += bend * .5 + rnd.uniform(-.13, .13); nx, ny = px + math.cos(a) * L / n, py + math.sin(a) * L / n
            if not inside(nx, ny): a += .5 * (1 if nx < W / 2 else -1) * (1 if math.sin(a) < 0 else -1); nx, ny = px + math.cos(a) * L / n * .6, py + math.sin(a) * L / n * .6
            if not inside(nx, ny): break
            path_.append((px, py, nx, ny, w * (1 - .65 * t))); px, py = nx, ny; sd = -sd
            if t > .16:
                # one leaf a node on the older wood, a tuft at the tip
                for k in range(1 if i < n - 1 else 3): leaves.append((nx, ny, a + (sd * rnd.uniform(.55, 1.15) if i < n - 1 else (k - 1) * .75 + rnd.uniform(-.15, .15)), t, depth))
            if depth and t < .95:
                many = .95 if depth == 2 else .5
                for q in ((sd, -sd) if depth == 2 and rnd.random() < .38 else (sd,)):
                    if rnd.random() > many: continue
                    env = math.sin(math.pi * min(1, .2 + .78 * t)) ** .7 if depth == 2 else (1 - .6 * t)
                    long_ = (L * .52 if depth == 2 else L * .5) * env * rnd.uniform(.55, 1.12)
                    if long_ > L0 * 1.1: shoot(nx, ny, a + q * rnd.uniform(.62, 1.05), long_, w * .55, depth - 1)
        for (x0, y0, x1, y1, ww) in path_: d.line([x0, y0, x1, y1], fill=(92, 78, 56, 255), width=max(2, int(round(ww))))
    shoot(W / 2, W - 6, -math.pi / 2 + rnd.uniform(-.12, .12), W * .9, 9, 2)
    # bare twigs get more shoots until the leaves would cover enough of the card
    need = (1.2 if far else .95) * W * W; one = (L0 * .83) ** 2 * (.62 if s != 'willow' else .3) * (.6 if s in ('ash', 'rowan') else 1)
    for k in range(26):
        if len(leaves) * one > need: break
        shoot(W / 2 + rnd.uniform(-6, 6), W * rnd.uniform(.5, .97), -math.pi / 2 + (-1) ** k * rnd.uniform(.25, .95), W * rnd.uniform(.4, .75), 7, 1)
    # only so many leaves that a third of the picture is covered: the rest is sky
    rnd.shuffle(leaves); most = (1.05 if far else .86) * W * W; area = 0; kept = []
    for l in leaves:
        area += (L0 * .83) ** 2 * (.62 if s != 'willow' else .3)
        if area > most: break
        kept.append(l)
    leaves = kept; leaves.sort(key=lambda l: l[4] + rnd.uniform(-.9, .9)); leaves = leaves[::-1]; count = len(leaves)
    for k, (x, y, ang, t, depth) in enumerate(leaves):
        q = rnd.randrange(4) if s in SHAPE or s not in ('apple', 'thorn') else (rnd.randrange(2) if rnd.random() > .035 else 2); box = (q % 2 * 256, q // 2 * 256, q % 2 * 256 + 256, q // 2 * 256 + 256)
        L = L0 * rnd.uniform(.68, 1.14) * (1 - .18 * t); wide = L * rnd.uniform(.5, 1.0) * (.42 if s == 'willow' else 1) if s not in SHAPE else L * SHAPE[s][q] * rnd.uniform(.62, 1.04) ** .9
        c = C.crop(box).transpose(Image.FLIP_TOP_BOTTOM).resize((max(3, int(wide)), max(4, int(L))), Image.LANCZOS); n = N.crop(box).transpose(Image.FLIP_TOP_BOTTOM).resize((max(3, int(wide)), max(4, int(L))), Image.LANCZOS)
        turn = -math.degrees(ang) - 90
        low = k < count * .5; shade = rnd.uniform(.56, .8) if low else rnd.uniform(.86, 1.16); warm = rnd.uniform(-.07, .08)
        ca = np.array(c).astype(np.float32); g = ca[..., :3].mean(-1, keepdims=True)
        if rnd.random() < .08: ca[..., :3] = (ca[..., :3] * .6 + g * .4) * 1.12      # turned over: the pale, dull back
        elif rnd.random() < .018: ca[..., :3] = ca[..., :3] * np.array((1.28, 1.02, .8))  # a tired one
        else: ca[..., :3] = ca[..., :3] * .86 + g * .14
        ca[..., 0] *= shade * (1 + warm); ca[..., 1] *= shade; ca[..., 2] *= shade * (1 - warm); ca[..., 3] = np.where(ca[..., 3] > 110, 255, 0)
        tx, ty = rnd.uniform(-.42, .42), rnd.uniform(-.42, .42); na = np.array(n).astype(np.float32); bx, by = na[..., 0] - 128, na[..., 1] - 128
        # every leaf is folded along its rib, one half to the light, and turned with its stalk
        half = np.linspace(-1, 1, na.shape[1], dtype=np.float32)[None, :]; fold = rnd.uniform(.12, .42) * 110; bx = bx * .9 + half * fold; ca[..., :3] *= (1 + half * rnd.uniform(-.16, .16))[..., None]
        rt = math.radians(turn); na[..., 0] = 128 + bx * math.cos(rt) - by * .9 * math.sin(rt) + tx * 110; na[..., 1] = 128 + bx * math.sin(rt) + by * .9 * math.cos(rt) + ty * 110
        mask = Image.fromarray(ca[..., 3].astype(np.uint8)); c = Image.fromarray(np.clip(ca, 0, 255).astype(np.uint8)); n = Image.fromarray(np.clip(na, 0, 255).astype(np.uint8))
        c = c.rotate(turn, Image.BICUBIC, expand=True); n = n.rotate(turn, Image.BICUBIC, expand=True); mask = mask.rotate(turn, Image.BICUBIC, expand=True)
        soft = mask.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * .34))
        sx, sy = x + math.cos(ang) * L * .16, y + math.sin(ang) * L * .16; d = ImageDraw.Draw(col); d.line([x, y, sx, sy], fill=(96, 104, 56, 255), width=3)
        cx, cy = x + math.cos(ang) * L * .6, y + math.sin(ang) * L * .6; at = (int(cx - c.width / 2), int(cy - c.height / 2))
        A0 = col.getchannel('A'); col.paste((16, 22, 10), (at[0] + 4, at[1] + 7), soft); col.putalpha(A0)
        col.paste(c.convert('RGB'), at, mask); A = col.getchannel('A'); A.paste(255, at, mask); col.putalpha(A); sur.paste(n, at, mask)
    if shrubby:
        d = ImageDraw.Draw(col); spots = rnd.sample(leaves, min(len(leaves), 1 if s == 'rowan' else 2))
        for (x, y, a, t, _) in spots:
            for k in range(40 if s == 'rowan' else 2):
                q = rnd.uniform(5.5, 8) if s == 'rowan' else rnd.uniform(6, 8.5); u, w = rnd.uniform(0, 6.28), math.sqrt(rnd.random()) * (46 if s == 'rowan' else 14); bx, by = x + math.cos(u) * w, y + math.sin(u) * w; g = rnd.uniform(.6, 1.1)
                d.ellipse([bx - q, by - q, bx + q, by + q], fill=(int(120 * g), int(34 * g), int(22 * g), 255)); d.ellipse([bx - q * .5, by - q * .7, bx, by - q * .2], fill=(int(205 * g), int(104 * g), int(80 * g), 255))
    return np.array(col), np.array(sur)
for si, s in enumerate(meta['species']):
    if len(sys.argv) > 3 and s not in sys.argv[3].split(','): continue
    C, N = load(s, 'c'), load(s, 's'); bigc = np.zeros((1024, 1024, 4), np.uint8); bigs = bigc.copy()
    for v in range(4):
        rnd = random.Random(si * 10 + v); a, b = conifer(s, rnd, s == 'pine') if s in ('spruce', 'pine') else broad(s, rnd, v, C, N)
        # spread the leaves' colour into the gaps so mips do not darken
        rgb = a[..., :3].astype(np.float32); al = a[..., 3:].astype(np.float32) / 255; im = Image.fromarray((rgb * al).astype(np.uint8)); m = Image.fromarray(a[..., 3])
        fill = np.array(im.filter(ImageFilter.GaussianBlur(26))).astype(np.float32) / np.maximum(np.array(m.filter(ImageFilter.GaussianBlur(26))).astype(np.float32)[..., None] / 255, .02)
        rgb = rgb * al + np.clip(fill, 0, 255) * (1 - al)
        def down(x): return x.reshape(Q, SS, Q, SS, -1).mean((1, 3))
        qc = np.dstack([down(rgb), down(a[..., 3:].astype(np.float32))]); qs = down(b.astype(np.float32))
        x, y = v % 2 * Q, v // 2 * Q
        bigc[y:y + Q, x:x + Q] = np.clip(qc[::-1], 0, 255); bigs[y:y + Q, x:x + Q] = np.clip(qs[::-1], 0, 255)   # stem at row 0 again
    Image.fromarray(bigc).save(f'{dst}/{s}_spray_c.png'); Image.fromarray(bigs).save(f'{dst}/{s}_spray_s.png'); print(s, (bigc[..., 3] > 110).mean().round(2))
