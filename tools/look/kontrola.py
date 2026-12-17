"""The eye that looks for faults.   python3 tools/look/kontrola.py PAGE NAME [cams=a,b] [--only]
Each view is taken as the player sees it, and again as bare numbers: whose point it is, of what kind, how far, how much sun and how much of the sky's
light reaches it, and its own colour. Every kind of thing is then judged at every distance on its own points, as film studios check their scenes:
  DARK     a thing in the shade gets much less light than its neighbours at the same distance, or its points sink below what a photograph holds
  NEIGHBOUR in one and the same shade a plant shines out of what stands about it
  LAMP     the same the other way: it shines in the shade
  PALE     a distance whose black is grey and whose grain is flat: washed out (limits from photographs of woods, LIMITS below)
  COLOUR   bark greener than red, leaves turned mint, lime or neon, paint too strong
  SUN      a fleck of sun on the ground is not bright enough beside the shade, or too bright
  FLAT     no drawing in it: every point as bright as the next
  PAINT    its own colour is darker or paler than any such thing in nature
Writes a ranked list, NAME.json, and for each view a picture where the faults are painted: red dark, yellow lamp, cyan pale, magenta colour."""
import os, sys, json, subprocess, base64, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); T = os.environ['T']; page, name = sys.argv[1:3]; opt = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); out = f'{T}/kontrola/{name}'; os.makedirs(out, exist_ok=True)
from pohlady import *; hour = opt.get('hour', hour)
cams = opt.get('cams', 'smrecina,podnoz,zmiesany,podzmies,les,dedina,pole').split(',')
steps = [dict(viewport=[W, H, int(os.environ.get('DPR', 1))], url='?pause=1&hud=0&rim=0&off=clouds', label='boot', eval=BOOT)]
for c in cams:
    steps += [dict(label='go ' + c, eval=go(c), shot=c)] + [dict(label=f'M:{c}:{m}', eval="(SK.STILL=1,PK(%d,%d,%s))" % (a, b, json.dumps(k))) for m, (a, b, k) in MAPS.items()] + [dict(label='x', eval="(SK.STILL=0,JSON.stringify([SK.WHOS,__sk.engine.eyeSees()]))")]
if '--only' not in sys.argv:
    json.dump(dict(steps=steps), open(out + '/p.json', 'w')); subprocess.run(['node', HERE + '/../shot.mjs', f'http://localhost:{PORT}/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/log.txt', 'w'), stderr=subprocess.STDOUT)
F = {}; WHO = ['?']
for l in open(out + '/log.txt'):
    if l.startswith('M:'):
        k, v = l.split(' ', 1); _, c, m = k.split(':'); d = np.frombuffer(base64.b64decode(v.strip().strip('"\\').replace('\\', '') + '=='), np.uint16)
        if d.size == W * H * 3: F[c, m] = d.reshape(H, W, 3)[::-1].astype(np.float32) / np.array(MAPS[m][2], np.float32)
    elif l.startswith('x '): WHO = json.loads(json.loads(l[2:]))[0]
    elif 'rror' in l: print(l[:500])
KIND = {0: 'dom, voz, vec', 1: 'skala', 2: 'padnute drevo', 3: 'zem', 4: 'trava', 5: 'kopec', 7: 'mlaka', 8: 'listy-vystrih', 9: 'trava na skale', 10: 'papradie', 11: 'bylinka', 12: 'drevo/kora rastliny', 13: 'kamienky', 14: 'daleke papradie', 20: 'list stromu', 21: 'kora stromu', 22: 'daleka koruna', 23: 'ihlicie', 30: 'voda'}
GREEN = {4, 8, 9, 10, 11, 14, 20, 22, 23}; BARK = {2, 12, 21}
BAND = [(0, 3), (3, 10), (10, 25), (25, 50), (50, 100), (100, 250)]
# only the owner's two good woods count (121, 122: path in the sun, spruces against the light). Older pictures in the same folder are of this very game and taught it its own faults
LIMITS = dict(black=.0065, grain=.60, sunk=.04)
lum = lambda a: a @ np.array([.2126, .7152, .0722], np.float32); lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
if '--keep' not in sys.argv and '--only' not in sys.argv: os.remove(out + '/log.txt')      # 160 MB of numbers
faults = []
for c in cams:
    if (c, 'kind') not in F: print(c, 'nema data'); continue
    im = cv2.imread(f'{out}/{c}.png')[:, :, ::-1]; im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; L = lin(im); Y = lum(L)
    kind = np.round(F[c, 'kind'][..., 0]).astype(int); dist = F[c, 'kind'][..., 1] * 1000; sun = F[c, 'kind'][..., 2]; who = np.round(F[c, 'who'][..., 0]).astype(int); paint = F[c, 'paint']; P = lum(paint); lit = F[c, 'lit']; light = lum(lit) / np.maximum(P, .004)
    e = np.log2(Y + .002); m = cv2.blur(e, (9, 9)); grain = np.sqrt(np.maximum(cv2.blur(e * e, (9, 9)) - m * m, 0)); mark = im.copy() * .55; solid = dist > 0
    sat = (im.max(2) - im.min(2)) / (im.max(2) + 1e-3); rg = L[..., 0] / np.maximum(L[..., 1], 1e-5); bg = L[..., 2] / np.maximum(L[..., 1], 1e-5)
    def fault(sort, what, b, q, text, paint_, weight): faults.append((weight, sort, c, what, '%d-%d m' % BAND[b], text)); mark[q] = mark[q] * .35 + np.array(paint_) * .65
    print(f'\n{c}: svetlo v tieni (stred, jas na farbu), cierna, zrno, utopene'); row = []
    g0 = solid & (kind == 3) & (dist < 25); gs, gd = g0 & (sun > .6), g0 & (sun < .12)
    if gs.sum() > 250 and gd.sum() > 2000:
        r_ = np.median(Y[gs]) / max(np.median(Y[gd]), 1e-5); print(f'  slnko na zemi {r_:.1f}x jasnejsie nez tien (ma byt 6-22x), {gs.sum() / g0.sum() * 100:.0f} % zeme v slnku')
        if r_ < 6 or r_ > 22: fault('SUN', 'zem', 1, gs, f'slnko/tien {r_:.1f}x, cisty flak proti cistemu tienu ma byt 6-22x', (1, .6, 0), .12)
    # neighbour against neighbour: in one shade everything that grows should hold about the same light. The middle of the shaded points round about (some 60 wide) is the measure
    sh = solid & (sun < .12) & (dist < 40) & np.isin(kind, [3, 4, 10, 11, 12, 20, 23]); lg = np.where(sh, np.log2(np.maximum(light, 1e-3)), 0).astype(np.float32); n_ = cv2.blur(sh.astype(np.float32), (61, 61)); mid_ = cv2.blur(lg, (61, 61)) / np.maximum(n_, 1e-3); off = np.where(sh & (n_ > .25), cv2.blur(np.where(sh, lg - mid_, 0).astype(np.float32), (5, 5)), 0)
    for k in (4, 10, 11, 12, 20, 23):
        for b, (lo, hi) in enumerate(BAND[:4]):
            q = (kind == k) & sh & (dist >= lo) & (dist < hi); out_ = q & (off > 1.1)
            if q.sum() > 500 and out_.sum() > .14 * q.sum(): fault('NEIGHBOUR', KIND[k], b, out_, f'{out_.sum() / q.sum() * 100:.0f} % bodov v tieni svieti 2x a viac nad okolie', (1, 1, 0), out_.sum() / W / H * 5)
    for b, (lo, hi) in enumerate(BAND):
        here = solid & (dist >= lo) & (dist < hi); n = here.sum()
        if n < .01 * W * H: continue
        shade = here & (sun < .15); mid = np.median(light[shade]) if shade.sum() > 300 else 0; black, g_, sunk = np.percentile(Y[here], 5), np.median(grain[here]), (Y[here] < .003).mean()
        print(f'  {lo:>3}-{hi:<4} {n / W / H * 100:4.0f}% obrazu  svetlo {mid:.3f}  cierna {black:.4f}  zrno {g_:.2f}  utopene {sunk * 100:.0f}%')
        if b in (2, 3, 4) and black > LIMITS['black'] and 'dedina' not in c and 'pole' not in c: fault('PALE', 'cela vzdialenost', b, here & (Y > black) & (Y < black * 2), f'cierna {black:.4f}, na fotkach najviac {LIMITS["black"]}', (0, 1, 1), n / W / H * (black / LIMITS['black'] - 1) * 2)
        for k in np.unique(kind[here]):
            for w in np.unique(who[here & (kind == k)]):
                q = here & (kind == k) & (who == w); s = q.sum()
                if s < 500: continue
                what = KIND.get(k, str(k)) + (' / ' + WHO[w] if 0 < w < len(WHO) else ''); share = s / W / H; dk = q & (sun < .15); r = np.median(light[dk]) / max(mid, 1e-6) if dk.sum() > 200 and mid else 1; y50 = np.median(Y[q]); su = (Y[q] < .003).mean(); p_ = np.median(P[q])
                if r < .45: fault('DARK', what, b, dk & (light < mid * .45), f'v tieni dostava {r:.2f} svetla susedov', (1, .1, .1), share * (1 / max(r, .05)) )
                elif su > .10 and b < 5: fault('DARK', what, b, q & (Y < .003), f'{su * 100:.0f} % bodov utopenych v ciernej', (1, .1, .1), share * su * 6)
                if r > 2.4 and y50 > .02: fault('LAMP', what, b, dk & (light > mid * 2.4), f'v tieni svieti {r:.1f}x viac nez susedia', (1, 1, 0), share * r * .5)
                if k in GREEN and w and (P[q] > 0).any():
                    gq = q & (paint[..., 1] > paint[..., 0] * 1.05) & (Y > .006)
                    if gq.sum() > 400:
                        a, d, sa = np.median(rg[gq]), np.median(bg[gq]), np.percentile(sat[gq], 75)
                        if a < .56 or a > 1.02 or d > .55 or (sa > .86): fault('COLOUR', what, b, gq, f'cervena/zelena {a:.2f} (0.56-1.00), modra/zelena {d:.2f} (do 0.55), sytost {sa:.2f}', (1, 0, 1), share * 2)
                if share > .008 and b < 3 and k in GREEN | {3, 2} and np.median(grain[q]) < .42: fault('FLAT', what, b, q, f'zrno {np.median(grain[q]):.2f}, na fotkach 0.6-0.85', (.2, .4, 1), share * 2)
                if k in BARK:
                    nm = q & (paint[..., 1] < paint[..., 0] * 1.03) & (Y > .006)
                    if nm.sum() > 300:
                        a, d = np.median(rg[nm]), np.median(bg[nm])
                        if a < .97 or d > .98: fault('COLOUR', what, b, nm, f'drevo do zelena/modra: {a:.2f}, {d:.2f}', (1, 0, 1), share * 3)
                if p_ and (p_ < .016 or p_ > .5) and k != 30: fault('PAINT', what, b, q & (P < .016), f'vlastna farba {p_:.3f} (0.02-0.5)', (.6, 0, 1), share)
    cv2.imwrite(f'{out}/{c}-chyby.png', (np.clip(mark, 0, 1) * 255).astype(np.uint8)[:, :, ::-1])
faults.sort(reverse=True); json.dump([[float(f[0]), *f[1:]] for f in faults], open(f'{out}/chyby.json', 'w'), indent=0, ensure_ascii=False)
print(f'\n{len(faults)} chyb, najvacsie prve')
for f in faults[:int(opt.get('n', 45))]: print(f'{f[0] * 100:6.1f}  {f[1]:10}{f[2]:10}{f[4]:>10}  {f[3]:38}{f[5]}')
