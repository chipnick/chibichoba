"""List the meshes, materials and sizes of a GLB (run with blender --background)."""
import sys, bpy
path = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        m = o.material_slots[0].material.name if o.material_slots else "-"
        print(f"{o.name:40s} tris={sum(len(p.vertices)-2 for p in o.data.polygons):7d} mat={m:12s} dims={tuple(round(d,1) for d in o.dimensions)}")
