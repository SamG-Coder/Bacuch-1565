import cv2,numpy as np,sys
# mean Lab and contrast of light in bands of size (1-2,2-4,4-8,8-16,16-32 px), reference first
R=[tuple(map(int,x.split(','))) for x in sys.argv[1].split('/')]
for f in sys.argv[2:]:
    a=cv2.cvtColor(cv2.imread(f).astype(np.float32)/255,cv2.COLOR_BGR2LAB); o=[]
    for x,y,w,h in R:
        q=a[y:y+h,x:x+w]; L=q[...,0]; b=[L]+[cv2.GaussianBlur(L,(0,0),s) for s in (1,2,4,8,16)]; o.append('%s | %s'%(' '.join('%5.1f'%v for v in q.reshape(-1,3).mean(0)),' '.join('%4.1f'%(b[i]-b[i+1]).std() for i in range(5))))
    print(f.split('/')[-2]+'/'+f.split('/')[-1][:-4].ljust(6),'  ||  '.join(o))
