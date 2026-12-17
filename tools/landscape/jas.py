import sys; from PIL import Image; import numpy as np
for f in sys.argv[1:]:
    a=np.asarray(Image.open(f).convert('RGB').resize((756,425),Image.BOX),float)/255; l=np.where(a>.04045,((a+.055)/1.055)**2.4,a/12.92); M=np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]); x=l@M.T/np.array([.9505,1,1.089]); g=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); L=116*g[...,1]-16; A=500*(g[...,0]-g[...,1]); B=200*(g[...,1]-g[...,2]); m=(L>np.percentile(L,60))
    print(f.split('/')[-1][:14].ljust(15),'L p10 %.0f med %.0f p95 %.0f max %.0f | pod 10: %.0f%% | svetle a %.0f b %.0f'%(*np.percentile(L,[10,50,95,99.5]),100*(L<10).mean(),A[m].mean(),B[m].mean()))
