"""How yellow a picture is, the sky left out: python3 tools/look/zltost.py PICTURES.  mean Lab a*, b*, chroma of all that is not sky; goals of 16. 12.: village b* 8-12, wood 10-13"""
import sys, numpy as np
from PIL import Image
def lab(p):
    a = np.asarray(Image.open(p).convert('RGB').resize((1008, 567), Image.BOX), np.float64) / 255; l = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    x = l @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / np.array([.9505, 1, 1.089]); f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
if __name__ == '__main__':
    for p in sys.argv[1:]:
        L = lab(p); h = L.shape[0]; row = np.arange(h)[:, None] / h; sky = (L[..., 2] < -3) & (L[..., 0] > 45) & (row < .62) | (L[..., 0] > 80) & (np.abs(L[..., 2]) < 9) & (row < .5); k = ~sky; m = L[k].mean(0); s = L[sky].mean(0) if sky.sum() > 2000 else [0, 0, 0]
        print('%-34s a* %5.1f  b* %5.1f  chroma %4.1f   obloha %2.0f %%  L %.0f b* %.1f' % ('/'.join(p.split('/')[-2:]), m[1], m[2], np.hypot(L[k][:, 1], L[k][:, 2]).mean(), sky.mean() * 100, s[0], s[2]))
