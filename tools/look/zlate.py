"""Golden views: the owner's own places, photographed and measured the same way every time.
   python3 tools/look/zlate.py NAME PAGE [speed=1] [cams=a,b] [code=JS]      -> report/zlate/NAME/*.jpg, cisla.json
   python3 tools/look/zlate.py report NAME_BEFORE NAME_AFTER                 -> report/les.html
Measures (light 0..255 of the finished picture): sun over shade on the floor (lower 45 %, 99th by median), broad contrast (picture 30 wide, deviation), share of fine detail (deviation of picture minus its blur, by the broad one),
near-black points in the upper 40 %, 90th of the green there, stems near and far, milliseconds at the size the game has on the owner's screen."""
import sys, os, json, threading, functools, http.server, shutil
import numpy as np, cv2
from pohlady import *
import pohlady as P
from forest_metrics import metrics
os.environ['CLOUDS'] = '1'      # as in play: the shadows of clouds lie on the land and are part of the light
ROOT = os.path.abspath(HERE + '/../..'); OUT = ROOT + '/report/zlate'; VIEWS = json.load(open(HERE + '/zlate.json')); TMP = os.environ.get('T', '/tmp') + '/zlate'
at = lambda v: "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (json.dumps(v['pos']), json.dumps(v['to']), v['fov'], v.get('hour', 'day'))
MOVE = "(async()=>{SK.STILL=0;const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],ms=[];for(let i=0;i<26;i++){c.pos[0]+=f[0]*.04;c.pos[2]+=f[1]*.04;const t=performance.now();__sk.turn(1/30);__sk.engine.finish();ms.push(performance.now()-t);if(i%8==0)await new Promise(r=>setTimeout(r,0))}ms.splice(0,6);ms.sort((a,b)=>a-b);const s=__sk.engine.stats;return JSON.stringify({ms:ms[ms.length>>1],tri:s.triangles,shade:s.shadowTriangles})})()"
PROF = "(async()=>{const q=await __sk.prof(8);return JSON.stringify(q)})()"
def measure(path):
    m = metrics(path); return dict(pomer=m['ground_sun_shade_ratio'], plochy=m['large_scale_contrast'], detail=m['fine_to_large'], tmave=m['pct_below_20'], cierne=m['canopy_pct_below_15'], koruny=m['canopy_green_p90'], a=m['lab_mean_a'], b=m['lab_mean_b'], zelslnko=m['green_lit_chroma'], zeltien=m['green_shade_hue'], hneda=m['brown_share_pct'], median=m['median'], p99=m['p99'], ostrost=ostro(path))
def ostro(path):
    """how sharp: spread of the Laplacian of light, at the size it was taken"""
    return float(cv2.Laplacian(cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2GRAY), cv2.CV_32F).var())
def shoot(name, page, opt):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
    cams = opt.get('cams', ','.join(VIEWS)).split(','); code = opt.get('code', ''); os.makedirs(f'{OUT}/{name}', exist_ok=True); file = f'{OUT}/{name}/cisla.json'; R = json.load(open(file)) if os.path.exists(file) else {}
    P.W, P.H = 1512, 850; os.environ['DPR'] = '2'; st = []
    for c in cams:
        st += [dict(label='go', eval=at(VIEWS[c])), dict(label='s', eval=settle(code, 8), shot=c)]
        if 'speed' in opt: st += [dict(label=f'T:{c}:m', eval=MOVE), dict(label=f'T:{c}:p', eval=PROF), dict(label='x', eval='(__sk.resume(),1)')]
    F = run(page, TMP, st, '&desk=1' if code else '')
    for c in cams:
        img = cv2.imread(f'{TMP}/{c}.png'); cv2.imwrite(f'{OUT}/{name}/{c}.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 93]); R.setdefault(c, {}).update(measure(f'{TMP}/{c}.png')); m = F.get(c + ':m')
        for q, v in ((c + ':m', 'rychlost'), (c + ':p', 'kroky')):
            x = F.get(q); x = json.loads(x) if isinstance(x, str) else x
            if x: R[c][v] = x
    P.W, P.H = 980, 552; os.environ['DPR'] = '1'; st = []
    for c in cams: st += [dict(label='go', eval=at(VIEWS[c])), dict(label='s', eval=settle(code, 8), shot=c)] + [take('M:' + c, 'kind')]
    F = run(page, TMP + '2', st, '&desk=1')
    for c in cams:
        if c + ':kind' not in F: continue
        k = F[c + ':kind']; kd = np.round(k[..., 0]).astype(int); d = k[..., 1] * 1000; s = k[..., 2]; L = lum(cv2.imread(f'{TMP}2/{c}.png')[..., ::-1].astype(np.float32)); q = lambda m: float(np.median(L[m])) if m.sum() > 120 else None; b = kd == 21
        R[c].update(kmen_blizko_slnko=q(b & (d < 20) & (s > .4)), kmen_blizko_tien=q(b & (d < 20) & (s < .15)), kmen_daleko=q(b & (d > 30)), kmen_daleko_tien=q(b & (d > 30) & (s < .15)))
    json.dump(R, open(file, 'w'), indent=1); table(R)
ROWS = [('pomer', 'sun / shade on the ground', 2, 'at least 4.5'), ('plochy', 'contrast of large areas', 1, '28–40'), ('detail', 'share of fine detail', 2, '0.8-1.0'), ('tmave', 'below brightness 20, %', 1, '8–12'), ('cierne', 'nearly black in the crowns, %', 1, '< 3'), ('koruny', 'crowns, 90th percentile', 0, '110–140'), ('a', 'tint a*', 1, '-3 to -4.5'), ('b', 'tint b*', 1, '9–11'), ('zelslnko', 'green in sun, chroma', 1, '28–33'), ('zeltien', 'green in shade, hue deg', 0, '125–135'), ('hneda', 'share of brown, %', 1, '< 8'), ('ostrost', 'sharpness (Laplacian)', 0, 'not less'), ('kmen_daleko', 'far trunks', 0, '50–80'), ('median', 'median brightness', 0, '')]
num = lambda v, n: '–' if v is None else f'{v:.{n}f}'
def table(R):
    print(f"{'':30}" + ''.join(f'{c[:10]:>11}' for c in R))
    for k, t, n, goal in ROWS: print(f'{t:30}' + ''.join(f'{num(R[c].get(k), n):>11}' for c in R) + '   ' + goal)
    if any('rychlost' in R[c] for c in R): print(f"{'ms na snimku':30}" + ''.join(f"{num(R[c].get('rychlost', {}).get('ms'), 1):>11}" for c in R))
def report(a, b):
    A, B = (json.load(open(f'{OUT}/{n}/cisla.json')) for n in (a, b)); refs = sorted(os.listdir(OUT + '/ref')) if os.path.isdir(OUT + '/ref') else []; M = {r: measure(f'{OUT}/ref/{r}') for r in refs}; H = []
    def ms(R, c): return R[c].get('rychlost', {}).get('ms')
    for c, v in VIEWS.items():
        if c not in A or c not in B: continue
        rows = ''.join(f'<tr><td>{t}</td><td>{num(A[c].get(k), n)}</td><td><b>{num(B[c].get(k), n)}</b></td><td>{goal}</td></tr>' for k, t, n, goal in ROWS)
        if ms(A, c) and ms(B, c): rows += f'<tr><td>ms a frame</td><td>{num(ms(A, c), 1)}</td><td><b>{num(ms(B, c), 1)}</b></td><td>not more</td></tr><tr><td>frames a second</td><td>{num(1000 / ms(A, c), 1)}</td><td><b>{num(1000 / ms(B, c), 1)}</b></td><td>not less</td></tr>'
        H.append(f'<section><h2>{v["nazov"]}</h2><div class=p><img class=u src="zlate/{b}/{c}.jpg"><img class=o src="zlate/{a}/{c}.jpg"><i></i><input type=range min=0 max=100 value=50 aria-label="Before and after"><span>before</span><span>after</span></div><table><tr><th></th><th>before</th><th>after</th><th>target</th></tr>{rows}</table></section>')
    R = ''.join(f'<figure><img src="zlate/ref/{r}"><figcaption>{r.rsplit(".", 1)[0]}: sun/shade {num(M[r]["pomer"], 1)} · areas {num(M[r]["plochy"], 0)} · detail {num(M[r]["detail"], 2)} · black {num(M[r]["cierne"], 1)} % · crowns {num(M[r]["koruny"], 0)}</figcaption></figure>' for r in refs)
    open(ROOT + '/report/les.html', 'w').write('''<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width"><title>Woods: before and after</title><style>body{margin:0;background:#15160f;color:#e9e6da;font:500 16px/1.5 Manrope,system-ui,sans-serif}main{max-width:1500px;margin:auto;padding:32px 20px}h1{font-size:32px;margin:0 0 24px}h2{font-size:22px;margin:40px 0 12px}.p{position:relative;overflow:hidden;--x:50%}.p img{display:block;width:100%}.p .o{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--x)) 0 0)}.p i{position:absolute;top:0;bottom:0;left:var(--x);width:2px;background:#fff}.p input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0}.p span{position:absolute;bottom:12px;left:12px;background:#000a;padding:4px 10px}.p span:last-child{left:auto;right:12px}table{border-collapse:collapse;margin:14px 0;font-variant-numeric:tabular-nums}td,th{padding:5px 22px 5px 0;text-align:left;border-bottom:1px solid #3a3b2f}.r{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px}figure{margin:0}figure img{width:100%}figcaption{font-size:14px;margin-top:6px}</style><main><h1>Woods: before and after</h1>''' + ''.join(H) + '<h2>References</h2><div class=r>' + R + '</div></main><script>for(const p of document.querySelectorAll(".p"))p.querySelector("input").oninput=e=>p.style.setProperty("--x",e.target.value+"%")</script></html>')
    print('report/les.html')
if __name__ == '__main__':
    if sys.argv[1] == 'report': report(sys.argv[2], sys.argv[3])
    else: shoot(sys.argv[1], sys.argv[2], dict(a.split('=', 1) for a in sys.argv[3:]))
