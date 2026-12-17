//! The foliage card canvas: premultiplied colour, anti-aliased edges, painted back to front
//! (or slipped in behind with `under`). Units are shares of the card; y = 0 is the stem end.

use crate::canvas::{mix, mul, raster_leaf, raster_stroke, Leafy, C};
use crate::noise::{hf, sat, smooth};
use crate::shapes::Profile;

pub struct Card {
    pub n: usize,
    p: Vec<[f32; 4]>,
    /// paint only the flower heads and their stems (photographed foliage goes underneath)
    pub bare: bool,
}

/// how one leaf is painted
#[derive(Clone, Copy)]
pub struct Look {
    pub col: C,
    pub rib: C,
    /// side veins along the blade, their forward slant, and how strongly they show
    pub veins: f32,
    pub slant: f32,
    pub vein: f32,
    /// midrib half width, px
    pub mid: f32,
    /// one half turned from the light
    pub fold: f32,
    /// darker (+) or lighter (-) margin
    pub margin: f32,
    /// shade towards the base (petals inside a cup)
    pub root: f32,
    /// brown blemishes, 0..1
    pub age: f32,
    pub seed: u32,
}
impl Look {
    pub fn plain(col: C) -> Look {
        Look { col, rib: mul(col, 1.35), veins: 0.0, slant: 0.7, vein: 0.3, mid: 0.9, fold: 0.09, margin: 0.08, root: 0.0, age: 0.0, seed: 1 }
    }
}

impl Card {
    pub fn new(n: usize) -> Card {
        Card { n, p: vec![[0.0; 4]; n * n], bare: false }
    }
    #[inline]
    fn dab(&mut self, x: i32, y: i32, col: C, a: f32, under: bool) {
        if x < 1 || y < 0 || x >= self.n as i32 - 1 || y >= self.n as i32 - 1 {
            return;
        }
        let d = &mut self.p[y as usize * self.n + x as usize];
        if under {
            let k = a * (1.0 - d[3]);
            d[0] += col[0] * k;
            d[1] += col[1] * k;
            d[2] += col[2] * k;
            d[3] += k;
        } else {
            let k = 1.0 - a;
            d[0] = col[0] * a + d[0] * k;
            d[1] = col[1] * a + d[1] * k;
            d[2] = col[2] * a + d[2] * k;
            d[3] = a + d[3] * k;
        }
    }

    /// share of the card that passes the cut-out test
    pub fn coverage(&self) -> f32 {
        let mut c = 0usize;
        for p in &self.p {
            if p[3] > 0.5 {
                c += 1;
            }
        }
        c as f32 / (self.n * self.n) as f32
    }

    /// a thick line through points; widths are full widths in card units
    pub fn line(&mut self, pts: &[[f32; 2]], width: &[f32], c0: C, c1: C, shade: f32, under: bool) {
        let n = self.n as f32;
        let mut p = [[0f32; 2]; 16];
        let mut w = [0f32; 16];
        let k = pts.len().min(16);
        for i in 0..k {
            p[i] = [pts[i][0] * n, pts[i][1] * n];
            w[i] = width[i] * n * 0.5;
        }
        raster_stroke(&p[..k], &w[..k], |x, y, cov, t, q| {
            let l = 1.0 + shade * (-q * 0.8 - q * q * 0.45);
            let col = [(c0[0] + (c1[0] - c0[0]) * t) * l, (c0[1] + (c1[1] - c0[1]) * t) * l, (c0[2] + (c1[2] - c0[2]) * t) * l];
            self.dab(x, y, col, cov, under);
        });
    }

    /// a curved, tapering blade, needle or stalk from its root; returns the tip and its heading
    #[allow(clippy::too_many_arguments)]
    pub fn blade(&mut self, x: f32, y: f32, ang: f32, len: f32, curve: f32, width: f32, tip: f32, c0: C, c1: C, shade: f32, under: bool) -> ([f32; 2], f32) {
        const K: usize = 8;
        let mut pts = [[0f32; 2]; K];
        let mut w = [0f32; K];
        let step = len / (K - 1) as f32;
        pts[0] = [x, y];
        let mut a = ang;
        for k in 1..K {
            a = ang + curve * ((k as f32 - 0.5) / (K - 1) as f32);
            pts[k] = [pts[k - 1][0] + a.cos() * step, pts[k - 1][1] + a.sin() * step];
        }
        for (k, v) in w.iter_mut().enumerate() {
            let t = k as f32 / (K - 1) as f32;
            *v = width * (1.0 - (1.0 - tip) * t * t.sqrt());
        }
        self.line(&pts, &w, c0, c1, shade, under);
        (pts[K - 1], a)
    }

    /// a leaf from its base; len and the position are in card units
    pub fn leaf(&mut self, x: f32, y: f32, ang: f32, len: f32, wide: f32, bend: f32, prof: &Profile, look: &Look, under: bool) {
        let n = self.n as f32;
        let g = Leafy { x: x * n, y: y * n, ang, len: len * n, wide, bend, prof };
        let l = *look;
        let px_len = len * n;
        raster_leaf(&g, |px, py, cov, s, t, across| {
            let at = t.abs();
            let mut k = if t > 0.0 { 1.0 - l.fold } else { 1.0 + l.fold * 0.7 };
            k *= 0.9 + 0.17 * s;
            if l.root > 0.0 {
                k *= 1.0 - l.root * (1.0 - smooth(0.0, 0.62, s));
            }
            let mottle = hf(px >> 2, py >> 2, l.seed) - 0.5;
            k *= 1.0 + mottle * 0.1;
            let mut c = mul(l.col, k);
            if l.veins > 0.0 && at > 0.07 && at < 0.86 {
                let ph = s * l.veins - at * l.slant;
                let d = (ph - ph.floor() - 0.5).abs();
                let wv = (0.5 - d) * px_len / l.veins;
                if wv < 1.0 {
                    c = mix(c, l.rib, (1.0 - wv.max(0.0)) * l.vein * (1.0 - at * 0.6));
                }
            }
            let m = sat(l.mid * (1.0 - 0.65 * s) + 0.45 - across.abs());
            if m > 0.0 {
                c = mix(c, l.rib, m * 0.85);
            }
            if at > 0.74 {
                c = mul(c, 1.0 - l.margin * smooth(0.74, 1.0, at));
            }
            if l.age > 0.0 {
                let b = hf((px + (py >> 3)) >> 1, (py - (px >> 3)) >> 1, l.seed.wrapping_add(7));
                if b > 1.0 - l.age * 0.05 {
                    c = mix(c, [0.36, 0.27, 0.1], 0.7);
                }
                if s > 1.0 - l.age * 0.22 {
                    c = mix(c, [0.45, 0.35, 0.12], 0.55 * smooth(1.0 - l.age * 0.22, 1.0, s));
                }
            }
            self.dab(px, py, c, cov, under);
        });
    }

    /// a small shaded ball or disc: berries, flower centres, buds, apples
    pub fn ball(&mut self, cx: f32, cy: f32, rx: f32, ry: f32, ang: f32, col: C, lit: f32, grain: f32, seed: u32, under: bool) {
        let n = self.n as f32;
        let (cx, cy, rx, ry) = (cx * n, cy * n, (rx * n).max(0.8), (ry * n).max(0.8));
        let (cs, sn) = (ang.cos(), ang.sin());
        let r = rx.max(ry) + 1.0;
        for y in (cy - r).floor() as i32..=(cy + r).ceil() as i32 {
            for x in (cx - r).floor() as i32..=(cx + r).ceil() as i32 {
                let (dx, dy) = (x as f32 + 0.5 - cx, y as f32 + 0.5 - cy);
                let u = (dx * cs + dy * sn) / rx;
                let v = (-dx * sn + dy * cs) / ry;
                let q = (u * u + v * v).sqrt();
                let cov = sat((1.0 - q) * rx.min(ry) + 0.5);
                if cov <= 0.02 {
                    continue;
                }
                let light = 1.0 + lit * ((dy / r) * 0.8 - (dx / r) * 0.35 - q * q * 0.45 + 0.2);
                let g = hf(x, y, seed) - 0.5;
                self.dab(x, y, mul(col, light * (1.0 + g * grain)), cov, under);
            }
        }
    }

    /// straight alpha out; the clear surround takes the nearest leaf colour so mips stay clean
    pub fn write(&self, out: &mut [u8]) {
        let n = self.n;
        /* push: a pyramid of premultiplied sums */
        let mut levels: Vec<(usize, Vec<[f32; 4]>)> = vec![(n, self.p.clone())];
        while levels.last().map(|l| l.0).unwrap_or(1) > 1 {
            let (s, src) = {
                let l = levels.last().unwrap();
                (l.0, &l.1)
            };
            let h = s / 2;
            let mut d = vec![[0f32; 4]; h * h];
            for y in 0..h {
                for x in 0..h {
                    let a = src[y * 2 * s + x * 2];
                    let b = src[y * 2 * s + x * 2 + 1];
                    let c = src[(y * 2 + 1) * s + x * 2];
                    let e = src[(y * 2 + 1) * s + x * 2 + 1];
                    for k in 0..4 {
                        d[y * h + x][k] = (a[k] + b[k] + c[k] + e[k]) * 0.25;
                    }
                }
            }
            levels.push((h, d));
        }
        let mut colour: Vec<C> = vec![[0.25, 0.3, 0.12]; 1];
        {
            let top = levels.last().unwrap().1[0];
            if top[3] > 1e-5 {
                colour[0] = [top[0] / top[3], top[1] / top[3], top[2] / top[3]];
            }
        }
        /* pull: fill every clear texel from the level above */
        for li in (0..levels.len() - 1).rev() {
            let (s, src) = (levels[li].0, &levels[li].1);
            let half = s / 2;
            let mut next = vec![[0f32; 3]; s * s];
            for y in 0..s {
                for x in 0..s {
                    let p = src[y * s + x];
                    let up = colour[(y / 2).min(half - 1) * half + (x / 2).min(half - 1)];
                    let a = p[3];
                    next[y * s + x] = if a > 0.35 {
                        [p[0] / a, p[1] / a, p[2] / a]
                    } else if a > 0.002 {
                        let t = a / 0.35;
                        mix(up, [p[0] / a, p[1] / a, p[2] / a], t)
                    } else {
                        up
                    };
                }
            }
            colour = next;
        }
        for i in 0..n * n {
            for k in 0..3 {
                out[i * 4 + k] = (sat(colour[i][k]) * 255.0 + 0.5) as u8;
            }
            out[i * 4 + 3] = (sat(self.p[i][3]) * 255.0 + 0.5) as u8;
        }
    }
}
