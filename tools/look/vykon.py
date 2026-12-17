"""What a change costs and what it does to the picture, in one game: python3 tools/look/vykon.py PAGE OUT cams=les,dedina "base=" "name=js" ...
Every variant is a line of javascript run before it (and undone by the first one's, so the first must set everything back). For each place and variant: a picture at rest (40 frames),
a picture on the walk (24 steps), milliseconds, and the passes. The first variant is the truth the others are compared with: how far off in light, in colour, and how sharp."""
import sys, os, json, numpy as np
from PIL import Image
import pohlady as P
from pohlady import *
import threading, functools, http.server
if 'PORT' not in os.environ:      # its own little server, so that no other run has to be up
    class Q_(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv_ = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q_, directory=os.path.abspath(HERE + '/../../..'))); P.PORT = srv_.server_address[1]; threading.Thread(target=srv_.serve_forever, daemon=True).start()
GOLD = json.load(open(HERE + '/zlate.json')); go_ = go      # the golden views have the first say
def go(c): return go_(c) if c not in GOLD else "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');for(let i=0;i<6;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (json.dumps(GOLD[c]['pos']), json.dumps(GOLD[c]['to']), GOLD[c]['fov'], GOLD[c].get('hour', 'day'))
T = os.environ['T']; page, name = sys.argv[1:3]; V = []; cams = ['les', 'dedina']; fast = False
for a in sys.argv[3:]:
    k, _, v = a.partition('=')
    if k == 'cams': cams = v.split(',')
    elif k == 'fast': fast = True
    else: V.append((k, v))
out = T + '/vykon/' + name; os.makedirs(out, exist_ok=True); P.W, P.H = 1512, 900; os.environ['DPR'] = '2'
KEEP = "(()=>{window.AT_=[Array.from(__sk.camera.pos),__sk.camera.yaw,__sk.camera.pitch];return 1})()"
SET = "(async()=>{%s;%s;SK.STILL=0;const c=__sk.camera;for(let i=0;i<3;i++)c.pos[i]=AT_[0][i];c.yaw=AT_[1];c.pitch=AT_[2];__sk.time(100);__sk.poke(1,0);for(let i=0;i<10;i++){__sk.advance(4);await new Promise(r=>setTimeout(r,5))}return JSON.stringify(__sk.errors)})()"
MOVE = "(async()=>{const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],ms=[];__sk.time(100);for(let i=0;i<24;i++){c.pos[0]+=f[0]*.04;c.pos[2]+=f[1]*.04;c.pos[1]=SK.land.height(c.pos[0],c.pos[2])+1.65;const t=performance.now();__sk.turn(1/30);__sk.engine.finish();ms.push(performance.now()-t)}ms.sort((a,b)=>a-b);const s=__sk.stats();return {ms:ms[12],best:ms[3],slow:ms[21],tri:s.triangles,shade:s.shadowTriangles,size:s.render}})()"
PROF = "(async()=>{const q=await __sk.prof(6);return JSON.parse(JSON.stringify(q))})()"
st = []
for c in cams:
    st += [dict(label='go', eval=go(c)), dict(label='keep', eval=KEEP)]
    for k, js in V:
        st += [dict(label=f'set {c} {k}', eval=SET % (V[0][1] or '1', js or '1'), shot=f'{c}-{k}'), dict(label=f'T:{c}:{k}:m', eval=MOVE, shot=f'{c}-{k}-ide')] + ([] if fast else [dict(label=f'T:{c}:{k}:p', eval=PROF)])
F = run(page, out, st)
def look(p): return np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
def sharp(a): l = lum(a); return float(np.abs(l[1:, 1:] - l[:-1, :-1]).mean() + np.abs(l[1:, :-1] - l[:-1, 1:]).mean())
def small(a, n=24): h, w = a.shape[0] // n * n, a.shape[1] // n * n; return a[:h, :w].reshape(h // n, n, w // n, n, 3).mean((1, 3))
for c in cams:
    print('\n' + c); base = None
    for k, _ in V:
        m, p = F.get(f'{c}:{k}:m'), F.get(f'{c}:{k}:p'); line = f"  {k:12}" + (f" {m['ms']:6.1f} ms (naj {m['best']:.1f}, zle {m['slow']:.1f})" if m else ' ?')
        try: a, b = look(f'{out}/{c}-{k}.png'), look(f'{out}/{c}-{k}-ide.png')
        except Exception as e: print(line, e); continue
        if base is None: base = (a, b)
        else: line += ''.join(f"  | {w}: bod {np.abs(x - y).mean() * 255:5.2f}  plocha {np.abs(small(x) - small(y)).mean() * 255:5.2f} naj {np.abs(small(x) - small(y)).max() * 255:5.1f}  svetlo {lum(x).mean() / lum(y).mean():.3f}  ostrost {sharp(x) / sharp(y):.3f}" for w, x, y in (('stoj', a, base[0]), ('chod', b, base[1])))
        print(line)
        if p: print('      sucet %.1f: ' % p['sum'] + ', '.join(f'{q} {v:.1f}' for q, v in sorted(p['ms'].items(), key=lambda e: -e[1]) if v > .25)); print('      troj. (M): ' + ', '.join(f'{q} {v / 1e6:.2f}' for q, v in sorted(p.get('tri', {}).items(), key=lambda e: -e[1]) if v > 2e4))
