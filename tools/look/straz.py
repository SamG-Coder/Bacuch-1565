"""The guard of the light.   python3 tools/look/straz.py PAGE [--accept] [cams=a,b]     run it after every change that touches light; it takes two minutes
  1 WHOLE     no point is without a number, none below nothing
  2 ONE LIGHT the same spot of ground gets the same light whichever way one looks (the camera turns 22 degrees): else light slides about under the player's eyes
  3 BOUNDS    nothing in the shade is brighter than the open sky could make it
  4 STILL     two pictures in a row of a world that stands still are the same
  5 AS BEFORE every kind of thing at every distance has the light it had when last accepted (straz.json), within a tenth. What changed is named, so a change for
              herbs that also moves houses shows at once. --accept writes what is there now as the new measure: only after looking at the pictures"""
import sys, os, json, numpy as np
from pohlady import *
T = os.environ['T']; page = sys.argv[1]; opt = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a); cams = opt.get('cams', 'smrecina,zmiesany,les,dedina,pole').split(','); BOOK = HERE + '/straz.json'
EYE = "(()=>{const c=__sk.camera;return {p:Array.from(c.proj),v:Array.from(c.view),e:Array.from(c.pos)}})()"
TURN = "const c=__sk.camera,a=22*Math.PI/180,v=c.view,f=[-v[2],-v[6],-v[10]],n=[f[0]*Math.cos(a)-f[2]*Math.sin(a),f[1],f[0]*Math.sin(a)+f[2]*Math.cos(a)],e=Array.from(c.pos);await __sk.view(e,[e[0]+n[0]*9,e[1]+n[1]*9,e[2]+n[2]*9],60,'%s')" % hour
BAD = "(()=>{__sk.advance(1);const f=__sk.engine.peek(-1,%d,%d);let n=0,m=0;for(let i=0;i<f.length;i++){if(!isFinite(f[i]))n++;else if(f[i]<-1e-3)m++}return {n,m}})()" % (W, H)
steps = []
for c in cams:
    steps += [dict(label='go', eval=go(c)), dict(label=f'T:{c}:bad', eval=BAD), dict(label=f'T:{c}:eye', eval=EYE)] + [take(f'M:{c}:a', m) for m in ('kind', 'paint', 'sky', 'lit')] + [take(f'M:{c}:b', 'lit')]
    steps += [dict(label='turn', eval=settle(TURN, 4)), dict(label=f'T:{c}:eye2', eval=EYE)] + [take(f'M:{c}:c', m) for m in ('kind', 'paint', 'lit')]
F = run(page, T + '/straz', steps); fails = 0; now = {}
def say(ok, what, text):
    global fails; fails += not ok; print(('  v poriadku  ' if ok else '  CHYBA       ') + what.ljust(14) + text)
def where(E, dist):
    x, y = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); p, v = E['p'], np.array(E['v']).reshape(4, 4).T; d = np.stack([(x + p[8]) / p[0], (y + p[9]) / p[5], -np.ones_like(x)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True); return np.array(E['e']) + (d @ v[:3, :3]) * dist[..., None]
for c in cams:
    print(c)
    if f'{c}:c:lit' not in F: say(False, 'CELE', 'pohlad sa nepodarilo odfotit'); continue
    k, dist, sun, li, P = light(F, c + ':a'); k2, dist2, sun2, li2, _ = light(F, c + ':c')
    b = F[c + ':bad']; say(b['n'] == 0 and b['m'] == 0, 'CELE', f"{b['n']} bodov bez cisla, {b['m']} zapornych")
    X, X2 = (where(F[f'{c}:{e}'], d) for e, d in (('eye', dist), ('eye2', dist2))); bins = {}
    for i, (A, kk, dd, ss, ll) in enumerate(((X, k, dist, sun, li), (X2, k2, dist2, sun2, li2))):
        q = (kk == 3) & (dd > 2) & (dd < 14) & (ss < .12); key = np.round(A[q] / .35).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); n = np.bincount(inv.ravel()); m = np.bincount(inv.ravel(), np.log2(np.maximum(ll[q], 1e-4))) / n
        for a, b_, c_ in zip(map(tuple, u), n, m):
            if b_ > 12: bins.setdefault(a, {})[i] = c_
    d = np.array([v[0] - v[1] for v in bins.values() if len(v) == 2])
    if len(d) < 25: print('              JEDNO SVETLO  malo spolocnej zeme v tieni (%d miest), nemerane' % len(d))
    else: say(abs(np.median(d)) < .12 and np.percentile(abs(d), 90) < .6, 'JEDNO SVETLO', f'posun {np.median(d):+.2f} clony, 90 % miest do {np.percentile(abs(d), 90):.2f} ({len(d)} miest)')
    s = F[c + ':a:sky'][..., 0]; shade = (dist > 0) & (sun < .1) & (k != 30); o = (s[shade] > .6).mean() * 100; say(o < .5, 'HRANICE', f'{o:.2f} % tienov jasnejsich nez volna obloha')
    a, b = lum(F[c + ':a:lit']), lum(F[c + ':b:lit']); w = (dist > 0) & (dist < 120); f = (abs(a - b) > .12 * np.maximum(a, b) + .002)[w].mean() * 100; say(f < 1.5, 'POKOJ', f'{f:.2f} % bodov sa hybe, hoci svet stoji')
    for kk in np.unique(k):
        for j, (lo, hi) in enumerate(BAND):
            for n, q in (('tien', sun < .12), ('slnko', sun > .6)):
                q = q & (k == kk) & (dist >= lo) & (dist < hi)
                if q.sum() > 900: now[f'{c}|{KIND.get(kk, kk)}|{lo}-{hi} m|{n}'] = round(float(np.median(li[q])), 4)
if os.path.exists(BOOK) and '--accept' not in sys.argv:
    old = json.load(open(BOOK)); ch = sorted(((now[x] / max(old[x], 1e-4), x) for x in now if x in old and abs(now[x] - old[x]) > .1 * old[x] + .004), key=lambda r: -abs(np.log(max(r[0], 1e-3)))); print(f'\nAKO PREDTYM   {len(ch)} z {len([x for x in now if x in old])} svetiel sa zmenilo o viac nez desatinu')
    for r, x in ch[:40]: print(f'   {r:5.2f}x  {x}')
if '--accept' in sys.argv: json.dump(now, open(BOOK, 'w'), indent=0, ensure_ascii=False); print('\nprijate ako nova miera:', len(now), 'svetiel')
print(f'\n{"SVETLO DRZI" if not fails else str(fails) + " CHYB VO SVETLE"}'); sys.exit(1 if fails else 0)
