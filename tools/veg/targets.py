"""python3 tools/veg/targets.py DIR [suffix] : the finished pictures against the targets of VEGETATION-LIGHT.md. Linear light. fine: std of log2 light, blur 1.2 less blur 5; mid: blur 5 less blur 25
(pictures brought to 1400 points across first). Hue and saturation: of the green points only"""
import sys, cv2, numpy as np
R = [('wood from outside', 'valley', (.82, .50, 1, .80)), ('wood from outside', 'slope', (.58, .33, .75, .44)), ('wood from outside', 'bridge', (.62, .06, .80, .40)), ('wood from outside', 'overview', (0, .20, .10, .36)), ('far hill', 'valley', (.28, .06, .62, .26)), ('far hill', 'bridge', (.10, .25, .30, .33)), ('grass', 'slope', (.02, .66, .98, .98)), ('grass', 'bridge', (.60, .60, .98, .96)), ('grass', 'valley', (.64, .66, .80, .84))]
T = {'wood from outside': dict(median=(.025, .045), p10=(0, .012), p90=(0, .16), sat=(.30, 9), mid=(.5, 9), fine=(0, .40)), 'far hill': dict(ratio=(4, 99), sat=(.25, 9)), 'grass': dict(median=(.09, .13), p90=(0, .20), fine=(.25, .35), hue=(74, 85), sat=(.45, .52), ratio=(3, 5))}
d = sys.argv[1]; suf = sys.argv[2] if len(sys.argv) > 2 else ''; ok = n = 0; D = np.load(d + '/terms.npz')
for what, cam, (x0, y0, x1, y1) in R:
    im = cv2.imread(f'{d}/{cam}{suf}.png'); im = cv2.resize(im, (1400, int(1400 * im.shape[0] / im.shape[1])), interpolation=cv2.INTER_AREA); h, w = im.shape[:2]; a = im[:, :, ::-1].astype(np.float32) / 255; Y = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4) @ np.array([.2126, .7152, .0722]); L = np.log2(Y + 1e-3).astype(np.float32)
    b = lambda s: cv2.GaussianBlur(L, (0, 0), s); s = np.s_[int(h * y0):int(h * y1), int(w * x0):int(w * x1)]; w_ = cv2.resize(D[cam + ':what'], (w, h), interpolation=cv2.INTER_NEAREST); k_ = cv2.resize((D[cam + ':g2'][..., 3] & 15) * (D[cam + ':g0'][..., 3] > 0), (w, h), interpolation=cv2.INTER_NEAREST); tree = (abs(w_[..., 0] - .5) < .012) & ((abs(w_[..., 1] - .5) < .012) | (abs(w_[..., 1] - 1) < .015)) & ((w_[..., 2] < .01) | (abs(w_[..., 2] - 1) < .015)); M = (tree if what != 'grass' else (k_ == 4) & ~tree)
    M = cv2.erode(M.astype(np.uint8), np.ones((3, 3))) if what != 'grass' else M; M = M.astype(bool)[s]
    if M.sum() < 300: print(what, cam, 'too few points'); continue
    y = Y[s][M]; H = cv2.cvtColor(a, cv2.COLOR_RGB2HSV)[s]; g = (H[..., 0] > 50) & (H[..., 0] < 170) & (H[..., 1] > .08) & M
    m = dict(median=np.median(y), p10=np.percentile(y, 10), p90=np.percentile(y, 90), fine=(b(1.2) - b(5))[s][M].std(), mid=(b(5) - b(25))[s][M].std(), hue=np.median(H[..., 0][g]) if g.any() else 0, sat=np.median(H[..., 1][g]) if g.any() else 0, ratio=np.percentile(y, 90) / max(np.percentile(y, 10), 1e-4)); t = T[what]; out = []
    for k, v in m.items():
        if k in t: n += 1; good = t[k][0] <= v <= t[k][1]; ok += good; out.append('%s %.3g%s' % (k, v, '' if good else ' (want %s)' % (('%g-%g' % t[k]) if t[k][0] and t[k][1] < 9 else ('<= %g' % t[k][1]) if not t[k][0] else '>= %g' % t[k][0])))
    print('%-18s %-9s %s' % (what, cam, ' | '.join(out)))
print(ok, 'of', n, 'met')
