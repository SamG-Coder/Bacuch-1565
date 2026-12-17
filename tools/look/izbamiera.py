"""izbamiera.py pictures... : how much of a room picture is one brown, how much next to black, and how light it is by the window, by the fire and in the corners (CIELAB)"""
import sys, numpy as np
from PIL import Image
def lab(p):
    a=np.asarray(Image.open(p).convert('RGB').resize((756,425),Image.BOX),float)/255; a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    x=a@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1,1.089]); f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116)
    return 116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])
if __name__=='__main__':
    print(f"{'picture':34}{'brown%':>7}{'rich b%':>8}{'L<8 %':>7}{'L mid':>8}{'L 5%':>6}{'L 95%':>7}{'C mid':>8}  hues 0-40/40-70/70-110/110-250/250-360 (% of area with C>4)")
    for p in sys.argv[1:]:
        L,A,B=lab(p); C=np.hypot(A,B); h=np.degrees(np.arctan2(B,A))%360; br=(h>=46)&(h<=67)
        q=[((h>=a)&(h<b)&(C>4)).mean()*100 for a,b in((0,40),(40,70),(70,110),(110,250),(250,360))]
        print(f"{p.split('/')[-2][:14]+'/'+p.split('/')[-1][:18]:34}{br.mean()*100:7.0f}{(br&(C>12)).mean()*100:8.0f}{(L<8).mean()*100:7.0f}{np.median(L):8.1f}{np.percentile(L,5):6.1f}{np.percentile(L,95):7.1f}{np.median(C):8.1f}  "+' / '.join('%.0f'%v for v in q))
