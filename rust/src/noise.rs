//! Small, fast, tiling noise. Whole layers are generated row by row (much cheaper than
//! hashing at every pixel), and the loops are plain enough for the compiler to vectorise.

pub const TAU: f32 = std::f32::consts::TAU;
pub const PI: f32 = std::f32::consts::PI;

#[inline]
pub fn sat(v: f32) -> f32 {
    if v < 0.0 {
        0.0
    } else if v > 1.0 {
        1.0
    } else {
        v
    }
}
#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}
#[inline]
pub fn smooth(a: f32, b: f32, v: f32) -> f32 {
    let t = sat((v - a) / (b - a));
    t * t * (3.0 - 2.0 * t)
}

#[inline]
pub fn hash_u(x: u32) -> u32 {
    let mut h = x.wrapping_mul(0x9E37_79B1);
    h ^= h >> 15;
    h = h.wrapping_mul(0x85EB_CA77);
    h ^= h >> 13;
    h = h.wrapping_mul(0xC2B2_AE3D);
    h ^ (h >> 16)
}
#[inline]
pub fn hf(x: i32, y: i32, s: u32) -> f32 {
    let h = hash_u((x as u32).wrapping_mul(73_856_093) ^ (y as u32).wrapping_mul(19_349_663) ^ s.wrapping_mul(83_492_791));
    (h >> 8) as f32 / 16_777_216.0
}

/// a tiny xorshift generator for placing things
pub struct Rng(u32);
impl Rng {
    pub fn new(seed: u32) -> Rng {
        Rng(hash_u(seed.wrapping_add(0x1234_5678)) | 1)
    }
    #[inline]
    pub fn u(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
    /// 0..1
    #[inline]
    pub fn f(&mut self) -> f32 {
        (self.u() >> 8) as f32 / 16_777_216.0
    }
    #[inline]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f()
    }
    /// -a..a
    #[inline]
    pub fn sym(&mut self, a: f32) -> f32 {
        (self.f() * 2.0 - 1.0) * a
    }
    #[inline]
    pub fn int(&mut self, n: usize) -> usize {
        (self.u() as usize) % n.max(1)
    }
    #[inline]
    pub fn chance(&mut self, p: f32) -> bool {
        self.f() < p
    }
    /// roughly normal, about -1..1
    #[inline]
    pub fn bell(&mut self) -> f32 {
        (self.f() + self.f() + self.f()) * 0.6667 - 1.0
    }
}

/// add amp * (gradient noise, about -1..1) with cx by cy cells over a w by w tile
pub fn perlin_add(out: &mut [f32], w: usize, cx: usize, cy: usize, seed: u32, amp: f32) {
    let cx = cx.max(1);
    let cy = cy.max(1);
    let mut gx = vec![0f32; cx * cy];
    let mut gy = vec![0f32; cx * cy];
    let mut table = [(0f32, 0f32); 64];
    for (i, t) in table.iter_mut().enumerate() {
        let a = i as f32 / 64.0 * TAU;
        *t = (a.cos(), a.sin());
    }
    for j in 0..cy {
        for i in 0..cx {
            let k = (hash_u((i as u32).wrapping_mul(374_761_393) ^ (j as u32).wrapping_mul(668_265_263) ^ seed.wrapping_mul(2_246_822_519)) >> 11) as usize & 63;
            gx[j * cx + i] = table[k].0;
            gy[j * cx + i] = table[k].1;
        }
    }
    let mut i0 = vec![0usize; w];
    let mut i1 = vec![0usize; w];
    let mut fxs = vec![0f32; w];
    let mut wxs = vec![0f32; w];
    for x in 0..w {
        let u = (x as f32 + 0.5) * cx as f32 / w as f32;
        let k = u as usize;
        let f = u - k as f32;
        i0[x] = k % cx;
        i1[x] = (k + 1) % cx;
        fxs[x] = f;
        wxs[x] = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    }
    let a = amp * 1.41;
    for y in 0..w {
        let v = (y as f32 + 0.5) * cy as f32 / w as f32;
        let k = v as usize;
        let fy = v - k as f32;
        let wy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0);
        let r0 = (k % cy) * cx;
        let r1 = ((k + 1) % cy) * cx;
        let (g0x, g0y) = (&gx[r0..r0 + cx], &gy[r0..r0 + cx]);
        let (g1x, g1y) = (&gx[r1..r1 + cx], &gy[r1..r1 + cx]);
        let row = &mut out[y * w..(y + 1) * w];
        for x in 0..w {
            let (p, q, f, s) = (i0[x], i1[x], fxs[x], wxs[x]);
            let n00 = g0x[p] * f + g0y[p] * fy;
            let n10 = g0x[q] * (f - 1.0) + g0y[q] * fy;
            let n01 = g1x[p] * f + g1y[p] * (fy - 1.0);
            let n11 = g1x[q] * (f - 1.0) + g1y[q] * (fy - 1.0);
            let top = n00 + (n10 - n00) * s;
            let bottom = n01 + (n11 - n01) * s;
            row[x] += a * (top + (bottom - top) * wy);
        }
    }
}

/// layered noise, centred on 0.5 (mostly 0.2..0.8)
pub fn fbm(w: usize, cx: usize, cy: usize, octaves: usize, gain: f32, seed: u32) -> Vec<f32> {
    let mut out = vec![0f32; w * w];
    let (mut amp, mut norm, mut kx, mut ky) = (1.0f32, 0.0f32, cx, cy);
    for o in 0..octaves {
        if kx > w / 2 || ky > w / 2 {
            break;
        }
        perlin_add(&mut out, w, kx, ky, seed.wrapping_add(o as u32 * 97), amp);
        norm += amp;
        amp *= gain;
        kx *= 2;
        ky *= 2;
    }
    let k = 0.5 / norm.max(1e-3);
    for v in out.iter_mut() {
        *v = 0.5 + *v * k;
    }
    out
}


/// read a square layer at a pixel position, wrapping, bilinear (w a power of two)
#[inline]
pub fn tap(l: &[f32], w: usize, x: f32, y: f32) -> f32 {
    let m = w - 1;
    let (xf, yf) = (x.floor(), y.floor());
    let (fx, fy) = (x - xf, y - yf);
    let x0 = (xf as i32) as usize & m;
    let y0 = (yf as i32) as usize & m;
    let x1 = (x0 + 1) & m;
    let y1 = (y0 + 1) & m;
    let a = l[y0 * w + x0] + (l[y0 * w + x1] - l[y0 * w + x0]) * fx;
    let b = l[y1 * w + x0] + (l[y1 * w + x1] - l[y1 * w + x0]) * fx;
    a + (b - a) * fy
}

/// nearest read, wrapping
#[inline]
pub fn tapn(l: &[f32], w: usize, x: i32, y: i32) -> f32 {
    let m = w - 1;
    l[((y as usize) & m) * w + ((x as usize) & m)]
}

/// feature points on a jittered tiling grid
pub struct Cells {
    pub nx: i32,
    pub ny: i32,
    pts: Vec<[f32; 2]>,
}
pub struct Hit {
    pub f1: f32,
    pub f2: f32,
    /// index of the nearest point
    pub id: usize,
    /// from the nearest point to the query, in cells
    pub dx: f32,
    pub dy: f32,
}
impl Cells {
    pub fn new(nx: i32, ny: i32, jitter: f32, seed: u32) -> Cells {
        let mut pts = Vec::with_capacity((nx * ny) as usize);
        for j in 0..ny {
            for i in 0..nx {
                pts.push([0.5 + (hf(i, j, seed) - 0.5) * jitter, 0.5 + (hf(i, j, seed.wrapping_add(5)) - 0.5) * jitter]);
            }
        }
        Cells { nx, ny, pts }
    }
    /// u, v in tile units (0..1 repeats)
    #[inline]
    pub fn at(&self, u: f32, v: f32) -> Hit {
        let (x, y) = (u * self.nx as f32, v * self.ny as f32);
        let (xf, yf) = (x.floor(), y.floor());
        let (xi, yi) = (xf as i32, yf as i32);
        let mut h = Hit { f1: 81.0, f2: 81.0, id: 0, dx: 0.0, dy: 0.0 };
        let mut wy = (yi - 1).rem_euclid(self.ny);
        for j in -1..=1 {
            let mut wx = (xi - 1).rem_euclid(self.nx);
            for i in -1..=1 {
                let k = (wy * self.nx + wx) as usize;
                let p = self.pts[k];
                let dx = x - (xf + i as f32 + p[0]);
                let dy = y - (yf + j as f32 + p[1]);
                let d = dx * dx + dy * dy;
                if d < h.f1 {
                    h.f2 = h.f1;
                    h.f1 = d;
                    h.id = k;
                    h.dx = dx;
                    h.dy = dy;
                } else if d < h.f2 {
                    h.f2 = d;
                }
                wx += 1;
                if wx == self.nx {
                    wx = 0;
                }
            }
            wy += 1;
            if wy == self.ny {
                wy = 0;
            }
        }
        h.f1 = h.f1.sqrt();
        h.f2 = h.f2.sqrt();
        h
    }
}

/// wrapping box blur of a square layer, radius r (two passes: close to a gaussian)
pub fn blur(src: &[f32], w: usize, r: usize, passes: usize) -> Vec<f32> {
    let mut a = src.to_vec();
    if r == 0 {
        return a;
    }
    let r = r.min(w / 2 - 1);
    let m = w - 1;
    let k = 1.0 / (2 * r + 1) as f32;
    let mut b = vec![0f32; w * w];
    let mut acc = vec![0f32; w];
    for _ in 0..passes {
        for y in 0..w {
            let row = &a[y * w..(y + 1) * w];
            let mut s = 0.0;
            for i in 0..=2 * r {
                s += row[(i + w - r) & m];
            }
            let out = &mut b[y * w..(y + 1) * w];
            for x in 0..w {
                out[x] = s * k;
                s += row[(x + r + 1) & m] - row[(x + w - r) & m];
            }
        }
        for v in acc.iter_mut() {
            *v = 0.0;
        }
        for i in 0..=2 * r {
            let row = &b[((i + w - r) & m) * w..];
            for x in 0..w {
                acc[x] += row[x];
            }
        }
        for y in 0..w {
            let add = ((y + r + 1) & m) * w;
            let sub = ((y + w - r) & m) * w;
            let out = &mut a[y * w..(y + 1) * w];
            for x in 0..w {
                out[x] = acc[x] * k;
                acc[x] += b[add + x] - b[sub + x];
            }
        }
    }
    a
}
