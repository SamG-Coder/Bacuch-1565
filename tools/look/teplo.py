"""Warm light, cool shade: python3 tools/look/teplo.py PICTURES.  Three numbers of 16 December (docs/grafika/06), the sky left out, in Lab:
zelen  chroma of what is green and stands in the sun (aim 25-32) | slnko b* of sunlit places (15-19) | tien b* of shade in the open (3-5) | hneda hue and saturation of sunlit wood and straw (25-45, 15-30 %)
With NAME.slnko.png beside a picture (SK.CHECK = 3: how much sun each point gets) the sun is known and not guessed; without it (photographs, other games) it goes by lightness against the picture's own middle."""
import sys, os, colorsys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
def lab(a):
    l = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); x = l @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / np.array([.9505, 1, 1.089]); f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def one(p, guess=False):
    a = np.asarray(Image.open(p).convert('RGB').resize((1512, 850), Image.BOX), float) / 255; L = lab(a); h, w = L.shape[:2]; row = np.arange(h)[:, None] / h; C = np.hypot(L[..., 1], L[..., 2]); H = np.degrees(np.arctan2(L[..., 2], L[..., 1])) % 360
    sky = ((L[..., 2] < -3) & (L[..., 0] > 45) & (row < .62)) | ((L[..., 0] > 78) & (C < 12) & (row < .5)); m = p.rsplit('.', 1)[0] + '.slnko.png'
    if os.path.exists(m) and not guess: s = np.asarray(Image.open(m).convert('L').resize((1512, 850), Image.BOX), float) / 255; sun, shade = s > .75, s < .12
    else:      # what is lighter than round about and light in itself stands in the sun
        l = gaussian_filter(L[..., 0], 2); g = l[~sky]; hi, lo = np.percentile(g, 72), np.percentile(g, 35); sun, shade = l > max(hi, 42), (l < min(lo, 36))
    sun, shade = sun & ~sky & (L[..., 0] > 25), shade & ~sky & (L[..., 0] > 8); green = sun & (H > 95) & (H < 160) & (C > 6); brown = sun & (H > 45) & (H < 92); v = a[brown].mean(0) if brown.sum() > 500 else np.zeros(3); hs = colorsys.rgb_to_hsv(*v)
    return C[green].mean() if green.sum() > 500 else 0, L[sun][:, 2].mean(), L[shade][:, 2].mean(), L[shade][:, 1].mean(), hs[0] * 360, hs[1] * 100, L[~sky][:, 2].mean(), sun.mean() * 100, shade.mean() * 100, H[green].mean() if green.sum() > 500 else 0, L[green][:, 0].mean() if green.sum() > 500 else 0
if __name__ == '__main__':
    print('%-38s %6s %6s %6s %7s   %s' % ('', 'zelen', 'slnko', 'tien', 'hneda', 'cele b*, podiel slnka/tiena %, odtien a svetlost zelene'))
    for p in sys.argv[1:]: r = one(p, 'ODHAD' in os.environ); print('%-38s %6.1f %6.1f %6.1f %3.0f/%2.0f%%   %5.1f  %2.0f/%2.0f  %3.0f L%.0f  a*t %.1f' % ('/'.join(p.split('/')[-2:]), r[0], r[1], r[2], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[3]))
