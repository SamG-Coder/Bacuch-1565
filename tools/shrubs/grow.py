"""The bushes of the valley, each grown the way its kind grows, every leaf on a twig one can follow to the ground.
   hazel: straight rods out of one stool, spreading at the top, leaves in level sprays
   blackthorn: many stiff stems, side shoots at right angles, short and crooked, ragged dark outline
   dog rose: long canes that go up, over and down to the grass; one sees through it
   elder: a few thick bowed stems, old bark low down, big feathered leaves only at the ends
   sallow: rising fans from near the ground, silver
   bramble: low runners arching over each other, no stem at all"""
import numpy as np, zlib
PI=np.pi
norm=lambda a:np.asarray(a,float)/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
Up=np.array([0,1.,0])
def o(d,**k): return {**d,**k}
BASE=dict(kind='hero',base=.0,per=4,leafy=1.,trunk=.02,up=.3,droop=.1,spray=.4)
# stems how many, foot how far apart they leave the ground, lean from the upright (least, most), arch how they bow over, crook, zig zag from joint to joint,
# bare share of the stem without leaves, side length of the side shoots, gap between them, flat how level the sprays lie, whip share of long bare tips, young straight rods among the old
HAZ=o(BASE,sp='hazel',stems=11,foot=.22,lean=(.08,.62),arch=.50,crook=.10,zig=0,bare=.22,side=1.15,gap=.24,out=(.75,1.25),flat=.8,young=5,tw=.17,thick=1.,uneven=.45)
THO=o(BASE,sp='thorn',stems=15,foot=.62,lean=(.0,.75),arch=-.15,crook=.22,zig=.34,bare=.16,side=.62,gap=.115,out=(1.05,1.55),flat=.1,young=5,tw=.10,thick=.9,uneven=.6,leafy=.95,per=4)
ROS=o(BASE,sp='rowan',stems=17,foot=.25,lean=(.15,.75),arch=1.75,crook=.08,zig=.05,bare=.06,side=.40,gap=.13,out=(.8,1.3),flat=.2,young=3,tw=.11,thick=.6,uneven=.5,leafy=.62,per=3)
ELD=o(BASE,sp='ash',stems=7,foot=.30,lean=(.10,.85),arch=.75,crook=.16,zig=.08,bare=.34,side=1.05,gap=.20,out=(.7,1.1),flat=.4,young=4,tw=.26,thick=1.5,uneven=.5,leafy=.82,per=3)
SAL=o(BASE,sp='willow',stems=12,foot=.35,lean=(.05,.85),arch=.10,crook=.12,zig=.04,bare=.18,side=1.0,gap=.19,out=(.45,.85),flat=.1,young=6,tw=.15,thick=1.,uneven=.5,leafy=.9,per=4)
BRA=o(BASE,sp='rowan',stems=26,foot=1.5,lean=(.45,1.15),arch=1.9,crook=.12,zig=.06,bare=.05,side=.26,gap=.14,out=(.9,1.4),flat=.5,young=0,tw=.12,thick=.45,uneven=.5,leafy=.74,per=3)
# a fruit tree of a cottage garden: a short bent stem, at breast height four or five crooked limbs that part wide, the middle open; no two the same
APP=o(BASE,sp='apple',stems=6,foot=.10,lean=(.25,1.12),arch=.30,crook=.20,zig=.12,bare=.20,side=1.15,gap=.19,out=(.7,1.2),flat=.4,young=3,tw=.13,thick=2.1,uneven=.5,leafy=.95,per=4,dead=2,rad=.11)
T={
 'apple_a':o(APP,H=5.0,stem=1.35,n=900,tilt=.25),'apple_b':o(APP,H=4.3,stem=1.0,stems=5,n=780,tilt=.45,lean=(.35,1.2)),'apple_c':o(APP,H=6.0,stem=1.6,stems=7,n=1000,lean=(.1,.85),tilt=.2),'apple_d':o(APP,H=3.4,stem=.85,stems=5,n=420,side=.8,rad=.06,tilt=.35),
 'hazel_a':o(HAZ,H=4.9,n=620),'hazel_c':o(HAZ,H=6.1,stems=9,lean=(.02,.50),side=1.35,bare=.40,n=640,tilt=.22),'hazel_b':o(HAZ,H=3.3,stems=10,bare=.16,side=.85,lean=(.10,.80),n=470),
 'hazel_d':o(HAZ,H=2.2,stems=8,bare=.08,side=.55,gap=.2,young=4,lean=(.1,.9),n=250,tilt=.3),'hazel_e':o(HAZ,H=1.25,stems=6,bare=.0,side=.34,gap=.16,young=3,n=110,leafy=.85),
 'thorn_a':o(THO,H=2.9,n=760),'thorn_c':o(THO,H=3.9,stems=11,foot=.5,bare=.34,side=.85,lean=(.0,.62),n=820,tilt=.3),'thorn_b':o(THO,H=1.75,stems=16,foot=.85,side=.42,bare=.06,n=520),'thorn_d':o(THO,H=.95,stems=12,foot=.55,side=.26,bare=.0,gap=.09,n=240,leafy=.8),
 'rose':o(ROS,H=2.3,n=560),'rose_b':o(ROS,H=1.45,stems=13,arch=1.9,n=330),'rose_c':o(ROS,H=3.1,stems=13,lean=(.05,.6),arch=1.45,side=.5,n=560,tilt=.35),
 'elder':o(ELD,H=4.3,n=420),'elder_b':o(ELD,H=2.7,stems=5,bare=.26,side=.7,n=230,tilt=.4),
 'sallow':o(SAL,H=5.0,n=800),'sallow_b':o(SAL,H=3.1,stems=10,side=.7,bare=.1,n=470,tilt=.25),'sallow_c':o(SAL,H=1.7,stems=9,side=.4,bare=.04,gap=.14,n=230),
 'brake_b':o(BRA,H=1.35,n=620),'brake_c':o(BRA,H=.85,stems=18,foot=1.1,n=360),
 # a brake: blackthorn and its shoots run together over years, tall here, hollow there, dead wood in it
 'brake_a':o(THO,H=3.2,stems=26,foot=2.5,clumps=6,side=.6,bare=.14,n=1250,uneven=.8)}
def grow(name):
    p=dict(T[name]); R=np.random.default_rng(zlib.crc32(name.encode())+p.get('seed',0)); H=p['H']; P=[np.array([0,-.35,0])]; par=[-1]; r=[.02]; at=[];dr=[];up=[]
    def add(q,last,w): P.append(np.array(q,float)); par.append(last); r.append(float(w)); return len(P)-1
    def leaf(q,d,u): at.append(np.array(q)); dr.append(norm(d)); up.append(u)
    flat=p['flat']; tw=p['tw']; lowest=.10
    def lay(d):          # how a spray lies: level where a kind holds its leaves level, any way round where it does not
        return norm(Up*(.4+flat)+R.normal(size=3)*(.62-.42*flat))
    def shoot(last,d,l,w,lev):
        """a side shoot: wanders, bears leaves to both sides and, if it is long, shoots of its own"""
        q=P[last].copy(); s=min(.22,max(.07,l/6)); k=max(2,int(round(l/s))); sg=1 if R.random()<.5 else -1; since=R.random()*tw
        for i in range(1,k+1):
            u=i/k; sd=norm(np.cross(d,Up)+1e-6); d=norm(d+sd*(sg*p['zig']*.9+R.normal()*p['crook']*1.2)+Up*(R.normal()*p['crook']*.7+(.06 if p['arch']<1 else -.07))); sg=-sg if p['zig']>.1 else sg
            q=q+d*l/k; q[1]=max(q[1],lowest); last=add(q,last,max(.0016,w*(1-u)**.8)); since+=l/k
            if lev==1 and l>.55 and .12<u<.9 and R.random()<min(.95,l/k/(p['gap']*1.15)):
                g=1 if R.random()<.5 else -1; a=p['out'][0]+(p['out'][1]-p['out'][0])*R.random(); shoot(last,norm(d*np.cos(a)+sd*g*np.sin(a)+Up*R.normal()*.32*(1.2-flat)),l*(.30+.34*R.random())*(1.1-.6*u),w*.5,2)
            while since>tw and l*u>.05: since-=tw*(.75+.5*R.random()); g=1 if R.random()<.5 else -1; leaf(q-d*R.random()*l/k,d*.75+sd*g*.8+Up*R.normal()*.25,lay(d))
        leaf(q-d*.06,d,lay(d))
    fork=0; base_y=0.
    if p.get('stem'):        # a real stem first; what would come out of the ground comes out of its head
        P[0]=np.array([0,-.3,0]); r[0]=p['rad']*1.25; la=R.random()*6.283; q=np.zeros(3); last=0; k=max(6,int(p['stem']/.16))
        for i in range(0,k+1): u=i/k; q=np.array([np.cos(la)*.16*u*u+np.sin(u*4)*.05,p['stem']*u,np.sin(la)*.16*u*u+np.cos(u*3.3)*.04-.04]); last=add(q,last,p['rad']*(1.15-.3*u+.25*np.exp(-u*9)+.12*np.exp(-((u-1)/.12)**2)))
        fork=last; base_y=p['stem']
    # where the light was: more and longer stems on that side, a gap or two where one died
    sun=R.random()*6.283; tilt=p.get('tilt',.12); gaps=[R.random()*6.283 for _ in range(1+(R.random()<.5))]
    centres=[(P[fork]*1. if fork else np.zeros(3),1.)]
    if p.get('clumps'):
        for _ in range(p['clumps']-1): a=R.random()*6.283; q=p['foot']*(.35+.75*R.random()); centres.append((np.array([np.cos(a)*q*1.25,0,np.sin(a)*q*.7]),.38+.62*R.random()))
    n=p['stems']; young=p['young']; made=0; tries=0
    while made<n+young and tries<400:
        tries+=1; rod=made>=n; c,ck=centres[made%len(centres)]; a=made*2.399+R.normal()*.55; near=min(abs(np.angle(np.exp(1j*(a-g)))) for g in gaps)
        if near<.38 and R.random()<.8 and not rod: a+=.8+R.random()
        side=1+tilt*np.cos(a-sun); u_=((made%n)+.5)/n; tall=(1-p['uneven']*R.random()**.8)*(1 if made else 1.04)*ck*side
        lean=p['lean'][0]+(p['lean'][1]-p['lean'][0])*(u_**.75)*(.6+.7*R.random()); lean=lean*(.45 if rod else 1); arch=p['arch']*(.55+.8*R.random())*(.25 if rod else 1)
        spread=(p['foot'] if not p.get('clumps') else .55)*(.15+.85*R.random()**.7)*(.5+lean); out=np.array([np.cos(a),0,np.sin(a)]); foot=c+out*spread; foot[1]=-.04 if not fork else base_y+.03
        # how long it must be to reach its height once it has bowed
        L=(H-base_y)*tall*(.55+.35*R.random() if rod else 1)/max(.45,np.cos(min(1.2,lean+arch*.30))); L*=.85 if arch>1 else 1; w0=(.0035+.0052*L*p['thick'])*(.55 if rod else 1)*(1.3-.5*u_)
        e=PI/2-lean; st=.16 if L>1.5 else .10; k=max(4,int(L/st)); last=add(foot,fork,w0*1.1); q=foot.copy(); ph=R.random(2)*6; az=a; sg=1; due=p['bare']*L*(.6+.7*R.random())*(.5 if rod else 1); gone=0; whip=R.random()<.3
        for i in range(1,k+1):
            u=i/k; e2=e-arch*u**1.5*1.15; az+=R.normal()*p['crook']*.5+.05*np.sin(u*6+ph[0]); sg=-sg; d=np.array([np.cos(az)*np.cos(e2),np.sin(e2),np.sin(az)*np.cos(e2)]); sd=norm(np.cross(d,Up)+1e-6)
            d=norm(d+sd*(sg*p['zig']*.6+R.normal()*p['crook']*.6)+Up*R.normal()*p['crook']*.4); q=q+d*L/k; gone+=L/k
            if q[1]<lowest and u>.4: q[1]=lowest; break
            q[1]=max(q[1],(-.04 if i<2 else .05) if not fork else 1.0); last=add(q,last,max(.0022,w0*(1-u)**.72))
            while due<gone and u<.985:
                due+=p['gap']*(.55+.9*R.random())*(1.7 if rod else 1)
                if R.random()<.10: continue
                # longest at a third of the crown, short towards the tip, so the stem itself ends in a point
                env=np.sin(min(1,(u-p['bare']*.6)/.42+.12)*PI/2)*(1-u)**.62+.10; l=p['side']*env*(.55+.8*R.random())*(.45 if rod else 1)
                ang=p['out'][0]+(p['out'][1]-p['out'][0])*R.random(); rl=R.random()*6.283; up2=norm(np.cross(sd,d)); s_=sd*np.cos(rl)+up2*np.sin(rl); s_=norm(s_+out*.35+Up*(.30 if p['arch']<1 else -.05)); dd=norm(d*np.cos(ang)+s_*np.sin(ang))
                if l<.10: leaf(q,dd,lay(dd))
                else: shoot(last,dd,l,max(.0022,min(w0*(1-u)**.7*.6,.002+.0052*l)),1 if l>.45 else 2)
        tip=norm(P[last]-P[par[last]])
        for z in range(2 if whip else 4): leaf(P[last]-tip*.10*z,tip+R.normal(size=3)*(.15+.35*(z>0)),lay(tip))
        made+=1
    # what died in the middle: grey sticks without a leaf
    for _ in range(p.get('dead',max(2,n//4))):
        a=R.random()*6.283; last=add(np.array([np.cos(a),0,np.sin(a)])*p['foot']*.6*R.random()+np.array([0,-.04,0])+(P[fork] if fork else 0),fork,.006+.0018*H); q=P[last].copy(); d=norm(np.array([np.cos(a)*.5,1,np.sin(a)*.5])); l=(H-base_y)*(.25+.45*R.random()); k=max(3,int(l/.2))
        for i in range(1,k+1): d=norm(d+R.normal(size=3)*.16); q=q+d*l/k; last=add(q,last,(.006+.0018*H)*(1-.8*i/k))
    at,dr,up=map(np.array,(at,dr,up)); at[:,1]=np.maximum(at[:,1],.07); m=len(at); n_=p['n']
    if m>n_: q=np.sort(R.permutation(m)[:n_]); at,dr,up=at[q],dr[q],up[q]
    up=norm(up-dr*(up*dr).sum(1,keepdims=True)); t=dict(p=p,P=np.array(P),par=np.array(par),r=np.array(r),at=at,dir=dr,up=up,size=SIZE[p['sp']]*(.8+.4*R.random(len(at))),var=R.integers(0,16,len(at)),rnd=R.random(len(at))); t['r'][0]=.02 if not fork else p['rad']*1.3
    # the stem a tree would have: here the thickest rod stands for it
    t['all']=m; light(t); return t
SIZE=dict(apple=.28,hazel=.30,thorn=.20,rowan=.24,ash=.30,willow=.28)
def light(t,cell=None):
    """how much open sky each spray sees, and from which side: one number and one arrow, so that the sun may stand anywhere"""
    p=t['p']; mid=t['at']+t['dir']*t['size'][:,None]*.5; cell=cell or max(.18,p['H']/46); lo=mid.min(0)-cell*2; hi=mid.max(0)+cell*2; dim=np.ceil((hi-lo)/cell).astype(int)+1
    g=np.zeros(dim); area=.55*t['size']**2*1.25*(1+1.5*np.clip((7-p['H'])/4,0,1)*(p['sp']!='spruce'))   # leaf in one spray, one side, m2
    f=(mid-lo)/cell; i0=np.floor(f-.5).astype(int); fr=f-.5-i0
    for a in range(8):
        o_=np.array([a&1,a>>1&1,a>>2&1]); w=np.prod(np.where(o_,fr,1-fr),1); np.add.at(g,tuple((i0+o_).T),w*area)
    g/=cell**3   # m2 of leaf in a m3
    ND=40; k=np.arange(ND)+.5; y=1-k/ND*1.25; a=k*2.399963; s=np.sqrt(np.maximum(0,1-y*y)); D=np.stack([np.cos(a)*s,y,np.sin(a)*s],1); st=cell*.8; m=int(np.linalg.norm(hi-lo)/st); w=np.maximum(D[:,1]+.35,0)
    def sky(X):
        V=np.zeros((len(X),ND))
        for j,d in enumerate(D):
            od=np.zeros(len(X))
            for q in range(m):
                x=(X+d*(st*(q+.9))-lo)/cell; ix=np.floor(x).astype(int); ok=((ix>=0)&(ix<dim)).all(1)
                if q>3 and not ok.any(): break
                od[ok]+=g[tuple(ix[ok].T)]*st
            V[:,j]=np.exp(-.5*od)
        c=V.mean(1); return (V*w).sum(1)/w.sum(),c,(V-c[:,None])@D*3/ND,V      # V(d) ~ c + b.d
    t['sky']=sky; t['ao'],c,b,V=sky(mid)
    t['mean']=c; t['arrow']=b; t['V']=V;t['D']=D

