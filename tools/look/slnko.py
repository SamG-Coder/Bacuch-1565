# python3 slnko.py PIC...   the owner's own measures of 15 December: floor = lower 45 %: median, 98/99th, 99th/median; colour of its brightest 2 %; crowns = green points of the upper 40 %: median, 90th
import sys,os
import numpy as np
from PIL import Image
def st(p):
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); h,w=a.shape[:2]; L=a@[.2126,.7152,.0722]
    f=L[int(h*.55):]; F=a[int(h*.55):]; m=np.median(f); q=np.percentile(f,[10,98,99]); sun=F[f>=np.percentile(f,98)].mean(0)
    u=a[:int(h*.4)]; lu=L[:int(h*.4)]; g=(u[...,1]>u[...,0]*1.02)&(u[...,1]>u[...,2]*1.05); c=lu[g]; cp=np.percentile(c,[50,90,98]) if g.sum()>500 else [0,0,0]
    return m,q,sun,cp,g.mean()
if __name__=='__main__':
    print('%-26s %5s %5s %5s %5s %5s  %-15s %s'%('','p10','med','p98','p99','ratio','sun rgb','crown 50 90 98'))
    for p in sys.argv[1:]:
        m,q,s,c,g=st(p); print('%-26s %5d %5d %5d %5d %5.1f  %-15s %3d %3d %3d  green %.2f'%(os.path.basename(p)[:26],q[0],m,q[1],q[2],q[2]/m,' '.join('%d'%v for v in s),*c,g))
