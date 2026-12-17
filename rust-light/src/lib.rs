//! Light kernel for the Bohemia scene (owned by the coordinator, separate from the painters).
//!
//!  cloud_noise(n, out)         n^3 RGBA8, tiling: R perlin-worley, G fine worley, B coarse worley
//!  A world volume of nx*ny*nz cells that gathers how much sky each point sees and the sunlight
//!  bounced onto it:
//!    vol_new(nx, ny, nz, cell, ox, oy, oz)
//!    vol_ground(heights_ptr, w, d, rgb)       solid below the land (heights on the cell grid)
//!    vol_mesh(verts, nverts, idx, nidx, inst, ninst, albedo_ptr)  splat triangles
//!    vol_bake(sun_xyz.., sun_rgb.., sky_rgb.., rays) -> pointer to nx*ny*nz RGBA8
//!       rgb: bounced light / 4 (sqrt encoded), a: sky visibility

use std::f32::consts::PI;

#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    let mut v: Vec<u64> = vec![0u64; (bytes + 7) / 8];
    let p = v.as_mut_ptr() as *mut u8;
    std::mem::forget(v);
    p
}

fn hash3(x: i32, y: i32, z: i32, s: u32) -> u32 {
    let mut h = (x as u32).wrapping_mul(0x8da6b343) ^ (y as u32).wrapping_mul(0xd8163841) ^ (z as u32).wrapping_mul(0xcb1ab31f) ^ s.wrapping_mul(0x165667b1);
    h = (h ^ (h >> 15)).wrapping_mul(0x2c1b3c6d);
    h = (h ^ (h >> 12)).wrapping_mul(0x297a2d39);
    h ^ (h >> 15)
}
fn unit(h: u32) -> f32 {
    (h & 0xffffff) as f32 / 16777215.0
}
fn perlin(x: f32, y: f32, z: f32, p: i32, s: u32) -> f32 {
    let (xi, yi, zi) = (x.floor(), y.floor(), z.floor());
    let (fx, fy, fz) = (x - xi, y - yi, z - zi);
    let (i, j, k) = (xi as i32, yi as i32, zi as i32);
    let grad = |dx: i32, dy: i32, dz: i32| {
        let h = hash3((i + dx).rem_euclid(p), (j + dy).rem_euclid(p), (k + dz).rem_euclid(p), s);
        let (gx, gy, gz) = (fx - dx as f32, fy - dy as f32, fz - dz as f32);
        match h % 12 {
            0 => gx + gy, 1 => -gx + gy, 2 => gx - gy, 3 => -gx - gy,
            4 => gx + gz, 5 => -gx + gz, 6 => gx - gz, 7 => -gx - gz,
            8 => gy + gz, 9 => -gy + gz, 10 => gy - gz, _ => -gy - gz,
        }
    };
    let fade = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    let (u, v, w) = (fade(fx), fade(fy), fade(fz));
    let l = |a: f32, b: f32, t: f32| a + (b - a) * t;
    l(l(l(grad(0, 0, 0), grad(1, 0, 0), u), l(grad(0, 1, 0), grad(1, 1, 0), u), v),
      l(l(grad(0, 0, 1), grad(1, 0, 1), u), l(grad(0, 1, 1), grad(1, 1, 1), u), v), w)
}
/// inverted worley: 1 at feature points, 0 far from them
fn worley(x: f32, y: f32, z: f32, p: i32, s: u32) -> f32 {
    let (i, j, k) = (x.floor() as i32, y.floor() as i32, z.floor() as i32);
    let mut best = 9.0f32;
    for dz in -1..=1 {
        for dy in -1..=1 {
            for dx in -1..=1 {
                let (cx, cy, cz) = (i + dx, j + dy, k + dz);
                let h = hash3(cx.rem_euclid(p), cy.rem_euclid(p), cz.rem_euclid(p), s);
                let px = cx as f32 + unit(h);
                let py = cy as f32 + unit(h.wrapping_mul(0x9e3779b1));
                let pz = cz as f32 + unit(h.wrapping_mul(0x85ebca6b) ^ 0x5bd1e995);
                let d = (px - x) * (px - x) + (py - y) * (py - y) + (pz - z) * (pz - z);
                if d < best {
                    best = d;
                }
            }
        }
    }
    (1.0 - best.sqrt()).max(0.0)
}

#[no_mangle]
pub unsafe extern "C" fn cloud_noise(n: u32, out: *mut u8) {
    let n = n as usize;
    let o = std::slice::from_raw_parts_mut(out, n * n * n * 4);
    for z in 0..n {
        for y in 0..n {
            for x in 0..n {
                let (u, v, w) = (x as f32 / n as f32, y as f32 / n as f32, z as f32 / n as f32);
                let wf = |f: i32, s: u32| worley(u * f as f32, v * f as f32, w * f as f32, f, s);
                let mut pf = 0.0;
                let (mut amp, mut f) = (0.55, 4);
                for oct in 0..4 {
                    pf += amp * perlin(u * f as f32, v * f as f32, w * f as f32, f, 7 + oct);
                    amp *= 0.5;
                    f *= 2;
                }
                let pn = (pf * 0.9 + 0.5).clamp(0.0, 1.0);
                let coarse = wf(4, 1) * 0.625 + wf(8, 2) * 0.25 + wf(16, 3) * 0.125;
                // perlin carved into billows
                let pw = ((pn - (coarse - 1.0)) / (1.0 - (coarse - 1.0))).clamp(0.0, 1.0);
                let fine = wf(10, 4) * 0.625 + wf(20, 5) * 0.25 + wf(32, 6) * 0.125;
                let i = (z * n * n + y * n + x) * 4;
                o[i] = (pw * 255.0) as u8;
                o[i + 1] = (fine * 255.0) as u8;
                o[i + 2] = (coarse * 255.0) as u8;
                o[i + 3] = 255;
            }
        }
    }
}

/* ---------------------------------------------------------------- the light volume */
struct Volume {
    nx: usize, ny: usize, nz: usize, cell: f32, o: [f32; 3],
    /// per cell: opacity 0..1, and the albedo and mean normal of what is in it
    dens: Vec<f32>,
    albedo: Vec<[f32; 3]>,
    normal: Vec<[f32; 3]>,
    weight: Vec<f32>,
    out: Vec<u8>,
}
static mut VOL: Option<Volume> = None;

#[no_mangle]
pub extern "C" fn vol_new(nx: u32, ny: u32, nz: u32, cell: f32, ox: f32, oy: f32, oz: f32) {
    let (nx, ny, nz) = (nx as usize, ny as usize, nz as usize);
    let n = nx * ny * nz;
    unsafe {
        VOL = Some(Volume { nx, ny, nz, cell, o: [ox, oy, oz], dens: vec![0.0; n], albedo: vec![[0.0; 3]; n], normal: vec![[0.0; 3]; n], weight: vec![0.0; n], out: vec![0; n * 4] });
    }
}
impl Volume {
    fn index(&self, p: [f32; 3]) -> Option<usize> {
        let x = ((p[0] - self.o[0]) / self.cell).floor();
        let y = ((p[1] - self.o[1]) / self.cell).floor();
        let z = ((p[2] - self.o[2]) / self.cell).floor();
        if x < 0.0 || y < 0.0 || z < 0.0 || x >= self.nx as f32 || y >= self.ny as f32 || z >= self.nz as f32 {
            return None;
        }
        Some((z as usize * self.ny + y as usize) * self.nx + x as usize)
    }
    fn add(&mut self, p: [f32; 3], amount: f32, albedo: [f32; 3], n: [f32; 3]) {
        if let Some(i) = self.index(p) {
            self.dens[i] = (self.dens[i] + amount * (1.0 - self.dens[i])).min(1.0);
            let w = amount;
            for c in 0..3 {
                self.albedo[i][c] += albedo[c] * w;
                self.normal[i][c] += n[c] * w;
            }
            self.weight[i] += w;
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn vol_ground(heights: *const f32, r: f32, g: f32, b: f32) {
    let v = VOL.as_mut().unwrap();
    let h = std::slice::from_raw_parts(heights, v.nx * v.nz);
    for z in 0..v.nz {
        for x in 0..v.nx {
            let top = h[z * v.nx + x];
            for y in 0..v.ny {
                let centre = v.o[1] + (y as f32 + 0.5) * v.cell;
                if centre < top - v.cell * 0.15 && centre > top - 2.4 {
                    let i = (z * v.ny + y) * v.nx + x;
                    v.dens[i] = 1.0;
                    v.albedo[i] = [r, g, b];
                    v.normal[i] = [0.0, 1.0, 0.0];
                    v.weight[i] = 1.0;
                }
            }
        }
    }
}

/// verts: the scene's 32-byte vertices. inst: ninst * 20 floats (column-major mat4 + tint), or
/// ninst = 0 for a single copy. layer_albedo: 64 linear rgb triples (materials), then 32 for cards.
#[no_mangle]
pub unsafe extern "C" fn vol_mesh(verts: *const u8, nverts: u32, idx: *const u32, nidx: u32, inst: *const f32, ninst: u32, layer_albedo: *const f32) {
    let v = VOL.as_mut().unwrap();
    let vb = std::slice::from_raw_parts(verts, nverts as usize * 32);
    let ib = std::slice::from_raw_parts(idx, nidx as usize);
    let pal = std::slice::from_raw_parts(layer_albedo, 96 * 3);
    let copies = if ninst == 0 { 1 } else { ninst as usize };
    let ins = if ninst == 0 { &[][..] } else { std::slice::from_raw_parts(inst, ninst as usize * 20) };
    let f = |o: usize| f32::from_le_bytes([vb[o], vb[o + 1], vb[o + 2], vb[o + 3]]);
    let lo = v.o;
    let hi = [lo[0] + v.nx as f32 * v.cell, lo[1] + v.ny as f32 * v.cell, lo[2] + v.nz as f32 * v.cell];
    for c in 0..copies {
        let m = if ninst == 0 { None } else { Some(&ins[c * 20..c * 20 + 16]) };
        if let Some(m) = m {
            // an instance far outside the volume adds nothing
            if m[12] < lo[0] - 14.0 || m[12] > hi[0] + 14.0 || m[14] < lo[2] - 14.0 || m[14] > hi[2] + 14.0 {
                continue;
            }
        }
        for t in 0..(nidx as usize / 3) {
            let mut p = [[0f32; 3]; 3];
            for k in 0..3 {
                let a = ib[t * 3 + k] as usize * 32;
                let q = [f(a), f(a + 4), f(a + 8)];
                p[k] = match m {
                    Some(m) => [m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12], m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13], m[2] * q[0] + m[6] * q[1] + m[10] * q[2] + m[14]],
                    None => q,
                };
            }
            let min = [p[0][0].min(p[1][0]).min(p[2][0]), p[0][1].min(p[1][1]).min(p[2][1]), p[0][2].min(p[1][2]).min(p[2][2])];
            let max = [p[0][0].max(p[1][0]).max(p[2][0]), p[0][1].max(p[1][1]).max(p[2][1]), p[0][2].max(p[1][2]).max(p[2][2])];
            if max[0] < lo[0] || min[0] > hi[0] || max[1] < lo[1] || min[1] > hi[1] || max[2] < lo[2] || min[2] > hi[2] {
                continue;
            }
            let e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
            let e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
            let cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            let area2 = (cr[0] * cr[0] + cr[1] * cr[1] + cr[2] * cr[2]).sqrt();
            if area2 < 1e-7 {
                continue;
            }
            let n = [cr[0] / area2, cr[1] / area2, cr[2] / area2];
            let a = ib[t * 3] as usize * 32;
            let (layer, flags) = (vb[a + 28] as usize, vb[a + 30]);
            let foliage = flags & 1 != 0;
            let li = if flags & 16 != 0 { 95 } else if foliage { 64 + layer.min(30) } else { layer.min(63) };
            let alb = [pal[li * 3], pal[li * 3 + 1], pal[li * 3 + 2]];
            let longest = (0..3).map(|k| { let (a, b) = (p[k], p[(k + 1) % 3]); ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() }).fold(0.0f32, f32::max);
            let steps = ((longest / (v.cell * 0.6)).ceil() as usize).clamp(1, 24);
            let samples = steps * (steps + 1) / 2;
            // how much of a cell's face each sample covers; leaf cards are mostly holes
            let cover = (area2 * 0.5 / samples as f32 / (v.cell * v.cell)).min(1.0) * if foliage { 0.28 } else { 1.0 };
            for i in 0..steps {
                for j in 0..(steps - i) {
                    let (b1, b2) = ((i as f32 + 0.333) / steps as f32, (j as f32 + 0.333) / steps as f32);
                    let q = [p[0][0] + e1[0] * b1 + e2[0] * b2, p[0][1] + e1[1] * b1 + e2[1] * b2, p[0][2] + e1[2] * b1 + e2[2] * b2];
                    let amount = if foliage { cover } else { (cover * 2.2).min(1.0) };
                    v.add(q, amount, alb, n);
                }
            }
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn vol_bake(sx: f32, sy: f32, sz: f32, cr: f32, cg: f32, cb: f32, kr: f32, kg: f32, kb: f32, rays: u32) -> *const u8 {
    let v = VOL.as_mut().unwrap();
    let (nx, ny, nz) = (v.nx, v.ny, v.nz);
    let n = nx * ny * nz;
    let sun = [sx, sy, sz];
    let at = |x: usize, y: usize, z: usize| (z * ny + y) * nx + x;
    // which cells matter: those within two cells of anything
    let mut near = vec![false; n];
    for z in 0..nz { for y in 0..ny { for x in 0..nx {
        if v.dens[at(x, y, z)] > 0.04 {
            for dz in z.saturating_sub(2)..(z + 3).min(nz) { for dy in y.saturating_sub(2)..(y + 3).min(ny) { for dx in x.saturating_sub(2)..(x + 3).min(nx) {
                near[at(dx, dy, dz)] = true;
            } } }
        }
    } } }
    // march one ray in cell units; returns what gets through and the first thick cell met
    let march = |dens: &Vec<f32>, from: [f32; 3], d: [f32; 3], reach: usize| -> (f32, Option<usize>) {
        let mut through = 1.0f32;
        let mut hit = None;
        let mut p = [from[0] + d[0] * 1.35, from[1] + d[1] * 1.35, from[2] + d[2] * 1.35];
        let mut step = 0.9f32;
        let mut travelled = 1.35f32;
        for _ in 0..reach {
            if p[1] >= ny as f32 { break; }
            if p[0] < 0.0 || p[1] < 0.0 || p[2] < 0.0 || p[0] >= nx as f32 || p[2] >= nz as f32 { break; }
            let i = (p[2] as usize * ny + p[1] as usize) * nx + p[0] as usize;
            let a = dens[i];
            if a > 0.02 {
                let t = (1.0 - a * (step / 0.9).min(1.0)).max(0.0);
                if hit.is_none() && through * (1.0 - t) > 0.12 { hit = Some(i); }
                through *= t;
                if through < 0.04 { through = 0.0; break; }
            }
            for c in 0..3 { p[c] += d[c] * step; }
            travelled += step;
            if travelled > 8.0 { step = 1.5; }
        }
        (through, hit)
    };
    // sunlight leaving each filled cell
    let mut leaving = vec![[0f32; 3]; n];
    for z in 0..nz { for y in 0..ny { for x in 0..nx {
        let i = at(x, y, z);
        if v.dens[i] <= 0.08 || v.weight[i] <= 0.0 { continue; }
        // buried cells are never seen
        if x > 0 && x + 1 < nx && y > 0 && y + 1 < ny && z > 0 && z + 1 < nz
            && v.dens[i - 1] > 0.95 && v.dens[i + 1] > 0.95 && v.dens[i - nx] > 0.95 && v.dens[i + nx] > 0.95 && v.dens[i + nx * ny] > 0.95 && v.dens[i - nx * ny] > 0.95 { continue; }
        let w = v.weight[i];
        let nm = [v.normal[i][0] / w, v.normal[i][1] / w, v.normal[i][2] / w];
        let len = (nm[0] * nm[0] + nm[1] * nm[1] + nm[2] * nm[2]).sqrt();
        let facing = if len > 0.2 { ((nm[0] * sun[0] + nm[1] * sun[1] + nm[2] * sun[2]) / len).abs() } else { 0.45 };
        let (lit, _) = march(&v.dens, [x as f32 + 0.5, y as f32 + 0.5, z as f32 + 0.5], sun, 70);
        let e = lit * facing / PI;
        leaving[i] = [v.albedo[i][0] / w * (cr * e + kr * 0.22), v.albedo[i][1] / w * (cg * e + kg * 0.22), v.albedo[i][2] / w * (cb * e + kb * 0.22)];
    } } }
    // rays spread evenly over the whole sphere
    let count = rays as usize;
    let dirs: Vec<[f32; 3]> = (0..count).map(|k| {
        let y = 1.0 - 2.0 * (k as f32 + 0.5) / count as f32;
        let r = (1.0 - y * y).sqrt();
        let a = k as f32 * 2.399963;
        [a.cos() * r, y, a.sin() * r]
    }).collect();
    let mut raw = vec![[0f32; 4]; n];
    for z in 0..nz { for y in 0..ny { for x in 0..nx {
        let i = at(x, y, z);
        if !near[i] { raw[i] = [0.0, 0.0, 0.0, 1.0]; continue; }
        if v.dens[i] > 0.97 { raw[i] = [0.0, 0.0, 0.0, -1.0]; continue; }
        let from = [x as f32 + 0.5, y as f32 + 0.5, z as f32 + 0.5];
        let (mut sky, mut up, mut bounce, mut weight) = (0.0f32, 0.0f32, [0f32; 3], 0.0f32);
        for d in &dirs {
            let (through, hit) = march(&v.dens, from, *d, 26);
            if d[1] > -0.05 {
                let w = 0.35 + d[1].max(0.0);
                sky += through * w;
                up += w;
            }
            if let Some(h) = hit {
                let k = 1.0 - through;
                for c in 0..3 { bounce[c] += leaving[h][c] * k; }
            }
            weight += 1.0;
        }
        raw[i] = [bounce[0] / weight * 2.0, bounce[1] / weight * 2.0, bounce[2] / weight * 2.0, sky / up.max(1e-4)];
    } } }
    // cells inside solids borrow from their open neighbours, so surfaces sample no black
    for _ in 0..2 {
        let copy = raw.clone();
        for z in 0..nz { for y in 0..ny { for x in 0..nx {
            let i = at(x, y, z);
            if copy[i][3] >= 0.0 { continue; }
            let (mut s, mut k) = ([0f32; 4], 0.0);
            let mut take = |j: usize| { if copy[j][3] >= 0.0 { for c in 0..4 { s[c] += copy[j][c]; } k += 1.0; } };
            if x > 0 { take(i - 1); } if x + 1 < nx { take(i + 1); }
            if y > 0 { take(i - nx); } if y + 1 < ny { take(i + nx); }
            if z > 0 { take(i - nx * ny); } if z + 1 < nz { take(i + nx * ny); }
            if k > 0.0 { raw[i] = [s[0] / k, s[1] / k, s[2] / k, s[3] / k]; }
        } } }
    }
    for i in 0..n {
        let r = raw[i];
        for c in 0..3 { v.out[i * 4 + c] = ((r[c] / 4.0).clamp(0.0, 1.0).sqrt() * 255.0) as u8; }
        v.out[i * 4 + 3] = (r[3].clamp(0.0, 1.0) * 255.0) as u8;
    }
    v.out.as_ptr()
}
