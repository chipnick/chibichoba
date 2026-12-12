"""
Build the kit heads (engine 8, kit phase 3): assets/blender/heads.blend and
exports/heads/<shape>-<ears|plain>.glb from assets/blender/heads/*.glb.

  npm run assets:heads   (export-heads.ts -> this script -> import-heads.ts)

For every face shape and ear mode:
  1. join the engine head and ears, voxel remesh (fuses the ears into the
     skull as one smooth surface), light smoothing, decimate to ~60-70k tris;
  2. check that the face did not move: the remeshed surface must stay within
     MAX_DEV of the engine head wherever the face overlays sit (front half,
     away from the ears), because eyes, brows, nose and mouth are built on
     the engine surface;
  3. export with export_yup=False (engine frame: mm, Z up, front -Y).

Scene units are set to millimetres only right before saving: with
scale_length = 0.001 the glTF importer scales imports by 1000, and a voxel
remesh of that exhausts the machine's memory. Every remesh is guarded.
"""
import glob
import json
import os
import sys

import bmesh
import bpy
from mathutils.bvhtree import BVHTree

ROOT = os.getcwd()
SRC = os.path.join(ROOT, "assets/blender/heads")
OUT = os.path.join(ROOT, "exports/heads")
BLEND = os.path.join(ROOT, "assets/blender/heads.blend")
VOXEL = 0.1  # mm
MAX_SIZE, MAX_VOXELS = 60.0, 30e6
MAX_DEV, P95_DEV = 0.12, 0.05  # mm, on the face region
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
skin = bpy.data.materials.new("skin")
skin.diffuse_color = (0.95, 0.79, 0.65, 1)
report = {}


def guard(ob):
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    dims = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    cells = 1.0
    for d in dims:
        cells *= d / VOXEL + 2
    if max(dims) > MAX_SIZE or cells > MAX_VOXELS:
        raise SystemExit(f"Refusing to remesh {ob.name}: {[round(d, 1) for d in dims]} mm, ~{cells:.2e} voxels")


for path in sorted(glob.glob(os.path.join(SRC, "*.glb"))):
    name = os.path.splitext(os.path.basename(path))[0]  # e.g. classic-chibi-ears
    shape, mode = name.rsplit("-", 1)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    parts = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    for o in [o for o in bpy.data.objects if o not in before and o.type != "MESH"]:
        bpy.data.objects.remove(o)
    head = next(o for o in parts if o.name.startswith("Sculpted head"))
    # Reference surface for the deviation check (engine head only, no ears).
    ref = head.data.copy()
    ref.transform(head.matrix_world)
    bm = bmesh.new()
    bm.from_mesh(ref)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    bpy.data.meshes.remove(ref)
    # Join head + ears.
    bm = bmesh.new()
    for o in parts:
        m = o.data.copy()
        m.transform(o.matrix_world)
        bm.from_mesh(m)
        bpy.data.meshes.remove(m)
    me = bpy.data.meshes.new(f"head_{shape}_{mode}")
    bm.to_mesh(me)
    bm.free()
    for o in parts:
        bpy.data.objects.remove(o)
    coll = bpy.data.collections.get(shape) or bpy.data.collections.new(shape)
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    ob = bpy.data.objects.new(f"head_{shape}_{mode}", me)
    coll.objects.link(ob)
    guard(ob)
    rem = ob.modifiers.new("Remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = VOXEL
    sm = ob.modifiers.new("Smooth", "CORRECTIVE_SMOOTH")
    sm.factor = 0.5
    sm.iterations = 4
    sm.use_only_smooth = True
    dec = ob.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.1
    dg = bpy.context.evaluated_depsgraph_get()
    baked = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = baked
    bpy.data.meshes.remove(old)
    baked.name = ob.name
    for p in baked.polygons:
        p.use_smooth = True
    baked.materials.append(skin)
    # Deviation on the face (front half, inside |x| < 0.6 * half width, i.e. clear of the ears).
    xs = [v.co.x for v in baked.vertices]
    half = (max(xs) - min(xs)) / 2
    devs = []
    for v in baked.vertices:
        if v.co.y < -2.0 and abs(v.co.x) < 0.6 * half:
            hit = tree.find_nearest(v.co)
            if hit[0] is not None:
                devs.append(hit[3])
    devs.sort()
    p95 = devs[int(len(devs) * 0.95)] if devs else 0.0
    worst = devs[-1] if devs else 0.0
    tris = sum(len(p.vertices) - 2 for p in baked.polygons)
    report[name] = dict(triangles=tris, face_samples=len(devs), dev_p95=round(p95, 4), dev_max=round(worst, 4))
    print(f"{name}: {tris} tris, face deviation p95 {p95:.3f} mm, max {worst:.3f} mm", flush=True)
    if worst > MAX_DEV or p95 > P95_DEV:
        raise SystemExit(f"{name}: the face moved too far from the engine surface")
    # Export this head alone, in the engine frame.
    for o in bpy.data.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, name + ".glb"),
        export_format="GLB",
        use_selection=True,
        export_yup=False,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
    )

scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 0.001
scene.unit_settings.length_unit = "MILLIMETERS"
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
json.dump(report, open(os.path.join(SRC, "build-report.json"), "w"), indent=1)
print("Saved", BLEND)
