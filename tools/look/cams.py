"""python3 tools/look/cams.py <label> ["note"] [1,2,5] [--show direct,shadow,ambient,ao,seen]
The eight fixed cameras at full size. A camera with a reference (WORK/ref/<number>-*.jpg, never kept in the project) is held
against it with light_metrics; every one is measured by itself. --show adds single parts of the light."""
import sys, os, json, subprocess, time, glob
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import light_metrics as L
WORK = os.environ.get('WORK', os.path.join(__import__('tempfile').gettempdir(), 'bacuch')); a = sys.argv[1:]; show = []
if '--show' in a: i = a.index('--show'); show = a[i + 1].split(','); del a[i:i + 2]
label = a[0]; note = a[1] if len(a) > 1 else ''; only = a[2].split(',') if len(a) > 2 else None
V = [v for v in json.load(open(HERE + '/eight.json')) if not only or v['id'][0] in only]; out = f'{WORK}/cams/{label}'; os.makedirs(out, exist_ok=True)
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}SK.doorsOpen=1;return JSON.stringify(__sk.errors)})()"
PRE = "(async()=>{const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);__sk.show('');%s;%s;for(let i=0;i<3;i++){__sk.advance(14);await new Promise(r=>setTimeout(r,60))}const t=[];for(let i=0;i<5;i++)t.push(__sk.bench(1).msPerFrame);return JSON.stringify([t.sort((a,b)=>a-b)[2],__sk.engine.eyeNow()])})()"
steps = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0' + os.environ.get('QUERY', ''), label='boot', eval=BOOT)]
for v in V:
    steps.append(dict(label=v['id'], eval=PRE % (os.environ.get('SET', ''), v['eval']), shot=v['id']))
    steps += [dict(label='part', eval="(__sk.show('%s'),__sk.advance(24),1)" % m, shot=v['id'] + '-' + m) for m in show]
json.dump(dict(steps=steps), open(out + '/plan.json', 'w'))
r = subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + os.environ.get('PAGE', 'index.html'), out + '/plan.json', out], capture_output=True, text=True).stdout
got = {}
for l in r.splitlines():
    p = l.split(' ', 1)
    if p[0] in [v['id'] for v in V]:
        try: x = json.loads(p[1]); x = json.loads(x) if isinstance(x, str) else x; got[p[0]] = x
        except Exception: print(l[:300])
    elif 'rror' in l: print(l[:400])
row = dict(label=label, note=note, at=time.strftime('%Y-%m-%d %H:%M'), cams={})
print(f"{'camera':10} {'darkest25':>14} {'structure':>12} {'split b':>12} {'middle p10':>15} {'middle p50':>15} {'p99':>11} {'grid max':>8} {'eye':>5} {'ms':>5}")
for v in V:
    f = f"{out}/{v['id']}.png"
    if not os.path.exists(f): print('missing', v['id']); continue
    m, g = L.metrics(L.load(f)); ref = glob.glob(f"{WORK}/ref/{v['id'][0]}-*"); ms, eye = got.get(v['id'], [0, 0]); n = rg = None
    if ref: n, rg = L.metrics(L.load(ref[0]))
    c = lambda k, d: f"%.{d}f" % m[k] + (' x%.2f' % (m[k] / n[k]) if n else '')
    ratio = (g / rg.clip(1e-4)) if n else None
    print(f"{v['id']:10} {c('darkest25_medY', 4):>14} {c('light_structure_stops', 2):>12} {c('warm_cool_split_b', 1):>12} {c('middle_p10', 4):>15} {c('middle_p50', 4):>15} {c('p99_brightness', 2):>11} {'%.2f' % ratio.max() if n else '':>8} {eye or 0:5.2f} {ms or 0:5.0f}")
    if n: print('     grid ' + ' | '.join('  '.join('%.2f' % x for x in r) for r in ratio))
    row['cams'][v['id']] = dict({k: round(x, 4) for k, x in m.items()}, grid=[[round(float(x), 4) for x in r] for r in g], eye=eye, ms=ms, **({'ratio': [[round(float(x), 2) for x in r] for r in ratio]} if n else {}))
if not os.environ.get('SET'): open(HERE + '/cams.jsonl', 'a').write(json.dumps(row) + '\n')
