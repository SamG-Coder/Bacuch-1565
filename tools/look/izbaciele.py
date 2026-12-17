"""izbaciele.py pictures... : a room against the owner's table of 16 December (docs/grafika/11). In CIELAB: middle, p95, p10 of L*, share under 10, colour of what is lit (L* > 12), the brightest of 32 x 18 fields against the middle.
izbaciele.py --zlozky DIR NAME : mean L*, C, hue of timber and floor in the proofs NAME.30 (albedo) .31 (direct) .32 (thrown back) .33 (AO) and the picture, by the mask NAME.34"""
import sys, numpy as np
from PIL import Image
M=np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]]); W=np.array([.9505,1,1.089])
def lab(a):
    a=np.asarray(a,float)/255; a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); x=a@M/W; f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return 116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])
def cista(p):      # pictures of KCD2 carry the compass and the bars: those strips are left out
    im=Image.open(p).convert('RGB'); w,h=im.size
    return im.crop((0,int(h*.07),w,int(h*.90))) if 'kcd' in p else im
def ciele(p):
    im=cista(p); L,A,B=lab(im.resize((756,425),Image.BOX)); s=L>12; s32=lab(im.resize((32,18),Image.BOX))[0]; a,b=A[s].mean(),B[s].mean(); C=np.hypot(A,B)
    return [np.median(L),np.percentile(L,95),np.percentile(L,10),(L<10).mean()*100,C[s].mean(),a,b,np.degrees(np.arctan2(b,a)),s32.max()/max(np.median(L),.1)]
H=['L med','L p95','L p10','<10 %','C osv','a*','b*','odtien','max/med']; G=[(7,12),(18,30),(2,4),(45,65),(16,22),(9,14),(12,18),(48,55),(5,99)]
if __name__=='__main__':
    a=sys.argv[1:]
    if a and a[0]=='--zlozky':
        d,names=a[1],a[2:]
        for n in names:
            m=np.asarray(Image.open(f'{d}/{n}.34.png').convert('RGB').resize((756,425),Image.NEAREST)); wood=(m[...,0]>200)&(m[...,1]<60); fl=(m[...,1]>200)&(m[...,0]<60); print(f'{n}   drevo {wood.mean()*100:.0f} % obrazu, podlaha {fl.mean()*100:.0f} %')
            for s,t in(('.30','albedo'),('.31','priame'),('.32','nepriame'),('.33','AO'),('','vysledok')):
                L,A,B=lab(Image.open(f'{d}/{n}{s}.png').convert('RGB').resize((756,425),Image.BOX)); r=f'  {t:9}'
                for q,k in((wood,'drevo'),(fl,'podlaha')):
                    if q.sum()<50: continue
                    aa,bb=A[q].mean(),B[q].mean(); r+=f'  {k}: L {L[q].mean():5.1f}  C {np.hypot(A,B)[q].mean():5.1f}  h {np.degrees(np.arctan2(bb,aa)):4.0f}'
                print(r)
    else:
        print(f"{'obraz':30}"+''.join(f'{h:>9}' for h in H)); print(f"{'CIEL':30}"+''.join(f'{str(x)+"-"+str(y):>9}' for x,y in G))
        for p in a:
            v=ciele(p); print(f"{'/'.join(p.split('/')[-2:])[:29]:30}"+''.join(f"{x:8.1f}{' ' if lo<=x<=hi else '!'}" for x,(lo,hi) in zip(v,G)))
