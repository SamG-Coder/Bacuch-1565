"""Levels of detail for the sculpted rocks, and a clay picture to judge the form by.
   Blender -b -P lods.py -- DIR [--look out.png name [azimuth elevation]]"""
import bpy, sys, numpy as np, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; D = a[0]
LEVELS = {'crag': [170000, 46000, 11000, 2600], 'towe': [26000, 6500, 1500], 'outc': [17000, 4200, 900], 'slab': [6000, 1400, 320], 'boul': [5200, 1200, 280]}
def read(p):
    b = open(p, 'rb').read(); nv, nt = np.frombuffer(b, np.uint32, 2); v = np.frombuffer(b, np.float32, nv * 3, 8).reshape(-1, 3); t = np.frombuffer(b, np.uint32, nt * 3, 8 + nv * 12).reshape(-1, 3); return v, t
def mesh(name, v, t):
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.astype(np.float32).ravel()); m.loops.add(len(t) * 3); m.loops.foreach_set('vertex_index', t.astype(np.int32).ravel()); m.polygons.add(len(t)); m.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32)); m.update(calc_edges=True); m.validate(); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o
def arrays(o):
    m = o.data; m.calc_loop_triangles(); v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); t = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', t); return v.reshape(-1, 3), t.reshape(-1, 3).astype(np.uint32)
bpy.ops.wm.read_factory_settings(use_empty=True)
if '--look' in a:
    i = a.index('--look'); out = a[i + 1]; names = a[i + 2].split(','); az = float(a[i + 3]) if len(a) > i + 3 else 20; el = float(a[i + 4]) if len(a) > i + 4 else 4
    x = 0; hi = 0
    for n in names:
        v, t = read(f'{D}/{n}.raw'); w = v.max(0) - v.min(0); r = max(w[0], w[2]) * .5; p = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); p[:, 0] += x + r; x += r * 2.1; hi = max(hi, v[:, 1].max()); o = mesh(n, p, t); o.data.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1500, 1000; s.render.filepath = out
    m = bpy.data.materials.new('c'); m.use_nodes = True; next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.33, .29, .25, 1)
    for o in s.objects: o.data.materials.append(m)
    W = bpy.data.worlds.new('w'); s.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.45, .6, .95, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .3
    L = bpy.data.lights.new('s', 'SUN'); L.energy = 6; L.angle = .01; lo = bpy.data.objects.new('s', L); s.collection.objects.link(lo); lo.rotation_euler = (math.radians(48), 0, math.radians(-62))
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co; c.lens = 50; size = max(x, hi * 1.9); d = size * 1.6; A = math.radians(az); E_ = math.radians(el); mid = Vector((x / 2, 0, hi * .12)); co.location = mid + Vector((math.sin(A) * math.cos(E_), -math.cos(A) * math.cos(E_), math.sin(E_))) * d; co.rotation_euler = (mid - co.location).to_track_quat('-Z', 'Y').to_euler(); c.clip_end = 1000
    s.view_settings.view_transform = 'AgX'; bpy.ops.render.render(write_still=True); sys.exit()
names = a[1:]
for n in names:
    v, t = read(f'{D}/{n}.raw'); o = mesh(n, v, t); bpy.context.view_layer.objects.active = o; o.select_set(True)
    for i, want in enumerate(LEVELS[n[:4]]):
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / len(o.data.polygons)); bpy.ops.object.modifier_apply(modifier='d')
        v, t = arrays(o); open(f'{D}/{n}.{i}.raw', 'wb').write(np.array([len(v), len(t)], np.uint32).tobytes() + v.tobytes() + t.tobytes()); print(n, i, len(v), len(t), flush=True)
    bpy.data.objects.remove(o)
