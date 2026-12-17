"""Measures of a woodland scene from a picture. Use: python3 forest_metrics.py picture1.png [picture2.jpg ...]
Brightness = Rec.709 luma of sRGB values 0-255. The top and bottom edges (3 %) are cut off for the UI and bars."""
import sys
import numpy as np
from PIL import Image


def luma(a):
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def lab(a):
    """sRGB 0-255 to CIE Lab (D65)."""
    c = a / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    X = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(X > 0.008856, np.cbrt(X), 7.787 * X + 16 / 116)
    return 116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])


def metrics(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    im = im.crop((0, int(h * 0.03), w, int(h * 0.97)))
    a = np.asarray(im).astype(np.float32)
    h = a.shape[0]
    L = luma(a)
    hsv = np.asarray(im.convert("HSV")).astype(np.float32)
    hue, sat = hsv[..., 0], hsv[..., 1]

    ground = L[int(h * 0.55):]                      # lowest 45 %
    top = slice(0, int(h * 0.40))                   # top 40 % = crowns
    green = (hue > 40) & (hue < 110) & (sat > 60)   # PIL HSV 0–255

    # large areas against fine detail
    g = im.convert("L")
    g = g.resize((960, max(1, int(960 * g.size[1] / g.size[0]))), Image.BILINEAR)
    G = np.asarray(g).astype(np.float32)
    small = g.resize((30, max(1, int(30 * G.shape[0] / G.shape[1]))), Image.BOX)
    big = np.asarray(small.resize((G.shape[1], G.shape[0]), Image.BILINEAR)).astype(np.float32)
    large_std = float(np.std(big))
    fine_std = float(np.std(G - big))

    mid = (L > 40) & (L < 160)

    # colours in Lab: green = hue 95-150 deg, brown = 40-95 deg, chroma > 12
    Ls, A, B = lab(a)
    lhue = np.degrees(np.arctan2(B, A)) % 360
    chroma = np.hypot(A, B)
    greenish = (lhue > 95) & (lhue < 150) & (chroma > 12)
    brownish = (lhue > 40) & (lhue < 95) & (chroma > 12)
    g_lit = greenish & (Ls > 45)
    g_shade = greenish & (Ls > 8) & (Ls < 30)
    return {
        "median": float(np.percentile(L, 50)),
        "p99": float(np.percentile(L, 99)),
        "pct_below_20": float((L < 20).mean() * 100),
        "ground_sun_shade_ratio": float(np.percentile(ground, 99) / max(np.percentile(ground, 50), 1)),
        "large_scale_contrast": large_std,
        "fine_to_large": fine_std / max(large_std, 1e-6),
        "canopy_pct_below_15": float((L[top] < 15).mean() * 100),
        "canopy_green_p90": float(np.percentile(L[top][green[top]], 90)) if green[top].any() else float("nan"),
        "midtone_saturation": float(sat[mid].mean()),  # for information only, not a ceiling
        "lab_mean_a": float(A.mean()),                  # negative = greener
        "lab_mean_b": float(B.mean()),                  # higher = yellower
        "green_lit_chroma": float(np.median(chroma[g_lit])) if g_lit.any() else float("nan"),
        "green_shade_hue": float(np.median(lhue[g_shade])) if g_shade.any() else float("nan"),
        "brown_share_pct": float(brownish.mean() * 100),
    }


if __name__ == "__main__":
    for p in sys.argv[1:]:
        m = metrics(p)
        print(p)
        for k, v in m.items():
            print(f"  {k:24s} {v:8.2f}")
