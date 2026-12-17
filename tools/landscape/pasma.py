"""pasma.py obr... : owner's five regions of the castle view (Lab)"""
import sys,cv2,numpy as np
R={'trava':(.05,.80,.95,.98),'luka':(.62,.47,.97,.62),'les za':(.40,.356,.51,.426),'les vlavo':(.10,.30,.25,.48),'hory':(.36,.30,.50,.335)}
for f in sys.argv[1:]:
    a=cv2.imread(f).astype(np.float32)/255; h,w=a.shape[:2]; l=cv2.cvtColor(a,cv2.COLOR_BGR2LAB); g=cv2.cvtColor((a*255).astype(np.uint8),cv2.COLOR_BGR2GRAY); out=[]
    for n,(x,y,X,Y) in R.items():
        q=l[int(y*h):int(Y*h),int(x*w):int(X*w)].reshape(-1,3); C=np.hypot(q[:,1],q[:,2]); H=np.degrees(np.arctan2(q[:,2],q[:,1])); p=np.percentile(q[:,0],(10,50,90)); lap=cv2.Laplacian(g[int(y*h):int(Y*h),int(x*w):int(X*w)],cv2.CV_32F).var()
        out.append(f"{n}: L {p[0]:.0f}/{p[1]:.0f}/{p[2]:.0f} C {np.median(C):.0f}/{np.percentile(C,90):.0f} b {q[:,2].mean():.0f} lim {((C>38)&(H>88)&(H<113)&(q[:,0]>50)).mean()*100:.0f}% zrno {lap:.0f}")
    print(f.split('/')[-2]+'/'+f.split('/')[-1]+'\n   '+'\n   '.join(out))
