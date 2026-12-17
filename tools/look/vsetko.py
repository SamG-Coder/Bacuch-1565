# everything at once: ref photos against renders, per material, per light
import cv2,numpy as np,sys
S=''   # run from the folder with the pictures; references are ref_n1..n3, ref_f1, ref_f2
lin=lambda v:np.where(v<.04045,v/12.92,((v+.055)/1.055)**2.4)
def load(f):
    im=cv2.imread(S+f); return cv2.resize(im,(1280,round(1280*im.shape[0]/im.shape[1])),interpolation=cv2.INTER_AREA)
def m(f):
    im=load(f); lab=cv2.cvtColor(im.astype(np.float32)/255,cv2.COLOR_BGR2LAB); L,a,b=lab[...,0],lab[...,1],lab[...,2]
    C=np.hypot(a,b); H=np.degrees(np.arctan2(b,a))%360; rgb=lin(im[...,::-1]/255.); Y=rgb@np.array([.2126,.7152,.0722])
    sky=(L>78)&(C<16)|((H>200)&(H<300)&(L>45)); ok=~sky
    M={'listy':ok&(H>98)&(H<190)&(C>5),'zem/hneda':ok&((H<82)|(H>340))&(C>7),'sive (kmen,kamen)':ok&(C<=7)&(L>14)}
    o={}
    o['cierne L<5 %']=100*(L<5).mean(); o['tien L<15 %']=100*(L<15).mean(); o['stred 15-45 %']=100*((L>=15)&(L<45)).mean(); o['svetle 45-75 %']=100*((L>=45)&(L<75)).mean(); o['vypal >92 %']=100*(L>92).mean()
    p=np.percentile(L,[5,25,50,75,95]);
    for n,v in zip((5,25,50,75,95),p): o[f'L p{n}']=v
    for k,q in M.items():
        o[k+' plocha %']=100*q.mean()
        if q.sum()<500: continue
        l=L[q]; lo,hi=np.percentile(l,[20,85])
        for n,z in (('tien',q&(L<=lo)),('stred',q&(L>lo)&(L<hi)),('slnko',q&(L>=hi))):
            o[f'{k} {n} L']=L[z].mean(); o[f'{k} {n} C']=C[z].mean(); o[f'{k} {n} odtien']=np.degrees(np.arctan2(b[z].mean(),a[z].mean()))%360
        o[k+' slnko/tien x']=Y[q&(L>=hi)].mean()/max(Y[q&(L<=lo)].mean(),1e-5)
    g=cv2.GaussianBlur(L,(0,0),1.5); o['lokalny kontrast']=np.mean(np.abs(L-g)); o['velky kontrast']=np.std(cv2.GaussianBlur(L,(0,0),25))
    return o
refs=[m(f'ref_{i}.png') for i in ('n1','n2','n3','f1','f2')]; ims=sys.argv[1:]; R=[m(f) for f in ims]
print('%-30s %7s %15s | '%('','FOTKY','(rozsah)')+' '.join('%10s'%f.split('/')[-1][:10] for f in ims))
for k in refs[0]:
    v=[r[k] for r in refs if k in r]; print('%-30s %7.1f (%5.1f-%5.1f) | '%(k,np.mean(v),min(v),max(v))+' '.join(('%9.1f%s'%(r[k],' ' if min(v)-.12*abs(min(v))<=r[k]<=max(v)+.12*abs(max(v)) else '*')) if k in r else '         -' for r in R))
