//! Three barks. The grain runs along v (up the trunk).

use crate::canvas::{mix, mul, pick, rgb, Blade, Finish, HeightMap, Mat};
use crate::noise::{fbm, hf, sat, smooth, tap, Cells, Rng, PI};

/// pedunculate oak: deep braided furrows between corky grey-brown ridges
pub fn oak(m: &mut Mat) -> Finish {
    let n = m.n;
    let inv = 1.0 / n as f32;
    let weave = fbm(n, 5, 3, 4, 0.55, 9001);
    let jag = fbm(n, 22, 12, 3, 0.6, 9002);
    let fibre = fbm(n, 120, 22, 3, 0.65, 9003);
    let grain = fbm(n, 150, 150, 2, 0.7, 9004);
    let patch = fbm(n, 4, 4, 4, 0.6, 9005);
    let moss_ = fbm(n, 7, 5, 4, 0.65, 9006);
    let ridges = Cells::new(13, 3, 0.9, 9010);
    let cross = Cells::new(14, 19, 0.95, 9011);
    for y in 0..n {
        let v = y as f32 * inv;
        for x in 0..n {
            let u = x as f32 * inv;
            let i = y * n + x;
            let du = (weave[i] - 0.5) * 0.17 + (jag[i] - 0.5) * 0.035;
            let a = ridges.at(u + du, v + (jag[i] - 0.5) * 0.06);
            let edge = a.f2 - a.f1 + (fibre[i] - 0.5) * 0.12;
            /* flat topped ridges with steep walls down into the furrow */
            let top = smooth(0.03, 0.34, edge);
            let furrow = 1.0 - smooth(0.02, 0.2, edge);
            let c = cross.at(u + du * 0.8, v + (jag[i] - 0.5) * 0.05);
            let split = (1.0 - smooth(0.015, 0.11, c.f2 - c.f1)) * smooth(0.38, 0.56, patch[i] + (grain[i] - 0.5) * 0.3) * top;
            let plate = hf(c.id as i32, 3, 9020);
            let own = hf(a.id as i32, 5, 9021);
            let mut col = mix(rgb(0x443427), rgb(0x6f6252), smooth(0.2, 0.9, top));
            col = mix(col, rgb(0x867d6c), smooth(0.48, 0.7, patch[i]) * top * 0.75);
            col = mul(col, 0.84 + 0.32 * own * 0.5 + 0.32 * plate * 0.5);
            col = mul(col, 1.0 + (fibre[i] - 0.5) * 0.7 + (grain[i] - 0.5) * 0.42);
            col = mix(col, rgb(0x1a120a), furrow * 0.82);
            col = mix(col, rgb(0x21180f), split * 0.8);
            let moss = smooth(0.6, 0.72, moss_[i] + (grain[i] - 0.5) * 0.22);
            col = mix(col, mix(rgb(0x38421a), rgb(0x6d7448), grain[i]), moss * (0.35 + 0.35 * top));
            m.c[i] = col;
            m.h[i] = top * 26.0 + (own - 0.5) * 7.0 + (plate - 0.5) * 6.0 * top + (fibre[i] - 0.5) * 9.0 + (grain[i] - 0.5) * 3.0 - split * 8.0 + moss * 1.5;
            m.r[i] = 0.95;
        }
    }
    m.cavity(14.0, 14.0, 0.34, 0.16);
    Finish { height: HeightMap { mid: 0.55, span: 46.0, reference: None }, relief: 0.66, soften: true, ground: false }
}

/// silver birch: chalky paper with dark lenticels, black scars and curling bands
pub fn birch(m: &mut Mat) -> Finish {
    let mut rng = Rng::new(910);
    let r = &mut rng;
    let n = m.n;
    let w = m.tile_mm();
    let bands = fbm(n, 3, 30, 4, 0.6, 9101);
    let cloud = fbm(n, 4, 5, 4, 0.58, 9102);
    let grain = fbm(n, 90, 190, 2, 0.65, 9103);
    let warm = fbm(n, 5, 14, 3, 0.6, 9104);
    for i in 0..n * n {
        let mut c = mix(rgb(0xcbc6b8), rgb(0x908a7c), smooth(0.44, 0.7, cloud[i]));
        c = mix(c, rgb(0x9e9484), smooth(0.56, 0.7, bands[i]) * 0.7);
        c = mix(c, rgb(0xe2ded2), smooth(0.4, 0.28, bands[i]) * 0.7);
        c = mix(c, rgb(0xb89a7c), smooth(0.6, 0.74, warm[i]) * 0.55);
        c = mul(c, 1.0 + (grain[i] - 0.5) * 0.2);
        m.c[i] = c;
        m.h[i] = (bands[i] - 0.5) * 2.6 + (grain[i] - 0.5) * 0.7 + (cloud[i] - 0.5) * 3.0;
        m.r[i] = 0.82;
    }
    let dash = |m: &mut Mat, x: f32, y: f32, len: f32, thick: f32, z: f32, col: [f32; 3], r: &mut Rng| {
        let h = m.h[m.at(m.px(x) as i32, m.px(y) as i32)];
        m.blade(&Blade { x, y, ang: r.sym(0.05), len, curve: r.sym(0.12), width: thick, tip: 0.3, z: [h + z * 0.4, h + z, h + z * 0.3], c0: mul(col, r.range(0.85, 1.2)), c1: mul(col, r.range(0.85, 1.2)), rough: 0.9, round: 0.8, rib: 0.0, side: -0.1 });
    };
    /* peeling bands: a pale lip with a shadow under it */
    for _ in 0..150 {
        let (x, y) = (r.f() * w, r.f() * w);
        let len = r.range(60.0, 360.0);
        dash(m, x, y, len, r.range(1.6, 3.2), 1.6, rgb(0xe6e2d6), r);
        dash(m, x + 3.0, y - 2.4, len * 0.9, r.range(1.0, 2.2), 0.7, rgb(0x7d7365), r);
    }
    /* lenticels */
    for _ in 0..950 {
        let (x, y) = (r.f() * w, r.f() * w);
        let big = r.chance(0.12);
        let len = if big { r.range(30.0, 90.0) } else { r.range(6.0, 30.0) };
        let col = pick(r, &[(0x3f362b, 3.0), (0x5c5143, 3.0), (0x282018, 1.5), (0x7a6e5c, 2.0)]);
        let thick = if big { r.range(3.0, 6.5) } else { r.range(1.5, 3.2) };
        dash(m, x, y, len, thick, 1.1, col, r);
    }
    /* black diamond scars where branches were: rough, cracked, with a chevron above */
    let jag = fbm(n, 26, 26, 4, 0.65, 9110);
    for _ in 0..11 {
        let (cx, cy) = (r.f() * w, r.f() * w);
        let hw = r.range(26.0, 120.0);
        let hh = hw * r.range(0.22, 0.85);
        let droop = r.range(0.35, 1.5);
        let wings = r.range(0.0, 1.0);
        let mm = 1.0 / m.ppm;
        for py in m.px(cy - hh * 2.4) as i32..=m.px(cy + hh * 2.4) as i32 {
            for px in m.px(cx - hw * 2.2) as i32..=m.px(cx + hw * 2.2) as i32 {
                let dx = (px as f32 * mm - cx) / hw;
                let dy = (py as f32 * mm - cy) / hh;
                let i = m.at(px, py);
                let j = jag[i] - 0.5;
                let d = (dx.abs().powf(1.25) + dy.abs().powf(1.1)) + j * 1.5;
                let core = 1.0 - smooth(0.82, 1.08, d);
                /* the two dark wings running down and out from the top of the scar */
                let wing_y = 0.75 - dx.abs() * droop;
                let wing = (1.0 - smooth(0.1, 0.4, (dy - wing_y).abs() + j * 1.3)) * (1.0 - smooth(1.2, 2.0, dx.abs())) * wings;
                let k = sat(core + wing * 0.8);
                if k <= 0.0 {
                    continue;
                }
                let rough = tap(&grain, n, px as f32 * 0.5, py as f32 * 1.9);
                let col = mix(rgb(0x16110c), rgb(0x4c4234), smooth(0.42, 0.72, jag[i] * 0.6 + rough * 0.4));
                m.c[i] = mix(m.c[i], col, k * 0.94);
                m.h[i] += k * ((rough - 0.5) * 9.0 + j * 7.0 - 2.0 * core);
                m.r[i] = 0.94;
            }
        }
    }
    /* old rough plates, split and dark, where the paper has gone */
    let old = fbm(n, 4, 2, 5, 0.66, 9120);
    let crack = fbm(n, 34, 7, 3, 0.65, 9121);
    for i in 0..n * n {
        let k = smooth(0.625, 0.66, old[i] + (jag[i] - 0.5) * 0.22);
        if k > 0.0 {
            let deep = smooth(0.47, 0.36, crack[i]);
            let col = mix(mix(rgb(0x6c665a), rgb(0x3d372e), smooth(0.4, 0.62, jag[i])), rgb(0x17120c), deep);
            m.c[i] = mix(m.c[i], col, k * 0.9);
            m.h[i] += k * ((crack[i] - 0.5) * 14.0 + 2.0);
            m.r[i] = 0.93;
        }
    }
    /* fine freckles */
    for _ in 0..2600 {
        let (x, y) = (r.f() * w, r.f() * w);
        let len = r.range(2.0, 7.0);
        dash(m, x, y, len, r.range(1.0, 2.0), 0.4, rgb(0x6b6052), r);
    }
    let _ = PI;
    m.cavity(5.0, 3.0, 0.22, 0.08);
    Finish { height: HeightMap { mid: 0.66, span: 28.0, reference: None }, relief: 0.8, soften: true, ground: false }
}

/// spruce: thin round scales in grey and red-brown, lifting at their lower edges
pub fn spruce(m: &mut Mat) -> Finish {
    let n = m.n;
    let inv = 1.0 / n as f32;
    let warp = fbm(n, 16, 16, 4, 0.6, 9201);
    let warp2 = fbm(n, 16, 16, 4, 0.6, 9202);
    let grain = fbm(n, 150, 120, 2, 0.7, 9203);
    let furrow_ = fbm(n, 12, 3, 4, 0.6, 9204);
    let patch = fbm(n, 5, 6, 4, 0.6, 9205);
    let scales = Cells::new(19, 24, 0.92, 9210);
    let flakes = Cells::new(43, 52, 0.95, 9211);
    for y in 0..n {
        let v = y as f32 * inv;
        for x in 0..n {
            let u = x as f32 * inv;
            let i = y * n + x;
            let du = (warp[i] - 0.5) * 0.045;
            let dv = (warp2[i] - 0.5) * 0.05;
            let a = scales.at(u + du, v + dv);
            let b = flakes.at(u + du * 1.4, v + dv * 1.2);
            let gap = 1.0 - smooth(0.02, 0.14, a.f2 - a.f1);
            let gap2 = 1.0 - smooth(0.0, 0.12, b.f2 - b.f1);
            let own = hf(a.id as i32, 7, 9220);
            let own2 = hf(b.id as i32, 9, 9221);
            /* the lower edge of a scale stands out, its top tucks under the next */
            let lift = sat(0.52 - a.dy * 0.85);
            let long = 1.0 - smooth(0.34, 0.47, furrow_[i]);
            let mut col = if own > 0.68 { rgb(0x6c5d52) } else if own > 0.34 { rgb(0x624a3a) } else { rgb(0x544033) };
            col = mix(col, rgb(0x7d7268), smooth(0.52, 0.7, patch[i]) * 0.55);
            col = mul(col, 0.86 + 0.28 * own2 + (grain[i] - 0.5) * 0.5);
            col = mul(col, 0.82 + 0.34 * lift);
            col = mix(col, rgb(0x2a1d14), sat(gap * 0.66 + gap2 * 0.2));
            col = mix(col, rgb(0x241a11), long * 0.6);
            let lichen = smooth(0.66, 0.7, patch[i] * 0.55 + warp[i] * 0.45 + (grain[i] - 0.5) * 0.3);
            col = mix(col, rgb(0x848a70), lichen * 0.7);
            m.c[i] = col;
            m.h[i] = lift * 9.0 + (own - 0.5) * 5.0 + (own2 - 0.5) * 2.0 - gap * 7.0 - gap2 * 1.8 - long * 11.0 + (grain[i] - 0.5) * 2.0;
            m.r[i] = 0.94;
        }
    }
    let _ = (mul as fn([f32; 3], f32) -> [f32; 3], PI);
    m.cavity(9.0, 7.0, 0.32, 0.14);
    Finish { height: HeightMap { mid: 0.58, span: 30.0, reference: None }, relief: 0.72, soften: true, ground: false }
}
