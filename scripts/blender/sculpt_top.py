"""
Sculpt pass for a top template (engine 7 asset pipeline).

Run headless:
  blender --background --factory-startup --python scripts/blender/sculpt_top.py -- \
      exports/templates/top-jacket.glb exports/sculpted/top-jacket.glb jacket

What it does to the procedural template (socket frame: mm, waist at z = 0,
front -Y, Z up):

1. Welds the garment shell (body + sleeves) into ONE continuous surface with a
   voxel remesh, so the armhole reads as sewn fabric instead of a tube pushed
   into a torso.
2. Sculpts fabric behaviour as a displacement along the normal:
   - drag folds from the armpit towards the pockets (hands-in-pocket pose),
   - compression folds in the crook of the elbow and spiral folds on the sleeve,
   - soft blousing folds over the hem at the back,
   - a low-frequency "hand-made" undulation that breaks perfect symmetry.
3. Relaxes the result (smooth + corrective smooth) and decimates to a budget.

Trims (zipper, collar, cuffs, hem rib, pockets, patches) are kept as authored,
so crisp detail is not lost in the remesh. Every output mesh stays a closed
solid; `npm run assets:import` re-validates the union before registering it.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Vector, noise

argv = sys.argv[sys.argv.index("--") + 1 :]
SRC, DST = argv[0], argv[1]
RECIPE = argv[2] if len(argv) > 2 else "jacket"

# Per-garment settings: which parts form the shell and how strong the folds are.
RECIPES = {
    "jacket": dict(shell=("body", "sleeve"), drag=0.30, elbow=0.32, spiral=0.16, blouse=0.20, soft=0.10, pocket=True),
    "hoodie": dict(shell=("body", "sleeve"), drag=0.30, elbow=0.34, spiral=0.18, blouse=0.24, soft=0.12, pocket=True),
    "bomber": dict(shell=("body", "sleeve"), drag=0.30, elbow=0.34, spiral=0.18, blouse=0.26, soft=0.10, pocket=True),
    "sweater": dict(shell=("body", "sleeve"), drag=0.16, elbow=0.28, spiral=0.14, blouse=0.18, soft=0.09, pocket=False),
    "cardigan": dict(shell=("body", "sleeve"), drag=0.16, elbow=0.28, spiral=0.14, blouse=0.18, soft=0.09, pocket=False),
    "long-sleeve tee": dict(shell=("body", "sleeve"), drag=0.14, elbow=0.26, spiral=0.12, blouse=0.14, soft=0.08, pocket=False),
    "shirt": dict(shell=("body", "sleeve"), drag=0.14, elbow=0.30, spiral=0.14, blouse=0.22, soft=0.08, pocket=False),
    # Stiff denim: fewer, broader folds.
    "denim jacket": dict(shell=("body", "sleeve"), drag=0.20, elbow=0.30, spiral=0.12, blouse=0.16, soft=0.08, pocket=False),
    # Short sleeves end above the elbow: no elbow folds, a little sleeve twist.
    "t-shirt": dict(shell=("body", "sleeve"), drag=0.14, elbow=0.0, spiral=0.08, blouse=0.14, soft=0.08, pocket=False),
    "polo": dict(shell=("body", "sleeve"), drag=0.14, elbow=0.0, spiral=0.08, blouse=0.14, soft=0.08, pocket=False),
    # Sleeveless: the body alone (the vest's inner sleeves are a trim layer).
    "tank top": dict(shell=("body",), drag=0.10, elbow=0.0, spiral=0.0, blouse=0.14, soft=0.08, pocket=False),
    "vest": dict(shell=("body",), drag=0.10, elbow=0.0, spiral=0.0, blouse=0.16, soft=0.08, pocket=False),
    # Engine 8 catalog expansion.
    "turtleneck": dict(shell=("body", "sleeve"), drag=0.16, elbow=0.28, spiral=0.14, blouse=0.18, soft=0.09, pocket=False),
    "zip hoodie": dict(shell=("body", "sleeve"), drag=0.30, elbow=0.34, spiral=0.18, blouse=0.24, soft=0.12, pocket=True),
    # Stiff wool: broad, few folds.
    "peacoat": dict(shell=("body", "sleeve"), drag=0.22, elbow=0.28, spiral=0.12, blouse=0.14, soft=0.08, pocket=True),
    "puff blouse": dict(shell=("body", "sleeve"), drag=0.12, elbow=0.0, spiral=0.06, blouse=0.12, soft=0.07, pocket=False),
}
R = RECIPES[RECIPE]
VOXEL = 0.09  # mm; fine enough to keep the procedural cable/fold relief
TARGET_TRIS = 120000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]


# glTF import turns the template's Z-up into Blender's: template (x, y, z) is
# Blender (x, -z, y). Work in template coordinates throughout.
def tpl(v):
    return Vector((v.x, v.z, -v.y))


def blend(v):
    return Vector((v.x, -v.z, v.y))


def is_shell(o):
    n = o.name.lower()
    return any(k in n for k in R["shell"]) and "cuff" not in n and "pocket" not in n


shell = [o for o in meshes if is_shell(o)]
if not shell:
    raise SystemExit("No shell parts matched " + str(R["shell"]))
# Only weld parts cut from the body's own fabric; a differently coloured layer
# (e.g. inner sleeves in the trim colour) must keep its material slot.
body_part = next((o for o in shell if "body" in o.name.lower()), shell[0])
shell = [o for o in shell if o.active_material == body_part.active_material]
shell.sort(key=lambda o: o is not body_part)
print("Shell parts:", [o.name for o in shell])

# Sleeve axes (template space) from the sleeve meshes before they are merged:
# a polyline through slice centroids from shoulder to cuff.
sleeve_axes = []
for o in shell:
    if "sleeve" not in o.name.lower():
        continue
    pts = [tpl(o.matrix_world @ v.co) for v in o.data.vertices]
    top = max(pts, key=lambda p: p.z)
    # Order by distance from the shoulder end and average in bins.
    pts.sort(key=lambda p: (p - top).length)
    n = 14
    step = max(1, len(pts) // n)
    axis = []
    for i in range(0, len(pts), step):
        chunk = pts[i : i + step]
        c = sum(chunk, Vector()) / len(chunk)
        axis.append(c)
    sleeve_axes.append(axis)

# Details sewn onto the shell (pockets, zipper, patches, hood...): the sculpt
# fades to zero under them so they stay flush instead of floating or sinking.
from mathutils import kdtree

details = [o for o in meshes if o not in shell]
detail_pts = [tpl(o.matrix_world @ v.co) for o in details for v in o.data.vertices]
detail_tree = kdtree.KDTree(max(1, len(detail_pts)))
for i, q in enumerate(detail_pts):
    detail_tree.insert(q, i)
detail_tree.balance()
CLEAR = 1.6  # mm: full sculpt beyond this distance from any detail


def detail_mask(p):
    if not detail_pts:
        return 1.0
    _, _, dist = detail_tree.find(p)
    x = min(1.0, max(0.0, (dist - 0.4) / (CLEAR - 0.4)))
    return x * x * (3 - 2 * x)


name, material = shell[0].name, shell[0].active_material
bpy.ops.object.select_all(action="DESELECT")
for o in shell:
    o.select_set(True)
bpy.context.view_layer.objects.active = shell[0]
bpy.ops.object.join()
garment = bpy.context.view_layer.objects.active
garment.name = name

# 1. One continuous shell.
# Guard: a top is ~35 mm across. If the scene units ever scale the import
# (scale_length = 0.001 multiplies glTF imports by 1000), a 0.09 mm voxel
# remesh would exhaust the machine's memory, so refuse instead.
_pts = [garment.matrix_world @ v.co for v in garment.data.vertices]
_dims = [max(p[i] for p in _pts) - min(p[i] for p in _pts) for i in range(3)]
_cells = (_dims[0] / VOXEL + 2) * (_dims[1] / VOXEL + 2) * (_dims[2] / VOXEL + 2)
if max(_dims) > 120 or _cells > 60e6:
    raise SystemExit(f"Refusing to remesh: size {[round(d, 1) for d in _dims]} mm, ~{_cells:.2e} voxels")
rm = garment.modifiers.new("remesh", "REMESH")
rm.mode = "VOXEL"
rm.voxel_size = VOXEL
rm.adaptivity = 0.0
rm.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier=rm.name)

# Light relax so the voxel steps disappear before sculpting.
sm = garment.modifiers.new("relax", "SMOOTH")
sm.factor = 0.5
sm.iterations = 4
bpy.ops.object.modifier_apply(modifier=sm.name)


# 2. Fabric sculpt as a displacement field in template space.
def ridge(x):
    """Cloth fold profile in [0, 1]: broad rounded crests, pinched valleys
    (fabric bunches outward and creases inward)."""
    return abs(math.cos(x / 2)) ** 0.8


def gauss(d, w):
    return math.exp(-((d / w) ** 2))


def axis_coord(p, axis):
    """(t in 0..1 along the sleeve, distance to axis, nearest point, local dir)."""
    best = (1e9, 0.0, axis[0], Vector((0, 0, -1)))
    total = sum((axis[i + 1] - axis[i]).length for i in range(len(axis) - 1)) or 1
    run = 0.0
    for i in range(len(axis) - 1):
        a, b = axis[i], axis[i + 1]
        ab = b - a
        L = ab.length or 1e-6
        u = max(0.0, min(1.0, (p - a).dot(ab) / (L * L)))
        q = a + ab * u
        d = (p - q).length
        if d < best[0]:
            best = (d, (run + u * L) / total, q, ab / L)
        run += L
    return best[1], best[0], best[2], best[3]


zs = [tpl(garment.matrix_world @ v.co).z for v in garment.data.vertices]
zmin, zmax = min(zs), max(zs)
H = zmax - zmin

bm = bmesh.new()
bm.from_mesh(garment.data)
bm.normal_update()
mw = garment.matrix_world
offsets = []
for v in bm.verts:
    p = tpl(mw @ v.co)
    nrm = tpl((mw.to_3x3() @ v.normal)).normalized()
    side = 1 if p.x >= 0 else -1
    zr = (p.z - zmin) / H  # 0 at hem, 1 at the neck
    d = 0.0

    # Sleeve folds.
    on_sleeve = 0.0
    for axis in sleeve_axes:
        if (axis[0].x >= 0) != (p.x >= 0):
            continue
        t, dist, q, tang = axis_coord(p, axis)
        if dist < 6.0:
            # Smooth fade at the sleeve edge: a hard switch read as a seam line.
            fade = 1.0 - min(1.0, max(0.0, dist - 3.6) / 2.4)
            fade = fade * fade * (3 - 2 * fade)
            on_sleeve = max(on_sleeve, fade)
            # Inside of the bend: the side of the sleeve facing the body/front.
            radial = (p - q)
            radial -= tang * radial.dot(tang)
            if radial.length > 1e-6:
                radial.normalize()
            inner = max(0.0, radial.dot(Vector((-side, -0.6, 0)).normalized()))
            # Compression folds stacked around the elbow (t ~ 0.55).
            elbow = gauss(t - 0.56, 0.16)
            d += fade * R["elbow"] * elbow * (0.35 + 0.65 * inner) * ridge(t * 38 + 2.0 * noise.noise(p * 0.4))
            # Long spiral folds down the upper sleeve and forearm.
            ang = math.atan2(radial.y, radial.x)
            d += fade * R["spiral"] * (1 - elbow) * gauss(t - 0.4, 0.35) * ridge(ang * 2 + t * 14)
    body = 1.0 - on_sleeve

    if body > 0:
        front = max(0.0, -nrm.y)
        back = max(0.0, nrm.y)
        # Drag folds: from the armpit down and forward towards the pocket.
        if R["pocket"]:
            armpit = Vector((side * 9.5, 0.0, zmax - 6.5))
            pocket = Vector((side * 7.0, -6.0, zmin + 7.0))
            dirv = (pocket - armpit).normalized()
            rel = p - armpit
            along = rel.dot(dirv)
            perp = (rel - dirv * along)
            span = (pocket - armpit).length
            if -1 < along < span + 1:
                w = gauss(perp.length, 3.6) * math.sin(math.pi * max(0.0, min(1.0, along / span)))
                d += R["drag"] * w * (0.4 + 0.6 * front) * ridge(perp.length * 3.2 + 0.8 * noise.noise(p * 0.3))
        else:
            # Relaxed arms: soft vertical drape folds under the armpit.
            d += R["drag"] * gauss(abs(p.x) - 8.5, 2.0) * gauss(zr - 0.55, 0.25) * ridge(p.z * 1.4 + p.y * 0.8)
        # Blousing over the hem band at the back and sides.
        d += R["blouse"] * gauss(zr - 0.12, 0.08) * (0.3 + 0.7 * back) * ridge(math.atan2(p.y, p.x) * 9 + noise.noise(p * 0.5))
    # Whole garment: low-frequency undulation, never symmetric.
    d += R["soft"] * noise.noise(p * 0.22 + Vector((3.1, 7.7, 1.3)))
    offsets.append(d * detail_mask(p))

for v, d in zip(bm.verts, offsets):
    v.co += v.normal * d
bm.to_mesh(garment.data)
bm.free()

# 3. Relax the sculpt into soft cloth and decimate to budget.
cs = garment.modifiers.new("cloth-relax", "SMOOTH")
cs.factor = 0.5
cs.iterations = 3
bpy.ops.object.modifier_apply(modifier=cs.name)
tris = sum(len(p.vertices) - 2 for p in garment.data.polygons)
if tris > TARGET_TRIS:
    dc = garment.modifiers.new("budget", "DECIMATE")
    dc.ratio = TARGET_TRIS / tris
    dc.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dc.name)
# Decimation can leave a tiny hole or a pinched edge (the shell must stay one
# closed solid for printing): the shared kit cleanup welds below 5 um, cuts
# out pinches, fills holes and fixes the winding (the old local loop only
# filled holes and refused the peacoat over one pinched edge). Refuse to
# export if anything is left.
import os  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_cleanup import close_shell  # noqa: E402

_b = bmesh.new()
_b.from_mesh(garment.data)
_flat, _bad_e, _bad_v = close_shell(_b)
_b.to_mesh(garment.data)
_b.free()
if _flat or _bad_e or _bad_v:
    raise SystemExit(
        f"Garment shell is not closed after cleanup: {len(_bad_e)} bad edges, "
        f"{len(_bad_v)} bad verts, {len(_flat)} flat faces"
    )
garment.data.materials.clear()
garment.data.materials.append(material)
garment["materialSlot"] = material.name
for o in bpy.context.scene.objects:
    if o.type == "MESH" and o.active_material:
        o["materialSlot"] = o.active_material.name
    if o.type == "MESH":
        for poly in o.data.polygons:
            poly.use_smooth = True

print("Garment tris:", sum(len(p.vertices) - 2 for p in garment.data.polygons))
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
