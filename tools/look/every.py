"""python3 tools/look/every.py [page] : a portrait of every kind of thing in the valley, sun from the side, to see that it throws a shadow,
stands in shadow, and is dark within. Sheets in WORK/every/. Nothing is left out: kinds are asked of the game itself."""
import os, sys, json, subprocess
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.environ.get('WORK', os.path.join(__import__('tempfile').gettempdir(), 'bacuch')); out = WORK + '/every'; os.makedirs(out, exist_ok=True); page = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return JSON.stringify(__sk.errors)})()"
LIST = """(()=>{const H=SK.land.height,s=SK.skyState('day').sunDir,E=window.EV=[];const free=(x,z)=>{const o=1;return SK.land.forest(x,z).k<0.35};
const add=(n,list,size)=>{const a=list.filter(Boolean);if(a.length)E.push([n,a,size])};
const by={};for(const t of SK.models.list){const k=t.k.name;if(/^leaf_|^in_/.test(k))continue;(by[k]=by[k]||[]).push([t.m[12],t.m[13],t.m[14]])}for(const k in by)add(k,by[k],SK.models.by[k].r||2);
const tb={},L=SK.trees.lib.trees;for(const t of SK.trees.list){const k=L[t.v].name;(tb[k]=tb[k]||[]).push([t.x,t.y,t.z,L[t.v].height*t.s])}for(const k in tb){const a=tb[k].sort((p,q)=>SK.land.forest(p[0],p[2]).k-SK.land.forest(q[0],q[2]).k);add('T '+k,a.slice(0,1),a[0][3]*0.55)}
return JSON.stringify(E.map(e=>[e[0],e[1].length]))})()"""
VIEW = """(async()=>{const H=SK.land.height,s=SK.skyState('day').sunDir,[n,a,r]=EV[%d],p=a[Math.floor(a.length/2)],R=Math.max(0.5,Math.min(r,9)),d=R*2.1+0.9,x=p[0]-s[2]*d*0.94+s[0]*d*0.3,z=p[2]+s[0]*d*0.94+s[2]*d*0.3;await __sk.view([x,Math.max(H(x,z)+0.35,H(p[0],p[2])+R*0.95),z],[p[0]-s[0]*R*0.5,H(p[0],p[2])+R*0.3,p[2]-s[2]*R*0.5],52,'day');for(let i=0;i<2;i++){__sk.advance(12);await new Promise(r=>setTimeout(r,15))}return n})()"""
def run(steps, d):
    json.dump(dict(steps=steps), open(out + '/p.json', 'w')); return subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/p.json', out], capture_output=True, text=True).stdout
first = [dict(viewport=[640, 420, 1], url='?pause=1&hud=0&rim=0&off=clouds', label='boot', eval=BOOT), dict(label='list', eval=LIST)]
r = run(first, out); line = [l for l in r.splitlines() if l.startswith('list ')][0]; names = json.loads(json.loads(line[5:])); print(len(names), ' '.join(f'{n}:{c}' for n, c in names))
json.dump(names, open(out + '/names.json', 'w')); r = run(first + [dict(label='v', eval=VIEW % i, shot=f'e{i:03d}') for i in range(len(names))], out); print('\n'.join(l[:200] for l in r.splitlines() if 'rror' in l)[:1500])
per = 24
for k in range(0, len(names), per):
    tiles = []
    for i in range(k, min(k + per, len(names))):
        im = cv2.imread(f'{out}/e{i:03d}.png'); im = np.zeros((420, 640, 3), np.uint8) if im is None else im; cv2.putText(im, f'{i} {names[i][0]}', (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (0, 0, 0), 4); cv2.putText(im, f'{i} {names[i][0]}', (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (255, 255, 255), 2); tiles.append(im)
    while len(tiles) % 4: tiles.append(np.zeros((420, 640, 3), np.uint8))
    cv2.imwrite(f'{out}/sheet{k // per}.jpg', np.vstack([np.hstack(tiles[j:j + 4]) for j in range(0, len(tiles), 4)]), [1, 88])
