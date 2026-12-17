"""The skin of the straw roofs, stalk by stalk: python tools/slama.py   writes assets/slama_a.webp (colour as a square root, height) and assets/slama_b.webp (slope, hollow, roughness).
A piece 2.4 m wide and 1.826 m down the slope that joins on to itself all round. Thirty thousand stalks of rye, each a round body four to seven millimetres thick, butts down, the way they lie in a sheaf: long ones nearly
straight down the slope, broken ones across them, every one with its own age. No photograph: the photographed coat was one of short worn stubble, and from near by it looked like felt."""
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
HERE = os.path.dirname(os.path.abspath(__file__)) + '/../'; SS = 2; W, H, WM = 2048 * SS, 1558 * SS, 2.4; MM = W / (WM * 1000); r = np.random.default_rng(16)
hgt = np.full((H, W), -9., np.float32); col = np.zeros((H, W, 3), np.float32); col[:] = (.030, .021, .012)
def noise(ny, nx, seed):      # soft noise that joins on to itself
    g = np.random.default_rng(seed).random((ny, nx)); g = np.pad(g, ((2, 3), (2, 3)), mode='wrap'); z = zoom(g, (H / ny, W / nx), order=3, mode='nearest', grid_mode=False)
    return z[int(2 * H / ny):int(2 * H / ny) + H, int(2 * W / nx):int(2 * W / nx) + W]
tuft = noise(5, 26, 1) * .6 + noise(9, 60, 2) * .4; worn = noise(7, 9, 3) * .6 + noise(16, 30, 4) * .4; n = 62000
lean = (noise(6, 14, 5) - .5) * 21 + (noise(14, 44, 6) - .5) * 20      # a handful lies all one way, the next a little other
rot_ = noise(5, 34, 8) * .7 + noise(11, 70, 9) * .3
AGE = np.array([[.375, .285, .160], [.315, .240, .140], [.255, .200, .128], [.215, .178, .130], [.150, .108, .064], [.44, .345, .205]]); PA = [.25, .27, .20, .15, .08, .05]
order = np.sort(r.random(n))
for i in range(n):
    x0, y0 = r.random() * W, r.random() * H; wild = r.random(); u = order[i]
    li = lean[int(y0), int(x0)]
    if wild < .92: ang, L = li + r.normal(0, 4.2), 55 + 330 * r.random() ** 1.9
    elif wild < .99: ang, L = li + r.normal(0, 17), r.uniform(50, 200)
    else: ang, L = r.normal(0, 60), r.uniform(50, 190)
    R = r.uniform(1.2, 2.5) * MM; L = L * MM; m = int(R + 2); ny = int(abs(L * np.cos(np.radians(ang)))) + 1; ys = np.arange(ny, dtype=np.float32); t = ys / ny; bend = r.normal(0, 4.5) * MM
    cx = x0 + np.tan(np.radians(ang)) * ys + bend * 4 * t * (1 - t); ix = np.floor(cx).astype(int)[:, None] + np.arange(-m, m + 1)[None]; d = (ix + .5 - cx[:, None]) / R; on = np.abs(d) < 1
    X, Y = ix % W, ((y0 + ys).astype(int) % H)[:, None] + 0 * ix
    z = 13 * u + 17 * (tuft[int(y0), int(x0)] - .5) + 5.5 * t[:, None] + (1.5 if wild > .985 else 0) + R / MM * np.sqrt(np.clip(1 - d * d, 0, 1)); on &= z > hgt[Y, X]
    k = r.choice(6, p=PA); c = AGE[k] * np.exp(r.normal(0, .23)) * (.60 + .80 * worn[int(y0), int(x0)]) * (1 - .42 * np.clip((rot_[int(y0), int(x0)] - .56) * 5, 0, 1)); along = 1 + .10 * np.sin(ys / r.uniform(20, 70) + r.random() * 6) + .05 * r.standard_normal(ny)
    for q in range(1, 4):      # knots on the stalk
        a = int(ny * (q - r.random() * .5) / 3); 
        if r.random() < .5: along[max(0, a - 2):a + 1] *= .62; along[a + 1:a + 3] *= 1.18
    along[-int(2 * MM):] *= 1.25; s = along[:, None] * (1 - .30 * d * d)
    v = (c[None, None] * s[..., None])[on]; hgt[Y[on], X[on]] = z[on]; col[Y[on], X[on]] = v
hgt = np.maximum(hgt, np.percentile(hgt, .2)); g = lambda a, s: gaussian_filter(a, s, mode='wrap')
hm = g(hgt, 1.0); nx = -(np.roll(hm, -1, 1) - np.roll(hm, 1, 1)) * .5 * MM; ny = -(np.roll(hm, -1, 0) - np.roll(hm, 1, 0)) * .5 * MM; nx, ny = nx * .62, ny * .62; l = np.sqrt(nx * nx + ny * ny + 1); nx, ny = nx / l, ny / l
hollow = (hgt - g(hgt, 6)) * .45 + (hgt - g(hgt, 24)) * .55; dark = np.maximum(0, np.roll(g(hgt, 1.5), 9 * SS, 0) - hgt)      # and each butt throws its small shadow on what lies below it
hollow = hollow - .35 * dark; hollow = np.clip(.50 + hollow / hollow.std() * .16, 0, 1)
col *= (1 - .72 * np.clip((.50 - hollow) / .46, 0, 1))[..., None]; col *= np.array([.2771, .2083, .1189]) / col.mean((0, 1)); lo, hi = np.percentile(hgt, [.5, 99.7]); h = np.clip((hgt - lo) / (hi - lo), 0, 1)
a = np.dstack([np.sqrt(np.clip(col, 0, 1)), h]); b = np.dstack([.5 + .5 * np.clip(nx, -1, 1), .5 + .5 * np.clip(ny, -1, 1), hollow, np.clip(.93 + .05 * (1 - h), 0, 1)])
print('height', h.mean(), h.std(), 'slopes', nx.std(), ny.std(), 'colour', col.mean((0, 1)), 'gap pct', np.percentile(hollow, [1, 5, 25, 50, 75, 95]), 'lum pct', np.percentile(col @ [.3, .6, .1], [1, 5, 25, 50, 75, 95, 99]))
half = lambda p: p.reshape(H // SS, SS, W // SS, SS, -1).mean((1, 3)); a = half(np.dstack([a[..., :3] ** 2, a[..., 3]])); a[..., :3] = np.sqrt(a[..., :3]); b = half(b)
for nme, p in (('a', a), ('b', b)): Image.fromarray(np.round(p * 255).astype(np.uint8), 'RGBA').save(HERE + f'assets/slama_{nme}.webp', quality=92, alpha_quality=92, method=6, exact=True)
