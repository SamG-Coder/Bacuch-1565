"""The real ground of Bacuch. Source: UGKK SR, DMR 5.0 (laser scan, CC-BY 4.0).
in:  geo/fine.npy (8 m true heights), geo/mid.json (40 m), geo/hs1.png (0.5 m relief picture)
out: src/core/01z-heights.js   SK.REAL = fine 8 m grid, detail 2 m grid, coarse 40 m grid, three water courses
Modern things are taken out: the sports field, the streets and house pads of the village."""
import json,sys,base64,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter,map_coordinates,zoom
W,OUT=sys.argv[1],sys.argv[2]; SX,SZ=-30,26                      # picture metres -> world metres
F=np.load(W+'/geo/fine.npy'); n=1080
def fine(x,z,o=3): return map_coordinates(F,[(z+544)/8,(x+544)/8],order=o,mode='nearest')
c=np.arange(n)-540+.5; X,Z=np.meshgrid(c,c); base=fine(X,Z)
hs=np.asarray(Image.open(W+'/geo/hs1.png').convert('L').resize((n,n),Image.BOX)).astype(float)/255
gy,gx=np.gradient(gaussian_filter(base,3)); b=gaussian_filter(hs,6)
m=(np.hypot(gx,gy)<.25); g=np.sqrt(1+gx*gx+gy*gy); A=np.stack([1/g,gx/g,gy/g],-1)[m]; k=np.linalg.lstsq(A,b[m],rcond=None)[0]; print('shade =',k,'rms',np.sqrt(np.mean((A@k-b[m])**2)))
res=(hs*g-k[0]-k[1]*gx-k[2]*gy); res-=gaussian_filter(res,14); res=np.clip(res,-.35,.35)
KX,KY=np.meshgrid(np.fft.fftfreq(n)*2*np.pi,np.fft.fftfreq(n)*2*np.pi); D=1j*(k[1]*np.sin(KX)+k[2]*np.sin(KY)); k2=KX**2+KY**2; s2=(k[1]**2+k[2]**2)
det=np.real(np.fft.ifft2(np.fft.fft2(res)*np.conj(D)/(np.abs(D)**2+s2*(.09*k2+.0006)))); det-=gaussian_filter(det,16)
print('detail std',det.std(),'p1/p99',np.percentile(det,[1,99]))
P=lambda a:[(x/1.5-540,y/1.5-540) for x,y in a]
creek=P([(790,-20),(800,100),(815,220),(835,330),(870,425),(940,490),(1000,545),(1050,625),(1110,690),(1160,750),(1205,835),(1260,945),(1330,1035),(1420,1165),(1500,1255),(1615,1362)])
north=P([(0,415),(60,455),(150,500),(230,510),(290,490),(360,500),(430,520),(520,535),(590,560),(650,560),(690,610),(790,600),(830,592),(885,588),(930,625),(1000,635),(1055,628)])
south=P([(0,1130),(80,1160),(150,1185),(200,1155),(260,1180),(320,1190),(400,1160),(480,1168),(560,1180),(600,1175),(655,1207),(750,1195),(830,1230),(890,1250),(910,1280),(970,1285),(1005,1310),(1030,1380),(1040,1430),(1080,1475),(1145,1508),(1230,1560),(1300,1612)])
H=base+det
def walk(p,st):
    p=np.array(p); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; t=np.linspace(0,d[-1],int(d[-1]/st)+1); return np.stack([np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])],1)
def snap(p,rad,free=0):
    q=walk(p,6); hs_=gaussian_filter(H,1.2)
    for it in range(2):
        t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]; nrm=np.stack([-t[:,1],t[:,0]],1); o=np.arange(-rad,rad+.1,.5)
        v=np.array([map_coordinates(hs_,[q[:,1]+nrm[:,1]*a+539.5,q[:,0]+nrm[:,0]*a+539.5],order=1,mode='nearest')+.004*a*a for a in o]); a=o[v.argmin(0)]
        if free: a[-free:]=0
        a=gaussian_filter(a,1.2,mode='nearest'); q=q+nrm*a[:,None]; q=np.stack([gaussian_filter(q[:,0],.8,mode='nearest'),gaussian_filter(q[:,1],.8,mode='nearest')],1); rad=4
    h=map_coordinates(hs_,[q[:,1]+539.5,q[:,0]+539.5],order=1,mode='nearest'); h=gaussian_filter(np.minimum.accumulate(h),1.5,mode='nearest'); return q,h
waters=[snap(creek,9),snap(north,8),snap(south,8,18)]
# the mouth of the north brook is the creek itself
c_,ch=waters[0]; q,h=waters[1]; i=np.argmin(np.hypot(*(c_-q[-1]).T)); q[-1]=c_[i]; h=np.minimum.accumulate(np.maximum(h,ch[i])); waters[1]=(q,h)
for (q,h),s in zip(waters,['creek','north','south']): print(s,len(q),'fall %.1f -> %.1f'%(h[0],h[-1]))
# distance to water, so the village can be smoothed without filling its brooks
from scipy.ndimage import distance_transform_edt
M=np.ones((n,n),bool)
for q,_ in waters:
    w=walk(q,.5); ii=np.clip(np.round(w+539.5).astype(int),0,n-1); M[ii[:,1],ii[:,0]]=False
dw=distance_transform_edt(M)
def poly(p): im=Image.new('L',(n,n)); ImageDraw.Draw(im).polygon([(x/1.5,y/1.5) for x,y in p],fill=255); return np.asarray(im)/255.
vil=poly([(505,250),(690,330),(700,420),(860,470),(1010,640),(1180,880),(1270,1080),(1300,1240),(1620,1500),(1620,1620),(600,1620),(380,1540),(330,1330),(230,1225),(330,1205),(450,1100),(460,960),(430,700),(500,540),(330,470),(500,390)])
vil=gaussian_filter(vil,10)
# the sports field and its bank: heal it from its rim (Laplace)
fld=poly([(655,0),(745,0),(780,190),(832,345),(820,372),(700,385),(650,300),(640,200)])>.5
B=base.copy(); s=zoom(B,.25,order=1); ms=zoom(fld.astype(float),.25,order=1)>.3; v=s.copy(); v[ms]=s[~ms].mean()
for _ in range(6000): a=(np.roll(v,1,0)+np.roll(v,-1,0)+np.roll(v,1,1)+np.roll(v,-1,1))/4; v[ms]=a[ms]
fw=gaussian_filter(fld.astype(float),3); heal=zoom(v,4,order=1)[:n,:n]
keep=np.exp(-(dw/9)**2)
soft=gaussian_filter(B,15)*(vil*(1-keep))+B*(1-vil*(1-keep))
soft=soft*(1-fw*(1-keep))+heal*fw*(1-keep)
det=det*np.clip(np.maximum(1-vil-fw,keep*.9),0,1); det=np.clip(det,-3.1,3.1)
# into the world: 8 m grid, 2 m detail
g8=np.arange(-512,513,8); gx8,gz8=np.meshgrid(g8,g8); f8=map_coordinates(gaussian_filter(soft,1.5),[gz8-SZ+539.5,gx8-SX+539.5],order=1,mode='nearest')
g2=np.arange(-512,513,2); gx2,gz2=np.meshgrid(g2,g2); d2=map_coordinates(gaussian_filter(det+soft,.8),[gz2-SZ+539.5,gx2-SX+539.5],order=1,mode='nearest')-map_coordinates(f8,[(gz2+512)/8,(gx2+512)/8],order=1)
d2=np.clip(np.round(d2/.03),-127,127).astype('i1')
J=json.load(open(W+'/geo/mid.json')); C=np.zeros((101,101))
for k_,v_ in J.items(): i,j=map(int,k_.split(',')); C[j,i]=v_
b64=lambda a:base64.b64encode(a.tobytes()).decode()
wt=[dict(name=s,pts=[[round(float(a+SX),1),round(float(b_+SZ),1)] for a,b_ in q],h=[round(float(v),2) for v in h]) for (q,h),s in zip(waters,['creek','north','south'])]
for w in wt:
    k_=[i for i,(a,b_) in enumerate(w['pts'])][::2]; k_=sorted(set(k_+[len(w['pts'])-1])); w['pts']=[w['pts'][i] for i in k_]; w['h']=[w['h'][i] for i in k_]
open(OUT,'w').write('''/* The measured ground of Bacuch, metres above the sea. Written by tools/land/lidar.py.
   Source: \\u00daGKK SR, DMR 5.0 laser scan (CC-BY 4.0). fine: 8 m grid; detail: 2 m grid of what the fine one
   misses, in steps of 3 cm; mid: 40 m grid of the mountains round about (centre at mx, mz). */
(() => {
  const raw = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  window.SK.REAL = {
    fine: { step: 8, x0: -512, z0: -512, w: 129, h: 129, data: new Uint16Array(raw('%s')) },
    detail: { step: 2, x0: -512, z0: -512, w: 513, h: 513, data: new Int8Array(raw('%s')) },
    mid: { step: 40, x0: %d, z0: %d, w: 101, h: 101, data: new Uint16Array(raw('%s')) },
    waters: %s,
  };
})();
'''%(b64(np.round((f8-500)*64).astype('<u2')),b64(d2),-2000+SX,-2000+SZ,b64(np.round((C-500)*64).astype('<u2')),json.dumps(wt,separators=(',',':'))))
np.save(W+'/geo/world2.npy',d2*.03+map_coordinates(f8,[(gz2+512)/8,(gx2+512)/8],order=1))
