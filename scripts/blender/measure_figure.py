"""
Measure figurines in normalised coordinates and compare their silhouettes.

  blender --background --factory-startup --python scripts/blender/measure_figure.py -- \
      out_dir ref.stl [other.stl ...]

Each mesh (STL, Z up, front -Y, mm) is ray-cast on a grid expressed in shares
of its *standing height* S (plinth top -> highest point):

  u = x / S (front view) or y / S (side view),  v = (z - floor) / S

with 1/1000 S per pixel, so figures of different sizes compare pixel for
pixel. Written to out_dir per input (label = file stem):

  <label>.json        floor, top, standing height, crotch, per-row profiles
  <label>-front.png   depth-shaded front view with a grid every 1 % of S
  <label>-side.png    the same from the right side (front of figure on the left)
  compare-<label>.png overlay against the first input (reference): red = only
                      reference, blue = only this figure, grey = both
  compare.json        silhouette IoU (front, side) of every input vs the first

Rows below v = 0 show the plinth; IoU is computed on the standing figure only.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, FILES = argv[0], argv[1:]
os.makedirs(OUT, exist_ok=True)

STEP = 0.001  # share of standing height per pixel
V0, V1 = -0.08, 1.02
U0, U1 = -0.32, 0.32
NV = int(round((V1 - V0) / STEP))
NU = int(round((U1 - U0) / STEP))


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.lower().endswith(".stl"):
        bpy.ops.wm.stl_import(filepath=path)
    else:
        raise SystemExit("Only STL (Z up) is supported: " + path)
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in objs:
        m = o.evaluated_get(dg).to_mesh()
        base = len(verts)
        verts += [tuple(o.matrix_world @ v.co) for v in m.vertices]
        polys += [tuple(base + i for i in p.vertices) for p in m.polygons]
    return np.array(verts), BVHTree.FromPolygons(verts, polys)


def plinth_top(tree, zmin, zmax, radius):
    """Highest z at which a horizontal ray still meets the plinth wall."""
    z, best = zmin + 0.05, zmin
    while z < zmin + (zmax - zmin) * 0.25:
        hits = 0
        for k in range(8):
            a = k * math.pi / 4
            d = Vector((math.cos(a), math.sin(a), 0))
            hit = tree.ray_cast(Vector((0, 0, z)) + d * (radius * 2), -d)
            if hit[0] is not None and (hit[0].xy.length > radius * 0.9):
                hits += 1
        if hits >= 6:
            best = z
        z += 0.02
    return best


def raster(tree, S, floor, view):
    """First-hit depth (mm, along the view direction) per pixel; nan = miss."""
    depth = np.full((NV, NU), np.nan)
    far = S * 2
    for i in range(NV):
        z = floor + (V0 + (i + 0.5) * STEP) * S
        for j in range(NU):
            u = (U0 + (j + 0.5) * STEP) * S
            if view == "front":  # look along +Y from the front
                o, d = Vector((u, -far, z)), Vector((0, 1, 0))
                hit = tree.ray_cast(o, d)
                if hit[0] is not None:
                    depth[i, j] = hit[0].y
            elif view == "back":  # look along -Y from behind (central rows only)
                o, d = Vector((u, far, z)), Vector((0, -1, 0))
                hit = tree.ray_cast(o, d)
                if hit[0] is not None:
                    depth[i, j] = hit[0].y
            else:  # side: look along -X from +X; image column = y (front left)
                o, d = Vector((far, u, z)), Vector((-1, 0, 0))
                hit = tree.ray_cast(o, d)
                if hit[0] is not None:
                    depth[i, j] = hit[0].x
    return depth


def column(tree, S, floor, u, direction):
    """Depth profile along one vertical line (front or back), mm, per row."""
    out = np.full(NV, np.nan)
    far = S * 2
    for i in range(NV):
        z = floor + (V0 + (i + 0.5) * STEP) * S
        if direction == "front":
            hit = tree.ray_cast(Vector((u * S, -far, z)), Vector((0, 1, 0)))
            if hit[0] is not None:
                out[i] = hit[0].y
        else:
            hit = tree.ray_cast(Vector((u * S, far, z)), Vector((0, -1, 0)))
            if hit[0] is not None:
                out[i] = hit[0].y
    return out


def shade(depth, S, sign):
    """Lambert shading from a depth map (pixels are STEP*S mm apart)."""
    px = STEP * S
    d = np.where(np.isnan(depth), np.nanmax(depth) if sign > 0 else np.nanmin(depth), depth)
    gz, gx = np.gradient(d * sign, px)
    n = np.dstack([-gx, -gz, np.ones_like(d)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    light = np.array([-0.35, 0.45, 0.82])
    light /= np.linalg.norm(light)
    lam = np.clip(n @ light, 0, 1) * 0.75 + 0.25
    img = np.ones((NV, NU, 4))
    img[..., :3] = 0.93
    mask = ~np.isnan(depth)
    for c, k in enumerate((0.80, 0.76, 0.70)):
        img[..., c][mask] = (lam * k)[mask]
    return img


def grid(img):
    """Grid every 1 % of S (red every 10 %, blue every 5 %), v = 0 at the floor."""
    for p in range(int(math.ceil(V0 * 100)), int(V1 * 100) + 1):
        i = int(round((p / 100 - V0) / STEP))
        if not 0 <= i < NV:
            continue
        col = (0.85, 0.2, 0.2) if p % 10 == 0 else (0.3, 0.45, 0.85) if p % 5 == 0 else (0.55, 0.55, 0.55)
        alpha = 0.9 if p % 5 == 0 else 0.3
        img[i, :, :3] = img[i, :, :3] * (1 - alpha) + np.array(col) * alpha
    return img


def save(img, path):
    h, w = img.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    im.pixels = img.astype(np.float32).ravel()  # rows bottom-up, as Blender expects
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()


results = []
for path in FILES:
    label = os.path.splitext(os.path.basename(path))[0]
    verts, tree = load(path)
    zmin, zmax = verts[:, 2].min(), verts[:, 2].max()
    radius = np.abs(verts[verts[:, 2] < zmin + 1.0][:, :2]).max()
    floor = plinth_top(tree, zmin, zmax, radius)
    S = zmax - floor
    front = raster(tree, S, floor, "front")
    side = raster(tree, S, floor, "side")
    front_mid = column(tree, S, floor, 0.0, "front")
    back_mid = column(tree, S, floor, 0.0, "back")
    fm, sm = ~np.isnan(front), ~np.isnan(side)
    rows_v = V0 + (np.arange(NV) + 0.5) * STEP
    j0 = int(round((0 - U0) / STEP - 0.5))
    # Crotch: top of the gap between the legs (highest empty centre pixel
    # below 60 % that still has filled pixels on both sides).
    crotch = None
    for i in range(NV):
        if 0.06 < rows_v[i] < 0.6 and not fm[i, j0] and fm[i, :j0].any() and fm[i, j0:].any():
            crotch = float(rows_v[i])
    width = [float(np.abs(U0 + (np.nonzero(r)[0] + 0.5) * STEP).max()) if r.any() else 0.0 for r in fm]
    data = dict(
        file=path,
        label=label,
        floor_mm=float(floor),
        top_mm=float(zmax),
        standing_mm=float(S),
        plinth_radius_mm=float(radius),
        crotch_v=crotch,
        step=STEP,
        v0=V0,
        u0=U0,
        rows=dict(
            v=[round(float(v), 4) for v in rows_v],
            half_width_u=[round(w, 4) for w in width],
            front_mid_mm=[None if math.isnan(x) else round(float(x), 3) for x in front_mid],
            back_mid_mm=[None if math.isnan(x) else round(float(x), 3) for x in back_mid],
            side_front_u=[
                round(float(U0 + (np.nonzero(r)[0][0] + 0.5) * STEP), 4) if r.any() else None for r in sm
            ],
            side_back_u=[
                round(float(U0 + (np.nonzero(r)[0][-1] + 0.5) * STEP), 4) if r.any() else None for r in sm
            ],
        ),
    )
    with open(os.path.join(OUT, label + ".json"), "w") as f:
        json.dump(data, f)
    save(grid(shade(front, S, 1)), os.path.join(OUT, label + "-front.png"))
    save(grid(shade(side, S, -1)), os.path.join(OUT, label + "-side.png"))
    results.append((label, fm, sm, rows_v))
    print(f"{label}: floor {floor:.2f} top {zmax:.2f} standing {S:.2f} crotch {crotch}")

# Silhouette IoU against the first input, standing figure only (v >= 0).
ref_label, rf, rs, rows_v = results[0]
standing = rows_v >= 0
summary = {}
for label, fm, sm, _ in results:
    iou = {}
    for name, a, b in (("front", rf, fm), ("side", rs, sm)):
        A, B = a[standing], b[standing]
        iou[name] = round(float((A & B).sum() / max(1, (A | B).sum())), 4)
    summary[label] = iou
    if label != ref_label:
        for name, a, b in (("front", rf, fm), ("side", rs, sm)):
            img = np.ones((NV, NU, 4))
            img[..., :3] = 0.95
            img[a & ~b, :3] = (0.86, 0.33, 0.30)
            img[b & ~a, :3] = (0.30, 0.45, 0.86)
            img[a & b, :3] = (0.62, 0.62, 0.60)
            save(grid(img), os.path.join(OUT, f"compare-{label}-{name}.png"))
with open(os.path.join(OUT, "compare.json"), "w") as f:
    json.dump(dict(reference=ref_label, iou=summary), f, indent=1)
print("IoU vs", ref_label, json.dumps(summary))
