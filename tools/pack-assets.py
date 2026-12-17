#!/usr/bin/env python3
"""Packs the CC0 photo textures (Poly Haven), leaf and grass photos (ambientCG) and plant
scans (Poly Haven) into assets/pack.js, which sets window.SK.assets.

    python3 -I tools/pack-assets.py --ext DIR [--out assets/pack.js] [--preview DIR] [--only cards,plants,materials]

--ext holds textures/<id>/, leaves/<id>/ and plants/<id>/ as downloaded. Those files are only
ever read as images, JSON and raw numbers. Needs numpy, Pillow, scipy and OpenCV.

What goes in the pack
  photos     per photo: d (colour JPG 1024), n (GL normal JPG 1024), rh (JPG 512: R rough,
             G height). Rows are stored bottom-up, so v grows up the picture.
  materials  material name -> photo key. Colour is matched to the table in 03-materials.js
             at load time, so several materials can share one photo.
  cards      foliage cards composed from the leaf photos: c (JPG), a (PNG), row 0 = stem
             end. over: true asks the loader to paint the Rust flower heads on top.
  plants     per plant: its atlas (c, a; rows top-down, glTF uv as they are) and each clump
             as quantised geometry, a near version and a light one.
"""
import argparse
import base64
import io
import json
import math
import os
import sys
import site
import heapq

sys.path.append(site.getusersitepackages())

import numpy as np                      # noqa: E402
from PIL import Image                   # noqa: E402
import cv2                              # noqa: E402
from scipy import ndimage               # noqa: E402

cv2.setNumThreads(4)

ap = argparse.ArgumentParser()
ap.add_argument('--ext', required=True)
ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'pack.js'))
ap.add_argument('--preview')
ap.add_argument('--only', default='')
ARGS = ap.parse_args()
EXT = os.path.abspath(ARGS.ext)
ONLY = set(filter(None, ARGS.only.split(',')))


def want(kind):
    return not ONLY or kind in ONLY


# ---------------------------------------------------------------------------- small tools
def rgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255.0


def load_gray(path):
    """any grayscale file (8 or 16 bit) as float 0..1"""
    im = Image.open(path)
    a = np.asarray(im).astype(np.float32)
    if a.ndim == 3:
        a = a[..., 0]
    top = 65535.0 if (im.mode.startswith('I') or a.max() > 300) else 255.0
    return np.clip(a / top, 0, 1)


def load_rgb(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255.0


def encode(arr, kind, quality=85, sub=2):
    im = Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8))
    out = io.BytesIO()
    if kind == 'jpg':
        im.save(out, 'JPEG', quality=quality, subsampling=sub, optimize=True)
    else:
        im.save(out, 'PNG', optimize=True)
    return base64.b64encode(out.getvalue()).decode()


def resize(a, n, area=True):
    return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if area else cv2.INTER_LINEAR)


def bleed(col, alpha, thresh=0.35):
    """spread the colour of solid texels into the clear ones, so mips never fringe dark"""
    w = np.clip((alpha - 0.02) / max(thresh - 0.02, 1e-3), 0, 1) ** 2
    levels = [(col * w[..., None], w)]
    while min(levels[-1][1].shape) > 1:
        c, ww = levels[-1]
        h2, w2 = max(1, c.shape[0] // 2), max(1, c.shape[1] // 2)
        levels.append((cv2.resize(c, (w2, h2), interpolation=cv2.INTER_AREA).reshape(h2, w2, 3), cv2.resize(ww, (w2, h2), interpolation=cv2.INTER_AREA).reshape(h2, w2)))
    c, ww = levels[-1]
    filled = c / np.maximum(ww[..., None], 1e-6)
    for c, ww in reversed(levels[:-1]):
        up = cv2.resize(filled, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR).reshape(c.shape[0], c.shape[1], 3)
        own = c / np.maximum(ww[..., None], 1e-6)
        k = np.clip(ww * 3.0, 0, 1)[..., None]
        filled = own * k + up * (1 - k)
    keep = (alpha > thresh)[..., None]
    return np.where(keep, col, filled)


# ---------------------------------------------------------------------------- materials
# photo key -> (texture folder, edits)
PHOTOS = {
    'grass': ('leafy_grass', {}),
    'path': ('grass_path_2', {}),
    'mud': ('brown_mud_02', {}),
    'gravel': ('gravel_ground_01', {}),
    'forest': ('forrest_ground_01', {}),
    'soil': ('farm_soil', {}),
    'rock': ('rock_face_03', {'flatten': 0.35}),
    'timber': ('weathered_brown_planks', {'deboard': True, 'flatten': 0.7, 'relief_height': True}),
    'planks': ('old_planks_02', {}),
    'planks_grey': ('wood_planks_grey', {}),
    'plaster': ('white_plaster_02', {'flatten': 0.55}),
    'rubble': ('rustic_stone_wall_02', {}),
    'thatch': ('thatch_roof_angled', {'flatten': 0.5}),
    'bark_oak': ('bark_brown_02', {'flatten': 0.6}),
    'bark_pine': ('pine_bark', {}),
}
MATERIAL_PHOTO = {
    'grass': 'grass', 'dirt': 'path', 'mud': 'mud', 'pebbles': 'gravel', 'forest_floor': 'forest', 'soil_furrow': 'soil', 'rock': 'rock',
    'log': 'timber', 'beam': 'timber', 'plank': 'planks', 'plank_dark': 'planks_grey',
    'daub_white': 'plaster', 'plaster_white': 'plaster', 'plaster_ochre': 'plaster',
    # shingles are modelled one by one on the cabin, so they take a weathered wood face
    'stone_rubble': 'rubble', 'stone_block': 'rubble', 'thatch': 'thatch', 'shingle': 'planks_grey', 'tile_red': 'thatch', 'hay': 'thatch',
    'bark_oak': 'bark_oak', 'bark_spruce': 'bark_pine',
}
# the ground is what the owner looks at closest: it gets the most bytes
COLOUR_Q = {'grass': 88, 'path': 88, 'mud': 86, 'gravel': 86, 'forest': 86, 'soil': 86, 'rock': 86}
NORMAL_Q = {'grass': 82, 'path': 84, 'mud': 82, 'gravel': 82, 'forest': 82, 'soil': 80, 'rock': 82}


def flatten_light(col, amount):
    """take out broad blotches that would give the tiling away"""
    lum = col @ np.array([0.299, 0.587, 0.114], np.float32)
    big = ndimage.gaussian_filter(lum, 60, mode='wrap')
    gain = (lum.mean() / np.maximum(big, 1e-3)) ** amount
    return np.clip(col * gain[..., None], 0, 1)


def deboard(maps):
    """stretch each board over its gaps and cross-fade them: one unbroken weathered face"""
    d = maps[0]
    lum = d @ np.array([0.299, 0.587, 0.114], np.float32)
    row = np.median(lum, axis=1)
    base = ndimage.median_filter(row, 41, mode='wrap')
    dip = (base - row) / np.maximum(base, 1e-3)
    peaks = []
    for y in range(len(row)):
        if dip[y] > 0.16 and dip[y] == max(dip[(y + k) % len(row)] for k in range(-12, 13)):
            if not peaks or y - peaks[-1] > 28:
                peaks.append(y)
    if len(peaks) < 3:
        print('   (no board gaps found, left as is)')
        return maps
    h = d.shape[0]
    pad, fade = 7, 11
    out_maps = []
    for m in maps:
        acc = np.zeros_like(m, np.float32)
        wsum = np.zeros((h,) + (1,) * (m.ndim - 1), np.float32)
        for i, a in enumerate(peaks):
            b = peaks[(i + 1) % len(peaks)]
            if b <= a:
                b += h
            ys = np.arange(a - fade, b + fade)
            t = (ys - (a - fade)) / float(len(ys) - 1)
            src = (a + pad) + t * ((b - pad) - (a + pad))
            i0 = np.floor(src).astype(int)
            f = (src - i0).reshape((-1,) + (1,) * (m.ndim - 1))
            piece = m[i0 % h] * (1 - f) + m[(i0 + 1) % h] * f
            w = np.clip(np.minimum(ys - (a - fade) + 1, (b + fade) - ys) / float(2 * fade), 0, 1).reshape((-1,) + (1,) * (m.ndim - 1))
            np.add.at(acc, ys % h, piece * w)
            np.add.at(wsum, ys % h, w)
        out_maps.append(acc / np.maximum(wsum, 1e-5))
    print(f'   removed {len(peaks)} board gaps')
    return out_maps


def height_from_normals(n):
    """integrate a tiling normal map (Frankot-Chellappa); n in -1..1, +y up the picture"""
    gx = -n[..., 0] / np.maximum(n[..., 2], 0.25)
    gy = n[..., 1] / np.maximum(n[..., 2], 0.25)   # rows grow downwards
    H, W = gx.shape
    fx = np.fft.fftfreq(W)[None, :] * 2 * math.pi
    fy = np.fft.fftfreq(H)[:, None] * 2 * math.pi
    den = fx * fx + fy * fy
    den[0, 0] = 1
    Z = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den
    Z[0, 0] = 0
    z = np.real(np.fft.ifft2(Z)).astype(np.float32)
    return z - ndimage.gaussian_filter(z, 70, mode='wrap')


def build_photos():
    out = {}
    for key, (folder, edits) in PHOTOS.items():
        base = f'{EXT}/textures/{folder}/{folder}'
        d = load_rgb(base + '_diff_1k.jpg')
        n = load_rgb(base + '_nor_gl_1k.jpg')
        r = load_gray(base + '_rough_1k.jpg')
        h = load_gray(base + '_disp_1k.jpg')
        if edits.get('deboard'):
            d, n, r, h = deboard([d, n, r, h])
        if edits.get('flatten'):
            d = flatten_light(d, edits['flatten'])
        if h.std() < 0.04 or edits.get('relief_height'):
            nv = n * 2 - 1
            h = height_from_normals(nv)
        lo, hi = np.percentile(h, [1.0, 99.0])
        h = np.clip(h, lo, hi)
        h = np.clip(0.55 + (h - h.mean()) / max(h.std(), 1e-4) * 0.165, 0, 1)
        d, n, r, h = (np.ascontiguousarray(m[::-1]) for m in (d, n, r, h))
        rh = np.dstack([resize(r, 512), resize(h, 512), np.zeros((512, 512), np.float32)])
        out[key] = {'d': encode(d, 'jpg', COLOUR_Q.get(key, 80), 2), 'n': encode(n, 'jpg', NORMAL_Q.get(key, 80), 0), 'rh': encode(rh, 'jpg', 82, 0)}
        print(f"  photo {key:12s} <- {folder:24s} {sum(len(v) for v in out[key].values()) // 1024} KB")
    return out


# ---------------------------------------------------------------------------- leaf cut-outs
class Sprite:
    """premultiplied RGBA, upright: the base at the bottom, the tip up"""

    def __init__(self, col, alpha, base=None):
        ys, xs = np.where(alpha > 0.25)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        col, alpha = col[y0:y1, x0:x1], alpha[y0:y1, x0:x1]
        rgba = np.dstack([col * alpha[..., None], alpha]).astype(np.float32)
        rgba = np.pad(rgba, ((2, 2), (2, 2), (0, 0)))
        self.h, self.w = rgba.shape[:2]
        if base is None:
            a = rgba[..., 3]
            low = np.where(a[int(self.h * 0.955) - 2:] > 0.4)[1]
            bx = float(np.median(low)) if len(low) else self.w / 2
            by = self.h - 2.5
        else:
            bx, by = base[0] * self.w, base[1] * self.h
        self.bx, self.by = bx, by
        self.mips = [rgba]
        while min(self.mips[-1].shape[:2]) > 8:
            m = self.mips[-1]
            self.mips.append(cv2.resize(m, (max(1, m.shape[1] // 2), max(1, m.shape[0] // 2)), interpolation=cv2.INTER_AREA))

    def mean(self):
        m = self.mips[0]
        return m[..., :3].sum((0, 1)) / max(m[..., 3].sum(), 1e-4)

    def recolor(self, target, contrast=0.85):
        """bring the average colour to target, keeping veins and mottling"""
        mean = np.maximum(self.mean(), 0.02)
        for i, m in enumerate(self.mips):
            a = m[..., 3:4]
            c = m[..., :3] / np.maximum(a, 1e-4)
            c = (mean + (c - mean) * contrast) * (target / mean)
            self.mips[i] = np.dstack([np.clip(c, 0, 1) * a, a]).astype(np.float32)
        return self


def sheet_parts(folder, min_area=1500, rot=0, sub='leaves'):
    """the separate things lying on one ambientCG sheet, as upright sprites"""
    base = f'{EXT}/{sub}/{folder}/{folder}_1K-JPG'
    col = load_rgb(base + '_Color.jpg')
    a = load_gray(base + '_Opacity.jpg')
    lab, n = ndimage.label(ndimage.binary_dilation(a > 0.45, iterations=2))
    parts = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        mask = lab[sl] == i + 1
        if (a[sl] * mask > 0.45).sum() < min_area:
            continue
        c = col[sl].copy()
        al = a[sl] * mask
        if rot:
            c = np.ascontiguousarray(np.rot90(c, rot))
            al = np.ascontiguousarray(np.rot90(al, rot))
        parts.append((sl[1].start, sl[0].start, c, al))
    parts.sort(key=lambda p: (p[1] // 200, p[0]))
    return [Sprite(c, al) for _, _, c, al in parts]


def strip_of(sprite, width=48):
    """a blade photo pulled straight: every row's own extent resampled to one width"""
    m = sprite.mips[0]
    H = m.shape[0]
    out = np.zeros((H, width, 4), np.float32)
    xs = np.arange(m.shape[1])
    widths = []
    for y in range(H):
        on = np.where(m[y, :, 3] > 0.35)[0]
        if len(on) < 2:
            continue
        x0, x1 = on[0] - 0.5, on[-1] + 0.5
        widths.append(x1 - x0)
        pos = x0 + (np.arange(width) + 0.5) / width * (x1 - x0)
        for k in range(4):
            out[y, :, k] = np.interp(pos, xs, m[y, :, k])
    rows = np.where(out[..., 3].max(1) > 0.3)[0]
    out = out[rows[0]:rows[-1] + 1]
    edge = np.clip(np.minimum(np.arange(width) + 0.7, width - 0.3 - np.arange(width)) / 2.2, 0, 1)
    return out * edge[None, :, None]


def recolor_strip(s, target, contrast=0.8):
    a = s[..., 3:4]
    mean = np.maximum(s[..., :3].sum((0, 1)) / max(a.sum(), 1e-4), 0.02)
    c = s[..., :3] / np.maximum(a, 1e-4)
    c = (mean + (c - mean) * contrast) * (target / mean)
    return np.dstack([np.clip(c, 0, 1) * a, a]).astype(np.float32)


# ---------------------------------------------------------------------------- the card canvas
N = 1024


class Card:
    """premultiplied canvas; card units 0..1, y up from the stem end"""

    def __init__(self):
        self.p = np.zeros((N, N, 4), np.float32)

    def put(self, patch, x0, y0, under=False):
        h, w = patch.shape[:2]
        cx0, cy0 = max(x0, 2), max(y0, 2)
        cx1, cy1 = min(x0 + w, N - 2), min(y0 + h, N)
        if cx1 <= cx0 or cy1 <= cy0:
            return
        s = patch[cy0 - y0:cy1 - y0, cx0 - x0:cx1 - x0]
        d = self.p[cy0:cy1, cx0:cx1]
        if under:
            d += s * (1 - d[..., 3:4])
        else:
            d *= (1 - s[..., 3:4])
            d += s

    def stamp(self, sp, x, y, ang, length, wide=1.0, tint=(1, 1, 1), flip=False, under=False):
        """a sprite with its base at (x, y), pointing along ang, `length` long"""
        target_px = length * N
        level = 0
        while level + 1 < len(sp.mips) and sp.mips[level + 1].shape[0] > target_px * 1.15:
            level += 1
        m = sp.mips[level]
        sh, sw = m.shape[:2]
        sy_, sx_ = sh / sp.h, sw / sp.w
        bx, by = sp.bx * sx_, sp.by * sy_
        k = length * N / sh
        dx, dy = math.cos(ang), math.sin(ang)
        rx, ry = math.sin(ang), -math.cos(ang)
        w_ = wide * (-1 if flip else 1)
        A = np.array([[k * w_ * rx, -k * dx, x * N + k * (by * dx - bx * w_ * rx)],
                      [-k * w_ * ry, k * dy, (1 - y) * N - k * (by * dy - bx * w_ * ry)]], np.float32)
        cs = np.array([[0, 0, 1], [sw, 0, 1], [0, sh, 1], [sw, sh, 1]], np.float32) @ A.T
        x0, y0 = int(math.floor(cs[:, 0].min())) - 1, int(math.floor(cs[:, 1].min())) - 1
        x1, y1 = int(math.ceil(cs[:, 0].max())) + 1, int(math.ceil(cs[:, 1].max())) + 1
        if x1 - x0 < 2 or y1 - y0 < 2 or x1 - x0 > 2 * N or y1 - y0 > 2 * N:
            return
        A2 = A.copy()
        A2[0, 2] -= x0
        A2[1, 2] -= y0
        patch = cv2.warpAffine(m, A2, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        t = np.array([tint[0], tint[1], tint[2], 1], np.float32)
        self.put(patch * t, x0, y0, under)

    def ribbon(self, pts, widths, tex=None, c0=None, c1=None, tint=(1, 1, 1), shade=0.2, under=False):
        """a curve with width: filled with a straightened blade photo, or with plain colour"""
        P = np.array([[p[0] * N, (1 - p[1]) * N] for p in pts], np.float32)
        W = np.array(widths, np.float32) * N * 0.5
        pad = W.max() + 2
        x0, y0 = int(P[:, 0].min() - pad), int(P[:, 1].min() - pad)
        x1, y1 = int(P[:, 0].max() + pad) + 1, int(P[:, 1].max() + pad) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N), min(y1, N)
        if x1 <= x0 or y1 <= y0:
            return
        gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32) + 0.5, np.arange(y0, y1, dtype=np.float32) + 0.5)
        best = np.full(gx.shape, 1e9, np.float32)
        S = np.zeros(gx.shape, np.float32)
        Q = np.zeros(gx.shape, np.float32)
        COV = np.zeros(gx.shape, np.float32)
        seg = len(P) - 1
        for i in range(seg):
            ex, ey = P[i + 1] - P[i]
            L2 = max(ex * ex + ey * ey, 1e-6)
            m = float(max(W[i], W[i + 1])) + 2
            bx0 = max(int(min(P[i, 0], P[i + 1, 0]) - m) - x0, 0)
            bx1 = min(int(max(P[i, 0], P[i + 1, 0]) + m) + 1 - x0, x1 - x0)
            by0 = max(int(min(P[i, 1], P[i + 1, 1]) - m) - y0, 0)
            by1 = min(int(max(P[i, 1], P[i + 1, 1]) + m) + 1 - y0, y1 - y0)
            if bx1 <= bx0 or by1 <= by0:
                continue
            ax = gx[by0:by1, bx0:bx1] - P[i, 0]
            ay = gy[by0:by1, bx0:bx1] - P[i, 1]
            t = np.clip((ax * ex + ay * ey) / L2, 0, 1)
            qx, qy = ax - ex * t, ay - ey * t
            d = np.sqrt(qx * qx + qy * qy)
            hw = W[i] + (W[i + 1] - W[i]) * t
            side = (ex * ay - ey * ax) / math.sqrt(L2)
            score = d - hw
            sel = score < best[by0:by1, bx0:bx1]
            best[by0:by1, bx0:bx1] = np.where(sel, score, best[by0:by1, bx0:bx1])
            S[by0:by1, bx0:bx1] = np.where(sel, (i + t) / seg, S[by0:by1, bx0:bx1])
            Q[by0:by1, bx0:bx1] = np.where(sel, np.clip(side / np.maximum(hw, 0.6), -1, 1), Q[by0:by1, bx0:bx1])
            COV[by0:by1, bx0:bx1] = np.where(sel, np.clip(hw - d + 0.5, 0, np.minimum(1, hw * 2)), COV[by0:by1, bx0:bx1])
        if tex is not None:
            th, tw = tex.shape[:2]
            mu = ((Q + 1) * 0.5 * (tw - 1)).astype(np.float32)
            mv = ((1 - S) * (th - 1)).astype(np.float32)
            smp = cv2.remap(tex, mu, mv, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            col = smp[..., :3] / np.maximum(smp[..., 3:4], 1e-4)
            cov = COV * np.clip(smp[..., 3] * 1.6, 0, 1)
        else:
            col = c0[None, None, :] + (c1 - c0)[None, None, :] * S[..., None]
            cov = COV
        light = 1.0 - shade * (Q * 0.7 + Q * Q * 0.4)
        col = np.clip(col * light[..., None] * np.array(tint, np.float32), 0, 1)
        self.put(np.dstack([col * cov[..., None], cov]).astype(np.float32), x0, y0, under)

    def ball(self, x, y, rx, ry, col, lit=0.4, under=False):
        r = int(max(rx, ry) * N) + 2
        cx, cy = x * N, (1 - y) * N
        x0, y0 = int(cx) - r, int(cy) - r
        gx, gy = np.meshgrid(np.arange(2 * r + 1) + x0 + 0.5 - cx, np.arange(2 * r + 1) + y0 + 0.5 - cy)
        u, v = gx / (rx * N), gy / (ry * N)
        q = np.sqrt(u * u + v * v)
        cov = np.clip((1 - q) * min(rx, ry) * N + 0.5, 0, 1)
        light = 1 + lit * (-v * 0.7 - u * 0.35 - q * q * 0.45 + 0.2)
        c = np.clip(col[None, None, :] * light[..., None], 0, 1)
        self.put(np.dstack([c * cov[..., None], cov]).astype(np.float32), x0, y0, under)

    def coverage(self):
        return float((self.p[::2, ::2, 3] > 0.5).mean())

    def finish(self, size=512):
        small = cv2.resize(self.p, (size, size), interpolation=cv2.INTER_AREA)
        a = np.clip(small[..., 3], 0, 1)
        col = np.clip(small[..., :3] / np.maximum(a[..., None], 1e-4), 0, 1)
        col = bleed(col.astype(np.float32), a.astype(np.float32))
        # the card's rows run from the stem end upwards
        return np.ascontiguousarray(col[::-1]), np.ascontiguousarray(a[::-1])


class Rng:
    def __init__(self, seed):
        self.r = np.random.RandomState(seed)

    def f(self, a=0.0, b=1.0):
        return float(a + (b - a) * self.r.random_sample())

    def sym(self, a):
        return self.f(-a, a)

    def bell(self):
        return (self.f() + self.f() + self.f()) * 0.6667 - 1.0

    def i(self, n):
        return int(self.r.randint(0, n))

    def pick(self, seq):
        return seq[self.i(len(seq))]

    def chance(self, p):
        return self.f() < p


UP, DOWN = math.pi / 2, -math.pi / 2


def toward(a, b, t):
    d = (b - a) % (2 * math.pi)
    if d > math.pi:
        d -= 2 * math.pi
    return a + d * t


class Curve:
    def __init__(self, a, b, c):
        self.a, self.b, self.c = a, b, c

    @staticmethod
    def new(a, ang, length, curve):
        b = (a[0] + math.cos(ang) * length * 0.5, a[1] + math.sin(ang) * length * 0.5)
        c = (b[0] + math.cos(ang + curve) * length * 0.5, b[1] + math.sin(ang + curve) * length * 0.5)
        return Curve(a, b, c)

    def at(self, t):
        u = 1 - t
        return (u * u * self.a[0] + 2 * u * t * self.b[0] + t * t * self.c[0], u * u * self.a[1] + 2 * u * t * self.b[1] + t * t * self.c[1])

    def heading(self, t):
        u = 1 - t
        return math.atan2(u * (self.b[1] - self.a[1]) + t * (self.c[1] - self.b[1]), u * (self.b[0] - self.a[0]) + t * (self.c[0] - self.b[0]))

    def fit(self, m):
        for _ in range(10):
            if all(m < p[0] < 1 - m and -0.02 < p[1] < 1 - m for p in (self.at(0.5), self.at(0.75), self.at(1.0))):
                break
            self.b = (self.a[0] + (self.b[0] - self.a[0]) * 0.9, self.a[1] + (self.b[1] - self.a[1]) * 0.9)
            self.c = (self.a[0] + (self.c[0] - self.a[0]) * 0.9, self.a[1] + (self.c[1] - self.a[1]) * 0.9)
        return self

    def draw(self, card, w0, w1, col, n=10, under=False):
        pts = [self.at(i / (n - 1)) for i in range(n)]
        card.ribbon(pts, [w0 + (w1 - w0) * i / (n - 1) for i in range(n)], c0=col * 0.9, c1=col * 1.15, shade=0.3, under=under)


def fit_len(x, y, ang, length, margin=0.02):
    """shorten (then turn inwards) until the tip stays on the card"""
    a, l = ang, length
    for k in range(9):
        tx, ty = x + math.cos(a) * l, y + math.sin(a) * l
        if margin < tx < 1 - margin and 0.0 < ty < 1 - margin:
            break
        if k < 3:
            l *= 0.86
        else:
            a = toward(a, math.atan2(0.5 - y, 0.5 - x), 0.35)
    return a, l


def blade_path(x, y, ang, length, curve, k=9):
    pts = [(x, y)]
    step = length / (k - 1)
    for i in range(1, k):
        a = ang + curve * ((i - 0.5) / (k - 1)) ** 1.3
        pts.append((pts[-1][0] + math.cos(a) * step, pts[-1][1] + math.sin(a) * step))
    return pts


def fit_blade(x, y, ang, length, curve, margin=0.016):
    l = length
    for _ in range(14):
        if all(margin < px < 1 - margin and py < 1 - margin and py > -0.04 for px, py in blade_path(x, y, ang, l, curve)):
            break
        l *= 0.89
    return l


def tint_of(rng, light, warm=0.0):
    w = rng.sym(0.06) + warm
    return (light * (1 + w), light, light * (1 - 1.3 * w))


# ------------------------------------------------------------------- broadleaf sprays
def fan_spray(rng, spec, limbs, reach, twigs):
    items = []
    trunk = Curve.new((0.5, -0.012), UP + rng.sym(0.12), 0.34, rng.sym(0.25))
    items.append((0.34, 'limb', (trunk, 0.021, 0.011)))
    depth = [(i + 0.5) / limbs for i in range(limbs)]
    rng.r.shuffle(depth)

    def leaf(frm, ang, d, scale=1.0):
        ang = toward(ang, DOWN, spec['droop'] * rng.f(0.4, 1.0))
        pl = spec['petiole'] * rng.f(0.6, 1.4)
        base = (frm[0] + math.cos(ang) * pl, frm[1] + math.sin(ang) * pl)
        length = spec['len'] * scale * rng.f(0.74, 1.22)
        a, l = fit_len(base[0], base[1], ang, length)
        dd = min(max(d + rng.sym(0.1), 0), 1)
        items.append((dd, 'leaf', (frm, base, a + rng.sym(0.14), l, dd)))

    def dress(tw, t0, d, length):
        count = max(1, int(math.ceil(length * (1 - t0) / spec['spacing'])))
        side = 1 if rng.chance(0.5) else -1
        for i in range(count):
            t = t0 + (1 - t0) * (i + rng.f() * 0.7) / count
            t = min(t, 1.0)
            leaf(tw.at(t), tw.heading(t) + side * rng.f(0.55, 1.35), d)
            side = -side
        end, h = tw.at(1.0), tw.heading(1.0)
        for k in range(3):
            leaf(end, h + (k - 1) * 0.75 + rng.sym(0.2), d + 0.04, 0.9)

    for i in range(limbs):
        f = (i + 0.5) / limbs
        ang = 0.16 + f * (math.pi - 0.32) + rng.sym(0.16)
        upness = math.sin(ang)
        t0 = min(max(0.16 + 0.84 * upness + rng.sym(0.14), 0.12), 1.0)
        frm = trunk.at(t0)
        goal = (0.5 + math.cos(ang) * 0.43 * reach * rng.f(0.7, 1.1), 0.4 + upness * 0.5 * reach * rng.f(0.64, 1.1))
        vx, vy = goal[0] - frm[0], goal[1] - frm[1]
        length = max(math.hypot(vx, vy), 0.12)
        lift = rng.f(-0.1, 0.5) * (1 if math.cos(ang) > 0 else -1)
        limb = Curve.new(frm, math.atan2(vy, vx) + lift * 0.5, length, -lift).fit(0.07)
        d = depth[i]
        items.append((d - 0.03, 'limb', (limb, 0.0095, 0.0027)))
        dress(limb, 0.32, d, length)
        side = 1 if rng.chance(0.5) else -1
        for k in range(twigs):
            t = 0.2 + 0.65 * (k + rng.f()) / twigs
            sl = rng.f(0.09, 0.2) * (1.05 - t * 0.4) * reach
            sub = Curve.new(limb.at(t), limb.heading(t) + side * rng.f(0.55, 1.15), sl, -side * rng.f(0, 0.5)).fit(0.06)
            sd = min(max(d + rng.sym(0.16), 0), 1)
            items.append((sd - 0.03, 'limb', (sub, 0.005, 0.002)))
            dress(sub, 0.18, sd, sl)
            side = -side
    return items


def paint_spray(card, rng, items, spec, target):
    leaves = spec['sprites']
    twig = spec['twig']
    placed = []
    items = sorted(items, key=lambda it: it[0])
    for d, kind, v in items:
        if kind == 'limb':
            tw, w0, w1 = v
            tw.draw(card, w0, w1, twig * (0.72 + 0.45 * max(d, 0)))
        elif kind == 'leaf':
            frm, base, a, l, dd = v
            light = (0.54 + 0.62 * dd) * rng.f(0.72, 1.32)
            card.ribbon([frm, base], [0.0036, 0.0028], c0=twig * 1.1, c1=twig * 1.5, shade=0.2)
            sp = rng.pick(leaves)
            # leaves turn every way: some are seen almost edge on
            wide = spec['wide'] * (rng.f(0.34, 0.62) if rng.chance(0.2) else rng.f(0.78, 1.12))
            card.stamp(sp, base[0], base[1], a, l, wide, tint_of(rng, light), flip=rng.chance(0.5))
            placed.append((base, a, l))
        elif kind == 'fruit':
            x, y, r, col = v
            card.ball(x, y, r, r * 0.95, col, 0.55)
            card.ball(x - r * 0.3, y + r * 0.32, r * 0.2, r * 0.16, np.minimum(col * 1.5 + 0.12, 1), 0.1)
    for _ in range(60):
        if card.coverage() >= target or not placed:
            break
        for _ in range(14):
            base, a, l = placed[rng.i(len(placed))]
            x = min(max(base[0] + rng.sym(0.07), 0.04), 0.96)
            y = max(base[1] + rng.sym(0.07), 0.07)
            a2, l2 = fit_len(x, y, a + rng.sym(1.4), l * rng.f(0.8, 1.05))
            card.stamp(rng.pick(leaves), x, y, a2, l2, spec['wide'] * rng.f(0.7, 1.1), tint_of(rng, rng.f(0.5, 0.68), -0.03), flip=rng.chance(0.5), under=True)


def strands(card, rng, spec, count, leaf_len, step, wide):
    """long thin twigs the height of the card, strung with leaves"""
    twig = spec['twig']
    todo = []
    for i in range(count):
        f = (i + 0.5) / count
        end = (0.24 + 0.52 * f + rng.sym(0.045), rng.f(0.88 if i % 2 == 0 else 0.7, 0.97))
        mid = (0.5 + (end[0] - 0.5) * rng.f(0.9, 1.4), rng.f(0.28, 0.46))
        tw = Curve((0.5 + rng.sym(0.015), -0.012), mid, end)
        d = rng.f()
        subs = [(tw, d, 0.055, True)]
        for _ in range(3):
            t = rng.f(0.2, 0.74)
            side = 1 if rng.chance(0.5) else -1
            sub = Curve.new(tw.at(t), tw.heading(t) + side * rng.f(0.3, 0.65), rng.f(0.14, 0.28), -side * rng.f(0.1, 0.4)).fit(0.07)
            subs.append((sub, min(max(d + rng.sym(0.2), 0), 1), 0.1, False))
        for tw_, dd, t0, main in subs:
            todo.append((dd - 0.05, 'twig', (tw_, 0.0066 if main else 0.004)))
            n = int((1.05 if main else 0.23) * (1 - t0) / step)
            side = 1
            for j in range(n):
                s = min(t0 + (1 - t0) * (j + rng.f() * 0.8) / max(n, 1), 1.0)
                a = tw_.heading(s) + side * (rng.f(0.22, 0.8) if spec['kind'] == 'willow' else rng.f(0.4, 1.3))
                side = -side
                todo.append((min(max(dd + rng.sym(0.14), 0), 1), 'leaf', (tw_.at(s), a)))
            todo.append((dd, 'leaf', (tw_.at(1.0), tw_.heading(1.0))))
    todo.sort(key=lambda it: it[0])
    for d, kind, v in todo:
        if kind == 'twig':
            tw_, w = v
            tw_.draw(card, w, 0.002, twig * (0.75 + 0.4 * max(min(d, 1), 0)))
        else:
            p, a = v
            pl = 0.005 if spec['kind'] == 'willow' else 0.011
            base = (p[0] + math.cos(a) * pl, p[1] + math.sin(a) * pl)
            a, l = fit_len(base[0], base[1], a, leaf_len * rng.f(0.76, 1.24))
            card.ribbon([p, base], [0.0026, 0.0022], c0=twig, c1=twig * 1.5, shade=0.1)
            card.stamp(rng.pick(spec['sprites']), base[0], base[1], a, l, wide * rng.f(0.7, 1.12), tint_of(rng, (0.6 + 0.52 * d) * rng.f(0.88, 1.14)), flip=rng.chance(0.5))


def willow_crown(card, rng, spec):
    twig = spec['twig']
    trunk = Curve.new((0.5, -0.012), UP, 0.42, rng.sym(0.2))
    trunk.draw(card, 0.019, 0.01, twig)
    wands = []
    for i in range(34):
        frm = trunk.at(rng.f(0.4, 1.0))
        side = 1 if i % 2 == 0 else -1
        top = (0.5 + side * rng.f(0.04, 0.36), rng.f(0.6, 0.95))
        end = (min(max(top[0] + side * rng.f(0.02, 0.13), 0.07), 0.93), max(top[1] - rng.f(0.22, 0.6), 0.08))
        wands.append((rng.f(), Curve(frm, (frm[0] + (top[0] - frm[0]) * 0.9, top[1] + 0.06), end)))
    for d, w in sorted(wands, key=lambda it: it[0]):
        w.draw(card, 0.0045, 0.0018, twig * (0.75 + 0.4 * d))
        for j in range(36):
            t = min(0.1 + 0.9 * (j + rng.f()) / 36, 1.0)
            p = w.at(t)
            side = 1 if j % 2 == 0 else -1
            a = toward(w.heading(t) + side * rng.f(0.4, 0.95), DOWN, rng.f(0.2, 0.6))
            a, l = fit_len(p[0], p[1], a, rng.f(0.06, 0.096))
            card.stamp(rng.pick(spec['sprites']), p[0], p[1], a, l, rng.f(0.9, 1.35), tint_of(rng, (0.55 + 0.52 * d) * rng.f(0.88, 1.14)), flip=rng.chance(0.5))


# ------------------------------------------------------------------- conifers
def spruce_twig(card, rng, needles, tw, length, needle, twig, light, fresh):
    """short stiff needles bristling along a twig, forward and to both sides"""
    tw.draw(card, 0.0056, 0.0022, twig * light, 7)
    n = int(length / 0.0062) + 2
    for i in range(n):
        t = min((i + rng.f() * 0.7) / n, 1.0)
        p, h = tw.at(t), tw.heading(t)
        for side in (-1, 1):
            a = h + side * rng.f(0.45, 1.2)
            l = needle * rng.f(0.62, 1.2) * (1 - 0.3 * max(0.0, (t - 0.75) / 0.25))
            tint = tint_of(rng, light * rng.f(0.8, 1.2))
            if fresh and t > 0.8:
                tint = (tint[0] * 1.5, tint[1] * 1.45, tint[2] * 1.05)
            l = fit_blade(p[0], p[1], a, l, 0.0)
            card.ribbon(blade_path(p[0], p[1], a, l, -side * rng.f(0, 0.25), 4), [0.0054, 0.0056, 0.0046, 0.0022], tex=rng.pick(needles), tint=tint, shade=0.06)


def spruce_bough(card, rng, needles, twig, tip):
    """a bough seen flat: leader up the middle, drooping side branches thick with needles"""
    stem = Curve.new((0.5, -0.012), UP + rng.sym(0.05), 0.96, rng.sym(0.1))
    pairs = 12 if tip else 15
    wide = 0.43 if tip else 0.47
    for layer in range(2):
        light = 0.64 if layer == 0 else 1.0
        count = pairs * 2 // 3 if layer == 0 else pairs
        if layer == 1:
            stem.draw(card, 0.019, 0.004, twig)
        for i in range(count):
            f = (i + (0.5 if layer == 0 else 0.0) + rng.sym(0.25)) / count
            t = 0.03 + 0.9 * min(max(f, 0), 1)
            for side in (-1, 1):
                length = wide * (1 - t) ** 0.74 * rng.f(0.7, 1.12) + 0.04
                length *= (0.7 + 0.3 * min(t / 0.18, 1))
                a = stem.heading(t) + side * (rng.f(0.95, 1.3) if tip else rng.f(0.85, 1.2))
                curve = side * rng.f(0.3, 0.9) if tip else -side * rng.f(0.05, 0.45)
                br = Curve.new(stem.at(t), a, length, curve).fit(0.028)
                spruce_twig(card, rng, needles, br, length, 0.036 if not tip else 0.033, twig, light, layer == 1)
                if length > 0.16:
                    for k in range(3):
                        u = 0.22 + 0.22 * k + rng.sym(0.06)
                        s2 = 1 if (k + i) % 2 == 0 else -1
                        l2 = length * rng.f(0.2, 0.36)
                        sub = Curve.new(br.at(u), br.heading(u) + s2 * rng.f(0.6, 1.05), l2, -s2 * 0.2).fit(0.028)
                        spruce_twig(card, rng, needles, sub, l2, 0.028, twig, light * 0.94, layer == 1)
    top = Curve.new(stem.at(0.86), stem.heading(0.9), 0.12, 0.0).fit(0.02)
    spruce_twig(card, rng, needles, top, 0.12, 0.032, twig, 1.06, True)


def pine(card, rng, needles, twig, flat):
    cy, rx, ry, brushes = (0.6, 0.39, 0.27, 34) if flat else (0.56, 0.36, 0.33, 30)
    trunk = Curve.new((0.5, -0.012), UP + rng.sym(0.15), cy * 0.7, rng.sym(0.3))
    spots = []
    for i in range(brushes):
        a = i * 2.399 + rng.sym(0.25)
        r = math.sqrt((i + 0.5) / brushes) * rng.f(0.85, 1.12)
        spots.append(((0.5 + math.cos(a) * r * rx, cy + math.sin(a) * r * ry), rng.f()))
    spots.sort(key=lambda s: s[1])
    trunk.draw(card, 0.022, 0.012, twig)
    for p, d in spots:
        frm = trunk.at(rng.f(0.5, 1.0))
        limb = Curve(frm, (frm[0] + (p[0] - frm[0]) * 0.55, frm[1] + (p[1] - frm[1]) * 0.2), p)
        limb.draw(card, 0.009, 0.004, twig * (0.65 + 0.45 * d))
        direction = toward(math.atan2(p[1] - frm[1], p[0] - frm[0]), UP, 0.45) + rng.sym(0.35)
        radius = rng.f(0.1, 0.14)
        light = 0.62 + 0.55 * d
        shoot = Curve.new((p[0] - math.cos(direction) * radius * 0.5, p[1] - math.sin(direction) * radius * 0.5), direction, radius * 0.7, rng.sym(0.3))
        shoot.draw(card, 0.0075, 0.004, twig * light)
        for k in range(88):
            t = math.sqrt(rng.f())
            q = shoot.at(t)
            spread = rng.bell() * 2.1
            a = shoot.heading(t) + spread
            length = radius * rng.f(0.55, 1.1) * (1 - 0.08 * abs(spread))
            curve = rng.sym(0.4)
            length = fit_blade(q[0], q[1], a, length, curve)
            path = blade_path(q[0], q[1], a, length, curve, 5)
            card.ribbon(path, [0.0054, 0.0056, 0.0052, 0.0042, 0.0022], tex=rng.pick(needles), tint=tint_of(rng, light * rng.f(0.8, 1.22) * (0.84 + 0.3 * k / 88)), shade=0.08)
    for _ in range(3):
        p = spots[len(spots) - 1 - rng.i(8)][0]
        a = DOWN + rng.sym(0.8)
        for k in range(22):
            u = k / 22
            w = math.sin(math.pi * (u * 0.9 + 0.05))
            card.ball(p[0] + math.cos(a) * u * 0.06 + rng.sym(0.012) * w, p[1] + math.sin(a) * u * 0.06, 0.008 * w + 0.003, 0.005, rgb(0x6a4c2e) * rng.f(0.7, 1.2), 0.4)


# ------------------------------------------------------------------- grasses and herbs
def bunch(card, rng, strips, count, spread, lmin, lmax, wmin, wmax, droop, light0, light1, dry=0.0, dry_strips=None, y0=-0.012):
    for i in range(count):
        d = i / max(count, 1)
        x = 0.5 + rng.bell() * spread
        ang = UP - (x - 0.5) * 1.25 + rng.bell() * 0.42
        length = (lmin + (lmax - lmin) * rng.f() ** 0.9) * (1 - abs(x - 0.5) * 0.5)
        lean = 1 if ang > UP else -1
        curve = lean * rng.f() * rng.f() * droop + rng.sym(0.18)
        width = rng.f(wmin, wmax)
        tex = rng.pick(dry_strips) if (dry_strips is not None and rng.chance(dry)) else rng.pick(strips)
        length = fit_blade(x, y0, ang, length, curve)
        path = blade_path(x, y0, ang, length, curve, 10)
        widths = [width * (0.75 if k == 0 else (1.0 - 0.85 * max(0, k / 9 - 0.45) / 0.55)) for k in range(10)]
        light = (light0 + (light1 - light0) * d) * rng.f(0.86, 1.15)
        card.ribbon(path, widths, tex=tex, tint=tint_of(rng, light), shade=0.18 if rng.chance(0.5) else -0.18)


def stand(card, rng, sprite, x, height, lean, light, wide=1.0, tint=None, y0=-0.012):
    """one photographed seed stalk standing in the tuft"""
    ang = UP - lean + rng.sym(0.05)
    ang, length = fit_len(x, y0, ang, height, 0.025)
    card.stamp(sprite, x, y0, ang, length, wide, tint if tint else tint_of(rng, light), flip=rng.chance(0.5))


def stem(card, rng, x, h, col, strips=None, leaves=None, n_leaves=3):
    x0 = 0.5 + (x - 0.5) * 0.45
    tw = Curve((x0, -0.012), (x0 + (x - x0) * 0.35 + rng.sym(0.05), h * 0.56), (x, h))
    tw.draw(card, 0.0072, 0.0044, col)
    if leaves:
        for _ in range(n_leaves):
            t = rng.f(0.15, 0.72)
            p = tw.at(t)
            side = 1 if rng.chance(0.5) else -1
            a, l = fit_len(p[0], p[1], tw.heading(t) + side * rng.f(0.4, 1.0), rng.f(0.045, 0.1))
            card.stamp(rng.pick(leaves), p[0], p[1], a, l, rng.f(0.3, 0.6), tint_of(rng, rng.f(0.85, 1.15)))
    return (x, h), tw.heading(1.0)


def herbage(card, rng, L, grass=64, leaves=30, light=1.0):
    bunch(card, rng, L['blades'], grass, 0.22, 0.14, 0.5, 0.008, 0.016, 1.7, 0.6 * light, 1.0 * light, 0.14, L['blades_dry'])
    for _ in range(leaves):
        x = 0.5 + rng.bell() * 0.28
        y = rng.f(0.02, 0.26)
        a = UP + rng.sym(1.45)
        a, l = fit_len(x, y, a, rng.f(0.07, 0.16))
        stalk_col = rgb(0x4a5620) * rng.f(0.75, 1.1)
        card.ribbon([(0.5 + (x - 0.5) * 0.7, -0.012), (x, y)], [0.005, 0.004], c0=stalk_col * 0.7, c1=stalk_col, shade=0.1)
        card.stamp(rng.pick(L['herbs']), x, y, a, l, rng.f(0.6, 1.0), tint_of(rng, rng.f(0.72, 1.08) * light), flip=rng.chance(0.5))


def front_grass(card, rng, L, count=22):
    bunch(card, rng, L['blades'], count, 0.24, 0.12, 0.34, 0.008, 0.014, 1.9, 0.95, 1.12, 0.1, L['blades_dry'])


# ---------------------------------------------------------------------------- the cards
def leaf_library():
    L = {}

    def set_of(name, rot=0, colour=None, contrast=0.8, min_area=1500, sub='leaves'):
        parts = sheet_parts(name, min_area, rot, sub)
        if colour is not None:
            for p in parts:
                p.recolor(rgb(colour), contrast)
        return parts

    L['oak'] = set_of('LeafSet016', 0, 0x445322, 1.25)
    L['linden'] = set_of('LeafSet023', 1, 0x4d6026, 0.9)
    L['birch'] = set_of('LeafSet024', 0, 0x526228, 1.2)
    L['apple'] = set_of('LeafSet018', 0, 0x405224, 0.75)
    L['willow'] = set_of('LeafSet013', 0, 0x657148, 0.45)
    L['willow_pale'] = set_of('LeafSet013', 0, 0x7f8a62, 0.4)
    L['hazel'] = set_of('LeafSet014', 0, 0x435522, 0.85) + set_of('LeafSet022', 0, 0x394b20, 0.55)
    L['sprigs'] = set_of('LeafSet019', -1, 0x25362a, 0.9, 4000)
    L['herbs'] = set_of('LeafSet022', 0, 0x45581f, 0.6)[1:3] + set_of('LeafSet014', 0, 0x4a5c22, 0.8)[:2] + set_of('LeafSet026', 1, 0x506224, 0.8)[:3]
    L['dock'] = set_of('LeafSet026', 1, 0x465a22, 0.85)
    L['panicles'] = set_of('Foliage002', 0, None, 1, 900, 'leaves')
    L['grassplants'] = set_of('Foliage003', 0, None, 1, 900, 'leaves')
    long_blades = [s for s in sheet_parts('Foliage001', 1500, 0) if s.w < s.h * 0.16]
    short_blades = [s for s in sheet_parts('Foliage006', 900, 0) if s.w < s.h * 0.16]
    raw = [strip_of(s) for s in long_blades + short_blades]
    greens = [0x4c5c22, 0x5a6a27, 0x69762e, 0x3f501e, 0x737c36, 0x4f5f38]
    L['blades'] = [recolor_strip(s, rgb(greens[i % len(greens)]), 0.75) for i, s in enumerate(raw)] + [recolor_strip(s, rgb(greens[(i + 3) % len(greens)]), 0.75) for i, s in enumerate(raw[:6])]
    straws = [0x9a8650, 0xb29e68, 0x84703f, 0xc3b17e, 0x76633a]
    L['blades_dry'] = [recolor_strip(s, rgb(straws[i % len(straws)]), 0.6) for i, s in enumerate(raw)]
    L['needles'] = [recolor_strip(raw[i], rgb(c), 0.6) for i, c in enumerate([0x2c3f2e, 0x364a33, 0x43593a, 0x2a3a2c, 0x3b503f])]
    L['spruce_needles'] = [recolor_strip(raw[i + 5], rgb(c), 0.6) for i, c in enumerate([0x1b2b1f, 0x243726, 0x2e442c, 0x172419, 0x374d31])]
    print('  leaf photos:', {k: len(v) for k, v in L.items()})
    return L


def plant_atlas(name):
    base = f'{EXT}/plants/{name}/textures/{name}'
    return load_rgb(base + '_diff_1k.jpg'), load_gray(base + '_alpha_1k.png')


def atlas_parts(name, boxes=None, min_area=1500, pick=None, base=None):
    """cut-outs from a plant scan's atlas, inside boxes given in 0..1 (x0, y0, x1, y1)"""
    col, a = plant_atlas(name)
    out = []
    if boxes:
        for bx in boxes:
            x0, y0, x1, y1 = [int(v * 1024) for v in bx]
            c, al = col[y0:y1, x0:x1], a[y0:y1, x0:x1]
            lab, n = ndimage.label(ndimage.binary_dilation(al > 0.5, iterations=3))
            if n == 0:
                continue
            sizes = ndimage.sum(al > 0.5, lab, range(1, n + 1))
            k = int(np.argmax(sizes)) + 1
            out.append(Sprite(c, al * (lab == k), base))
        return out
    lab, n = ndimage.label(ndimage.binary_dilation(a > 0.5, iterations=2))
    for i, sl in enumerate(ndimage.find_objects(lab)):
        mask = lab[sl] == i + 1
        area = (a[sl] * mask > 0.5).sum()
        if area < min_area:
            continue
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        mean = (col[sl] * (a[sl] * mask)[..., None]).sum((0, 1)) / max((a[sl] * mask).sum(), 1)
        if pick and not pick(w, h, mean, area):
            continue
        out.append(Sprite(col[sl], a[sl] * mask, base))
    return out


def build_cards(L):
    cards = {}
    over = {}

    def broad(name, sprites, seed, limbs, twigs, target, twig, **kw):
        spec = {'sprites': sprites, 'twig': rgb(twig), 'len': 0.082, 'wide': 1.0, 'petiole': 0.012, 'droop': 0.12, 'spacing': 0.04}
        spec.update(kw)
        rng = Rng(seed)
        card = Card()
        dense = name.endswith('_dense')
        items = fan_spray(rng, spec, limbs, 1.04 if dense else 1.0, twigs)
        for x, y, r, col in kw.get('fruit', []):
            items.append((rng.f(0.55, 0.9), 'fruit', (x, y, r, rgb(col))))
        paint_spray(card, rng, items, spec, target)
        cards[name] = card

    r0 = Rng(5)
    apples = [(r0.f(0.22, 0.78), r0.f(0.24, 0.76), r0.f(0.019, 0.027), r0.pick([0x93361c, 0x9a7a2a, 0x7f3016, 0x8d8a32])) for _ in range(7)]
    haws = []
    for _ in range(4):
        cx, cy = r0.f(0.24, 0.76), r0.f(0.28, 0.72)
        haws += [(cx + r0.sym(0.026), cy + r0.sym(0.022), r0.f(0.008, 0.0105), 0x6e1d12) for _ in range(7)]
    broad('oak', L['oak'], 11, 5, 3, 0.25, 0x40311e, len=0.108, spacing=0.066, petiole=0.02)
    broad('oak_dense', L['oak'], 12, 6, 3, 0.31, 0x3a2d1c, len=0.103, spacing=0.066, petiole=0.02)
    broad('linden', L['linden'], 21, 4, 2, 0.33, 0x40321f, len=0.175, droop=0.24, petiole=0.034, spacing=0.11)
    broad('linden_dense', L['linden'], 22, 6, 3, 0.32, 0x3a2e1c, len=0.09, droop=0.22, petiole=0.024, spacing=0.062)
    broad('birch', L['birch'], 31, 8, 4, 0.40, 0x34231b, len=0.056, droop=0.45, spacing=0.033, petiole=0.016)
    broad('birch_dense', L['birch'], 32, 10, 5, 0.50, 0x34231b, len=0.052, droop=0.45, spacing=0.035, petiole=0.015)
    broad('apple', L['apple'], 41, 6, 3, 0.29, 0x43331f, len=0.09, spacing=0.062, petiole=0.02, fruit=apples[:4])
    broad('bush', L['hazel'], 51, 4, 2, 0.34, 0x45351f, len=0.19, spacing=0.118, petiole=0.03)

    twig_w = rgb(0x514a2a)
    rng = Rng(71)
    c = Card()
    willow_crown(c, rng, {'sprites': L['willow'], 'twig': twig_w, 'kind': 'willow'})
    cards['willow'] = c
    rng = Rng(72)
    c = Card()
    strands(c, rng, {'sprites': L['willow'] + L['willow_pale'], 'twig': rgb(0x57502c), 'kind': 'willow'}, 7, 0.082, 0.021, 0.95)
    cards['willow_strand'] = c
    rng = Rng(73)
    c = Card()
    strands(c, rng, {'sprites': L['birch'], 'twig': rgb(0x35251c), 'kind': 'birch'}, 6, 0.043, 0.019, 1.0)
    cards['birch_weep'] = c
    # one single birch leaf filling its cell, stalk at the stem end: the birch hangs
    # thousands of these one by one, so no flat card shape ever shows in its crown
    c = Card()
    best = max(L['birch'], key=lambda sp: sp.h * sp.w)
    c.ribbon([(0.5, -0.012), (0.503, 0.07), (0.5, 0.15)], [0.03, 0.022, 0.012], c0=rgb(0x4d5a22), c1=rgb(0x66782a), shade=0.2)
    c.stamp(best, 0.5, 0.11, UP, 0.87, 1.04, (1.0, 1.0, 1.0))
    cards['birch_leaf'] = c

    for name, seed, tip in (('spruce', 81, False), ('spruce_tip', 82, True)):
        c = Card()
        spruce_bough(c, Rng(seed), L['spruce_needles'], rgb(0x35261a), tip)
        cards[name] = c
    for name, seed, flat in (('pine', 91, False), ('pine_clump', 92, True)):
        c = Card()
        pine(c, Rng(seed), L['needles'], rgb(0x59391d), flat)
        cards[name] = c

    # ---- grasses
    stalks = [s for s in L['panicles']]
    straw_stalks = []
    for s in sheet_parts('Foliage002', 900, 0):
        straw_stalks.append(s.recolor(rgb(0xab965c), 0.7))
    gold_stalks = []
    for s in sheet_parts('Foliage002', 900, 0):
        gold_stalks.append(s.recolor(rgb(0xbf9d52), 0.75))
    green_plants = [s.recolor(rgb(0x72743a), 0.8) for s in sheet_parts('Foliage003', 900, 0)]
    dry_plants = [s.recolor(rgb(0xa8925a), 0.7) for s in sheet_parts('Foliage003', 900, 0)]
    for s in stalks:
        s.recolor(rgb(0x8f8650), 0.75)

    rng = Rng(101)
    c = Card()
    bunch(c, rng, L['blades'], 84, 0.2, 0.22, 0.74, 0.009, 0.019, 1.9, 0.52, 0.74, 0.3, L['blades_dry'])
    bunch(c, rng, L['blades'], 66, 0.17, 0.3, 0.92, 0.009, 0.019, 1.7, 0.74, 0.98, 0.2, L['blades_dry'])
    for _ in range(5):
        x = 0.5 + rng.bell() * 0.16
        stand(c, rng, rng.pick(straw_stalks), x, rng.f(0.72, 0.93), (0.5 - x) * 0.5 + rng.sym(0.2), 0.95, rng.f(0.9, 1.3))
    bunch(c, rng, L['blades'], 56, 0.19, 0.18, 0.62, 0.01, 0.02, 2.2, 0.96, 1.14, 0.12, L['blades_dry'])
    cards['grass_tuft'] = c

    rng = Rng(102)
    c = Card()
    for layer in range(3):
        light = [0.62, 0.84, 1.05][layer]
        bunch(c, rng, L['blades_dry'], 52, 0.19, 0.24, 0.86, 0.007, 0.016, 2.6, light * 0.92, light * 1.08, 0.08, L['blades'])
        for _ in range(3):
            x = 0.5 + rng.bell() * 0.17
            stand(c, rng, rng.pick(dry_plants if rng.chance(0.4) else straw_stalks), x, rng.f(0.62, 0.92), (0.5 - x) * 0.5 + rng.sym(0.25), light, rng.f(0.9, 1.25))
    cards['grass_dry'] = c

    rng = Rng(103)
    c = Card()
    bunch(c, rng, L['blades'], 60, 0.2, 0.16, 0.52, 0.008, 0.015, 1.9, 0.6, 0.9, 0.22, L['blades_dry'])
    for i in range(22):
        x = 0.5 + rng.bell() * 0.24
        pool = green_plants if i % 3 == 0 else (straw_stalks if i % 3 == 1 else stalks)
        stand(c, rng, rng.pick(pool), x, rng.f(0.55, 0.97), (0.5 - x) * 0.35 + rng.sym(0.2), 0.74 + 0.4 * i / 22, rng.f(1.0, 1.4))
    bunch(c, rng, L['blades'], 40, 0.2, 0.12, 0.38, 0.009, 0.016, 2.2, 0.9, 1.1, 0.1, L['blades_dry'])
    cards['grass_seed'] = c

    rng = Rng(104)
    c = Card()
    for count, light in ((20, 0.62), (18, 0.84), (15, 1.04)):
        bunch(c, rng, L['blades_dry'], 9, 0.28, 0.24, 0.72, 0.01, 0.018, 2.0, light * 0.9, light * 1.05)
        for i in range(count):
            x = 0.1 + 0.8 * (i + rng.f()) / count
            stand(c, rng, rng.pick(gold_stalks), x, rng.f(0.74, 0.98) * (1 - abs(x - 0.5) * 0.16), (0.5 - x) * 0.2 + rng.sym(0.13), light, rng.f(1.15, 1.55))
    bunch(c, rng, L['blades_dry'], 26, 0.28, 0.08, 0.32, 0.009, 0.015, 1.8, 0.7, 0.92)
    cards['reed_wheat'] = c

    # ---- flowers: photographed leaves and grass; the loader paints the heads over them
    for name, seed in (('flowers_white', 111), ('flowers_red_blue', 112), ('flowers_purple', 113)):
        rng = Rng(seed)
        c = Card()
        herbage(c, rng, L, 76, 34)
        front_grass(c, rng, L, 18)
        cards[name] = c
        over[name] = True

    # ---- yellow: scanned dandelion and celandine flowers on stems
    heads = atlas_parts('dandelion_01', min_area=2500, pick=lambda w, h, m, a: m[0] > 0.55 and m[1] > 0.35 and m[2] < 0.25 and 0.75 < w / h < 1.3, base=(0.5, 0.97))
    small = atlas_parts('celandine_01', min_area=900, pick=lambda w, h, m, a: m[0] > 0.5 and m[1] > 0.4 and m[2] < 0.3 and 0.7 < w / h < 1.4 and a < 12000, base=(0.5, 0.97))
    print('  flower photos: dandelion heads', len(heads), ' celandine', len(small))
    for s in heads + small:
        s.recolor(rgb(0xc8a113), 0.9)
    rng = Rng(114)
    c = Card()
    herbage(c, rng, L, 72, 34)
    col = rgb(0x56651f)
    for i in range(6):
        x = 0.18 + 0.64 * (i + rng.f(0.1, 0.9)) / 6
        h = rng.f(0.54, 0.84) * (1 - abs(x - 0.5) * 0.3)
        p, _ = stem(c, rng, x, h, col * rng.f(0.85, 1.15), leaves=L['dock'])
        for _ in range(13):
            q = (p[0] + rng.bell() * 0.075, p[1] + rng.bell() * 0.028 + 0.015)
            c.ribbon([(p[0], p[1] - 0.09), q], [0.0034, 0.0022], c0=col * 0.8, c1=col, shade=0.1)
            r = rng.f(0.026, 0.038)
            sq = rng.f(0.55, 0.95)
            c.stamp(rng.pick(small or heads), q[0], q[1] - r * sq * 0.5, UP + rng.sym(0.4), r * sq, 1.0 / sq, tint_of(rng, rng.f(0.88, 1.1)))
    for _ in range(9):
        x, h = rng.f(0.15, 0.85), rng.f(0.24, 0.66)
        p, hd = stem(c, rng, x, h, col * rng.f(0.85, 1.15))
        r = rng.f(0.05, 0.075)
        sq = rng.f(0.5, 0.9)
        c.stamp(rng.pick(heads or small), p[0], p[1] - r * sq * 0.45, UP + rng.sym(0.35), r * sq, 1.0 / sq, tint_of(rng, rng.f(0.9, 1.1)))
    front_grass(c, rng, L, 22)
    cards['flowers_yellow'] = c

    # ---- clover: wood sorrel leaflets in threes; the loader adds the flower heads
    trefoils = atlas_parts('shrub_sorrel_01', min_area=20000, pick=lambda w, h, m, a: m[1] > m[0] and 0.75 < w / h < 1.35, base=(0.5, 0.55))
    for s in trefoils:
        s.recolor(rgb(0x47611f), 0.8)
    print('  sorrel leaves', len(trefoils))
    rng = Rng(115)
    c = Card()
    bunch(c, rng, L['blades'], 62, 0.24, 0.14, 0.5, 0.007, 0.013, 1.6, 0.55, 0.85, 0.14, L['blades_dry'])
    for i in range(92):
        d = i / 92
        x = 0.5 + rng.bell() * 0.36
        y = rng.f(0.05, 0.62) * (1 - abs(x - 0.5) * 0.7) + 0.03
        x0 = 0.5 + (x - 0.5) * 0.5
        sc = rgb(0x4c5c22) * rng.f(0.75, 1.1)
        Curve((x0, -0.012), (x0 + (x - x0) * 0.3, y * 0.8), (x, y)).draw(c, 0.0052, 0.0038, sc)
        size = rng.f(0.075, 0.12)
        sq = rng.f(0.42, 0.9)
        c.stamp(rng.pick(trefoils), x, y, UP + rng.sym(math.pi), size * sq, 1.0 / (0.45 + 0.55 * sq), tint_of(rng, (0.6 + 0.55 * d) * rng.f(0.9, 1.1)))
    cards['clover'] = c
    over['clover'] = True

    # ---- fern: scanned fronds fanned from the root
    fronds = atlas_parts('fern_02', min_area=3000, pick=lambda w, h, m, a: h > w * 2.2)
    for s in fronds:
        s.recolor(rgb(0x45601f), 0.9)
    print('  fern fronds', len(fronds))
    rng = Rng(116)
    c = Card()
    order = list(range(11))
    rng.r.shuffle(order)
    for j, i in enumerate(order):
        d = j / 11
        f = (i + 0.5) / 11
        ang = 0.42 + f * (math.pi - 0.84) + rng.sym(0.12)
        length = rng.f(0.62, 0.95) * (0.8 + 0.22 * math.sin(ang))
        x = 0.5 + rng.sym(0.035)
        a, l = fit_len(x, -0.012, ang, length, 0.03)
        c.stamp(rng.pick(fronds), x, -0.012, a, l, rng.f(1.15, 1.7), tint_of(rng, 0.62 + 0.55 * d), flip=rng.chance(0.5))
    cards['fern'] = c

    # ---- nettle: scanned leaves in opposite pairs up several stems
    nleaves = [s.recolor(rgb(0x3f5520), 1.05) for s in sheet_parts('LeafSet014', 1500, 0)]
    print('  nettle leaves', len(nleaves))
    rng = Rng(117)
    c = Card()
    for i in range(7):
        d = i / 7
        x = 0.5 + rng.sym(0.3)
        top = (x + rng.sym(0.08), rng.f(0.52, 0.9) * (1 - abs(x - 0.5) * 0.4))
        x0 = 0.5 + (x - 0.5) * 0.45
        tw = Curve((x0, -0.012), (x + rng.sym(0.05), top[1] * 0.52), top)
        scol = rgb(0x50602a) * (0.7 + 0.45 * d)
        tw.draw(c, 0.011, 0.004, scol)
        for k in range(6):
            t = 0.16 + 0.8 * k / 6
            p = tw.at(t)
            size = (0.21 - 0.12 * t) * rng.f(0.82, 1.18)
            for s in (-1, 1):
                a = rng.f(-0.55, 0.45) if s > 0 else math.pi + rng.f(-0.45, 0.55)
                b = (p[0] + math.cos(a) * 0.02, p[1] + math.sin(a) * 0.02)
                c.ribbon([p, b], [0.0044, 0.0036], c0=scol, c1=scol * 1.2, shade=0.1)
                a, l = fit_len(b[0], b[1], a, size * (1.0 if k % 2 == 0 else 0.74))
                c.stamp(rng.pick(nleaves), b[0], b[1], a, l, rng.f(0.7, 1.0), tint_of(rng, (0.66 + 0.5 * d) * rng.f(0.88, 1.14)), flip=s < 0)
        for k in range(7):
            s = 1 if k % 2 == 0 else -1
            at = tw.at(0.9 + 0.1 * k / 6)
            a, l = fit_len(at[0], at[1], UP - s * rng.f(0.45, 1.5), rng.f(0.055, 0.09))
            c.stamp(rng.pick(nleaves), at[0], at[1], a, l, rng.f(0.65, 0.95), tint_of(rng, (0.74 + 0.5 * d) * rng.f(0.95, 1.15)))
    bunch(c, rng, L['blades'], 26, 0.24, 0.1, 0.34, 0.008, 0.014, 1.8, 0.8, 1.05, 0.2, L['blades_dry'])
    cards['nettle'] = c

    out = {}
    previews = {}
    for name, card in cards.items():
        col, a = card.finish(512)
        out[name] = {'c': encode(col, 'jpg', 86, 2), 'a': encode(a, 'png')}
        if over.get(name):
            out[name]['over'] = 1
        previews[name] = (col, a)
    print(f'  {len(out)} cards, {sum(len(v["c"]) + len(v["a"]) for v in out.values()) // 1024} KB')
    return out, previews


# ---------------------------------------------------------------------------- plant scans
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def gltf_meshes(name):
    """every mesh in a scan: (name, positions, normals, uvs, triangles); JSON and raw numbers only"""
    folder = f'{EXT}/plants/{name}'
    g = json.load(open(os.path.join(folder, f'{name}_1k.gltf')))
    bins = [open(os.path.join(folder, os.path.basename(b['uri'])), 'rb').read() for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        dt, n = CT[a['componentType']], NC[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = np.dtype(dt).itemsize
        stride = v.get('byteStride') or size * n
        raw = bins[v['buffer']]
        if stride == size * n:
            return np.frombuffer(raw, dt, a['count'] * n, off).reshape(a['count'], n)
        return np.stack([np.frombuffer(raw, dt, n, off + k * stride) for k in range(a['count'])])

    def matrix(nd):
        M = np.eye(4)
        if 'matrix' in nd:
            return np.array(nd['matrix']).reshape(4, 4).T
        x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M[:3, :3] = R @ np.diag(nd.get('scale', [1, 1, 1]))
        M[:3, 3] = nd.get('translation', [0, 0, 0])
        return M

    out = []

    def walk(i, P):
        nd = g['nodes'][i]
        M = P @ matrix(nd)
        if 'mesh' in nd:
            m = g['meshes'][nd['mesh']]
            for pr in m['primitives']:
                pos = acc(pr['attributes']['POSITION']).astype(np.float64) @ M[:3, :3].T + M[:3, 3]
                nor = acc(pr['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(M[:3, :3])
                uv = acc(pr['attributes']['TEXCOORD_0']).astype(np.float64)
                tri = acc(pr['indices']).astype(np.int64).reshape(-1, 3)
                out.append((nd.get('name', m.get('name', '?')), pos, nor, uv, tri))
        for ch in nd.get('children', []):
            walk(ch, M)

    for r in g['scenes'][g.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return out


def components(pos, tri):
    """connected pieces (blades, leaves), welding vertices that share a place"""
    key = {}
    weld = np.empty(len(pos), np.int64)
    for i, p in enumerate(np.round(pos * 20000).astype(np.int64)):
        weld[i] = key.setdefault((p[0], p[1], p[2]), len(key))
    parent = list(range(len(key)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for t in weld[tri]:
        a = find(int(t[0]))
        for v in t[1:]:
            b = find(int(v))
            if a != b:
                parent[b] = a
    root = np.array([find(int(weld[t[0]])) for t in tri])
    _, comp = np.unique(root, return_inverse=True)
    return comp


def tri_area(pos, tri):
    return 0.5 * np.linalg.norm(np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]), axis=1)


def thin_out(rng, pos, tri, comp, keep_count, grow_limit=1.75):
    """drop whole pieces (spread evenly through the clump) and grow the rest to cover for them"""
    ncomp = comp.max() + 1
    if ncomp <= keep_count:
        return pos, tri, comp
    area = tri_area(pos, tri)
    carea = np.bincount(comp, area, ncomp)
    # larger pieces are likelier to stay: weighted sampling without replacement
    keys = rng.random_sample(ncomp) ** (1.0 / (np.sqrt(carea) + 1e-6))
    keep = np.zeros(ncomp, bool)
    keep[np.argsort(-keys)[:keep_count]] = True
    grow = min(grow_limit, math.sqrt(carea.sum() / max(carea[keep].sum(), 1e-9)))
    pos = pos.copy()
    mask = keep[comp]
    tri, comp = tri[mask], comp[mask]
    for c in np.unique(comp):
        vs = np.unique(tri[comp == c])
        p = pos[vs]
        anchor = p[np.argmin(p[:, 1])]
        rel = p - anchor
        if len(p) > 2:
            u, s, vt = np.linalg.svd(rel - rel.mean(0), full_matrices=False)
            axis = vt[0]
            along = (rel @ axis)[:, None] * axis[None, :]
            pos[vs] = anchor + along * (1 + (grow - 1) * 0.35) + (rel - along) * grow
        else:
            pos[vs] = anchor + rel * grow
    _, comp = np.unique(comp, return_inverse=True)
    return pos, tri, comp


def collapse(pos, tri, comp, target):
    """quadric edge collapse onto existing vertices (uvs stay exact), open edges held"""
    nv = len(pos)
    P = pos.tolist()
    T = [list(map(int, t)) for t in tri]
    TC = [int(c) for c in comp]
    alive = [True] * len(T)
    comp_tris = {}
    for c in TC:
        comp_tris[c] = comp_tris.get(c, 0) + 1
    Q = [[0.0] * 10 for _ in range(nv)]
    vtris = [set() for _ in range(nv)]

    def add_plane(v, a, b, c, d, w):
        q = Q[v]
        q[0] += w * a * a
        q[1] += w * a * b
        q[2] += w * a * c
        q[3] += w * a * d
        q[4] += w * b * b
        q[5] += w * b * c
        q[6] += w * b * d
        q[7] += w * c * c
        q[8] += w * c * d
        q[9] += w * d * d

    def normal_of(i, j, k):
        a, b, c = P[i], P[j], P[k]
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        l = math.sqrt(nx * nx + ny * ny + nz * nz)
        return nx, ny, nz, l

    edges = {}
    for ti, t in enumerate(T):
        nx, ny, nz, l = normal_of(*t)
        for v in t:
            vtris[v].add(ti)
        if l > 1e-14:
            a, b, c = nx / l, ny / l, nz / l
            d = -(a * P[t[0]][0] + b * P[t[0]][1] + c * P[t[0]][2])
            for v in t:
                add_plane(v, a, b, c, d, l * 0.5)
        for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            k = (min(e), max(e))
            edges.setdefault(k, []).append(ti)
    for (i, j), ts in edges.items():
        if len(ts) != 1:
            continue
        nx, ny, nz, l = normal_of(*T[ts[0]])
        if l < 1e-14:
            continue
        ex, ey, ez = P[j][0] - P[i][0], P[j][1] - P[i][1], P[j][2] - P[i][2]
        el = math.sqrt(ex * ex + ey * ey + ez * ez)
        if el < 1e-9:
            continue
        # a plane standing on the open edge keeps the outline
        ax, ay, az = ey * nz - ez * ny, ez * nx - ex * nz, ex * ny - ey * nx
        al = math.sqrt(ax * ax + ay * ay + az * az)
        if al < 1e-14:
            continue
        ax, ay, az = ax / al, ay / al, az / al
        d = -(ax * P[i][0] + ay * P[i][1] + az * P[i][2])
        w = el * el * 3.0
        add_plane(i, ax, ay, az, d, w)
        add_plane(j, ax, ay, az, d, w)

    def cost(u, v):
        a, b = Q[u], Q[v]
        x, y, z = P[v]
        q = [a[k] + b[k] for k in range(10)]
        e = q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]
        dx, dy, dz = P[u][0] - x, P[u][1] - y, P[u][2] - z
        return max(e, 0.0) + (dx * dx + dy * dy + dz * dz) * 2e-7

    version = [0] * nv
    heap = []

    def push(u, v):
        heapq.heappush(heap, (cost(u, v), u, v, version[u], version[v]))

    for (i, j) in edges:
        push(i, j)
        push(j, i)
    count = len(T)
    while count > target and heap:
        _, u, v, vu, vv = heapq.heappop(heap)
        if version[u] != vu or version[v] != vv or not vtris[u] or not vtris[v]:
            continue
        shared = [ti for ti in vtris[u] if v in T[ti]]
        if not shared:
            continue
        c = TC[shared[0]]
        if comp_tris[c] - len(shared) < 2:
            continue
        bad = False
        for ti in vtris[u]:
            if v in T[ti]:
                continue
            n0 = normal_of(*T[ti])
            nt = [v if x == u else x for x in T[ti]]
            n1 = normal_of(*nt)
            if n1[3] < 1e-13 or (n0[3] > 1e-13 and (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) / (n0[3] * n1[3]) < 0.15):
                bad = True
                break
        if bad:
            continue
        for ti in list(vtris[u]):
            if v in T[ti]:
                alive[ti] = False
                count -= 1
                comp_tris[TC[ti]] -= 1
                for x in T[ti]:
                    vtris[x].discard(ti)
            else:
                T[ti] = [v if x == u else x for x in T[ti]]
                vtris[v].add(ti)
        vtris[u] = set()
        Q[v] = [Q[v][k] + Q[u][k] for k in range(10)]
        version[u] += 1
        version[v] += 1
        near = set()
        for ti in vtris[v]:
            near.update(T[ti])
        near.discard(v)
        for w in near:
            push(v, w)
            push(w, v)
    out = np.array([T[i] for i in range(len(T)) if alive[i]], np.int64)
    oc = np.array([TC[i] for i in range(len(T)) if alive[i]], np.int64)
    return out, oc


def simplify(rng, pos, tri, comp, target, per_piece):
    p = pos
    t, c = tri, comp
    if len(t) <= target:
        return p, t, c
    p, t, c = thin_out(rng, p, t, c, max(1, int(target / per_piece)))
    if len(t) > target:
        t, c = collapse(p, t, c, target)
    if len(t) > target * 1.12:
        # outlines too rich to collapse further: let more whole pieces go
        _, c = np.unique(c, return_inverse=True)
        ncomp = c.max() + 1
        p, t, c = thin_out(rng, p, t, c, max(1, int(ncomp * target / len(t))), 1.5)
    return p, t, c


def encode_mesh(pos, nor, uv, tri, H, radius, soft_up, wind_scale):
    used = np.unique(tri)
    remap = -np.ones(len(pos), np.int64)
    remap[used] = np.arange(len(used))
    p, n, t_ = pos[used], nor[used].copy(), uv[used]
    idx = remap[tri].astype(np.uint16)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    n[n[:, 1] < 0] *= -1
    out_dir = np.stack([p[:, 0], np.zeros(len(p)), p[:, 2]], 1) / max(radius, 1e-3)
    n = n * (1 - soft_up) + np.array([0, 1, 0]) * soft_up + out_dir * 0.28
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    h = np.clip(p[:, 1] / max(H, 1e-3), 0, 1)
    ao = np.clip(0.42 + 0.58 * np.clip(h / 0.65, 0, 1) ** 0.8 + 0.1 * np.clip(np.hypot(p[:, 0], p[:, 2]) / max(radius, 1e-3) - 0.5, 0, 1), 0, 1)
    wind = np.clip(h ** 1.4 * wind_scale, 0, 1)
    rec = np.zeros(len(p), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('ao', 'u1'), ('uv', '<u2', 2), ('w', 'u1'), ('pad', 'u1')])
    rec['p'] = np.clip(np.round(p * 10000), -32767, 32767)
    rec['n'] = np.clip(np.round(n * 127), -127, 127)
    rec['ao'] = np.round(ao * 255)
    rec['uv'] = np.round(np.clip(t_, 0, 1) * 65535)
    rec['w'] = np.round(wind * 255)
    return {'v': base64.b64encode(rec.tobytes()).decode(), 'i': base64.b64encode(idx.astype('<u2').tobytes()).decode(), 't': int(len(idx)), 'n': int(len(p))}


# name: (near budget, light budget, triangles one piece needs, normals leaned upward, wind, colour gain, saturation, split along x)
PLANTS = {
    'grass_medium_01': (1500, 260, 9, 0.66, 1.0, (1.14, 1.12, 0.95), 0.95, 1),
    'grass_medium_02': (1400, 260, 8, 0.62, 1.0, (0.92, 0.94, 0.86), 0.9, 1),
    'grass_bermuda_01': (300, 60, 6, 0.66, 0.8, (1.08, 1.08, 0.92), 0.95, 1),
    'fern_02': (1500, 300, 10, 0.45, 0.45, (0.98, 1.0, 0.9), 0.95, 1),
    'nettle_plant': (1500, 280, 9, 0.35, 0.7, (1.04, 1.06, 0.92), 0.95, 1),
    'dandelion_01': (1500, 280, 8, 0.4, 0.4, (0.96, 0.98, 0.92), 0.95, 1),
    'celandine_01': (1400, 280, 9, 0.4, 0.4, (0.98, 1.0, 0.9), 0.95, 1),
    'weed_plant_02': (1100, 240, 10, 0.4, 0.35, (1.0, 1.0, 0.9), 0.92, 1),
    'shrub_sorrel_01': (700, 160, 8, 0.4, 0.5, (0.96, 0.98, 0.9), 0.95, 1),
    'shrub_04': (2600, 500, 5, 0.3, 0.45, (0.82, 0.9, 0.8), 0.85, 1),
    'shrub_01': (3600, 700, 4, 0.3, 0.45, (0.62, 0.7, 0.56), 0.92, 3),
}


def build_plants():
    out = {}
    report = []
    rng = np.random.RandomState(7)
    for name, (near_t, far_t, per_piece, soft_up, wind, gain, sat, split) in PLANTS.items():
        col, a = plant_atlas(name)
        col = bleed(col, a, 0.4)
        col, a = resize(col, 512), resize(a, 512)
        lum = (col @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
        col = np.clip((lum + (col - lum) * sat) * np.array(gain, np.float32), 0, 1)
        entry = {'c': encode(col, 'jpg', 86, 2), 'a': encode(a, 'png'), 'meshes': []}
        pieces = []
        for mname, pos, nor, uv, tri in gltf_meshes(name):
            short = mname.replace(name + '_', '').replace('_LOD0', '')
            if split > 1:
                comp = components(pos, tri)
                cx = np.bincount(comp, pos[tri].mean(1)[:, 0]) / np.bincount(comp)
                edges = np.linspace(pos[:, 0].min(), pos[:, 0].max(), split + 1)
                for k in range(split):
                    sel = (cx[comp] >= edges[k] - (1 if k == 0 else 0)) & (cx[comp] < edges[k + 1] + (1 if k == split - 1 else 0))
                    pieces.append((f'{short}{k + 1}', pos, nor, uv, tri[sel]))
            else:
                pieces.append((short, pos, nor, uv, tri))
        for short, pos, nor, uv, tri in pieces:
            used = np.unique(tri)
            lo, hi = pos[used].min(0), pos[used].max(0)
            centre = np.array([(lo[0] + hi[0]) / 2, max(lo[1], 0.0), (lo[2] + hi[2]) / 2])
            pos = pos - centre
            H = float(hi[1] - centre[1])
            radius = float(max(hi[0] - lo[0], hi[2] - lo[2]) / 2)
            comp = components(pos, tri)
            p1, t1, c1 = simplify(rng, pos, tri, comp, near_t, per_piece)
            _, c1b = np.unique(c1, return_inverse=True)
            p2, t2, c2 = simplify(rng, p1, t1, c1b, far_t, max(3, per_piece // 2))
            near = encode_mesh(p1, nor, uv, t1, H, radius, soft_up, wind)
            far = encode_mesh(p2, nor, uv, t2, H, radius, min(soft_up + 0.15, 0.85), wind)
            entry['meshes'].append({'name': short, 'h': round(H, 3), 'r': round(radius, 3), 'full': int(len(tri)), 'near': near, 'far': far})
            report.append((name, short, len(tri), near['t'], far['t'], H, 2 * radius))
        out[name] = entry
        size = sum(len(m['near']['v']) + len(m['near']['i']) + len(m['far']['v']) + len(m['far']['i']) for m in entry['meshes'])
        print(f"  plant {name:18s} {len(entry['meshes']):2d} clumps  texture {(len(entry['c']) + len(entry['a'])) // 1024} KB  geometry {size // 1024} KB", flush=True)
    return out, report


# ---------------------------------------------------------------------------- write it
def main():
    pack = {}
    if os.path.exists(ARGS.out) and ONLY:
        text = open(ARGS.out).read()
        pack = json.loads(text[text.index('SK.assets = ') + 12:text.rindex(';')])
    if want('materials'):
        print('materials')
        pack['photos'] = build_photos()
        pack['materials'] = MATERIAL_PHOTO
    if want('cards'):
        print('cards')
        cards, previews = build_cards(leaf_library())
        pack['cards'] = cards
        if ARGS.preview:
            os.makedirs(ARGS.preview, exist_ok=True)
            for name, (col, a) in previews.items():
                rgba = np.dstack([col, a])
                np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8).tofile(os.path.join(ARGS.preview, f'photo_{name}.raw'))
    if want('plants'):
        print('plants')
        plants, report = build_plants()
        pack['plants'] = plants
        if ARGS.preview:
            os.makedirs(ARGS.preview, exist_ok=True)
            json.dump(report, open(os.path.join(ARGS.preview, 'plants.json'), 'w'))
    pack['version'] = 1
    pack['credits'] = 'CC0: polyhaven.com textures and models; ambientcg.com leaf and foliage sets'
    os.makedirs(os.path.dirname(ARGS.out), exist_ok=True)
    body = json.dumps(pack, separators=(',', ':'))
    with open(ARGS.out, 'w') as f:
        f.write('/* generated by tools/pack-assets.py from CC0 assets; do not edit */\nwindow.SK = window.SK || {};\nSK.assets = ' + body + ';\n')
    print(f'{ARGS.out}  {os.path.getsize(ARGS.out) / 1e6:.1f} MB')


main()
