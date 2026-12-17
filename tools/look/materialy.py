"""The same material in sun and in shade: colour, ratio of light per channel, shift of hue, width of the shadow edge."""
import sys, os, json, numpy as np
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rozbor import load, lin, oklab, luma
M = 'report/mawi/m%02d.webp'
BOX = [ # name, picture, x0 y0 x1 y1 (at a height of 1080), kind
 ('opadanka', M % 16, 440, 680, 1000, 940), ('opadanka', M % 13, 400, 480, 1000, 900), ('opadanka', M % 12, 1440, 900, 1900, 1030), ('opadanka', M % 14, 1150, 510, 1500, 640), ('opadanka', M % 15, 560, 780, 1300, 960), ('opadanka', M % 3, 0, 620, 620, 900), ('opadanka', M % 4, 800, 330, 1250, 640), ('opadanka', M % 17, 950, 600, 1250, 800), ('ihlicie', M % 9, 600, 580, 1200, 800),
 ('kmen', M % 12, 1250, 60, 1420, 560), ('kmen', M % 16, 1450, 40, 1630, 560), ('kmen', M % 13, 215, 60, 330, 640), ('kmen', M % 15, 1050, 60, 1290, 700), ('kmen', M % 3, 1560, 60, 1800, 880), ('kmen', M % 9, 1260, 60, 1420, 560),
 ('listy', M % 14, 920, 120, 1290, 430), ('listy', M % 13, 1060, 190, 1400, 390), ('listy', M % 18, 700, 220, 1060, 460), ('listy', M % 12, 60, 180, 420, 620), ('listy', M % 15, 520, 120, 1000, 480), ('listy proti slnku', M % 5, 1480, 180, 1900, 520), ('listy proti slnku', M % 5, 1040, 60, 1400, 480),
 ('mach', M % 3, 340, 180, 600, 600), ('mach', M % 17, 1240, 300, 1700, 700), ('mach', M % 13, 60, 740, 440, 960),
]
def game(n): # the same places in the main view of the game
    p = 'report/zlate/%s/moj.jpg' % n; k = 1080 / 1448
    return [(a, p) + tuple(int(v * k) for v in b) for a, b in (('opadanka', (560, 800, 1240, 900)), ('opadanka', (1900, 860, 2420, 1000)), ('opadanka', (640, 1050, 1120, 1180)), ('kmen', (300, 60, 390, 740)), ('kmen', (2230, 420, 2320, 800)), ('kmen', (1262, 330, 1300, 680)), ('listy', (1400, 60, 2050, 560)), ('listy', (430, 280, 1000, 620)), ('listy', (1700, 800, 2100, 1000)), ('mach', (60, 900, 440, 950)))]
def hexa(l): s = np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 0) ** (1 / 2.4) - .055); return '#%02x%02x%02x' % tuple(int(round(min(max(v, 0), 1) * 255)) for v in s)
cache = {}
def one(nm, p, x0, y0, x1, y1):
    if p not in cache: cache[p] = load(p)
    a = cache[p][y0:y1, x0:x1]; l = lin(a); lab = oklab(l); s = np.log2(l @ np.array([.2126, .7152, .0722]) + 1e-3); h = np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) % 360; C = np.hypot(lab[..., 1], lab[..., 2])
    m = np.ones_like(s, bool)
    if nm.startswith('opad') or nm == 'ihlicie': m = (h < 92) | (h > 330)
    if nm.startswith('listy'): m = (h > 95) & (h < 170)
    sb = nd.gaussian_filter(s, 4); lo, hi = np.percentile(sb[m], 12), np.percentile(sb[m], 93); t = np.linspace(lo, hi, 60); best = max(t[5:-5], key=lambda c: (lambda u, v: len(u) * len(v) * (u.mean() - v.mean()) ** 2)(sb[m & (sb < c)], sb[m & (sb >= c)]))
    sh, su = m & (sb < best - .25 * (hi - lo) * .5), m & (sb > best + .25 * (hi - lo) * .5)
    S, T = l[su].mean(0), l[sh].mean(0); f = lambda z: (float(np.hypot(lab[..., 1][z].mean(), lab[..., 2][z].mean())), float(np.degrees(np.arctan2(lab[..., 2][z].mean(), lab[..., 1][z].mean())) % 360))
    # width of the edge: steepest slope of the smoothed lightness at the border, against the jump
    L2 = nd.gaussian_filter(lab[..., 0], 2.2); gy, gx = np.gradient(L2); G = np.hypot(gx, gy); e = np.abs(sb - best) < .12 * (hi - lo); step = lab[..., 0][su].mean() - lab[..., 0][sh].mean(); w = step / np.percentile(G[e], 75) if e.sum() > 30 else 0
    r = S / T
    return dict(m=nm, img=os.path.basename(os.path.dirname(p)) + '/' + os.path.basename(p), slnko=hexa(S), tien=hexa(T), pomer=round(float(luma(S) / luma(T)), 1), rgb=[round(float(v / r[1]), 2) for v in r], C_s=round(f(su)[0], 3), C_t=round(f(sh)[0], 3), h_s=round(f(su)[1]), h_t=round(f(sh)[1]), L_s=round(float(lab[..., 0][su].mean()), 2), L_t=round(float(lab[..., 0][sh].mean()), 2), podiel=round(float(su.sum() / (su.sum() + sh.sum())), 2), hrana=round(float(w), 1), textura=round(float(np.std((lab[..., 0] - nd.gaussian_filter(lab[..., 0], 6))[su])), 3), textura_t=round(float(np.std((lab[..., 0] - nd.gaussian_filter(lab[..., 0], 6))[sh])), 3))
if __name__ == '__main__':
    out = [one(*b) for b in BOX]
    for n in sys.argv[2:]: out += [one(*b) for b in game(n)]
    json.dump(out, open(sys.argv[1], 'w'), indent=1)
    print('%-18s %-18s %-8s %-8s %5s %-18s %5s %5s %4s %4s %5s %5s %5s %5s %5s %5s' % ('material', 'obr', 'slnko', 'tien', 'pomer', 'R:G:B slnko/tien', 'C_sl', 'C_ti', 'h_sl', 'h_ti', 'L_sl', 'L_ti', 'podi', 'hrana', 'tex_s', 'tex_t'))
    for o in out: print('%-18s %-18s %-8s %-8s %5.1f %-18s %5.3f %5.3f %4d %4d %5.2f %5.2f %5.2f %5.1f %5.3f %5.3f' % (o['m'], o['img'], o['slnko'], o['tien'], o['pomer'], o['rgb'], o['C_s'], o['C_t'], o['h_s'], o['h_t'], o['L_s'], o['L_t'], o['podiel'], o['hrana'], o['textura'], o['textura_t']))
