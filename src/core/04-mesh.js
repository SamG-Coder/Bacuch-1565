/* The mesh builder every scene module uses. Units are metres.
   Vertex (32 bytes): position f32x3 | normal snorm8x4 | uv f32x2 | color u8x4 (tint rgb, a =
   baked occlusion) | params u8x4 (material layer or atlas cell, wind 0..255, flags, rough)
   uv is in METRES for materials (the shader divides by the material's size), and 0..1 over
   the card for foliage. Triangles are counter-clockwise seen from outside. */
(() => {
  'use strict';
  const SK = window.SK;
  const V = SK.v3, M = SK.m4;
  const STRIDE = 32;

  class Builder {
    constructor() {
      this.cap = 4096; this.n = 0;
      this.buf = new ArrayBuffer(this.cap * STRIDE);
      this.f32 = new Float32Array(this.buf); this.i8 = new Int8Array(this.buf); this.u8 = new Uint8Array(this.buf);
      this.idx = [];
      this.stack = []; this.m = null;
      this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9];
      this.state = { layer: 0, flags: 0, tint: [255, 255, 255], ao: 1, wind: 0, rough: 0 };
      this.groundAO = null;
    }
    /* material(name, { tint: [r,g,b] 0..2 or '#hex', ao 0..1, wind 0..1, rough -0.5..0.5 }) */
    material(name, o) {
      const mat = SK.MAT[name];
      if (!mat) throw new Error('unknown material ' + name);
      return this._look(mat.layer, 0, o);
    }
    /* foliage cards: leaf(name, opts) selects an atlas cell; cards are translucent */
    leaf(name, o) {
      const cell = SK.LEAF[name];
      if (cell === undefined) throw new Error('unknown foliage ' + name);
      return this._look(cell, SK.F.ATLAS | SK.F.TRANSLUCENT, o);
    }
    /* flat colour with no texture: plain('#a03020', { glow: true }) */
    plain(colour, o) { return this._look(0, SK.F.PLAIN | ((o && o.glow) ? SK.F.EMISSIVE : 0), Object.assign({ tint: colour }, o)); }
    _look(layer, flags, o) {
      const q = o || {}, s = this.state;
      s.layer = layer; s.flags = flags | (q.flags || 0) | (this.dry && !flags && SK.DRY[layer] ? 64 : 0);      /* 64 on timber and clay: it has stood under a roof all its days (08) */
      let t = q.tint || [1, 1, 1];
      if (typeof t === 'string') { const n = parseInt(t.slice(1), 16); t = flags & SK.F.PLAIN ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [((n >> 16) & 255) / 128, ((n >> 8) & 255) / 128, (n & 255) / 128]; if (flags & SK.F.PLAIN) t = t.map((v) => v / 255); }
      s.tint = t.map((v) => SK.clamp(Math.round(v * 127.5), 0, 255));
      s.ao = q.ao === undefined ? 1 : q.ao; s.wind = q.wind || 0; s.rough = q.rough || 0;
      return this;
    }
    /* darken what sits near the ground: contact shade without any texture */
    contactShade(y, height, strength) { this.groundAO = y === null || y === undefined ? null : { y, h: height || 0.9, k: strength === undefined ? 0.45 : strength }; return this; }

    /* transform stack: push({ at: [x,y,z], yaw, pitch, roll, scale }) */
    push(t) {
      const local = M.compose(M.create(), t.at || [0, 0, 0], [t.pitch || 0, t.yaw || 0, t.roll || 0], t.scale === undefined ? 1 : t.scale);
      this.stack.push(this.m);
      this.m = this.m ? M.multiply(M.create(), this.m, local) : local;
      return this;
    }
    pop() { this.m = this.stack.pop(); return this; }
    at(p) { return this.m ? M.transformPoint(this.m, p) : p; }
    dir(n) {
      const m = this.m;
      if (!m) return n;
      return V.norm([m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]);
    }

    /* the lowest level: one vertex in local space; returns its index */
    vertex(p, n, u, v, aoMul, windMul) {
      if (this.n >= this.cap) {
        this.cap *= 2;
        const buf = new ArrayBuffer(this.cap * STRIDE);
        new Uint8Array(buf).set(this.u8);
        this.buf = buf; this.f32 = new Float32Array(buf); this.i8 = new Int8Array(buf); this.u8 = new Uint8Array(buf);
      }
      const w = this.at(p), nn = this.dir(n), s = this.state, o = this.n * 8, b = this.n * STRIDE;
      this.f32[o] = w[0]; this.f32[o + 1] = w[1]; this.f32[o + 2] = w[2];
      this.i8[b + 12] = Math.round(nn[0] * 127); this.i8[b + 13] = Math.round(nn[1] * 127); this.i8[b + 14] = Math.round(nn[2] * 127); this.i8[b + 15] = 0;
      this.f32[o + 4] = u; this.f32[o + 5] = v;
      let ao = s.ao * (aoMul === undefined ? 1 : aoMul);
      const g = this.groundAO;
      if (g) ao *= 1 - g.k * (1 - SK.smooth(0, g.h, w[1] - g.y));
      this.u8[b + 24] = s.tint[0]; this.u8[b + 25] = s.tint[1]; this.u8[b + 26] = s.tint[2]; this.u8[b + 27] = SK.clamp(Math.round(ao * 255), 0, 255);
      this.u8[b + 28] = s.layer; this.u8[b + 29] = SK.clamp(Math.round(s.wind * (windMul === undefined ? 1 : windMul) * 255), 0, 255);
      this.u8[b + 30] = s.flags; this.u8[b + 31] = SK.clamp(Math.round((s.rough + 0.5) * 255), 0, 255);
      for (let a = 0; a < 3; a++) { if (w[a] < this.min[a]) this.min[a] = w[a]; if (w[a] > this.max[a]) this.max[a] = w[a]; }
      return this.n++;
    }
    index(a, b, c) { this.idx.push(a, b, c); return this; }

    /* a flat triangle / quad. uv: [[u,v]..] in metres; left out, it is laid out in the face's
       own plane (u horizontal, v up the face) */
    tri(a, b, c, uv, o) {
      const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
      const t = uv || this._planar([a, b, c], n);
      const ao = (o && o.ao) || [1, 1, 1], wind = (o && o.wind) || [1, 1, 1];
      const i = this.vertex(a, n, t[0][0], t[0][1], ao[0], wind[0]);
      this.vertex(b, n, t[1][0], t[1][1], ao[1], wind[1]); this.vertex(c, n, t[2][0], t[2][1], ao[2], wind[2]);
      return this.index(i, i + 1, i + 2);
    }
    quad(a, b, c, d, uv, o) {
      const n = V.norm(V.cross(V.sub(c, a), V.sub(d, b)));
      const t = uv || this._planar([a, b, c, d], n);
      const ao = (o && o.ao) || [1, 1, 1, 1], wind = (o && o.wind) || [1, 1, 1, 1];
      const i = this.vertex(a, n, t[0][0], t[0][1], ao[0], wind[0]);
      this.vertex(b, n, t[1][0], t[1][1], ao[1], wind[1]); this.vertex(c, n, t[2][0], t[2][1], ao[2], wind[2]); this.vertex(d, n, t[3][0], t[3][1], ao[3], wind[3]);
      return this.index(i, i + 1, i + 2).index(i, i + 2, i + 3);
    }
    _planar(pts, n) {
      const up = Math.abs(n[1]) > 0.92 ? [0, 0, -1] : [0, 1, 0];
      const u = V.norm(V.cross(up, n)), v = V.cross(n, u);
      return pts.map((p) => [V.dot(p, u), V.dot(p, v)]);
    }

    /* box(centre, [sx,sy,sz], { yaw, pitch, roll, uv: [du,dv] offset, skip: 'bottom top'..,
       bevel: metres (chamfers every long edge: no razor corners) }) */
    box(c, size, o) {
      const q = o || {};
      const rotated = q.yaw || q.pitch || q.roll;
      this.push({ at: c, yaw: q.yaw, pitch: q.pitch, roll: q.roll });
      const [x, y, z] = [size[0] / 2, size[1] / 2, size[2] / 2];
      const skip = q.skip || '';
      const du = (q.uv && q.uv[0]) || 0, dv = (q.uv && q.uv[1]) || 0;
      const face = (name, p0, p1, p2, p3, w, h) => { if (!skip.includes(name)) this.quad(p0, p1, p2, p3, [[du, dv], [du + w, dv], [du + w, dv + h], [du, dv + h]]); };
      face('front', [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], size[0], size[1]);
      face('back', [x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], size[0], size[1]);
      face('right', [x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], size[2], size[1]);
      face('left', [-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], size[2], size[1]);
      face('top', [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], size[0], size[2]);
      face('bottom', [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], size[0], size[2]);
      void rotated;
      return this.pop();
    }

    /* a squared timber from a to b. width x height is its cross-section; grain runs along u.
       Chamfered by `bevel` so edges catch the light like real beams. */
    beam(a, b, width, height, o) {
      const q = o || {};
      const along = V.sub(b, a), len = V.len(along), x = V.norm(along);
      let up = Math.abs(x[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
      let z = V.norm(V.cross(x, up)), y = V.cross(z, x);
      if (q.roll) { const cs = Math.cos(q.roll), sn = Math.sin(q.roll); const y2 = V.add(V.scale(y, cs), V.scale(z, sn)); z = V.add(V.scale(z, cs), V.scale(y, -sn)); y = y2; }
      const hw = width / 2, hh = height / 2, k = Math.min(q.bevel === undefined ? Math.min(width, height) * 0.14 : q.bevel, hw * 0.8, hh * 0.8);
      /* the octagonal cross-section, going round counter-clockwise looking back along x */
      const ring = [[hw - k, hh], [hw, hh - k], [hw, -hh + k], [hw - k, -hh], [-hw + k, -hh], [-hw, -hh + k], [-hw, hh - k], [-hw + k, hh]];
      const point = (end, r) => V.add(V.add(end, V.scale(z, r[0])), V.scale(y, r[1]));
      const u0 = (q.uv && q.uv[0]) || SK.hash2(a[0], a[2], 3) * 3, v0 = (q.uv && q.uv[1]) || SK.hash2(a[2], a[1], 5) * 3;
      let s = 0;
      for (let i = 0; i < 8; i++) {
        const r0 = ring[i], r1 = ring[(i + 1) % 8], w = Math.hypot(r1[0] - r0[0], r1[1] - r0[1]);
        this.quad(point(a, r0), point(b, r0), point(b, r1), point(a, r1), [[u0, v0 + s], [u0 + len, v0 + s], [u0 + len, v0 + s + w], [u0, v0 + s + w]]);
        s += w;
      }
      if (q.caps !== false) {
        const keep = Object.assign({}, this.state);
        if (q.endGrain !== false) { this.state.layer = SK.MAT.endgrain.layer; const k = q.fresh ? 1 : 0.62, g = (keep.tint[0] + keep.tint[1] + keep.tint[2]) / 3; this.state.tint = keep.tint.map((v) => Math.round((v * 0.55 + g * 0.45) * k)); }
        for (const [end, flip] of [[a, false], [b, true]]) {
          for (let i = 1; i < 7; i++) {
            const t = [ring[0], ring[i], ring[i + 1]];
            const pts = t.map((r) => point(end, r)), uv = t.map((r) => [r[0] + 0.25, r[1] + 0.25]);
            if (flip) this.tri(pts[0], pts[2], pts[1], [uv[0], uv[2], uv[1]]); else this.tri(pts[0], pts[1], pts[2], uv);
          }
        }
        this.state = keep;
      }
      return this;
    }

    /* a round tube along a path of points with smooth normals: trunks, branches, logs, poles.
       radius: number, or one per point. opts: sides, caps ('a','b','ab'), uvScale,
       endGrain, wobble (radius noise 0..1), wind: [per point 0..1] */
    tube(path, radius, o) {
      const q = o || {};
      const sides = q.sides || 10, n = path.length;
      const rad = (i) => (Array.isArray(radius) ? radius[i] : radius);
      let prevX = null, along = (q.uv && q.uv[0]) || 0;
      const rings = [];
      const circ = 2 * Math.PI * rad(0);
      const alongU = q.grain !== 'v';
      for (let i = 0; i < n; i++) {
        const t = V.norm(V.sub(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]));
        let x = prevX ? V.sub(prevX, V.scale(t, V.dot(prevX, t))) : V.cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
        x = V.norm(x); prevX = x;
        const y = V.cross(t, x);
        if (i) along += V.len(V.sub(path[i], path[i - 1]));
        const ring = [];
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * Math.PI * 2;
          const dir = V.add(V.scale(x, Math.cos(a)), V.scale(y, Math.sin(a)));
          const wob = q.wobble ? 1 + (SK.noise2(s % sides * 1.7, i * 2.3, (q.seed || 0) + 7) - 0.5) * q.wobble : 1;
          const p = V.add(path[i], V.scale(dir, rad(i) * wob));
          const around = (s / sides) * circ;
          const wind = q.wind ? q.wind[i] : 1;
          ring.push(this.vertex(p, dir, alongU ? along : around, alongU ? around : along, 1, wind));
        }
        rings.push(ring);
      }
      for (let i = 0; i + 1 < n; i++) for (let s = 0; s < sides; s++) {
        const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s + 1], d = rings[i + 1][s];
        this.index(a, b, c).index(a, c, d);
      }
      const caps = q.caps || '';
      if (caps) {
        const keep = Object.assign({}, this.state);
        if (q.endGrain !== false) { this.state.layer = SK.MAT.endgrain.layer; const k = q.fresh ? 1 : 0.62, g = (keep.tint[0] + keep.tint[1] + keep.tint[2]) / 3; this.state.tint = keep.tint.map((v) => Math.round((v * 0.55 + g * 0.45) * k)); }
        for (const which of caps) {
          const i = which === 'a' ? 0 : n - 1;
          const t = V.norm(V.sub(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]));
          const out = which === 'a' ? V.scale(t, -1) : t;
          const centre = this.vertex(path[i], out, 0.25, 0.25);
          const first = this.n;
          let x = V.norm(V.cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
          const y = V.cross(t, x);
          for (let s = 0; s <= sides; s++) {
            const a = (s / sides) * Math.PI * 2;
            const p = V.add(path[i], V.add(V.scale(x, Math.cos(a) * rad(i)), V.scale(y, Math.sin(a) * rad(i))));
            this.vertex(p, out, 0.25 + Math.cos(a) * rad(i), 0.25 + Math.sin(a) * rad(i));
          }
          for (let s = 0; s < sides; s++) if (which === 'a') this.index(centre, first + s + 1, first + s); else this.index(centre, first + s, first + s + 1);
        }
        this.state = keep;
      }
      return this;
    }
    /* a round log from a to b with end grain on both ends */
    log(a, b, r, o) { return this.tube([a, V.lerp(a, b, 0.5), b], r, Object.assign({ sides: 9, caps: 'ab', wobble: 0.07 }, o)); }

    /* surface of revolution round the y axis at `at`: profile [[radius, y], ...] bottom up */
    lathe(at, profile, o) {
      const q = o || {}, sides = q.sides || 14;
      const rows = [];
      let v = 0;
      for (let i = 0; i < profile.length; i++) {
        const [r, y] = profile[i], p0 = profile[Math.max(i - 1, 0)], p1 = profile[Math.min(i + 1, profile.length - 1)];
        const dr = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dr, dy) || 1;
        if (i) v += Math.hypot(r - profile[i - 1][0], y - profile[i - 1][1]);
        const row = [];
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * Math.PI * 2, wob = q.wobble ? 1 + (SK.noise2((s % sides) * 1.3, i * 1.9, 11) - 0.5) * q.wobble : 1;
          const c = Math.cos(a), sn = -Math.sin(a);
          row.push(this.vertex([at[0] + c * r * wob, at[1] + y, at[2] + sn * r * wob], V.norm([c * dy / l, -dr / l, sn * dy / l]), (s / sides) * 2 * Math.PI * (this.dry ? Math.max(0.02, ...profile.map((p) => p[0])) : Math.max(0.2, profile[0][0])), v));
        }
        rows.push(row);
      }
      for (let i = 0; i + 1 < rows.length; i++) for (let s = 0; s < sides; s++) {
        const a = rows[i][s], b = rows[i][s + 1], c = rows[i + 1][s + 1], d = rows[i + 1][s];
        this.index(a, b, c).index(a, c, d);
      }
      return this;
    }

    /* a foliage card standing on `at`: w wide, h high, turned by yaw, leaning by pitch.
       Its top sways: wind comes from leaf()/material(). normal: override for soft shading
       (point it out from the crown's middle so a tree lights as one soft body) */
    card(at, w, h, o) {
      const q = o || {};
      const yaw = q.yaw || 0, pitch = q.pitch || 0, roll = q.roll || 0;
      const T = M.compose(M.create(), at, [pitch, yaw, roll], 1);
      const p = [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]].map((v) => M.transformPoint(T, q.centred ? [v[0], v[1] - h / 2, 0] : v));
      const n = q.normal || V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[3], p[0])));
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const base = q.baseWind === undefined ? 0.15 : q.baseWind, ao = q.ao || [0.7, 0.7, 1, 1];
      const i = this.vertex(p[0], n, uv[0][0], uv[0][1], ao[0], base);
      this.vertex(p[1], n, uv[1][0], uv[1][1], ao[1], base); this.vertex(p[2], n, uv[2][0], uv[2][1], ao[2], 1); this.vertex(p[3], n, uv[3][0], uv[3][1], ao[3], 1);
      return this.index(i, i + 1, i + 2).index(i, i + 2, i + 3);
    }

    /* a lumpy ball: rocks, hay stacks, sacks, bushes' cores. radius [rx,ry,rz] */
    blob(at, radius, o) {
      if (typeof radius === 'number') radius = [radius, radius, radius];
      const q = o || {}, rows = q.rows || 8, sides = q.sides || 12, lump = q.lump === undefined ? 0.18 : q.lump;
      const grid = [];
      for (let i = 0; i <= rows; i++) {
        const phi = (i / rows) * Math.PI - Math.PI / 2;
        const row = [];
        for (let s = 0; s <= sides; s++) {
          const th = (s / sides) * Math.PI * 2;
          const d = [Math.cos(phi) * Math.cos(th), Math.sin(phi), -Math.cos(phi) * Math.sin(th)];
          const k = 1 + (SK.noise2((s % sides) * 0.9 + (q.seed || 0), i * 1.1, 19) - 0.5) * lump * 2 * Math.cos(phi);
          const p = [at[0] + d[0] * radius[0] * k, at[1] + d[1] * radius[1] * k, at[2] + d[2] * radius[2] * k];
          const n = V.norm([d[0] / radius[0], d[1] / radius[1], d[2] / radius[2]]);
          const lies = this.dry && radius[1] < 0.5 * Math.min(radius[0], radius[2]);      /* a cushion takes its weave from above, not wound about it */
          row.push(this.vertex(p, n, lies ? p[0] - at[0] : (s / sides) * 2 * Math.PI * radius[0], lies ? p[2] - at[2] + (p[1] - at[1]) * 0.8 : phi * (this.dry ? Math.max(radius[1], Math.min(radius[0], radius[2]) * 0.85) : radius[1]), 0.72 + 0.28 * SK.smooth(-0.9, 0.2, d[1])));
        }
        grid.push(row);
      }
      for (let i = 0; i < rows; i++) for (let s = 0; s < sides; s++) {
        const a = grid[i][s], b = grid[i][s + 1], c = grid[i + 1][s + 1], d = grid[i + 1][s];
        this.index(a, b, c).index(a, c, d);
      }
      return this;
    }

    /* append another built geometry (built in local space) at a transform */
    get triangles() { return this.idx.length / 3; }
    build() {
      const vertices = new Uint8Array(this.buf.slice(0, this.n * STRIDE));
      return { vertices, indices: new Uint32Array(this.idx), count: this.idx.length, vertexCount: this.n, bounds: { min: this.min.slice(), max: this.max.slice() } };
    }
  }
  SK.Builder = Builder;
  /* The same shape for the distance (Medium and phone): corners that fall into one cell of a net become one, and triangles that shrink to nothing are left out. Meant for where a cell is no
     wider than a point of the picture, so nothing is seen to change. P: places, three numbers a corner; tag(i): corners of different tags keep each their own look (way they face, material, part of
     the photograph) and only share the place. Gives back which corner speaks for each new one, the new places and the indices */
  SK.coarse = (P, I, cell, tag) => {
    const n = P.length / 3, at = new Int32Array(n), cells = new Map(), sum = []; for (let i = 0; i < n; i++) { const k = (Math.floor(P[i * 3] / cell) + 8192) * 268435456 + (Math.floor(P[i * 3 + 1] / cell) + 8192) * 16384 + Math.floor(P[i * 3 + 2] / cell) + 8192; let c = cells.get(k); if (c === undefined) { cells.set(k, (c = sum.length / 4)); sum.push(0, 0, 0, 0); } at[i] = c; sum[c * 4] += P[i * 3]; sum[c * 4 + 1] += P[i * 3 + 1]; sum[c * 4 + 2] += P[i * 3 + 2]; sum[c * 4 + 3]++; }
    const who = [], of = new Map(), idx = [], seen = new Set(), N = sum.length / 4, corner = (i) => { const k = at[i] * 4096 + (tag ? tag(i) & 4095 : 0); let v = of.get(k); if (v === undefined) { of.set(k, (v = who.length)); who.push(i); } return v; };
    for (let t = 0; t < I.length; t += 3) { const a = at[I[t]], b = at[I[t + 1]], c = at[I[t + 2]]; if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), key = lo === a ? (a * N + b) * N + c : lo === b ? (b * N + c) * N + a : (c * N + a) * N + b; if (seen.has(key)) continue; seen.add(key); idx.push(corner(I[t]), corner(I[t + 1]), corner(I[t + 2])); }
    const places = new Float32Array(who.length * 3); who.forEach((i, v) => { const c = at[i] * 4; for (let a = 0; a < 3; a++) places[v * 3 + a] = sum[c + a] / sum[c + 3]; });
    return { who, places, idx };
  };
  SK.mesh = () => new Builder();
  SK.STRIDE = STRIDE;
})();
