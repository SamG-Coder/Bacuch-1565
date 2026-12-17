//! Surfaces with no photograph: log ends, forged iron and a few plain stuffs.

use crate::canvas::{mix, mul, rgb, Finish, HeightMap, Mat, C};
use crate::noise::{fbm, hf, sat, smooth, Cells, Rng, PI, TAU};

/// the sawn and weathered end of a log; the pith sits in the middle of the tile
/// (builders map a log's end so that one metre of wood is one metre of uv)
pub fn endgrain(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(1101);
    let r = &mut rng;
    let n = m.n;
    let inv = 1.0 / n as f32;
    let warp = fbm(n, 4, 4, 4, 0.55, 1102);
    let ringn = fbm(n, 9, 9, 3, 0.6, 1103);
    let grain = fbm(n, 140, 140, 2, 0.7, 1104);
    let stain = fbm(n, 5, 5, 4, 0.6, 1105);
    let mm = m.tile_mm() * inv;
    for y in 0..n {
        for x in 0..n {
            let i = y * n + x;
            let dx = (x as f32 + 0.5) * mm - 250.0;
            let dy = (y as f32 + 0.5) * mm - 250.0;
            let d = (dx * dx + dy * dy).sqrt();
            let ang = dy.atan2(dx);
            let rr = d + (warp[i] - 0.5) * 34.0 + (ang * 2.0 + 1.3).sin() * 3.0;
            /* rings crowd and open as good and bad summers came */
            let year = rr / 7.2 + (ringn[i] - 0.5) * 1.6 + ((rr * 0.045).sin()) * 0.6;
            let f = year - year.floor();
            let late = smooth(0.52, 0.9, f) * (1.0 - smooth(0.9, 1.0, f));
            let heart = 1.0 - smooth(70.0, 105.0, rr);
            let mut c = mix(rgb(0x8c7458), rgb(0x6a4f38), heart * 0.7);
            c = mix(c, rgb(0x433020), late * 0.72);
            /* rays from the pith */
            let ray = (ang * 120.0 + (warp[i] - 0.5) * 30.0).sin();
            c = mul(c, 1.0 + 0.1 * smooth(0.82, 1.0, ray) * smooth(25.0, 80.0, rr));
            c = mul(c, 1.0 + (grain[i] - 0.5) * 0.55);
            /* weathering greys the outer wood and blotches the face */
            let grey = sat(0.34 + smooth(0.4, 0.66, stain[i]) * 0.6 + smooth(95.0, 170.0, rr) * 0.3);
            c = mix(c, mix(rgb(0x847b6d), rgb(0x554d43), grain[i]), grey * 0.75);
            c = mul(c, 1.0 - 0.3 * smooth(125.0, 185.0, rr));
            if d < 5.0 {
                c = mix(c, rgb(0x2e1e10), 0.8);
            }
            m.c[i] = c;
            m.h[i] = late * 1.1 + (grain[i] - 0.5) * 1.2;
            m.r[i] = 0.9;
        }
    }
    /* checks: wedges that open from the pith as the wood dried */
    for k in 0..7 {
        let a = r.f() * TAU;
        let big = k < 3;
        let reach = if big { r.range(150.0, 230.0) } else { r.range(55.0, 130.0) };
        let start = if big { r.range(0.0, 14.0) } else { r.range(18.0, 70.0) };
        let mut pts = Vec::new();
        let mut widths = Vec::new();
        let steps = 7;
        for s in 0..=steps {
            let t = s as f32 / steps as f32;
            let rad = start + (reach - start) * t;
            let wob = a + r.sym(0.045);
            pts.push([250.0 + wob.cos() * rad, 250.0 + wob.sin() * rad]);
            widths.push(if big { 0.8 + 6.0 * t } else { 0.6 + 2.4 * (PI * t).sin() });
        }
        m.groove(&pts, &widths, if big { 7.0 } else { 4.0 }, rgb(0x1a1109), 0.85);
    }
    /* the strokes of the axe or saw that cut it */
    let tilt = r.f() * PI;
    for k in 0..26 {
        let off = -210.0 + k as f32 * 16.0 + r.sym(5.0);
        let (cs, sn) = (tilt.cos(), tilt.sin());
        let a = [250.0 - sn * off - cs * 240.0, 250.0 + cs * off - sn * 240.0];
        let b = [250.0 - sn * off + cs * 240.0, 250.0 + cs * off + sn * 240.0];
        m.groove(&[a, b], &[1.6, 1.6], 0.7, rgb(0x6a5236), 0.12);
    }
    m.cavity(3.0, 3.0, 0.25, 0.08);
    Finish { height: HeightMap { mid: 0.6, span: 16.0, reference: None }, relief: 0.8, soften: true, ground: false }
}

/// hammered, blackened iron going to rust in the dimples
pub fn iron(m: &mut Mat) -> Finish {
    let n = m.n;
    let inv = 1.0 / n as f32;
    let dimples = Cells::new(26, 26, 0.95, 1201);
    let rust = fbm(n, 6, 6, 5, 0.65, 1202);
    let grain = fbm(n, 150, 150, 2, 0.7, 1203);
    let cloud = fbm(n, 4, 4, 4, 0.6, 1204);
    for y in 0..n {
        for x in 0..n {
            let i = y * n + x;
            let h = dimples.at(x as f32 * inv + (cloud[i] - 0.5) * 0.02, y as f32 * inv);
            let bowl = sat(h.f1 * 1.5);
            let own = hf(h.id as i32, 1, 1210);
            let mut c: C = mix(rgb(0x35322f), rgb(0x45423e), smooth(0.35, 0.68, cloud[i] * 0.75 + own * 0.25));
            c = mul(c, 1.0 + (grain[i] - 0.5) * 0.6);
            let ru = smooth(0.6, 0.76, rust[i] + (grain[i] - 0.5) * 0.3 - (bowl - 0.5) * 0.08);
            c = mix(c, mix(rgb(0x3e261a), rgb(0x61402a), grain[i]), ru * 0.7);
            m.c[i] = c;
            m.h[i] = bowl * 2.4 + (grain[i] - 0.5) * 0.5 + ru * 0.5;
            m.r[i] = 0.46 + ru * 0.38 + (grain[i] - 0.5) * 0.14;
        }
    }
    Finish { height: HeightMap { mid: 0.62, span: 14.0, reference: None }, relief: 0.7, soften: true, ground: false }
}

/// plain stuffs: a weave, a hide, a lump of coal, a pot. kind: 0 wicker, 1 cloth, 2 leather,
/// 3 coal, 4 clay
pub fn stuff(m: &mut Mat, kind: u32) -> Finish {
    let n = m.n;
    let inv = 1.0 / n as f32;
    let cloud = fbm(n, 5, 5, 4, 0.6, 1301 + kind);
    let grain = fbm(n, 120, 120, 2, 0.7, 1311 + kind);
    let cells = match kind {
        2 => Some(Cells::new(90, 90, 0.95, 1320)),
        3 => Some(Cells::new(11, 11, 0.95, 1321)),
        _ => None,
    };
    for y in 0..n {
        let v = y as f32 * inv;
        for x in 0..n {
            let u = x as f32 * inv;
            let i = y * n + x;
            let (base, h, rough): (C, f32, f32) = match kind {
                0 => {
                    /* round withies passing over and under upright stakes */
                    let row = (v * 36.0).floor();
                    let t = v * 36.0 - row;
                    let rod = (t * PI).sin().max(0.0).sqrt();
                    let weave = (u * 10.0 * PI + row * PI).cos();
                    let own = hf(row as i32, 3, 1330);
                    (mul(rgb(0x6d5a41), (0.35 + 0.8 * rod) * (0.8 + 0.4 * own) * (0.82 + 0.18 * weave)), rod * 9.0 + weave * 5.0, 0.9)
                }
                1 => {
                    let a = (u * 200.0 * PI).sin().abs();
                    let b = (v * 200.0 * PI).sin().abs();
                    let over = (((u * 200.0).floor() + (v * 200.0).floor()) as i32) & 1 == 0;
                    let t = if over { a } else { b };
                    (mul(rgb(0xa39679), 0.72 + 0.4 * t), t * 1.2, 0.95)
                }
                2 => {
                    let c = cells.as_ref().unwrap().at(u + (grain[i] - 0.5) * 0.004, v);
                    let groove = 1.0 - smooth(0.0, 0.22, c.f2 - c.f1);
                    (mul(rgb(0x573a26), 1.0 - 0.32 * groove), -groove * 0.8, 0.66 + groove * 0.2)
                }
                3 => {
                    let c = cells.as_ref().unwrap().at(u + (cloud[i] - 0.5) * 0.06, v + (grain[i] - 0.5) * 0.01);
                    let own = hf(c.id as i32, 5, 1340);
                    let edge = 1.0 - smooth(0.0, 0.12, c.f2 - c.f1);
                    (mix(mul(rgb(0x1c1a18), 0.7 + 0.7 * own), rgb(0x4a4642), edge * 0.35), (own - 0.5) * 30.0 + c.dx * 22.0 - edge * 16.0, 0.5 + edge * 0.4)
                }
                _ => {
                    let ring = (v * 90.0 * PI + (cloud[i] - 0.5) * 6.0).sin();
                    (mul(rgb(0x96654a), 1.0 + ring * 0.04), ring * 0.7, 0.88)
                }
            };
            m.c[i] = mul(base, 1.0 + (cloud[i] - 0.5) * 0.36 + (grain[i] - 0.5) * 0.3);
            m.h[i] = h + (grain[i] - 0.5) * 0.8;
            m.r[i] = rough;
        }
    }
    Finish { height: HeightMap { mid: 0.62, span: 40.0, reference: None }, relief: 0.6, soften: true, ground: false }
}
