import cv2,numpy as np,sys
D,v,m1,m2=sys.argv[1:5]; R={'les za':(700,330,900,200),'les vlavo':(60,330,560,260),'blizsie':(40,560,420,220)}
A,B=[cv2.cvtColor(cv2.imread(f'{D}/{v}-{m}.png').astype(np.float32)/255,cv2.COLOR_BGR2LAB) for m in (m1,m2)]
for n,(x,y,w,h) in R.items():
    a,b=[q[y:y+h,x:x+w].reshape(-1,3) for q in (A,B)]; f=lambda q:(np.percentile(q[:,0],[10,50,90]).round(0).tolist(),np.percentile(np.hypot(q[:,1],q[:,2]),[50,90]).round(0).tolist(),q.mean(0).round(1).tolist())
    print(v,n,m1,f(a),m2,f(b),'dE priemer %.1f'%np.linalg.norm(a.mean(0)-b.mean(0)))
