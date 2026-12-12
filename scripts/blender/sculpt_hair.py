"""
Blender hair pass (engine 8, kit phase 4): engine hairstyle -> sculpted hair.

  blender --background --factory-startup --python scripts/blender/sculpt_hair.py -- \
      in.glb out.glb [--groove 0.35] [--inflate 0.12] [--tris 90000]

Input: a template from scripts/export-hair.ts (Blender frame = engine frame,
head centre at the origin). Steps:
  1. All parts in the hair slot are fused into one mass with a voxel remesh.
     The voxel size adapts to the hairstyle's size within a voxel budget, so
     long styles never exhaust memory. Ties and scrunchies (other slots) are
     kept as authored.
  2. Lock language of the reference statuette: a curvature field (how far a
     vertex sits below its neighbours along the normal), smoothed to the
     scale of a lock, pushes grooves deeper (GROOVE mm at most) and lets the
     lock bodies swell a little (INFLATE mm), so the hair reads as big
     rounded locks with deep valleys instead of thin ribbons.
  3. Light smoothing, decimation to ~TRIS triangles, export with
     export_yup=False (engine frame).
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1 :]
SRC, DST = argv[0], argv[1]


def opt(name, default):
    return float(argv[argv.index(name) + 1]) if name in argv else default


GROOVE = opt("--groove", 0.35)
INFLATE = opt("--inflate", 0.12)
TRIS = int(opt("--tris", 90000))
VOXEL_MIN, VOXEL_BUDGET, MAX_SIZE = 0.1, 22e6, 120.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for o in [o for o in bpy.context.scene.objects if o.type != "MESH"]:
    bpy.data.objects.remove(o)


def slot(o):
    m = o.material_slots[0].material.name if o.material_slots else ""
    return m.split(".")[0]


hair = [o for o in meshes if slot(o) in ("hair", "")]
other = [o for o in meshes if o not in hair]

# ---- 1. Fuse -------------------------------------------------------------------
bm = bmesh.new()
for o in hair:
    m = o.data.copy()
    m.transform(o.matrix_world)
    bm.from_mesh(m)
    bpy.data.meshes.remove(m)
material = hair[0].material_slots[0].material if hair and hair[0].material_slots else None
me = bpy.data.meshes.new("Sculpted hair")
bm.to_mesh(me)
bm.free()
for o in hair:
    bpy.data.objects.remove(o)
ob = bpy.data.objects.new("Sculpted hair", me)
bpy.context.scene.collection.objects.link(ob)
pts = np.array([v.co[:] for v in me.vertices])
dims = pts.max(0) - pts.min(0)
if dims.max() > MAX_SIZE:
    raise SystemExit(f"Refusing: hair is {dims.round(1)} mm (scene units scaled?)")
voxel = max(VOXEL_MIN, (float(np.prod(dims + 0.4)) / VOXEL_BUDGET) ** (1 / 3))
print(f"hair {dims.round(1)} mm, voxel {voxel:.3f} mm", flush=True)
rem = ob.modifiers.new("Remesh", "REMESH")
rem.mode = "VOXEL"
rem.voxel_size = voxel
dg = bpy.context.evaluated_depsgraph_get()
fused = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
ob.modifiers.clear()
ob.data = fused
bpy.data.meshes.remove(me)
me = fused
# Thin overlapping sheets can leave crumbs after the remesh: keep only the
# big connected pieces (each lock group / tie is far larger than 2 % of the
# largest piece).
bm = bmesh.new()
bm.from_mesh(me)
islands, seen = [], set()
for v in bm.verts:
    if v.index in seen:
        continue
    stack, comp = [v], []
    seen.add(v.index)
    while stack:
        u = stack.pop()
        comp.append(u)
        for e in u.link_edges:
            w = e.other_vert(u)
            if w.index not in seen:
                seen.add(w.index)
                stack.append(w)
    islands.append(comp)
biggest = max(len(i) for i in islands)
crumbs = [v for i in islands if len(i) < 0.02 * biggest for v in i]
bmesh.ops.delete(bm, geom=crumbs, context="VERTS")
bm.to_mesh(me)
bm.free()
print(f"islands {len(islands)}, removed {len(crumbs)} crumb vertices", flush=True)

# ---- 2. Lock language: deepen grooves, swell lock bodies -----------------------
def arrays(m):
    co = np.zeros(len(m.vertices) * 3)
    m.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    ed = np.zeros(len(m.edges) * 2, dtype=np.int64)
    m.edges.foreach_get("vertices", ed)
    return co, ed.reshape(-1, 2)


def normals(m):
    m.update()
    n = np.zeros(len(m.vertices) * 3)
    m.vertices.foreach_get("normal", n)
    return n.reshape(-1, 3)


def neighbour_mean(values, ed, count):
    acc = np.zeros_like(values)
    np.add.at(acc, ed[:, 0], values[ed[:, 1]])
    np.add.at(acc, ed[:, 1], values[ed[:, 0]])
    return acc / count.reshape(-1, *([1] * (values.ndim - 1)))


co, ed = arrays(me)
count = np.bincount(ed.ravel(), minlength=len(co)).astype(float)
count[count == 0] = 1
for step in range(2):
    nrm = normals(me)
    lap = neighbour_mean(co, ed, count) - co  # points towards the neighbours
    h = np.einsum("ij,ij->i", lap, nrm)  # > 0: sits below its neighbours (groove)
    # Smooth the field to lock scale (~1 mm).
    rings = max(4, int(round(0.9 / voxel)))
    for _ in range(rings):
        h = 0.5 * h + 0.5 * neighbour_mean(h, ed, count)
    scale = np.percentile(np.abs(h), 90) or 1.0
    k = np.clip(h / scale, -1.0, 1.0)
    disp = np.where(k > 0, -GROOVE * k, -INFLATE * k) / 2  # two steps
    co = co + nrm * disp[:, None]
    me.vertices.foreach_set("co", co.ravel())
    me.update()

# ---- 3. Smooth, decimate, export ----------------------------------------------
sm = ob.modifiers.new("Smooth", "CORRECTIVE_SMOOTH")
sm.factor = 0.5
sm.iterations = 5
sm.use_only_smooth = True
dec = ob.modifiers.new("Decimate", "DECIMATE")
tris_now = sum(len(p.vertices) - 2 for p in me.polygons)
dec.ratio = min(1.0, TRIS / max(1, tris_now))
dg = bpy.context.evaluated_depsgraph_get()
final = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
ob.modifiers.clear()
ob.data = final
bpy.data.meshes.remove(me)
# Decimation can leave a sliver, a tiny hole or a pinch (an edge shared by
# four faces); the print import then rejects the shell as not manifold.
# Shared kit cleanup (scripts/blender/kit_cleanup.py), as in the other passes.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_cleanup import close_shell  # noqa: E402

_b = bmesh.new()
_b.from_mesh(final)
_flat, _bad_e, _bad_v = close_shell(_b)
_b.to_mesh(final)
_b.free()
if _flat or _bad_e or _bad_v:
    raise SystemExit(
        f"Hair shell is not closed after cleanup: {len(_flat)} flat faces, "
        f"{len(_bad_e)} bad edges, {len(_bad_v)} bad vertices"
    )
for p in final.polygons:
    p.use_smooth = True
if material:
    final.materials.append(material)
print(f"sculpted hair: {sum(len(p.vertices) - 2 for p in final.polygons)} tris", flush=True)
for o in bpy.context.scene.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=DST,
    export_format="GLB",
    use_selection=True,
    export_yup=False,
    export_apply=True,
    export_normals=True,
    export_materials="EXPORT",
)
print("Wrote", DST)
