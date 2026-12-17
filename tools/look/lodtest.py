"""One tree of every kind, seen at every level of detail: python3 tools/look/lodtest.py PAGE OUTDIR [js=CODE]
The eye walks away from a lone tree; at each distance where one level gives way to the next it is drawn at both, with nothing else in the picture, once with the sun behind the eye and once against it (docs/grafika/07).
Compared: mean L* and chroma of the crown. Aim: no two neighbouring levels more than 5 % apart. OUTDIR/lod.png lays them side by side, OUTDIR/lod.json has the numbers."""
import sys, os, json, base64, threading, functools, http.server, numpy as np, cv2
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT + '/tools/look'); os.environ.setdefault('DPR', '2'); os.environ.setdefault('CLOUDS', '0')
import pohlady as P
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start(); P.W, P.H = 1512, 850
page, out = sys.argv[1:3]; js = next((a[3:] for a in sys.argv[3:] if a.startswith('js=')), '1'); KROKY = os.environ.get('KROKY', '[0,1,2,3]'); NAMES = ['A', 'B', 'B2', 'B3', 'obraz']
PLAN = """(async()=>{%s;SK.STILL=0;SK.CHECK=SK.SHOW=0;await __sk.view([-40,33.6,-215],[-70,35,-190],60,'day');const A=SK.treeAudit,E=__sk.engine,n=A.rows.length/12,by={};for(const m of E.customs)if(m.name!=='trees')m.visible=false;SK.OFF=Object.assign({},SK.OFF,{beyond:1});
const cell=new Map(),K=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8);for(let r=0;r<n;r++){const o=r*8,k=K(A.info[o],A.info[o+2]);if(!cell.has(k))cell.set(k,[]);cell.get(k).push(r)}
for(let r=0;r<n;r++){const k=Math.floor(A.rows[r*12+11]),t=A.kinds[k],o=r*8,x=A.info[o],z=A.info[o+2];if(/^snag|^dead/.test(t.name)||Math.hypot(x,z)>430)continue;let near=0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const q of cell.get(K(x+a*8,z+b*8))||[])if(q!==r)near+=A.info[q*8+3]/Math.max(1,Math.hypot(A.info[q*8]-x,A.info[q*8+2]-z));near+=20*SK.land.forest(x,z).k;if(SK.LAYOUT.plots.some(p=>Math.hypot(p.x-x,p.z-z)<60))near+=6;if(!by[t.name]||near<by[t.name].near)by[t.name]={r,near,k,h:t.height*A.rows[r*12+3],sp:t.species}}
/* of every species the tall ones and the low ones, one of each */
const pick={};for(const nm in by){const b=by[nm],s=b.sp+(b.h>9?'L':b.h>4?'M':'S');if(!pick[s]||b.near<pick[s].near)pick[s]=Object.assign({nm},b)}window.PICK=Object.values(pick);return JSON.stringify(PICK.map(p=>[p.nm,+p.h.toFixed(1),+p.near.toFixed(1)]))})()""" % js
ONE = """(async()=>{const p=PICK[%d];if(!p)return '[]';const A=SK.treeAudit,E=__sk.engine,c=document.querySelector('canvas'),I=A.info,o=p.r*8,x=I[o],y=I[o+1],z=I[o+2],br=I[o+3],g_=A.kinds[p.k].group,f=E.size[1]*.5*1.732,eP=SK.clamp(2*br*f/(g_?190:230),I[o+5]*.9,I[o+5]*4.6),at=[I[o+4],I[o+5],Math.min(I[o+5]*2.1,eP*.8),eP],out=[],cv=document.createElement('canvas'),g=cv.getContext('2d'),S=[__sk.ctx.sunDir[0],__sk.ctx.sunDir[2]];
const l=Math.hypot(S[0],S[1])||1,sx=S[0]/l,sz=S[1]/l;
for(const side of [1,-1])for(const j of %s){const D=at[j]+I[o+6],dx=sx*side*.94+sz*.34,dz=sz*side*.94-sx*.34,L_=Math.hypot(dx,dz),E_=[x+D*dx/L_,0,z+D*dz/L_];E_[1]=Math.max(SK.land.height(E_[0],E_[2])+1.7,y-p.h*.3);const pic=[];
 for(const lv of [-1,j,j+1]){SK.treeOnly=lv<0?-5:p.r;SK.treeLevel=Math.max(0,lv);__sk.camera.look(E_,[x,y,z],60);__sk.poke(1,1);__sk.advance(1);__sk.poke(0,0);await new Promise(r=>setTimeout(r,5));__sk.advance(9);const q=Math.min(c.height,Math.ceil(2.2*br*f/Math.hypot(D,1)));cv.width=cv.height=Math.min(q,700);g.imageSmoothingQuality='high';g.drawImage(c,(c.width-q)/2|0,(c.height-q)/2|0,q,q,0,0,cv.width,cv.height);pic.push(cv.toDataURL('image/png'));if(lv>=0){const W_=c.width>>1,H_=c.height>>1;SK.CHECK=4;__sk.advance(1);const k0=E.peek(-1,W_,H_);SK.CHECK=0;__sk.advance(1);const lt=E.peek(-1,W_,H_);SK.CHECK=4;__sk.advance(1);const W=c.width>>1,H=c.height>>1,k=E.peek(-1,W,H),h=q>>1,n=256;SK.CHECK=0;let t='';for(let b=0;b<n;b++)for(let a=0;a<n;a++){const X=((W-h)>>1)+((a+.5)/n*h|0),Y=((H-h)>>1)+((1-(b+.5)/n)*h|0),i=(Y*W+X)*4,is=(g)=>{const v=Math.round(k[g]),u=Math.round(k0[g]);return (v===20||v===22||v===23)&&v===u};if(is(i)&&is(i+4)&&is(i-4)&&is(i+W*4)&&is(i-W*4))t+=[0,1,2].map(q=>String.fromCharCode(40+Math.min(8000,Math.round(Math.max(0,lt[i+q])*4000)))).join('');else t+='   '}pic.push(t)}}
 out.push({side,j,D:+D.toFixed(0),q:2.2*br/2/br,pic})}
SK.treeOnly=SK.treeLevel=undefined;return JSON.stringify(out)})()"""
def lab(a): return cv2.cvtColor(a.astype(np.float32), cv2.COLOR_BGR2LAB)
def main():
    os.makedirs(out, exist_ok=True); N = int(os.environ.get('KOLKO', 16)); F = P.run(page, out, [dict(label='go plan', eval=PLAN)] + [dict(label='T:p%d' % i, eval=ONE % (i, KROKY)) for i in range(N)] + [dict(label='T:who', eval='JSON.stringify(PICK.map(p=>[p.nm,p.h,p.near]))')], os.environ.get('DOTAZ', ''))
    un = lambda v: json.loads(v) if isinstance(v, str) else v; who = un(F['who']); rows = []; sheet = []; bad = 0
    for i, (nm, h, near) in enumerate(who[:N]):
        for side in (1, -1):
            line = []; walk = []
            for o in [o for o in un(F['p%d' % i]) if o['side'] == side]:
                bg, a, b = [cv2.imdecode(np.frombuffer(base64.b64decode(o['pic'][k].split(',')[1]), np.uint8), 1).astype(np.float32) / 255 for k in (0, 1, 3)]; st = []; la, lb = [np.array([ord(ch) for ch in o['pic'][k]], np.float32).reshape(256, 256, 3) for k in (2, 4)]
                for q in (la, lb):      # the bare light of the leaves alone, point for point: no sky blended in at their edges, no film
                    m = q[..., 0] > 36; q = np.clip((q - 40) / 4000, 0, None); q = 1 - np.exp(-q); L = lab(np.where(q <= .0031308, q * 12.92, 1.055 * np.maximum(q, 1e-6) ** (1 / 2.4) - .055)[..., ::-1]); st.append((L[m][:, 0].mean(), np.hypot(L[m][:, 1], L[m][:, 2]).mean(), np.degrees(np.arctan2(L[m][:, 2].mean(), L[m][:, 1].mean())), m.mean(), np.percentile(L[m][:, 0], 95)) if m.sum() > 40 else (0,) * 5)
                dL, dC = [(st[1][k] / max(st[0][k], 1e-3) - 1) * 100 for k in (0, 1)]; ok = abs(dL) <= 5 and abs(dC) <= 5; bad += not ok; rows.append(dict(kind=nm, h=round(h, 1), sun='za chrbtom' if side > 0 else 'proti', step=NAMES[o['j']] + '>' + NAMES[o['j'] + 1], D=o['D'], a=st[0], b=st[1], dL=dL, dC=dC, ok=bool(ok)))
                for q, nme, s in ((a, NAMES[o['j']], st[0]), (b, NAMES[o['j'] + 1], st[1])):
                    t = cv2.resize(q, (230, 230), interpolation=cv2.INTER_AREA if q.shape[0] > 230 else cv2.INTER_LINEAR); t = (t * 255).astype(np.uint8); cv2.putText(t, '%s %dm L%.0f C%.0f h%.0f' % (nme, o['D'], s[0], s[1], s[2]), (4, 14), 0, .42, (255, 255, 255) if t[:20].mean() < 120 else (0, 0, 0), 1, cv2.LINE_AA); line.append(t)
                cv2.putText(line[-1], 'dL %+.0f%% dC %+.0f%%' % (dL, dC), (4, 224), 0, .42, (60, 220, 60) if ok else (60, 60, 255), 1, cv2.LINE_AA)
            if line: cv2.putText(line[0], '%s %.0fm %s' % (nm, h, 'sun behind eye' if side > 0 else 'against sun'), (4, 224), 0, .42, (0, 255, 255), 1, cv2.LINE_AA); sheet.append(np.hstack(line))
    for r in rows if os.environ.get('VSETKO') else [r for r in rows if not r['ok']][:int(os.environ.get('RIADKOV', 40))]: print('%-10s %4.1fm %-11s %-9s %4dm  L %5.1f>%5.1f %+5.1f%%  C %5.1f>%5.1f %+5.1f%%  h %3.0f>%3.0f  kryt %.2f>%.2f  %s' % (r['kind'], r['h'], r['sun'], r['step'], r['D'], r['a'][0], r['b'][0], r['dL'], r['a'][1], r['b'][1], r['dC'], r['a'][2], r['b'][2], r['a'][3], r['b'][3], '' if r['ok'] else 'ZLE'))
    for st in NAMES[:-1]:
        for side in ('za chrbtom', 'proti'): q = [r for r in rows if r['step'].startswith(st + '>') and r['sun'] == side]; q and print('%-10s %-11s dL %+5.1f (najviac %4.1f)  dC %+5.1f (najviac %4.1f)  L %4.1f>%4.1f  C %4.1f>%4.1f  h %3.0f>%3.0f' % (q[0]['step'], side, np.mean([r['dL'] for r in q]), max(abs(r['dL']) for r in q), np.mean([r['dC'] for r in q]), max(abs(r['dC']) for r in q), *[np.mean([r[k][i] for r in q]) for i in (0, 1, 2) for k in 'ab']))
    print('mimo 5 %%: %d z %d' % (bad, len(rows))); json.dump(rows, open(out + '/lod.json', 'w'), default=float); cv2.imwrite(out + '/lod.png', np.vstack(sheet))
if __name__ == '__main__': main()
