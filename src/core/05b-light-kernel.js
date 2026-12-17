/* The light kernel (Rust, in its own worker): the tiling 3D noise the clouds are made of,
   and the world volume that gathers sky visibility and bounced sunlight, so shade under
   eaves and trees is darker and warm light spills back off walls and ground. */
(() => {
  'use strict';
  const SK = window.SK;

  function worker() {
    let x = null, volume = null;
    const f32 = (p, a) => new Float32Array(x.memory.buffer, p, a.length).set(a);
    const put = (a) => { const bytes = a.byteLength; const p = x.alloc(bytes); new Uint8Array(x.memory.buffer, p, bytes).set(new Uint8Array(a.buffer, a.byteOffset, bytes)); return p; };
    self.onmessage = async (e) => {
      const m = e.data;
      try {
        let out = null;
        if (m.job === 'init') x = (await WebAssembly.instantiate(m.module, {})).exports;
        else if (m.job === 'noise') {
          const n = m.size, p = x.alloc(n * n * n * 4);
          x.cloud_noise(n, p);
          out = new Uint8Array(x.memory.buffer, p, n * n * n * 4).slice();
        } else if (m.job === 'volume') {
          x.vol_new(m.nx, m.ny, m.nz, m.cell, m.origin[0], m.origin[1], m.origin[2]);
          volume = m;
          x.vol_ground(put(m.heights), m.ground[0], m.ground[1], m.ground[2]);
          const pal = put(m.palette);
          /* wasm memory is reused mesh by mesh through one growing scratch buffer */
          let size = 0, scratch = 0;
          for (const g of m.meshes) {
            const nv = g.vertices.byteLength, ni = g.indices.byteLength, ns = g.instances ? g.instances.byteLength : 0, need = nv + ni + ns + 32;
            if (need > size) { size = Math.ceil(need * 1.5); scratch = x.alloc(size); }
            const a = scratch, b = a + ((nv + 7) & ~7), c = b + ((ni + 7) & ~7);
            const bytes = new Uint8Array(x.memory.buffer);
            bytes.set(new Uint8Array(g.vertices.buffer, g.vertices.byteOffset, nv), a);
            bytes.set(new Uint8Array(g.indices.buffer, g.indices.byteOffset, ni), b);
            if (ns) bytes.set(new Uint8Array(g.instances.buffer, g.instances.byteOffset, ns), c);
            x.vol_mesh(a, nv / 32, b, ni / 4, c, ns / 80, pal);
          }
          void f32;
        } else if (m.job === 'bake') {
          const p = x.vol_bake(m.sun[0], m.sun[1], m.sun[2], m.sunColor[0], m.sunColor[1], m.sunColor[2], m.skyColor[0], m.skyColor[1], m.skyColor[2], m.rays);
          out = new Uint8Array(x.memory.buffer, p, volume.nx * volume.ny * volume.nz * 4).slice();
        }
        self.postMessage({ id: m.id, out }, out ? [out.buffer] : []);
      } catch (err) { self.postMessage({ id: m.id, error: String((err && err.stack) || err) }); }
    };
  }

  SK.createLightKernel = async () => {
    const bytes = Uint8Array.from(atob(SK.lightWasmBase64), (c) => c.charCodeAt(0));
    const module = await WebAssembly.compile(bytes);
    const w = new Worker(URL.createObjectURL(new Blob([`(${worker.toString()})()`], { type: 'text/javascript' })));
    const waiting = new Map();
    let next = 1;
    w.onmessage = (e) => { const q = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) q.reject(new Error(e.data.error)); else q.resolve(e.data.out); };
    const call = (msg) => new Promise((resolve, reject) => { const id = next++; waiting.set(id, { resolve, reject }); w.postMessage(Object.assign({ id }, msg)); });
    await call({ job: 'init', module });

    /* the volume covers the village; beyond it the open sky is assumed */
    const BOX = { min: [-23, -23], size: [46, 46], cell: 0.36, height: 38, floor: -22 };

    return {
      noise: (size) => call({ job: 'noise', size }),
      /* gather everything that stands still and casts shadows into the volume */
      async buildVolume(engine, extra) {
        const cell = BOX.cell, nx = Math.round(BOX.size[0] / cell), nz = Math.round(BOX.size[1] / cell), ny = Math.round(BOX.height / cell);
        const heights = new Float32Array(nx * nz);
        let low = 1e9;
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const x = BOX.min[0] + (i + 0.5) * cell, z = BOX.min[1] + (j + 0.5) * cell;
          heights[j * nx + i] = SK.land.edge(x, z) > 0.2 ? SK.land.height(x, z) : -1000;
        }
        low = BOX.floor;
        const origin = [BOX.min[0], low, BOX.min[1]];
        const lin = (hex, k) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => Math.pow(v, 2.2) * (k || 1)); };
        const palette = new Float32Array(96 * 3);
        SK.MATERIALS.forEach((mat, i) => palette.set(lin(mat.tone, 1.05), i * 3));
        for (let i = 64; i < 95; i++) palette.set([0.07, 0.11, 0.025], i * 3);
        palette.set([0.05, 0.045, 0.04], 95 * 3);
        const meshes = [];
        const max = [origin[0] + nx * cell, origin[2] + nz * cell];
        for (const o of engine.objects) {
          if (!o.castShadow) continue;
          const b = o.bounds;
          if (b.max[0] < origin[0] || b.min[0] > max[0] || b.max[2] < origin[2] || b.min[2] > max[1]) continue;
          const g = o.low || o.geo;
          meshes.push({ vertices: g.vertices, indices: g.indices, instances: o.instanceData || null });
        }
        for (const q of extra || []) meshes.push(q);
        await call({ job: 'volume', nx, ny, nz, cell, origin, heights, ground: [0.085, 0.095, 0.03], palette, meshes });
        this.volume = { nx, ny, nz, cell, origin, meshes: meshes.length };
        return this.volume;
      },
      async bake(sky) {
        const skyColor = sky.zenith.map((v, i) => (v * 0.6 + sky.horizon[i] * 0.4) * 0.9);
        return call({ job: 'bake', sun: sky.sunDir, sunColor: sky.sunColor, skyColor, rays: 40 });
      },
    };
  };
})();
