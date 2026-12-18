/* Skalitz: vectors, matrices and frustum tests. Column-major, WebGL style. */
'use strict';
(() => {
  const SK = (window.SK = window.SK || {});

  SK.v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  };

  const M = (SK.m4 = {});
  M.create = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
  M.identity = (o) => { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; };
  M.copy = (o, a) => { o.set(a); return o; };
  const tmp = new Float32Array(16);
  M.multiply = (o, a, b) => {
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        tmp[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    o.set(tmp);
    return o;
  };
  M.perspective = (o, fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    o.fill(0);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
    return o;
  };
  M.ortho = (o, l, r, b, t, n, f) => {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
    return o;
  };
  /* called for every picture: nothing is allocated */
  M.lookAt = (o, eye, center, up) => {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2], l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]); o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]); o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]); o[15] = 1;
    return o;
  };
  M.invert = (o, a) => {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7], a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  };
  /* translate * rotateY * rotateX * rotateZ * scale */
  M.compose = (o, t, r, s) => {
    const [tx, ty, tz] = t || [0, 0, 0];
    const [rx, ry, rz] = r || [0, 0, 0];
    const sc = typeof s === 'number' ? [s, s, s] : s || [1, 1, 1];
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    o[0] = (cy * cz + sy * sx * sz) * sc[0]; o[1] = (cx * sz) * sc[0]; o[2] = (-sy * cz + cy * sx * sz) * sc[0]; o[3] = 0;
    o[4] = (-cy * sz + sy * sx * cz) * sc[1]; o[5] = (cx * cz) * sc[1]; o[6] = (sy * sz + cy * sx * cz) * sc[1]; o[7] = 0;
    o[8] = (sy * cx) * sc[2]; o[9] = (-sx) * sc[2]; o[10] = (cy * cx) * sc[2]; o[11] = 0;
    o[12] = tx; o[13] = ty; o[14] = tz; o[15] = 1;
    return o;
  };
  M.transformPoint = (m, p) => {
    const x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  };
  /* The six planes of a view, each [a, b, c, d]. These run for every cell and thing of every picture, so they allocate nothing:
     give frustum() an earlier result as `out` and its six arrays are filled again. Whoever calls it every picture keeps one
     such set of its own (M.sixPlanes()); without `out` a new set is made, as before */
  M.sixPlanes = () => [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  M.frustum = (vp, out) => {
    const planes = out || M.sixPlanes();
    for (let i = 0; i < 3; i++) {
      const p = planes[i * 2], q = planes[i * 2 + 1];
      p[0] = vp[3] + vp[i]; p[1] = vp[7] + vp[4 + i]; p[2] = vp[11] + vp[8 + i]; p[3] = vp[15] + vp[12 + i];
      q[0] = vp[3] - vp[i]; q[1] = vp[7] - vp[4 + i]; q[2] = vp[11] - vp[8 + i]; q[3] = vp[15] - vp[12 + i];
    }
    return planes;
  };
  /* the same, each plane of length one: what a point gives is then its distance in metres, for tests of spheres */
  M.planes = (vp, out) => {
    const planes = M.frustum(vp, out);
    for (let i = 0; i < 6; i++) { const p = planes[i], l = Math.hypot(p[0], p[1], p[2]) || 1; p[0] /= l; p[1] /= l; p[2] /= l; p[3] /= l; }
    return planes;
  };
  M.visible = (planes, min, max) => {
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i], a = p[0], b = p[1], c = p[2];
      if (a * (a > 0 ? max[0] : min[0]) + b * (b > 0 ? max[1] : min[1]) + c * (c > 0 ? max[2] : min[2]) + p[3] < 0) return false;
    }
    return true;
  };
  /* the same for a box given as six numbers, so the caller need not build two arrays to ask */
  M.visibleBox = (planes, x0, y0, z0, x1, y1, z1) => {
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i], a = p[0], b = p[1], c = p[2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[3] < 0) return false;
    }
    return true;
  };

  /* sRGB hex to linear rgb, cached: all lighting is done in linear space */
  const cache = new Map();
  SK.lin = (hex) => {
    let c = cache.get(hex);
    if (!c) {
      const n = parseInt(hex.slice(1), 16);
      c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => Math.pow(v, 2.2));
      cache.set(hex, c);
    }
    return c;
  };
})();
