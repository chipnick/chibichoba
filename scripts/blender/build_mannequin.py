"""
Build assets/blender/mannequin.blend from the engine's mannequin export.

  npm run assets:mannequin
  (= npx tsx scripts/export-mannequin.ts, then this script through
     scripts/blender/run.ts; optional: -- --render out_dir)

Layout of the .blend (scene units: millimetres, Z up, front -Y, exactly the
engine frame):

  Mannequin/      Mannequin_pocket, Mannequin_free: one fused, smooth body per
                  arm pose (voxel remesh of the engine parts)
  Mannequin parts (hidden): the raw engine parts the bodies were fused from
  Sockets/        empties HEAD_SOCKET, NECK_SOCKET, HAIR_SOCKET, WAIST_SOCKET,
                  BASE_SOCKET at the engine's attachment points
  Landmarks/      empties LM_<name> (chin, eye line, hems, joints, ...)
  Head, Face, Hair, Clothing, Body, Bottoms, Shoes, Accessories, Base:
                  one collection per component category for the kit

After saving, the empties are read back and written to
assets/blender/mannequin/sockets.blender.json; src/tests/kit.test.ts checks
them against the live engine (<= 0.3 mm).
"""
import json
import os
import sys

import bmesh
import bpy

ROOT = os.getcwd()
SRC = os.path.join(ROOT, "assets/blender/mannequin")
BLEND = os.path.join(ROOT, "assets/blender/mannequin.blend")
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
RENDER = argv[argv.index("--render") + 1] if "--render" in argv else None
VOXEL = 0.2  # mm

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0  # no .blend1 backups
scene = bpy.context.scene
# NOTE: millimetre scene units are set only right before saving. With
# scale_length = 0.001 the glTF importer scales everything by 1000, and a
# voxel remesh of that exhausts the machine's memory (this crashed the
# workstation twice). Any later import into the saved .blend has the same
# trap: import first, or divide by 1000.
MAX_SIZE = 200.0  # mm; the whole figure is ~92 mm
MAX_VOXELS = 30e6


def guard(ob, voxel):
    """Refuse to remesh anything that is not figurine-sized."""
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    dims = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    cells = (dims[0] / voxel + 2) * (dims[1] / voxel + 2) * (dims[2] / voxel + 2)
    if max(dims) > MAX_SIZE or cells > MAX_VOXELS:
        raise SystemExit(
            f"Refusing to remesh {ob.name}: size {[round(d, 1) for d in dims]} mm, "
            f"~{cells:.2e} voxels (limits {MAX_SIZE} mm, {MAX_VOXELS:.0e})"
        )

landmarks = json.load(open(os.path.join(SRC, "landmarks.json")))


def collection(name, parent=None, hide=False):
    c = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    if hide:
        bpy.context.view_layer.layer_collection.children[name].exclude = False
        c.hide_viewport = True
        c.hide_render = True
    return c


man = collection("Mannequin")
raw = collection("Mannequin parts", hide=True)
sockets = collection("Sockets")
marks = collection("Landmarks")
kit = {name: collection(name) for name in (
    "Head", "Face", "Hair", "Clothing", "Body", "Bottoms", "Shoes", "Accessories", "Base")}

# ---- Import the engine parts ---------------------------------------------------
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, "mannequin.glb"))
parts = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
for o in list(bpy.data.objects):
    if o not in before and o.type != "MESH":
        bpy.data.objects.remove(o)
for o in parts:
    for c in o.users_collection:
        c.objects.unlink(o)
    raw.objects.link(o)
    o.data.name = o.name


def fused(name, keep):
    """Join the selected parts with bmesh, then voxel remesh + smooth."""
    bm = bmesh.new()
    for o in parts:
        if keep(o.name):
            m = o.data.copy()
            m.transform(o.matrix_world)
            bm.from_mesh(m)
            bpy.data.meshes.remove(m)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    man.objects.link(ob)
    guard(ob, VOXEL)
    rem = ob.modifiers.new("Remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = VOXEL
    sm = ob.modifiers.new("Smooth", "CORRECTIVE_SMOOTH")
    sm.factor = 0.5
    sm.iterations = 6
    sm.use_only_smooth = True
    dec = ob.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.4  # ~150k triangles per pose: plenty for sculpting over
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    baked = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.clear()
    old = ob.data
    ob.data = baked
    bpy.data.meshes.remove(old)
    baked.name = name
    for p in baked.polygons:
        p.use_smooth = True
    return ob


body = lambda n: n.startswith(("Torso", "Neck", "Head", "Ear", "Leg", "Foot", "Ankle"))
m_pocket = fused("Mannequin_pocket", lambda n: body(n) or n.startswith(("Arm pocket", "Hand pocket")))
m_free = fused("Mannequin_free", lambda n: body(n) or n.startswith(("Arm free", "Hand free")))
m_free.hide_set(True)  # one pose visible at a time; both are saved
plinth = next(o for o in parts if o.name.startswith("Plinth"))
raw.objects.unlink(plinth)
kit["Base"].objects.link(plinth)

# ---- Sockets and landmarks as empties -------------------------------------------
def empty(name, co, coll, size):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.empty_display_size = size
    e.location = co
    coll.objects.link(e)
    return e


for k, co in landmarks["sockets"].items():
    empty(k, co, sockets, 3.0)
for k, co in landmarks["landmarks"].items():
    empty("LM_" + k, co, marks, 1.2)

# Display units only: 1 Blender unit = 1 mm (geometry is not touched).
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 0.001
scene.unit_settings.length_unit = "MILLIMETERS"
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)

# ---- Read the saved positions back for the socket test ------------------------
bpy.ops.wm.open_mainfile(filepath=BLEND)
out = {
    "blend": "assets/blender/mannequin.blend",
    "sockets": {},
    "landmarks": {},
    "bodies": {},
}
for o in bpy.data.objects:
    if o.type == "EMPTY":
        key = "landmarks" if o.name.startswith("LM_") else "sockets"
        name = o.name[3:] if key == "landmarks" else o.name
        out[key][name] = [round(x, 4) for x in o.matrix_world.translation]
    elif o.name.startswith("Mannequin_"):
        xs = [o.matrix_world @ v.co for v in o.data.vertices]
        out["bodies"][o.name] = {
            "triangles": sum(len(p.vertices) - 2 for p in o.data.polygons),
            "min": [round(min(p[i] for p in xs), 3) for i in range(3)],
            "max": [round(max(p[i] for p in xs), 3) for i in range(3)],
        }
json.dump(out, open(os.path.join(SRC, "sockets.blender.json"), "w"), indent=1)
print("Saved", BLEND, "|", {k: v["triangles"] for k, v in out["bodies"].items()})

# ---- Optional preview renders ----------------------------------------------------
if RENDER:
    import math
    from mathutils import Matrix, Vector

    os.makedirs(RENDER, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "SINGLE"
    scene.display.shading.single_color = (0.80, 0.70, 0.62)
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 560, 900
    scene.world = bpy.data.worlds.new("w")
    scene.world.color = (0.93, 0.93, 0.9)
    for pose in ("Mannequin_pocket", "Mannequin_free"):
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.hide_render = not (o.name == pose or o.name.startswith("Plinth"))
        for view, deg in (("front", 0), ("side", 90), ("34", 35)):
            cd = bpy.data.cameras.new(view)
            cd.type = "ORTHO"
            cd.ortho_scale = 100
            cam = bpy.data.objects.new(view, cd)
            scene.collection.objects.link(cam)
            a = math.radians(deg)
            d = Vector((math.sin(a), -math.cos(a), 0))
            centre = Vector((0, 0, 46))
            cam.location = centre + d * 300
            fwd = -d
            up = Vector((0, 0, 1))
            right = fwd.cross(up).normalized()
            up = right.cross(fwd).normalized()
            cam.rotation_mode = "QUATERNION"
            cam.rotation_quaternion = Matrix((right, up, -fwd)).transposed().to_quaternion()
            cd.clip_end = 1000
            scene.camera = cam
            scene.render.filepath = os.path.join(RENDER, f"{pose}-{view}.png")
            bpy.ops.render.render(write_still=True)
