"""Colours of named patches of a picture, in light (80th percentile) and in shade (20th).
   measure.py picture name:x0,y0,x1,y1 ...   (fractions of the picture)"""
import sys; import numpy as np; from PIL import Image
i=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float); H,W=i.shape[:2]
for a in sys.argv[2:]:
    n,b=a.split(':'); x0,y0,x1,y1=[float(v) for v in b.split(',')]; p=i[int(y0*H):int(y1*H),int(x0*W):int(x1*W)].reshape(-1,3); L=p@[.2126,.7152,.0722]; o=np.argsort(L); k=len(o)//10
    f=lambda q:'%3d %3d %3d'%tuple(p[o[max(0,int(q*len(o))-k//2):int(q*len(o))+k//2+1]].mean(0))
    print('%-14s mean %s | shade %s | light %s | L sd %.0f'%(n,'%3d %3d %3d'%tuple(p.mean(0)),f(.15),f(.85),L.std()))
