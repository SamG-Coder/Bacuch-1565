"""list.py OUT.jpg cols width files... : a sheet with names"""
import sys
from PIL import Image, ImageDraw
out,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); F=sys.argv[4:]; I=[]
for f in F:
    i=Image.open(f).convert('RGB'); i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS); ImageDraw.Draw(i).text((8,6),f.split('/')[-1],fill=(255,255,0)); I.append(i)
h=max(i.height for i in I); R=-(-len(I)//c); S=Image.new('RGB',(c*w,R*h)); [S.paste(i,((n%c)*w,(n//c)*h)) for n,i in enumerate(I)]; S.save(out,quality=88)
