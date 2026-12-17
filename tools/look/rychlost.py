"""How long a picture takes, at the size the player has it.   python3 tools/look/rychlost.py PAGE[,PAGE2] [cams=smrecina@180,les,dedina]
For each place the whole picture in milliseconds while walking, triangles, and the dearest passes as the card itself clocks them. Two pages: side by side, the faults of speed are the rows that grew."""
import sys, os, json
import pohlady as P
from pohlady import *
import threading, functools, http.server
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.dirname(os.path.abspath(__file__)) + '/../../..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
T = os.environ['T']; pages = sys.argv[1].split(','); opt = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a); cams = opt.get('cams', 'smrecina@180,zmiesany,les,dedina').split(','); R = {}
if 'fixed' in opt:      # the same places in an old and a new wood: { name: [eye, target, fov] }
    FX = json.load(open(opt['fixed'])); go0 = go; go = lambda c: go0(c) if c not in FX else "(async()=>{SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return 0})()" % (json.dumps(FX[c][0]), json.dumps(FX[c][1]), FX[c][2], hour)
MOVE = "(async()=>{SK.STILL=0;const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],ms=[],cpu=[];for(let i=0;i<26;i++){c.pos[0]+=f[0]*.04;c.pos[2]+=f[1]*.04;c.pos[1]=SK.land.height(c.pos[0],c.pos[2])+1.65;const t=performance.now();__sk.turn(1/30);cpu.push(performance.now()-t);__sk.engine.finish();ms.push(performance.now()-t);if(i%8==0)await new Promise(r=>setTimeout(r,5))}ms.sort((a,b)=>a-b);const s=__sk.stats();cpu.sort((a,b)=>a-b);return {ms:ms[13],best:ms[3],cpu:cpu[13],slow:ms[23],tri:s.triangles,shade:s.shadowTriangles,size:s.render}})()"
PROF = "(async()=>{const q=await __sk.prof(8);return Array.isArray(q)?q:JSON.parse(JSON.stringify(q))})()"
for p in pages:
    P.W, P.H = 1512, 900; os.environ['DPR'] = '2'; st = []
    for c in cams: st += [dict(label='go', eval=go(c)), dict(label=f'T:{c}:m', eval=MOVE), dict(label=f'T:{c}:p', eval=PROF), dict(label='x', eval='(__sk.resume(),1)')]
    st = [dict(viewport=[1512, 900, 2], label='size', eval='1')] + st; F = run(p, T + '/rychlost', st)
    for c in cams: R[p, c] = (F.get(c + ':m'), F.get(c + ':p'))
json.dump({f'{a}|{b}': v for (a, b), v in R.items()}, open(T + '/rychlost/vysledok.json', 'w'))
for c in cams:
    print('\n' + c)
    for p in pages:
        m = R[p, c][0]; print(f"  {p:14} {m['ms']:6.1f} ms = {1000 / m['ms']:4.0f} obr/s   najpomalsie {m['slow']:.1f}   troj. {m['tri'] / 1e6:.2f} M   tiene {m['shade'] / 1e6:.2f} M   {m['size']}" if m else f'  {p} nic')
