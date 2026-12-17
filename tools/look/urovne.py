"""Does a tree look the same as a model and as its picture?   python3 tools/look/urovne.py PAGE [cams=hrad,pole]
One place, the same trees drawn at every level (SK.treeLevel 1..4; 4: the far picture). For leaves and needles in each band of distance: how light the picture is
beside the model (1 = the same), how strong its grain is, and its hue. A step at the line where one gives way to the other is what the eye calls 'something is off'."""
import sys, os, cv2
from pohlady import *
T = os.environ['T']; opt = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a); cams = opt.get('cams', 'hrad,pole,v2').split(','); st = []; LEV = (2, 3, 4)
for c in cams:
    st += [dict(label='go', eval=go(c))]
    for l in LEV: st += [dict(label='s', eval=settle('SK.treeLevel=%d' % l, 4), shot=f'{c}-{l}'), take(f'M:{c}{l}', 'kind')]
    st += [dict(label='x', eval='(SK.treeLevel=undefined,1)')]
F = run(sys.argv[1], T + '/urovne', st); lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
print(f"{'':30}model   ->  obrazok     pomer   kresba model/obrazok   cervena a modra k zelenej: model | obrazok")
for c in cams:
    P = {l: lin(cv2.resize(cv2.imread(f'{T}/urovne/{c}-{l}.png')[:, :, ::-1], (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255) for l in LEV}; K = {l: F[f'{c}{l}:kind'] for l in LEV}
    k2, k4 = np.round(K[2][..., 0]), np.round(K[4][..., 0]); d = K[2][..., 1] * 1000
    for name, kk in (('listy', 20), ('ihlicie', 23)):
        for a, b in ((20, 45), (45, 80), (80, 130), (130, 250)):
            m = (k2 == kk) & np.isin(k4, (20, 22, 23)) & (d >= a) & (d < b) & (np.abs(K[4][..., 1] * 1000 - d) < 12)
            if m.sum() < 900: continue
            A, B = P[2][m], P[4][m]; y = lambda q: lum(q); g = lambda X: np.log2(lum(X) + .002); gr = lambda X: np.abs(g(X) - cv2.blur(g(X), (7, 7)))[m].mean(); h = lambda q: q.mean(0) / q.mean(0)[1]
            print(f'{c:9}{name:8}{a:4}-{b:3} m   {y(A).mean():.4f} -> {y(B).mean():.4f}   {y(B).mean() / y(A).mean():5.2f}x    {gr(P[2]):.2f} / {gr(P[4]):.2f}            {h(A)[0]:.2f} {h(A)[2]:.2f} | {h(B)[0]:.2f} {h(B)[2]:.2f}')
