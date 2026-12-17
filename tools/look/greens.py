"""python3 tools/look/greens.py PAGE NAME [full] [times=day,evening,morning] [cams=...] : how green the green is. Only what grows is
counted (the game says itself which points those are), as hue, saturation and Lab a*. full: every light and every step of the
picture alone, to see which of them turns it yellow. Pictures, numbers.json and a palette strip go to WORK/greens/NAME"""
import os, sys, json, subprocess
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.environ.get('T', '/tmp'); page, name = sys.argv[1], sys.argv[2]; full = 'full' in sys.argv; opt = dict(a.split('=') for a in sys.argv[3:] if '=' in a)
times = opt.get('times', 'day,evening,morning').split(','); out = f'{WORK}/greens/{name}'; os.makedirs(out, exist_ok=True)
CAMS = {'forest': "const q=R('lane',300),X=q.x+7,Z=q.z+4;await V([X,H(X,Z)+1.65,Z],[X+8,H(X+8,Z+6)+1.4,Z+6],66,'%s')", 'meadow': "await V([-230,H(-230,-172)+1.7,-172],[-214.7,H(-230,-172)+1.5,-184.9],60,'%s')"}
CAMS['green'] = "await V([-118,null,-268],[-150,H(-118,-268)+1.2,-340],60,'%s')"
for v in json.load(open(HERE + '/eight.json')):
    if v['id'] in ('c-street', '7-aerial'): CAMS[{'c-street': 'village', '7-aerial': 'aerial'}[v['id']]] = v['eval'].replace("'day'", "'%s'").replace("'evening'", "'%s'")
cams = opt.get('cams', 'forest,meadow,village').split(',')
VIEWS = [('final', 0, 0), ('what', 17, 0), ('shadow', 4, 0), ('grey', 0, 0.18), ('albedo', 13, 0)] + ([('sun', 14, 0), ('ambient', 15, 0), ('through', 16, 0), ('above', 18, 0), ('below', 19, 0), ('scene', 20, 0), ('balanced', 21, 0), ('film', 22, 0)] if full else [])
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return JSON.stringify(__sk.errors)})()"
steps = [dict(viewport=[1260, 750, 1], url='?pause=1&hud=0&rim=0&off=clouds', label='boot', eval=BOOT)]
for t in times:
    for c in cams:
        for i, (n, show, grey) in enumerate(VIEWS):
            go = "const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);" + CAMS[c].replace('%s', t) + ";" if i == 0 else ''
            steps.append(dict(label=f'{c}-{t}-{n}', eval="(async()=>{SK.SHOW=%d;SK.GREY=%s;%sfor(let i=0;i<%d;i++){__sk.advance(14);await new Promise(r=>setTimeout(r,25))}return 1})()" % (show, grey, go, 5 if i == 0 else 1), shot=f'{c}-{t}-{n}'))
json.dump(dict(steps=steps), open(out + '/p.json', 'w')); r = subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/p.json', out], capture_output=True, text=True); print('\n'.join(l[:400] for l in (r.stdout + r.stderr).splitlines() if 'rror' in l or l.startswith('boot'))[:1500])
def load(c, t, n): return cv2.imread(f'{out}/{c}-{t}-{n}.png')[:, :, ::-1].astype(np.float32) / 255
def hsv(a): h = cv2.cvtColor(a, cv2.COLOR_RGB2HSV); return h[..., 0], h[..., 1], h[..., 2]
def lab(a): return cv2.cvtColor(a, cv2.COLOR_RGB2LAB)
res = {}; med = lambda x: float(np.median(x)) if x.size else float('nan')
print(f"{'':18s}{'hue':>6}{'a*':>7}{'sat':>6} |{'shade':>7}{'sat':>6} |{'bright':>7}{'sat':>6} |{'soil':>6} | card b* sun, shade | far hue")
for t in times:
    for c in cams:
        a, w, sh, g = (load(c, t, n) for n in ('final', 'what', 'shadow', 'grey')); H, S, Vv = hsv(a); L = lab(a); lum = a @ np.array([.2126, .7152, .0722], np.float32); sky = w.sum(2) < .2; tree = (abs(w[..., 0] - .5) < .1) & ~sky; thin = w[..., 0] > .9; far = (w[..., 2] > .98) & ((abs(w[..., 1] - .25) < .02) | (abs(w[..., 0] - .5) < .02))
        al = load(c, t, 'albedo'); ah, as_, _ = hsv(al); veg = (tree | (thin & (ah > 48) & (ah < 170) & (as_ > .12))) & ~far; soil = (w[..., 0] < .1) & (w[..., 1] > .1) & ~far & (ah < 48); s = sh[..., 1]; ok = veg & (lum > .015)
        top = ok & (lum > np.percentile(lum[ok], 90)); dark = ok & (s < .2); gl = lab(g); body = (w[..., 1] > .1) & ~far; far_ = far & (lum > .03)
        res[f'{c}-{t}'] = r_ = dict(hue=med(H[ok]), a=med(L[..., 1][ok]), sat=med(S[ok]), shade=med(H[dark]), shade_sat=med(S[dark]), bright=med(H[top]), bright_sat=med(S[top]), soil=med(H[soil & (lum > .02)]), card_sun=med(gl[..., 2][body & (s > .85)]), card_shade=med(gl[..., 2][body & (s < .1)]), far=med(H[far_]) if far_.sum() > 800 else float('nan'))
        print(f"{c + ' ' + t:18s}{r_['hue']:6.0f}{r_['a']:7.1f}{r_['sat']:6.2f} |{r_['shade']:7.0f}{r_['shade_sat']:6.2f} |{r_['bright']:7.0f}{r_['bright_sat']:6.2f} |{r_['soil']:6.0f} | {r_['card_sun']:6.1f} {r_['card_shade']:6.1f}       | {r_['far']:5.0f}")
        bands = [np.percentile(lum[ok], p) for p in (0, 20, 40, 60, 80, 100)]; res[f'{c}-{t}']['strip'] = [[float(np.median(a[..., k][ok & (lum >= bands[i]) & (lum <= bands[i + 1])])) for k in range(3)] for i in range(5)]
        if full:
            lit = ok & (s > .6)
            for n in ('albedo', 'sun', 'ambient', 'through', 'above', 'below', 'scene', 'balanced', 'film', 'final'):
                h, q, _ = hsv(load(c, t, n)); f = lambda m: f'{med(h[m & (q > .02)]):5.0f} {med(q[m]):4.2f}'
                print(f'      {n:9s} trees {f(ok & tree)}   ground {f(ok & thin)}   in sun {f(lit)}   in shade {f(dark)}   brightest {f(top)}')
json.dump(res, open(out + '/numbers.json', 'w'), indent=1)
hue = lambda c: cv2.cvtColor(np.float32([[c]]), cv2.COLOR_RGB2HSV)[0, 0, 0]; img = np.full((len(res) * 150 + 10, 1100, 3), 245, np.uint8)
for j, (k, r_) in enumerate(res.items()):
    cv2.putText(img, k.replace('-', ' '), (15, 34 + j * 150), cv2.FONT_HERSHEY_SIMPLEX, .75, (30, 30, 30), 2, cv2.LINE_AA)
    for i, c in enumerate(r_['strip']):
        x, y = 15 + i * 215, 48 + j * 150; q = [int(round(v * 255)) for v in c]; cv2.rectangle(img, (x, y), (x + 200, y + 72), q[::-1], -1); cv2.putText(img, '#%02X%02X%02X hue %d' % (*q, hue(c)), (x + 4, y + 92), cv2.FONT_HERSHEY_SIMPLEX, .48, (30, 30, 30), 1, cv2.LINE_AA)
cv2.imwrite(out + '/palette.png', img)
