"""python3 tools/look/onoff.py <part[,part]> <cameras, e.g. 2,e,c> [page]
Every part of the light proves itself: the same spot with it and without it, the difference four times over, what it
changes in numbers and what it costs the card. Parts: SK.FLAG_NAMES in src/core/08b-proof.js. Pictures in WORK/onoff/."""
import sys, os, json, subprocess, time
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import light_metrics as L
WORK = os.environ.get('WORK', os.path.join(__import__('tempfile').gettempdir(), 'bacuch')); parts = sys.argv[1].split(','); cams = sys.argv[2].split(','); page = sys.argv[3] if len(sys.argv) > 3 else 'index.html'
V = [v for v in json.load(open(HERE + '/eight.json')) if v['id'][0] in cams]; out = WORK + '/onoff'; os.makedirs(out, exist_ok=True)
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}SK.doorsOpen=1;return JSON.stringify(__sk.errors||[])})()"
PRE = "(async()=>{const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);%s;for(let i=0;i<3;i++){__sk.advance(14);await new Promise(r=>setTimeout(r,40))}return 1})()"
SET = "(async()=>{__sk.flag('%s',%s);for(let i=0;i<3;i++){__sk.advance(14);await new Promise(r=>setTimeout(r,30))}return JSON.stringify(await __sk.prof(6))})()"
S = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0&rim=0', label='boot', eval=BOOT)]
for v in V:
    S.append(dict(label='at', eval=PRE % v['eval'])); S.append(dict(label=f"{v['id']}|on", eval=SET % (parts[0], 'true'), shot=f"{v['id']}-on"))
    for p in parts: S.append(dict(label=f"{v['id']}|{p}", eval=SET % (p, 'false'), shot=f"{v['id']}-{p}")); S.append(dict(label='back', eval=f"(__sk.flag('{p}',true),1)"))
json.dump(dict(steps=S), open(out + '/plan.json', 'w')); r = subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/plan.json', out], capture_output=True, text=True).stdout; ms = {}
for l in r.splitlines():
    k, _, rest = l.partition(' ')
    if '|' in k:
        try: x = json.loads(rest); ms[k] = json.loads(x) if isinstance(x, str) else x
        except Exception: print(l[:300])
    elif 'rror' in l: print(l[:400])
print(f"{'camera':10} {'part':12} {'changed':>8} {'mean':>7} {'most':>6} {'darkest25':>18} {'middle p50':>18} {'ms':>7}")
for v in V:
    a = cv2.imread(f"{out}/{v['id']}-on.png")
    if a is None: print('missing', v['id']); continue
    ma = L.metrics(L.load(f"{out}/{v['id']}-on.png"))[0]
    for p in parts:
        b = cv2.imread(f"{out}/{v['id']}-{p}.png"); d = np.abs(a.astype(int) - b.astype(int)); mb = L.metrics(L.load(f"{out}/{v['id']}-{p}.png"))[0]; w = a.shape[1] // 2; h = a.shape[0] // 2; s = lambda i: cv2.resize(i, (w, h), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f"{out}/sheet-{v['id']}-{p}.jpg", np.hstack([s(a), s(b), s(np.clip(d * 4, 0, 255).astype(np.uint8))]), [1, 90]); m = lambda k: f"{mb[k]:.4f} > {ma[k]:.4f}"; t = lambda k: ms.get(k, {}).get('sum', float('nan'))
        row = dict(at=time.strftime('%Y-%m-%d %H:%M'), cam=v['id'], part=p, changed=round(float((d.max(2) > 6).mean() * 100), 1), mean=round(float(d.mean()), 2), ms=round(t(v['id'] + '|on') - t(v['id'] + '|' + p), 1))
        print(f"{v['id']:10} {p:12} {row['changed']:7}% {row['mean']:7} {int(d.max()):6} {m('darkest25_medY'):>18} {m('middle_p50'):>18} {row['ms']:7}"); open(HERE + '/onoff.jsonl', 'a').write(json.dumps(row) + '\n')
