"""
Sculpt pass for a footwear template (engine 8, kit phase 6).

Run headless:
  blender --background --factory-startup --python scripts/blender/sculpt_shoe.py -- \
      assets/blender/shoes/sneakers-hidden.glb exports/shoes/sneakers-hidden.glb sneakers

Same template frame as the bottoms (mm, waist at z = 0, front -Y, Z up,
stored raw). Each shoe's upper, padded collar, tongue and shaft (everything in
the shoe's own material) is welded into one soft, padded shell per foot, like
the reference sneaker; soles, toe caps, stripes, laces and buckles stay crisp
as authored. A shallow flex crease crosses the vamp of soft shoes.
"""
import math
import sys

import os

import bmesh
import bpy
from mathutils import Vector, kdtree, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_cleanup import close_shell  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :]
SRC, DST = argv[0], argv[1]
STYLE = argv[2] if len(argv) > 2 else "sneakers"
# crease: flex creases across the vamp; soft: low-frequency undulation (mm).
# Leather and canvas read smooth on the reference: soft, broad creases and
# almost no undulation (a busier field looked crumpled once printed).
RECIPES = {
    "sneakers": dict(crease=0.12, soft=0.012),
    "high-tops": dict(crease=0.12, soft=0.015),
    "slip-ons": dict(crease=0.09, soft=0.012),
    "casual": dict(crease=0.08, soft=0.01),
    "boots": dict(crease=0.1, soft=0.015),
    "rain boots": dict(crease=0.0, soft=0.01),
}
R = RECIPES[STYLE]
VOXEL = 0.07
TARGET_TRIS = 70000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]


def tpl(v):
    return Vector((v.x, v.z, -v.y))


lasts = [o for o in meshes if " last" in o.name.lower()]
if not lasts:
    raise SystemExit("No shoe last found")
material = lasts[0].active_material
SHELL_KEYS = ("last", "collar", "tongue", "shaft", "rim", "heel counter")
shell = [
    o
    for o in meshes
    if o.active_material == material and any(k in o.name.lower() for k in SHELL_KEYS)
]
print("Shell parts:", [o.name for o in shell])
details = [o for o in meshes if o not in shell]
detail_pts = [tpl(o.matrix_world @ v.co) for o in details for v in o.data.vertices]
tree = kdtree.KDTree(max(1, len(detail_pts)))
for i, q in enumerate(detail_pts):
    tree.insert(q, i)
tree.balance()


def detail_mask(p):
    if not detail_pts:
        return 1.0
    _, _, dist = tree.find(p)
    x = min(1.0, max(0.0, (dist - 0.3) / 0.9))
    return x * x * (3 - 2 * x)


# Per-foot frame from the lasts: toe tip (min y) and heel (max y).
feet = []
for o in lasts:
    pts = [tpl(o.matrix_world @ v.co) for v in o.data.vertices]
    feet.append(
        dict(
            side=1 if sum(p.x for p in pts) > 0 else -1,
            toe=min(p.y for p in pts),
            heel=max(p.y for p in pts),
            floor=min(p.z for p in pts),
        )
    )

name = shell[0].name
bpy.ops.object.select_all(action="DESELECT")
for o in shell:
    o.select_set(True)
bpy.context.view_layer.objects.active = shell[0]
bpy.ops.object.join()
shoe = bpy.context.view_layer.objects.active
shoe.name = name
_pts = [shoe.matrix_world @ v.co for v in shoe.data.vertices]
_dims = [max(p[i] for p in _pts) - min(p[i] for p in _pts) for i in range(3)]
_cells = (_dims[0] / VOXEL + 2) * (_dims[1] / VOXEL + 2) * (_dims[2] / VOXEL + 2)
if max(_dims) > 80 or _cells > 40e6:
    raise SystemExit(f"Refusing to remesh: size {[round(d, 1) for d in _dims]} mm, ~{_cells:.2e} voxels")
rm = shoe.modifiers.new("remesh", "REMESH")
rm.mode = "VOXEL"
rm.voxel_size = VOXEL
rm.adaptivity = 0.0
bpy.ops.object.modifier_apply(modifier=rm.name)
sm = shoe.modifiers.new("relax", "SMOOTH")
sm.factor = 0.5
sm.iterations = 5
bpy.ops.object.modifier_apply(modifier=sm.name)


def gauss(d, w):
    return math.exp(-((d / w) ** 2))


bm = bmesh.new()
bm.from_mesh(shoe.data)
bm.normal_update()
mw = shoe.matrix_world
for v in bm.verts:
    p = tpl(mw @ v.co)
    foot = min(feet, key=lambda f: abs(p.x - f["side"] * 7))
    L = foot["heel"] - foot["toe"]
    s = (p.y - foot["toe"]) / L  # 0 at the toe tip, 1 at the heel
    up = max(0.0, tpl(mw.to_3x3() @ v.normal).z)
    d = 0.0
    # Flex creases where the vamp bends, on the top of the toe box.
    for k, c in ((0, 0.36), (1, 0.42)):
        d -= R["crease"] * (1 - 0.35 * k) * gauss(s - c - 0.012 * noise.noise(p * 0.5), 0.03) * up
    d += R["soft"] * noise.noise(p * 0.5 + Vector((2.3, 4.1, 0.7)))
    v.co += v.normal * d * detail_mask(p)
bm.to_mesh(shoe.data)
bm.free()
cs = shoe.modifiers.new("soften", "SMOOTH")
cs.factor = 0.4
cs.iterations = 2
bpy.ops.object.modifier_apply(modifier=cs.name)
tris = sum(len(p.vertices) - 2 for p in shoe.data.polygons)
if tris > TARGET_TRIS:
    dc = shoe.modifiers.new("budget", "DECIMATE")
    dc.ratio = TARGET_TRIS / tris
    dc.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dc.name)
b = bmesh.new()
b.from_mesh(shoe.data)
flat, bad_e, bad_v = close_shell(b)
b.to_mesh(shoe.data)
b.free()
if flat or bad_e or bad_v:
    raise SystemExit(f"Shoe shell is not closed after cleanup: {len(flat)} flat faces, {len(bad_e)} bad edges, {len(bad_v)} bad vertices")
shoe.data.materials.clear()
shoe.data.materials.append(material)
for o in bpy.context.scene.objects:
    if o.type == "MESH" and o.active_material:
        o["materialSlot"] = o.active_material.name
    if o.type == "MESH":
        for poly in o.data.polygons:
            poly.use_smooth = True
print("Shell tris:", sum(len(p.vertices) - 2 for p in shoe.data.polygons))
bpy.ops.export_scene.gltf(
    filepath=DST,
    export_format="GLB",
    export_extras=True,
    export_normals=True,
    export_materials="EXPORT",
    export_apply=True,
    export_yup=True,
)
print("Wrote", DST)
