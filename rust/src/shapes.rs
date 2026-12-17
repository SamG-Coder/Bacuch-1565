//! Leaf outlines, tabulated once: half width (as a share of the leaf's length) from the
//! base (s = 0) to the tip (s = 1), one table per side so no leaf is a mirror image.

use crate::noise::PI;

pub struct Profile {
    l: [f32; 65],
    r: [f32; 65],
    pub max: f32,
}
impl Profile {
    pub fn new<F: Fn(f32, f32) -> f32>(f: F) -> Profile {
        let mut p = Profile { l: [0.0; 65], r: [0.0; 65], max: 0.0 };
        for i in 0..65 {
            let s = i as f32 / 64.0;
            p.l[i] = f(s, 0.0).max(0.0);
            p.r[i] = f(s, 0.37).max(0.0);
            p.max = p.max.max(p.l[i]).max(p.r[i]);
        }
        p
    }
    #[inline]
    pub fn at(&self, s: f32, right: bool) -> f32 {
        let x = s * 64.0;
        let i = (x as usize).min(63);
        let f = x - i as f32;
        let t = if right { &self.r } else { &self.l };
        t[i] + (t[i + 1] - t[i]) * f
    }
}

fn arch(s: f32, skew: f32, sharp: f32) -> f32 {
    (PI * s.powf(skew)).sin().max(0.0).powf(sharp)
}
fn saw(x: f32) -> f32 {
    x - x.floor()
}
/// the thin stalk every leaf begins with
fn stalk(s: f32, w: f32, upto: f32) -> f32 {
    if s < upto {
        0.012
    } else {
        w
    }
}

/// pedunculate oak: broad towards the tip, four or five rounded lobes a side
pub fn oak() -> Profile {
    Profile::new(|s, ph| {
        let body = 0.31 * arch(s, 0.8, 0.62) * (0.5 + 0.5 * crate::noise::smooth(0.05, 0.6, s));
        let lobe = (PI * (s * 4.4 + ph)).sin().abs().powf(0.55);
        stalk(s, body * (0.56 + 0.5 * lobe), 0.07)
    })
}
/// small-leaved lime: round heart with a drawn-out tip and fine teeth
pub fn linden() -> Profile {
    Profile::new(|s, ph| {
        let w = if s < 0.3 { 0.43 * (1.0 - ((0.3 - s) / 0.31).powi(2)).max(0.0).sqrt() } else { 0.43 * (1.0 - ((s - 0.3) / 0.7).powf(1.55)).max(0.0) };
        let tip = if s > 0.84 { 0.03 * (1.0 - s) / 0.16 } else { 0.0 };
        stalk(s, w.max(tip) * (0.95 + 0.07 * saw(s * 15.0 + ph)), 0.05)
    })
}
/// silver birch: a rounded triangle with a long point and double teeth
pub fn birch() -> Profile {
    Profile::new(|s, ph| {
        let w = if s < 0.34 { 0.37 * ((s - 0.08) / 0.26).max(0.0).powf(0.42) } else { 0.37 * (1.0 - (s - 0.34) / 0.66).max(0.0).powf(1.12) };
        stalk(s, w * (0.89 + 0.14 * saw(s * 9.0 + ph) + 0.06 * saw(s * 23.0 + ph)), 0.12)
    })
}
pub fn apple() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.31 * arch(s, 0.92, 0.72) * (0.96 + 0.07 * saw(s * 17.0 + ph)), 0.09))
}
/// hazel: round, broad shouldered, coarsely toothed
pub fn hazel() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.37 * arch(s, 0.72, 0.52) * (0.9 + 0.17 * saw(s * 10.0 + ph)), 0.07))
}
pub fn willow() -> Profile {
    Profile::new(|s, _| stalk(s, 0.085 * arch(s, 0.82, 0.8), 0.04))
}
/// a plain pointed blade, broad (plantain, dock)
pub fn lance() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.21 * arch(s, 0.9, 0.78) * (0.97 + 0.05 * saw(s * 5.0 + ph)), 0.08))
}
/// clover leaflet: widest near a notched end
pub fn clover() -> Profile {
    Profile::new(|s, _| {
        let w = if s < 0.68 { 0.43 * (s / 0.68).powf(0.85) } else { 0.43 * (1.0 - ((s - 0.68) / 0.33).powi(2)).max(0.0).sqrt() };
        if s > 0.95 {
            w * 0.6
        } else {
            w
        }
    })
}
pub fn nettle() -> Profile {
    Profile::new(|s, ph| {
        let body = if s < 0.22 { 0.3 * ((s) / 0.22).powf(0.4) } else { 0.3 * (1.0 - (s - 0.22) / 0.78).max(0.0).powf(0.95) };
        body * (0.78 + 0.36 * saw(s * 11.0 + ph))
    })
}
pub fn dandelion() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.17 * arch(s, 1.25, 0.75) * (0.34 + 0.9 * saw(s * 5.0 + ph)), 0.05))
}
pub fn fern_pinna() -> Profile {
    Profile::new(|s, ph| {
        let lobe = (PI * (s * 8.0 + ph)).sin().abs().powf(0.4);
        0.2 * (1.0 - s).max(0.0).powf(0.6) * (0.55 + 0.5 * lobe) * (s * 14.0).min(1.0)
    })
}
pub fn cabbage() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.47 * arch(s, 0.72, 0.42) * (0.94 + 0.08 * ((s * 21.0 + ph * 9.0).sin())), 0.1))
}
/// a ray floret: narrow, blunt
pub fn ray() -> Profile {
    Profile::new(|s, _| 0.145 * (1.0 - (2.0 * s - 1.05).abs().powf(2.6)).max(0.0).powf(0.6) * (0.4 + 0.6 * (s * 3.0).min(1.0)))
}
/// a broad fan petal (poppy, buttercup)
pub fn fan() -> Profile {
    Profile::new(|s, ph| {
        let w = if s < 0.7 { 0.55 * (s / 0.7).powf(0.62) } else { 0.55 * (1.0 - ((s - 0.7) / 0.3).powi(2)).max(0.0).sqrt() };
        w * (0.95 + 0.07 * (s * 17.0 + ph * 11.0).sin())
    })
}
/// a seed, a grain, a spikelet
pub fn seed() -> Profile {
    Profile::new(|s, _| 0.22 * arch(s, 0.85, 0.7))
}
/// a dead leaf, oval and curled
pub fn oval() -> Profile {
    Profile::new(|s, ph| stalk(s, 0.3 * arch(s, 0.9, 0.7) * (0.93 + 0.1 * (s * 13.0 + ph * 5.0).sin()), 0.09))
}
