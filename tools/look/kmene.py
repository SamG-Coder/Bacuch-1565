"""Depth of a wood: are far stems darker shapes before their background?   T=out python3 tools/look/kmene.py PAGE [cams=zmiesany@90,v1@8]
By distance, as the eye sees it (0..255): stems (median, and those in shade alone), crowns, undergrowth and floor, and what share of the stems stands in the sun."""
import sys, os, http.server, threading, functools
from pohlady import *
from PIL import Image
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 5195), functools.partial(Q, directory=HERE + '/../../..')); threading.Thread(target=srv.serve_forever, daemon=True).start()
T = os.environ['T']; opt = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a); cams = opt.get('cams', 'zmiesany@90,v1@8,les@100,v4@90').split(','); out = T + '/kmene-' + opt.get('name', 'x'); st = []
FX = json.load(open(opt['fixed'])) if 'fixed' in opt else {}      # the same places in an old and a new wood
at = lambda c: go(c) if c not in FX else "(async()=>{SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return 0})()" % (json.dumps(FX[c][0]), json.dumps(FX[c][1]), FX[c][2], hour)
for c in cams: st += [dict(label='go', eval=at(c)), dict(label='s', eval=settle(opt.get('code', ''), 8), shot=c)] + [take('M:' + c, m) for m in ('kind', 'paint')]
F = run(sys.argv[1], out, st, '&desk=1'); B = ((3, 12), (12, 25), (25, 40), (40, 60), (60, 100), (100, 180))
for c in cams:
    k = F[c + ':kind']; kd = np.round(k[..., 0]).astype(int); d = k[..., 1] * 1000; s = k[..., 2]; P = lum(F[c + ':paint']); I = np.asarray(Image.open(f'{out}/{c}.png').convert('RGB')).astype(np.float32); L = lum(I); print('\n' + c + '          ' + ''.join(f'{a:>7}-{b:<4}' for a, b in B))
    for n, g in (('kmene', [21]), ('koruny', [20, 22, 23]), ('podrast', [10, 11, 12]), ('zem a trava', [3, 4])):
        row = ''
        for a, b in B:
            q = np.isin(kd, g) & (d >= a) & (d < b); row += f'{np.median(L[q]):6.0f}' + (f'/{np.median(L[q & (s < .15)]) if (q & (s < .15)).sum() > 40 else -1:<3.0f}{(s[q] > .4).mean() * 100:2.0f}%' if n == 'kmene' else f'({q.mean() * 100:3.0f}%)') if q.sum() > 150 else '           -'
        print(f'{n:<14}' + row)
    q = (kd == 21); print('farba kory', ' '.join(f'{np.median(P[q & (d >= a) & (d < b)]):.3f}' if (q & (d >= a) & (d < b)).sum() > 150 else '-' for a, b in B))
    if c == 'v1@8': y, x = 75, 800; print('matovy strom: druh', np.unique(kd[40:130, 770:835], return_counts=True), 'vzdialenost', np.percentile(d[40:130, 770:835], [10, 50, 90]), 'farba', [np.round(np.median(F[c + ':paint'][40:130, 770:835][kd[40:130, 770:835] == u], 0), 3) for u in np.unique(kd[40:130, 770:835])])
