"""The two leaves made ready: the text inside the painted border taken away, bare parchment left"""
import os,cv2,numpy as np
D=os.environ.get('WORK', os.path.join(__import__('tempfile').gettempdir(), 'bacuch')) + '/'
rng=np.random.default_rng(7)
# inner rectangle inside the red line (full pixels), and a quiet piece of margin for the grain
IN={'a':((430,262),(2262,262),(2270,2522),(434,2518)),'b':((588,266),(2382,266),(2382,2502),(586,2502))}
mar=cv2.imread(D+'maluba/2006.15.b.jpg')[3110:3330,300:2500].astype(np.float32); grain=mar-cv2.GaussianBlur(mar,(0,0),14); grain=np.clip(grain,-16,16)
def field(h,w,s=200):
    out=np.zeros((h,w,3),np.float32); wt=np.zeros((h,w,1),np.float32)+1e-6; win=np.hanning(s+2)[1:-1]; W=np.sqrt(np.outer(win,win))[...,None].astype(np.float32)
    for y in range(-s//2,h,s//2):
        for x in range(-s//2,w,s//2):
            a=rng.integers(0,grain.shape[0]-s); b=rng.integers(0,grain.shape[1]-s); p=grain[a:a+s,b:b+s]
            if rng.random()<.5:p=p[:,::-1]
            if rng.random()<.5:p=p[::-1]
            y0,x0=max(y,0),max(x,0); y1,x1=min(y+s,h),min(x+s,w)
            if y1<=y0 or x1<=x0: continue
            q=W[y0-y:y1-y,x0-x:x1-x]; out[y0:y1,x0:x1]+=p[y0-y:y1-y,x0-x:x1-x]*q; wt[y0:y1,x0:x1]+=q*q
    return out/np.sqrt(wt)
for n in 'ab':
    im=cv2.imread(D+f'maluba/2006.15.{n}.jpg').astype(np.float32); H,W=im.shape[:2]
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(IN[n])],255)
    lum=im.mean(2); sat=im.max(2)-im.min(2); ok=((lum>185)&(sat<34)&(m>0)).astype(np.uint8); ok=cv2.erode(ok,np.ones((9,9),np.uint8)).astype(np.float32)
    num=cv2.GaussianBlur(im*ok[...,None],(0,0),90); den=cv2.GaussianBlur(ok,(0,0),90)[...,None]; tone=num/np.maximum(den,1e-4); mean=(im*ok[...,None]).sum((0,1))/ok.sum(); tone=mean+(tone-mean)*np.clip(den*12,0,1)*.9
    tone=tone*np.array([.93,1.0,1.035],np.float32)*1.02      # a breath warmer: the museum light is cool
    paper=tone+field(H,W)*1.1
    soft=cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),2.2)[...,None]
    out=im*(1-soft)+paper*soft
    # the leaf out of the museum's grey
    g=(np.abs(im-np.array([199,197,196])).max(2)); 
    back=((sat<9)&(lum>165)&(lum<215)).astype(np.uint8); back=cv2.morphologyEx(back,cv2.MORPH_OPEN,np.ones((15,15),np.uint8)); flood=np.zeros((H,W),np.uint8)
    k,lab,st,_=cv2.connectedComponentsWithStats(back); edge=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}; flood=np.isin(lab,list(edge)).astype(np.uint8); leaf=cv2.morphologyEx(1-flood,cv2.MORPH_OPEN,np.ones((25,25),np.uint8)); n2,l2,s2,_=cv2.connectedComponentsWithStats(leaf); leaf=(l2==1+np.argmax(s2[1:,4])).astype(np.uint8); c,_=cv2.findContours(leaf,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); leaf[:]=0; cv2.drawContours(leaf,[max(c,key=cv2.contourArea)],-1,1,-1); leaf=(cv2.GaussianBlur(leaf.astype(np.float32),(0,0),7)>.5).astype(np.uint8); leaf=cv2.erode(leaf,np.ones((9,9),np.uint8));
    # on the painted side the cut runs so close that the grey shows through: there a plain straight cut, as the knife made it
    rows=np.arange(H); good=leaf[60:3300].any(1); e=np.array([(np.flatnonzero(r)[-1] if n=='a' else np.flatnonzero(r)[0]) if r.any() else np.nan for r in leaf[60:3300]]); ys=np.arange(60,3300); mid=np.nanmedian(e); keep=np.abs(e-np.nanpercentile(e,20 if n=='a' else 80))<14; c=np.polyfit(ys[keep],e[keep],1); cut=np.polyval(c,rows)+3*np.sin(rows/410); X=np.arange(W)[None]
    leaf=np.where((X>cut[:,None]-3) if n=='a' else (X<cut[:,None]+3),0,leaf).astype(np.uint8)
    cool=np.clip((lum-120)/60,0,1)*np.clip((40-sat)/16,0,1); cool=cv2.GaussianBlur(cool.astype(np.float32),(0,0),3)[...,None]*(1-soft); rect=np.zeros((H,W),np.float32); cv2.fillPoly(rect,[np.array({'a':((214,40),(2760,40),(2766,3092),(214,3092)),'b':((100,40),(2600,40),(2604,3060),(100,3060))}[n])],1); cool*=1-cv2.GaussianBlur(rect,(0,0),3)[...,None]; out=out*(1-cool)+out*np.clip(mean*np.array([.93,1.0,1.035])*.985/((im*(cool>.6)).sum((0,1))/(cool>.6).sum()),.8,1.15).astype(np.float32)*cool
    al=cv2.GaussianBlur(leaf.astype(np.float32),(0,0),1.6)*255
    full=np.dstack([np.clip(out,0,255),al]).astype(np.uint8); full=cv2.resize(full,None,fx=.62,fy=.62,interpolation=cv2.INTER_AREA); cv2.imwrite(D+f'cisty-{n}.png',full); print(n,full.shape,al.mean())

# gold leaf and the two colours of the initials, taken from the same leaves
def quilt(src,h,w,s,k=1.0):
    low=cv2.GaussianBlur(src,(0,0),s/5); g=src-low; mean=np.median(src.reshape(-1,3),0); out=np.zeros((h,w,3),np.float32); wt=np.zeros((h,w,1),np.float32)+1e-6; win=np.hanning(s+2)[1:-1]; Q=np.sqrt(np.outer(win,win))[...,None].astype(np.float32); st=s//3
    for y in range(-s,h,st):
        for x in range(-s,w,st):
            a=rng.integers(0,src.shape[0]-s+1); b=rng.integers(0,src.shape[1]-s+1); p=(g+(low-mean)*.5)[a:a+s,b:b+s]; p=p[:,::-1] if rng.random()<.5 else p
            y0,x0=max(y,0),max(x,0); y1,x1=min(y+s,h),min(x+s,w)
            if y1<=y0 or x1<=x0: continue
            q=Q[y0-y:y1-y,x0-x:x1-x]; out[y0:y1,x0:x1]+=p[y0-y:y1-y,x0-x:x1-x]*q; wt[y0:y1,x0:x1]+=q*q
    return mean+out/np.sqrt(wt)*k
A=cv2.imread(D+'maluba/2006.15.a.jpg'); B=cv2.imread(D+'maluba/2006.15.b.jpg')
gold=quilt(B[2560:2640,900:1040].astype(np.float32) if False else A[800:950,236:330].astype(np.float32),256,512,80)
cv2.imwrite(D+'zlato.png',np.clip(gold,0,255).astype(np.uint8))
def pigment(im,box,blue):
    x0,y0,x1,y1=box; c=im[y0:y1,x0:x1]; hsv=cv2.cvtColor(c,cv2.COLOR_BGR2HSV); h=hsv[...,0].astype(int)
    bad=((h<95)|(h>125)) if blue else ((h>8)&(h<165)); bad=cv2.dilate((bad|(hsv[...,1]<60)).astype(np.uint8),np.ones((5,5),np.uint8)); return cv2.inpaint(c,bad,5,cv2.INPAINT_TELEA).astype(np.float32),bad
red,rb=pigment(A,(500,1660,820,1915),False); blu,bb=pigment(B,(632,382,906,636),True)
def ragged(h,w,a=.9,pad=4):
    n=lambda L:cv2.GaussianBlur(rng.normal(size=(1,L)).astype(np.float32),(0,0),2.2)[0]*a*1.9
    y=np.arange(h)[:,None]; x=np.arange(w)[None]; t,b,l,r=n(w),n(w),n(h),n(h)
    d=np.minimum(np.minimum(y-pad-t[None],h-1-pad-b[None]-y),np.minimum(x-pad-l[:,None],w-1-pad-r[:,None]-x)); return np.clip(d+.5,0,1),d
# the pen-work in gold, lifted from the great D of the first leaf, laid along both ends of the marked line
p=A[1672:1900,600:762].astype(np.float32); hsv=cv2.cvtColor(p.astype(np.uint8),cv2.COLOR_BGR2HSV); f=cv2.GaussianBlur(((hsv[...,0]>9)&(hsv[...,0]<40)&(hsv[...,2]>120)).astype(np.float32),(0,0),.8)
cv2.imwrite(D+'kresba.png',np.clip(np.hstack([p,np.dstack([f*255]*3)]),0,255))
def panel(src,h,w,name,flower=False):
    t=quilt(src,h,w,110,1.0)*np.array([.66,.62,.80],np.float32) if src is red else quilt(src,h,w,110,1.0)*.86; al,d=ragged(h,w); t*=(1-.22*np.exp(-np.clip(d,0,99)/3))[...,None]
    g=quilt(A[800:950,236:330].astype(np.float32),h,w,60); line=np.exp(-((d-9)/1.5)**2)*np.clip(.75+.5*cv2.GaussianBlur(rng.normal(size=(h,w)).astype(np.float32),(0,0),3)*3,.35,1); t=t*(1-line[...,None])+g*line[...,None]
    if flower:
        q=cv2.resize(cv2.rotate(f[:,:122],cv2.ROTATE_90_CLOCKWISE),None,fx=.66,fy=.66,interpolation=cv2.INTER_AREA); a,b=q.shape; y0=(h-a)//2; z=np.zeros((h,w),np.float32); q[:,:26]*=np.linspace(0,1,26)[None]**1.5; n3,l3,s3,_=cv2.connectedComponentsWithStats((q>.35).astype(np.uint8)); q*=np.isin(cv2.dilate(l3.astype(np.uint8),np.ones((3,3),np.uint8)),[i for i in range(1,n3) if s3[i,4]>40]); z[y0:y0+a,w-b-20:w-20]=q; t=t*(1-z[...,None])+g*z[...,None]
    return t,al,g
t,al,g=panel(red,112,940,'pas',True); cv2.imwrite(D+'pas-kvet.png',np.dstack([np.clip(t,0,255),al*255]).astype(np.uint8)); t,al,g=panel(red,96,940,'pas'); cv2.imwrite(D+'pas.png',np.dstack([np.clip(t,0,255),al*255]))
for n,src in (('cervena',red),('modra',blu)):
    t,al,g=panel(src,180,180,n); cv2.imwrite(D+n+'.png',np.dstack([np.clip(t,0,255),al*255]))
