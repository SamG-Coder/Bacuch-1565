"""Try things quickly: one loading of the game, several versions of the light at the owner's places, numbers by forest_metrics.py.
   T=out python3 tools/look/pokus.py PAGE cams=moj,husty name1="JS" name2="JS" ...      (before each version the light desk is reset and SHOW/CHECK/SWAP are 0)
   DPR=2 for the size of the owner's screen (default 1: quick)"""
import sys, os, json, http.server, threading, functools
import pohlady as P
from pohlady import *
from forest_metrics import metrics
os.environ['CLOUDS'] = os.environ.get('CLOUDS', '1'); os.environ.setdefault('DPR', '1'); P.W, P.H = 1512, 850
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=HERE + '/../../..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
VIEWS = json.load(open(HERE + '/zlate.json')); arg = [a.split('=', 1) for a in sys.argv[2:]]; cams = dict(arg).get('cams', 'moj').split(','); tries = [(k, v) for k, v in arg if k != 'cams'] or [('x', '')]; out = os.environ['T'] + '/pokus'; st = []
at = lambda v: "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=SK.SWAP=0;SK.LIGHT.live&&SK.LIGHT.reset();await __sk.view(%s,%s,%s,'%s');__sk.time(4);for(let i=0;i<3;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (json.dumps(v['pos']), json.dumps(v['to']), v['fov'], v.get('hour', 'day'))
for c in cams:
    for n, js in tries: st += [dict(label='go', eval=at(VIEWS[c])), dict(label='s', eval=settle(js, 6), shot=f'{c}-{n}')]
run(sys.argv[1], out, st, '&desk=1')
KEYS = (('ground_sun_shade_ratio', 'slnko/tien', 2), ('large_scale_contrast', 'plochy', 1), ('fine_to_large', 'detail', 2), ('pct_below_20', 'pod 20 %', 1), ('canopy_pct_below_15', 'cierne %', 1), ('canopy_green_p90', 'koruny', 0), ('median', 'median', 0), ('lab_mean_a', 'a*', 1), ('lab_mean_b', 'b*', 1), ('green_lit_chroma', 'zel.slnko C', 1), ('green_shade_hue', 'zel.tien h', 0), ('brown_share_pct', 'hnede %', 1))
print(' ' * 24 + ''.join(f'{t:>12}' for _, t, _ in KEYS))
for c in cams:
    for n, _ in tries: m = metrics(f'{out}/{c}-{n}.png'); print(f'{c + "-" + n:24}' + ''.join(f'{m[k]:12.{d}f}' for k, _, d in KEYS))

"""Colour by lightness, beside the middle of the six broadleaf woods of the reference (tools/look/rozbor.py): z = greens, t = warm (litter, bark); chroma x1000 / hue"""
import numpy as np
from rozbor import load, lin, oklab
def farby(p):
    a = load(p); l = oklab(lin(a)); L, A, B = l[..., 0], l[..., 1], l[..., 2]; C = np.hypot(A, B); h = np.degrees(np.arctan2(B, A)) % 360; o = []
    for m in ((h > 100) & (h < 160) & (C > .015), (h > 25) & (h < 80) & (C > .015)):
        for x in (.2, .4, .6, .8):
            z = m & (L >= x) & (L < x + .1); o.append('%3.0f/%3.0f' % (C[z].mean() * 1000, np.degrees(np.arctan2(B[z].mean(), A[z].mean())) % 360) if z.sum() > 600 else '   -   ')
        o.append('%3.0f%%' % (m.mean() * 100))
    return '  '.join(o)
print('\n' + ' ' * 24 + 'zelene  L .25     .45      .65      .85  podiel | teple .25  .45      .65      .85  podiel'); print(f"{'PREDLOHY (stred 6)':24} 40/125   67/120   90/115  100/113  55%    31/ 65   56/ 67   70/ 70   71/ 73  15%")
for c in cams:
    for n, _ in tries: print(f'{c + "-" + n:24}', farby(f'{out}/{c}-{n}.png'))
