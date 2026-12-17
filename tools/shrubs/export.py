"""trees -> what the game reads (28 bytes a corner). Two levels: every twig a card; whole boughs with twigs round the rim"""
import sys,json,os,numpy as np
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0,'.'); import grow; from grow import norm,smooth
from scipy.cluster.vq import kmeans2
SPEC=['oak','linden','beech','birch','spruce','pine','willow','alder','apple','hazel','maple','ash','rowan','thorn']
BARK={'spruce':'bark_spruce','pine':'bark_spruce','birch':'bark_birch','beech':'plaster_white','hazel':'plaster_white','rowan':'plaster_white'}
SHOOT={'spruce':.46,'oak':.50,'linden':.46,'beech':.44,'birch':.40,'willow':.44,'alder':.44,'apple':.40,'hazel':.48,'maple':.54,'ash':.54,'rowan':.44,'thorn':.32}
OUT=os.environ.get('RAW','/tmp'); S1,S2,STEM=.74,1.45,1.7
def rdp(P,r,tol):
    keep=np.zeros(len(P),bool); keep[[0,-1]]=True; st=[(0,len(P)-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        d=P[b]-P[a]; L=max(d@d,1e-9); t=np.clip((P[a+1:b]-P[a])@d/L,0,1); e=np.linalg.norm(P[a+1:b]-P[a]-t[:,None]*d,axis=1); k=int(e.argmax())
        if e[k]>tol(r[a+1+k]): k+=a+1; keep[k]=True; st+=[(a,k),(k,b)]
    return np.where(keep)[0]
def make(name):
    t=grow.grow(name); p=t['p']; sp=p['sp']; si=SPEC.index(sp); P,par,r=t['P'],t['par'],t['r']; H=float(max(P[:,1].max(),(t['at'][:,1]+.3).max() if len(t['at']) else 0)); rng=np.random.default_rng(len(name)*7+3); n=len(P)
    bark=BARK.get(sp,'bark_oak'); birch=sp=='birch'
    C=np.median(t['at'],0) if len(t['at']) else np.array([0,H/2,0]); ext=np.hypot(t['at'][:,0]-C[0],t['at'][:,2]-C[2]).max()+.35 if len(t['at']) else np.hypot(P[:,0],P[:,2]).max()+.1
    most=max(np.abs(P).max(),np.abs(t['at']).max() if len(t['at']) else 0)+1.8; scale=most/32767
    info=dict(hero=p['kind']=='hero',name=name,species=si,height=H,radius=float(ext),crown=[float(v) for v in C],crownY=[float(H*p['base']),H],trunk=float(r[0]),bark=bark,barkTint=[.5,.5,.5],scale=scale,levels=[])
    swayof=lambda X:np.clip((np.maximum(X[:,1],0)/H)**1.5*.55+np.hypot(X[:,0]-P[0,0],X[:,2]-P[0,2])/max(ext,1)*.35*(X[:,1]>.2),0,1)
    kids=[[] for _ in range(n)]
    for i in range(1,n): kids[par[i]].append(i)
    chains=[];st=[(0,-1)]
    while st:
        s,pa=st.pop(); ch=([pa] if pa>=0 else [])+[s]
        while kids[ch[-1]]:
            k=sorted(kids[ch[-1]],key=lambda q:-r[q]); st+=[(q,ch[-1]) for q in k[1:]]; ch.append(k[0])
        if len(ch)>1: chains.append((pa,np.array(ch)))
    ao_w=np.full(n,.75)
    if len(t['at']): big=np.where(r>.02)[0]; ao_w[big]=np.maximum(.3,t['sky'](P[big]+[0,.25,0])[0])
    chains.sort(key=lambda c:(c[0]>=0,-(r[c[1][1]] if c[0]>=0 else 9)))
    for lod in(0,1):
        V=[];N=[];U=[];K=[];A=[];W=[];B=[];I=[];steps=[];nv=0; foot=t.get('roots'); rootat=t.get('rootat',10**9); hero=p['kind']=='hero'
        least=(.0065 if sp not in('spruce',) else .006) if not lod else .02
        if hero and H>9 and not lod: least=.0085
        if p.get('dead'): least=0
        least=.0036 if not lod else .0085      # a bush is all twigs: without them its leaves hang in the air
        for pa,ch in chains:
            rr=r[ch].copy(); trunk=pa<0
            if not trunk: rr[0]=min(rr[0],rr[1]*(1.45 if hero and rr[1]>.03 else 1.2))
            if rr.max()<least: continue
            if not trunk:
                q=np.where(rr>=least*.75)[0][-1]+1; q=min(len(ch),max(2,q+1)); ch=ch[:q]; rr=rr[:q]
            k=rdp(P[ch],rr,(lambda w:.22*w+(.014 if hero else .006)) if not lod else (lambda w:.5*w+.03)); 
            if trunk and not lod: # a foot needs its rings
                y=P[ch][:,1]; k=np.unique(np.concatenate([k,np.where(y<.09*H)[0]]))
            root=ch[-1]>=rootat and not trunk; Q=P[ch][k]; w=rr[k]; aw=ao_w[ch][k]
            if trunk and Q[0,1]<.05 and not p.get('tip'):
                extra=([.12,.3,.6] if not lod else [.4]) if not foot else [.07,.16,.28,.45,.7,1.05,1.5] if not lod else [.12,.3,.7]
                if not lod: extra+=[y_+g*w_ for y_,a_,w_ in t.get('collars',[]) if w_>.045 and y_<H*.6 for g in(-2.,0,2.)]
                Y=sorted(set(Q[:,1].tolist()+extra)); q2=np.stack([np.interp(Y,Q[:,1],Q[:,a]) for a in range(3)],1); w=np.interp(Y,Q[:,1],w); aw=np.interp(Y,Q[:,1],aw); Q=q2; Q[0,1]=-.35
            R0=w.max()
            if trunk and foot: sides=(24 if R0>.2 else 14) if not lod else (12 if R0>.2 else 8)
            else: sides=(16 if R0>.2 else 12) if trunk and not lod else 7 if trunk else (3 if R0<.016 else 4 if R0<.035 else 5 if R0<.07 else 7 if R0<.13 else 9) if not lod else (3 if R0<.06 else 5)
            T=norm(np.gradient(Q,axis=0)); ref=norm(np.cross(T[0],[.31,.12,1.])); circ=2*np.pi*max(R0,.01); loops=max(1,round(circ/1.2)); vs=1/(1.2*min(1,max(.22,circ/1.2/loops))); dist=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]); ph=rng.random()*7
            a=np.arange(sides+1)/sides*2*np.pi; o=nv
            for i,(q,d,w_) in enumerate(zip(Q,T,w)):
                ref=norm(ref-d*(ref@d)); u=np.cross(d,ref); nn=ref*np.cos(a)[:,None]+u*np.sin(a)[:,None]; f=np.ones(sides+1)
                if trunk and foot:
                    # every root runs up the stem as a buttress, and where a limb leaves there is a swelling
                    az=np.arctan2(nn[:,2],nn[:,0]); y_=max(q[1],0); f=1+.10*np.exp(-y_/.5)+.05*np.sin(a*3+q[1]*.7+ph)+.035*np.sin(a*2-q[1]*1.1+ph*2)
                    for a_,s_ in foot: da=np.angle(np.exp(1j*(az-a_))); f=f+s_*(.62*np.exp(-y_/.20)+.34*np.exp(-y_/.75))*np.exp(-(da/.36)**2)
                    for y2,a_,r_ in t.get('collars',[]):
                        if abs(q[1]-y2)<r_*5: da=np.angle(np.exp(1j*(az-a_))); f=f+.55*r_/w_*np.exp(-((q[1]-y2)/(r_*1.9))**2)*np.exp(-(da*w_/(r_*1.5))**2)
                elif trunk and not p.get('tip'): e=np.exp(-max(q[1],0)/(.28+R0*.9)); f=1+e*(.34+.34*np.sin(a*5+ph)+.2*np.sin(a*3+ph*2))+.045*np.sin(a*3+q[1]*.9+ph)
                V.append(q+nn*(w_*f)[:,None]); N.append(nn); U.append(np.stack([a/2/np.pi*loops+ph,np.full(sides+1,dist[i]*vs+ph)],1)); g=1. if trunk else 1.
                tone=np.array([1.,1,1]) if (trunk or w_>.06) else np.array([.82,.76,.7]) if w_>.02 else np.array([.66,.58,.5])
                if birch and not trunk: tone=np.array([.62,.58,.55]) if w_>.03 else np.array([.16,.125,.11])
                if bark=='plaster_white' and w_<.03: tone=np.array([.5,.43,.36])
                K.append(np.tile(tone,(sides+1,1))); A.append(np.full(sides+1,aw[i]*(.55+.45*min(1,max(q[1],0)/.8) if trunk else 1)*.95)); W.append(np.repeat(swayof(q[None]),sides+1)); B.append(np.full(sides+1,(2|(int(round(63*(1-smooth(.15,.75,max(q[1],0)))))<<2)) if foot and (trunk or root) and q[1]<.75 else 0,int)); nv+=sides+1
                if i:
                    j=np.arange(sides); a0=o+(i-1)*(sides+1)+j; b0=a0+sides+1; I.append(np.stack([a0,a0+1,b0+1,a0,b0+1,b0],1).ravel())
            if trunk and foot:    # the foot is no cylinder: its slope from the shape itself
                G=np.array(V[-len(Q):]); du=np.roll(G[:,:-1],-1,1)-np.roll(G[:,:-1],1,1); dv=np.gradient(G[:,:-1],axis=0); m_=norm(np.cross(dv,du)); rad_=G[:,:-1]-Q[:,None]; m_*=np.sign((m_*rad_).sum(2,keepdims=True)+1e-9); m_=np.concatenate([m_,m_[:,:1]],1)
                for i in range(len(Q)): N[len(N)-len(Q)+i]=m_[i]
            steps.append([round(float(R0),4),sum(map(len,I))])
        woodI=sum(map(len,I)); stems=[]; face=[]; first=nv
        def cards(at,dr,up,S,var,own,tone,rows,bough,arrow,ao):
            nonlocal nv
            m=len(at); up=norm(up-dr*(up*dr).sum(1,keepdims=True)); side=np.cross(up,dr); nc=2 if needle and sp!='spruce' else 4; flip=np.where(var>=nc*2,-1.,1.); q=var%(nc*2); tx=q%nc; half=q//nc; wd=.5 if nc==2 else .25; av=np.linalg.norm(arrow,axis=1)
            for y in range(rows):
                v=y/(rows-1); bend=-(.16*v*v-.05*v)*S*(1 if needle else .5)
                for x in(-1,1):
                    c=at+dr*(S*(v-.006))[:,None]+side*(x*S*wd)[:,None]+up*(bend-.05*S*abs(x)*(1 if rows>2 and y==1 else .6))[:,None]; V_.append(c); stem_.append(c-at); 
                    # u grows towards -side in the picture
                    U_.append(np.stack([(tx+.5-x*flip*.494)/nc,(half+(1-v)*.988+.006)/2],1)); A_.append(np.clip(ao*(.86+.28*v),0,1)); W_.append(np.clip(swayof(c)+.1*v,0,1))
            return m,rows,up,own,tone,arrow/np.maximum(av,1e-6)[:,None],av,bough
        groups=[]
        if len(t['at']):
            at,dr,up,sz,var,ao,b=t['at'],t['dir'],t['up'],t['size'],t['var'],t['ao'],t['arrow']; m=len(at); S=sz/.6*S1; own=rng.integers(0,64,m)
            hue=rng.normal(size=m)*.05; sh=.86+.28*rng.random(m); tone=np.stack([sh*(1+hue),sh,sh*(1-hue)],1)
            needle=sp in('spruce','pine')
            if sp=='spruce': S=sz*(1. if p['kind']=='real' else 1.15); var=rng.integers(0,16,m)
            # no card has a tone of its own: the shades go over the crown in waves as broad as a limb
            wave=np.sin(at@np.array([.9,.5,-.7])+1.3)+np.sin(at@np.array([-.6,1.1,.8])+4.)+np.sin(at@np.array([.3,-.8,1.2])*1.7); hu=wave*.018; sh=1+wave*.03; tone=np.stack([sh*(1+hu),sh,sh*(1-hu)],1)
            if not needle:
                pass
                # every twig carries five or six shoots, each turned its own way in space
                Hs=SHOOT[sp]*p.get('leafy',1); k_=p.get('per',4); A_t=[];D_=[];U__=[];Z_=[];I_=[]
                side=np.cross(dr,up)
                for q in range(k_):
                    z=(q+.15+.5*rng.random(m))/k_; roll=rng.normal(size=m)*(.50 if hero else .75); sg=np.where((np.arange(m)+q)%2,1.,-1.); sd=side*(np.cos(roll)*sg)[:,None]+up*np.sin(roll)[:,None]; w=(1.15-.75*z)*(.65+.7*rng.random(m)) if q<k_-1 else .15*rng.random(m)
                    d=norm(dr*(.55+.35*z)[:,None]+sd*w[:,None]+rng.normal(size=(m,3))*.16+np.array([0,.08,0])); A_t.append(at+dr*(sz*.95*z)[:,None]+sd*(.03+.12*rng.random(m))[:,None]*sz[:,None]); D_.append(d); n_=norm(up+rng.normal(size=(m,3))*(.32 if hero else .42)+np.array([0,.25,0])); U__.append(n_); Z_.append(Hs*(.82+.36*rng.random(m))); I_.append(np.arange(m))
                at,dr,up,S,ix=np.concatenate(A_t),np.concatenate(D_),np.concatenate(U__),np.concatenate(Z_),np.concatenate(I_); M_=len(at); var=rng.integers(0,16,M_); own=rng.integers(0,64,M_); tone=tone[ix]; ao=ao[ix]; b=b[ix]
                keep=np.arange(M_) if not lod else rng.permutation(M_)[:int(M_*(.34 if hero else .42))]; S=S*(1 if not lod else 1.45 if hero else 1.38); sel=[(rng.permutation(keep),2,0,None)]
            else:
                keep=np.arange(m) if not lod else rng.permutation(m)[:int(m*.5)]; S=S*(1 if not lod else 1.25); sel=[(rng.permutation(keep),3 if not lod and sp!='spruce' else 2,0,None)]
            for idx,rows,bough,lab in sel:
                if lab is None: a_=(at[idx],dr[idx],up[idx],S[idx],var[idx],own[idx],tone[idx],rows,bough,b[idx],ao[idx])
                else:
                    g=[np.where(lab==q)[0] for q in range(lab.max()+1)]; g=[q for q in g if len(q)]; f=lambda v:np.array([v[idx[q]].mean(0) for q in g]); mid=np.array([X[q].mean(0) for q in g]); d=norm(f(dr)+norm((mid-C)*[1,.5,1])*.5); sB=np.array([np.clip(np.sqrt(len(q)/8.5),.72,1.12) for q in g])*S2*(.78 if H<5 else 1); a_=(mid-d*(sB*.5)[:,None],d,norm(f(up)+[0,.3,0]),sB,rng.integers(0,4,len(g)),rng.integers(0,64,len(g)),f(tone),rows,bough,f(b),f(ao))
                V_,U_,A_,W_,stem_=[],[],[],[],[]; m_,rows,up_,own_,tone_,arr,av,bg=cards(*a_); c=2*rows; st8=lambda L:np.stack(L,1).reshape((m_*c,)+np.shape(L[0])[1:])
                V.append(st8(V_));U.append(st8(U_));A.append(st8(A_));W.append(st8(W_));stems.append(st8(stem_)); N.append(np.repeat(np.concatenate([arr,av[:,None]],1),c,0)); K.append(np.repeat(tone_,c,0)); B.append(np.repeat(1|(bg<<1)|(own_<<2),c)); face.append(np.repeat(up_,c,0))
                q=np.arange(m_)[:,None]*c+nv; tri=np.concatenate([q+np.array([[y*2,y*2+1,y*2+3,y*2,y*2+3,y*2+2]]) for y in range(rows-1)],1); I.append(tri.ravel()); nv+=m_*c
        V=np.concatenate(V); Mean=np.zeros(len(V)); V[:,1]=np.where(np.arange(len(V))>=first,np.maximum(V[:,1],.03),V[:,1]); U=np.concatenate(U);K=np.concatenate(K);A=np.concatenate(A);W=np.concatenate(W);B=np.concatenate(B); Nn=np.concatenate([np.concatenate([x,np.zeros((len(x),1))],1) if x.shape[1]==3 else x for x in N])
        if first<len(V):
            # the light in the crown is one field: every corner reads it where it stands, so no card shows its edge
            X=V[first:]; ao_=[];c_=[];b_=[]
            for q in range(0,len(X),20000): a1,c1,b1,_v=t['sky'](X[q:q+20000]+[0,.1,0]); ao_.append(a1);c_.append(c1);b_.append(b1)
            b_=np.concatenate(b_); l=np.linalg.norm(b_,axis=1); Nn[first:,:3]=b_/np.maximum(l,1e-6)[:,None]; Nn[first:,3]=l; A[first:]=np.concatenate(ao_); Mean[first:]=np.concatenate(c_)
        d=np.zeros(len(V),np.dtype([('p','<i2',3),('b','<u2'),('n','i1',4),('c','u1',4),('u','<f2',2),('s','i1',4),('f','i1',4)])); d['p']=np.round(V/scale); d['b']=np.round(W*255).astype(int)|(B<<8); d['n']=np.round(Nn.clip(-1,1)*127); d['c'][:,:3]=(K*127).clip(0,255); d['c'][:,3]=A.clip(0,1)*255; d['u']=U
        d['s'][:,3]=np.round(Mean.clip(0,1)*127)
        if stems: d['s'][first:,:3]=np.round(np.concatenate(stems)/STEM*127).clip(-127,127); d['f'][first:,:3]=np.round(np.concatenate(face)*127)
        I=np.concatenate(I).astype('<u4'); f=f'{name}_{lod}'; d.tofile(f'{OUT}/{f}_v.raw'); I.tofile(f'{OUT}/{f}_i.raw')
        q=[]
        for i,s in enumerate(steps):
            if not q or i==len(steps)-1 or s[0]<q[-1][0]*.86: q.append(s)
            else: q[-1][1]=s[1]
        info['levels'].append(dict(boughs=int(((B&3)==3).sum()//4),verts=len(V),tris=len(I)//3,woodTris=woodI//3,steps=q,file=f))
    print(name,'h %.1f r %.1f'%(H,ext),'sprays',len(t['at']),[(l['tris'],l['woodTris'],l['boughs']) for l in info['levels']],flush=True); return info
"""python3 export.py <trees.bin in> <trees.bin out>: grows every bush and puts it in the place of the old one of that name"""
def main():
    import struct,tempfile
    src,dst=sys.argv[1:3]; raw=open(src,'rb').read(); n=struct.unpack('<I',raw[:4])[0]; meta=json.loads(raw[4:4+n]); base=4+n; blobs=[];at=0
    def put(b):
        nonlocal at
        b=bytes(b)+b'\0'*(-len(b)%4); q=[at,len(b)]; blobs.append(b); at+=len(b); return q
    part=lambda q:raw[base+q[0]:base+q[0]+q[1]]
    with ProcessPoolExecutor(7) as e: new={t['name']:t for t in e.map(make,list(grow.T))}
    for x in meta['textures']:
        for c in 'cs': x[c]=put(part(x[c]))
    trees=[]
    for t in meta['trees']:
        if t['name'] in new: trees.append(new.pop(t['name'])); continue
        for l in t['levels']: l['v']=put(part(l['v'])); l['i']=put(part(l['i']))
        trees.append(t)
    for t in trees+list(new.values()):
        for l in t['levels']:
            if 'file' in l: f=l.pop('file'); l['v']=put(open(f'{OUT}/{f}_v.raw','rb').read()); l['i']=put(open(f'{OUT}/{f}_i.raw','rb').read())
    meta['trees']=trees+list(new.values()); head=json.dumps(meta).encode(); head+=b' '*(-len(head)%4); open(dst,'wb').write(struct.pack('<I',len(head))+head+b''.join(blobs)); print(len(meta['trees']),'kinds',round(at/1e6),'MB')
if __name__=='__main__': main()
