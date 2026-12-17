"""What jumps: the picture as 168 x 100 squares over time. A jump is a square that changes at once and stays changed: the step between the
   mean of the three pictures before and after, set against how lively the square is of itself. pops.py RESULT.txt OUT.jpg """
import sys, json, base64, numpy as np, cv2
maps = []
for l in open(sys.argv[1]):
    if l[:4] not in ('walk', 'fly '): continue
    name, body = l.split(' ', 1); d = json.loads(json.loads(body)); W, H = d['W'], d['H']
    F = np.stack([np.frombuffer(base64.b64decode(b), np.uint8).reshape(H, W) for _, b in d['f']]).astype(np.float32); lv = np.array([n for n, _ in d['f']])
    S = np.abs(F[3:-2] - F[2:-3]); base = np.median(np.stack([np.abs(F[i + 1] - F[i]) for i in range(len(F) - 1)]), 0) + 1.5
    step = np.abs((F[3:-2] + F[4:-1] + F[5:]) / 3 - (F[:-5] + F[1:-4] + F[2:-3]) / 3); jump = (S > 14) & (S > 5 * base) & (step > 0.8 * S)
    per = jump.sum((1, 2)); t = (np.arange(len(per)) + 3) * 0.05
    whole = np.abs(np.diff(F.mean((1, 2))))
    print('%s: %d pictures, trees changing level %.1f a second (most at once %d); squares that jump: %.2f%% of all, worst at %s; whole picture changes by at most %.2f of 255 from one to the next' % (name, len(F), lv.sum() / (len(F) * .05), lv.max(), 100 * jump.mean(), ', '.join('%.1fs (%d)' % (t[i], per[i]) for i in np.argsort(-per)[:6]), whole.max()))
    bands = [jump[:, int(H * a):int(H * b)].mean() * 100 for a, b in ((0, .35), (.35, .55), (.55, 1))]; print('   top %.2f%%  middle %.2f%%  bottom %.2f%%' % tuple(bands))
    m = jump.mean(0); maps.append(np.hstack([cv2.resize(F[len(F) // 2], (840, 500)), cv2.resize(np.clip(m * 255 * 12, 0, 255), (840, 500), interpolation=0)]))
cv2.imwrite(sys.argv[2], np.vstack(maps))
