"""
Kit pass for head accessories, carried extras and plinths (engine 8, kit phase 7).

Run headless:
  blender --background --factory-startup --python scripts/blender/kit_pass.py -- \
      assets/blender/accessories/hat-classic-chibi.glb exports/accessories/hat-classic-chibi.glb hat

Templates are stored raw (Z up) in their socket frame (scripts/export-accessories.ts).
Parts that share a material are welded into one solid with a voxel remesh, so
a frame, a knit, a bag or a strap reads (and prints) as one piece instead of
tubes pushed into each other; then a light relax, a triangle budget and the
shared shell cleanup (kit_cleanup.py). Parts in another material stay
separate (a press stud, a pom-pom of a contrasting knit). Plinths are an
exact extrusion and pass through unchanged apart from the cleanup.
"""
import math
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_cleanup import close_shell  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :]
SRC, DST, MODE = argv[0], argv[1], argv[2]
# voxel (mm), relax iterations, triangle budget per welded solid; None = no remesh.
MODES = {
    "glasses": (0.035, 1, 30000),
    "round glasses": (0.035, 1, 30000),
    "hat": (0.06, 1, 80000),
    "cap": (0.05, 2, 50000),
    "beard": (0.05, 2, 50000),
    "sunglasses": (0.035, 1, 30000),
    "bucket hat": (0.06, 1, 70000),
    "beret": (0.06, 1, 60000),
    "scarf": (0.06, 2, 60000),
    "backpack": (0.05, 2, 50000),
    "crossbody bag": (0.05, 2, 40000),
    "circular": None,
    "rounded rectangle": None,
}
if MODE not in MODES:
    raise SystemExit(f"Unknown kit pass mode {MODE!r}")
SETTINGS = MODES[MODE]
# Parts kept as their own solid even when they share a material: a cap's
# brim is a stiff separate piece, and welding it into the crown at a grazing
# angle leaves pinches the cleanup cannot close.
KEEP = {"cap": ("brim",), "sunglasses": ("lens",)}.get(MODE, ())

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
groups = {}
for o in meshes:
    key = o.active_material.name if o.active_material else ""
    if any(k in o.name.lower() for k in KEEP):
        key += "|" + o.name
    groups.setdefault(key, []).append(o)


def area(o):
    return sum(p.area for p in o.data.polygons)


solids = []
for material, objs in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    solid = bpy.context.view_layer.objects.active
    solids.append(solid)
    # Kept parts (a cap brim) are clean authored slabs: only the cleanup.
    if SETTINGS is None or "|" in material:
        continue
    voxel, relax, budget = SETTINGS
    # Guards: a mis-scaled import (e.g. x1000) must never reach the remesher,
    # and the voxel grows with the surface so a big part stays within ~25 M
    # surface voxels.
    dims = solid.dimensions
    if max(dims) > 120:
        raise SystemExit(f"Refusing to remesh {solid.name}: {tuple(round(d, 1) for d in dims)} mm")
    voxel = max(voxel, math.sqrt(area(solid) / 25e6))
    rm = solid.modifiers.new("remesh", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = voxel
    rm.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier=rm.name)
    if relax:
        sm = solid.modifiers.new("relax", "SMOOTH")
        sm.factor = 0.5
        sm.iterations = relax
        bpy.ops.object.modifier_apply(modifier=sm.name)
    tris = sum(len(p.vertices) - 2 for p in solid.data.polygons)
    if tris > budget:
        dc = solid.modifiers.new("budget", "DECIMATE")
        dc.ratio = budget / tris
        dc.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dc.name)
    print(f"{solid.name}: voxel {voxel:.3f}, {sum(len(p.vertices) - 2 for p in solid.data.polygons)} tris")

for solid in solids:
    b = bmesh.new()
    b.from_mesh(solid.data)
    flat, bad_e, bad_v = close_shell(b)
    b.to_mesh(solid.data)
    b.free()
    if flat or bad_e or bad_v:
        raise SystemExit(
            f"{solid.name} is not closed after cleanup: {len(flat)} flat faces, "
            f"{len(bad_e)} bad edges, {len(bad_v)} bad vertices"
        )
    if solid.active_material:
        solid["materialSlot"] = solid.active_material.name
    for poly in solid.data.polygons:
        poly.use_smooth = True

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
