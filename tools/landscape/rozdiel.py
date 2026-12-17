import cv2,os,glob,sys,numpy as np
a_,b_=sys.argv[1:3]
for f in sorted(glob.glob(a_+'/*.png')):
    g=b_+'/'+os.path.basename(f)
    if os.path.exists(g):
        a,b=cv2.imread(f).astype(int),cv2.imread(g).astype(int); d=np.abs(a-b); print(os.path.basename(f),a.shape,'priemer',round(d.mean(),3),'bodov >24:',round((d.max(2)>24).mean()*100,3),'%')
