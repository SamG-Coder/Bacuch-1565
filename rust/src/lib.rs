//! Skalitz texture kernel: every surface in the scene is painted here, in code.
//!
//! ABI (plain C, no dependencies):
//!   alloc(bytes) -> ptr
//!   paint_material(id, size, tone_rgb(0xRRGGBB), albedo_ptr, surface_ptr, rough_x1000)
//!       size: a power of two. albedo: size*size RGBA8 (sRGB; A = 255)
//!       surface: size*size RGBA8: normal.x, normal.y (128 = flat), roughness, height.
//!       Ground materials (0..=6 and hay) store true roughness; all others store
//!       0.9 + (roughness - table roughness) / 0.8, which the standard shader undoes.
//!   paint_foliage(cell, size, albedo_ptr)   RGBA8, A = cut-out coverage, row 0 is the stem end;
//!       cell + 100: only the flower heads and their stems, to lay over photographed foliage
//!   foliage_mips(src_ptr, size, dst_ptr)    all smaller levels, one after another, each with
//!                                           the same share of texels passing the cut-out test

mod canvas;
mod card;
mod bark;
mod foliage;
mod ground;
mod misc;
mod noise;
mod shapes;

#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    let mut v: Vec<u8> = Vec::with_capacity(bytes);
    v.resize(bytes, 0);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

#[no_mangle]
pub unsafe extern "C" fn paint_material(id: u32, size: u32, tone: u32, albedo: *mut u8, surface: *mut u8, rough: u32) {
    let n = size as usize;
    let a = std::slice::from_raw_parts_mut(albedo, n * n * 4);
    let s = std::slice::from_raw_parts_mut(surface, n * n * 4);
    /* the table's order (03-materials.js) and each tile's size in metres. Most of these are
       only used when assets/pack.js has no photograph for them. */
    let (metres, paint): (f32, fn(&mut canvas::Mat) -> canvas::Finish) = match id {
        0 => (3.0, ground::grass),
        1 => (3.0, ground::dirt),
        2 => (3.2, ground::mud),
        3 => (2.0, ground::pebbles),
        4 => (3.0, ground::forest_floor),
        5 => (3.0, ground::soil),
        6 | 15 | 16 => (4.5, ground::rock),
        7..=10 => (1.4, bark::oak),
        11 => (0.5, misc::endgrain),
        12..=14 => (2.4, |m| misc::stuff(m, 4)),
        17 => (1.0, |m| misc::stuff(m, 4)),
        18 | 20 | 25 => (1.6, ground::hay),
        19 => (1.4, bark::oak),
        21 => (1.0, misc::iron),
        22 => (1.0, |m| misc::stuff(m, 0)),
        23 => (1.2, |m| misc::stuff(m, 1)),
        24 => (1.0, |m| misc::stuff(m, 2)),
        26 => (0.8, |m| misc::stuff(m, 3)),
        27 => (1.4, bark::oak),
        28 => (1.4, bark::birch),
        _ => (1.4, bark::spruce),
    };
    let mut m = canvas::Mat::new(n, metres, [0.2, 0.2, 0.2], 0.0, 0.9);
    let finish = paint(&mut m);
    m.finish(tone, rough as f32 / 1000.0, &finish, a, s);
}

#[no_mangle]
pub unsafe extern "C" fn paint_foliage(cell: u32, size: u32, albedo: *mut u8) {
    let n = size as usize;
    let px = std::slice::from_raw_parts_mut(albedo, n * n * 4);
    let mut c = card::Card::new(n);
    c.bare = cell >= 100;
    foliage::paint(cell % 100, &mut c);
    c.write(px);
}

/// Box-filter the card down level by level (colour weighted by coverage, from the untouched
/// averages), then stretch each level's alpha so the same share of texels survives the test.
#[no_mangle]
pub unsafe extern "C" fn foliage_mips(src: *const u8, size: u32, dst: *mut u8) -> u32 {
    let n = size as usize;
    let s = std::slice::from_raw_parts(src, n * n * 4);
    let mut solid = 0usize;
    for i in 0..n * n {
        if s[i * 4 + 3] > 127 {
            solid += 1;
        }
    }
    let target = solid as f32 / (n * n) as f32;
    let mut prev: Vec<[f32; 4]> = (0..n * n).map(|i| [s[i * 4] as f32, s[i * 4 + 1] as f32, s[i * 4 + 2] as f32, s[i * 4 + 3] as f32]).collect();
    let mut side = n;
    let mut written = 0usize;
    let mut last_k = 1.0f32;
    while side > 1 {
        let m = side / 2;
        let mut next = vec![[0f32; 4]; m * m];
        for y in 0..m {
            for x in 0..m {
                let mut sum = [0f32; 3];
                let mut weight = 0f32;
                let mut alpha = 0f32;
                for (dx, dy) in [(0usize, 0usize), (1, 0), (0, 1), (1, 1)] {
                    let p = prev[(y * 2 + dy) * side + x * 2 + dx];
                    let w = p[3] + 0.6;
                    for c in 0..3 {
                        sum[c] += p[c] * w;
                    }
                    weight += w;
                    alpha += p[3];
                }
                next[y * m + x] = [sum[0] / weight, sum[1] / weight, sum[2] / weight, alpha * 0.25];
            }
        }
        let mut k = last_k;
        if m >= 8 {
            let mut hist = [0usize; 256];
            for p in &next {
                hist[(p[3] + 0.5).min(255.0) as usize] += 1;
            }
            let want = (target * (m * m) as f32 + 0.5) as usize;
            let mut seen = 0;
            let mut cut = 255usize;
            while cut > 1 {
                seen += hist[cut];
                if seen >= want {
                    break;
                }
                cut -= 1;
            }
            k = (127.5 / cut as f32).max(0.7).min(3.2);
            last_k = k;
        }
        let out = std::slice::from_raw_parts_mut(dst.add(written), m * m * 4);
        for i in 0..m * m {
            for c in 0..3 {
                out[i * 4 + c] = (next[i][c] + 0.5).min(255.0) as u8;
            }
            out[i * 4 + 3] = (next[i][3] * k + 0.5).min(255.0) as u8;
        }
        written += m * m * 4;
        prev = next;
        side = m;
    }
    written as u32
}
