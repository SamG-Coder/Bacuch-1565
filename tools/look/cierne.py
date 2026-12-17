"""cierne.py PAGE OUTDIR [hour] [only]: walks the whole map and looks for places blacker than a camera would show by day.
Round every house, yard, shed, along the roads, by the castle, the church and the mill, in the woods: two looks from every spot. For each picture the share of L* under 4 and the widest solid black patch
(8 x 8 px fields, all of them under L* 4); pictures in the order of how bad they are, the worst on one sheet OUTDIR/najhorsie.jpg with the patches marked. On pictures of the game held up as the mark the share is 2 to 9 %, in yards under 5."""
import sys, os, json, threading, functools, http.server
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); sys.path.insert(0,ROOT+'/tools/look')
os.environ.setdefault('CLOUDS','1'); os.environ.setdefault('DPR','1')
import numpy as np; from PIL import Image, ImageDraw
import pohlady as P; from pohlady import run; from izbaciele import lab
from collections import deque
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); P.PORT=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start(); P.W,P.H=1200,675
page,out=sys.argv[1:3]; hour=sys.argv[3] if len(sys.argv)>3 else 'day'; only=sys.argv[4] if len(sys.argv)>4 else ''
L=open(ROOT+'/src/core/02-layout.js').read()
SPOTS='''(()=>{const S=[],h=SK.land.height,L=SK.LAYOUT;for(const p of L.plots){const f=p.front,n=[Math.sin(f),Math.cos(f)],s=[n[1],-n[0]],R=Math.max(p.w,p.d)/2;for(const [k,a,c] of [['a',R+4.5,2.5],['b',-R-4,-2]])S.push([(p.id||p.type)+'_'+k,[p.x+n[0]*a+s[0]*c,p.z+n[1]*a+s[1]*c],[p.x,p.z]])}for(const r of L.roads){const l=r.len[r.len.length-1];for(let a=20;a<l-20;a+=Math.max(70,l/6)){const i=r.len.findIndex(v=>v>=a),p=r.pts?r.pts[i]:null;if(p&&Math.abs(p[0])<420&&Math.abs(p[1])<420){const q=(r.pts[i+4]||p);S.push(['cesta_'+r.id+'_'+Math.round(a),[p[0],p[1]],[q[0]+.01,q[1]]])}}}for(const w of L.woods.slice(0,14))S.push(['les_'+Math.round(w.x)+'_'+Math.round(w.z),[w.x,w.z],[w.x+9,w.z+5]]);return S})()'''
NN=int(os.environ.get('POCET','90')); st=[]
for i in range(NN): st.append(dict(label=f'T:{i:03d}',eval="(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=0;const S=window.__spots=window.__spots||%s.filter(s=>!%s||s[0].includes(%s)),n=Math.max(1,S.length/%d),s=S[Math.floor(%d*n)];if(!s||%d>=S.length)return 'koniec';const h=SK.land.height,e=[s[1][0],h(s[1][0],s[1][1])+1.65,s[1][1]],t=[s[2][0],h(s[2][0],s[2][1])+1.5,s[2][1]];if(SK.colliders&&SK.colliders.resolve){const c=[e[0],e[1],e[2]];SK.colliders.resolve(c,.35,e[1]-1.65);e[0]=c[0];e[2]=c[2]}await __sk.view(e,t,62,'%s');__sk.time(100);for(let i=0;i<6;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,16))}return s[0]+' '+e.map(v=>v.toFixed(1))+','+t.map(v=>v.toFixed(1))})()"%(SPOTS,json.dumps(only),json.dumps(only),NN,i,i,hour),shot=f'{i:03d}'))
os.makedirs(out,exist_ok=True); r=run(page,out,st,''); names={k:str(v) for k,v in r.items()}
res=[]
for i in range(NN):
    f=f'{out}/{i:03d}.png'
    if not os.path.exists(f) or names.get(f'{i:03d}','')=='koniec': continue
    im=Image.open(f).convert('RGB').resize((1200,675),Image.BOX); A=lab(im)[0]; H=A[:672,:].reshape(84,8,150,8).transpose(0,2,1,3).reshape(84,150,64); dark=np.percentile(H,85,axis=2)<4; seen=np.zeros_like(dark); best=0
    for y,x in zip(*np.nonzero(dark)):
        if seen[y,x]: continue
        q=deque([(y,x)]); seen[y,x]=1; n=0
        while q:
            a,b=q.popleft(); n+=1
            for c,d in((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
                if 0<=c<84 and 0<=d<150 and dark[c,d] and not seen[c,d]: seen[c,d]=1; q.append((c,d))
        best=max(best,n)
    res.append((best/126.,(A<4).mean()*100,i,names.get(f'{i:03d}','?'),dark))
res.sort(key=lambda v:-v[0]); print(f'{len(res)} pohladov; cierna plocha vcelku (% obrazu), podiel L*<4 (%)'); print('priemer %.2f  %.1f   horsich ako 1 %%: %d'%(np.mean([v[0] for v in res]),np.mean([v[1] for v in res]),sum(v[0]>1 for v in res)))
for v in res[:24]: print('%5.2f %5.1f  %03d %s'%v[:4])
N=min(12,len(res)); S=Image.new('RGB',(3*800,-(-N//3)*450)); d=ImageDraw.Draw(S)
for k,v in enumerate(res[:N]):
    im=Image.open(f'{out}/{v[2]:03d}.png').convert('RGB').resize((800,450)); e=ImageDraw.Draw(im)
    for y,x in zip(*np.nonzero(v[4])): e.rectangle([x*800/150,y*450/84,(x+1)*800/150-2,(y+1)*450/84-2],outline='#a02020')
    S.paste(im,(k%3*800,k//3*450)); d.text((k%3*800+5,k//3*450+4),f'{v[2]:03d} {v[3][:60]} {v[0]:.1f}',fill='#fff')
S.save(out+'/najhorsie.jpg',quality=88)
