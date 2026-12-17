"""The shadow test range (DISTANCE-PLAN.md, steps 3 and 4).   python3 tools/range.py PAGE NAME [cams=a,b] [--only]
A fence of boards 16 m wide stands between the sun and the whole valley, in all four shadow maps and in the far one. Each place is taken twice, the
second time with boards and gaps changed over, so every point of everything that stands in the picture is once in the sun and once in the shade.
Every kind of thing at every distance is measured on its own points. PASS: it took the shade (missed share at most 2 %) and is there at least 4 times darker.
Also takes the two check pictures: 1 red where a part of the light is missing, 2 which map answered for the sun."""
import os, sys, json, subprocess, base64, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); T = os.environ['T']; page, name = sys.argv[1:3]; opt = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); out = f'{T}/range/{name}'; os.makedirs(out, exist_ok=True)
C = [c for c in json.load(open(HERE + '/veg/cams.json')) if c['id'] in opt.get('cams', 'river,river2,valley,bridge,slope,forest').split(',')]; W, H = 756, 450
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}window.PK=(n)=>{const W=%d,H=%d,f=__sk.engine.peek(-1,W,H),u=new Uint16Array(W*H*n);for(let i=0;i<W*H;i++)for(let c=0;c<n;c++)u[i*n+c]=Math.min(65535,n===3?f[i*4+c]*[1000,10000,1000][c]:(f[i*4]*.2126+f[i*4+1]*.7152+f[i*4+2]*.0722)*8000);const b=new Uint8Array(u.buffer);let s='';for(let i=0;i<b.length;i+=8190)s+=btoa(String.fromCharCode(...b.subarray(i,i+8190)));return s};return JSON.stringify(__sk.errors)})()" % (W, H)
GO = "(async()=>{const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);SK.WALL=0;SK.STILL=0;SK.SWAP=0;%s;for(let i=0;i<3;i++){__sk.advance(12);await new Promise(r=>setTimeout(r,50))}return 1})()"
PH = "(async()=>{SK.WALL=[16,%s];SK.STILL=5;SK.SWAP=31;SK.CHECK=0;__sk.engine.lighting.redraw();for(let i=0;i<3;i++){__sk.advance(4);await new Promise(r=>setTimeout(r,40))}return 1})()"
steps = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0', label='boot', eval=BOOT)]
for c in C:
    steps.append(dict(label='go', eval=GO % c['eval']))
    for k in (1, 2): steps.append(dict(label='c', eval="(()=>{SK.CHECK=%d;__sk.advance(2);return 1})()" % k, shot=f"{c['id']}-check{k}"))
    for i, f in enumerate(('0', '.5')):
        steps.append(dict(label='p', eval=PH % f, **({'shot': c['id'] + '-boards'} if not i else {}))); steps.append(dict(label=f"L{i}:{c['id']}", eval="(__sk.advance(1),PK(1))")); steps.append(dict(label=f"M{i}:{c['id']}", eval="(()=>{SK.CHECK=4;__sk.advance(1);const r=PK(3);SK.CHECK=0;return r})()"))
    steps.append(dict(label='x', eval="(SK.WALL=0,SK.STILL=0,SK.SWAP=0,__sk.engine.lighting.redraw(),1)"))
if '--only' not in sys.argv:
    json.dump(dict(steps=steps), open(out + '/p.json', 'w')); subprocess.run(['node', HERE + '/shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/log.txt', 'w'), stderr=subprocess.STDOUT)
F = {}
for l in open(out + '/log.txt'):
    if l[:2] in ('L0', 'L1', 'M0', 'M1'): k, v = l.split(' ', 1); n = 1 if k[0] == 'L' else 3; F[k] = np.frombuffer(base64.b64decode(v.strip().strip('"\\').replace('\\', '') + '=='), np.uint16).reshape(H, W, n).astype(np.float32) / (np.float32(8000) if n == 1 else np.array([1000, 10000, 1000], np.float32))
    elif 'rror' in l: print(l[:600])
KIND = {0: 'houses, carts, tools', 1: 'rock', 2: 'fallen wood', 3: 'ground and far meadow', 4: 'grass', 5: 'hills', 8: 'cut-out leaves', 9: 'grass on ledges', 10: 'fern', 14: 'far fern', 11: 'herbs and flowers', 12: 'stalks', 13: 'small stones', 20: 'broad leaf', 23: 'needle', 21: 'bark', 22: 'ivy', 30: 'water'}
BIN = [(0, 12), (12, 45), (45, 130), (130, 320), (320, 1500), (1500, 9000)]; G = {}
for c in C:
    A, B, a, b = (F[k + c['id']] for k in ('M0:', 'M1:', 'L0:', 'L1:')); same = (A[..., 0] == B[..., 0]) & (abs(A[..., 1] - B[..., 1]) < .002 + .03 * A[..., 1]) & (A[..., 1] > 0)
    for k in KIND:
        for i, (lo, hi) in enumerate(BIN):
            m = same & (np.round(A[..., 0]) == k) & (A[..., 1] * 1000 >= lo) & (A[..., 1] * 1000 < hi); sa, sb = A[..., 2][m], B[..., 2][m]; la, lb = a[..., 0][m], b[..., 0][m]
            G.setdefault((k, i), []).append(np.stack([np.maximum(sa, sb), np.minimum(sa, sb), np.where(sa > sb, la, lb), np.where(sa > sb, lb, la)]))
bad = cells = 0; rows = []
for k, n in KIND.items():
    r = []
    for i in range(len(BIN)):
        g = np.concatenate(G[(k, i)], 1)
        if g.shape[1] < 60: r.append('-'); continue
        lit = g[0] > .35; miss = float((g[1][lit] > .3 * g[0][lit]).mean()) if lit.sum() > 30 else 0.; ratio = float(np.median(g[2][lit]) / max(np.median(g[3][lit]), 1e-5)) if lit.sum() > 30 else 0.
        if lit.sum() <= 30: r.append('-'); continue
        ok = miss <= .02 and ratio >= 4; cells += 1; bad += not ok; r.append(f"{ratio:4.1f}x {miss * 100:3.0f}% {'PASS' if ok else 'FAIL'}")
    if any(x != '-' for x in r): rows.append((n, r))
print(f"{'sun / shade, share that missed the shade':42}" + ''.join(f'{f"{lo}-{hi} m":>18}' for lo, hi in BIN))
for n, r in rows: print(f'{n:42}' + ''.join(f'{x:>18}' for x in r))
print(f'{cells - bad} of {cells} cells pass')
for c in C:
    q = cv2.imread(f"{out}/{c['id']}-check1.png").astype(int); red = (q[..., 2] > 200) & (q[..., 1] < 60) & (q[..., 0] > 60) & (q[..., 0] < 190); print(f"{c['id']:10} points with a part of the light missing: {red.mean() * 100:.3f} %")
