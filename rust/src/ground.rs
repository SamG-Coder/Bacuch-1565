//! The ground: turf, trodden earth, mud, gravel, forest litter, tilled soil, hay and rock.
//! Everything is laid down thing by thing (blade, needle, pebble) with a height test, so
//! what lies on top really does.

use crate::canvas::{mix, mul, pick, rgb, Blade, Finish, HeightMap, Leafy, Mat, Stone, C};
use crate::noise::{sat, smooth, tap, tapn, Cells, Rng, PI, TAU};
use crate::shapes;

/// where small round things have been put, so the next ones sit between them
pub struct Placer {
    tile: f32,
    n: usize,
    cells: Vec<Vec<[f32; 3]>>,
}
impl Placer {
    pub fn new(tile: f32, cell: f32) -> Placer {
        let n = ((tile / cell).floor() as usize).max(3);
        Placer { tile, n, cells: vec![Vec::new(); n * n] }
    }
    pub fn try_add(&mut self, x: f32, y: f32, r: f32, tight: f32) -> bool {
        let size = self.tile / self.n as f32;
        let reach = ((r * 2.0 * tight) / size).ceil().max(1.0) as i32;
        let reach = reach.min(self.n as i32 / 2);
        let (cx, cy) = ((x / size).floor() as i32, (y / size).floor() as i32);
        for j in -reach..=reach {
            for i in -reach..=reach {
                let k = (cy + j).rem_euclid(self.n as i32) as usize * self.n + (cx + i).rem_euclid(self.n as i32) as usize;
                for p in &self.cells[k] {
                    let mut dx = (x - p[0]).abs();
                    let mut dy = (y - p[1]).abs();
                    if dx > self.tile * 0.5 {
                        dx = self.tile - dx;
                    }
                    if dy > self.tile * 0.5 {
                        dy = self.tile - dy;
                    }
                    let need = (r + p[2]) * tight;
                    if dx * dx + dy * dy < need * need {
                        return false;
                    }
                }
            }
        }
        let k = cy.rem_euclid(self.n as i32) as usize * self.n + cx.rem_euclid(self.n as i32) as usize;
        self.cells[k].push([x.rem_euclid(self.tile), y.rem_euclid(self.tile), r]);
        true
    }
}

/// the height of the painting at a point given in millimetres
pub fn height_at(m: &Mat, x: f32, y: f32) -> f32 {
    let i = m.at(m.px(x) as i32, m.px(y) as i32);
    m.h[i]
}

/// paint a base layer from a function of the pixel
pub fn base<F: FnMut(usize) -> (C, f32, f32)>(m: &mut Mat, mut f: F) {
    for i in 0..m.n * m.n {
        let (c, h, r) = f(i);
        m.c[i] = c;
        m.h[i] = h;
        m.r[i] = r;
    }
}

/// granular soil: two browns in clouds, pale grit and dark pores
fn soil_base(m: &mut Mat, dark: C, light: C, grit: C, relief: f32, seed: u32) {
    let big = m.noise_mm(420.0, 4, 0.58, seed);
    let mid = m.noise_mm(75.0, 3, 0.62, seed + 1);
    let fine = m.noise_mm(11.0, 2, 0.7, seed + 2);
    base(m, |i| {
        let t = smooth(0.34, 0.68, big[i] * 0.6 + mid[i] * 0.4);
        let mut c = mix(dark, light, t);
        let g = fine[i] - 0.5;
        c = mul(c, 1.0 + g * 0.85);
        let s = smooth(0.69, 0.8, fine[i]);
        c = mix(c, grit, s * 0.75);
        let pore = smooth(0.33, 0.22, fine[i]);
        c = mul(c, 1.0 - pore * 0.4);
        (c, (big[i] - 0.5) * relief + (mid[i] - 0.5) * relief * 0.55 + g * relief * 0.18, 0.96)
    });
}

#[allow(clippy::too_many_arguments)]
fn scatter_stones(m: &mut Mat, rng: &mut Rng, speck: &[f32], count: usize, rmin: f32, rmax: f32, palette: &[(u32, f32)], sink: f32, rise: f32, rough: f32, lumpy: f32, facet: f32) {
    let w = m.tile_mm();
    for _ in 0..count {
        let r = rmin + (rmax - rmin) * rng.f() * rng.f();
        let (x, y) = (rng.f() * w, rng.f() * w);
        let aspect = rng.range(0.62, 1.0);
        let col = mul(pick(rng, palette), rng.range(0.86, 1.14));
        let h = height_at(m, x, y);
        m.stone(
            &Stone { x, y, rx: r, ry: r * aspect, ang: rng.f() * TAU, z: h - r * sink, rise: r * rise * rng.range(0.75, 1.25), col, rough, lumpy, facet, speck: 0.34, seed: rng.u() },
            speck,
        );
    }
}

/// loose straws, twigs and blades lying about
#[allow(clippy::too_many_arguments)]
fn litter(m: &mut Mat, rng: &mut Rng, count: usize, len: (f32, f32), width: (f32, f32), cols: &[(u32, f32)], z: (f32, f32), curve: f32, rough: f32, on_surface: bool) {
    let w = m.tile_mm();
    for _ in 0..count {
        let (x, y) = (rng.f() * w, rng.f() * w);
        let c = mul(pick(rng, cols), rng.range(0.84, 1.16));
        let mut lift = rng.range(z.0, z.1);
        if on_surface {
            lift += height_at(m, x, y);
        }
        m.blade(&Blade {
            x,
            y,
            ang: rng.f() * TAU,
            len: rng.range(len.0, len.1),
            curve: rng.sym(curve),
            width: rng.range(width.0, width.1),
            tip: 0.45,
            z: [lift, lift + rng.range(0.0, 3.0), lift + rng.sym(2.0)],
            c0: mul(c, rng.range(0.85, 1.05)),
            c1: mul(c, rng.range(0.95, 1.2)),
            rough,
            round: 1.2,
            rib: 0.08,
            side: 0.16,
        });
    }
}

/// a flat rosette or cluster of ground leaves
#[allow(clippy::too_many_arguments)]
fn rosette(m: &mut Mat, rng: &mut Rng, x: f32, y: f32, prof: &shapes::Profile, leaves: usize, len: (f32, f32), wide: f32, cols: &[(u32, f32)], z: f32, veins: f32) {
    let start = rng.f() * TAU;
    let base_col = pick(rng, cols);
    for k in 0..leaves {
        let a = start + k as f32 / leaves as f32 * TAU + rng.sym(0.35);
        let l = rng.range(len.0, len.1);
        let col = mul(base_col, rng.range(0.84, 1.18));
        let rib = mix(col, rgb(0xa0aa62), 0.55);
        let g = Leafy { x: m.px(x + a.cos() * 4.0), y: m.px(y + a.sin() * 4.0), ang: a, len: m.px(l), wide: wide * rng.range(0.85, 1.15), bend: rng.sym(0.16), prof };
        let lift = z + rng.sym(5.0);
        m.leaf(&g, lift - 6.0, lift + rng.sym(5.0), rng.range(-1.0, 3.5), col, rib, veins, 0.8);
    }
}

/// three heart-shaped leaflets, each with its pale chevron
fn trefoil(m: &mut Mat, rng: &mut Rng, x: f32, y: f32, size: f32, col: C, z: f32, prof: &shapes::Profile) {
    let start = rng.f() * TAU;
    for k in 0..3 {
        let a = start + k as f32 / 3.0 * TAU + rng.sym(0.14);
        let g = Leafy { x: m.px(x), y: m.px(y), ang: a, len: m.px(size), wide: 1.08, bend: 0.0, prof };
        let pale = mix(col, rgb(0x9aa876), 0.55);
        let rim = mul(col, 1.12);
        crate::canvas::raster_leaf(&g, |px, py, cov, s, t, across| {
            let i = m.at(px, py);
            let mut c = mul(col, if t > 0.0 { 0.93 } else { 1.06 } * (0.86 + 0.24 * s));
            let v = (s - 0.56 + t.abs() * 0.2).abs();
            if v < 0.085 && t.abs() < 0.78 {
                c = mix(c, pale, 0.7);
            }
            if across.abs() < 0.7 {
                c = mix(c, rim, 0.8);
            }
            m.put(i, cov, z + 2.5 * s + 1.5 * t * t, c, 0.8);
        });
    }
}

/* ------------------------------------------------------------------ turf */

pub fn grass(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(101);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 9.0;
    soil_base(m, rgb(0x2a2113), rgb(0x4b3d24), rgb(0x766544), 5.0, 1001);

    /* last year's grass, matted flat: the pale thatch glimpsed between the clumps */
    const THATCH: &[(u32, f32)] = &[(0x6a5930, 3.0), (0x8a7744, 3.0), (0x514024, 3.0), (0xa8955e, 1.2), (0x77662f, 2.0), (0x3f4a1e, 1.4)];
    let flow = m.noise_mm(520.0, 2, 0.5, 1011);
    for _ in 0..(17000.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let lie = tap(&flow, m.n, m.px(x), m.px(y)) * 9.0;
        let c = mul(pick(r, THATCH), r.range(0.82, 1.22));
        let z = r.range(4.0, 19.0);
        m.blade(&Blade { x, y, ang: lie + r.bell() * 1.5, len: r.range(22.0, 78.0), curve: r.sym(0.7), width: r.range(1.8, 3.4), tip: 0.4, z: [z, z + 2.0, z], c0: mul(c, 0.86), c1: mul(c, 1.1), rough: 0.9, round: 1.0, rib: 0.1, side: 0.18 });
    }

    /* the bunches */
    const GREENS: &[(u32, u32)] = &[(0x39441a, 0x74802f), (0x45501d, 0x889038), (0x29351a, 0x55662a), (0x41472a, 0x7c8250), (0x53501f, 0x9a9140)];
    let dryness = m.noise_mm(640.0, 2, 0.55, 1021);
    let lush = m.noise_mm(900.0, 2, 0.5, 1022);
    let grid = (19.0 * area.sqrt()).round().max(4.0) as i32;
    let step = w / grid as f32;
    let mut order: Vec<usize> = (0..(grid * grid) as usize).collect();
    for i in (1..order.len()).rev() {
        let j = r.int(i + 1);
        order.swap(i, j);
    }
    for k in order {
        let (gx, gy) = ((k as i32 % grid) as f32, (k as i32 / grid) as f32);
        if r.chance(0.06) {
            continue;
        }
        let cx = (gx + r.range(0.05, 0.95)) * step;
        let cy = (gy + r.range(0.05, 0.95)) * step;
        let dry = tap(&dryness, m.n, m.px(cx), m.px(cy));
        let green = tap(&lush, m.n, m.px(cx), m.px(cy));
        let straw_bunch = r.chance(smooth(0.5, 0.72, dry) * 0.7 + 0.06);
        let (c0, c1) = if straw_bunch {
            (rgb(0x625028), rgb(0xb5a064))
        } else {
            let pickw = if green > 0.56 { [0.34, 0.34, 0.22, 0.08, 0.02] } else if green < 0.44 { [0.22, 0.1, 0.12, 0.3, 0.26] } else { [0.34, 0.24, 0.18, 0.14, 0.1] };
            let mut t = r.f();
            let mut idx = 4;
            for (i, p) in pickw.iter().enumerate() {
                t -= p;
                if t <= 0.0 {
                    idx = i;
                    break;
                }
            }
            (rgb(GREENS[idx].0), rgb(GREENS[idx].1))
        };
        let vigour = r.range(0.55, 1.35);
        let blades = (r.range(30.0, 60.0) * vigour) as usize;
        let radius = r.range(24.0, 66.0) * vigour;
        /* bunches in a patch tend to lie the same way */
        let lean = tap(&flow, m.n, m.px(cx), m.px(cy)) * 11.0 + r.sym(1.3);
        let lean_amount = r.range(0.25, 0.86);
        let light = r.range(0.84, 1.16);
        for b in 0..blades {
            let a = r.f() * TAU;
            let d = r.f().sqrt() * radius;
            let (x, y) = (cx + a.cos() * d, cy + a.sin() * d);
            /* outward from the heart of the bunch, bent by the way the bunch lies */
            let mut dir = a + r.bell() * 1.0;
            let mut diff = (lean - dir).rem_euclid(TAU);
            if diff > PI {
                diff -= TAU;
            }
            dir += diff * lean_amount;
            let len = r.range(38.0, 128.0) * vigour.sqrt();
            let rank = b as f32 / blades as f32;
            let root = 11.0 + 9.0 * rank + r.range(0.0, 5.0);
            let mid = root + r.range(7.0, 30.0) * vigour;
            let tip = mid - r.range(2.0, 18.0);
            let shade = light * r.range(0.82, 1.18) * (0.78 + 0.34 * rank);
            let mut a0 = mul(c0, shade);
            let mut a1 = mul(c1, shade);
            if !straw_bunch && r.chance(0.13) {
                a0 = mul(rgb(0x6c5a2a), shade);
                a1 = mul(rgb(0xb09a58), shade);
            } else if !straw_bunch && r.chance(0.12) {
                a1 = mix(a1, mul(rgb(0x99803c), shade), 0.75);
            }
            m.blade(&Blade { x, y, ang: dir, len, curve: r.sym(1.25), width: r.range(3.0, 6.4), tip: 0.1, z: [root, mid, tip], c0: a0, c1: a1, rough: 0.82, round: 1.6, rib: 0.14, side: 0.17 });
        }
    }

    /* strays that break up the bunches */
    const STRAYS: &[(u32, f32)] = &[(0x4c5a22, 3.0), (0x66702c, 3.0), (0x344218, 2.0), (0x867a36, 1.5), (0x56603e, 1.0)];
    for _ in 0..(7800.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let c = mul(pick(r, STRAYS), r.range(0.82, 1.2));
        let z = r.range(11.0, 32.0);
        m.blade(&Blade { x, y, ang: r.f() * TAU, len: r.range(25.0, 85.0), curve: r.sym(1.4), width: r.range(2.8, 5.6), tip: 0.1, z: [z - 8.0, z + 4.0, z], c0: mul(c, 0.72), c1: mul(c, 1.18), rough: 0.82, round: 1.4, rib: 0.14, side: 0.16 });
    }

    /* broad leaves: plantain, dandelion, clover and small herbs */
    let lance = shapes::lance();
    let dandelion = shapes::dandelion();
    let oval = shapes::oval();
    let clover = shapes::clover();
    const HERB: &[(u32, f32)] = &[(0x47601f, 3.0), (0x57702a, 2.0), (0x395018, 2.0), (0x66782c, 1.0)];
    for _ in 0..(15.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let n = 4 + r.int(5);
        let z = r.range(22.0, 36.0);
        let wide = r.range(0.8, 1.15);
        rosette(m, r, x, y, &lance, n, (22.0, 58.0), wide, HERB, z, 2.6);
    }
    for _ in 0..(8.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let n = 5 + r.int(5);
        let z = r.range(18.0, 34.0);
        rosette(m, r, x, y, &dandelion, n, (30.0, 70.0), 1.1, HERB, z, 3.5);
    }
    for _ in 0..(55.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let n = 3 + r.int(5);
        let z = r.range(16.0, 38.0);
        let wide = r.range(0.9, 1.4);
        rosette(m, r, x, y, &oval, n, (7.0, 17.0), wide, HERB, z, 2.0);
    }
    for _ in 0..(19.0 * area) as usize {
        let (cx, cy) = (r.f() * w, r.f() * w);
        let spread = r.range(40.0, 120.0);
        let col = pick(r, &[(0x436022, 3.0), (0x4f6c2a, 2.0), (0x38521c, 1.5)]);
        let z = r.range(22.0, 34.0);
        for _ in 0..(r.range(8.0, 34.0) as usize) {
            let (x, y) = (cx + r.bell() * spread, cy + r.bell() * spread);
            let size = r.range(9.5, 16.5);
            let shade = r.range(0.84, 1.18);
            let lift = z + r.sym(7.0);
            trefoil(m, r, x, y, size, mul(col, shade), lift, &clover);
        }
    }

    /* long pale straws lying over everything */
    const STRAW: &[(u32, f32)] = &[(0xab9660, 3.0), (0x8f7b48, 3.0), (0xc3ae76, 1.2), (0x76663c, 2.0)];
    for _ in 0..(1500.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let lie = tap(&flow, m.n, m.px(x), m.px(y)) * 7.0;
        let c = mul(pick(r, STRAW), r.range(0.85, 1.15));
        let z = r.range(20.0, 50.0);
        m.blade(&Blade { x, y, ang: lie + r.sym(2.2), len: r.range(50.0, 180.0), curve: r.sym(0.9), width: r.range(2.0, 3.8), tip: 0.4, z: [z - 8.0, z + 4.0, z - 4.0], c0: mul(c, 0.84), c1: mul(c, 1.12), rough: 0.78, round: 1.2, rib: 0.12, side: 0.2 });
    }

    /* fallen seeds and the odd tiny flower */
    let seed = shapes::seed();
    for _ in 0..(260.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let a = r.f() * TAU;
        let col = mul(pick(r, &[(0xb4a06a, 2.0), (0x93804e, 2.0), (0x7c6038, 1.0)]), r.range(0.85, 1.15));
        let z = r.range(28.0, 46.0);
        for k in 0..5 {
            let at = k as f32 * 5.0;
            let g = Leafy { x: m.px(x + a.cos() * at), y: m.px(y + a.sin() * at), ang: a + if k % 2 == 0 { 0.6 } else { -0.6 }, len: m.px(9.0), wide: 1.2, bend: 0.0, prof: &seed };
            m.leaf(&g, z, z, 1.0, col, mul(col, 1.2), 0.0, 0.8);
        }
    }
    let speck = m.noise_mm(8.0, 1, 0.5, 1031);
    for _ in 0..(22.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let col = if r.chance(0.6) { rgb(0xc6c3ac) } else { rgb(0xbf9d22) };
        for _ in 0..(1 + r.int(5)) {
            let (px, py) = (x + r.sym(22.0), y + r.sym(22.0));
            m.stone(&Stone { x: px, y: py, rx: 4.2, ry: 3.6, ang: r.f() * TAU, z: 40.0, rise: 3.0, col, rough: 0.8, lumpy: 0.35, facet: 0.0, speck: 0.1, seed: r.u() }, &speck);
        }
    }

    m.cavity(7.0, 12.0, 0.36, 0.13);
    m.cavity(55.0, 26.0, 0.2, 0.07);
    Finish { height: HeightMap { mid: 0.52, span: 52.0, reference: None }, relief: 0.34, soften: true, ground: true }
}

/* ------------------------------------------------------------------ trodden earth */

/// press a boot or a hoof into soft ground; returns nothing, changes height and tone
fn print_boot(m: &mut Mat, x: f32, y: f32, ang: f32, scale: f32, depth: f32, rim: f32, dark: f32) {
    let (cs, sn) = (ang.cos(), ang.sin());
    let reach = 190.0 * scale;
    let px0 = m.px(x - reach) as i32;
    let px1 = m.px(x + reach) as i32;
    let py0 = m.px(y - reach) as i32;
    let py1 = m.px(y + reach) as i32;
    let mm = 1.0 / m.ppm;
    for py in py0..=py1 {
        for px in px0..=px1 {
            let dx = px as f32 * mm - x;
            let dy = py as f32 * mm - y;
            let u = (dx * cs + dy * sn) / scale;
            let v = (-dx * sn + dy * cs) / scale;
            /* u along the foot: sole forward, heel behind */
            let wob = ((u * 0.071).sin() * (v * 0.093).cos()) * 0.05;
            let sole = (((u - 52.0) / 76.0).powi(2) + (v / 49.0).powi(2)).sqrt();
            let heel = (((u + 78.0) / 40.0).powi(2) + (v / 38.0).powi(2)).sqrt();
            let q = sole.min(heel) + wob;
            if q > 1.45 {
                continue;
            }
            let i = m.at(px, py);
            if q < 1.0 {
                let q4 = q * q * q * q;
                let push = depth * (1.0 - q4) * (0.82 + 0.18 * if u > -20.0 { 1.0 } else { 1.25 });
                m.h[i] -= push;
                m.scale(i, 1.0 - dark * (1.0 - q4));
                m.r[i] -= 0.08 * (1.0 - q4);
            } else {
                let t = (q - 1.0) / 0.45;
                m.h[i] += rim * (PI * t).sin();
                m.scale(i, 1.0 + 0.05 * (PI * t).sin());
            }
        }
    }
}

fn print_hoof(m: &mut Mat, x: f32, y: f32, ang: f32, radius: f32, depth: f32, rim: f32, dark: f32) {
    let (cs, sn) = (ang.cos(), ang.sin());
    let reach = radius * 1.8;
    let mm = 1.0 / m.ppm;
    for py in m.px(y - reach) as i32..=m.px(y + reach) as i32 {
        for px in m.px(x - reach) as i32..=m.px(x + reach) as i32 {
            let dx = px as f32 * mm - x;
            let dy = py as f32 * mm - y;
            let u = dx * cs + dy * sn;
            let v = -dx * sn + dy * cs;
            let d = (u * u * 0.85 + v * v).sqrt();
            let open = smooth(-radius * 0.7, -radius * 0.2, u);
            let band = (d - radius * 0.74) / (radius * 0.32);
            let i = m.at(px, py);
            if band.abs() < 1.0 {
                let k = (1.0 - band * band) * open;
                m.h[i] -= depth * k;
                m.scale(i, 1.0 - dark * k);
            } else if band > 1.0 && band < 2.0 {
                let k = (PI * (band - 1.0)).sin() * open;
                m.h[i] += rim * k;
            }
        }
    }
}

const PEBBLE: &[(u32, f32)] = &[(0x8b8478, 3.0), (0x9c8d6f, 3.0), (0x6c5b47, 2.0), (0xb2a992, 1.2), (0x544a3f, 1.4), (0x8c6e56, 0.6)];

pub fn dirt(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(202);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 9.0;
    soil_base(m, rgb(0x72604a), rgb(0x9a8768), rgb(0xb8a98e), 9.0, 2001);
    let speck = m.noise_mm(9.0, 2, 0.6, 2005);
    /* patches of loose pale dust and of darker, packed damp earth */
    let dust = m.noise_mm(240.0, 4, 0.62, 2011);
    let packed = m.noise_mm(380.0, 4, 0.6, 2012);
    let crumbs = m.noise_mm(34.0, 3, 0.66, 2013);
    for i in 0..m.c.len() {
        let d = smooth(0.53, 0.68, dust[i]);
        let p = smooth(0.54, 0.66, packed[i]) * (1.0 - d);
        m.tint(i, rgb(0xb09c7c), d * 0.5);
        m.tint(i, rgb(0x5c4a36), p * 0.55);
        m.scale(i, 1.0 + (crumbs[i] - 0.5) * 0.5 * (1.0 - p * 0.6));
        m.h[i] += (crumbs[i] - 0.5) * 7.0 * (1.0 - p * 0.7) + (dust[i] - 0.5) * 3.0;
        m.r[i] -= p * 0.1;
    }

    /* the surface crazed where it has baked hard */
    let plates = Cells::new(34, 34, 0.95, 2007);
    let warp = m.noise_mm(110.0, 3, 0.6, 2008);
    let where_ = m.noise_mm(600.0, 2, 0.5, 2009);
    let n = m.n;
    let inv = 1.0 / n as f32;
    for y in 0..n {
        for x in 0..n {
            let i = y * n + x;
            let k = smooth(0.55, 0.68, where_[i]);
            if k <= 0.0 {
                continue;
            }
            let o = (warp[i] - 0.5) * 0.09;
            let h = plates.at(x as f32 * inv + o, y as f32 * inv - o * 0.7);
            let gap = 1.0 - smooth(0.015, 0.07, h.f2 - h.f1);
            if gap > 0.0 {
                m.scale(i, 1.0 - 0.28 * gap * k);
                m.h[i] -= 2.2 * gap * k;
            }
        }
    }

    for _ in 0..(16.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let s = r.range(0.82, 1.1);
        print_boot(m, x, y, r.f() * TAU, s, r.range(5.0, 10.0), 2.6, 0.1);
    }
    for _ in 0..(14.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        print_hoof(m, x, y, r.f() * TAU, r.range(48.0, 62.0), r.range(5.0, 10.0), 2.4, 0.13);
    }

    scatter_stones(m, r, &speck, (5200.0 * area) as usize, 2.6, 6.0, PEBBLE, 0.5, 0.95, 0.9, 0.35, 0.5);
    scatter_stones(m, r, &speck, (900.0 * area) as usize, 6.0, 16.0, PEBBLE, 0.5, 0.9, 0.86, 0.32, 0.55);
    scatter_stones(m, r, &speck, (130.0 * area) as usize, 16.0, 38.0, PEBBLE, 0.46, 0.74, 0.84, 0.3, 0.5);

    litter(m, r, (520.0 * area) as usize, (12.0, 62.0), (1.2, 2.4), &[(0xb9a470, 3.0), (0x8e7a4c, 3.0), (0x68563a, 2.0)], (0.2, 2.0), 0.6, 0.9, true);
    litter(m, r, (90.0 * area) as usize, (20.0, 100.0), (2.0, 4.5), &[(0x4a3a28, 3.0), (0x5e4a30, 2.0)], (1.0, 3.5), 0.9, 0.9, true);
    litter(m, r, (110.0 * area) as usize, (14.0, 55.0), (2.4, 4.6), &[(0x6a7034, 3.0), (0x7e7438, 2.0), (0x515a26, 1.0)], (0.2, 2.0), 1.0, 0.85, true);

    m.cavity(8.0, 6.0, 0.42, 0.14);
    m.cavity(60.0, 14.0, 0.14, 0.05);
    Finish { height: HeightMap { mid: 0.55, span: 32.0, reference: None }, relief: 0.82, soften: true, ground: true }
}

pub fn mud(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(303);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 10.0;
    let big = m.noise_mm(620.0, 3, 0.55, 3001);
    let lumps = m.noise_mm(165.0, 3, 0.55, 3002);
    let small = m.noise_mm(38.0, 3, 0.6, 3003);
    let speck = m.noise_mm(10.0, 2, 0.65, 3004);
    base(m, |i| {
        let mut c = mix(rgb(0x3f3223), rgb(0x514130), smooth(0.35, 0.68, lumps[i] * 0.6 + big[i] * 0.4));
        c = mul(c, 1.0 + (speck[i] - 0.5) * 0.5);
        (c, (big[i] - 0.5) * 40.0 + (lumps[i] - 0.5) * 26.0 + (small[i] - 0.5) * 9.0 + (speck[i] - 0.5) * 1.4, 0.7)
    });
    scatter_stones(m, r, &speck, (2600.0 * area) as usize, 6.0, 30.0, &[(0x4b3a27, 3.0), (0x5a4731, 2.0), (0x3d2f20, 2.0)], 0.5, 0.74, 0.66, 0.48, 0.45);
    for _ in 0..(18.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let s = r.range(0.85, 1.15);
        print_boot(m, x, y, r.f() * TAU, s, r.range(12.0, 24.0), r.range(4.0, 8.0), 0.13);
    }
    for _ in 0..(24.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        print_hoof(m, x, y, r.f() * TAU, r.range(50.0, 66.0), r.range(12.0, 22.0), r.range(3.0, 7.0), 0.16);
    }
    scatter_stones(m, r, &speck, (130.0 * area) as usize, 4.0, 18.0, PEBBLE, 0.7, 0.8, 0.6, 0.3, 0.5);
    litter(m, r, (260.0 * area) as usize, (16.0, 80.0), (1.4, 3.0), &[(0x8d7848, 2.0), (0x6a5632, 3.0), (0x4d3d24, 3.0)], (0.0, 1.5), 0.7, 0.65, true);
    m.cavity(14.0, 9.0, 0.4, 0.16);

    /* water stands in the lows: flat, dark and mirror smooth, with a wet collar */
    let mut hist = [0u32; 512];
    for &h in &m.h {
        hist[((h + 128.0) * 2.0).max(0.0).min(511.0) as usize] += 1;
    }
    let want = (m.h.len() as f32 * 0.2) as u32;
    let mut sum = 0;
    let mut k = 0;
    while k < 511 && sum < want {
        sum += hist[k];
        k += 1;
    }
    let level = k as f32 * 0.5 - 128.0;
    let sheen = m.noise_mm(260.0, 3, 0.6, 3009);
    for i in 0..m.h.len() {
        let above = m.h[i] - level;
        if above < 0.0 {
            let deep = sat(-above / 6.0);
            m.tint(i, rgb(0x281d12), 0.3 + 0.28 * deep);
            m.h[i] = level - 0.4 * deep;
            m.r[i] = 0.07;
        } else {
            let wet = 1.0 - smooth(0.0, 7.0, above);
            m.scale(i, 1.0 - 0.24 * wet);
            let dry = smooth(0.42, 0.7, sheen[i]) * smooth(4.0, 18.0, above);
            m.r[i] = 0.62 + 0.2 * dry - 0.4 * wet;
            m.scale(i, 1.0 + 0.1 * dry);
        }
    }
    Finish { height: HeightMap { mid: 0.55, span: 56.0, reference: None }, relief: 0.82, soften: true, ground: true }
}

/* ------------------------------------------------------------------ gravel */

pub fn pebbles(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(404);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 4.0;
    soil_base(m, rgb(0x63513a), rgb(0x8c7655), rgb(0xb09c7c), 6.0, 4001);
    let speck = m.noise_mm(7.0, 3, 0.65, 4005);
    const STONES: &[(u32, f32)] = &[(0x8c877c, 3.0), (0x9d8f72, 3.0), (0x706049, 2.0), (0xb4ab98, 1.3), (0x575048, 1.6), (0x8d6d55, 0.8), (0x77776e, 1.4), (0xbdb5a2, 0.12)];
    let mut placer = Placer::new(w, 40.0);
    for (count, rmin, rmax, tight) in [(52.0f32, 30.0f32, 54.0f32, 0.96f32), (380.0, 15.0, 30.0, 0.88), (1500.0, 7.5, 15.0, 0.82), (3000.0, 4.0, 7.5, 0.72)] {
        let want = (count * area) as usize;
        let mut made = 0;
        let mut tries = 0;
        while made < want && tries < want * 6 {
            tries += 1;
            let rad = r.range(rmin, rmax);
            let (x, y) = (r.f() * w, r.f() * w);
            if !placer.try_add(x, y, rad, tight) {
                continue;
            }
            made += 1;
            let col = mul(pick(r, STONES), r.range(0.85, 1.16));
            let aspect = r.range(0.62, 0.98);
            let z = r.range(-0.42, -0.08) * rad;
            m.stone(&Stone { x, y, rx: rad * 1.06, ry: rad * aspect * 1.06, ang: r.f() * TAU, z, rise: rad * r.range(0.55, 0.9), col, rough: r.range(0.72, 0.9), lumpy: 0.22, facet: r.range(0.2, 0.75), speck: r.range(0.22, 0.46), seed: r.u() }, &speck);
        }
    }
    scatter_stones(m, r, &speck, (5200.0 * area) as usize, 2.2, 4.6, STONES, 0.5, 0.9, 0.9, 0.35, 0.5);
    litter(m, r, (120.0 * area) as usize, (14.0, 60.0), (1.4, 2.6), &[(0xa89462, 2.0), (0x65543a, 2.0)], (1.0, 4.0), 0.6, 0.9, true);
    /* mottles on the stone faces */
    let blot = m.noise_mm(24.0, 3, 0.6, 4011);
    for i in 0..m.c.len() {
        let t = blot[i] - 0.5;
        m.scale(i, 1.0 + t * 0.34);
    }
    m.cavity(9.0, 8.0, 0.52, 0.14);
    m.cavity(40.0, 22.0, 0.16, 0.05);
    Finish { height: HeightMap { mid: 0.52, span: 46.0, reference: None }, relief: 0.72, soften: true, ground: true }
}

/* ------------------------------------------------------------------ under the trees */

pub fn forest_floor(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(505);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 9.0;
    soil_base(m, rgb(0x231b10), rgb(0x3c2e1b), rgb(0x5a482c), 12.0, 5001);

    /* needles in drifts, many layers deep */
    const NEEDLE: &[(u32, f32)] = &[(0x8f6234, 3.0), (0xb08450, 2.0), (0x684628, 3.0), (0x4f3b24, 2.0), (0xc4a470, 1.0), (0x82704a, 1.2)];
    let drift = m.noise_mm(300.0, 3, 0.55, 5011);
    for k in 0..(30000.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let lie = tap(&drift, m.n, m.px(x), m.px(y)) * 14.0;
        let c = mul(pick(r, NEEDLE), r.range(0.78, 1.2));
        let z = r.range(0.0, 6.0) + k as f32 * 0.0002;
        m.blade(&Blade { x, y, ang: lie + r.bell() * 1.7, len: r.range(16.0, 34.0), curve: r.sym(0.5), width: r.range(1.8, 3.0), tip: 0.45, z: [z, z + 1.0, z], c0: mul(c, 0.88), c1: mul(c, 1.14), rough: 0.9, round: 1.1, rib: 0.1, side: 0.22 });
    }

    /* last autumn's leaves, curled and browned */
    let shapes_: [shapes::Profile; 3] = [shapes::oval(), shapes::oak(), shapes::birch()];
    const DEAD: &[(u32, f32)] = &[(0x7d5830, 3.0), (0x94713e, 2.5), (0x5c3f22, 3.0), (0xa38a54, 1.2), (0x6f6030, 1.0), (0x42301c, 2.0)];
    for _ in 0..(520.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let col = mul(pick(r, DEAD), r.range(0.8, 1.18));
        let which = r.int(5).min(2);
        let len = r.range(38.0, 88.0);
        let g = Leafy { x: m.px(x), y: m.px(y), ang: r.f() * TAU, len: m.px(len), wide: r.range(0.75, 1.15), bend: r.sym(0.3), prof: &shapes_[which] };
        let z = r.range(6.0, 14.0);
        m.leaf(&g, z, z + r.sym(5.0), r.range(-3.0, 6.0), col, mul(col, 1.34), 4.5, 0.82);
    }

    /* cushions of moss */
    let patch = m.noise_mm(430.0, 4, 0.58, 5021);
    let tuft = m.noise_mm(13.0, 2, 0.65, 5022);
    let clump = m.noise_mm(48.0, 2, 0.6, 5023);
    for i in 0..m.c.len() {
        let k = smooth(0.6, 0.7, patch[i] + (clump[i] - 0.5) * 0.28 + (tuft[i] - 0.5) * 0.14);
        if k <= 0.0 {
            continue;
        }
        let t = tuft[i];
        let col = mix(rgb(0x22290d), rgb(0x505c1d), smooth(0.3, 0.72, t * 0.7 + clump[i] * 0.3));
        let z = 9.0 + (clump[i] - 0.5) * 22.0 + (t - 0.5) * 7.0 + k * 4.0;
        if z > m.h[i] - 3.0 {
            m.put(i, k, z.max(m.h[i]), col, 0.97);
        }
    }

    /* little plants pushing through: sorrel and seedlings */
    let clover = shapes::clover();
    for _ in 0..(10.0 * area) as usize {
        let (cx, cy) = (r.f() * w, r.f() * w);
        for _ in 0..(4 + r.int(16)) {
            let (x, y) = (cx + r.bell() * 70.0, cy + r.bell() * 70.0);
            let col = mul(rgb(0x4d6a22), r.range(0.8, 1.2));
            let size = r.range(9.0, 17.0);
            let z = r.range(22.0, 30.0);
            trefoil(m, r, x, y, size, col, z, &clover);
        }
    }
    litter(m, r, (520.0 * area) as usize, (22.0, 80.0), (1.4, 2.8), &[(0x9c8654, 2.0), (0x705c36, 2.0)], (12.0, 22.0), 1.1, 0.88, false);

    /* fallen sticks, forked */
    for _ in 0..(46.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let col = mul(pick(r, &[(0x4c3a27, 3.0), (0x6a5640, 2.0), (0x352719, 2.0), (0x7b7260, 0.8)]), r.range(0.85, 1.15));
        let a = r.f() * TAU;
        let len = r.range(90.0, 420.0);
        let thick = r.range(4.0, 11.0);
        let z = r.range(16.0, 26.0);
        m.blade(&Blade { x, y, ang: a, len, curve: r.sym(0.8), width: thick, tip: 0.5, z: [z, z + 3.0, z], c0: col, c1: mul(col, 1.1), rough: 0.88, round: thick * 0.6, rib: 0.1, side: 0.24 });
        for _ in 0..(1 + r.int(3)) {
            let t = r.range(0.2, 0.8);
            let (bx, by) = (x + a.cos() * len * t, y + a.sin() * len * t);
            let side = if r.chance(0.5) { 1.0 } else { -1.0 };
            m.blade(&Blade { x: bx, y: by, ang: a + side * r.range(0.5, 1.2), len: len * r.range(0.15, 0.4), curve: r.sym(0.9), width: thick * 0.55, tip: 0.35, z: [z, z + 2.0, z - 2.0], c0: col, c1: mul(col, 1.12), rough: 0.88, round: thick * 0.35, rib: 0.1, side: 0.22 });
        }
    }
    /* cones */
    let speck = m.noise_mm(8.0, 2, 0.6, 5031);
    for _ in 0..(9.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let a = r.f() * TAU;
        let len = r.range(62.0, 105.0);
        for k in 0..12 {
            let t = k as f32 / 11.0;
            let fat = (PI * (t * 0.86 + 0.07)).sin();
            for s in [-1.0f32, 0.0, 1.0] {
                let off = s * fat * 8.0;
                let col = mul(rgb(0x6d4a2a), r.range(0.75, 1.25));
                m.stone(&Stone { x: x + a.cos() * len * t - a.sin() * off, y: y + a.sin() * len * t + a.cos() * off, rx: 7.0, ry: 5.0 * (0.5 + fat * 0.5), ang: a + s * 0.5, z: 18.0 + 6.0 * (1.0 - s.abs()), rise: 6.0, col, rough: 0.85, lumpy: 0.2, facet: 0.3, speck: 0.3, seed: r.u() }, &speck);
            }
        }
    }
    m.cavity(7.0, 8.0, 0.45, 0.14);
    m.cavity(50.0, 22.0, 0.18, 0.06);
    Finish { height: HeightMap { mid: 0.52, span: 44.0, reference: None }, relief: 0.46, soften: true, ground: true }
}

/* ------------------------------------------------------------------ tilled earth */

/// crumbly tilth. The furrows themselves come from the terrain, which knows which way each
/// field was ploughed, so nothing here has a direction.
pub fn soil(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(606);
    let r = &mut rng;
    let area = m.area() / 9.0;
    soil_base(m, rgb(0x33241a), rgb(0x54402d), rgb(0x7d6446), 26.0, 6001);
    let speck = m.noise_mm(9.0, 2, 0.65, 6005);
    const CLOD: &[(u32, f32)] = &[(0x52402c, 3.0), (0x634d35, 2.5), (0x433122, 2.0), (0x6f593f, 0.8)];
    scatter_stones(m, r, &speck, (330.0 * area) as usize, 28.0, 66.0, CLOD, 0.42, 0.78, 0.95, 0.5, 0.75);
    scatter_stones(m, r, &speck, (1700.0 * area) as usize, 10.0, 28.0, CLOD, 0.4, 0.86, 0.95, 0.46, 0.7);
    scatter_stones(m, r, &speck, (4200.0 * area) as usize, 3.5, 10.0, CLOD, 0.45, 0.95, 0.96, 0.42, 0.55);
    scatter_stones(m, r, &speck, (90.0 * area) as usize, 5.0, 17.0, &[(0x7d7260, 3.0), (0x8d8168, 2.0), (0x675a48, 2.0)], 0.66, 0.78, 0.9, 0.3, 0.5);
    litter(m, r, (700.0 * area) as usize, (14.0, 75.0), (1.4, 3.0), &[(0xb19c66, 2.0), (0x8a744a, 3.0), (0x5c4a2c, 2.0)], (0.0, 2.5), 0.6, 0.9, true);
    m.cavity(12.0, 10.0, 0.55, 0.14);
    m.cavity(55.0, 26.0, 0.24, 0.08);
    Finish { height: HeightMap { mid: 0.52, span: 56.0, reference: None }, relief: 0.66, soften: true, ground: true }
}

/* ------------------------------------------------------------------ hay */

pub fn hay(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(707);
    let r = &mut rng;
    let w = m.tile_mm();
    let area = m.area() / 2.56;
    soil_base(m, rgb(0x3a2c14), rgb(0x66522a), rgb(0x8a7440), 8.0, 7001);
    const STRAW: &[(u32, f32)] = &[(0xbba264, 3.0), (0xa0854a, 3.0), (0x87703c, 2.0), (0xd0bb82, 1.2), (0x8c8446, 1.0), (0x6a5430, 1.5)];
    let flow = m.noise_mm(380.0, 2, 0.5, 7011);
    let layers = 6;
    for layer in 0..layers {
        let light = 0.62 + 0.46 * layer as f32 / (layers - 1) as f32;
        for _ in 0..(1900.0 * area) as usize {
            let (x, y) = (r.f() * w, r.f() * w);
            let lie = tap(&flow, m.n, m.px(x), m.px(y)) * 8.0;
            let c = mul(pick(r, STRAW), light * r.range(0.86, 1.15));
            let z = layer as f32 * 5.0 + r.range(0.0, 5.0);
            m.blade(&Blade { x, y, ang: lie + r.bell() * 2.0, len: r.range(45.0, 190.0), curve: r.sym(0.9), width: r.range(1.8, 4.0), tip: 0.45, z: [z, z + r.range(0.0, 6.0), z + r.sym(3.0)], c0: mul(c, 0.86), c1: mul(c, 1.1), rough: 0.84, round: 1.6, rib: 0.14, side: 0.22 });
        }
    }
    let seed = shapes::seed();
    for _ in 0..(150.0 * area) as usize {
        let (x, y) = (r.f() * w, r.f() * w);
        let a = r.f() * TAU;
        let col = mul(rgb(0xc2a764), r.range(0.8, 1.15));
        for k in 0..7 {
            let at = k as f32 * 7.0;
            let g = Leafy { x: m.px(x + a.cos() * at), y: m.px(y + a.sin() * at), ang: a + if k % 2 == 0 { 0.5 } else { -0.5 }, len: m.px(13.0), wide: 1.3, bend: 0.0, prof: &seed };
            m.leaf(&g, 34.0, 35.0, 1.6, col, mul(col, 1.2), 0.0, 0.82);
        }
    }
    m.cavity(7.0, 9.0, 0.48, 0.16);
    Finish { height: HeightMap { mid: 0.55, span: 46.0, reference: None }, relief: 0.4, soften: true, ground: true }
}

/* ------------------------------------------------------------------ the rock of Trosky */

/// dark weathered basalt: tall broken columns, split faces, ledges, lichen and moss
pub fn rock(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(808);
    let r = &mut rng;
    let n = m.n;
    let inv = 1.0 / n as f32;
    let wa = m.noise_mm(900.0, 4, 0.55, 8001);
    let wb = m.noise_mm(900.0, 4, 0.55, 8002);
    let wf = m.noise_mm(170.0, 4, 0.6, 8003);
    let grain = m.noise_mm(26.0, 3, 0.66, 8004);
    let rough_ = m.noise_mm(260.0, 5, 0.6, 8005);
    let columns = Cells::new(5, 3, 0.98, 8010);
    let blocks = Cells::new(9, 9, 0.98, 8011);
    let chips = Cells::new(27, 25, 0.98, 8012);
    /* each face is a tilted plane of its own */
    let tilt = |set: u32, id: usize| {
        let a = crate::noise::hf(id as i32, set as i32, 8020);
        let b = crate::noise::hf(id as i32, set as i32, 8021);
        let c = crate::noise::hf(id as i32, set as i32, 8022);
        (a * 2.0 - 1.0, b * 2.0 - 1.0, c)
    };
    let mut joint = vec![0f32; n * n];
    let mut tone_ = vec![0f32; n * n];
    for y in 0..n {
        let v = y as f32 * inv;
        for x in 0..n {
            let u = x as f32 * inv;
            let i = y * n + x;
            let du = (wa[i] - 0.5) * 0.24 + (wf[i] - 0.5) * 0.055;
            let dv = (wb[i] - 0.5) * 0.22 + (wf[i] - 0.5) * 0.045 + (grain[i] - 0.5) * 0.006;
            let a = columns.at(u + du, v + dv);
            let b = blocks.at(u + du * 1.3 + 0.31, v + dv * 0.8 + 0.17);
            let c = chips.at(u + du * 1.6, v + dv * 1.2);
            let (ax, ay, al) = tilt(1, a.id);
            let (bx, by, bl) = tilt(2, b.id);
            let (cx, cy, cl) = tilt(3, c.id);
            let mut h = (al - 0.5) * 110.0 + (ax * a.dx * 110.0 + ay * a.dy * 60.0);
            h += (bl - 0.5) * 56.0 + (bx * b.dx * 64.0 + by * b.dy * 50.0);
            h += (cl - 0.5) * 15.0 + (cx * c.dx * 20.0 + cy * c.dy * 17.0);
            h += (rough_[i] - 0.5) * 84.0 + (grain[i] - 0.5) * 9.0;
            let fa = (1.0 - smooth(0.015, 0.14, a.f2 - a.f1)) * smooth(0.36, 0.56, wb[i] * 0.4 + wf[i] * 0.6);
            let fb = (1.0 - smooth(0.012, 0.08, b.f2 - b.f1)) * smooth(0.44, 0.58, wf[i]);
            let fc = (1.0 - smooth(0.0, 0.07, c.f2 - c.f1)) * smooth(0.52, 0.66, rough_[i]);
            h -= fa * 85.0 + fb * 26.0 + fc * 7.0;
            m.h[i] = h;
            joint[i] = sat(fa + fb * 0.65 + fc * 0.3);
            tone_[i] = al * 0.45 + bl * 0.35 + cl * 0.2;
        }
    }
    let cloud = m.noise_mm(1300.0, 4, 0.6, 8030);
    let warmth = m.noise_mm(700.0, 4, 0.6, 8031);
    let streak = fbm_stretched(n, 40, 3, 8032);
    let lich = m.noise_mm(210.0, 5, 0.66, 8033);
    let lich2 = m.noise_mm(95.0, 4, 0.64, 8034);
    let moss_ = m.noise_mm(520.0, 4, 0.62, 8035);
    let fine = m.noise_mm(11.0, 2, 0.7, 8036);
    for i in 0..n * n {
        let mut c = mix(rgb(0x47423b), rgb(0x70675a), smooth(0.28, 0.72, tone_[i] * 0.35 + cloud[i] * 0.65));
        c = mix(c, rgb(0x6f5b45), smooth(0.54, 0.7, warmth[i]) * 0.65);
        c = mul(c, 1.0 + (grain[i] - 0.5) * 0.55 + (fine[i] - 0.5) * 0.34);
        /* pale and dark water streaks down the faces */
        c = mix(c, rgb(0x9a9183), smooth(0.58, 0.76, streak[i]) * 0.42 * smooth(0.4, 0.62, cloud[i]));
        c = mul(c, 1.0 - 0.3 * smooth(0.42, 0.28, streak[i]));
        c = mix(c, rgb(0x1c1914), joint[i] * 0.55);
        /* lichen: grey-green crusts, then ochre and near-white freckles */
        let crust = smooth(0.605, 0.63, lich[i] + (grain[i] - 0.5) * 0.1) * (1.0 - joint[i]);
        c = mix(c, mix(rgb(0x7f8670), rgb(0xa6aa92), fine[i]), crust * 0.82);
        let ochre = smooth(0.668, 0.69, lich2[i] + (grain[i] - 0.5) * 0.08) * smooth(0.52, 0.62, warmth[i]);
        c = mix(c, rgb(0x99793a), ochre * 0.75);
        let white = smooth(0.7, 0.715, lich2[i] + (fine[i] - 0.5) * 0.1) * smooth(0.5, 0.4, warmth[i]);
        c = mix(c, rgb(0xb9b8aa), white * 0.7);
        /* moss and thin turf in the damp breaks */
        let moss = smooth(0.6, 0.7, moss_[i] + joint[i] * 0.05 + (fine[i] - 0.5) * 0.24 + (grain[i] - 0.5) * 0.1);
        c = mix(c, mix(rgb(0x2b3014), rgb(0x52551f), fine[i]), moss * 0.8);
        m.c[i] = c;
        m.h[i] += moss * 7.0 + crust * 1.2 + (fine[i] - 0.5) * 2.6;
        m.r[i] = 0.86 + moss * 0.1 - 0.06 * smooth(0.56, 0.7, streak[i]);
    }
    /* hairline cracks wandering down the faces */
    let w = m.tile_mm();
    for _ in 0..170 {
        let mut x = r.f() * w;
        let mut y = r.f() * w;
        let mut a = PI * 0.5 + r.sym(0.9) + if r.chance(0.3) { PI * 0.5 } else { 0.0 };
        let mut pts = vec![[x, y]];
        let steps = 4 + r.int(9);
        let thick = r.range(5.0, 15.0);
        let mut widths = vec![thick * 0.2];
        for k in 0..steps {
            a += r.sym(0.55);
            let l = r.range(40.0, 110.0);
            x += a.cos() * l;
            y += a.sin() * l;
            pts.push([x, y]);
            widths.push(thick * (1.0 - (k as f32 / steps as f32)).max(0.25));
        }
        m.groove(&pts, &widths, r.range(5.0, 13.0), rgb(0x1e1a14), 0.42);
    }
    m.cavity(22.0, 18.0, 0.4, 0.26);
    m.cavity(160.0, 80.0, 0.24, 0.12);
    let _ = tapn;
    Finish { height: HeightMap { mid: 0.6, span: 240.0, reference: None }, relief: 0.62, soften: true, ground: true }
}

/// noise drawn out along v: many cells across, few up
pub fn fbm_stretched(n: usize, across: usize, up: usize, seed: u32) -> Vec<f32> {
    crate::noise::fbm(n, across, up, 4, 0.58, seed)
}
