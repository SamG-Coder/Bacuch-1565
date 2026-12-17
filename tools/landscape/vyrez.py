"""vyrez.py OUT.png x,y,w,h cols files... : the same cut of every picture at 1:1, named"""
import sys; from PIL import Image,ImageDraw
out,box,cols=sys.argv[1],[int(v) for v in sys.argv[2].split(',')],int(sys.argv[3]); fs=sys.argv[4:]; x,y,w,h=box; rows=-(-len(fs)//cols); o=Image.new('RGB',(cols*w+(cols-1)*8,rows*h+(rows-1)*8))
for i,f in enumerate(fs):
    c=Image.open(f).convert('RGB').crop((x,y,x+w,y+h)); ImageDraw.Draw(c).text((8,6),f.split('/')[-1],fill=(255,255,0)); o.paste(c,((i%cols)*(w+8),(i//cols)*(h+8)))
o.save(out)
