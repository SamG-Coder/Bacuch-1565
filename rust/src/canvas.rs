//! The material canvas (colour, height in millimetres, roughness), the shared rasterisers
//! for strokes, leaves and stones, and the finishing passes that turn a painting into the
//! two textures the shaders read.

use crate::noise::*;
use crate::shapes::Profile;

pub type C = [f32; 3];

/// 0xRRGGBB to sRGB 0..1
#[inline]
pub fn rgb(h: u32) -> C {
    [((h >> 16) & 255) as f32 / 255.0, ((h >> 8) & 255) as f32 / 255.0, (h & 255) as f32 / 255.0]
}
#[inline]
pub fn mix(a: C, b: C, t: f32) -> C {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
#[inline]
pub fn mul(a: C, k: f32) -> C {
    [a[0] * k, a[1] * k, a[2] * k]
}
/// warmer (+) or cooler (-), lighter (+) or darker (-)
#[inline]
pub fn tone(a: C, light: f32, warm: f32) -> C {
    [a[0] * (1.0 + light + warm), a[1] * (1.0 + light), a[2] * (1.0 + light - warm * 1.4)]
}
pub fn pick(rng: &mut Rng, list: &[(u32, f32)]) -> C {
    let total: f32 = list.iter().map(|p| p.1).sum();
    let mut t = rng.f() * total;
    for p in list {
        t -= p.1;
        if t <= 0.0 {
            return rgb(p.0);
        }
    }
    rgb(list[list.len() - 1].0)
}

/// walk a thick polyline. f(x, y, coverage, along 0..1, across -1..1)
#[inline]
pub fn raster_stroke<F: FnMut(i32, i32, f32, f32, f32)>(pts: &[[f32; 2]], half: &[f32], mut f: F) {
    let n = pts.len();
    if n < 2 {
        return;
    }
    let segs = (n - 1) as f32;
    for i in 0..n - 1 {
        let (a, b) = (pts[i], pts[i + 1]);
        let (wa, wb) = (half[i], half[i + 1]);
        let (ex, ey) = (b[0] - a[0], b[1] - a[1]);
        let len2 = ex * ex + ey * ey;
        let il2 = if len2 > 1e-6 { 1.0 / len2 } else { 0.0 };
        let il = il2.sqrt();
        let pad = wa.max(wb) + 0.75;
        let x0 = (a[0].min(b[0]) - pad).floor() as i32;
        let x1 = (a[0].max(b[0]) + pad).floor() as i32;
        let y0 = (a[1].min(b[1]) - pad).floor() as i32;
        let y1 = (a[1].max(b[1]) + pad).floor() as i32;
        for y in y0..=y1 {
            let dy = y as f32 + 0.5 - a[1];
            /* the span of this row that can touch the segment */
            let (mut sx0, mut sx1) = (x0, x1);
            if ey.abs() > 0.6 * ex.abs() + 0.001 {
                let cx = a[0] + ex * (dy / ey).max(0.0).min(1.0);
                let reach = pad * (len2.sqrt() / ey.abs()).min(2.2) + 1.0;
                sx0 = sx0.max((cx - reach).floor() as i32);
                sx1 = sx1.min((cx + reach).floor() as i32);
            }
            for x in sx0..=sx1 {
                let dx = x as f32 + 0.5 - a[0];
                let raw = (dx * ex + dy * ey) * il2;
                /* inner joints belong to the next segment, so nothing is painted twice */
                if raw > 1.0 && i + 2 < n {
                    continue;
                }
                if raw < 0.0 && i > 0 && raw < -0.35 {
                    continue;
                }
                let t = sat(raw);
                let (px, py) = (dx - ex * t, dy - ey * t);
                let d = (px * px + py * py).sqrt();
                let hw = wa + (wb - wa) * t;
                let cov = sat(hw - d + 0.5).min(hw * 2.0);
                if cov <= 0.02 {
                    continue;
                }
                let side = (ex * dy - ey * dx) * il;
                let q = (side / hw.max(0.5)).max(-1.0).min(1.0);
                f(x, y, cov, (i as f32 + t) / segs, q);
            }
        }
    }
}

/// a leaf shape placed in the plane
#[derive(Clone, Copy)]
pub struct Leafy<'a> {
    pub x: f32,
    pub y: f32,
    pub ang: f32,
    /// length in pixels from base to tip
    pub len: f32,
    pub wide: f32,
    /// sideways curl of the midrib, as a share of the length at the tip
    pub bend: f32,
    pub prof: &'a Profile,
}

/// f(x, y, coverage, s 0..1 base to tip, t -1..1 across the blade, signed distance from midrib in px)
#[inline]
pub fn raster_leaf<F: FnMut(i32, i32, f32, f32, f32, f32)>(g: &Leafy, mut f: F) {
    let (cs, sn) = (g.ang.cos(), g.ang.sin());
    let len = g.len.max(1.0);
    let hw = g.prof.max * g.wide * len + 1.0;
    let bend = g.bend * len;
    /* bounding box of the oriented shape */
    let mut lo = [1e9f32; 2];
    let mut hi = [-1e9f32; 2];
    for &(a, c) in &[(-1.0f32, -hw), (-1.0, hw), (len + 1.0, -hw + bend), (len + 1.0, hw + bend), (len * 0.5, -hw + bend * 0.25), (len * 0.5, hw + bend * 0.25)] {
        let px = g.x + a * cs - c * sn;
        let py = g.y + a * sn + c * cs;
        lo[0] = lo[0].min(px);
        lo[1] = lo[1].min(py);
        hi[0] = hi[0].max(px);
        hi[1] = hi[1].max(py);
    }
    let inv = 1.0 / len;
    for y in lo[1].floor() as i32..=hi[1].ceil() as i32 {
        let dy = y as f32 + 0.5 - g.y;
        for x in lo[0].floor() as i32..=hi[0].ceil() as i32 {
            let dx = x as f32 + 0.5 - g.x;
            let along = dx * cs + dy * sn;
            if along < -0.5 || along > len + 0.5 {
                continue;
            }
            let s = sat(along * inv);
            let across = -dx * sn + dy * cs - bend * s * s;
            let w = g.prof.at(s, across >= 0.0) * g.wide * len;
            let edge = w - across.abs();
            if edge <= -0.5 {
                continue;
            }
            let cov = sat(edge + 0.5) * sat(along + 0.5) * sat(len - along + 0.5);
            if cov <= 0.02 {
                continue;
            }
            f(x, y, cov, s, (across / w.max(0.5)).max(-1.0).min(1.0), across);
        }
    }
}

/// the painting
pub struct Mat {
    pub n: usize,
    /// metres the tile covers
    pub size: f32,
    /// pixels per millimetre
    pub ppm: f32,
    pub c: Vec<C>,
    /// millimetres
    pub h: Vec<f32>,
    pub r: Vec<f32>,
    m: usize,
}

#[derive(Clone, Copy)]
pub struct Blade {
    /// root, millimetres
    pub x: f32,
    pub y: f32,
    pub ang: f32,
    pub len: f32,
    /// total turn along the blade, radians
    pub curve: f32,
    /// full width at the root, mm
    pub width: f32,
    /// width at the tip as a share of the root width
    pub tip: f32,
    /// height at root, middle and tip, mm
    pub z: [f32; 3],
    pub c0: C,
    pub c1: C,
    pub rough: f32,
    /// cross-section bulge, mm
    pub round: f32,
    /// midrib brightening and one-side darkening
    pub rib: f32,
    pub side: f32,
}
impl Default for Blade {
    fn default() -> Blade {
        Blade { x: 0.0, y: 0.0, ang: 0.0, len: 60.0, curve: 0.0, width: 4.0, tip: 0.15, z: [8.0, 20.0, 14.0], c0: [0.3, 0.35, 0.15], c1: [0.45, 0.5, 0.2], rough: 0.85, round: 1.0, rib: 0.1, side: 0.12 }
    }
}

#[derive(Clone, Copy)]
pub struct Stone {
    pub x: f32,
    pub y: f32,
    pub rx: f32,
    pub ry: f32,
    pub ang: f32,
    /// base height and rise, mm
    pub z: f32,
    pub rise: f32,
    pub col: C,
    pub rough: f32,
    /// outline irregularity 0..0.4
    pub lumpy: f32,
    /// random facet tilt 0..1
    pub facet: f32,
    /// speckle contrast
    pub speck: f32,
    pub seed: u32,
}

impl Mat {
    pub fn new(n: usize, size: f32, col: C, h: f32, r: f32) -> Mat {
        Mat { n, size, ppm: n as f32 / (size * 1000.0), c: vec![col; n * n], h: vec![h; n * n], r: vec![r; n * n], m: n - 1 }
    }
    #[inline]
    pub fn at(&self, x: i32, y: i32) -> usize {
        (((y as usize) & self.m) * self.n) + ((x as usize) & self.m)
    }
    /// millimetres to pixels
    #[inline]
    pub fn px(&self, mm: f32) -> f32 {
        mm * self.ppm
    }
    pub fn tile_mm(&self) -> f32 {
        self.size * 1000.0
    }
    /// square metres, for scaling how many things to scatter
    pub fn area(&self) -> f32 {
        self.size * self.size
    }
    /// a noise layer with a feature size in millimetres
    pub fn noise_mm(&self, mm: f32, octaves: usize, gain: f32, seed: u32) -> Vec<f32> {
        let c = ((self.tile_mm() / mm).round() as usize).max(1);
        fbm(self.n, c, c, octaves, gain, seed)
    }

    /// paint over where the new thing is the highest
    #[inline]
    pub fn put(&mut self, i: usize, cov: f32, z: f32, col: C, rough: f32) {
        let h = self.h[i];
        if z < h - 0.6 {
            return;
        }
        let c = &mut self.c[i];
        c[0] += (col[0] - c[0]) * cov;
        c[1] += (col[1] - c[1]) * cov;
        c[2] += (col[2] - c[2]) * cov;
        self.h[i] = h + (z.max(h) - h) * cov;
        self.r[i] += (rough - self.r[i]) * cov;
    }
    /// tint what is already there
    #[inline]
    pub fn tint(&mut self, i: usize, col: C, t: f32) {
        self.c[i] = mix(self.c[i], col, t);
    }
    #[inline]
    pub fn scale(&mut self, i: usize, k: f32) {
        let c = &mut self.c[i];
        c[0] *= k;
        c[1] *= k;
        c[2] *= k;
    }

    /// a curved, tapering blade, straw, needle or twig
    pub fn blade(&mut self, b: &Blade) {
        const K: usize = 6;
        let mut pts = [[0f32; 2]; K];
        let mut hw = [0f32; K];
        let step = self.px(b.len) / (K - 1) as f32;
        pts[0] = [self.px(b.x), self.px(b.y)];
        for k in 1..K {
            let a = b.ang + b.curve * ((k as f32 - 0.5) / (K - 1) as f32 - 0.5);
            pts[k] = [pts[k - 1][0] + a.cos() * step, pts[k - 1][1] + a.sin() * step];
        }
        for (k, w) in hw.iter_mut().enumerate() {
            let t = k as f32 / (K - 1) as f32;
            *w = self.px(b.width) * 0.5 * (1.0 - (1.0 - b.tip) * t * t);
        }
        let (z0, z1, z2) = (b.z[0], b.z[1], b.z[2]);
        let qa = 2.0 * (z0 - 2.0 * z1 + z2);
        let qb = 4.0 * z1 - 3.0 * z0 - z2;
        let b = *b;
        raster_stroke(&pts, &hw, |x, y, cov, t, q| {
            let i = self.at(x, y);
            let z = z0 + t * (qb + qa * t) + b.round * (1.0 - q * q);
            let mut k = if q > 0.0 { 1.0 - b.side } else { 1.0 + b.side * 0.35 };
            if q.abs() < 0.28 {
                k += b.rib;
            }
            let col = [(b.c0[0] + (b.c1[0] - b.c0[0]) * t) * k, (b.c0[1] + (b.c1[1] - b.c0[1]) * t) * k, (b.c0[2] + (b.c1[2] - b.c0[2]) * t) * k];
            self.put(i, cov, z, col, b.rough);
        });
    }

    /// cut a narrow groove along a polyline (millimetres): cracks, checks, gaps
    pub fn groove(&mut self, pts_mm: &[[f32; 2]], width_mm: &[f32], depth: f32, dark: C, strength: f32) {
        let pts: Vec<[f32; 2]> = pts_mm.iter().map(|p| [self.px(p[0]), self.px(p[1])]).collect();
        let hw: Vec<f32> = width_mm.iter().map(|w| self.px(*w) * 0.5).collect();
        raster_stroke(&pts, &hw, |x, y, cov, _t, q| {
            let i = self.at(x, y);
            let k = cov * (1.0 - 0.45 * q * q);
            self.h[i] -= depth * k;
            self.tint(i, dark, strength * k);
        });
    }

    /// a rounded stone, clod or pebble sitting in what is already there
    pub fn stone(&mut self, s: &Stone, speck: &[f32]) {
        let (cx, cy) = (self.px(s.x), self.px(s.y));
        let (rx, ry) = (self.px(s.rx).max(0.7), self.px(s.ry).max(0.7));
        let (cs, sn) = (s.ang.cos(), s.ang.sin());
        let reach = rx.max(ry) * (1.0 + s.lumpy) + 1.0;
        let mut rng = Rng::new(s.seed);
        let (a2, b2, a3, b3) = (rng.sym(s.lumpy * 0.62), rng.sym(s.lumpy * 0.62), rng.sym(s.lumpy * 0.42), rng.sym(s.lumpy * 0.42));
        let (tx, ty) = (rng.sym(s.facet), rng.sym(s.facet));
        /* two extra cut planes make angular faces */
        let (p1x, p1y) = (rng.sym(1.0), rng.sym(1.0));
        let (p2x, p2y) = (rng.sym(1.0), rng.sym(1.0));
        let (ox, oy) = (rng.f() * 512.0, rng.f() * 512.0);
        let minr = rx.min(ry);
        let n = self.n;
        for y in (cy - reach).floor() as i32..=(cy + reach).ceil() as i32 {
            let dy = y as f32 + 0.5 - cy;
            for x in (cx - reach).floor() as i32..=(cx + reach).ceil() as i32 {
                let dx = x as f32 + 0.5 - cx;
                let u = (dx * cs + dy * sn) / rx;
                let v = (-dx * sn + dy * cs) / ry;
                let r2 = u * u + v * v;
                if r2 > 2.1 {
                    continue;
                }
                let r = r2.sqrt();
                let (c, d) = if r > 1e-4 { (u / r, v / r) } else { (1.0, 0.0) };
                let edge = 1.0 + a2 * (c * c - d * d) + b2 * 2.0 * c * d + a3 * c * (4.0 * c * c - 3.0) + b3 * d * (3.0 - 4.0 * d * d);
                let q = r / edge;
                let cov = sat((1.0 - q) * minr + 0.5);
                if cov <= 0.02 {
                    continue;
                }
                let q2 = (q * q).min(1.0);
                let mut dome = (1.0 - q2 * q2).max(0.0).sqrt();
                if s.facet > 0.0 {
                    let f1 = 1.02 - (u * p1x + v * p1y) * 0.55 * s.facet;
                    let f2 = 1.02 - (u * p2x + v * p2y) * 0.55 * s.facet;
                    dome = dome.min(f1.max(0.25)).min(f2.max(0.25));
                    dome = (dome + (u * tx + v * ty) * 0.28).max(0.05);
                }
                let g = tapn(speck, n, x + ox as i32, y + oy as i32) - 0.5;
                let z = s.z + s.rise * dome + g * s.rise * 0.12;
                let i = self.at(x, y);
                let k = 1.0 + g * s.speck;
                self.put(i, cov, z, mul(s.col, k), s.rough);
            }
        }
    }

    /// a flat leaf lying on the ground
    pub fn leaf(&mut self, g: &Leafy, z0: f32, z1: f32, cup: f32, col: C, rib: C, veins: f32, rough: f32) {
        raster_leaf(g, |x, y, cov, s, t, across| {
            let i = self.at(x, y);
            let z = z0 + (z1 - z0) * s + cup * t * t;
            let mut k = if t > 0.0 { 0.9 } else { 1.06 };
            k *= 0.86 + 0.24 * s;
            let mut c = mul(col, k);
            let vein_t = (s * veins - t.abs() * 1.3).fract().abs();
            if veins > 0.0 && vein_t < 0.16 && t.abs() > 0.12 {
                c = mix(c, rib, 0.34);
            }
            let m = sat(1.1 - across.abs());
            if m > 0.0 && s < 0.9 {
                c = mix(c, rib, m * 0.75);
            }
            if t.abs() > 0.82 {
                c = mul(c, 0.9);
            }
            self.put(i, cov, z, c, rough);
        });
    }

    /// darken what lies below its surroundings, lighten what stands proud
    pub fn cavity(&mut self, radius_mm: f32, depth_mm: f32, dark: f32, light: f32) {
        let r = (self.px(radius_mm).round() as usize).max(1);
        let soft = blur(&self.h, self.n, r, 2);
        let k = 1.0 / depth_mm;
        for i in 0..self.c.len() {
            let d = (self.h[i] - soft[i]) * k;
            let f = if d < 0.0 { 1.0 - dark * sat(-d) } else { 1.0 + light * sat(d) };
            let c = &mut self.c[i];
            c[0] *= f;
            c[1] *= f;
            c[2] *= f;
        }
    }
}

/// how the height channel is laid out: out = mid + (h - reference) / span
pub struct HeightMap {
    pub mid: f32,
    pub span: f32,
    /// the reference height in mm; None: the average of the painting
    pub reference: Option<f32>,
}

pub struct Finish {
    pub height: HeightMap,
    /// multiplies the physical slope before it becomes a normal
    pub relief: f32,
    /// blur the height by one pixel before taking slopes
    pub soften: bool,
    /// ground materials store true roughness; the others store an offset from the table value
    pub ground: bool,
}

#[inline]
fn s2l(v: f32) -> f32 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}
#[inline]
fn l2s(v: f32) -> f32 {
    if v <= 0.003_130_8 {
        v * 12.92
    } else {
        1.055 * v.powf(1.0 / 2.4) - 0.055
    }
}

impl Mat {
    /// Bring the mean colour to the table's tone (in linear light), then write both maps.
    pub fn finish(&mut self, target: u32, base_rough: f32, f: &Finish, albedo: &mut [u8], surface: &mut [u8]) {
        let n = self.n;
        let count = n * n;
        let mut to_linear = [0f32; 1025];
        for (i, v) in to_linear.iter_mut().enumerate() {
            *v = s2l(i as f32 / 1024.0);
        }
        let mut to_srgb = vec![0u8; 4097];
        for (i, v) in to_srgb.iter_mut().enumerate() {
            *v = (l2s(i as f32 / 4096.0) * 255.0 + 0.5).min(255.0) as u8;
        }
        let lin = |v: f32| -> f32 { to_linear[(sat(v) * 1024.0) as usize] };
        let mut mean = [0f64; 3];
        let mut taken = 0f64;
        for i in (0..count).step_by(3) {
            for k in 0..3 {
                mean[k] += lin(self.c[i][k]) as f64;
            }
            taken += 1.0;
        }
        let want = rgb(target);
        let mut gain = [1f32; 3];
        for k in 0..3 {
            let m = (mean[k] / taken) as f32;
            gain[k] = (s2l(want[k]) / m.max(1e-4)).max(0.45).min(2.2);
        }
        for i in 0..count {
            let c = self.c[i];
            let o = i * 4;
            for k in 0..3 {
                let mut v = lin(c[k]) * gain[k];
                /* a soft shoulder keeps bright flecks from clipping into one flat value */
                if v > 0.7 {
                    v = 0.7 + (v - 0.7) / (1.0 + (v - 0.7) * 3.0);
                }
                albedo[o + k] = to_srgb[(sat(v) * 4096.0) as usize];
            }
            albedo[o + 3] = 255;
        }

        let reference = match f.height.reference {
            Some(v) => v,
            None => {
                let mut s = 0f64;
                for i in (0..count).step_by(5) {
                    s += self.h[i] as f64;
                }
                (s / (count as f64 / 5.0)) as f32
            }
        };
        let soft;
        let hs: &[f32] = if f.soften {
            soft = blur(&self.h, n, 1, 1);
            &soft
        } else {
            &self.h
        };
        let mm_per_px = 1.0 / self.ppm;
        let k = f.relief / (2.0 * mm_per_px);
        let m = n - 1;
        let ih = 1.0 / f.height.span;
        for y in 0..n {
            let row = y * n;
            let up = ((y + 1) & m) * n;
            let down = ((y + n - 1) & m) * n;
            for x in 0..n {
                let i = row + x;
                let gx = (hs[row + ((x + 1) & m)] - hs[row + ((x + m) & m)]) * k;
                let gy = (hs[up + x] - hs[down + x]) * k;
                let il = 1.0 / (gx * gx + gy * gy + 1.0).sqrt();
                let o = i * 4;
                surface[o] = (-gx * il * 127.0 + 128.0) as u8;
                surface[o + 1] = (-gy * il * 127.0 + 128.0) as u8;
                let r = sat(self.r[i]);
                let stored = if f.ground { r } else { sat(0.9 + (r - base_rough) / 0.8) };
                surface[o + 2] = (stored * 255.0 + 0.5) as u8;
                surface[o + 3] = (sat(f.height.mid + (self.h[i] - reference) * ih) * 255.0 + 0.5) as u8;
            }
        }
    }
}
