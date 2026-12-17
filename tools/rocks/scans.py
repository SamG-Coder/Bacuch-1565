"""Scanned stones (Poly Haven, CC0) made ready for rocks.bin: the pieces of a scan taken apart, set
on their broad side, brought to the size the game's placing expects, thinned to three levels, with
how open each point lies and how worn its edge is.
   Blender -b -P scans.py -- <folder of models> WORKDIR      then pack.py"""
import bpy, sys, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src, D = sys.argv[sys.argv.index('--') + 1:][:2]
# what each becomes: scan, which of its pieces (by size), half width wanted, lying flat
USE = dict(boulder_a=('boulder_01', 0, 1.25, 0), boulder_b=('namaqualand_boulder_05', 0, 1.25, 0), boulder_c=('rock_moss_set_01', 0, 1.4, 1), boulder_d=('rock_moss_set_02', 0, 1.4, 1), slab_a=('rock_moss_set_01', 1, 1.35, 1), slab_b=('rock_moss_set_02', 1, 1.35, 1), slab_c=('rock_moss_set_01', 2, 1.35, 1))
LEVELS = [7000, 1500, 320]; rng = np.random.default_rng(3); DIR = rng.normal(size=(72, 3)); DIR /= np.linalg.norm(DIR, axis=1)[:, None]; cache = {}
def pieces(name):
    if name in cache: return cache[name]
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/{name}/{name}.gltf'); out = []
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        m = o.data; m.calc_loop_triangles(); v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); t = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', t)
        M = np.array(o.matrix_world); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; t = t.reshape(-1, 3)
        k = np.round(v * 1e5).astype(np.int64); u, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); v = v[first]; t = inv.ravel()[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        lab = np.arange(len(v))      # loose parts
        while True:
            q = lab[t].min(1); new = lab.copy(); np.minimum.at(new, t.ravel(), np.repeat(q, 3)); new = new[new]
            if (new == lab).all(): break
            lab = new
        for i in np.unique(lab):
            s = lab == i
            if s.sum() < 300: continue
            f = t[s[t[:, 0]]]; re = np.cumsum(s) - 1; out.append((v[s], re[f]))
    out.sort(key=lambda p: -np.prod(p[0].max(0) - p[0].min(0))); cache[name] = out; print(name, [len(p[0]) for p in out], flush=True); return out
for n, (scan, i, half, flat) in USE.items():
    P = pieces(scan); v, t = P[i % len(P)]; v = v - (v.max(0) + v.min(0)) / 2
    if flat:      # its thinnest way up
        w, E = np.linalg.eigh(np.cov(v.T)); v = v @ E[:, ::-1]; 
        if np.linalg.det(E[:, ::-1]) < 0: v[:, 1] *= -1
    v = v - (v.max(0) + v.min(0)) / 2; v *= half * 2 / max(np.ptp(v[:, 0]), np.ptp(v[:, 1])); v[:, 2] -= v[:, 2].min() + np.ptp(v[:, 2]) * (.42 if not flat else .55)
    bpy.ops.wm.read_factory_settings(use_empty=True); m = bpy.data.meshes.new(n); m.from_pydata(v.tolist(), [], t.tolist()); o = bpy.data.objects.new(n, m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    full = BVHTree.FromPolygons(v.tolist(), t.tolist())
    for lod, want in enumerate(LEVELS):
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, want / len(o.data.polygons)); bpy.ops.object.modifier_apply(modifier='d'); m = o.data; m.calc_loop_triangles()
        q = np.array([p.co[:] for p in m.vertices], np.float32); f = np.array([x.vertices[:] for x in m.loop_triangles], np.uint32); N = np.array([p.normal[:] for p in m.vertices], np.float32)
        size = half; ao = np.ones(len(q)); wear = np.full(len(q), .5)
        for k in range(len(q)):
            hit = 0.; s = 0.; a = Vector(q[k] + N[k] * .012 * size)
            for r in DIR:
                c = r @ N[k]
                if c <= .05: continue
                s += c; h = full.ray_cast(a, Vector(r), 1.1 * size)
                if h[0] is not None: hit += c * (1 - h[3] / (1.1 * size)) ** .6
            ao[k] = 1 - hit / s
        acc = np.zeros(len(q)); cnt = np.zeros(len(q))      # a sharp edge stands before its neighbours, a hollow behind
        for a, b in ((0, 1), (1, 2), (2, 0)): e = q[f[:, b]] - q[f[:, a]]; l = np.linalg.norm(e, axis=1) + 1e-6; np.add.at(acc, f[:, a], -(e * N[f[:, a]]).sum(1) / l); np.add.at(cnt, f[:, a], 1)
        wear = np.clip(.5 + acc / np.maximum(cnt, 1) * 1.1, 0, 1)
        up = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(np.float32)      # y up, as the game has it
        V = up(q); open(f'{D}/{n}.{lod}.raw', 'wb').write(np.array([len(V), len(f)], np.uint32).tobytes() + V.tobytes() + f.tobytes()); open(f'{D}/{n}.{lod}.raw.baked', 'wb').write(np.concatenate([up(N), ao[:, None], wear[:, None]], 1).astype(np.float32).tobytes())
    print(n, scan, V.min(0).round(2), V.max(0).round(2), 'ao', ao.mean().round(2), flush=True)
