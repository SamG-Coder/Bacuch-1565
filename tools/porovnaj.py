"""Is it still the same picture?   python3 tools/porovnaj.py NEW_DIR [base=docs/grafika/ultra-v1/snimky] [out=report/porovnanie] [noise=docs/grafika/ultra-v1/sum.json]
      for every picture of both folders: the owner's numbers (forest_metrics.py) and their difference, how different the pictures look (1 - SSIM, 0 the same), a map of where, and one page (index.html) with
      Ultra, the new one and the map side by side. Red: over the limit (1.5 times what two runs of one and the same build differ by).
   python3 tools/porovnaj.py noise RUN_A RUN_B [out=docs/grafika/ultra-v1/sum.json]      how much two runs of one build differ: that is the natural noise (wind, particles, light settling)
   SSIM is worked out here (Gaussian window of 1.5 points, as in Wang 2004), so nothing has to be installed"""
import sys, os, json, html, glob
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H); sys.path.insert(0, H)
from forest_metrics import metrics
load = lambda p: np.asarray(Image.open(p).convert('RGB'), np.float32)
def unlike(a, b):
    """(mean, worst hundredth, map 0..1) of 1 - SSIM, the three colours apart and the worst of them taken: a change of hue alone counts too"""
    C1, C2, worst = 6.5025, 58.5225, None
    for c in range(3):
        x, y = a[..., c], b[..., c]; mx, my = blur(x, 1.5), blur(y, 1.5); xx, yy, xy = blur(x * x, 1.5) - mx * mx, blur(y * y, 1.5) - my * my, blur(x * y, 1.5) - mx * my
        d = np.clip(1 - (2 * mx * my + C1) * (2 * xy + C2) / ((mx * mx + my * my + C1) * (xx + yy + C2)), 0, 1); worst = d if worst is None else np.maximum(worst, d)
    return float(worst.mean()), float(np.percentile(worst, 99)), worst
def pairs(A, B):
    f = lambda d: {os.path.splitext(os.path.basename(p))[0]: p for p in glob.glob(d + '/*') if p.lower().endswith(('.png', '.jpg', '.webp'))}; a, b = f(A), f(B); return [(k, a[k], b[k]) for k in sorted(a) if k in b], sorted(set(a) ^ set(b))
def heat(m):
    t = np.clip(m / .6, 0, 1)[..., None]; S = np.array([[12, 14, 20], [60, 40, 120], [200, 60, 60], [255, 220, 120]], np.float32); i = np.clip((t * 3).astype(int), 0, 2)[..., 0]; f = t * 3 - i[..., None]; return (S[i] * (1 - f) + S[i + 1] * f).astype(np.uint8)
def same_size(p, q):
    a, b = load(p), load(q)
    if a.shape != b.shape: raise SystemExit(f'other size: {p} {a.shape[1]}x{a.shape[0]}, {q} {b.shape[1]}x{b.shape[0]}')
    return a, b
if __name__ == '__main__':
    arg = [a for a in sys.argv[1:] if '=' not in a]; o = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
    if arg and arg[0] == 'noise':
        P, odd = pairs(arg[1], arg[2]); N = {}
        for k, p, q in P: a, b = same_size(p, q); m, w, _ = unlike(a, b); A, B = metrics(p), metrics(q); N[k] = dict(mean=m, worst=w, metrics={n: abs(A[n] - B[n]) for n in A}); print(f'{k:20} mean {m:.4f}   worst {w:.3f}')
        out = o.get('out', R + '/docs/grafika/ultra-v1/sum.json'); os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); json.dump(N, open(out, 'w'), indent=1); print(out); raise SystemExit
    if not arg: raise SystemExit(__doc__)
    base = o.get('base', R + '/docs/grafika/ultra-v1/snimky'); out = o.get('out', R + '/report/porovnanie'); np_ = o.get('noise', R + '/docs/grafika/ultra-v1/sum.json'); N = json.load(open(np_)) if os.path.exists(np_) else {}; os.makedirs(out, exist_ok=True); P, odd = pairs(base, arg[0]); T = []; red = []; z = lambda v, n=2: f'{v:.{n}f}'.replace('.', ',')
    for k, p, q in P:
        a, b = same_size(p, q); m, w, d = unlike(a, b); A, B = metrics(p), metrics(q); lim = N[k]['mean'] * 1.5 if k in N else None; over = lim is not None and m > lim; red += [k] if over else []
        for n, im in (('ultra', a), ('nove', b)): Image.fromarray(im.astype(np.uint8)).save(f'{out}/{k}-{n}.jpg', quality=90)
        Image.fromarray(heat(d)).save(f'{out}/{k}-mapa.jpg', quality=88); limit = 'bez prahu' if lim is None else f'prah {z(lim, 4)}'; print(f'{k:20} rozdiel {m:.4f}  {limit}{"   NAD PRAHOM" if over else ""}')
        rows = ''.join(f'<tr><td>{n}</td><td>{z(A[n])}</td><td>{z(B[n])}</td><td>{z(B[n] - A[n])}</td></tr>' for n in A)
        T.append(f'<section class="{"red" if over else ""}"><h2>{html.escape(k)} <small>difference {z(m, 4)}, {limit}</small></h2><div class="g">' + ''.join(f'<figure><img loading="lazy" src="{k}-{n}.jpg"><figcaption>{t}</figcaption></figure>' for n, t in (('ultra', 'Ultra'), ('nove', 'New build'), ('mapa', 'Where they differ'))) + f'</div><details><summary>Numbers</summary><table><tr><th>Measure</th><th>Ultra</th><th>New</th><th>Difference</th></tr>{rows}</table></details></section>')
    note = '' if N else '<p><b>The noise between runs is not measured yet, so there are no thresholds.</b></p>'; miss = f'<p>Without a pair: {", ".join(odd)}</p>' if odd else ''
    open(out + '/index.html', 'w').write(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Compared with Ultra</title><style>body{{font:16px/1.5 Manrope,system-ui,sans-serif;font-weight:500;margin:24px;background:#16170f;color:#ece9dd}}h1{{font-size:28px}}h2{{font-size:20px}}small{{font-weight:500;color:#b9b5a4}}section{{margin:32px 0;padding:16px;border:1px solid #34352a}}section.red{{border:2px solid #e2513f}}section.red h2{{color:#ff8a78}}.g{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}}figure{{margin:0}}img{{width:100%;display:block}}td,th{{padding:2px 16px 2px 0;text-align:left}}@media(max-width:800px){{.g{{grid-template-columns:1fr}}}}</style><h1>Compared with Ultra</h1><p>{len(P)} views, over the threshold {len(red)}{": " + ", ".join(red) if red else ""}.</p>{note}{miss}{"".join(T)}</html>''')
    print(out + '/index.html'); sys.exit(1 if red else 0)
