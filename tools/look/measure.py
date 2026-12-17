"""How light and dark lie in a picture. Calibrated on the reference photo-like frame (kept out of the project):
median 0.143, 3.4 % under 0.01, spread of the greens 33 degrees."""
import sys, json
import numpy as np
from PIL import Image

def measure(path, box=None):
    im = Image.open(path).convert('RGB')
    if box: im = im.crop(box)
    a = np.asarray(im).astype(np.float32) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4); Y = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mx, mn = a.max(2), a.min(2); d = mx - mn; e = np.maximum(d, 1e-6); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / e) % 6, np.where(mx == g, (b - r) / e + 2, (r - g) / e + 4)) * 60; s = d / np.maximum(mx, 1e-6)
    m = (h > 50) & (h < 180) & (s > 0.08); n = int(m.sum())
    p5, p95 = np.percentile(Y, [5, 95]); p1, p99 = np.percentile(mx, [1, 99])
    # the colour left in what is dark: crushed shade has none
    k = Y < np.percentile(Y, 25)
    return dict(p1=float(p1), p99=float(p99), range=float(np.log2(max(p95, 1e-5) / max(p5, 1e-5))), median=float(np.median(Y)), mean=float(Y.mean()), crushed=float((Y < 0.01).mean() * 100), dark=float((Y < 0.03).mean() * 100),
        clipped=float((a.min(2) >= 0.99).mean() * 100), green=float(m.mean() * 100), sat=float(s[m].mean()) if n else 0.0, hue=float(h[m].std()) if n else 0.0, shade=float(np.median(Y[k])))

def ratio(sun, shade, low=0.68):
    """how many times brighter the ground in the lower part of the picture is in the sun than the very same ground out of it"""
    def light(p):
        a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255; a = a[int(a.shape[0] * low):]
        return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    s, d = light(sun), light(shade); k = d > 0.001; return float(np.median(s[k] / d[k])), float(np.median(s)), float(np.median(d))

if __name__ == '__main__':
    print(json.dumps(measure(sys.argv[1], tuple(map(int, sys.argv[2].split(','))) if len(sys.argv) > 2 else None)))
