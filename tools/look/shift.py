import json,numpy as np,math,sys
N=1280; M=np.fromfile(__import__('os').environ['T']+'/pools.f32',np.float32).reshape(N,N)
V=json.load(open('tools/look/zlate.json')); az,el=2.64,.56
sun=np.array([math.cos(az)*math.cos(el),math.sin(el),math.sin(az)*math.cos(el)]) if len(sys.argv)<2 else np.array(json.loads(sys.argv[1]))
s=max(sun[1],.16); w=sun[[0,2]]/np.hypot(sun[0],sun[2])
def grid(v):
    p=np.array(v['pos']); t=np.array(v['to']); d=t-p; d/=np.linalg.norm(d); r=np.array([-d[2],0,d[0]]); r/=np.linalg.norm(r); u=np.cross(r,d)
    f=math.tan(math.radians(v['fov'])/2); Y,X=np.mgrid[0:90,0:160]; y=(1-(Y+.5)/45)*f; x=((X+.5)/80-1)*f*16/9
    D=d+r*x[...,None]+u*y[...,None]; g=p[1]-1.65; k=(g-p[1])/np.minimum(D[...,1],-1e-4); dist=k*np.linalg.norm(D,axis=2); ok=(D[...,1]<-.02)&(dist<70); P=p+D*k[...,None]; return P,dist,ok,X
def spot(P): qx=P[...,0]-sun[0]/s*P[...,1]; qz=P[...,2]-sun[2]/s*P[...,1]; a=(qx*w[0]+qz*w[1])*(1-(.45+.55*s)); return qx-w[0]*a,qz-w[1]*a
G={n:grid(V[n]) for n in ('moj','husty','okraj','proti','cistinka')}; S={n:spot(G[n][0]) for n in G}
def read(qx,qz): return M[(np.floor(qz+N/2).astype(int))%N,(np.floor(qx+N/2).astype(int))%N]
rng=np.random.default_rng(5); best=[]
for it in range(60000):
    sh=rng.uniform(0,N,2); P,dist,ok,X=G['moj']; R=read(S['moj'][0]+sh[0],S['moj'][1]+sh[1]); lit=(R<.22)&ok
    m=lambda a,b,x0=0,x1=160: lit[ok&(dist>=a)&(dist<b)&(X>=x0)&(X<x1)].mean()
    core=((R<.12)&ok)[ok&(dist>=5.5)&(dist<10)&(X>60)&(X<120)].mean()
    sc=2.2*core+1.0*m(5.5,10,60,120)-1.3*m(2,4.2)-.8*m(5,10,0,40)+.5*m(16,40,0,60)-.6*m(10.5,14)-1.5*abs(lit[ok].mean()-.2)
    best.append((sc,sh))
best.sort(key=lambda b:-b[0]); fin=[]
for sc,sh in best[:400]:
    sha={n:float((read(S[n][0]+sh[0],S[n][1]+sh[1])<.22)[G[n][2]].mean()) for n in G}; fin.append((sc-2*sum(max(0,.12-v)+max(0,v-.34) for v in sha.values()),sh,sha))
fin.sort(key=lambda b:-b[0])
from PIL import Image
im=[]
for sc,sh,sha in fin[:6]:
    print(round(sc,2),[round(float(x)) for x in sh],{k:round(v,2) for k,v in sha.items()})
    for n in ('moj','husty'): R=read(S[n][0]+sh[0],S[n][1]+sh[1]); im.append(np.where(G[n][2],np.clip(1.15-(R-.12)*4,.1,1)*255,40).astype(np.uint8))
Image.fromarray(np.vstack([np.hstack(im[i:i+4]) for i in range(0,12,4)])).resize((1280,540)).save(__import__('os').environ['T']+'/shift.png')
