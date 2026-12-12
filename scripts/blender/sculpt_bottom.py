"""
Sculpt pass for a bottoms template (engine 8, kit phase 6).

Run headless:
  blender --background --factory-startup --python scripts/blender/sculpt_bottom.py -- \
      assets/blender/bottoms/jeans-loose.glb exports/bottoms/jeans-loose.glb jeans

Template frame (as written by scripts/export-lower.ts): mm, waist at z = 0,
front -Y, Z up, stored raw in the GLB (the importer reads it as Y-up, so
template (x, y, z) is Blender (x, -z, y); export_yup turns it back).

What it does:
1. Welds the fabric shell (pelvic yoke + both legs, or the skirt) into ONE
   continuous surface with a voxel remesh: the crotch reads as sewn cloth and
   baggy legs that press together fuse like on the reference statuette.
2. Sculpts fabric behaviour as a displacement along the normal, per leg:
   compression folds at the knee (front) and behind it, long diagonal drag
   folds down the thigh, the "break" where the leg stacks over the hem or
   turn-up, and a low-frequency hand-made undulation.
3. Relaxes, decimates to a budget and closes the shell.

Trims (turn-ups, waistband details, pockets, loops, buttons, belt, socks)
are kept as authored. The sculpt fades to zero near them so they stay flush.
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
STYLE = argv[2] if len(argv) > 2 else "jeans"

# A few deliberate folds, like a sculptor would cut them (the reference has
# big soft volumes and a handful of deep creases, not rows of ripples):
#   knee  - one compression crease across the front of the knee, bulging
#           above and below;
#   drag  - two long diagonal creases from the inner thigh to the outer knee;
#   brk   - the roll where the leg stacks over the hem / turn-up;
#   back  - two short creases behind the knee;
#   soft  - a low-frequency hand-made undulation.
# Values are crease depths in mm; brk_at is how far above the leg end the
# stack sits (the jeans turn-up top is 3.1 mm above it).
RECIPES = {
    "jeans": dict(knee=0.45, drag=0.36, brk=0.55, back=0.32, soft=0.12, brk_at=3.1),
    "pants": dict(knee=0.22, drag=0.18, brk=0.32, back=0.18, soft=0.07, brk_at=0.4),
    "cargo": dict(knee=0.36, drag=0.28, brk=0.42, back=0.26, soft=0.11, brk_at=0.4),
    "wide-leg": dict(knee=0.16, drag=0.26, brk=0.18, back=0.14, soft=0.09, brk_at=0.3),
    "joggers": dict(knee=0.32, drag=0.24, brk=0.5, back=0.26, soft=0.1, brk_at=0.6),
    "leggings": dict(knee=0.08, drag=0.0, brk=0.14, back=0.08, soft=0.03, brk_at=0.4),
    "shorts": dict(knee=0.0, drag=0.2, brk=0.0, back=0.0, soft=0.08, brk_at=0.0),
    "denim shorts": dict(knee=0.0, drag=0.18, brk=0.0, back=0.0, soft=0.08, brk_at=0.0),
    "skirt": dict(knee=0.0, drag=0.0, brk=0.0, back=0.0, soft=0.06, brk_at=0.0),
    # Engine 8 catalog expansion.
    "mini skirt": dict(knee=0.0, drag=0.0, brk=0.0, back=0.0, soft=0.05, brk_at=0.0),
    "palazzo": dict(knee=0.1, drag=0.22, brk=0.12, back=0.1, soft=0.09, brk_at=0.3),
    "bermuda": dict(knee=0.0, drag=0.2, brk=0.0, back=0.0, soft=0.08, brk_at=0.0),
}
R = RECIPES[STYLE]
VOXEL = 0.09
TARGET_TRIS = 110000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]


def tpl(v):
    return Vector((v.x, v.z, -v.y))


def is_shell(o):
    n = o.name.lower()
    if any(k in n for k in ("cuff", "pocket", "loop", "button", "belt", "buckle", "sock", "drawstring", "waistband")):
        return False
    return "yoke" in n or "inseam" in n or " leg" in n or n.startswith("leg") or "skirt" in n


shell = [o for o in meshes if is_shell(o)]
if not shell:
    raise SystemExit("No fabric shell parts found")
main = next((o for o in shell if "yoke" in o.name.lower() or "skirt" in o.name.lower()), shell[0])
# Weld only the bottoms' own fabric (bare skin legs belong to the body).
shell = [o for o in shell if o.active_material == main.active_material]
shell.sort(key=lambda o: o is not main)
print("Shell parts:", [o.name for o in shell])

# Leg axes (template space): slice centroids of each leg mesh, top to hem.
legs = []
for o in shell:
    if " leg" not in o.name.lower():
        continue
    pts = [tpl(o.matrix_world @ v.co) for v in o.data.vertices]
    ztop, zbot = max(p.z for p in pts), min(p.z for p in pts)
    n = 24
    axis = []
    for i in range(n + 1):
        z = ztop - (ztop - zbot) * i / n
        band = [p for p in pts if abs(p.z - z) < (ztop - zbot) / n]
        if band:
            # Centre of the section's extent (robust to uneven vertex density).
            xs, ys = [p.x for p in band], [p.y for p in band]
            axis.append(Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, z)))
    side = 1 if sum(p.x for p in pts) > 0 else -1
    legs.append(dict(side=side, axis=axis, top=ztop, bot=zbot))
print("Legs:", [(l["side"], round(l["top"], 1), round(l["bot"], 1)) for l in legs])

details = [o for o in meshes if o not in shell]
detail_pts = [tpl(o.matrix_world @ v.co) for o in details for v in o.data.vertices]
detail_tree = kdtree.KDTree(max(1, len(detail_pts)))
for i, q in enumerate(detail_pts):
    detail_tree.insert(q, i)
detail_tree.balance()
CLEAR = 1.4


def detail_mask(p):
    if not detail_pts:
        return 1.0
    _, _, dist = detail_tree.find(p)
    x = min(1.0, max(0.0, (dist - 0.35) / (CLEAR - 0.35)))
    return x * x * (3 - 2 * x)


name, material = shell[0].name, shell[0].active_material
bpy.ops.object.select_all(action="DESELECT")
for o in shell:
    o.select_set(True)
bpy.context.view_layer.objects.active = shell[0]
bpy.ops.object.join()
garment = bpy.context.view_layer.objects.active
garment.name = name

# 1. One continuous shell. Guard against a mis-scaled import (a figure's
# bottoms are ~30 x 20 x 45 mm): never remesh something huge.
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
sm = garment.modifiers.new("relax", "SMOOTH")
sm.factor = 0.5
sm.iterations = 4
bpy.ops.object.modifier_apply(modifier=sm.name)


# 2. Fabric sculpt.
def ridge(x):
    """Cloth fold profile in [0, 1]: broad rounded crests, pinched valleys."""
    return abs(math.cos(x / 2)) ** 0.8


def gauss(d, w):
    return math.exp(-((d / w) ** 2))


def leg_coord(p, leg):
    """(t 0..1 from the leg top to its hem, radial unit vector in xy)."""
    axis = leg["axis"]
    z = p.z
    if z >= axis[0].z:
        c = axis[0]
    elif z <= axis[-1].z:
        c = axis[-1]
    else:
        i = 0
        while axis[i + 1].z > z:
            i += 1
        a, b = axis[i], axis[i + 1]
        c = a.lerp(b, (a.z - z) / max(1e-6, a.z - b.z))
    t = (leg["top"] - z) / max(1e-6, leg["top"] - leg["bot"])
    radial = Vector((p.x - c.x, p.y - c.y, 0))
    if radial.length > 1e-6:
        radial.normalize()
    return t, radial


bm = bmesh.new()
bm.from_mesh(garment.data)
bm.normal_update()
mw = garment.matrix_world
offsets = []
for v in bm.verts:
    p = tpl(mw @ v.co)
    d = 0.0
    side = 1 if p.x >= 0 else -1
    leg = next((l for l in legs if l["side"] == side), None)
    if leg is not None and p.z < leg["top"] - 2.5:
        t, radial = leg_coord(p, leg)
        t = max(0.0, min(1.0, t))
        # phi: 0 on the outer side, -pi/2 front, +pi/2 back, +-pi inner.
        phi = math.atan2(radial.y, radial.x * side)
        front = max(0.0, -radial.y)
        back = max(0.0, radial.y)
        # Folds fade out where the two legs meet (the fused inner seam).
        inner_fade = min(1.0, max(0.0, (abs(p.x) - 0.4) / 1.6))
        n3 = noise.noise(p * 0.3)
        L = leg["top"] - leg["bot"]
        # Long legs bend at the knee; short legs (shorts) have no knee.
        z_knee = leg["top"] - 0.54 * L
        long_leg = L > 20

        def crease(dz, depth, width=0.38, bulge=0.6, spread=1.25):
            # A pinched valley with soft cloth bulging on both sides.
            return depth * (-gauss(dz, width) + bulge * (gauss(dz - spread, 0.9) + gauss(dz + spread, 0.9)))

        if long_leg:
            # Knee: a smile-shaped crease across the front.
            zk = z_knee + 0.9 * math.cos(phi + math.pi / 2) + 0.35 * n3
            d += crease(p.z - zk, R["knee"]) * (front ** 0.7)
            # Behind the knee: two short creases.
            for k, o in ((0, -0.8), (1, 0.9)):
                zb = z_knee + o + 0.5 * math.sin(phi * 2 + k) + 0.3 * n3
                d += crease(p.z - zb, R["back"] * (1 - 0.3 * k), 0.3, 0.4, 0.9) * (back ** 1.5) * gauss(phi - math.pi / 2, 0.9)
            # The break over the hem: one big roll, a crease under it and a
            # shallower one above, wavy around the leg.
            zr = leg["bot"] + R["brk_at"] + 2.2 + 0.6 * math.sin(phi * 2 + 0.7 * side) + 0.3 * n3
            w = 0.55 + 0.45 * front
            d += R["brk"] * w * (0.8 * gauss(p.z - zr, 1.2) - 0.7 * gauss(p.z - (zr - 1.6), 0.4) - 0.45 * gauss(p.z - (zr + 1.9), 0.38))
        # Drag: two diagonals across the front of the thigh, from the inner
        # thigh (phi ~ -2.4) down to the outer knee (phi ~ -0.5).
        if R["drag"]:
            top = leg["top"] - 6.0
            span = (top - z_knee) if long_leg else 0.7 * L
            for k in (0, 1):
                z0 = top - k * 0.33 * span
                zline = z0 + (phi + 2.4) / 1.9 * (-0.45 * span) + 0.4 * n3
                along = max(0.0, min(1.0, (phi + 2.6) / 2.2))
                d += crease(p.z - zline, R["drag"] * (1 - 0.25 * k), 0.4, 0.55, 1.3) * math.sin(math.pi * along) * (0.3 + 0.7 * front)
        d *= 0.25 + 0.75 * inner_fade
        # Shoes (and hidden boot shafts) sit inside the bottom few mm of a
        # long leg with ~0.2 mm to spare: creases there must not cut in. The
        # roll still bulges outward; only inward displacement is damped.
        if long_leg and d < 0:
            near_hem = 1 - min(1.0, max(0.0, (p.z - (leg["bot"] + 4.0)) / 2.0))
            d *= 1 - 0.9 * near_hem
        # Pressed-together legs keep a soft crease down the middle.
        d -= R["drag"] * 0.9 * gauss(p.x, 0.32) * (front + back)
    d += R["soft"] * noise.noise(p * 0.2 + Vector((5.3, 1.7, 2.9)))
    # Nothing under the top's hem and the waistband.
    d *= min(1.0, max(0.0, (-p.z - 2.0) / 3.0))
    offsets.append(d * detail_mask(p))

for v, d in zip(bm.verts, offsets):
    v.co += v.normal * d
bm.to_mesh(garment.data)
bm.free()

# 3. Relax into soft cloth, decimate, close.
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
b = bmesh.new()
b.from_mesh(garment.data)
flat, bad_e, bad_v = close_shell(b)
b.to_mesh(garment.data)
b.free()
if flat or bad_e or bad_v:
    raise SystemExit(f"Bottoms shell is not closed after cleanup: {len(flat)} flat faces, {len(bad_e)} bad edges, {len(bad_v)} bad vertices")
garment.data.materials.clear()
garment.data.materials.append(material)
for o in bpy.context.scene.objects:
    if o.type == "MESH" and o.active_material:
        o["materialSlot"] = o.active_material.name
    if o.type == "MESH":
        for poly in o.data.polygons:
            poly.use_smooth = True

print("Shell tris:", sum(len(p.vertices) - 2 for p in garment.data.polygons))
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
