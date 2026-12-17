"""Compare the lighting structure of game screenshots against photoreal reference
images taken from the SAME camera (e.g. a Nano Banana "make this photoreal" version
of each screenshot). Works for any scene: forest, village, meadow, aerial view.

Usage:
    python light_metrics.py ref1.jpg game1.png [ref2.jpg game2.png ...]

Prints, per pair, global metrics plus a 3x3 grid of shadow ratios
(game p10 / reference p10) that shows WHERE shadows are too bright (>1) or too dark (<1).

Needs: pip install opencv-python numpy
"""
import sys
import cv2
import numpy as np

SIZE = (1400, 830)
BANDS = {"top": (0.0, 0.35), "middle": (0.35, 0.60), "bottom": (0.60, 1.0)}


def load(path):
    im = cv2.imread(path)
    if im is None:
        sys.exit(f"cannot read {path}")
    return cv2.resize(im, SIZE, interpolation=cv2.INTER_AREA)


def luminance(im):
    a = im[..., ::-1].astype(np.float32) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]


def metrics(im):
    Y = luminance(im)
    H, W = Y.shape
    b = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)[..., 2] - 128
    ground = Y[int(H * 0.55):]
    med = np.median(ground)
    logY = np.log2(Y + 1e-3)
    mid_scale = cv2.GaussianBlur(logY, (0, 0), 4) - cv2.GaussianBlur(logY, (0, 0), 40)
    dark = Y < np.percentile(Y, 25)
    bright = Y > np.percentile(Y, 90)
    m = {
        "darkest25_medY": float(np.median(Y[dark])),
        "p99_brightness": float(np.percentile(Y, 99)),
        "ground_p95_over_p50": float(np.percentile(ground, 95) / med),
        "light_structure_stops": float(mid_scale.std()),
        "warm_cool_split_b": float(b[bright].mean() - b[dark].mean()),
    }
    for name, (y0, y1) in BANDS.items():
        reg = Y[int(H * y0):int(H * y1)]
        m[f"{name}_p10"] = float(np.percentile(reg, 10))
        m[f"{name}_p50"] = float(np.median(reg))
        m[f"{name}_p95"] = float(np.percentile(reg, 95))
    grid = np.zeros((3, 3))
    for r in range(3):
        for c in range(3):
            cell = Y[r * H // 3:(r + 1) * H // 3, c * W // 3:(c + 1) * W // 3]
            grid[r, c] = np.percentile(cell, 10)
    return m, grid


def compare(ref_path, game_path):
    (ref, rgrid), (game, ggrid) = metrics(load(ref_path)), metrics(load(game_path))
    print(f"\n=== {game_path}  vs  {ref_path}")
    print(f"{'metric':24s}{'reference':>11s}{'game':>11s}{'game/ref':>10s}")
    for k in ref:
        r, g = ref[k], game[k]
        ratio = g / r if abs(r) > 1e-6 else float("nan")
        print(f"{k:24s}{r:11.4f}{g:11.4f}{ratio:10.2f}")
    print("shadow ratio grid (game p10 / ref p10; >1.3 = shadows too bright there):")
    ratio = ggrid / np.maximum(rgrid, 1e-4)
    for row in ratio:
        print("   " + "  ".join(f"{v:5.2f}" for v in row))


def main():
    args = sys.argv[1:]
    if len(args) < 2 or len(args) % 2:
        sys.exit(__doc__)
    for i in range(0, len(args), 2):
        compare(args[i], args[i + 1])


if __name__ == "__main__":
    main()
