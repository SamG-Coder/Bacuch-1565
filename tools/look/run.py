"""python3 tools/look/run.py <label> ["what changed"] [view,view]
Draws the six fixed views at full size, measures them, adds a line to log.jsonl and prints them against the targets."""
import sys, os, json, subprocess, shutil, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from measure import measure, ratio
WORK = os.environ.get('WORK', os.path.join(__import__('tempfile').gettempdir(), 'bacuch')); label = sys.argv[1]; note = sys.argv[2] if len(sys.argv) > 2 else ''; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
V = [v for v in json.load(open(HERE + '/views.json')) if not only or v['id'] in only]; out = f'{WORK}/look/{label}'; os.makedirs(out, exist_ok=True)
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return JSON.stringify(__sk.errors)})()"
PRE = "(async()=>{const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);%s;%s;__sk.advance(12);const t=[];for(let i=0;i<7;i++)t.push(__sk.bench(1).msPerFrame);return t.sort((a,b)=>a-b)[3]})()"
steps = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0' + os.environ.get('QUERY', ''), label='boot', eval=BOOT)] + [dict(label=v['id'], eval=PRE % (os.environ.get('SET', ''), v['eval']), shot=v['id']) for v in V]
PROBE = [] if os.environ.get('NOPROBE') else [v for v in V if v['id'] in ('meadow', 'street', 'edge', 'deep')]
steps = [steps[0]] + [t for v, s in zip(V, steps[1:]) for t in [s] + ([dict(label='probe', eval="(__sk.show('%s'),__sk.advance(24),%s)" % (m, '1'), shot=v['id'] + '-' + m) for m in ('sunlit', 'shaded', 'stops')] + [dict(label='probe', eval="(__sk.show(''),1)")] if v in PROBE else [])]
json.dump(dict(steps=steps), open(out + '/plan.json', 'w'))
r = subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + os.environ.get('PAGE', 'index.html'), out + '/plan.json', out], capture_output=True, text=True).stdout
ms = {}
for l in r.splitlines():
    p = l.split(' ', 1)
    if p[0] in [v['id'] for v in V]:
        try: ms[p[0]] = float(p[1])
        except ValueError: print(l[:300])
    elif 'rror' in l: print(l[:400])
OPEN = dict(p1=(0.06, 0.10), p99=(0.88, 1), range=(5.5, 9), ratio=(4, 6), hue=(25, 99), sat=(0.45, 0.54)); WOOD = dict(p1=(0.06, 0.10), median=(0.05, 1), crushed=(0, 8))
WANT = dict(meadow=OPEN, street=OPEN, aerial=dict(p1=(0.06, 0.10), p99=(0.88, 1), hue=(25, 99)), edge=dict(WOOD, ratio=(4, 6)), deep=WOOD, backlit=WOOD)
row = dict(label=label, note=note, at=time.strftime('%Y-%m-%d %H:%M'), views={})
print(f"{'view':8} {'p1':>6} {'p99':>6} {'range':>6} {'sun:shade':>10} {'lit/shade sRGB':>15} {'median':>7} {'<.01 %':>7} {'sat':>6} {'hue sd':>7} {'ms':>5}")
for v in V:
    f = f"{out}/{v['id']}.png"
    if not os.path.exists(f): print('missing', v['id']); continue
    m = measure(f); m['ms'] = ms.get(v['id'], 0); w = WANT.get(v['id'], {}); g = lambda y: 1.055 * max(y, 1e-5) ** (1 / 2.4) - 0.055; pair = ''
    if os.path.exists(f"{out}/{v['id']}-sunlit.png") and v in PROBE: m['ratio'], s_, d_ = ratio(f"{out}/{v['id']}-sunlit.png", f"{out}/{v['id']}-shaded.png"); m['lit'], m['shaded'] = g(s_), g(d_); pair = '%.2f / %.2f' % (m['lit'], m['shaded'])
    row['views'][v['id']] = {k: round(x, 4) for k, x in m.items()}
    c = lambda k, t: (t % m[k] if k in m else '') + (' ' if k not in w or k not in m else '+' if w[k][0] <= m[k] <= w[k][1] else '!')
    print(f"{v['id']:8} {c('p1', '%.3f'):>6} {c('p99', '%.3f'):>6} {c('range', '%.1f'):>6} {c('ratio', '%.1f'):>10} {pair:>15} {c('median', '%.3f'):>7} {c('crushed', '%.1f'):>7} {c('sat', '%.2f'):>6} {c('hue', '%.1f'):>7} {m['ms']:5.0f}")
if not os.environ.get('SET') or os.environ.get('KEEP'): open(HERE + '/log.jsonl', 'a').write(json.dumps(row) + '\n')
