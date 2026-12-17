V=""; for h in 6.2 8 10 12 15.23 16.6 17.4 18; do V="$V a$h=-207,g2.6,-398,-20,g60,-270,40,$h b$h=-207,g2.6,-398,-300,g60,-300,40,$h"; done
DPR=1 python3 $K/viac.py dev-t.html $1 $(echo $V) | tail -1
python3 - $1 <<'P'
import sys
from PIL import Image,ImageDraw
H=['6.2','8','10','12','15.23','16.6','17.4','18']; o=Image.new('RGB',(2000,4*420))
for i,h in enumerate(H):
    a=Image.open(f'{sys.argv[1]}/a{h}-v0.png').convert('RGB').resize((1000,520),Image.LANCZOS).crop((0,90,1000,505)); o.paste(a,((i%2)*1002,(i//2)*420)); ImageDraw.Draw(o).text(((i%2)*1002+5,(i//2)*420+4),h,fill=(255,255,0))
o.save(sys.argv[1]+'/../G.jpg',quality=92)
P
