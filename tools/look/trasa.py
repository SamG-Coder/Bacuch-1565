"""Fixed walks through the game, always the same steps: python3 tools/look/trasa.py PAGE[,PAGE2] [trasy=les,dedina,otacanie,vyhliadka] [velkosti=plna,1080,telefon] [krokov=90]
Every step is drawn to the end (finish) and clocked. Out: mean, the worst hundredth, the one worst, the processor alone, and how much of a step does not shrink with the picture (geometry, shadows, the processor):
from that the estimate for other machines is made. It is an estimate: the speed of a graphics card cannot be turned down here."""
import sys, os, json, threading, functools, http.server
import pohlady as P
from pohlady import *
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(HERE + '/../../..'))); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
pages = sys.argv[1].split(','); opt = dict(a.split('=', 1) for a in sys.argv[2:]); N = int(opt.get('krokov', 90)); G = json.load(open(HERE + '/zlate.json'))
SIZE = {'plna': [1512, 900, 2], '1080': [1920, 1080, 1], 'telefon': [844, 390, 3]}
# where a walk starts, and what one step of it is (c: the camera, i: the step, f: forward)
WAY = {'les': ('moj', 'c.pos[0]+=f()[0]*.06;c.pos[2]+=f()[1]*.06;c.yaw=y0+Math.sin(i/N*6.283)*.5'), 'dedina': ('dedina', 'c.pos[0]+=f()[0]*.10;c.pos[2]+=f()[1]*.10;c.yaw=y0+Math.sin(i/N*6.283)*.25'),
       'otacanie': ('husty', 'c.yaw=y0+i/N*6.283'), 'vyhliadka': ('dialka', 'c.yaw=y0+Math.sin(i/N*6.283)*.6')}
def go(c): return "(async()=>{SK.CHECK=SK.SHOW=0;await __sk.view(%s,%s,%s,'%s');for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return 0})()" % (json.dumps(G[c]['pos']), json.dumps(G[c]['to']), G[c]['fov'], G[c].get('hour', 'day'))
def walk(step): return "(async()=>{SK.STILL=0;const c=__sk.camera,N=%d,y0=c.yaw,f=()=>{const v=c.view;return [-v[2],-v[10]]},high=c.pos[1]-SK.land.height(c.pos[0],c.pos[2]),ms=[],cpu=[];let tri=0,calls=0;for(let i=0;i<N;i++){%s;c.pos[1]=SK.land.height(c.pos[0],c.pos[2])+high;const t=performance.now();__sk.turn(1/30);cpu.push(performance.now()-t);__sk.engine.finish();ms.push(performance.now()-t);const s=__sk.stats();tri+=s.triangles/N;calls+=(s.drawCalls||0)/N;if(i%%8==0)await new Promise(r=>setTimeout(r,4))}const at=ms.indexOf(Math.max(...ms)),S=ms.slice(3).sort((a,b)=>a-b),C=cpu.slice(3).sort((a,b)=>a-b),m=S.reduce((a,b)=>a+b)/S.length;return {ms:m,mid:S[S.length>>1],p99:S[Math.floor(S.length*.99)],worst:S[S.length-1],at,cpu:C[C.length>>1],cpu99:C[Math.floor(C.length*.99)],tri,calls,size:__sk.stats().render}})()" % (N, step)
ways = opt.get('trasy', 'les,dedina,otacanie,vyhliadka').split(','); sizes = opt.get('velkosti', 'plna,1080,telefon').split(','); R = {}
for p in pages:
    P.W, P.H = 1512, 900; os.environ['DPR'] = '2'; st = []
    for s in sizes:
        st.append(dict(viewport=SIZE[s], label='size ' + s, eval='1'))
        for w in ways: st += [dict(label='go', eval=go(WAY[w][0])), dict(label=f'T:{s}:{w}', eval=walk(WAY[w][1])), dict(label='x', eval='(__sk.resume(),1)')]
    F = run(p, os.environ['T'] + '/trasa', st)
    for s in sizes:
        for w in ways: R[f'{p}|{s}|{w}'] = F.get(f'{s}:{w}')
json.dump(R, open(os.environ['T'] + '/trasa/vysledok.json', 'w'))
for s in sizes:
    for w in ways:
        for p in pages:
            m = R[f'{p}|{s}|{w}']; print(f'{s:8} {w:10} {p:16}', 'nic' if not m else f"priemer {m['ms']:6.1f}  stred {m['mid']:6.1f}  1% najhorsich {m['p99']:6.1f}  najhorsi {m['worst']:6.1f} (krok {m['at']})  procesor {m['cpu']:4.1f}/{m['cpu99']:4.1f}  troj {m['tri']/1e6:5.1f} M  kresleni {m['calls']:5.0f}  {m['size']}")
