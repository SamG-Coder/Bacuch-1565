"""Views, the taking of bare numbers and their reading: shared by kontrola.py (faults), straz.py (the guard of the light) and skus.py (trying a number)."""
import os, json, subprocess, base64, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 980, 602; PORT = os.environ.get('PORT', '5195'); hour = os.environ.get('HOUR', 'day')
ROAD = dict(dedina=('high', -60), les=('valley', 230), chodnik=('brook', 60), pole=('fieldway', 70), hrad=('castle', 95))
WOOD = dict(smrecina=('spruce', 3, 1.6, .6, 7, 62), podnoz=('spruce', 3, 1.5, 0., 2.2, 55), zmiesany=('mixed', 5, 1.6, .6, 7, 62), podzmies=('mixed', 5, 1.5, 0., 2.2, 55), smrek2=('spruce', 11, 1.6, .9, 7, 62), mix2=('mixed', 17, 1.6, .9, 7, 62), **{f'z{i}': (k, 20 + i * 7, 1.45, 0., 2.0, 58) for i, k in enumerate(['spruce', 'mixed', 'birch', 'pine', 'spruce', 'mixed', 'birch', 'mixed'])}, **{f'v{i}': (k, 100 + i * 13, 1.6, .9, 7, 62) for i, k in enumerate(['spruce', 'mixed', 'birch', 'pine', 'spruce', 'mixed', 'mixed', 'birch'])})      # z0..z7 at the floor, v0..v7 at eye height: other spots, so nothing is tuned to one picture only
def go(k):
    """a place by name; with @ and an angle the same place looking that many degrees from the sun: smrecina@0 into the light, @90 across it, @180 with the sun in the back"""
    if '@' in k:
        k, a = k.split('@'); s = go(k); return s.replace("for(let i=0;i<4;i++){__sk.advance(9)", "{const c=__sk.camera,e=Array.from(c.pos),S=SK.skyState('%s').sunDir,n=Math.atan2(S[2],S[0])+%s*Math.PI/180;await __sk.view(e,[e[0]+Math.cos(n)*9,e[1]%s,e[2]+Math.sin(n)*9],64,'%s')}for(let i=0;i<4;i++){__sk.advance(9)" % (hour, a, '-0.4', hour))
    if k in ROAD: a, d = ROAD[k]; p = "const r=SK.LAYOUT.roads.find(q=>q.id==='%s'),L=r.len[r.len.length-1];let a=%s;if(a<0)a+=L;const p=SK.lineAt(r,a),q=SK.lineAt(r,Math.min(L-.2,a+14));await __sk.view([p.x,h(p.x,p.z)+1.65,p.z],[q.x,h(q.x,q.z)+.9,q.z],60,'%s');" % (a, d, hour)
    else: w, seed, eye, down, ahead, fov = WOOD[k]; p = """const f=SK.land.forest,r=SK.rng(%d);let best,bs=-1;for(let i=0;i<6000;i++){const x=-420+r()*760,z=-620+r()*560,q=f(x,z);if(q.k<.75||q.kind!=='%s')continue;const s=Math.abs(h(x+2,z)-h(x-2,z))+Math.abs(h(x,z+2)-h(x,z-2));let room=9,near=99;for(const t of SK.trees.list){room=Math.min(room,Math.hypot(t.x-x,t.z-z));near=Math.min(near,Math.hypot(t.x-x-%s,t.z-z))}const v=Math.min(room,2.2)-s*.8-(near>4?near*.1:0)+r()*.6;if(v>bs){bs=v;best=[x,z]}}const [x,z]=best;await __sk.view([x,h(x,z)+%s,z],[x+%s,h(x+%s,z)+%s,z+.6],%s,'%s');""" % (seed, w, ahead, eye, ahead, ahead, down, fov, hour)
    return "(async()=>{const h=SK.land.height;SK.CHECK=SK.SHOW=0;%sfor(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % p
BOOT = lambda: "(async()=>{for(let i=0;i<480;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}window.PK=(check,show,k)=>{SK.CHECK=check;SK.SHOW=show;__sk.advance(1);const f=__sk.engine.peek(-1,%d,%d),n=%d,u=new Uint16Array(n*3);for(let i=0;i<n;i++)for(let c=0;c<3;c++)u[i*3+c]=Math.max(0,Math.min(65535,f[i*4+c]*k[c]));SK.CHECK=SK.SHOW=0;const b=new Uint8Array(u.buffer);let s='';for(let i=0;i<b.length;i+=8190)s+=btoa(String.fromCharCode(...b.subarray(i,i+8190)));return s};return JSON.stringify(__sk.errors)})()" % (W, H, W * H)
MAPS = dict(kind=(4, 0, (1000, 10000, 1000)), who=(5, 0, (100, 1, 1)), paint=(0, 13, (40000,) * 3), sky=(0, 8, (20000,) * 3), lit=(0, 0, (4000,) * 3))
def take(label, m): k = MAPS[m]; return dict(label=label + ':' + m, eval="(SK.STILL=1,PK(%d,%d,%s))" % (k[0], k[1], json.dumps(k[2])))
def settle(code='', n=3): return "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=0;%s;for(let i=0;i<%d;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return JSON.stringify(__sk.errors)})()" % (code, n)
def run(page, out, steps, query=''):
    """runs the steps in one game, gives back {label: array or text}"""
    os.makedirs(out, exist_ok=True); first = [dict(viewport=[W, H, float(os.environ.get('DPR', 1))], url='?pause=1&hud=0&rim=0' + ('' if os.environ.get('CLOUDS') else '&off=clouds') + query, label='boot', eval=BOOT())]
    json.dump(dict(steps=first + steps), open(out + '/p.json', 'w')); subprocess.run(['node', HERE + '/../shot.mjs', f'http://localhost:{PORT}/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/log.txt', 'w'), stderr=subprocess.STDOUT); F = read(open(out + '/log.txt')); return F      # through a pipe the long lines were cut
def read(lines):
    F = {}
    for l in lines:
        k, _, v = l.partition(' ')
        if k.startswith('M:') and 'rror' in v[:200]: print(k, v[:400])
        elif k.startswith('M:'):
            m = k.split(':')[-1]; d = np.frombuffer(base64.b64decode(v.strip().strip('"\\').replace('\\', '') + '=='), np.uint16)
            if d.size == W * H * 3: F[k[2:]] = d.reshape(H, W, 3)[::-1].astype(np.float32) / np.array(MAPS[m][2], np.float32)
        elif k.startswith('T:'): F[k[2:]] = json.loads(v)
        elif 'rror' in l: print(l[:600])
    return F
lum = lambda a: a @ np.array([.2126, .7152, .0722], np.float32)
KIND = {0: 'dom, voz, vec', 1: 'skala', 2: 'padnute drevo', 3: 'zem', 4: 'trava', 5: 'kopec', 7: 'mlaka', 10: 'papradie', 11: 'bylinka', 12: 'stonka, konar', 20: 'list stromu', 21: 'kora', 22: 'daleka koruna', 23: 'ihlicie'}
BAND = [(0, 3), (3, 10), (10, 25), (25, 50), (50, 100), (100, 250)]
def light(F, p):
    """kind, distance, sun, own light of every point: what falls on it over its own colour"""
    k = F[p + ':kind']; P = lum(F[p + ':paint']); return np.round(k[..., 0]).astype(int), k[..., 1] * 1000, k[..., 2], lum(F[p + ':lit']) / np.maximum(P, .004), P
