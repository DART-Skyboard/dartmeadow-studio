import sys, os, math
import numpy as np
import bpy
import bmesh
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
in_npz = args[0]
out_npz = args[1]

data = np.load(in_npz)
rest = data["rest"]  # (38, 3)

B = dict(
    pelvis=0,
    lumbar1=1, lumbar2=2,
    rib1=3, rib2=4, rib3=5,
    chest=6,
    neck1=7, neck2=8,
    head=9, jaw=10, earN=11, earF=12,
    tail0=13, tail1=14, tail2=15, tail3=16, tail4=17, tail5=18, tail6=19,
    FNs=20, FNu=21, FNf=22, FNp=23,
    FFs=24, FFu=25, FFf=26, FFp=27,
    RNh=28, RNt=29, RNs=30, RNk=31, RNp=32,
    RFh=33, RFt=34, RFs=35, RFk=36, RFp=37,
)
NAMES = [None] * 38
for k, v in B.items():
    NAMES[v] = k

PARENTS = [
    -1, 0, 1, 2, 3, 4, 5, 6, 7, 8,
    9, 9, 9,
    0, 13, 14, 15, 16, 17, 18,
    6, 20, 21, 22,
    6, 24, 25, 26,
    0, 28, 29, 30, 31,
    0, 33, 34, 35, 36,
]

# Child bone for tail/head orientation of each armature bone
PRIMARY_CHILD = {}
for i in range(1, 38):
    p = PARENTS[i]
    if p not in PRIMARY_CHILD:
        PRIMARY_CHILD[p] = i
PRIMARY_CHILD[0] = B["lumbar1"]
PRIMARY_CHILD[6] = B["neck1"]
PRIMARY_CHILD[9] = -1  # head tip extends +X

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def build_armature():
    arm_data = bpy.data.armatures.new("PantherArmature")
    arm_obj = bpy.data.objects.new("PantherArmature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    ebones = []
    for i in range(38):
        eb = arm_data.edit_bones.new(NAMES[i])
        h = Vector((float(rest[i, 0]), float(rest[i, 1]), float(rest[i, 2])))
        eb.head = h
        c = PRIMARY_CHILD.get(i, -1)
        if c >= 0:
            t = Vector((float(rest[c, 0]), float(rest[c, 1]), float(rest[c, 2])))
            if (t - h).length < 0.015:
                t = h + Vector((0.05, 0.0, 0.0))
            eb.tail = t
        else:
            p = PARENTS[i]
            if p >= 0:
                d = h - Vector((float(rest[p, 0]), float(rest[p, 1]), float(rest[p, 2])))
                if d.length < 0.01:
                    d = Vector((0.08, 0.0, 0.0))
                else:
                    d = d.normalized() * 0.08
                eb.tail = h + d
            else:
                eb.tail = h + Vector((0.10, 0.0, 0.0))
        ebones.append(eb)

    for i in range(1, 38):
        ebones[i].parent = ebones[PARENTS[i]]

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj

def make_lofted_tube_mesh(name, pts, rad_y, rad_z, n_seg=18, sub_steps=4):
    """Create a watertight, capped elliptical solid-shell tube along polyline pts."""
    # Subdivide polyline smoothly
    dense_pts = []
    dense_ry = []
    dense_rz = []
    for i in range(len(pts) - 1):
        p0, p1 = pts[i], pts[i + 1]
        for s in range(sub_steps):
            t = s / float(sub_steps)
            dense_pts.append(p0 * (1.0 - t) + p1 * t)
            dense_ry.append(rad_y[i] * (1.0 - t) + rad_y[i + 1] * t)
            dense_rz.append(rad_z[i] * (1.0 - t) + rad_z[i + 1] * t)
    dense_pts.append(pts[-1])
    dense_ry.append(rad_y[-1])
    dense_rz.append(rad_z[-1])

    bm = bmesh.new()
    rings = []
    n_rings = len(dense_pts)
    for r_idx in range(n_rings):
        c = dense_pts[r_idx]
        if r_idx == 0:
            tang = (dense_pts[1] - dense_pts[0]).normalized()
        elif r_idx == n_rings - 1:
            tang = (dense_pts[-1] - dense_pts[-2]).normalized()
        else:
            tang = (dense_pts[r_idx + 1] - dense_pts[r_idx - 1]).normalized()
        # Local frame: keep Z-axis aligned laterally when tangent is in XY plane
        z_ref = Vector((0.0, 0.0, 1.0))
        if abs(tang.dot(z_ref)) > 0.92:
            z_ref = Vector((1.0, 0.0, 0.0))
        u_lat = z_ref - tang * tang.dot(z_ref)
        u_lat.normalize()
        u_up = tang.cross(u_lat).normalized()

        ry = dense_ry[r_idx]
        rz = dense_rz[r_idx]
        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg
            pos = c + u_up * (ry * math.cos(ang)) + u_lat * (rz * math.sin(ang))
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    # Connect rings
    for r_idx in range(n_rings - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    # Watertight hemispherical end caps
    v_start = bm.verts.new(dense_pts[0] - (dense_pts[1] - dense_pts[0]).normalized() * (dense_ry[0] * 0.45))
    v_end = bm.verts.new(dense_pts[-1] + (dense_pts[-1] - dense_pts[-2]).normalized() * (dense_ry[-1] * 0.45))
    for s in range(n_seg):
        sn = (s + 1) % n_seg
        bm.faces.new((rings[0][sn], rings[0][s], v_start))
        bm.faces.new((rings[-1][s], rings[-1][sn], v_end))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def run_heat_bind_for_branch(arm_obj, mesh_obj, allowed_bone_ids):
    """Bind a watertight solid-shell branch using Blender's Automatic Bone Heat Weights
    (ARMATURE_AUTO), restricted to its anatomical bone chain so zero cross-bleed is possible,
    then smooth 6 iterations, limit to 2 bones per vertex, and normalize!"""
    # Temporarily disable deform on bones outside this anatomical branch
    for bone in arm_obj.data.bones:
        bone.use_deform = (B[bone.name] in allowed_bone_ids)

    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    # Smooth vertex groups 6 iterations, limit to 2 bones, normalize!
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.55, repeat=6, expand=0.0)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=2)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Extract vertex positions + top-2 (b0, b1, w0)
    vg_to_bid = {vg.index: B[vg.name] for vg in mesh_obj.vertex_groups if vg.name in B}
    verts = mesh_obj.data.vertices
    n = len(verts)
    pos = np.zeros((n, 3), dtype=np.float32)
    b0 = np.zeros(n, dtype=np.uint8)
    b1 = np.zeros(n, dtype=np.uint8)
    bw = np.ones(n, dtype=np.float32)

    fallback = allowed_bone_ids[0]
    for vi, v in enumerate(verts):
        pos[vi] = (v.co.x, v.co.y, v.co.z)
        pairs = []
        for g in v.groups:
            if g.group in vg_to_bid and g.weight > 1e-5:
                pairs.append((g.weight, vg_to_bid[g.group]))
        pairs.sort(reverse=True)
        if not pairs:
            b0[vi] = fallback; b1[vi] = fallback; bw[vi] = 1.0
        elif len(pairs) == 1:
            b0[vi] = pairs[0][1]; b1[vi] = pairs[0][1]; bw[vi] = 1.0
        else:
            w0, i0 = pairs[0]
            w1, i1 = pairs[1]
            s = w0 + w1
            b0[vi] = i0; b1[vi] = i1; bw[vi] = w0 / s if s > 1e-6 else 1.0

    # Clean up mesh object
    bpy.data.objects.remove(mesh_obj, do_unlink=True)
    return pos, b0, b1, bw

clear_scene()
arm = build_armature()

def v3(idx):
    return Vector((float(rest[idx, 0]), float(rest[idx, 1]), float(rest[idx, 2])))

# Build watertight 3D solid-shell containers (~12% thicker than the 120k particle cloud!)
branches = [
    # rid=1: Torso + Neck + Head (continuous muscular elliptical container, zero cutouts!)
    (1, [B["pelvis"], B["lumbar1"], B["lumbar2"], B["rib1"], B["rib2"], B["rib3"], B["chest"], B["neck1"], B["neck2"], B["head"]],
     [v3(B["pelvis"]) - Vector((0.12, 0.04, 0)), v3(B["pelvis"]), v3(B["lumbar1"]), v3(B["lumbar2"]),
      v3(B["rib1"]), v3(B["rib2"]), v3(B["rib3"]), v3(B["chest"]), v3(B["neck1"]), v3(B["neck2"]),
      v3(B["head"]), v3(B["head"]) + Vector((0.18, -0.02, 0))],
     [0.18, 0.22, 0.20, 0.21, 0.24, 0.26, 0.27, 0.26, 0.18, 0.16, 0.16, 0.11],
     [0.22, 0.28, 0.24, 0.25, 0.29, 0.30, 0.31, 0.31, 0.23, 0.21, 0.21, 0.13], 22, 5),

    # rid=4: Tail (cleanly separated watertight tube along S-curve!)
    (4, [B["pelvis"], B["tail0"], B["tail1"], B["tail2"], B["tail3"], B["tail4"], B["tail5"], B["tail6"]],
     [v3(B["pelvis"]), v3(B["tail0"]), v3(B["tail1"]), v3(B["tail2"]), v3(B["tail3"]), v3(B["tail4"]), v3(B["tail5"]), v3(B["tail6"])],
     [0.095, 0.082, 0.068, 0.058, 0.052, 0.046, 0.040, 0.034],
     [0.095, 0.082, 0.068, 0.058, 0.052, 0.046, 0.040, 0.034], 16, 5),

    # rid=5: Front-Near leg (cleanly separated at z=+0.145)
    (5, [B["chest"], B["FNs"], B["FNu"], B["FNf"], B["FNp"]],
     [v3(B["FNs"]) + Vector((0, 0.08, 0)), v3(B["FNs"]), v3(B["FNu"]), v3(B["FNf"]), v3(B["FNp"])],
     [0.12, 0.115, 0.095, 0.072, 0.065],
     [0.12, 0.115, 0.095, 0.072, 0.065], 16, 5),

    # rid=6: Front-Far leg (cleanly separated at z=-0.145)
    (6, [B["chest"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]],
     [v3(B["FFs"]) + Vector((0, 0.08, 0)), v3(B["FFs"]), v3(B["FFu"]), v3(B["FFf"]), v3(B["FFp"])],
     [0.115, 0.11, 0.09, 0.068, 0.062],
     [0.115, 0.11, 0.09, 0.068, 0.062], 16, 5),

    # rid=7: Rear-Near leg (cleanly separated at z=+0.155)
    (7, [B["pelvis"], B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]],
     [v3(B["RNh"]) + Vector((0, 0.07, 0)), v3(B["RNh"]), v3(B["RNt"]), v3(B["RNs"]), v3(B["RNk"]), v3(B["RNp"])],
     [0.14, 0.135, 0.11, 0.085, 0.068, 0.065],
     [0.13, 0.128, 0.105, 0.080, 0.065, 0.062], 16, 5),

    # rid=8: Rear-Far leg (cleanly separated at z=-0.155)
    (8, [B["pelvis"], B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]],
     [v3(B["RFh"]) + Vector((0, 0.07, 0)), v3(B["RFh"]), v3(B["RFt"]), v3(B["RFs"]), v3(B["RFk"]), v3(B["RFp"])],
     [0.13, 0.125, 0.102, 0.078, 0.064, 0.060],
     [0.122, 0.118, 0.098, 0.075, 0.062, 0.058], 16, 5),
]

out_dict = {}
for rid, allowed, pts, ry, rz, nseg, sub in branches:
    mobj = make_lofted_tube_mesh(f"Shell_R{rid}", pts, ry, rz, n_seg=nseg, sub_steps=sub)
    pos, b0, b1, bw = run_heat_bind_for_branch(arm, mobj, allowed)
    out_dict[f"pos_{rid}"] = pos
    out_dict[f"b0_{rid}"] = b0
    out_dict[f"b1_{rid}"] = b1
    out_dict[f"bw_{rid}"] = bw
    print(f"Blender ARMATURE_AUTO Heat Shell rid={rid}: {len(pos)} verts, bones={sorted(set(b0.tolist())|set(b1.tolist()))}")

np.savez(out_npz, **out_dict)
print("Saved Blender heat weights to", out_npz)
