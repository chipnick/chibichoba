"""
Render GLBs side by side (front, 3/4, back) for visual QA.

  blender --background --factory-startup --python scripts/blender/render_compare.py -- \
      out.png a.glb [b.glb ...]
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, files = argv[0], argv[1:]
views = [("front", 0.0), ("34", 40.0), ("back", 180.0)]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "SINGLE"
scene.display.shading.single_color = (0.78, 0.74, 0.68)
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = "BOTH"
scene.display.shading.show_shadows = False
scene.render.resolution_x = 520
scene.render.resolution_y = 520
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new("w")
scene.world.color = (0.93, 0.93, 0.9)

tiles = []
for fi, f in enumerate(files):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    for o in bpy.data.objects:
        o.hide_render = o not in objs and o.type == "MESH"
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center, size = (lo + hi) / 2, max(hi - lo)
    for vn, deg in views:
        cam_data = bpy.data.cameras.new("c")
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = size * 1.15
        cam = bpy.data.objects.new("c", cam_data)
        scene.collection.objects.link(cam)
        a = math.radians(deg)
        # The templates are stored Z-up inside glTF (which is Y-up), so after
        # import template (x, y, z) is Blender (x, -z, y): the figure's up is
        # Blender -Y and its front (template -y) is Blender -Z.
        d = Vector((math.sin(a), 0, -math.cos(a)))
        cam.location = center + d * size * 4
        # Explicit look-at basis: camera -Z = forward, +Y = template up.
        from mathutils import Matrix
        fwd = (-d).normalized()
        up = Vector((0, -1, 0))
        right = fwd.cross(up).normalized()
        up = right.cross(fwd).normalized()
        cam.rotation_mode = "QUATERNION"
        cam.rotation_quaternion = Matrix((right, up, -fwd)).transposed().to_quaternion()
        scene.camera = cam
        path = f"{OUT}.{fi}.{vn}.png"
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        tiles.append(path)
    for o in objs:
        o.hide_render = True

# Stitch into one sheet: one row per file.
imgs = [bpy.data.images.load(t) for t in tiles]
w, h = imgs[0].size
cols, rows = len(views), len(files)
sheet = bpy.data.images.new("sheet", w * cols, h * rows)
px = [0.0] * (w * cols * h * rows * 4)
for i, im in enumerate(imgs):
    r, c = divmod(i, cols)
    r = rows - 1 - r
    src = list(im.pixels)
    for y in range(h):
        row = src[y * w * 4 : (y + 1) * w * 4]
        start = ((r * h + y) * w * cols + c * w) * 4
        px[start : start + w * 4] = row
sheet.pixels = px
sheet.filepath_raw = OUT
sheet.file_format = "PNG"
sheet.save()
print("Sheet", OUT)
