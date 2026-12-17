"""Every tree's levels laid side by side at the distance where one gives way to the next, with the numbers the plan asks for:
   dE (mean colour, CIE 76), luminance and cover. parity.py RESULT.txt OUTDIR [names,by,species] """
import sys, json, base64, cv2, numpy as np
src, out = sys.argv[1:3]; NAMES = sys.argv[3].split(',') if len(sys.argv) > 3 else []
R = []
for l in open(src):
    if l[:1] == 'p' and l[1:2].isdigit():
        R += json.loads(json.loads(l.split(' ', 1)[1]))
img = lambda u: cv2.imdecode(np.frombuffer(base64.b64decode(u.split(',')[1]), np.uint8), 1)
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
STEP = ['full > B', 'B > B2', 'B2 > B3', 'B3 > picture']; rows = []; sheets = {}
for o in R:
    bg, a, b = [img(u).astype(np.float32) / 255 for u in o['pic']]; st = []
    for p in (a, b):
        m = np.abs(p - bg).max(2) > .05; c = p[m].mean(0) if m.any() else np.zeros(3); L = cv2.cvtColor(c.reshape(1, 1, 3).astype(np.float32), cv2.COLOR_BGR2LAB)[0, 0]; y = (lin(p[m]) @ np.array([.0722, .7152, .2126])).mean() if m.any() else 0; st.append((m.mean(), L, y))
    (ca, La, ya), (cb, Lb, yb) = st; n = o['s'].split()[-1]; name = ('bush ' if 'bush' in o['s'] else '') + (NAMES[int(n)] if n.isdigit() and int(n) < len(NAMES) else n)
    r = (name, o['h'], STEP[o['j']], o['D'], float(np.linalg.norm(La - Lb)), (yb / max(ya, 1e-6) - 1) * 100, (cb / max(ca, 1e-6) - 1) * 100); rows.append(r)
    t = [cv2.resize(p, (300, 300), interpolation=cv2.INTER_AREA if p.shape[0] > 300 else cv2.INTER_CUBIC) for p in (a, b)]; q = (np.hstack(t) * 255).astype(np.uint8); cv2.putText(q, '%s %s %dm' % (name, STEP[o['j']], o['D']), (6, 16), 0, .42, (0, 0, 0), 1, cv2.LINE_AA); cv2.putText(q, 'dE %.1f  light %+.0f%%  cover %+.0f%%' % r[4:], (6, 292), 0, .42, (0, 0, 0), 1, cv2.LINE_AA); sheets.setdefault(name, []).append(q)
for r in rows: print('%-16s %5.1fm  %-13s %4dm  dE %5.1f  light %+6.1f%%  cover %+6.1f%%  %s' % (*r, 'ok' if r[4] < 3 and abs(r[5]) < 5 and abs(r[6]) < 5 else 'FAIL'))
print(sum(r[4] < 3 and abs(r[5]) < 5 and abs(r[6]) < 5 for r in rows), 'of', len(rows), 'pass')
cv2.imwrite(out + '/parity.jpg', np.vstack([np.hstack(v) for v in sheets.values() if len(v) == 4]), [1, 88])
