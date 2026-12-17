//! Every foliage card, painted leaf by leaf. Order matches SK.FOLIAGE in 03-materials.js.
//! A card's y = 0 is the stem end (bottom centre); nothing but stems may touch an edge.

use crate::canvas::{mix, mul, pick, rgb, C};
use crate::card::{Card, Look};
use crate::noise::{lerp, sat, smooth, Rng, PI, TAU};
use crate::shapes::{self, Profile};

const UP: f32 = PI * 0.5;
const DOWN: f32 = -PI * 0.5;

/// turn `a` towards `b` by the share t, the short way round
fn toward(a: f32, b: f32, t: f32) -> f32 {
    let mut d = (b - a).rem_euclid(TAU);
    if d > PI {
        d -= TAU;
    }
    a + d * t
}

#[derive(Clone, Copy)]
struct Twig {
    a: [f32; 2],
    b: [f32; 2],
    c: [f32; 2],
}
impl Twig {
    /// from a point, setting off at `ang`, ending `len` away having turned by `curve`
    fn new(a: [f32; 2], ang: f32, len: f32, curve: f32) -> Twig {
        let b = [a[0] + ang.cos() * len * 0.5, a[1] + ang.sin() * len * 0.5];
        let c = [b[0] + (ang + curve).cos() * len * 0.5, b[1] + (ang + curve).sin() * len * 0.5];
        Twig { a, b, c }
    }
    fn at(&self, t: f32) -> [f32; 2] {
        let u = 1.0 - t;
        [u * u * self.a[0] + 2.0 * u * t * self.b[0] + t * t * self.c[0], u * u * self.a[1] + 2.0 * u * t * self.b[1] + t * t * self.c[1]]
    }
    fn heading(&self, t: f32) -> f32 {
        let u = 1.0 - t;
        let dx = u * (self.b[0] - self.a[0]) + t * (self.c[0] - self.b[0]);
        let dy = u * (self.b[1] - self.a[1]) + t * (self.c[1] - self.b[1]);
        dy.atan2(dx)
    }
    fn inside(&self, m: f32) -> bool {
        [0.5f32, 0.75, 1.0].iter().all(|&t| {
            let p = self.at(t);
            p[0] > m && p[0] < 1.0 - m && p[1] > -0.02 && p[1] < 1.0 - m
        })
    }
    /// shorten until it stays on the card
    fn fit(mut self, m: f32) -> Twig {
        for _ in 0..10 {
            if self.inside(m) {
                break;
            }
            for k in 0..2 {
                self.b[k] = self.a[k] + (self.b[k] - self.a[k]) * 0.9;
                self.c[k] = self.a[k] + (self.c[k] - self.a[k]) * 0.9;
            }
        }
        self
    }
    fn draw(&self, card: &mut Card, w0: f32, w1: f32, col: C, under: bool) {
        let mut pts = [[0f32; 2]; 10];
        let mut w = [0f32; 10];
        for i in 0..10 {
            let t = i as f32 / 9.0;
            pts[i] = self.at(t);
            w[i] = lerp(w0, w1, t);
        }
        card.line(&pts, &w, mul(col, 0.9), mul(col, 1.18), 0.28, under);
    }
}

/// shorten (then turn inward) until a leaf stays on the card
fn fit_leaf(x: f32, y: f32, ang: f32, len: f32) -> (f32, f32) {
    let (mut a, mut l) = (ang, len);
    for k in 0..8 {
        let (tx, ty) = (x + a.cos() * l, y + a.sin() * l);
        if tx > 0.018 && tx < 0.982 && ty > 0.0 && ty < 0.982 {
            break;
        }
        if k < 3 {
            l *= 0.86;
        } else {
            a = toward(a, (0.5 - y).atan2(0.5 - x), 0.35);
        }
    }
    (a, l)
}

fn fit_blade(x: f32, y: f32, ang: f32, len: f32, curve: f32) -> f32 {
    let mut l = len;
    for _ in 0..12 {
        let (mut px, mut py) = (x, y);
        let mut ok = true;
        let step = l / 6.0;
        for k in 1..7 {
            let a = ang + curve * ((k as f32 - 0.5) / 6.0);
            px += a.cos() * step;
            py += a.sin() * step;
            if px < 0.015 || px > 0.985 || py > 0.985 || py < -0.03 {
                ok = false;
                break;
            }
        }
        if ok {
            break;
        }
        l *= 0.88;
    }
    l
}

/* ------------------------------------------------------------------ broadleaf sprays */

struct Species<'a> {
    prof: &'a Profile,
    len: f32,
    wide: f32,
    cols: &'a [(u32, f32)],
    rib: u32,
    twig: u32,
    veins: f32,
    vein: f32,
    fold: f32,
    age: f32,
    petiole: f32,
    /// 0..1: how much the leaves hang
    droop: f32,
    spacing: f32,
}

#[derive(Clone, Copy)]
enum Item {
    Leaf { x: f32, y: f32, ang: f32, len: f32, col: C, bend: f32, stalk: [f32; 2] },
    Limb { twig: Twig, w0: f32, w1: f32 },
    Fruit { x: f32, y: f32, r: f32, col: C },
}

struct Spray {
    items: Vec<(f32, Item)>,
}

fn leaf_look(sp: &Species, col: C, seed: u32, rng: &mut Rng) -> Look {
    Look { col, rib: mix(col, rgb(sp.rib), 0.72), veins: sp.veins, slant: 0.75, vein: sp.vein, mid: 1.0, fold: sp.fold * rng.range(0.5, 1.5), margin: 0.1, root: 0.0, age: if rng.chance(0.16) { sp.age } else { 0.0 }, seed }
}

impl Spray {
    fn leaf(&mut self, rng: &mut Rng, sp: &Species, from: [f32; 2], ang: f32, depth: f32, scale: f32) {
        let ang = toward(ang, DOWN, sp.droop * rng.range(0.4, 1.0));
        let pl = sp.petiole * rng.range(0.6, 1.4);
        let base = [from[0] + ang.cos() * pl, from[1] + ang.sin() * pl];
        let len = sp.len * scale * rng.range(0.74, 1.22);
        let (a, l) = fit_leaf(base[0], base[1], ang, len);
        /* each leaf catches its own light: some turned up to the sky, some away */
        let d = sat(depth + rng.sym(0.1));
        let mut col = mul(pick(rng, sp.cols), (0.56 + 0.52 * d) * rng.range(0.86, 1.14));
        col = tone(col, 0.0, rng.sym(0.05));
        self.items.push((d, Item::Leaf { x: base[0], y: base[1], ang: a + rng.sym(0.12), len: l, col, bend: rng.sym(0.1), stalk: from }));
    }

    /// leaves alternating along a twig from t0 to its end, with a few at the very tip
    fn dress(&mut self, rng: &mut Rng, sp: &Species, tw: &Twig, t0: f32, depth: f32, length: f32) {
        let count = ((length * (1.0 - t0)) / sp.spacing).ceil().max(1.0) as usize;
        let mut side = if rng.chance(0.5) { 1.0 } else { -1.0 };
        for i in 0..count {
            let t = t0 + (1.0 - t0) * (i as f32 + rng.f() * 0.7) / count as f32;
            let p = tw.at(t.min(1.0));
            let a = tw.heading(t.min(1.0)) + side * rng.range(0.6, 1.35);
            self.leaf(rng, sp, p, a, depth, 1.0);
            side = -side;
        }
        let end = tw.at(1.0);
        let h = tw.heading(1.0);
        for k in 0..3 {
            let a = h + (k as f32 - 1.0) * 0.75 + rng.sym(0.2);
            self.leaf(rng, sp, end, a, depth + 0.04, 0.9);
        }
    }

    fn paint(mut self, card: &mut Card, rng: &mut Rng, sp: &Species, target: f32) {
        self.items.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        let mut seed = 11u32;
        let mut leaves: Vec<(f32, f32, f32, f32, C)> = Vec::new();
        for (d, item) in &self.items {
            seed = seed.wrapping_add(131);
            match *item {
                Item::Limb { twig, w0, w1 } => twig.draw(card, w0, w1, mul(rgb(sp.twig), 0.7 + 0.45 * d), false),
                Item::Leaf { x, y, ang, len, col, bend, stalk } => {
                    card.line(&[stalk, [x, y]], &[0.0042, 0.0032], mul(col, 0.8), mul(col, 1.05), 0.2, false);
                    let look = leaf_look(sp, col, seed, rng);
                    card.leaf(x, y, ang, len, sp.wide * rng.range(0.82, 1.14), bend, sp.prof, &look, false);
                    leaves.push((x, y, ang, len, col));
                }
                Item::Fruit { x, y, r, col } => {
                    card.ball(x, y, r, r * rng.range(0.9, 1.05), rng.sym(0.4), col, 0.5, 0.14, seed, false);
                    card.ball(x - r * 0.28, y + r * 0.34, r * 0.2, r * 0.16, 0.4, mix(col, [1.0, 0.92, 0.75], 0.45), 0.1, 0.05, seed, false);
                }
            }
        }
        /* thicken from behind until the card is as dense as asked */
        for _ in 0..44 {
            if card.coverage() >= target || leaves.is_empty() {
                break;
            }
            for _ in 0..16 {
                seed = seed.wrapping_add(17);
                let (x, y, ang, len, col) = leaves[rng.int(leaves.len())];
                let (nx, ny) = (x + rng.sym(0.07), (y + rng.sym(0.07)).max(0.06));
                let (a, l) = fit_leaf(nx.max(0.03).min(0.97), ny, ang + rng.sym(1.4), len * rng.range(0.8, 1.05));
                let dim = rng.range(0.52, 0.72);
                let look = leaf_look(sp, tone(mul(col, dim), 0.0, -0.03), seed, rng);
                card.leaf(nx.max(0.03).min(0.97), ny, a, l, sp.wide, rng.sym(0.1), sp.prof, &look, true);
            }
        }
    }
}

#[inline]
fn tone(c: C, light: f32, warm: f32) -> C {
    crate::canvas::tone(c, light, warm)
}

/// an irregular fan of twigs from the bottom centre, hung with leaves
fn fan_spray(rng: &mut Rng, sp: &Species, limbs: usize, reach: f32, twigs: usize) -> Spray {
    let mut s = Spray { items: Vec::new() };
    let trunk = Twig::new([0.5, -0.012], UP + rng.sym(0.12), 0.34, rng.sym(0.25));
    s.items.push((0.34, Item::Limb { twig: trunk, w0: 0.022, w1: 0.012 }));
    let mut depth: Vec<f32> = (0..limbs).map(|i| (i as f32 + 0.5) / limbs as f32).collect();
    for i in (1..limbs).rev() {
        let j = rng.int(i + 1);
        depth.swap(i, j);
    }
    for i in 0..limbs {
        let f = (i as f32 + 0.5) / limbs as f32;
        /* angles sweep the fan from one low side over the top to the other */
        let ang = 0.16 + f * (PI - 0.32) + rng.sym(0.16);
        let upness = ang.sin();
        let t0 = (0.16 + 0.84 * upness + rng.sym(0.14)).max(0.12).min(1.0);
        let from = trunk.at(t0);
        /* ends spread over a squashed circle, each at its own distance: a ragged outline */
        let want = [0.5 + ang.cos() * 0.43 * reach * rng.range(0.72, 1.1), 0.4 + upness * 0.5 * reach * rng.range(0.66, 1.1)];
        let (dx, dy) = (want[0] - from[0], want[1] - from[1]);
        let len = (dx * dx + dy * dy).sqrt().max(0.12);
        let lift = rng.range(-0.1, 0.5) * if ang.cos() > 0.0 { 1.0 } else { -1.0 };
        let limb = Twig::new(from, dy.atan2(dx) + lift * 0.5, len, -lift).fit(0.07);
        let d = depth[i];
        s.items.push((d - 0.03, Item::Limb { twig: limb, w0: 0.0115, w1: 0.0032 }));
        s.dress(rng, sp, &limb, 0.34, d, len);
        let mut side = if rng.chance(0.5) { 1.0 } else { -1.0 };
        for k in 0..twigs {
            let t = 0.2 + 0.65 * (k as f32 + rng.f()) / twigs as f32;
            let sl = rng.range(0.09, 0.2) * (1.05 - t * 0.4) * reach;
            let sub = Twig::new(limb.at(t), limb.heading(t) + side * rng.range(0.55, 1.15), sl, -side * rng.range(0.0, 0.5)).fit(0.06);
            let sd = sat(d + rng.sym(0.16));
            s.items.push((sd - 0.03, Item::Limb { twig: sub, w0: 0.0058, w1: 0.0024 }));
            s.dress(rng, sp, &sub, 0.2, sd, sl);
            side = -side;
        }
    }
    s
}

const OAK: &[(u32, f32)] = &[(0x3d4c1f, 3.0), (0x495924, 3.0), (0x56652a, 2.0), (0x66702f, 1.0), (0x30401a, 2.0)];
const LINDEN: &[(u32, f32)] = &[(0x45581f, 3.0), (0x536827, 3.0), (0x62772d, 2.0), (0x76842f, 1.0), (0x354719, 2.0)];
const BIRCH: &[(u32, f32)] = &[(0x485a22, 3.0), (0x57692a, 3.0), (0x6a7b32, 1.4), (0x394a1c, 2.0), (0x7d8436, 0.5)];
const APPLE: &[(u32, f32)] = &[(0x37471f, 3.0), (0x435426, 3.0), (0x54642f, 2.0), (0x2c3b1a, 2.0)];
const BUSH: &[(u32, f32)] = &[(0x36481b, 3.0), (0x455721, 3.0), (0x55672a, 2.0), (0x677230, 0.8), (0x2a3a16, 2.0)];

fn broadleaf(card: &mut Card, rng: &mut Rng, kind: u32, dense: bool) {
    let (prof, cols): (Profile, &[(u32, f32)]) = match kind {
        0 => (shapes::oak(), OAK),
        1 => (shapes::linden(), LINDEN),
        2 => (shapes::birch(), BIRCH),
        3 => (shapes::apple(), APPLE),
        _ => (shapes::hazel(), BUSH),
    };
    let mut sp = Species { prof: &prof, len: 0.088, wide: 1.0, cols, rib: 0x8d9650, twig: 0x40321f, veins: 5.0, vein: 0.4, fold: 0.1, age: 0.8, petiole: 0.012, droop: 0.12, spacing: 0.04 };
    let (limbs, twigs, target) = match kind {
        0 => (7, 3, 0.49),
        1 => (7, 3, 0.5),
        2 => (8, 4, 0.43),
        3 => (7, 3, 0.5),
        _ => (9, 3, 0.53),
    };
    match kind {
        0 => {
            sp.len = 0.094;
            sp.veins = 4.4;
        }
        1 => {
            sp.len = 0.078;
            sp.droop = 0.22;
            sp.petiole = 0.018;
        }
        2 => {
            sp.len = 0.06;
            sp.twig = 0x35241c;
            sp.droop = 0.45;
            sp.spacing = 0.033;
            sp.petiole = 0.016;
        }
        3 => {
            sp.len = 0.075;
            sp.rib = 0x7c8856;
        }
        _ => {
            sp.len = 0.078;
            sp.twig = 0x453622;
        }
    }
    let (limbs, twigs, target) = if dense { (limbs + 2, twigs + 1, target + 0.085) } else { (limbs, twigs, target) };
    if dense {
        sp.spacing *= 1.06;
        sp.len *= 0.96;
    }
    let mut s = fan_spray(rng, &sp, limbs, if dense { 1.04 } else { 1.0 }, twigs);
    if kind == 3 {
        for _ in 0..7 {
            let (x, y) = (rng.range(0.2, 0.8), rng.range(0.22, 0.78));
            let col = mix(rgb(0xa24a28), rgb(0xa89838), rng.f());
            s.items.push((rng.range(0.55, 0.9), Item::Fruit { x, y, r: rng.range(0.022, 0.03), col }));
        }
    }
    if kind == 4 {
        for _ in 0..4 {
            let (x, y, d) = (rng.range(0.22, 0.78), rng.range(0.25, 0.75), rng.range(0.6, 0.95));
            for _ in 0..7 {
                s.items.push((d, Item::Fruit { x: x + rng.sym(0.028), y: y + rng.sym(0.024), r: rng.range(0.0085, 0.011), col: rgb(0x7e2417) }));
            }
        }
    }
    s.paint(card, rng, &sp, target);
}

/* ------------------------------------------------------------------ hanging strands */

/// long thin twigs running the height of the card, strung with small leaves
fn strands(card: &mut Card, rng: &mut Rng, willow: bool) {
    let prof = if willow { shapes::willow() } else { shapes::birch() };
    let cols: &[(u32, f32)] = if willow { &[(0x59673f, 3.0), (0x6b784a, 3.0), (0x808a5c, 2.0), (0x465532, 2.0), (0x939a74, 0.8)] } else { BIRCH };
    let twig = if willow { rgb(0x58502c) } else { rgb(0x36261d) };
    let count = if willow { 7 } else { 6 };
    let mut leaves = Vec::new();
    for i in 0..count {
        let f = (i as f32 + 0.5) / count as f32;
        let end = [0.24 + 0.52 * f + rng.sym(0.045), rng.range(if i % 2 == 0 { 0.88 } else { 0.7 }, 0.97)];
        let mid = [lerp(0.5, end[0], rng.range(0.9, 1.4)), rng.range(0.28, 0.46)];
        let tw = Twig { a: [0.5 + rng.sym(0.015), -0.012], b: mid, c: end };
        let d = rng.f();
        let mut subs = vec![(tw, d, 0.055f32)];
        for _ in 0..3 {
            let t = rng.range(0.2, 0.74);
            let side = if rng.chance(0.5) { 1.0 } else { -1.0 };
            let sub = Twig::new(tw.at(t), tw.heading(t) + side * rng.range(0.3, 0.65), rng.range(0.16, 0.3), -side * rng.range(0.1, 0.4)).fit(0.07);
            subs.push((sub, sat(d + rng.sym(0.2)), 0.1));
        }
        for (k, (t, d, t0)) in subs.into_iter().enumerate() {
            leaves.push((d - 0.05, None, Some((t, if k == 0 { 0.0072 } else { 0.0042 }))));
            let step = if willow { 0.022 } else { 0.0185 };
            let approx = if k == 0 { 1.05 } else { 0.24 };
            let n = (approx * (1.0 - t0) / step) as usize;
            let mut side = 1.0;
            for j in 0..n {
                let s = (t0 + (1.0 - t0) * (j as f32 + rng.f() * 0.8) / n as f32).min(1.0);
                let h = t.heading(s);
                let a = h + side * if willow { rng.range(0.22, 0.78) } else { rng.range(0.4, 1.35) };
                side = -side;
                leaves.push((sat(d + rng.sym(0.14)), Some((t.at(s), a)), None));
            }
            leaves.push((d, Some((t.at(1.0), t.heading(1.0))), None));
        }
    }
    leaves.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut seed = 5u32;
    for (d, leaf, limb) in leaves {
        seed = seed.wrapping_add(101);
        if let Some((t, w)) = limb {
            t.draw(card, w, 0.0022, mul(twig, 0.75 + 0.4 * sat(d)), false);
        }
        if let Some((p, a)) = leaf {
            let pl = if willow { 0.005 } else { 0.012 };
            let base = [p[0] + a.cos() * pl, p[1] + a.sin() * pl];
            let len = if willow { rng.range(0.058, 0.098) } else { rng.range(0.034, 0.054) };
            let (a, len) = fit_leaf(base[0], base[1], a, len);
            let col = mul(pick(rng, cols), (0.6 + 0.48 * d) * rng.range(0.88, 1.12));
            card.line(&[p, base], &[0.0028, 0.0024], mul(col, 0.8), col, 0.1, false);
            let mut look = Look::plain(col);
            look.rib = mix(col, rgb(0xa4ac78), 0.55);
            look.veins = if willow { 0.0 } else { 4.0 };
            look.mid = if willow { 0.75 } else { 0.9 };
            look.seed = seed;
            card.leaf(base[0], base[1], a, len, if willow { rng.range(1.15, 1.5) } else { rng.range(0.95, 1.2) }, rng.sym(0.12), &prof, &look, false);
        }
    }
}

/// the willow crown card: wands that rise from the stem and fall again
fn willow_crown(card: &mut Card, rng: &mut Rng) {
    let prof = shapes::willow();
    let cols: &[(u32, f32)] = &[(0x55643c, 3.0), (0x677546, 3.0), (0x7b8658, 2.0), (0x435230, 2.0)];
    let twig = rgb(0x514a2a);
    let trunk = Twig::new([0.5, -0.012], UP, 0.42, rng.sym(0.2));
    trunk.draw(card, 0.02, 0.01, twig, false);
    let n = 36;
    let mut wands: Vec<(f32, Twig)> = (0..n)
        .map(|i| {
            let from = trunk.at(rng.range(0.4, 1.0));
            let side = if i % 2 == 0 { 1.0 } else { -1.0 };
            let top = [0.5 + side * rng.range(0.04, 0.36), rng.range(0.6, 0.96)];
            let end = [(top[0] + side * rng.range(0.02, 0.13)).max(0.07).min(0.93), (top[1] - rng.range(0.22, 0.6)).max(0.08)];
            let mid = [lerp(from[0], top[0], 0.9), top[1] + 0.06];
            (rng.f(), Twig { a: from, b: mid, c: end })
        })
        .collect();
    wands.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut seed = 9u32;
    for (d, w) in wands {
        w.draw(card, 0.0048, 0.002, mul(twig, 0.75 + 0.4 * d), false);
        for j in 0..40 {
            let t = (0.1 + 0.9 * (j as f32 + rng.f()) / 40.0).min(1.0);
            let p = w.at(t);
            let side = if j % 2 == 0 { 1.0 } else { -1.0 };
            let a = toward(w.heading(t) + side * rng.range(0.4, 0.95), DOWN, rng.range(0.2, 0.6));
            let (a, len) = fit_leaf(p[0], p[1], a, rng.range(0.055, 0.092));
            let col = mul(pick(rng, cols), (0.55 + 0.52 * d) * rng.range(0.88, 1.12));
            let mut look = Look::plain(col);
            look.rib = mix(col, rgb(0x9fa874), 0.5);
            seed = seed.wrapping_add(31);
            look.seed = seed;
            card.leaf(p[0], p[1], a, len, rng.range(1.0, 1.4), rng.sym(0.12), &prof, &look, false);
        }
    }
}

/* ------------------------------------------------------------------ conifers */

const SPRUCE: &[(u32, f32)] = &[(0x16251a, 3.0), (0x1e3020, 3.0), (0x283c26, 2.0), (0x33482c, 1.0)];

/// short needles bristling along a twig
fn spruce_twig(card: &mut Card, rng: &mut Rng, tw: &Twig, length: f32, needle: f32, light: f32, fresh: bool) {
    let n = (length / 0.0054) as usize + 2;
    tw.draw(card, 0.0062, 0.0026, mul(rgb(0x3b2a1a), light), false);
    for i in 0..n {
        let t = ((i as f32 + rng.f() * 0.6) / n as f32).min(1.0);
        let p = tw.at(t);
        let h = tw.heading(t);
        for side in [-1.0f32, 1.0] {
            let a = h + side * rng.range(0.5, 1.15);
            let l = needle * rng.range(0.6, 1.2) * (1.0 - 0.35 * smooth(0.75, 1.0, t));
            let mut col = mul(pick(rng, SPRUCE), light * rng.range(0.85, 1.18));
            if fresh && t > 0.78 {
                col = mix(col, mul(rgb(0x55703a), light), smooth(0.78, 1.0, t) * 0.85);
            }
            let l = fit_blade(p[0], p[1], a, l, 0.0);
            card.blade(p[0], p[1], a, l, -side * rng.f() * 0.3, 0.0046, 0.5, mul(col, 0.82), mul(col, 1.14), 0.12, false);
        }
        if i % 2 == 0 {
            let col = mul(pick(rng, SPRUCE), light * 1.1);
            let a = h + rng.sym(0.35);
            let l = fit_blade(p[0], p[1], a, needle * 0.7, 0.0);
            card.blade(p[0], p[1], a, l, 0.0, 0.0044, 0.5, mul(col, 0.9), mul(col, 1.18), 0.12, false);
        }
    }
}

/// a bough seen flat: leader up the middle, side twigs widest at the stem end
fn spruce_bough(card: &mut Card, rng: &mut Rng, tip: bool) {
    let stem = Twig::new([0.5, -0.012], UP + rng.sym(0.05), 0.965, rng.sym(0.12));
    let pairs = if tip { 13 } else { 16 };
    let wide = if tip { 0.43 } else { 0.47 };
    for layer in 0..2 {
        let light = if layer == 0 { 0.64 } else { 1.0 };
        let pairs = if layer == 0 { pairs * 2 / 3 } else { pairs };
        if layer == 1 {
            stem.draw(card, 0.022, 0.004, rgb(0x34251a), false);
        }
        for i in 0..pairs {
            let f = (i as f32 + if layer == 0 { 0.5 } else { 0.0 } + rng.sym(0.25)) / pairs as f32;
            let t = 0.03 + 0.9 * sat(f);
            for side in [-1.0f32, 1.0] {
                let mut len = wide * (1.0 - t).powf(0.74) * rng.range(0.7, 1.12) + 0.035;
                if tip {
                    len *= 0.72 + 0.28 * smooth(0.0, 0.14, t);
                } else {
                    len *= 0.62 + 0.38 * smooth(0.0, 0.2, t);
                }
                let spread = if tip { rng.range(0.9, 1.3) } else { rng.range(0.85, 1.2) };
                let a = stem.heading(t) + side * spread;
                /* side twigs sag back towards the stem end on the drooping bough */
                let curve = if tip { side * rng.range(0.35, 0.95) } else { -side * rng.range(0.05, 0.45) };
                let tw = Twig::new(stem.at(t), a, len, curve).fit(0.025);
                spruce_twig(card, rng, &tw, len, if tip { 0.031 } else { 0.034 }, light, layer == 1);
                if len > 0.17 {
                    for k in 0..2 {
                        let u = 0.3 + 0.3 * k as f32 + rng.sym(0.07);
                        let s2 = if (k + i) % 2 == 0 { 1.0 } else { -1.0 };
                        let l2 = len * rng.range(0.2, 0.34);
                        let sub = Twig::new(tw.at(u), tw.heading(u) + s2 * rng.range(0.6, 1.0), l2, -s2 * 0.2).fit(0.025);
                        spruce_twig(card, rng, &sub, l2, 0.027, light * 0.94, layer == 1);
                    }
                }
            }
        }
    }
    let top = Twig::new(stem.at(0.86), stem.heading(0.9), 0.12, 0.0).fit(0.02);
    spruce_twig(card, rng, &top, 0.12, 0.032, 1.05, true);
}

const PINE: &[(u32, f32)] = &[(0x1f3022, 3.0), (0x2b3f2c, 3.0), (0x374c35, 2.0), (0x475a3c, 1.0)];

/// a brush of long needles at the end of a shoot
fn needle_brush(card: &mut Card, rng: &mut Rng, at: [f32; 2], dir: f32, radius: f32, count: usize, light: f32) {
    let shoot = Twig::new([at[0] - dir.cos() * radius * 0.5, at[1] - dir.sin() * radius * 0.5], dir, radius * 0.72, rng.sym(0.3));
    shoot.draw(card, 0.008, 0.004, mul(rgb(0x5a3b20), light), false);
    for i in 0..count {
        let t = rng.f().sqrt();
        let p = shoot.at(t);
        let spread = rng.bell() * 2.1;
        let a = shoot.heading(t) + spread;
        let len = radius * rng.range(0.55, 1.08) * (1.0 - 0.18 * spread.abs() / 2.1);
        let col = mul(pick(rng, PINE), light * rng.range(0.82, 1.2) * (0.82 + 0.3 * i as f32 / count as f32));
        let curve = rng.sym(0.35);
        let l = fit_blade(p[0], p[1], a, len, curve);
        card.blade(p[0], p[1], a, l, curve, 0.0052, 0.5, mul(col, 0.75), mul(col, 1.2), 0.1, false);
    }
}

fn pine(card: &mut Card, rng: &mut Rng, flat: bool) {
    let (cy, rx, ry, brushes) = if flat { (0.6, 0.38, 0.27, 34) } else { (0.56, 0.35, 0.32, 27) };
    let bark = rgb(0x54381f);
    let trunk = Twig::new([0.5, -0.012], UP + rng.sym(0.15), cy * 0.7, rng.sym(0.3));
    let mut spots: Vec<([f32; 2], f32)> = Vec::new();
    for i in 0..brushes {
        /* golden angle keeps the brushes from lining up */
        let a = i as f32 * 2.399 + rng.sym(0.25);
        let r = ((i as f32 + 0.5) / brushes as f32).sqrt() * rng.range(0.85, 1.12);
        spots.push(([0.5 + a.cos() * r * rx, cy + a.sin() * r * ry], rng.f()));
    }
    spots.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
    trunk.draw(card, 0.024, 0.013, bark, false);
    for (p, d) in &spots {
        let from = trunk.at(rng.range(0.5, 1.0));
        let dx = p[0] - from[0];
        let dy = p[1] - from[1];
        let limb = Twig { a: from, b: [from[0] + dx * 0.55, from[1] + dy * 0.2], c: *p };
        limb.draw(card, 0.01, 0.0045, mul(bark, 0.65 + 0.45 * d), false);
        let dir = toward(dy.atan2(dx), UP, 0.45);
        let light = 0.66 + 0.46 * d;
        let (a, radius) = (dir + rng.sym(0.35), rng.range(0.1, 0.14));
        needle_brush(card, rng, *p, a, radius, 170, light);
    }
    for _ in 0..3 {
        let (p, _) = spots[brushes - 1 - rng.int(8)];
        let a = DOWN + rng.sym(0.8);
        for k in 0..26 {
            let u = k as f32 / 26.0;
            let w = (PI * (u * 0.9 + 0.05)).sin();
            let c = [p[0] + a.cos() * u * 0.062 + rng.sym(0.014) * w, p[1] + a.sin() * u * 0.062];
            card.ball(c[0], c[1], 0.0085 * w + 0.003, 0.0055, a + 1.57, mul(rgb(0x6a4c2e), rng.range(0.7, 1.2)), 0.35, 0.2, k + 7, false);
        }
    }
}

/* ------------------------------------------------------------------ grasses */

const GREEN: &[(u32, f32)] = &[(0x46571f, 3.0), (0x546526, 3.0), (0x66732e, 2.0), (0x394a1c, 2.0), (0x77803a, 1.0), (0x4a5c36, 1.0)];
const STRAW: &[(u32, f32)] = &[(0x97834c, 3.0), (0xad9a64, 3.0), (0x806c3e, 2.0), (0xc0ae7c, 1.0), (0x6c5832, 1.0)];

/// one bunch of blades from around x0
#[allow(clippy::too_many_arguments)]
fn blades(card: &mut Card, rng: &mut Rng, count: usize, spread: f32, lmin: f32, lmax: f32, wmin: f32, wmax: f32, dry: f32, droop: f32, light0: f32, light1: f32) {
    for i in 0..count {
        let d = i as f32 / count.max(1) as f32;
        let x = 0.5 + rng.bell() * spread;
        let ang = UP - (x - 0.5) * 1.25 + rng.bell() * 0.42;
        let len = lerp(lmin, lmax, rng.f().powf(0.9)) * (1.0 - (x - 0.5).abs() * 0.5);
        /* blades fall away from the middle of the bunch as they grow */
        let lean = if ang > UP { 1.0 } else { -1.0 };
        let curve = lean * rng.f() * rng.f() * droop + rng.sym(0.18);
        let width = rng.range(wmin, wmax);
        let is_dry = rng.chance(dry);
        let base = pick(rng, if is_dry { STRAW } else { GREEN });
        let light = lerp(light0, light1, d) * rng.range(0.86, 1.14);
        let col = mul(base, light);
        let mut end = mul(col, 1.24);
        if !is_dry && rng.chance(0.2) {
            end = mul(rgb(0x9a8a48), light);
        }
        let y = -0.012;
        let len = fit_blade(x, y, ang, len, curve);
        let shade = if rng.chance(0.5) { 0.22 } else { -0.22 };
        card.blade(x, y, ang, len, curve, width, 0.06, mul(col, 0.74), end, shade, false);
    }
}

/// seed heads: 0 an open panicle, 1 a dense spike, 2 nodding spikelets
fn seed_head(card: &mut Card, rng: &mut Rng, tip: [f32; 2], heading: f32, size: f32, kind: u32, col: C) {
    let seed = shapes::seed();
    let back = [tip[0] - heading.cos() * size, tip[1] - heading.sin() * size];
    let along = |t: f32| [lerp(back[0], tip[0], t), lerp(back[1], tip[1], t)];
    let grain = |card: &mut Card, rng: &mut Rng, p: [f32; 2], a: f32, len: f32, wide: f32| {
        let c = mul(col, rng.range(0.78, 1.2));
        let (a, len) = fit_leaf(p[0], p[1], a, len);
        let mut look = Look::plain(c);
        look.margin = 0.2;
        card.leaf(p[0], p[1], a, len, wide, rng.sym(0.1), &seed, &look, false);
    };
    match kind {
        0 => {
            for k in 0..12 {
                let t = k as f32 / 12.0;
                let p = along(t);
                let side = if k % 2 == 0 { 1.0 } else { -1.0 };
                let a = heading + side * rng.range(0.4, 1.1);
                let l = size * 0.6 * (1.0 - t * 0.65) * rng.range(0.6, 1.1);
                let tw = Twig::new(p, a, l, -side * 0.35).fit(0.02);
                tw.draw(card, 0.0024, 0.0018, mul(col, 0.8), false);
                for j in 0..4 {
                    let u = 0.4 + 0.2 * j as f32;
                    let a = tw.heading(u.min(1.0)) + rng.sym(0.7);
                    grain(card, rng, tw.at(u.min(1.0)), a, 0.017, 1.15);
                }
            }
            grain(card, rng, tip, heading, 0.018, 1.0);
        }
        1 => {
            for k in 0..44 {
                let t = k as f32 / 44.0;
                let p = along(t);
                let w = (PI * (t * 0.82 + 0.12)).sin();
                let side = rng.sym(1.0);
                grain(card, rng, [p[0] + (heading + UP).cos() * side * 0.009 * w, p[1] + (heading + UP).sin() * side * 0.009 * w], heading + side * 0.55, 0.019 * (0.6 + 0.4 * w), 1.3);
            }
        }
        _ => {
            for k in 0..9 {
                let t = k as f32 / 9.0;
                let p = along(t);
                let side = if k % 2 == 0 { 1.0 } else { -1.0 };
                let tw = Twig::new(p, heading + side * rng.range(0.6, 1.2), size * rng.range(0.24, 0.44), -side * rng.range(0.7, 1.5)).fit(0.02);
                tw.draw(card, 0.0022, 0.0018, mul(col, 0.82), false);
                let l = rng.range(0.028, 0.038);
                grain(card, rng, tw.at(1.0), toward(tw.heading(1.0), DOWN, 0.55), l, 0.9);
            }
        }
    }
}

fn stalk(card: &mut Card, rng: &mut Rng, x: f32, height: f32, lean: f32, width: f32, col: C) -> ([f32; 2], f32) {
    let ang = UP - lean + rng.sym(0.07);
    let curve = if lean > 0.0 { -1.0 } else { 1.0 } * rng.range(0.0, 0.34);
    let l = fit_blade(x, -0.012, ang, height, curve);
    card.blade(x, -0.012, ang, l, curve, width, 0.55, mul(col, 0.66), mul(col, 1.1), 0.18, false)
}

fn grass_tuft(card: &mut Card, rng: &mut Rng) {
    blades(card, rng, 92, 0.2, 0.22, 0.74, 0.008, 0.018, 0.3, 1.9, 0.55, 0.75);
    blades(card, rng, 74, 0.17, 0.3, 0.9, 0.008, 0.018, 0.2, 1.7, 0.76, 0.98);
    for _ in 0..9 {
        let x = 0.5 + rng.bell() * 0.17;
        let col = mul(pick(rng, STRAW), 0.94);
        let h = rng.range(0.68, 0.9);
        let lean = (0.5 - x) * 0.5 + rng.sym(0.22);
        let (tip, head) = stalk(card, rng, x, h, lean, 0.0054, col);
        let kind = [0, 0, 1, 2][rng.int(4)];
        let size = if kind == 1 { 0.1 } else { rng.range(0.09, 0.15) };
        let c = pick(rng, STRAW);
        seed_head(card, rng, tip, head, size, kind, c);
    }
    blades(card, rng, 62, 0.19, 0.18, 0.62, 0.009, 0.019, 0.14, 2.2, 0.96, 1.14);
}

fn grass_seed(card: &mut Card, rng: &mut Rng) {
    blades(card, rng, 64, 0.2, 0.16, 0.52, 0.007, 0.013, 0.22, 1.9, 0.6, 0.9);
    let heads: &[(u32, f32)] = &[(0xb29b64, 3.0), (0x97844f, 2.0), (0xc4b17a, 2.0), (0x8d6f5c, 1.0), (0x8f8c4a, 1.0)];
    for i in 0..30 {
        let x = 0.5 + rng.bell() * 0.24;
        let h = rng.range(0.55, 0.95);
        let green = mix(rgb(0x7a7c3c), rgb(0xaa9658), rng.f());
        let light = 0.72 + 0.36 * i as f32 / 30.0;
        let lean = (0.5 - x) * 0.35 + rng.sym(0.2);
        let (tip, head) = stalk(card, rng, x, h, lean, 0.0052, mul(green, light));
        let kind = [0, 0, 0, 1, 2, 2][rng.int(6)];
        let size = if kind == 1 { rng.range(0.08, 0.13) } else { rng.range(0.11, 0.19) };
        let c = mul(pick(rng, heads), light);
        seed_head(card, rng, tip, head, size, kind, c);
    }
    blades(card, rng, 40, 0.2, 0.12, 0.38, 0.008, 0.014, 0.1, 2.2, 0.9, 1.1);
}

fn grass_dry(card: &mut Card, rng: &mut Rng) {
    for layer in 0..3 {
        let light = [0.64, 0.85, 1.05][layer];
        for _ in 0..58 {
            let x = 0.5 + rng.bell() * 0.19;
            let ang = UP - (x - 0.5) * 1.3 + rng.bell() * 0.55;
            let len = rng.range(0.24, 0.86);
            let lean = if ang > UP { 1.0 } else { -1.0 };
            let curve = lean * rng.f() * rng.f() * 2.6 + rng.sym(0.25);
            let mut col = mul(pick(rng, STRAW), light * rng.range(0.86, 1.14));
            if rng.chance(0.09) {
                col = mul(pick(rng, GREEN), light);
            }
            let len = fit_blade(x, -0.012, ang, len, curve);
            let (tip, h) = card.blade(x, -0.012, ang, len, curve, rng.range(0.006, 0.013), 0.1, mul(col, 0.7), mul(col, 1.16), if rng.chance(0.5) { 0.2 } else { -0.2 }, false);
            if rng.chance(0.14) {
                /* a snapped blade hanging by a fibre */
                let a = toward(h, DOWN, rng.range(0.5, 0.95));
                let l = fit_blade(tip[0], tip[1], a, rng.range(0.06, 0.2), 0.0);
                card.blade(tip[0], tip[1], a, l, rng.sym(0.4), 0.006, 0.1, mul(col, 1.1), mul(col, 1.2), 0.15, false);
            }
        }
        for _ in 0..4 {
            let x = 0.5 + rng.bell() * 0.17;
            let col = mul(pick(rng, STRAW), light);
            let h = rng.range(0.62, 0.9);
            let lean = (0.5 - x) * 0.5 + rng.sym(0.25);
            let (tip, head) = stalk(card, rng, x, h, lean, 0.005, col);
            let kind = [0, 1, 2][rng.int(3)];
            let c = mul(pick(rng, STRAW), light * 1.05);
            let size = rng.range(0.08, 0.13);
            seed_head(card, rng, tip, head, size, kind, c);
        }
    }
}

/* ------------------------------------------------------------------ flowers */

fn daisy(card: &mut Card, rng: &mut Rng, c: [f32; 2], r: f32) {
    let ray = shapes::ray();
    let squash = rng.range(0.42, 0.92);
    let rot = rng.sym(0.45);
    let n = 17 + rng.int(8);
    let mut petals: Vec<(f32, f32)> = (0..n)
        .map(|i| {
            let th = i as f32 / n as f32 * TAU + rng.sym(0.12);
            (th.sin(), th)
        })
        .collect();
    petals.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    for (depth, th) in petals {
        let (lx, ly) = (th.cos(), th.sin() * squash);
        let (px, py) = (lx * rot.cos() - ly * rot.sin(), lx * rot.sin() + ly * rot.cos());
        let a = py.atan2(px);
        let reach = (px * px + py * py).sqrt() * r * rng.range(0.86, 1.1);
        let base = [c[0] + px * r * 0.17, c[1] + py * r * 0.17];
        let col = mul(rgb(0xdad7c9), 0.9 - depth * 0.1 + rng.sym(0.05));
        let mut look = Look::plain(col);
        look.rib = mul(col, 0.88);
        look.mid = 0.4;
        look.fold = 0.06;
        look.margin = -0.03;
        card.leaf(base[0], base[1], a, (reach * 0.86).max(r * 0.3), rng.range(0.9, 1.2), rng.sym(0.16), &ray, &look, false);
    }
    card.ball(c[0], c[1] + r * 0.03, r * 0.31, r * 0.31 * squash.max(0.62), rot, rgb(0xb98a12), 0.42, 0.42, rng.u(), false);
    card.ball(c[0] - r * 0.03, c[1] + r * 0.09, r * 0.18, r * 0.16 * squash.max(0.62), rot, rgb(0xd8ae1e), 0.3, 0.4, rng.u(), false);
}

fn buttercup(card: &mut Card, rng: &mut Rng, c: [f32; 2], r: f32) {
    let fan = shapes::fan();
    let squash = rng.range(0.5, 0.95);
    let rot = rng.sym(0.6);
    let start = rng.f() * TAU;
    for k in 0..5 {
        let th = start + k as f32 / 5.0 * TAU;
        let (lx, ly) = (th.cos(), th.sin() * squash);
        let (px, py) = (lx * rot.cos() - ly * rot.sin(), lx * rot.sin() + ly * rot.cos());
        let len = (px * px + py * py).sqrt() * r;
        let col = mul(mix(rgb(0xc99f08), rgb(0xe2bd1e), rng.f()), 0.92 - py * 0.1);
        let mut look = Look::plain(col);
        look.rib = mul(col, 1.14);
        look.veins = 7.0;
        look.slant = 0.2;
        look.vein = 0.25;
        look.margin = -0.06;
        card.leaf(c[0], c[1], py.atan2(px), len.max(r * 0.35), 0.86, rng.sym(0.12), &fan, &look, false);
    }
    card.ball(c[0], c[1], r * 0.22, r * 0.18, rot, rgb(0x8c8416), 0.4, 0.5, rng.u(), false);
}

/// a flat-topped cluster of tiny yellow or white heads (ragwort, yarrow)
fn cluster(card: &mut Card, rng: &mut Rng, c: [f32; 2], rx: f32, col: C, heart: C) {
    for _ in 0..22 {
        let x = c[0] + rng.bell() * rx;
        let y = c[1] + rng.bell() * rx * 0.38 - (x - c[0]).abs() * 0.18;
        card.line(&[[c[0], c[1] - rx * 1.5], [x, y]], &[0.0028, 0.0018], rgb(0x4d5a24), rgb(0x66722e), 0.0, false);
        let r = rng.range(0.0085, 0.0135);
        let k = rng.range(0.85, 1.12);
        for j in 0..6 {
            let a = j as f32 * 1.047 + rng.f();
            card.ball(x + a.cos() * r * 0.62, y + a.sin() * r * 0.45, r * 0.62, r * 0.28, a, mul(col, k), 0.16, 0.12, rng.u(), false);
        }
        card.ball(x, y, r * 0.42, r * 0.34, 0.0, mul(heart, k), 0.3, 0.35, rng.u(), false);
    }
}

fn poppy(card: &mut Card, rng: &mut Rng, c: [f32; 2], r: f32) {
    let fan = shapes::fan();
    let tilt = rng.sym(0.4);
    let cup = rng.range(0.0, 1.0);
    let base = [c[0], c[1] - r * 0.28 * cup];
    let angles = [UP + 0.55, UP - 0.55, lerp(PI + 0.2, UP + 1.05, cup), lerp(-0.2, UP - 1.05, cup)];
    for (k, a0) in angles.iter().enumerate() {
        let a = a0 + tilt + rng.sym(0.15);
        let back = k < 2;
        let col = mul(mix(rgb(0x8c1f0e), rgb(0xb43316), rng.f()), if back { 0.72 } else { 1.04 });
        let mut look = Look::plain(col);
        look.rib = mul(col, 1.32);
        look.veins = 8.0;
        look.slant = 0.15;
        look.vein = 0.5;
        look.mid = 0.0;
        look.margin = -0.22;
        look.root = 0.5;
        let len = r * rng.range(0.95, 1.2) * if back { 1.0 } else { 0.92 };
        card.leaf(base[0], base[1], a, len, rng.range(1.0, 1.22), rng.sym(0.2), &fan, &look, false);
    }
    card.ball(base[0], base[1] + r * (0.3 - 0.12 * cup), r * 0.2, r * 0.16, tilt, rgb(0x17100e), 0.2, 0.5, rng.u(), false);
}

fn cornflower(card: &mut Card, rng: &mut Rng, c: [f32; 2], r: f32) {
    card.ball(c[0], c[1] - r * 0.38, r * 0.3, r * 0.44, rng.sym(0.2), rgb(0x59663a), 0.4, 0.35, rng.u(), false);
    for i in 0..17 {
        let a = UP + (i as f32 / 16.0 - 0.5) * 3.9 + rng.sym(0.12);
        let col = mul(pick(rng, &[(0x33469a, 3.0), (0x4a60b2, 3.0), (0x6b82c6, 1.0)]), rng.range(0.85, 1.15));
        let len = r * rng.range(0.75, 1.1);
        let (tip, h) = card.blade(c[0] + a.cos() * r * 0.12, c[1] + a.sin() * r * 0.1, a, len * 0.72, rng.sym(0.4), r * 0.12, 1.5, mul(col, 0.8), col, 0.0, false);
        for k in 0..3 {
            card.blade(tip[0], tip[1], h + (k as f32 - 1.0) * 0.52, len * 0.34, 0.0, r * 0.1, 0.1, col, mul(col, 1.18), 0.0, false);
        }
    }
    card.ball(c[0], c[1] + r * 0.06, r * 0.2, r * 0.16, 0.0, rgb(0x46286a), 0.3, 0.4, rng.u(), false);
}

/// leaves and grass at the foot of a flower card
fn herbage(card: &mut Card, rng: &mut Rng, grass: usize, leaves: usize) {
    if card.bare {
        return;
    }
    blades(card, rng, grass, 0.22, 0.16, 0.52, 0.007, 0.013, 0.16, 1.7, 0.62, 1.0);
    let prof = shapes::lance();
    for _ in 0..leaves {
        let x = 0.5 + rng.bell() * 0.28;
        let y = rng.range(0.02, 0.26);
        let a = UP + rng.sym(1.45);
        let (a, len) = fit_leaf(x, y, a, rng.range(0.07, 0.17));
        let col = mul(pick(rng, GREEN), rng.range(0.72, 1.08));
        let mut look = Look::plain(col);
        look.veins = 3.0;
        card.blade(0.5 + (x - 0.5) * 0.7, -0.012, (y + 0.012).atan2((x - 0.5) * 0.3), y + 0.01, 0.0, 0.0045, 0.8, mul(col, 0.6), mul(col, 0.8), 0.1, false);
        card.leaf(x, y, a, len, rng.range(0.55, 1.0), rng.sym(0.25), &prof, &look, false);
    }
}

/// a few blades in front of the flowers
fn front(card: &mut Card, rng: &mut Rng, count: usize) {
    if !card.bare {
        blades(card, rng, count, 0.24, 0.12, 0.34, 0.007, 0.012, 0.12, 1.9, 0.95, 1.12);
    }
}

/// a leaning stem with a few narrow leaves; returns where the flower sits
fn flower_stem(card: &mut Card, rng: &mut Rng, x: f32, h: f32) -> ([f32; 2], f32) {
    let x0 = 0.5 + (x - 0.5) * 0.45;
    let end = [x, h];
    let tw = Twig { a: [x0, -0.012], b: [lerp(x0, x, 0.35) + rng.sym(0.05), h * 0.56], c: end };
    let col = mul(rgb(0x546426), rng.range(0.8, 1.15));
    tw.draw(card, 0.0075, 0.0048, col, false);
    let prof = shapes::lance();
    for _ in 0..if card.bare { 1 } else { 3 } {
        let t = rng.range(0.15, 0.72);
        let p = tw.at(t);
        let side = if rng.chance(0.5) { 1.0 } else { -1.0 };
        let (a, len) = fit_leaf(p[0], p[1], tw.heading(t) + side * rng.range(0.4, 1.0), rng.range(0.04, 0.095));
        let c = mul(col, rng.range(0.9, 1.15));
        card.leaf(p[0], p[1], a, len, rng.range(0.34, 0.62), side * rng.range(0.0, 0.28), &prof, &Look::plain(c), false);
    }
    (end, tw.heading(1.0))
}

fn flowers_white(card: &mut Card, rng: &mut Rng) {
    herbage(card, rng, 70, 34);
    let n = 11;
    for i in 0..n {
        let x = 0.13 + 0.74 * (i as f32 + rng.range(0.15, 0.85)) / n as f32;
        let h = rng.range(0.4, 0.9) * (1.0 - (x - 0.5).abs() * 0.34);
        let (p, _) = flower_stem(card, rng, x, h);
        if i % 5 == 4 {
            cluster(card, rng, p, 0.06, rgb(0xcfccbc), rgb(0xa8a47c));
        } else {
            let r = rng.range(0.046, 0.068);
            daisy(card, rng, [p[0], p[1] + r * 0.12], r);
        }
    }
    for _ in 0..5 {
        let (x, h) = (rng.range(0.2, 0.8), rng.range(0.3, 0.72));
        let (p, _) = flower_stem(card, rng, x, h);
        card.ball(p[0], p[1], 0.014, 0.017, 0.0, rgb(0x68702f), 0.4, 0.2, rng.u(), false);
        card.ball(p[0], p[1] + 0.012, 0.01, 0.008, 0.0, rgb(0xc9c6b2), 0.2, 0.2, rng.u(), false);
    }
    front(card, rng, 20);
}

fn flowers_yellow(card: &mut Card, rng: &mut Rng) {
    herbage(card, rng, 70, 34);
    for i in 0..5 {
        let x = 0.2 + 0.6 * (i as f32 + rng.range(0.1, 0.9)) / 5.0;
        let h = rng.range(0.56, 0.86) * (1.0 - (x - 0.5).abs() * 0.3);
        let (p, _) = flower_stem(card, rng, x, h);
        let rx = rng.range(0.052, 0.082);
        cluster(card, rng, p, rx, rgb(0xcfa813), rgb(0xa6780c));
    }
    for _ in 0..12 {
        let x = rng.range(0.14, 0.86);
        let h = rng.range(0.24, 0.72);
        let (p, _) = flower_stem(card, rng, x, h);
        let r = rng.range(0.028, 0.042);
        buttercup(card, rng, p, r);
    }
    front(card, rng, 22);
}

fn flowers_red_blue(card: &mut Card, rng: &mut Rng) {
    herbage(card, rng, 76, 30);
    for i in 0..11 {
        let x = 0.13 + 0.74 * (i as f32 + rng.range(0.1, 0.9)) / 11.0;
        let h = rng.range(0.4, 0.88) * (1.0 - (x - 0.5).abs() * 0.3);
        let (p, _) = flower_stem(card, rng, x, h);
        if i % 2 == 0 {
            let r = rng.range(0.062, 0.084);
            poppy(card, rng, p, r);
        } else {
            let r = rng.range(0.044, 0.058);
            cornflower(card, rng, p, r);
        }
    }
    for k in 0..7 {
        let (x, h) = (rng.range(0.18, 0.82), rng.range(0.3, 0.7));
        let (p, _) = flower_stem(card, rng, x, h);
        if k % 2 == 0 {
            let r = rng.range(0.032, 0.044);
            cornflower(card, rng, p, r);
        } else {
            card.ball(p[0], p[1], 0.012, 0.022, rng.sym(0.5), rgb(0x647036), 0.4, 0.35, rng.u(), false);
        }
    }
    front(card, rng, 22);
}

fn flowers_purple(card: &mut Card, rng: &mut Rng) {
    herbage(card, rng, 64, 44);
    let floret = shapes::seed();
    for i in 0..13 {
        let x = 0.13 + 0.74 * (i as f32 + rng.range(0.1, 0.9)) / 13.0;
        let h = rng.range(0.42, 0.93) * (1.0 - (x - 0.5).abs() * 0.3);
        let (p, head) = flower_stem(card, rng, x, h);
        if i % 6 == 5 {
            /* a thistle: a scaly bulb with a purple brush */
            for _ in 0..70 {
                let a = UP + rng.bell() * 1.25;
                let col = mul(pick(rng, &[(0x7a3f7e, 3.0), (0x99589a, 2.0), (0x5c2c62, 2.0)]), rng.range(0.85, 1.2));
                let l = fit_blade(p[0], p[1], a, rng.range(0.035, 0.062), 0.0);
                card.blade(p[0], p[1] + 0.008, a, l, rng.sym(0.3), 0.0042, 0.5, mul(col, 0.8), col, 0.0, false);
            }
            card.ball(p[0], p[1] - 0.006, 0.024, 0.027, 0.0, rgb(0x56603a), 0.45, 0.6, rng.u(), false);
            continue;
        }
        let spike = rng.range(0.13, 0.26);
        let hue = pick(rng, &[(0x694a8e, 3.0), (0x7e5496, 2.0), (0x55408a, 2.0), (0x93547e, 1.0)]);
        let whorls = (spike / 0.019) as usize;
        for k in 0..whorls {
            let u = k as f32 / whorls as f32;
            let c = [p[0] - head.cos() * spike * (1.0 - u), p[1] - head.sin() * spike * (1.0 - u)];
            let size = 0.026 * (1.0 - u * 0.62);
            for j in 0..6 {
                let side = if j % 2 == 0 { 1.0 } else { -1.0 };
                let a = head + side * rng.range(0.35, 1.5);
                let col = mul(hue, rng.range(0.8, 1.28));
                let (a, len) = fit_leaf(c[0], c[1], a, size * rng.range(0.7, 1.15));
                let mut look = Look::plain(col);
                look.margin = -0.12;
                card.leaf(c[0], c[1] + rng.sym(0.006), a, len, 1.55, rng.sym(0.3), &floret, &look, false);
            }
        }
    }
    front(card, rng, 22);
}

fn clover(card: &mut Card, rng: &mut Rng) {
    let leaflet = shapes::clover();
    if !card.bare {
        blades(card, rng, 60, 0.24, 0.14, 0.5, 0.006, 0.012, 0.14, 1.6, 0.55, 0.85);
    }
    let n = if card.bare { 0 } else { 96 };
    let mut seed = 3u32;
    for i in 0..n {
        let d = i as f32 / n as f32;
        let x = 0.5 + rng.bell() * 0.36;
        let y = rng.range(0.05, 0.62) * (1.0 - (x - 0.5).abs() * 0.7) + 0.03;
        let col = mul(pick(rng, &[(0x3f5a22, 3.0), (0x4c6828, 3.0), (0x5d7630, 1.5), (0x334a1d, 2.0)]), (0.62 + 0.5 * d) * rng.range(0.9, 1.1));
        let x0 = 0.5 + (x - 0.5) * 0.5;
        let petiole = Twig { a: [x0, -0.012], b: [lerp(x0, x, 0.3), y * 0.8], c: [x, y] };
        petiole.draw(card, 0.0056, 0.004, mul(col, 0.85), false);
        let size = rng.range(0.044, 0.068);
        let squash = rng.range(0.42, 0.9);
        let rot = rng.sym(0.5);
        let start = rng.f() * TAU;
        for k in 0..3 {
            let th = start + k as f32 / 3.0 * TAU;
            let (lx, ly) = (th.cos(), th.sin() * squash);
            let (px, py) = (lx * rot.cos() - ly * rot.sin(), lx * rot.sin() + ly * rot.cos());
            let len = (px * px + py * py).sqrt() * size;
            let (a, len) = fit_leaf(x, y, py.atan2(px), len.max(size * 0.45));
            let mut look = Look { col, rib: mul(col, 1.38), veins: 6.0, slant: 0.5, vein: 0.28, mid: 0.7, fold: 0.1, margin: 0.06, root: 0.0, age: 0.0, seed };
            seed = seed.wrapping_add(13);
            let wide = 0.55 + 0.45 * squash;
            card.leaf(x, y, a, len, wide, 0.0, &leaflet, &look, false);
            /* the pale chevron */
            look.col = mix(col, rgb(0x9fae7c), 0.55);
            for side in [-1.0f32, 1.0] {
                let q = [x + a.cos() * len * 0.52, y + a.sin() * len * 0.52];
                card.blade(q[0], q[1], a + side * 2.3, len * 0.26, 0.0, 0.0052, 0.25, look.col, mul(look.col, 0.94), 0.0, false);
            }
        }
    }
    for i in 0..8 {
        let x = rng.range(0.18, 0.82);
        let y = rng.range(0.32, 0.76) * (1.0 - (x - 0.5).abs() * 0.4);
        let x0 = 0.5 + (x - 0.5) * 0.5;
        Twig { a: [x0, -0.012], b: [lerp(x0, x, 0.4), y * 0.7], c: [x, y] }.draw(card, 0.0062, 0.0045, rgb(0x56682c), false);
        let (tip, base): (C, C) = if i % 3 == 2 { (rgb(0xc9c5ae), rgb(0x9a9a78)) } else { (rgb(0xa8628a), rgb(0xbc9aa6)) };
        /* a pom-pom of tiny florets, lit from above */
        let r = rng.range(0.027, 0.036);
        let prof = shapes::seed();
        card.ball(x, y, r * 0.7, r * 0.66, 0.0, mul(base, 0.72), 0.4, 0.5, rng.u(), false);
        for _ in 0..110 {
            let a = rng.f() * TAU;
            let d = rng.f().sqrt() * r * 0.86;
            let from = [x + a.cos() * d, y + a.sin() * d * 0.92];
            let lit = 0.8 + 0.34 * sat(0.5 + (from[1] - y) / (r * 1.6));
            let col = mul(mix(base, tip, rng.f()), rng.range(0.84, 1.16) * lit);
            let dir = toward(a, UP, 0.35);
            let (dir, len) = fit_leaf(from[0], from[1], dir, r * rng.range(0.32, 0.55));
            card.leaf(from[0], from[1], dir, len, 1.1, rng.sym(0.25), &prof, &Look::plain(col), false);
        }
    }
}

fn fern(card: &mut Card, rng: &mut Rng) {
    let pinna = shapes::fern_pinna();
    let fronds = 9;
    let mut order: Vec<(f32, usize)> = (0..fronds).map(|i| (rng.f(), i)).collect();
    order.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut seed = 2u32;
    for (j, &(_, i)) in order.iter().enumerate() {
        let d = j as f32 / fronds as f32;
        let f = (i as f32 + 0.5) / fronds as f32;
        let a0 = 0.5 + f * (PI - 1.0) + rng.sym(0.12);
        let side = if a0 > UP { 1.0 } else { -1.0 };
        let len = rng.range(0.66, 0.98) * (0.8 + 0.25 * a0.sin());
        let rachis = Twig::new([0.5 + rng.sym(0.03), -0.012], a0, len, side * rng.range(0.35, 1.25)).fit(0.05);
        let col = mul(pick(rng, &[(0x3b571d, 3.0), (0x486523, 3.0), (0x58742a, 2.0), (0x6e7a30, 0.6)]), 0.62 + 0.52 * d);
        rachis.draw(card, 0.011, 0.002, mix(col, rgb(0x6a5a2a), 0.45), false);
        let pairs = 21;
        for k in 0..pairs {
            let t = 0.12 + 0.87 * k as f32 / pairs as f32;
            let p = rachis.at(t);
            let h = rachis.heading(t);
            for s in [-1.0f32, 1.0] {
                let a = h + s * (1.28 - 0.5 * t) + rng.sym(0.09);
                let l = 0.165 * (1.0 - t).powf(0.62) * (0.55 + 0.45 * smooth(0.1, 0.3, t)) + 0.017;
                let (a, l) = fit_leaf(p[0], p[1], a, l * rng.range(0.85, 1.12) * len.min(1.0));
                let c = mul(col, rng.range(0.9, 1.12) * if s > 0.0 { 1.05 } else { 0.94 });
                seed = seed.wrapping_add(7);
                let look = Look { col: c, rib: mul(c, 1.35), veins: 8.0, slant: 0.5, vein: 0.3, mid: 0.8, fold: 0.1, margin: 0.05, root: 0.0, age: if rng.chance(0.05) { 0.9 } else { 0.0 }, seed };
                card.leaf(p[0], p[1], a, l, 0.92, -s * rng.range(0.04, 0.2), &pinna, &look, false);
            }
        }
    }
}

fn nettle(card: &mut Card, rng: &mut Rng) {
    let prof = shapes::nettle();
    let stems = 7;
    let mut seed = 4u32;
    for i in 0..stems {
        let d = i as f32 / stems as f32;
        let x = 0.5 + rng.sym(0.3);
        let top = [x + rng.sym(0.08), rng.range(0.52, 0.9) * (1.0 - (x - 0.5).abs() * 0.4)];
        let x0 = 0.5 + (x - 0.5) * 0.45;
        let tw = Twig { a: [x0, -0.012], b: [x + rng.sym(0.05), top[1] * 0.52], c: top };
        let base = mul(pick(rng, &[(0x33491d, 3.0), (0x405823, 3.0), (0x4f6729, 2.0)]), 0.65 + 0.5 * d);
        tw.draw(card, 0.012, 0.004, mix(base, rgb(0x6a6830), 0.4), false);
        let nodes = 6;
        for k in 0..nodes {
            let t = 0.16 + 0.8 * k as f32 / nodes as f32;
            let p = tw.at(t);
            let size = (0.19 - 0.115 * t) * rng.range(0.82, 1.18);
            for s in [-1.0f32, 1.0] {
                let a = if s > 0.0 { rng.range(-0.55, 0.45) } else { PI + rng.range(-0.45, 0.55) };
                let b = [p[0] + a.cos() * 0.022, p[1] + a.sin() * 0.022];
                card.line(&[p, b], &[0.0044, 0.0036], base, base, 0.1, false);
                let c = mul(base, rng.range(0.88, 1.18));
                seed = seed.wrapping_add(37);
                let look = Look { col: c, rib: mul(c, 1.42), veins: 4.2, slant: 1.0, vein: 0.55, mid: 1.2, fold: 0.13, margin: 0.06, root: 0.0, age: if rng.chance(0.07) { 0.9 } else { 0.0 }, seed };
                let (a, l) = fit_leaf(b[0], b[1], a, size * if k % 2 == 0 { 1.0 } else { 0.72 });
                let droop = if s > 0.0 { -1.0 } else { 1.0 };
                card.leaf(b[0], b[1], a, l, if k % 2 == 0 { 0.96 } else { 0.7 }, droop * rng.range(0.04, 0.24), &prof, &look, false);
            }
            if k >= 3 && rng.chance(0.6) {
                let s = if rng.chance(0.5) { 1.0 } else { -1.0 };
                let tassel = Twig::new(p, UP - s * 1.3, rng.range(0.07, 0.12), -s * 1.4).fit(0.02);
                tassel.draw(card, 0.0022, 0.0016, rgb(0x77804a), false);
                for q in 0..16 {
                    let c = tassel.at(0.2 + 0.8 * q as f32 / 16.0);
                    card.ball(c[0] + rng.sym(0.006), c[1] + rng.sym(0.006), 0.0046, 0.0042, 0.0, mul(rgb(0x878c52), rng.range(0.8, 1.2)), 0.2, 0.2, q, false);
                }
            }
        }
        for k in 0..7 {
            let side = if k % 2 == 0 { 1.0 } else { -1.0 };
            let at = tw.at(0.9 + 0.1 * k as f32 / 6.0);
            let a = UP - side * rng.range(0.45, 1.5);
            let (a, l) = fit_leaf(at[0], at[1], a, rng.range(0.05, 0.085) * (1.0 - 0.06 * k as f32));
            let c = mul(base, rng.range(1.02, 1.26));
            card.leaf(at[0], at[1], a, l, rng.range(0.62, 0.9), side * rng.range(0.05, 0.25), &prof, &Look { veins: 3.0, vein: 0.4, ..Look::plain(c) }, false);
        }
    }
    blades(card, rng, 26, 0.24, 0.1, 0.34, 0.007, 0.012, 0.2, 1.8, 0.8, 1.05);
}

/// a bearded ear of barley or wheat
fn ear(card: &mut Card, rng: &mut Rng, tip: [f32; 2], heading: f32, len: f32, col: C, awn: f32) {
    let grain = shapes::seed();
    let base = [tip[0] - heading.cos() * len, tip[1] - heading.sin() * len];
    let n = 11;
    for k in 0..n {
        let t = k as f32 / n as f32;
        let p = [lerp(base[0], tip[0], t), lerp(base[1], tip[1], t)];
        let side = if k % 2 == 0 { 1.0 } else { -1.0 };
        let c = mul(col, rng.range(0.84, 1.18) * if side > 0.0 { 1.05 } else { 0.9 });
        let a = heading + side * rng.range(0.24, 0.5);
        let (a, l) = fit_leaf(p[0], p[1], a, len * 0.27);
        let mut look = Look::plain(c);
        look.margin = 0.22;
        card.leaf(p[0], p[1], a, l, 1.5, -side * 0.1, &grain, &look, false);
        if awn > 0.0 {
            let q = [p[0] + a.cos() * l * 0.9, p[1] + a.sin() * l * 0.9];
            let aa = heading + side * rng.range(0.06, 0.3);
            let al = fit_blade(q[0], q[1], aa, awn * rng.range(0.6, 1.15), 0.0);
            card.blade(q[0], q[1], aa, al, rng.sym(0.2), 0.0027, 0.3, mul(c, 1.05), mul(c, 1.22), 0.0, false);
        }
    }
}

fn reed_wheat(card: &mut Card, rng: &mut Rng) {
    let straw: &[(u32, f32)] = &[(0xa68a48, 3.0), (0xbc9f58, 3.0), (0x8c7236, 2.0), (0xcdb46c, 1.0), (0x8f8a42, 0.8)];
    let layers = [(18usize, 0.62f32), (16, 0.84), (13, 1.04)];
    for (count, light) in layers {
        for _ in 0..6 {
            let x = 0.5 + rng.bell() * 0.28;
            let ang = UP - (x - 0.5) * 0.6 + rng.sym(0.4);
            let curve = if ang > UP { 1.0 } else { -1.0 } * rng.range(0.2, 2.1);
            let col = mul(pick(rng, straw), light * 0.94);
            let len = fit_blade(x, -0.012, ang, rng.range(0.26, 0.74), curve);
            card.blade(x, -0.012, ang, len, curve, rng.range(0.009, 0.017), 0.08, mul(col, 0.66), mul(col, 1.16), 0.22, false);
        }
        for i in 0..count {
            let x = 0.1 + 0.8 * (i as f32 + rng.range(0.0, 1.0)) / count as f32;
            let h = rng.range(0.58, 0.84) * (1.0 - (x - 0.5).abs() * 0.24);
            let col = mul(pick(rng, straw), light);
            let lean = (0.5 - x) * 0.24 + rng.sym(0.12);
            let (tip, head) = stalk(card, rng, x, h, lean, 0.0074, mul(col, 0.94));
            /* ripe ears nod */
            let nod = toward(head, DOWN, rng.range(0.0, 0.18));
            let elen = rng.range(0.09, 0.13);
            let (nod, elen) = fit_leaf(tip[0], tip[1], nod, elen);
            let end = [tip[0] + nod.cos() * elen, tip[1] + nod.sin() * elen];
            let awn = rng.range(0.07, 0.12);
            ear(card, rng, end, nod, elen, mul(col, 1.06), awn);
        }
    }
    blades(card, rng, 24, 0.28, 0.08, 0.3, 0.008, 0.014, 0.75, 1.8, 0.7, 0.92);
}

fn cabbage(card: &mut Card, rng: &mut Rng) {
    let prof = shapes::cabbage();
    let cols: &[(u32, f32)] = &[(0x4b664a, 3.0), (0x587456, 3.0), (0x697f5c, 2.0), (0x3c5538, 2.0), (0x76845a, 0.6)];
    let mut seed = 8u32;
    let mut put = |card: &mut Card, rng: &mut Rng, base: [f32; 2], a: f32, len: f32, wide: f32, light: f32, bend: f32| {
        let col = mul(pick(rng, cols), light * rng.range(0.9, 1.1));
        card.line(&[[0.5, -0.012], base], &[0.04, 0.024], mul(col, 0.8), mix(col, rgb(0xaab89a), 0.5), 0.2, false);
        let (a, len) = fit_leaf(base[0], base[1], a, len);
        seed = seed.wrapping_add(97);
        let look = Look { col, rib: mix(col, rgb(0xc2ccaa), 0.78), veins: 3.6, slant: 1.05, vein: 0.72, mid: 3.4, fold: 0.1, margin: -0.14, root: 0.28, age: if rng.chance(0.18) { 0.7 } else { 0.0 }, seed };
        card.leaf(base[0], base[1], a, len, wide, bend, &prof, &look, false);
    };
    for i in 0..8 {
        let a = 0.2 + (PI - 0.4) * (i as f32 + rng.range(0.2, 0.8)) / 8.0;
        let b = [0.5 + a.cos() * 0.07, 0.08 + a.sin() * 0.05];
        let l = rng.range(0.46, 0.68);
        let (w, bend) = (rng.range(0.7, 0.94), rng.sym(0.2));
        put(card, rng, b, a, l, w, 0.74, bend);
    }
    for i in 0..5 {
        let a = UP + (i as f32 - 2.0) * 0.34 + rng.sym(0.08);
        let b = [0.5 + (i as f32 - 2.0) * 0.06, 0.1];
        let (l, w, bend) = (rng.range(0.36, 0.5), rng.range(0.9, 1.1), (i as f32 - 2.0) * -0.12);
        put(card, rng, b, a, l, w, 1.0, bend);
    }
    /* the head: a ball wrapped in cupped leaves with pale veins */
    card.ball(0.5, 0.3, 0.17, 0.165, 0.0, rgb(0x7b9266), 0.42, 0.1, 77, false);
    for i in 0..4 {
        let s = if i % 2 == 0 { 1.0 } else { -1.0 };
        let b = [0.5 - s * (0.1 - 0.02 * i as f32), 0.14 + 0.025 * i as f32];
        let a = UP - s * rng.range(0.1, 0.55);
        let (l, bend) = (rng.range(0.25, 0.33), s * rng.range(0.22, 0.4));
        let w = rng.range(0.74, 0.9);
        put(card, rng, b, a, l, w, 1.1, bend);
    }
    for i in 0..6 {
        let s = if i % 2 == 0 { 1.0 } else { -1.0 };
        let a = UP - s * rng.range(0.85, 1.45);
        let b = [0.5 + s * rng.range(0.02, 0.1), rng.range(0.05, 0.13)];
        let (l, w, bend) = (rng.range(0.28, 0.46), rng.range(0.66, 0.88), -s * rng.range(0.05, 0.3));
        put(card, rng, b, a, l, w, 0.96, bend);
    }
}

pub fn paint(cell: u32, card: &mut Card) {
    let mut rng = Rng::new(cell * 7919 + 31);
    let r = &mut rng;
    match cell {
        0 => broadleaf(card, r, 0, false),
        1 => broadleaf(card, r, 1, false),
        2 => broadleaf(card, r, 2, false),
        3 => broadleaf(card, r, 3, false),
        4 => spruce_bough(card, r, false),
        5 => pine(card, r, false),
        6 => broadleaf(card, r, 4, false),
        7 => willow_crown(card, r),
        8 => grass_tuft(card, r),
        9 => flowers_white(card, r),
        10 => flowers_yellow(card, r),
        11 => flowers_red_blue(card, r),
        12 => fern(card, r),
        13 => nettle(card, r),
        14 => reed_wheat(card, r),
        15 => cabbage(card, r),
        16 => broadleaf(card, r, 0, true),
        17 => broadleaf(card, r, 1, true),
        18 => broadleaf(card, r, 2, true),
        19 => spruce_bough(card, r, true),
        20 => grass_seed(card, r),
        21 => clover(card, r),
        22 => flowers_purple(card, r),
        23 => grass_dry(card, r),
        24 => strands(card, r, false),
        25 => strands(card, r, true),
        26 => pine(card, r, true),
        _ => grass_tuft(card, r),
    }
}
