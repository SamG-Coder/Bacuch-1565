import cv2,numpy as np,sys
for f in sys.argv[1:]:
    a=cv2.cvtColor(cv2.imread(f).astype(np.float32)/255,cv2.COLOR_BGR2LAB)[950:,:].reshape(-1,3); C=np.hypot(a[:,1],a[:,2]); print(f[-8:-4],'L p10/50/90',np.percentile(a[:,0],[10,50,90]).round(),'C',np.percentile(C,[50,90]).round(),'b',a[:,2].mean().round())
