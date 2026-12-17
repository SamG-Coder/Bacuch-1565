"""Is the picture quiet while one walks? A walk of a few steps, every picture of it taken, each laid over its neighbours and compared.
   T=out python3 tools/look/pohyb.py PAGE cams=moj,dedina [frames=9] [speed=1.4] [turn=0] name1="JS" name2="JS"      (DPR=2 is the size of the owner's screen and the default; QUERY='&aa=fxaa' for a picture that gathers nothing over time)
   speed: metres a second (30 pictures a second); turn: degrees a second, the head turning while one walks
What it tells, light 0..255:
  blik      flicker: how far a picture stands from the mean of the one before and the one after, both moved by optical flow to where things lie now. What moves evenly cancels out; what blinks, crawls or jumps stays
  blik95    the same, the worst twentieth of the points
  mihot %   share of points that jump by more than 12
  hrany     flicker on edges alone (where the picture is steep): teeth and crawling rims
  hore/dole upper two fifths (crowns) and lower two fifths (ground)
  ostrost   spread of the Laplacian while walking; stoji: the same after standing still (what the gathering of pictures brings at rest)
  smuha %   how much softer the walk is than the stand
  stoj.blik flicker with the camera at rest: wind, water and grain
With DPR=2 every row comes twice. The second, /2, is the same walk made half as large: four looks for every point. Held against a run with DPR=1 it says how much any smoothing of edges could bring at most"""
import sys, os, json, http.server, threading, functools
import numpy as np, cv2
import pohlady as P
from pohlady import *
os.environ['CLOUDS'] = '1'; os.environ.setdefault('DPR', '2'); P.W, P.H = 1512, 850
OPT = ('cams', 'frames', 'speed', 'turn')
def gray(p): return cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2GRAY)
def sharp(g): return float(cv2.Laplacian(g, cv2.CV_32F).var())
DIS = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def onto(now, other):
    """other, moved to where its things lie in now; and where that can be trusted (there and back again ends where it began)"""
    f = DIS.calc(now, other, None); b = DIS.calc(other, now, None); h, w = now.shape; X, Y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); mx, my = X + f[..., 0], Y + f[..., 1]
    back = cv2.remap(b, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(99, 99)); sure = (np.hypot(f[..., 0] + back[..., 0], f[..., 1] + back[..., 1]) < 1.0) & (mx > 1) & (my > 1) & (mx < w - 2) & (my < h - 2)
    return cv2.remap(other.astype(np.float32), mx, my, cv2.INTER_CUBIC), sure
def flicker(files):
    out = []; heat = None
    for a, b, c in zip(files, files[1:], files[2:]):
        A, B, C = gray(a), gray(b), gray(c); a_, sa = onto(B, A); c_, sc = onto(B, C); d = np.abs(B.astype(np.float32) - (a_ + c_) / 2); ok = sa & sc; g = cv2.GaussianBlur(B, (0, 0), 1.0).astype(np.float32); steep = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)) > 60; H = B.shape[0]; up = np.zeros_like(ok); up[:H * 2 // 5] = True; low = np.zeros_like(ok); low[H * 3 // 5:] = True
        m = lambda k: float(d[k].mean()) if k.sum() > 500 else float('nan'); out.append((m(ok), float(np.percentile(d[ok], 95)), float((d[ok] > 12).mean() * 100), m(ok & steep), m(ok & up), m(ok & low), float(ok.mean() * 100))); heat = d * ok if heat is None else heat + d * ok
    return np.mean(out, 0), heat / max(len(files) - 2, 1)
def halved(files):
    out = []
    for f in files: a = cv2.imread(f); o = f.replace('.png', '-pol.png'); cv2.imwrite(o, cv2.resize(a, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)); out.append(o)
    return out
WALK = "(async()=>{SK.STILL=0;const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],l=Math.hypot(f[0],f[1])||1;window.STEP=(s,r)=>{c.pos[0]+=f[0]/l*s/30;c.pos[2]+=f[1]/l*s/30;c.yaw+=r*Math.PI/180/30;__sk.turn(1/30);__sk.engine.finish();return 1};return 1})()"
if __name__ == '__main__':
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=HERE + '/../../..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
    VIEWS = json.load(open(HERE + '/zlate.json')); arg = [a.split('=', 1) for a in sys.argv[2:]]; opt = {k: v for k, v in arg if k in OPT}; tries = [(k, v) for k, v in arg if k not in OPT] or [('x', '')]; cams = opt.get('cams', 'moj').split(','); N, speed, turn = int(opt.get('frames', 9)), opt.get('speed', '1.4'), opt.get('turn', '0'); out = os.environ['T'] + '/pohyb'; st = []
    at = lambda v: "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=SK.SWAP=0;SK.LIGHT.live&&SK.LIGHT.reset();await __sk.view(%s,%s,%s,'%s');__sk.time(4);for(let i=0;i<3;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (json.dumps(v['pos']), json.dumps(v['to']), v['fov'], v.get('hour', 'day'))
    for c in cams:
        for n, js in tries:
            st += [dict(label='go', eval=at(VIEWS[c])), dict(label='s', eval=settle(js, 4), shot=f'{c}-{n}-s0')] + [dict(label='s', eval='__sk.advance(1)', shot=f'{c}-{n}-s{i}') for i in (1, 2)]
            st += [dict(label='w', eval=WALK)] + [dict(label='w', eval=f'STEP({speed},{turn})') for _ in range(5)] + [dict(label='w', eval=f'STEP({speed},{turn})', shot=f'{c}-{n}-{i:02d}') for i in range(N)]
    run(sys.argv[1], out, st, '&desk=1' + os.environ.get('QUERY', '')); R = {}; KEYS = ('blik', 'blik95', 'mihot %', 'hrany', 'hore', 'dole', 'ostrost', 'stoji', 'smuha %', 'stoj.blik', 'zarovnane %'); print(' ' * 22 + ''.join(f'{k:>12}' for k in KEYS))
    for c in cams:
        for n, _ in tries:
            F0, S0 = [f'{out}/{c}-{n}-{i:02d}.png' for i in range(N)], [f'{out}/{c}-{n}-s{i}.png' for i in range(3)]
            for tag, F, S in [('', F0, S0)] + ([('/2', halved(F0), halved(S0))] if os.environ['DPR'] == '2' else []):
                m, heat = flicker(F); s, _ = flicker(S); w, r = float(np.mean([sharp(gray(f)) for f in F[2::3]])), sharp(gray(S[2])); row = dict(zip(KEYS, [*m[:6], w, r, (1 - w / r) * 100, s[0], m[6]])); R[f'{c}/{n}{tag}'] = row
                if not tag: cv2.imwrite(f'{out}/{c}-{n}-mapa.png', cv2.applyColorMap(np.clip(heat * 8, 0, 255).astype(np.uint8), cv2.COLORMAP_INFERNO))
                print(f'{c + "-" + n + tag:22}' + ''.join(f'{row[k]:12.2f}' if row[k] < 100 else f'{row[k]:12.0f}' for k in KEYS))
    json.dump(R, open(out + '/cisla.json', 'w'), indent=1)
