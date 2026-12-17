"""Does every thing stand on the ground?   python3 tools/look/dotyk.py PAGE NAME [n=48] [from=0] [shots=1]
Walks the whole map (all ways, the village, the woods, the logs over the brooks), n places, and judges every single thing it sees nearer than 22 m: house, fence, cart, stone, log, stump, stem.
  NO SHADE   the ground a hand from its foot gets as much light of the sky as the ground a step away: nothing ties it to the earth, it looks pasted in (near : away, should be under 0.80)
  IN THE AIR its lowest edge hangs above the land
  LAMP       in the shade its own side is far lighter than the ground it stands on
Light is asked of the bare numbers, not of the picture, so colour and haze play no part. Writes NAME.json and, for the worst, cuttings of the picture with the thing in the middle."""
import sys, os, json, cv2
from pohlady import *
T = os.environ['T']; page, name = sys.argv[1:3]; opt = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); N, A = int(opt.get('n', 48)), int(opt.get('from', 0)); out = f'{T}/dotyk/{name}'; S_ = int(os.environ.get('DPR', 1))
SPOTS = """(()=>{const L=SK.LAYOUT,h=SK.land.height,V=[],r=SK.rng(77),put=(x,z,tx,tz,w)=>{if(Math.abs(x)>570||Math.abs(z)>570||SK.land.blocked(x,z,.5))return;V.push([x,h(x,z)+1.65,z,tx,h(tx,tz)+.35,tz,w])};
for(const w of L.roads){const len=w.len[w.len.length-1];for(let a=12;a<len-12;a+=34){const p=SK.lineAt(w,a),s=r()<.5?-1:1,t=r()*1.2-.2;put(p.x,p.z,p.x+(p.tx*Math.cos(t)-p.tz*s*Math.sin(t))*8,p.z+(p.tz*Math.cos(t)+p.tx*s*Math.sin(t))*8,w.id)}}
const D=SK.DEADWOOD.list.filter(t=>t.L>2.5&&t.R>.2&&Math.abs(t.x)<540&&Math.abs(t.z)<540);for(let i=0;i<60;i++){const t=D[r()*D.length|0],a=r()*6.283;put(t.mid[0]+Math.cos(a)*6.5,t.mid[2]+Math.sin(a)*6.5,t.mid[0],t.mid[2],t.name)}
for(let i=V.length-1;i>0;i--){const j=r()*(i+1)|0;[V[i],V[j]]=[V[j],V[i]]}return V})()"""
EYE = "(()=>{const c=__sk.camera;return {p:Array.from(c.proj),v:Array.from(c.view),e:Array.from(c.pos),who:SK.WHOS}})()"
LAND = "(()=>{const h=SK.land.height,e=__sk.camera.pos,a=[];for(let j=0;j<=200;j++)for(let i=0;i<=200;i++)a.push(Math.round(h(e[0]+(i-100)*.25,e[2]+(j-100)*.25)*1000)/1000);return a})()"
HANG = """(()=>{const h=SK.land.height,o=[];for(const t of SK.DEADWOOD.list){if(!t.L)continue;const [a,b,c,w]=t.q,d=[1-2*(b*b+c*c),2*(a*b+w*c),2*(a*c-w*b)];let low=9,most=-9,n=0,k=0;for(let i=0;i<=20;i++){const s=t.L*i/20,y=t.y+d[1]*s-t.R-h(t.x+d[0]*s,t.z+d[2]*s);low=Math.min(low,y);most=Math.max(most,y);k++;if(y>.12)n++}o.push([t.name,+t.x.toFixed(1),+t.z.toFixed(1),+low.toFixed(2),+most.toFixed(2),+(n/k).toFixed(2)])}return o})()"""
view = lambda i: "(async()=>{window.SP=window.SP||%s;const s=SP[%d];if(!s)return 'nic';SK.CHECK=SK.SHOW=0;SK.STILL=0;await __sk.view([s[0],s[1],s[2]],[s[3],s[4],s[5]],62,'%s');for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,15))}return s})()" % (SPOTS, i, hour)
st = [dict(label='T:hang', eval=HANG)]
for i in range(A, A + N): st += [dict(label=f'T:{i}:s', eval=view(i), shot=f's{i}'), dict(label=f'T:{i}:eye', eval=EYE), dict(label=f'T:{i}:land', eval=LAND)] + [take(f'M:{i}', m) for m in ('kind', 'who', 'sky', 'lit', 'paint')]
F = run(page, out, st); bad, seen_, by = [], 0, {}
for i in range(A, A + N):
    if f'{i}:kind' not in F or not isinstance(F.get(f'{i}:s'), list): continue
    k, d, sun, li, P = light(F, str(i)); who = np.round(F[f'{i}:who'][..., 0]).astype(int); sky = F[f'{i}:sky'][..., 0]; E = F[f'{i}:eye']; e = np.array(E['e']); WHO = E['who']
    x, y = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); p, v = E['p'], np.array(E['v']).reshape(4, 4).T; r_ = np.stack([(x + p[8]) / p[0], (y + p[9]) / p[5], -np.ones_like(x)], -1); r_ /= np.linalg.norm(r_, axis=-1, keepdims=True); X = e + (r_ @ v[:3, :3]) * d[..., None]
    G = np.array(F[f'{i}:land'], np.float32).reshape(201, 201); gx, gz = (X[..., 0] - e[0]) / .25 + 100, (X[..., 2] - e[2]) / .25 + 100; over = X[..., 1] - cv2.remap(G, gx.astype(np.float32), gz.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    near = (d > .6) & (d < 22); earth = near & np.isin(k, (3, 4, 5)); thing = near & np.isin(k, (0, 1, 2, 21)); im = cv2.imread(f'{out}/s{i}.png')
    for wk in np.unique(np.stack([k[thing], who[thing]], 1), axis=0) if thing.any() else []:
        m = (thing & (k == wk[0]) & (who == wk[1])).astype(np.uint8); n, lab, stat, cen = cv2.connectedComponentsWithStats(m, connectivity=8)
        for c in range(1, n):
            if stat[c][4] < 500: continue
            q = lab == c; foot = q & (over < .30); 
            if foot.sum() < 60: continue      # a bough, or a stem whose foot is hidden: nothing to judge
            dt, li_ = cv2.distanceTransformWithLabels((~foot).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(foot); idx = np.zeros(li_.max() + 1, int); idx[li_[ys, xs]] = np.arange(len(ys)); to = idx[li_]; F3 = X[ys[to], xs[to]]; D = np.linalg.norm((X - F3)[..., [0, 2]], axis=-1)
            a = earth & (dt > 1) & (D < .14) & (dt < 60); b = earth & (D > .6) & (D < 1.6) & (dt < 260)
            best = max((3, 4, 5), key=lambda kk: min((a & (k == kk)).sum(), (b & (k == kk)).sum() / 2)); a, b = a & (k == best), b & (k == best)      # grass beside grass, earth beside earth
            if a.sum() < 25 or b.sum() < 60: continue
            seen_ += 1; r = np.median(sky[a]) / max(np.median(sky[b]), 1e-4); w_ = WHO[wk[1]] if wk[1] < len(WHO) else '?'; s_ = a & (sun < .1); side = q & (sun < .1) & (over < .6); lamp = np.median(li[side]) / max(np.median(li[s_]), 1e-4) if side.sum() > 80 and s_.sum() > 25 else 0
            edge = q & ~np.roll(q, -1, 0); edge[-1] = False; ey, ex = np.nonzero(edge); un = (np.isin(k[np.minimum(ey + 1, H - 1), ex], (3, 5)) & (d[np.minimum(ey + 1, H - 1), ex] > d[ey, ex] + .25)) if len(ey) else np.zeros(0, bool); see = np.isin(k[np.minimum(ey + 1, H - 1), ex], (3, 5)) if len(ey) else un      # earth seen past its lower edge, and farther off than the edge itself: there is air between
            low = float(np.median(over[ey[un], ex[un]])) if un.sum() > .6 * max(see.sum(), 12) and see.sum() > 12 else 0.; key = f"{w_} / {KIND.get(int(wk[0]), wk[0])}"; by.setdefault(key, []).append(r); f = []
            if r > .80: f.append(('NO SHADE', (r - .8) * 4))
            if low > .9 and np.median(d[q]) < 16: f.append(('IN THE AIR', min(low * 3, 2)))
            if lamp > 2.6: f.append(('LAMP', (lamp - 2.6) / 2))
            for sort, weight in f: bad.append(dict(sort=sort, w=float(weight * np.sqrt(stat[c][4] / 3000)), view=i, what=key, pomer=round(float(r), 2), low=round(float(low), 2), lamp=round(float(lamp), 1), m=round(float(np.median(d[q])), 1), at=[round(float(t), 1) for t in np.median(X[q], 0)], box=[int(t) for t in stat[c][:4]]))
bad.sort(key=lambda t: -t['w']); hang = sorted([h for h in F.get('hang', []) if h[3] > .06 or h[4] > .8 or h[5] > .7], key=lambda h: -h[4]); json.dump(dict(bad=bad, hang=hang), open(out + '/chyby.json', 'w'), indent=0)
print(f'veci spolu {seen_}   ziadny tien pri zemi {sum(b["sort"] == "NO SHADE" for b in bad)}   vo vzduchu {sum(b["sort"] == "IN THE AIR" for b in bad)}   svieti {sum(b["sort"] == "LAMP" for b in bad)}')
for key, v in sorted(by.items(), key=lambda t: -np.median(t[1])): print(f'  {key:34} {len(v):4} x   pri nohe : dalej  stred {np.median(v):.2f}  najhorsie {np.percentile(v, 90):.2f}   bez tiena {np.mean(np.array(v) > .8) * 100:3.0f} %')
for b in bad[:30]: print(f"  {b['sort']:10} {b['w']:.2f}  miesto {b['view']:3}  {b['what']:30} pomer {b['pomer']:.2f}  nad zemou {b['low']:+.2f}  svieti {b['lamp']}  {b['m']} m  {b['at']}")
print(f'klady vo vzduchu (najnizsie, najvyssie miesto nad zemou, aka cast visi) {len(hang)} z {len(F.get("hang", []))}:', hang[:12])
cut = []
for b in bad[:24]:
    im = cv2.imread(f"{out}/s{b['view']}.png"); s = im.shape[1] / W; x, y, w, h = [int(t * s) for t in b['box']]; c = (x + w // 2, y + h); z = int(max(min(max(w, h) * .75, 330 * s), 130 * s)); x0, y0 = max(0, min(im.shape[1] - 2 * z, c[0] - z)), max(0, min(im.shape[0] - 2 * z, c[1] - int(z * 1.3))); t = cv2.resize(im[y0:y0 + 2 * z, x0:x0 + 2 * z], (400, 400), interpolation=cv2.INTER_AREA); cv2.putText(t, f"{b['sort']} {b['pomer']} {b['what'][:22]} m{b['view']}", (6, 16), 0, .45, (0, 255, 255), 1, cv2.LINE_AA); cut.append(t)
if cut: cut += [np.zeros_like(cut[0])] * (-len(cut) % 4); cv2.imwrite(out + '/najhorsie.png', np.vstack([np.hstack(cut[i:i + 4]) for i in range(0, len(cut), 4)]))
