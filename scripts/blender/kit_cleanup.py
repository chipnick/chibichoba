"""
Shared shell cleanup for the kit Blender passes (engine 8).

After a voxel remesh and a decimate, a shell can carry:
- slivers the glTF exporter would drop (reopening a hole);
- a tiny hole;
- a pinch where two sheets meet, e.g. baggy legs fused in the middle: an edge
  shared by four faces or a vertex joining two cones.
A pinch is cut out with its surrounding ring of faces (well under a
millimetre) and the opening is closed like any other hole.
"""
import bmesh


def _problems(b):
    flat = [f for f in b.faces if f.calc_area() < 1e-9]
    edges = [e for e in b.edges if not e.is_manifold]
    verts = [v for v in b.verts if not v.is_manifold]
    return flat, edges, verts


def close_shell(b, rounds=6):
    """Weld, repair and close a bmesh in place. Returns the remaining problems."""
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=0.005)
    for _ in range(rounds):
        bmesh.ops.dissolve_degenerate(b, dist=0.005, edges=b.edges[:])
        pinch_e = [e for e in b.edges if not e.is_manifold and not e.is_boundary]
        pinch_v = [v for v in b.verts if not v.is_manifold and not v.is_boundary]
        if pinch_e or pinch_v:
            region = set()
            for v in [v for e in pinch_e for v in e.verts] + pinch_v:
                region.update(v.link_faces)
            for f in list(region):
                for v in f.verts:
                    region.update(v.link_faces)
            bmesh.ops.delete(b, geom=list(region), context="FACES")
            bmesh.ops.delete(b, geom=[e for e in b.edges if not e.link_faces], context="EDGES")
            bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
        edges = [e for e in b.edges if e.is_boundary]
        if edges:
            bmesh.ops.holes_fill(b, edges=edges, sides=0)
        bmesh.ops.triangulate(b, faces=b.faces[:])
        flat, bad_e, bad_v = _problems(b)
        if not flat and not bad_e and not bad_v:
            break
    # Filled holes can be wound against their neighbours: Blender still calls
    # such edges manifold, but the print solid (Manifold) rejects the shell.
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    return _problems(b)
