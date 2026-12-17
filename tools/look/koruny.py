"""Far crowns against near ones on the same picture (docs/grafika/07): python3 tools/look/koruny.py PAGE OUTDIR name=x,y,z,tx,ty,tz,fov ...
blizke: leaves nearer than 35 m that stand in the sun; daleke: all crowns from 45 to 400 m. Aims: far L* median not above near, far chroma p95 at most 0.85 of near, far hue not yellower (not below near)."""
import sys, os, json, threading, functools, http.server, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT + '/tools/look'); os.environ.setdefault('DPR', '2'); os.environ.setdefault('CLOUDS', '1')
import pohlady as P
from teplo import lab
from PIL import Image
from scipy.ndimage import binary_erosion
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start(); P.W, P.H = 1512, 850
page, out = sys.argv[1:3]; js = next((a[3:] for a in sys.argv[3:] if a.startswith('js=')), '1'); st = []; names = []; G = json.load(open(ROOT + '/tools/look/zlate.json'))
for a in sys.argv[3:]:
    k, _, v = a.partition('=')
    if k == 'js': continue
    if v[:1] == '@': g = G[v[1:]]; p, t, f, h = g['pos'], g['to'], g['fov'], g.get('hour', 'day')
    else: q = v.split(','); p, t, f, h = [float(x) for x in q[:3]], [float(x) for x in q[3:6]], float(q[6]), 'day'
    names.append(k); st += [dict(label='go ' + k, eval="(async()=>{SK.STILL=0;%s;SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');__sk.time(100);for(let i=0;i<7;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (js, json.dumps(p), json.dumps(t), f, h), shot=k), P.take('M:' + k, 'kind')]
F = P.run(page, out, st, os.environ.get('DOTAZ', '&desk=1'))
print('%-10s %22s   %22s' % ('', 'blizke na slnku L C95 h', 'daleke L C95 h'))
for n in names:
    k = F[n + ':kind']; L = lab(np.asarray(Image.open(out + '/' + n + '.png').convert('RGB').resize((1512, 850), Image.BOX), float) / 255); d = k[..., 1] * 1000; K = np.round(k[..., 0]); leaf = (K == 20) | (K == 22) | (K == 23)
    near = binary_erosion(leaf & (d < 35)) & (k[..., 2] > .5) & (K != 23); far = binary_erosion(leaf & (d > 45) & (d < 400)); r = []
    for m in (near, far):
        q = L[m]; C = np.hypot(q[:, 1], q[:, 2]) if m.sum() else np.zeros(1); r += [np.median(q[:, 0]), np.percentile(C, 95), np.degrees(np.arctan2(np.median(q[:, 2]), np.median(q[:, 1]))), np.percentile(q[:, 0], 90), np.median(C), m.mean() * 100] if m.sum() > 300 else [0] * 6
    print('%-10s  %5.1f %5.1f %4.0f (90.p %4.1f, C %4.1f, %4.1f %%)   %5.1f %5.1f %4.0f (90.p %4.1f, C %4.1f, %4.1f %%)   %s' % (n, *r, 'C95 daleke/blizke %.2f' % (r[7] / r[1]) if r[1] else ''))
