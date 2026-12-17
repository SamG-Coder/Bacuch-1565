"""Is it summer or is it washed out?   python3 tools/look/leto.py picture...      Lab chroma / hue of what the sun lights and what lies in the shade, by class: greens, earth and wood, sky
   python3 tools/look/leto.py koruny picture...      do the crowns shine, and has the light left them their colour?
Goals: docs/grafika/LATKA.md"""
import sys, numpy as np
from PIL import Image
def lab(p, wide=960):
    im = Image.open(p).convert('RGB'); im = im.resize((wide, round(wide * im.height / im.width)), Image.BOX) if wide else im; a = np.asarray(im, float) / 255; a = np.where(a > .04045, ((a + .055) / 1.055) ** 2.4, a / 12.92)
    X = a @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / np.array([.9505, 1, 1.089]); f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return 116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])
def row(p):
    L, A, B = lab(p); C = np.hypot(A, B); h = np.degrees(np.arctan2(B, A)) % 360; H = np.linspace(0, 1, L.shape[0])[:, None] * np.ones_like(L); sky = (h > 200) & (h < 300) & (L > 45) & (H < .6); g = (h > 95) & (h < 165) & (C > 6) & ~sky; w = (h > 25) & (h <= 95) & (C > 4) & ~sky
    f = lambda m: f'{np.median(L[m]):3.0f} {np.median(C[m]):3.0f} {np.degrees(np.arctan2(B[m].mean(), A[m].mean())) % 360:4.0f}' if m.sum() > 1500 else '      -    '
    grey = ((C < 6) & ~sky & (L > 12)).sum() / ((~sky) & (L > 12)).sum() * 100
    return [f(g & (L > 45)), f(g & (L > 25) & (L <= 45)), f(g & (L > 8) & (L <= 25)), f(w & (L > 45)), f(w & (L > 12) & (L <= 45)), f(sky), f'{grey:4.0f}', f'{C[(~sky) & (L > 12)].mean():5.1f}']
def crowns(p):
    """upper half at full size. lit: share of sunlit green (the owner's measure), chroma: mean of the greens, pale: the light took the colour out of the leaf (worst third: over the whole width one pale crown is lost in the mean)"""
    L, A, B = lab(p, 0); n = L.shape[0] // 2; L, A, B = L[:n], A[:n], B[:n]; C = np.hypot(A, B); h = np.degrees(np.arctan2(B, A)) % 360; W = L.shape[1]; g = (h >= 95) & (h <= 150) & (C > 12); s = g & (L > 55); pale = (h > 95) & (h < 180) & (C > 4) & (L > 58) & ((C < 20) | (h > 126))
    w = max(((pale[:, x:x + W // 3].mean() * 100, (x + W / 6) / W) for x in range(0, W - W // 3 + 1, W // 9)), key=lambda e: e[0]); return dict(lit=float(s.mean() * 100), chroma=float(C[g].mean()) if g.any() else 0., litchroma=float(np.median(C[s])) if s.sum() > 300 else 0., lithue=float(np.median(h[s])) if s.sum() > 300 else 0., pale=float(w[0]), at=float(w[1]))
if __name__ == '__main__' and sys.argv[1] == 'koruny':
    print(f'{"":30}{"svieti %":>10}{"chroma":>10}{"svietiace: C":>14}{"odtien":>8}{"blede %":>10}{"kde":>6}      ciel: 6-9, 23-26, aspon 28, 105-120, do 2')
    for p in sys.argv[2:]: m = crowns(p); print(f'{(p.split("/")[-2] + "/" + p.split("/")[-1])[-29:]:30}{m["lit"]:10.1f}{m["chroma"]:10.1f}{m["litchroma"]:14.0f}{m["lithue"]:8.0f}{m["pale"]:10.1f}{m["at"]:6.2f}')
elif __name__ == '__main__':
    print(f'{"L C odtien":28}' + ''.join(f'{t:>14}' for t in ('zelen slnko', 'zelen stred', 'zelen tien', 'zem slnko', 'zem tien', 'obloha', 'sede %', 'chroma'))); [print(f'{p.split("/")[-2][-12:] + "/" + p.split("/")[-1][:14]:28}' + ''.join(f'{v:>14}' for v in row(p))) for p in sys.argv[1:]]
