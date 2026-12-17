"""References and the game measured by one rule. python3 rozbor.py out.json picture...
Everything is first scaled to a height of 1080, so that the bands mean shapes of the same size. Colours in OkLab."""
import sys, json, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def lin(a): a = a / 255.0; return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def oklab(l):
    m = l @ np.array([[.4122214708, .2119034982, .0883024619], [.5363325363, .6806995451, .2817188376], [.0514459929, .1073969566, .6299787005]])
    m = np.cbrt(np.maximum(m, 0)); return m @ np.array([[.2104542553, 1.9779984951, .0259040371], [.7936177850, -2.4285922050, .7827717662], [-.0040720468, .4505937099, -.8086757660]])
def load(p):
    im = Image.open(p).convert('RGB'); w, h = im.size
    if h != 1080: im = im.resize((round(w * 1080 / h), 1080), Image.LANCZOS)
    a = np.asarray(im).astype(np.float64).copy(); return a
def luma(a): return a @ np.array([.2126, .7152, .0722])
def bands(L, mask=None):
    """spread of lightness in bands an octave apart: size of a shape in pixels at a height of 1080"""
    out, g = {}, L
    prev = L; s = 1.0
    for k in range(10):
        b = nd.gaussian_filter(L, s); d = prev - b; out[str(int(round(s * 4)))] = float((d if mask is None else d[mask]).std()) * 100; prev = b; s *= 2
        if s > 260: break
    return out
def analyse(p, marks=True):
    a = load(p); H, W, _ = a.shape; l = lin(a); lab = oklab(l); L, A, B = lab[..., 0], lab[..., 1], lab[..., 2]; C = np.hypot(A, B); h = np.degrees(np.arctan2(B, A)) % 360
    ok = np.ones((H, W), bool); ok[:33] = ok[-33:] = False
    if marks: ok[:155, :160] = False; ok[1045:, int(W * .56):] = False
    Y = luma(a); ly = luma(l); q = lambda v, *ps: [round(float(x), 2) for x in np.percentile(v, ps)]
    r = {'jas_p1_5_25_50_75_95_99': q(Y[ok], 1, 5, 25, 50, 75, 95, 99)}
    s = np.log2(ly + 2e-3); r['clony_5_95'] = round(float(np.subtract(*np.percentile(s[ok], (95, 5)))), 2); r['clony_50_99'] = round(float(np.subtract(*np.percentile(s[ok], (99, 50)))), 2)
    r['cierne_pod_8'] = round(float((Y[ok] < 8).mean() * 100), 1); r['cierne_pod_15'] = round(float((Y[ok] < 15).mean() * 100), 1); r['biele_nad_250'] = round(float((Y[ok] > 250).mean() * 100), 2)
    r['pasma'] = {k: round(v, 2) for k, v in bands(L, ok).items()}
    # film: richness and hue by lightness, green and warm apart (fallen leaves, bark)
    gr = ok & (h > 100) & (h < 160) & (C > .015); wa = ok & (h > 25) & (h < 80) & (C > .015)
    for nm, m in (('zelene', gr), ('teple', wa)):
        t = []
        for lo in np.arange(.1, .95, .1):
            z = m & (L >= lo) & (L < lo + .1)
            if z.sum() > 900: t.append([round(lo + .05, 2), round(float(C[z].mean()), 3), round(float(np.degrees(np.arctan2(B[z].mean(), A[z].mean())) % 360)), round(float(z.sum() / m.sum() * 100), 1)])
        r[nm] = t; r[nm + '_podiel'] = round(float(m.sum() / ok.sum() * 100), 1)
    if gr.sum() > 900: r['rozptyl_odtiena_zelenej'] = round(float(h[gr].std()), 1)
    r['sytost_stred'] = round(float(C[ok & (L > .25) & (L < .7)].mean()), 3)
    # patches of sun on the ground (lowest 50 %): the border halfway between shade and sun, in stops
    g = np.zeros_like(ok); g[int(H * .5):] = True; g &= ok; sb = nd.gaussian_filter(s, 5); dark, sun = np.percentile(sb[g], 35), np.percentile(sb[g], 98)
    m = (sb > (dark + sun) / 2) & g; lb, n = nd.label(m); ar = nd.sum(m, lb, range(1, n + 1)) if n else np.zeros(1); d = np.sqrt(np.sort(ar)[::-1] * 4 / np.pi) / H * 100
    r['skvrny'] = {'podiel_%': round(float(m.sum() / g.sum() * 100), 1), 'pomer_slnko_tien': round(float(2 ** (sun - dark)), 1), 'stredna_velkost_%vysky': round(float((ar * np.sqrt(ar * 4 / np.pi)).sum() / max(ar.sum(), 1) / H * 100), 1), 'pocet_nad_1%': int((d > 1).sum()), 'najvacsie': [round(float(x), 1) for x in d[:5]]}
    # sharpness: the finest band against the next (above ~0.9 = grain and jaggies)
    b = list(r['pasma'].values()); r['zrno'] = round(b[0] / b[1], 2); r['jemne_k_velkym'] = round(sum(b[:3]) / sum(b[5:8]), 2)
    import forest_metrics; r['skript'] = {k: round(float(v), 2) for k, v in forest_metrics.metrics(p).items()}
    return r
if __name__ == '__main__':
    out = {}
    for p in sys.argv[2:]: out[p] = analyse(p, 'mawi/' in p); print(p, flush=True)
    json.dump(out, open(sys.argv[1], 'w'), indent=1, ensure_ascii=False)
