"""The baker's oven: opens the game once, lets it hand its houses over, bakes them with WebGPU and writes bake/.
   python3 tools/bake/pec.py PAGE house[,house ...]   (QUICK=1: a tenth of the rays; HOMES=0,1: only these houses of the type; CHECK=1: first whether it counts right)"""
import sys, os, json, base64, threading, functools, http.server, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..'); OUT = ROOT + '/bake'; TMP = os.environ.get('T', '/tmp/pec') + '/pec'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start(); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
page, houses = sys.argv[1], sys.argv[2].split(','); o = {}
if os.environ.get('QUICK'): o.update(stages=6, rays=128, last=512)
if os.environ.get('HOMES'): o['homes'] = [int(v) for v in os.environ['HOMES'].split(',')]
if os.environ.get('HOURS'): o['hours'] = [float(v) if v[0].isdigit() else v for v in os.environ['HOURS'].split(',')]
READY = "(async()=>{for(let i=0;i<480;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}__sk.hold&&__sk.hold(true);for(const f of ['baker','scena'])(0,eval)(await (await fetch('tools/bake/'+f+'.js')).text());return {gpu:!!navigator.gpu,errors:__sk.errors}})()"
steps = [dict(viewport=[640, 360, 1], url='?pause=1&hud=0', label='T:boot', eval=READY)]
if os.environ.get('CHECK'): steps.append(dict(label='T:check', eval='PEC.check()'))
for h in houses:
    steps.append(dict(label='T:' + h, eval="(async()=>{const R=await SCENA.bakeHouse('%s',%s);window.LAST=R;const p=SCENA.pack(R);return Object.assign(p,{ms:Math.round(R.ms),mended:R.mended,many:R.H.many,triangles:R.H.tris.length/9,steps:R.shut.steps.map(v=>+v.toFixed(4)),shut:Array.from(R.shut.shut.slice(0,R.per)).map(v=>+v.toFixed(2)),means:R.H.S.rooms.map((r,n)=>[r.kind,Object.fromEntries(Object.entries(R.parts).map(([k,a])=>[k,SCENA.mean(a,n,R.per).map(v=>+v.toFixed(5))]))]),suns:R.suns.map(s=>[s.home,s.hour,SCENA.mean(s.sun,0,R.per).map(v=>+v.toFixed(5)),SCENA.mean(s.sunDoor,0,R.per).map(v=>+v.toFixed(5))]),old:SK.HOMES.filter(q=>q.t.k.name==='%s').map(q=>q.net?SCENA.oldMeans?SCENA.oldMeans(q):0:0)})})()" % (h, json.dumps(o), h)))
json.dump(dict(steps=steps, minutes=20), open(TMP + '/p.json', 'w')); subprocess.run(['node', ROOT + '/tools/shot.mjs', f'http://localhost:{srv.server_address[1]}/bohemia/' + page, TMP + '/p.json', TMP], stdout=open(TMP + '/log.txt', 'w'), stderr=subprocess.STDOUT)
index_file = OUT + '/izby.json'; I = json.load(open(index_file)) if os.path.exists(index_file) else {}
I.update(version=1, net=[5, 3, 6], order='x, z, y', inset=0.04, values='16-bit floats, little end first; a point and a kind: red (mean, x, y, z), green (...), blue (...)', typeKinds=['sky', 'ground', 'door', 'fire', 'candle'], sunKinds=['sun', 'sunDoor']); I.setdefault('houses', {})
for l in open(TMP + '/log.txt'):
    k, _, v = l.partition(' ')
    if k[2:] in houses and k.startswith('T:'):
        r = json.loads(v)
        if 'data' not in r: print(v[:900]); continue
        data = base64.b64decode(r.pop('data')); ix = r.pop('index'); name = k[2:]; open(f'{OUT}/izby-{name}.bin', 'wb').write(data); ix.pop('house'); ix['file'] = f'izby-{name}.bin'; ix['bytes'] = len(data); I['houses'][name] = ix; print(name, json.dumps(r, indent=0)[:6000])
    elif k.startswith('T:') or 'rror' in l: print(l[:900].rstrip())
json.dump(I, open(index_file, 'w'), indent=1)
