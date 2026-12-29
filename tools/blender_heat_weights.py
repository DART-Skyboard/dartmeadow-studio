import sys, math
import numpy as np
import bpy
import bmesh
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
in_npz = args[0]
out_npz = args[1]

data = np.load(in_npz)
rest = data["rest"]  # (44, 3)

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
    # 6 real anatomical Ribcage + Sternum bones branching off thoracic spine
    ribCage1=38, ribCage2=39, ribCage3=40, sternum=41, ribNear=42, ribFar=43,
    tail7=44, tail8=45, tail9=46, tail10=47, tail11=48, tail12=49, tail13=50,
)
NB = 51
NAMES = [None] * NB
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
    3, 4, 5, 6, 4, 4,
    19, 44, 45, 46, 47, 48, 49,
]

PRIMARY_CHILD = {}
for i in list(range(1, 38)) + list(range(44, 51)):
    p = PARENTS[i]
    if p not in PRIMARY_CHILD:
        PRIMARY_CHILD[p] = i
PRIMARY_CHILD[0] = B["lumbar1"]
PRIMARY_CHILD[6] = B["neck1"]
PRIMARY_CHILD[9] = -1

# Explicit downward anatomical bone tails for the 6 ribcage & sternum bones (in world coords)
RIB_TAIL_OFFSET = {
    B["ribCage1"]: Vector((-0.02, -0.25, 0.0)),
    B["ribCage2"]: Vector(( 0.00, -0.28, 0.0)),
    B["ribCage3"]: Vector(( 0.02, -0.29, 0.0)),
    B["sternum"]:  Vector(( 0.03, -0.29, 0.0)),
    B["ribNear"]:  Vector(( 0.01, -0.23, 0.0)),
    B["ribFar"]:   Vector(( 0.01, -0.23, 0.0)),
}

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def build_armature():
    arm_data = bpy.data.armatures.new("PantherArmature")
    arm_obj = bpy.data.objects.new("PantherArmature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    ebones = []
    for i in range(NB):
        eb = arm_data.edit_bones.new(NAMES[i])
        h = Vector((float(rest[i, 0]), float(rest[i, 1]), float(rest[i, 2])))
        eb.head = h
        if i == B["jaw"]:
            eb.tail = h + Vector((0.15, -0.06, 0.0))
        elif i in RIB_TAIL_OFFSET:
            eb.tail = h + RIB_TAIL_OFFSET[i]
        else:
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
                    d = Vector((0.08, 0.0, 0.0)) if d.length < 0.01 else d.normalized() * 0.08
                    eb.tail = h + d
                else:
                    eb.tail = h + Vector((0.10, 0.0, 0.0))
        ebones.append(eb)

    for i in range(1, NB):
        ebones[i].parent = ebones[PARENTS[i]]

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj

def make_lofted_tube(name, pts, rad_y, rad_z, n_seg=20, sub_steps=4):
    dense_pts, dense_ry, dense_rz = [], [], []
    for i in range(len(pts) - 1):
        p0, p1 = pts[i], pts[i + 1]
        for s in range(sub_steps):
            t = s / float(sub_steps)
            dense_pts.append(p0 * (1.0 - t) + p1 * t)
            dense_ry.append(rad_y[i] * (1.0 - t) + rad_y[i + 1] * t)
            dense_rz.append(rad_z[i] * (1.0 - t) + rad_z[i + 1] * t)
    dense_pts.append(pts[-1]); dense_ry.append(rad_y[-1]); dense_rz.append(rad_z[-1])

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
        z_ref = Vector((0.0, 0.0, 1.0))
        if abs(tang.dot(z_ref)) > 0.92:
            z_ref = Vector((1.0, 0.0, 0.0))
        u_lat = (z_ref - tang * tang.dot(z_ref)).normalized()
        u_up = tang.cross(u_lat).normalized()
        ry, rz = dense_ry[r_idx], dense_rz[r_idx]
        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg
            ring.append(bm.verts.new(c + u_up * (ry * math.cos(ang)) + u_lat * (rz * math.sin(ang))))
        rings.append(ring)

    for r_idx in range(n_rings - 1):
        r0, r1 = rings[r_idx], rings[r_idx + 1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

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

clear_scene()
arm = build_armature()

def v3(idx):
    return Vector((float(rest[idx, 0]), float(rest[idx, 1]), float(rest[idx, 2])))

# 1. Build ONE SINGLE UNIFIED watertight solid-shell panther body (torso + ribcage/sternum + neck + head + all 4 legs)
parts = [
    # Torso + Ribcage/Chest + Neck + Head
    make_lofted_tube("Torso",
        [v3(B["pelvis"]) - Vector((0.12, 0.04, 0)), v3(B["pelvis"]), v3(B["lumbar1"]), v3(B["lumbar2"]),
         v3(B["rib1"]) - Vector((0, 0.05, 0)), v3(B["rib2"]) - Vector((0, 0.07, 0)),
         v3(B["rib3"]) - Vector((0, 0.08, 0)), v3(B["chest"]) - Vector((0, 0.08, 0)),
         v3(B["neck1"]), v3(B["neck2"]),
         v3(B["head"]), v3(B["head"]) + Vector((0.18, -0.02, 0))],
        [0.19, 0.23, 0.21, 0.22, 0.27, 0.30, 0.31, 0.30, 0.19, 0.17, 0.17, 0.12],
        [0.23, 0.29, 0.24, 0.25, 0.28, 0.29, 0.29, 0.28, 0.23, 0.21, 0.21, 0.13], 22, 5),

    # Front-Near leg (lateral shoulder socket at z=+0.16 so ribcage/sternum stays clean in the middle!)
    make_lofted_tube("FN",
        [v3(B["FNs"]) + Vector((-0.02, 0.06, 0.01)), v3(B["FNs"]), v3(B["FNu"]), v3(B["FNf"]), v3(B["FNp"])],
        [0.11, 0.105, 0.090, 0.070, 0.064],
        [0.10, 0.098, 0.085, 0.066, 0.060], 16, 4),

    # Front-Far leg (lateral shoulder socket at z=-0.16)
    make_lofted_tube("FF",
        [v3(B["FFs"]) + Vector((-0.02, 0.06, -0.01)), v3(B["FFs"]), v3(B["FFu"]), v3(B["FFf"]), v3(B["FFp"])],
        [0.105, 0.100, 0.086, 0.066, 0.060],
        [0.095, 0.094, 0.082, 0.064, 0.058], 16, 4),

    # Rear-Near leg (joins smoothly into pelvis/haunch at z=+0.155)
    make_lofted_tube("RN",
        [v3(B["pelvis"]) + Vector((0.0, -0.02, +0.155)), v3(B["RNh"]), v3(B["RNt"]), v3(B["RNs"]), v3(B["RNk"]), v3(B["RNp"])],
        [0.15, 0.135, 0.110, 0.085, 0.068, 0.065],
        [0.13, 0.120, 0.100, 0.078, 0.064, 0.060], 16, 4),

    # Rear-Far leg (joins smoothly into pelvis/haunch at z=-0.155)
    make_lofted_tube("RF",
        [v3(B["pelvis"]) + Vector((0.05, -0.05, -0.155)), v3(B["RFh"]), v3(B["RFt"]), v3(B["RFs"]), v3(B["RFk"]), v3(B["RFp"])],
        [0.14, 0.125, 0.102, 0.078, 0.064, 0.060],
        [0.12, 0.112, 0.094, 0.074, 0.060, 0.056], 16, 4),
]

bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
body_obj = parts[0]
bpy.context.view_layer.objects.active = body_obj
bpy.ops.object.join()

remesh = body_obj.modifiers.new("VoxelRemesh", 'REMESH')
remesh.mode = 'VOXEL'
remesh.voxel_size = 0.015
remesh.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier="VoxelRemesh")

sm = body_obj.modifiers.new("Smooth", 'SMOOTH')
sm.factor = 0.5
sm.iterations = 4
bpy.ops.object.modifier_apply(modifier="Smooth")

print(f"Unified 44-Bone Solid Panther Shell: {len(body_obj.data.vertices)} verts, {len(body_obj.data.polygons)} polys")

# Enable spine + 6 ribcage/sternum bones + 4 legs; disable tail, jaw, ear bones during unified body bind
body_bones = set(
    [B["pelvis"], B["lumbar1"], B["lumbar2"], B["rib1"], B["rib2"], B["rib3"], B["chest"], B["neck1"], B["neck2"], B["head"]] +
    [B["ribCage1"], B["ribCage2"], B["ribCage3"], B["sternum"], B["ribNear"], B["ribFar"]] +
    [B["FNs"], B["FNu"], B["FNf"], B["FNp"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]] +
    [B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"], B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]]
)
for bone in arm.data.bones:
    bone.use_deform = (B[bone.name] in body_bones)

bpy.ops.object.select_all(action='DESELECT')
body_obj.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')

# Catmull-Clark Subsurf (levels=2) on the bound master shell -> ~400,000-500,000 polys with ultra-smooth subdivided bone weights!
bpy.ops.object.select_all(action='DESELECT')
body_obj.select_set(True)
bpy.context.view_layer.objects.active = body_obj
sub = body_obj.modifiers.new("MasterSubsurf", 'SUBSURF')
sub.levels = 2
sub.render_levels = 2
bpy.ops.object.modifier_apply(modifier="MasterSubsurf")
print(f"High-Res Hidden Master Solid Shell (post-Subsurf): {len(body_obj.data.vertices)} verts, {len(body_obj.data.polygons)} polys")

bpy.ops.object.select_all(action='DESELECT')
body_obj.select_set(True)
bpy.context.view_layer.objects.active = body_obj
bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.55, repeat=4, expand=0.0)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=2)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
bpy.ops.object.mode_set(mode='OBJECT')

def extract_weights(mesh_obj, fallback_bid):
    vg_to_bid = {vg.index: B[vg.name] for vg in mesh_obj.vertex_groups if vg.name in B}
    verts = mesh_obj.data.vertices
    n = len(verts)
    pos = np.zeros((n, 3), dtype=np.float32)
    b0 = np.zeros(n, dtype=np.uint8)
    b1 = np.zeros(n, dtype=np.uint8)
    bw = np.ones(n, dtype=np.float32)
    for vi, v in enumerate(verts):
        pos[vi] = (v.co.x, v.co.y, v.co.z)
        pairs = [(g.weight, vg_to_bid[g.group]) for g in v.groups if g.group in vg_to_bid and g.weight > 1e-5]
        pairs.sort(reverse=True)
        if not pairs:
            b0[vi] = fallback_bid; b1[vi] = fallback_bid; bw[vi] = 1.0
        elif len(pairs) == 1:
            b0[vi] = pairs[0][1]; b1[vi] = pairs[0][1]; bw[vi] = 1.0
        else:
            w0, i0 = pairs[0]; w1, i1 = pairs[1]; s = w0 + w1
            b0[vi] = i0; b1[vi] = i1; bw[vi] = w0 / s if s > 1e-6 else 1.0
    return pos, b0, b1, bw

body_pos, body_b0, body_b1, body_bw = extract_weights(body_obj, B["pelvis"])
rib_set = {B["ribCage1"], B["ribCage2"], B["ribCage3"], B["sternum"], B["ribNear"], B["ribFar"]}
n_rib = sum(1 for a, b in zip(body_b0.tolist(), body_b1.tolist()) if a in rib_set or b in rib_set)
print(f"Unified Body Heat Weights: {len(body_pos)} verts, active bones={len(set(body_b0.tolist())|set(body_b1.tolist()))}, ribcage_verts={n_rib}")

# 2. High-res Straight Smoothly-Tapered 14-Bone Tail Shell + Catmull-Clark Subsurf
tail_pts = [v3(B["pelvis"])] + [v3(B[f"tail{i}"]) for i in range(14)] + [v3(B["tail13"]) + Vector((-0.035, 0.0, 0.0))]
tail_rads = [0.096] + [float(0.084 * ((1.0 - i / 13.0) ** 1.25) + 0.023 * (i / 13.0)) for i in range(14)] + [0.018]
tail_obj = make_lofted_tube("TailShell", tail_pts, tail_rads, tail_rads, 28, 5)
tail_bones = {B["pelvis"]} | {B[f"tail{i}"] for i in range(14)}
for bone in arm.data.bones:
    bone.use_deform = (B[bone.name] in tail_bones)

bpy.ops.object.select_all(action='DESELECT')
tail_obj.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')

# Catmull-Clark Subsurf (levels=2) on straight TailShell -> ultra-high-res smooth tail weights!
bpy.ops.object.select_all(action='DESELECT')
tail_obj.select_set(True)
bpy.context.view_layer.objects.active = tail_obj
tsub = tail_obj.modifiers.new("TailSubsurf", 'SUBSURF')
tsub.levels = 2
tsub.render_levels = 2
bpy.ops.object.modifier_apply(modifier="TailSubsurf")
print(f"High-Res Straight Tail Shell (post-Subsurf): {len(tail_obj.data.vertices)} verts, {len(tail_obj.data.polygons)} polys")

bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.55, repeat=6, expand=0.0)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=2)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
bpy.ops.object.mode_set(mode='OBJECT')

tail_pos, tail_b0, tail_b1, tail_bw = extract_weights(tail_obj, B["tail0"])
print(f"Tail Heat Weights: {len(tail_pos)} verts, bones={sorted(set(tail_b0.tolist())|set(tail_b1.tolist()))}")

np.savez(out_npz,
    body_pos=body_pos, body_b0=body_b0, body_b1=body_b1, body_bw=body_bw,
    tail_pos=tail_pos, tail_b0=tail_b0, tail_b1=tail_b1, tail_bw=tail_bw)
print("Saved 44-bone unified Blender heat weights to", out_npz)
