"""How deep are the darks and how gold is the sun on the ground? The numbers of brief 04, the same way for our pictures and for MAWI's.   python3 tools/look/hlbka.py picture..."""
import sys, numpy as np
from PIL import Image
from leto import lab
from forest_metrics import metrics
def row(p):
    L, A, B = lab(p); n = L.shape[0]; low = np.zeros_like(L, bool); low[int(n * .45):] = True; C = np.hypot(A, B); h = np.degrees(np.arctan2(B, A)) % 360; w = low & (h > 40) & (h <= 98) & (C > 6); s = w & (L > 55); d = low & (L > 5) & (L < 30); m = metrics(p); Lf = lab(p, 0)[0]
    sun = (np.median(L[s]), np.median(B[s]), s.sum() / low.sum() * 100) if s.sum() > 300 else (0, 0, 0); sh = np.median(L[d]); k = m.get('canopy_green_p90') or 0
    return [m['pct_below_20'], np.percentile(Lf, 1), (Lf < 6).mean() * 100, sun[0], sun[1], sun[2], sh, sun[0] / sh, m['canopy_pct_below_15'], k, m['lab_mean_a'], m['lab_mean_b'], m['green_shade_hue'], (L > 97).mean() * 100]
if __name__ == '__main__':
    T = ('pod 20 %', 'L* 1.perc', 'L*<6 %', 'zem sln L*', 'zem sln b*', 'jej %', 'tien L*', 'pomer', 'koruny <15', 'koruny p90', 'a*', 'b*', 'odt.tiena', 'prepal %')
    print(f'{"":26}' + ''.join(f'{t:>11}' for t in T)); print(f'{"ciel 04":26}' + ''.join(f'{t:>11}' for t in ('15-20', 'do 1', '', '72-75', '35-37', '', '~14', '~5.5', '8-12', 'do 150', 'drzat', 'drzat', 'drzat', '')))
    for p in sys.argv[1:]: print(f'{"/".join(p.split("/")[-2:])[-25:]:26}' + ''.join(f'{v:11.1f}' for v in row(p)))
