#!/usr/bin/env python3
"""Generate forms/panther.bin (v12) — 120,000-particle full-breadth 3D volumetric
Blue Panther cloud with 38-bone dense spine/ribcage quadruped rig and seamless
continuous solid-shell skinning weights.

Binary format:
  Header: 16 bytes
    uint32 magic   = 0x504E5448 ('PNTH')
    uint32 count   = 120000
    float32 scaleP = 2.0  (positions encoded as int16 in [-scaleP, +scaleP])
    uint32 flags   = 38   (NB = bone count)
  Followed by: 38 * 3 float32 rest joint positions (456 bytes)
  Followed by: count * 16 bytes per particle:
    int16  x, y, z       (6 bytes, / 32767 * scaleP)
    int8   nx, ny, nz    (3 bytes, / 127)
    uint8  r, g, b       (3 bytes, sRGB)
    uint8  b0, b1        (2 bytes, bone indices 0..37)
    uint8  w             (1 byte, weight of b0 in [0..255])
    uint8  sz            (1 byte, size/feature: 0..255)
"""
import os, struct, math, subprocess
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, binary_closing, label
from scipy.spatial import cKDTree
import scipy.sparse as sp
import scipy.sparse.linalg as spl

SRC_PNG = "/home/box/agent-data/agents/5c66a4f3-22f0-4d2e-bcf2-427852431fd7/attachments/828a1b3c3e0b71c70b98c4b22c49b28930e7b79ed857adb6d276a0f88193f3d2.png"
OUT_BIN = "/workspace/dartmeadow-studio/forms/panther.bin"
TURNTABLE_PNG = "/workspace/dartmeadow-studio-verify/v4_turntable.png"

# 38-bone dense spine/ribcage rig (must match panther.js)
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
    ribCage1=38, ribCage2=39, ribCage3=40, sternum=41, ribNear=42, ribFar=43,
    tail7=44, tail8=45, tail9=46, tail10=47, tail11=48, tail12=49, tail13=50,
)
NB = 51
SCALE_P = 2.0

SPINE_CHAIN = [
    B["pelvis"], B["lumbar1"], B["lumbar2"],
    B["rib1"], B["rib2"], B["rib3"],
    B["chest"], B["neck1"], B["neck2"], B["head"],
]
TAIL_CHAIN = [B["pelvis"]] + [B[f"tail{i}"] for i in range(14)]
FN_CHAIN = [B["chest"], B["FNs"], B["FNu"], B["FNf"], B["FNp"]]
FF_CHAIN = [B["chest"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]]
RN_CHAIN = [B["pelvis"], B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]]
RF_CHAIN = [B["pelvis"], B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]]

def load_cropped():
    im = Image.open(SRC_PNG).convert("RGB")
    arr = np.array(im)
    lum = arr.max(axis=2)
    mask = lum > 12
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    crop = im.crop((x0, y0, x1 + 1, y1 + 1))
    W = 1024
    H = int(round(W * (y1 - y0 + 1) / (x1 - x0 + 1)))
    crop = crop.resize((W, H), Image.LANCZOS)
    rgb = np.array(crop, dtype=np.float32) / 255.0
    lum = rgb.max(axis=2)
    fg_raw = lum > 0.062
    lbl_img, n_cc = label(fg_raw)
    if n_cc > 1:
        sizes = np.bincount(lbl_img.ravel())
        sizes[0] = 0
        fg = lbl_img == int(sizes.argmax())
    else:
        fg = fg_raw
    aspect = (x1 - x0 + 1) / float(y1 - y0 + 1)
    return rgb, fg, W, H, aspect

def uv_to_xy(u, v, aspect):
    return (u - 0.52) * aspect, v

def build_rest_skeleton(aspect):
    """Exact 38-bone anatomical rest skeleton with dense spine/ribcage joints
    and full muscular 3D lateral separation matching the Tripo3D 3/4 model."""
    rest = np.zeros((NB, 3), dtype=np.float32)
    def sr(name, u, v, z=0.0):
        x, y = uv_to_xy(u, v, aspect)
        rest[B[name]] = (x, y, z)

    # Continuous 10-bone spine + neck + head chain
    sr("pelvis",  0.30, 0.775, 0.0)
    sr("lumbar1", 0.37, 0.790, 0.0)
    sr("lumbar2", 0.44, 0.800, 0.0)
    sr("rib1",    0.51, 0.795, 0.0)
    sr("rib2",    0.57, 0.790, 0.0)
    sr("rib3",    0.63, 0.795, 0.0)
    sr("chest",   0.70, 0.805, 0.0)
    sr("neck1",   0.77, 0.825, 0.0)
    sr("neck2",   0.83, 0.835, 0.0)
    sr("head",    0.89, 0.830, 0.0)
    sr("jaw",     0.895, 0.705, 0.0)
    sr("earN",    0.89, 0.940, +0.105)
    sr("earF",    0.89, 0.940, -0.105)

    # 14-joint STRAIGHT HORIZONTAL tail in default bind pose, progressively shorter toward tip!
    seg_lens = np.geomspace(0.110, 0.044, 14)
    seg_lens = seg_lens / float(seg_lens.sum()) * 1.12
    x_cur = float(rest[B["pelvis"], 0]) - 0.095
    y_tail = float(rest[B["pelvis"], 1]) - 0.008
    for i in range(14):
        rest[B[f"tail{i}"]] = (x_cur, y_tail, 0.0)
        x_cur -= float(seg_lens[i])

    # 6 real anatomical Ribcage + Sternum bones branching down off thoracic spine
    sr("ribCage1", 0.51, 0.74, 0.0)
    sr("ribCage2", 0.57, 0.74, 0.0)
    sr("ribCage3", 0.64, 0.74, 0.0)
    sr("sternum",  0.71, 0.72, 0.0)
    sr("ribNear",  0.59, 0.71, +0.14)
    sr("ribFar",   0.59, 0.71, -0.14)

    # 100% Bilaterally Symmetric 3D Quadruped Legs in Relaxed Square-Stand Rest Pose
    # (Adapted from dartsolarpunk/coral src/panther/skeleton.js: identical X/Y, mirrored +-Z)
    # Front legs: elbow (FNu/FFu) sits BACKWARD (-X) of shoulder; forearm angles slightly forward-down
    for prefix, sz in [("FN", +1.0), ("FF", -1.0)]:
        rest[B[prefix + "s"]] = (+0.430, 0.560, sz * 0.155)  # shoulder
        rest[B[prefix + "u"]] = (+0.300, 0.370, sz * 0.150)  # elbow (backward -X)
        rest[B[prefix + "f"]] = (+0.360, 0.130, sz * 0.145)  # wrist / carpus
        rest[B[prefix + "p"]] = (+0.460, 0.040, sz * 0.145)  # front paw

    # Hind legs: knee (RNt/RFt) sits FORWARD (+X) of hip; hock (RNs/RFs) sits BACKWARD (-X) of knee
    for prefix, sz in [("RN", +1.0), ("RF", -1.0)]:
        rest[B[prefix + "h"]] = (-0.560, 0.650, sz * 0.155)  # hip
        rest[B[prefix + "t"]] = (-0.430, 0.440, sz * 0.160)  # knee / stifle (forward +X)
        rest[B[prefix + "s"]] = (-0.680, 0.240, sz * 0.150)  # hock / heel (backward -X)
        rest[B[prefix + "k"]] = (-0.620, 0.080, sz * 0.145)  # ankle / metatarsal
        rest[B[prefix + "p"]] = (-0.530, 0.040, sz * 0.145)  # hind paw

    return rest

def segment_regions(fg, W, H):
    """Segment the 2D silhouette mask into clean anatomical region IDs:
      1 = torso/neck/head, 2 = jaw, 3 = ear, 4 = tail,
      5 = FN, 6 = FF, 7 = RN, 8 = RF
    """
    yy, xx = np.mgrid[0:H, 0:W]
    u = xx / float(W - 1)
    v = 1.0 - yy / float(H - 1)

    reg = np.zeros((H, W), dtype=np.uint8)
    reg[fg] = 1

    # Exact polyline distance segmentation between Tail S-curve and Rear-Near leg (eliminates split/ghost tail!)
    tail_poly = np.array([
        [0.24, 0.77], [0.18, 0.68], [0.12, 0.58], [0.04, 0.55],
        [0.015, 0.66], [0.075, 0.76], [0.165, 0.855]
    ], dtype=np.float32)
    rn_poly = np.array([
        [0.30, 0.68], [0.22, 0.52], [0.14, 0.39], [0.06, 0.16], [0.07, 0.06]
    ], dtype=np.float32)
    def poly_dist(uu, vv, poly):
        dmin = np.full_like(uu, 1e9, dtype=np.float32)
        for i in range(len(poly) - 1):
            ax, ay = poly[i]; bx, by = poly[i + 1]
            dx, dy = bx - ax, by - ay
            l2 = dx * dx + dy * dy + 1e-9
            t = np.clip(((uu - ax) * dx + (vv - ay) * dy) / l2, 0.0, 1.0)
            px = ax + t * dx; py = ay + t * dy
            d2 = (uu - px) ** 2 + (vv - py) ** 2
            dmin = np.minimum(dmin, d2)
        return np.sqrt(dmin)
    d_tail = poly_dist(u, v, tail_poly)
    d_rn   = poly_dist(u, v, rn_poly)
    # Strict tail S-curve segmentation: zero overlap with rear-leg thigh (which sits at u=0.13..0.25, v<0.56)!
    is_tail = fg & (u < 0.245) & (v > 0.50) & ((d_tail < d_rn * 0.88) | (u < 0.125))
    reg[is_tail] = 4

    rn_rf_split = 0.15 + 0.21 * np.clip(v / 0.60, 0, 1) ** 1.15
    is_rn = fg & (~is_tail) & (u < rn_rf_split) & (v < 0.64)
    is_rf = fg & (~is_tail) & (u >= rn_rf_split) & (u < 0.44) & (v < 0.56)
    is_rf &= (v < 0.56 - (u - 0.34) * 0.65)
    reg[is_rn] = 7
    reg[is_rf] = 8

    is_ff = fg & (u > 0.49) & (u < 0.635) & (v < 0.46)
    reg[is_ff] = 6

    fn_left = 0.695 - (v - 0.41) * 0.32
    fn_top = np.where(u < 0.76, 0.48 + (u - 0.67) * 0.14, 0.50 - (u - 0.76) * 0.9)
    is_fn = fg & (u > fn_left) & (v < fn_top)
    reg[is_fn] = 5

    is_jaw = fg & (u > 0.888) & (v > 0.58) & (v < 0.708)
    reg[is_jaw] = 2

    is_ear = fg & (u > 0.86) & (u < 0.945) & (v > 0.925)
    reg[is_ear] = 3

    return reg, u, v

def seg_weight_chain(pts_xy, chain_ids, rest):
    """Smooth 2-bone LBS projection onto a bone polyline chain."""
    N = len(pts_xy)
    K = len(chain_ids)
    joints = rest[chain_ids, :2]
    if K == 1:
        return np.full(N, chain_ids[0], np.uint8), np.full(N, chain_ids[0], np.uint8), np.ones(N, np.float32)

    best_d2 = np.full(N, 1e9, np.float32)
    best_seg = np.zeros(N, np.int32)
    best_t = np.zeros(N, np.float32)

    for s in range(K - 1):
        a = joints[s]
        b = joints[s + 1]
        ab = b - a
        ab2 = float(ab[0]*ab[0] + ab[1]*ab[1]) + 1e-8
        ap = pts_xy - a
        t = np.clip((ap[:, 0]*ab[0] + ap[:, 1]*ab[1]) / ab2, 0.0, 1.0)
        proj = a + t[:, None] * ab
        d2 = np.sum((pts_xy - proj) ** 2, axis=1)
        m = d2 < best_d2
        best_d2[m] = d2[m]
        best_seg[m] = s
        best_t[m] = t[m]

    t_s = best_t * best_t * (3.0 - 2.0 * best_t)
    b0 = np.array([chain_ids[s] for s in best_seg], dtype=np.uint8)
    b1 = np.array([chain_ids[s + 1] for s in best_seg], dtype=np.uint8)
    w0 = (1.0 - t_s).astype(np.float32)
    return b0, b1, w0

def render_turntable(X, Y, Z, COL, out_path):
    """Render 4-panel 3D orthographic turntable (Side, Front, 3/4, Top) to verify muscular breadth."""
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    pw, ph = 480, 420
    canvas = Image.new("RGB", (pw * 2, ph * 2), (8, 12, 22))
    draw = ImageDraw.Draw(canvas)

    # Center cloud around torso center for clean framing
    cx = float(np.mean(X))
    cy = float(np.mean(Y))
    cz = 0.0
    Xc, Yc, Zc = X - cx, Y - cy, Z - cz

    views = [
        ("SIDE (X-Y, yaw=0)", 0.0, 0.0, 0, 0, 185.0),
        ("FRONT (Z-Y, yaw=-90 deg)", -math.pi * 0.5, 0.0, 1, 0, 220.0),
        ("3/4 HERO (yaw=-38 deg, pitch=14 deg)", -0.66, 0.24, 0, 1, 195.0),
        ("TOP (X-Z, pitch=90 deg)", 0.0, math.pi * 0.5, 1, 1, 195.0),
    ]

    for title, yaw, pitch, gx, gy, sc in views:
        cyw, syw = math.cos(yaw), math.sin(yaw)
        cpt, spt = math.cos(pitch), math.sin(pitch)
        x1 = Xc * cyw + Zc * syw
        z1 = -Xc * syw + Zc * cyw
        y2 = Yc * cpt - z1 * spt
        z2 = Yc * spt + z1 * cpt

        # Painter's sort back-to-front on a 40k subsample for crisp fast diagnostic
        step = max(1, len(X) // 45000)
        xs = x1[::step]; ys = y2[::step]; zs = z2[::step]; cs = COL[::step]
        order = np.argsort(zs)
        xs = xs[order]; ys = ys[order]; zs = zs[order]; cs = cs[order]

        ix = np.round(pw * 0.5 + xs * sc).astype(np.int32)
        iy = np.round(ph * 0.54 - ys * sc).astype(np.int32)
        valid = (ix >= 1) & (ix < pw - 1) & (iy >= 24) & (iy < ph - 1)
        ix, iy, zs, cs = ix[valid], iy[valid], zs[valid], cs[valid]

        panel = np.zeros((ph, pw, 3), dtype=np.uint8)
        panel[:, :] = (8, 12, 22)
        # Depth shading
        zmin, zmax = float(zs.min()), float(zs.max()) + 1e-5
        df = 0.55 + 0.45 * ((zs - zmin) / (zmax - zmin))
        rgb8 = np.clip(cs * df[:, None] * 255.0, 0, 255).astype(np.uint8)
        panel[iy, ix] = rgb8
        panel[iy, ix + 1] = np.maximum(panel[iy, ix + 1], (rgb8 * 0.7).astype(np.uint8))

        p_im = Image.fromarray(panel)
        canvas.paste(p_im, (gx * pw, gy * ph))
        draw.rectangle([gx * pw, gy * ph, (gx + 1) * pw - 1, (gy + 1) * ph - 1], outline=(35, 55, 85))
        draw.text((gx * pw + 12, gy * ph + 8), title, fill=(140, 215, 255))

    canvas.save(out_path)
    print(f"Saved turntable diagnostic: {out_path}")

def generate():
    rng = np.random.RandomState(42)
    rgb, fg, W, H, aspect = load_cropped()
    rest = build_rest_skeleton(aspect)
    reg, U, V = segment_regions(fg, W, H)

    # Global EDT on closed torso silhouette so ribcage grooves don't pinch the 3D cross-section flat
    fg_closed = binary_closing(fg, iterations=10) | fg
    edt_all = distance_transform_edt(fg).astype(np.float32)
    edt_solid = gaussian_filter(distance_transform_edt(fg_closed).astype(np.float32), sigma=3.5)
    edt_all_s = gaussian_filter(edt_all, sigma=2.5)

    # Per-region EDT for limbs, tail, jaw, ears
    edt_reg = np.zeros_like(edt_all)
    for rid in range(1, 9):
        m = reg == rid
        if m.any():
            d = distance_transform_edt(m).astype(np.float32)
            mx = float(d.max()) + 1e-6
            edt_reg[m] = np.clip(d[m] / mx, 0.0, 1.0)

    lum = rgb.max(axis=2)
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    grad = np.hypot(gx, gy)
    is_edge = fg & (edt_all < 4.5)
    weight_map = np.zeros((H, W), dtype=np.float32)
    weight_map[fg] = 1.0 + 2.2 * np.clip(grad[fg] * 6.0, 0, 1) + 1.4 * is_edge[fg].astype(np.float32)
    weight_map[fg & (U > 0.80)] *= 1.55
    weight_map[fg & (U > 0.48) & (U < 0.72) & (V > 0.54)] *= 1.35
    weight_map[fg & (V < 0.14)] *= 1.35

    # Sample torso+head+jaw+ears ONLY (exclude tail reg==4 and old asymmetric 2D-photo legs reg 5..8;
    # trim the hanging 2D-photo front-arm stub below the feline brisket curve so chest/shoulder is 100% clean!)
    X_grid, Y_grid = uv_to_xy(U, V, aspect)
    brisket_min_y = np.interp(X_grid, [-0.60, -0.20, 0.15, 0.46, 0.62, 0.74], [0.58, 0.50, 0.46, 0.46, 0.52, 0.60])
    clean_torso = (reg == 1) & (Y_grid >= brisket_min_y)
    fg_body = fg & (clean_torso | (reg == 2) | (reg == 3))
    ys_fg, xs_fg = np.where(fg_body)
    probs = weight_map[ys_fg, xs_fg]
    probs /= probs.sum()

    N_SURF = 47000
    N_VOL  = 13500
    N_LEGS = 42000  # 10,500 particles per leg x 4 = 100% bilaterally symmetric 3D muscular legs
    N_TAIL = 13000
    N_HERO = 4500

    def depth_profile(u, v, rid, ds, dr, lval):
        """Full muscular 3D Z-breadth profile (~1.95x wider than v11) with rounded
        elliptical cross-sections matching Justin's Tripo3D 3/4 Blue Panther model."""
        zc = np.zeros_like(u)
        hz = np.zeros_like(u)

        # Torso / Neck / Head (rid == 1)
        m1 = rid == 1
        if m1.any():
            uu = u[m1]
            # Full muscular feline half-width profile:
            # rump(0.32):0.255, waist(0.45):0.205, ribcage(0.56):0.255,
            # broad muscular shoulders/chest(0.66):0.278, neck(0.77):0.200,
            # fuller rounded cranium(0.86):0.188, broad cheeks/muzzle(0.92..0.99):0.165..0.105
            max_w = np.interp(uu,
                [0.24, 0.32, 0.45, 0.56, 0.66, 0.77, 0.86, 0.92, 0.99],
                [0.190, 0.255, 0.205, 0.255, 0.278, 0.200, 0.188, 0.165, 0.105])
            ref_d = np.interp(uu, [0.25, 0.58, 0.78, 0.94], [52.0, 62.0, 42.0, 25.0])
            dn = np.clip(ds[m1] / ref_d, 0.0, 1.0)
            # True elliptical cross-section sqrt(dn*(2-dn)) -> full rounded cylinder, never flat slab!
            ell = np.sqrt(np.clip(dn * (2.0 - dn), 0.03, 1.0))
            h = max_w * ell
            # Sculpted 3-groove ribcage relief on both flanks (bright ribs proud, dark grooves recessed)
            in_rib = (uu > 0.47) & (uu < 0.68) & (v[m1] > 0.52)
            h[in_rib] *= (0.80 + 0.28 * np.clip(lval[m1][in_rib], 0, 1))
            hz[m1] = h

        # Jaw (rid == 2)
        m2 = rid == 2
        if m2.any():
            d2 = np.clip(dr[m2], 0.04, 1.0)
            hz[m2] = 0.098 * np.sqrt(d2 * (2.0 - d2))

        # Ears (rid == 3) -> wide twin ears at ±0.105
        m3 = rid == 3
        if m3.any():
            side = np.where(rng.rand(m3.sum()) < 0.5, 1.0, -1.0)
            zc[m3] = side * 0.105
            d3 = np.clip(dr[m3], 0.05, 1.0)
            hz[m3] = 0.040 * np.sqrt(d3 * (2.0 - d3))

        # Tail (rid == 4) -> muscular feline tail tapering to curled tip
        m4 = rid == 4
        if m4.any():
            tw = np.interp(u[m4], [0.02, 0.12, 0.25], [0.028, 0.042, 0.072])
            d4 = np.clip(dr[m4], 0.06, 1.0)
            hz[m4] = tw * np.sqrt(d4 * (2.0 - d4))

        # 4 Muscular Legs: clearly separated in Z with rounded cylindrical cross-sections!
        leg_cfg = [
            (5, +0.145, 0.104, 0.056),  # FN (front-near)
            (6, -0.145, 0.098, 0.052),  # FF (front-far)
            (7, +0.155, 0.114, 0.056),  # RN (rear-near muscular haunch)
            (8, -0.155, 0.106, 0.052),  # RF (rear-far)
        ]
        for lrid, z_off, w_top, w_bot in leg_cfg:
            ml = rid == lrid
            if ml.any():
                vv = v[ml]
                top_blend = np.clip((vv - 0.48) / 0.18, 0.0, 1.0)
                zc[ml] = z_off * (1.0 - 0.35 * top_blend)
                lw = w_bot + (w_top - w_bot) * np.clip(vv / 0.62, 0, 1)
                lw = np.where(vv < 0.09, lw * 1.24, lw)
                dl = np.clip(dr[ml], 0.05, 1.0)
                hz[ml] = lw * np.sqrt(dl * (2.0 - dl))

        return zc, hz

    # Sample surface + volume points
    n_main = N_SURF + N_VOL
    idx = rng.choice(len(xs_fg), size=n_main, replace=True, p=probs)
    px = xs_fg[idx].astype(np.float32) + rng.uniform(-0.45, 0.45, n_main)
    py = ys_fg[idx].astype(np.float32) + rng.uniform(-0.45, 0.45, n_main)
    pxi = np.clip(np.round(px).astype(np.int32), 0, W - 1)
    pyi = np.clip(np.round(py).astype(np.int32), 0, H - 1)

    u = px / float(W - 1)
    v = 1.0 - py / float(H - 1)
    x, y = uv_to_xy(u, v, aspect)
    rid = reg[pyi, pxi]
    col = rgb[pyi, pxi].copy()
    da = edt_all_s[pyi, pxi]
    ds = edt_solid[pyi, pxi]
    dr = edt_reg[pyi, pxi]
    lval = lum[pyi, pxi]

    zc, hz = depth_profile(u, v, rid, ds, dr, lval)

    z = np.zeros(n_main, dtype=np.float32)
    nx = np.zeros(n_main, dtype=np.float32)
    ny = np.zeros(n_main, dtype=np.float32)
    nz = np.zeros(n_main, dtype=np.float32)
    sz = np.zeros(n_main, dtype=np.float32)

    gy_d, gx_d = np.gradient(edt_all_s)
    onx = -gx_d[pyi, pxi]
    ony = +gy_d[pyi, pxi]
    onlen = np.hypot(onx, ony) + 1e-6
    onx /= onlen
    ony /= onlen

    # Symmetric 50/50 left/right sides so full 360° yaw turns are equally luminous from EVERY angle!
    s_side = np.where(rng.rand(N_SURF) < 0.5, 1.0, -1.0)
    # Wrap rim particles cleanly around the rounded elliptical 3D silhouette (no flat side walls!)
    rim_fac = np.clip((7.0 - da[:N_SURF]) / 7.0, 0.0, 1.0)
    theta = rng.uniform(0.0, math.pi * 0.5, N_SURF)
    z_shell = np.where(rim_fac > 0.15, np.sin(theta), 0.94 + 0.06 * rng.rand(N_SURF))
    z[:N_SURF] = zc[:N_SURF] + s_side * hz[:N_SURF] * z_shell

    # Smooth 3D surface normals matching the rounded elliptical shell
    nz_s = s_side * np.sqrt(np.clip(1.0 - rim_fac * rim_fac * 0.88, 0.06, 1.0))
    nxy_s = np.sqrt(np.clip(1.0 - nz_s * nz_s, 0.0, 1.0))
    nx[:N_SURF] = onx[:N_SURF] * nxy_s
    ny[:N_SURF] = ony[:N_SURF] * nxy_s
    nz[:N_SURF] = nz_s

    sz[:N_SURF] = 0.55 + 0.35 * rim_fac + 0.15 * rng.rand(N_SURF)

    # Volumetric interior points: fill the broader 3D core densely for solid presence in front/3/4/top views
    z_vol = rng.uniform(-0.88, 0.88, N_VOL)
    z[N_SURF:] = zc[N_SURF:] + hz[N_SURF:] * z_vol
    nx[N_SURF:] = onx[N_SURF:] * 0.55
    ny[N_SURF:] = ony[N_SURF:] * 0.55
    nz[N_SURF:] = np.sign(z_vol + 1e-4) * 0.65
    col[N_SURF:] *= 0.66
    sz[N_SURF:] = 0.54 + 0.26 * rng.rand(N_VOL)

    # ---- ONE SINGLE UNIFIED Voxel-Remeshed Watertight 3D Solid-Shell + Blender 4.2.3 + Cotangent-Laplacian Bone Heat ----
    # Adapted from dartsolarpunk/coral (tools/bake-panther.py):
    #   - Cotangent-Laplacian bone-heat solve (K + M)W = M*G
    #   - Per-region bone allow-lists (preserving 6 ribcage/sternum bones, 14 straight tail bones, hinged jaw)
    #   - Chest & armpit release rule (fade front-leg weights off chest/ribcage -> chest/sternum/rib3)
    #   - 40-round alternating soft top-4 cut with neighbor graph smoothing
    rest_npz = "/tmp/panther_rest_v25.npz"
    shell_npz = "/tmp/panther_shell_weights_v25.npz"
    np.savez(rest_npz, rest=rest)
    blender_bin = "/home/box/apps/blender-4.2.3-linux-x64/blender"
    heat_py = "/workspace/dartmeadow-studio/tools/blender_heat_weights.py"
    print("Running Blender 4.2.3 headless Unified Solid-Shell ARMATURE_AUTO Bone Heat Weighting...")
    subprocess.run(
        [blender_bin, "--background", "--python", heat_py, "--", rest_npz, shell_npz],
        check=True
    )
    sh_data = np.load(shell_npz)
    body_pos  = sh_data["body_pos"].astype(np.float64)
    body_tris = sh_data["body_tris"].astype(np.int32)
    body_b4   = sh_data["body_b4"].astype(np.uint8)
    body_w4   = sh_data["body_w4"].astype(np.float32)
    tail_pos  = sh_data["tail_pos"].astype(np.float64)
    tail_tris = sh_data["tail_tris"].astype(np.int32)
    tail_b4   = sh_data["tail_b4"].astype(np.uint8)
    tail_w4   = sh_data["tail_w4"].astype(np.float32)

    def cotangent_laplacian(P, I):
        # Adapted from dartsolarpunk/coral (tools/bake-panther.py: laplacian)
        nv = len(P)
        rows, cols, vals = [], [], []
        A = np.zeros(nv, dtype=np.float64)
        for k in range(3):
            ii, jj, oo = I[:, k], I[:, (k + 1) % 3], I[:, (k + 2) % 3]
            uu = P[ii] - P[oo]
            vv = P[jj] - P[oo]
            cr = np.linalg.norm(np.cross(uu, vv), axis=1)
            cc = np.clip((uu * vv).sum(axis=1) / np.maximum(cr, 1e-12), 0.02, 6.0) * 0.5
            rows.append(ii); cols.append(jj); vals.append(cc)
            rows.append(jj); cols.append(ii); vals.append(cc)
            np.add.at(A, ii, cr / 6.0)
        W_mat = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(nv, nv))
        K = sp.diags(np.asarray(W_mat.sum(axis=1)).ravel()) - W_mat
        return K, np.maximum(A, 1e-10)

    def segdist3(P, a, b):
        # Adapted from dartsolarpunk/coral (tools/bake-panther.py: segdist)
        a = np.asarray(a, dtype=np.float64)
        b = np.asarray(b, dtype=np.float64)
        d = b - a
        t = np.clip(((P - a) @ d) / max(float(d @ d), 1e-12), 0.0, 1.0)
        return np.linalg.norm(P - a - t[:, None] * d[None, :], axis=1)

    def smoothstep_np(a, b, v):
        t = np.clip((v - a) / (b - a), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    def build_adjacency(P, I):
        nv = len(P)
        e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]], axis=0)
        L_e = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1)
        Adj = sp.csr_matrix((1.0 / np.maximum(L_e, 1e-4), (e[:, 0], e[:, 1])), shape=(nv, nv))
        Adj = Adj + Adj.T
        deg = np.maximum(np.asarray(Adj.sum(axis=1)).ravel(), 1e-8)
        return sp.diags(1.0 / deg) @ Adj

    def top4_quant(W):
        # Adapted from dartsolarpunk/coral (tools/bake-panther.py: top4)
        o = np.argsort(-W, axis=1)[:, :5]
        ix = o[:, :4].astype(np.uint8)
        w = np.take_along_axis(W, ix, axis=1)
        fifth = np.take_along_axis(W, o[:, 4:5], axis=1)
        w = np.maximum(w - np.maximum(fifth, 0.004), 0.0)
        s = np.maximum(w.sum(axis=1, keepdims=True), 1e-8)
        w = w / s
        return ix, w.astype(np.float32)

    def solve_shell_skin(P, I, b4_seed, w4_seed, is_tail=False):
        # Adapted from dartsolarpunk/coral (tools/bake-panther.py: skin)
        nv = len(P)
        G = np.zeros((nv, NB), dtype=np.float64)
        rows = np.arange(nv)
        for k in range(4):
            np.add.at(G, (rows, b4_seed[:, k]), w4_seed[:, k])
        gsum = np.maximum(G.sum(axis=1, keepdims=True), 1e-8)
        G /= gsum

        # Per-region bone allow-lists (enforcing strict anatomical separation while keeping 6 ribcage/sternum bones)
        if not is_tail:
            # Disallow tail, jaw, ear bones on unified body shell
            for bid in [B["jaw"], B["earN"], B["earF"]] + [B[f"tail{i}"] for i in range(14)]:
                G[:, bid] = 0.0
            # Disallow cross-side limb bleeding (Near +Z vs Far -Z legs)
            fn_ids = [B["FNs"], B["FNu"], B["FNf"], B["FNp"]]
            ff_ids = [B["FFs"], B["FFu"], B["FFf"], B["FFp"]]
            rn_ids = [B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]]
            rf_ids = [B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]]
            neg_z = P[:, 2] < -0.015
            pos_z = P[:, 2] > +0.015
            G[np.ix_(neg_z, fn_ids + rn_ids)] = 0.0
            G[np.ix_(pos_z, ff_ids + rf_ids)] = 0.0
            # Ensure head/neck never steal leg weights and lower legs never steal spine
            low_leg = P[:, 1] < 0.42
            torso_core = [B["pelvis"], B["lumbar1"], B["lumbar2"], B["rib1"], B["rib2"], B["rib3"], B["chest"], B["neck1"], B["neck2"], B["head"]]
            G[np.ix_(low_leg, torso_core)] *= 0.05
            gsum = np.maximum(G.sum(axis=1, keepdims=True), 1e-8)
            G /= gsum
            ls = 0.052
        else:
            tail_allow = set(TAIL_CHAIN)
            for bid in range(NB):
                if bid not in tail_allow:
                    G[:, bid] = 0.0
            gsum = np.maximum(G.sum(axis=1, keepdims=True), 1e-8)
            G /= gsum
            ls = 0.036

        # Cotangent-Laplacian bone-heat solve: (K + M) W = M @ G
        K, A = cotangent_laplacian(P, I)
        H_val = 1.0 / (ls * ls)
        M = sp.diags(H_val * A)
        lu = spl.splu((K + M).tocsc())
        W = lu.solve(M @ G)
        W = np.maximum(W, 0.0)
        W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-8)

        if not is_tail:
            # Chest & Armpit Release Rule (adapted from dartsolarpunk/coral tools/bake-panther.py):
            # Fade front-leg weights off the central chest/ribcage/armpit and transfer to chest/sternum/rib3
            # so scapulae pump cleanly while the brisket/chest stays solid with zero notch/tearing.
            d_fn_u = segdist3(P, rest[B["FNs"]], rest[B["FNu"]])
            d_fn_f = segdist3(P, rest[B["FNu"]], rest[B["FNf"]])
            d_fn_p = segdist3(P, rest[B["FNf"]], rest[B["FNp"]])
            d_ff_u = segdist3(P, rest[B["FFs"]], rest[B["FFu"]])
            d_ff_f = segdist3(P, rest[B["FFu"]], rest[B["FFf"]])
            d_ff_p = segdist3(P, rest[B["FFf"]], rest[B["FFp"]])
            # Only release arm weight in the upper chest/armpit zone (y > 0.36), NEVER on lower forearm/wrist/paw!
            armpit_zone = smoothstep_np(0.32, 0.44, P[:, 1])
            lat_n = smoothstep_np(0.035, 0.115, P[:, 2])
            lat_f = smoothstep_np(0.035, 0.115, -P[:, 2])
            keep_fn_u = 1.0 - armpit_zone * (1.0 - smoothstep_np(0.22, 0.11, d_fn_u) * lat_n)
            keep_fn_f = 1.0 - armpit_zone * (1.0 - smoothstep_np(0.18, 0.09, np.minimum(d_fn_f, d_fn_p)) * lat_n)
            keep_ff_u = 1.0 - armpit_zone * (1.0 - smoothstep_np(0.22, 0.11, d_ff_u) * lat_f)
            keep_ff_f = 1.0 - armpit_zone * (1.0 - smoothstep_np(0.18, 0.09, np.minimum(d_ff_f, d_ff_p)) * lat_f)
            rel = np.zeros(nv, dtype=np.float64)
            for bid, kp in [
                (B["FNu"], keep_fn_u), (B["FNf"], keep_fn_f), (B["FNp"], keep_fn_f),
                (B["FFu"], keep_ff_u), (B["FFf"], keep_ff_f), (B["FFp"], keep_ff_f),
            ]:
                rel += W[:, bid] * (1.0 - kp)
                W[:, bid] *= kp
            # Route released brisket/armpit weight cleanly to chest, sternum, and rib3
            front_f = smoothstep_np(0.18, 0.42, P[:, 0])
            low_f   = smoothstep_np(0.72, 0.48, P[:, 1])
            W[:, B["chest"]]   += rel * front_f * (1.0 - 0.55 * low_f)
            W[:, B["sternum"]] += rel * front_f * (0.55 * low_f)
            W[:, B["rib3"]]    += rel * (1.0 - front_f)
            W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-8)

        # 40-round alternating soft top-4 cut with neighbor graph smoothing
        # (adapted from dartsolarpunk/coral tools/bake-panther.py)
        Adj = build_adjacency(P, I)
        W = W ** 1.12
        W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-8)
        for it in range(40):
            o5 = np.sort(W, axis=1)[:, -5:-4]
            Q = np.maximum(W - o5 * min(1.0, 0.25 + it / 25.0), 0.0)
            Q /= np.maximum(Q.sum(axis=1, keepdims=True), 1e-8)
            W = (0.35 * Q + 0.65 * (Adj @ Q)) if it < 39 else Q

        return top4_quant(W)

    print("Solving Cotangent-Laplacian bone-heat + chest/armpit release + 40-round soft top-4 cut on BodyShell...")
    body_b4, body_w4 = solve_shell_skin(body_pos, body_tris, body_b4, body_w4, is_tail=False)
    print("Solving Cotangent-Laplacian bone-heat + 40-round soft top-4 cut on TailShell...")
    tail_b4, tail_w4 = solve_shell_skin(tail_pos, tail_tris, tail_b4, tail_w4, is_tail=True)

    n_main = len(x)
    b4 = np.full((n_main, 4), B["pelvis"], dtype=np.uint8)
    w4 = np.zeros((n_main, 4), dtype=np.float32)
    w4[:, 0] = 1.0
    pts_3d = np.stack([x, y, z], axis=1).astype(np.float32)

    def transfer_from_verts4(mask, sv, sb4, sw4, k=14, allowed_chain=None):
        if not mask.any():
            return
        tree = cKDTree(sv.astype(np.float32))
        kk = min(k, len(sv))
        dists, idxs = tree.query(pts_3d[mask], k=kk)
        if kk == 1:
            dists = dists[:, None]; idxs = idxs[:, None]
        inv_w = 1.0 / ((dists + 0.008) ** 2)
        inv_w /= inv_w.sum(axis=1, keepdims=True)

        m_n = int(mask.sum())
        acc = np.zeros((m_n, NB), dtype=np.float32)
        rows = np.arange(m_n)[:, None]
        for slot in range(4):
            np.add.at(acc, (rows, sb4[idxs, slot]), inv_w * sw4[idxs, slot])

        ob4, ow4 = top4_quant(acc)
        if allowed_chain is not None:
            ord_map = {bid: i for i, bid in enumerate(allowed_chain)}
            for j in range(m_n):
                o0 = ord_map.get(int(ob4[j, 0]), -99)
                for s_i in range(1, 4):
                    os_i = ord_map.get(int(ob4[j, s_i]), -99)
                    if abs(o0 - os_i) > 2:
                        ob4[j, s_i] = ob4[j, 0]
                        ow4[j, s_i] = 0.0
                sw_s = float(ow4[j].sum())
                if sw_s > 1e-6:
                    ow4[j] /= sw_s
                else:
                    ow4[j] = [1.0, 0.0, 0.0, 0.0]

        b4[mask] = ob4
        w4[mask] = ow4

    # 1. Unified seamless torso+head+neck 4-bone transfer from symmetric BodyShell
    transfer_from_verts4(np.ones(n_main, dtype=bool), body_pos, body_b4, body_w4, k=14)

    # 2. Synthesize 42,000 (10,500 per leg) 100% bilaterally symmetric 3D muscular volumetric leg particles
    #    Directly along the symmetric FN/FF and RN/RF bone chains, with Blender+Cotangent-Laplacian 4-bone skinning!
    vm_pos = body_pos[:, 2] >= -0.015
    vm_neg = body_pos[:, 2] <= +0.015
    tree_pos = cKDTree(body_pos[vm_pos].astype(np.float32))
    tree_neg = cKDTree(body_pos[vm_neg].astype(np.float32))
    b4_pos, w4_pos = body_b4[vm_pos], body_w4[vm_pos]
    b4_neg, w4_neg = body_b4[vm_neg], body_w4[vm_neg]

    def synth_3d_leg(chain_pts, radii_x, radii_z, n_pts, z_sign, seed_offset, leg_bone_ids):
        lrng = np.random.RandomState(700 + seed_offset)
        pts_arr = np.asarray(chain_pts, dtype=np.float32)
        seg_vecs = pts_arr[1:] - pts_arr[:-1]
        seg_lens = np.linalg.norm(seg_vecs, axis=1)
        cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
        total_l = float(cum[-1])
        s_knots = cum / total_l

        n_lsurf = int(n_pts * 0.76)
        n_lvol  = n_pts - n_lsurf
        s_val = np.concatenate([lrng.rand(n_lsurf), lrng.rand(n_lvol)]).astype(np.float32)
        # Piecewise linear centerline + tangent + smooth muscular radius interpolation
        cx = np.interp(s_val, s_knots, pts_arr[:, 0])
        cy = np.interp(s_val, s_knots, pts_arr[:, 1])
        cz = np.interp(s_val, s_knots, pts_arr[:, 2])
        # Compute local tangent from finite diff along centerline
        eps_s = 0.004
        tx_v = np.interp(np.clip(s_val + eps_s, 0, 1), s_knots, pts_arr[:, 0]) - np.interp(np.clip(s_val - eps_s, 0, 1), s_knots, pts_arr[:, 0])
        ty_v = np.interp(np.clip(s_val + eps_s, 0, 1), s_knots, pts_arr[:, 1]) - np.interp(np.clip(s_val - eps_s, 0, 1), s_knots, pts_arr[:, 1])
        tz_v = np.interp(np.clip(s_val + eps_s, 0, 1), s_knots, pts_arr[:, 2]) - np.interp(np.clip(s_val - eps_s, 0, 1), s_knots, pts_arr[:, 2])
        tl = np.sqrt(tx_v*tx_v + ty_v*ty_v + tz_v*tz_v) + 1e-6
        tx_v /= tl; ty_v /= tl; tz_v /= tl
        # Orthonormal cross-section basis (u1 in X-Y plane perpendicular to tangent, u2 ~ Z)
        u1x, u1y, u1z = -ty_v, tx_v, np.zeros_like(tx_v)
        u1l = np.sqrt(u1x*u1x + u1y*u1y) + 1e-6
        u1x /= u1l; u1y /= u1l
        u2x = ty_v * u1z - tz_v * u1y
        u2y = tz_v * u1x - tx_v * u1z
        u2z = tx_v * u1y - ty_v * u1x
        u2l = np.sqrt(u2x*u2x + u2y*u2y + u2z*u2z) + 1e-6
        u2x /= u2l; u2y /= u2l; u2z /= u2l

        rx = np.interp(s_val, s_knots, radii_x).astype(np.float32)
        rz = np.interp(s_val, s_knots, radii_z).astype(np.float32)
        # Rounded paw pad at bottom tip (s > 0.90) & smooth shoulder/hip cap at top (s < 0.08)
        top_cap = np.where(s_val < 0.06, np.sqrt(np.clip(0.35 + 0.65 * (s_val / 0.06), 0.25, 1.0)), 1.0)
        paw_bulge = np.where(s_val > 0.88, 1.0 + 0.22 * np.sin(np.clip((s_val - 0.88) / 0.12, 0, 1) * math.pi), 1.0)
        rx = rx * top_cap * paw_bulge
        rz = rz * top_cap * paw_bulge

        ang = lrng.uniform(0.0, 2.0 * math.pi, n_pts).astype(np.float32)
        rf = np.concatenate([
            lrng.uniform(0.84, 1.0, n_lsurf),
            np.sqrt(lrng.uniform(0.0, 0.82, n_lvol))
        ]).astype(np.float32)
        ca, sa = np.cos(ang), np.sin(ang)
        lx = cx + rf * (rx * ca * u1x + rz * sa * u2x)
        ly = cy + rf * (rx * ca * u1y + rz * sa * u2y)
        lz = cz + rf * (rx * ca * u1z + rz * sa * u2z)
        # Clamp paw bottoms cleanly to y >= 0.015 so paws sit flush on ground
        ly = np.maximum(ly, 0.015)

        lnx = ca * u1x + sa * u2x
        lny = ca * u1y + sa * u2y
        lnz = ca * u1z + sa * u2z
        lnl = np.sqrt(lnx*lnx + lny*lny + lnz*lnz) + 1e-6
        lnx /= lnl; lny /= lnl; lnz /= lnl

        # Match the luminous Blue Panther palette (outer flank bright cyan-blue, inner shadow deep cobalt)
        outer = np.clip(lnz * z_sign * 0.5 + 0.5, 0.0, 1.0)
        dorsal = np.clip(lny * 0.5 + 0.5, 0.0, 1.0)
        lit_f = np.clip(0.55 * outer + 0.45 * dorsal, 0.0, 1.0)
        paw_glow = np.clip((s_val - 0.82) / 0.18, 0.0, 1.0) * 0.14
        lcol = np.zeros((n_pts, 3), dtype=np.float32)
        lcol[:, 0] = 0.01 + 0.03 * lit_f + 0.04 * paw_glow
        lcol[:, 1] = 0.22 + 0.54 * (lit_f ** 1.05) + 0.16 * paw_glow
        lcol[:, 2] = 0.56 + 0.42 * (lit_f ** 0.72) + 0.06 * paw_glow
        lcol[n_lsurf:] *= 0.66
        lcol *= lrng.uniform(0.92, 1.08, (n_pts, 1)).astype(np.float32)
        lcol = np.clip(lcol, 0.0, 1.0)
        lsz = np.concatenate([
            0.54 + 0.30 * lrng.rand(n_lsurf),
            0.46 + 0.24 * lrng.rand(n_lvol)
        ]).astype(np.float32)

        # Transfer smooth 4-bone cotangent-Laplacian weights from matching +-Z half of BodyShell
        lpts = np.stack([lx, ly, lz], axis=1).astype(np.float32)
        tr = tree_pos if z_sign > 0 else tree_neg
        sb4, sw4 = (b4_pos, w4_pos) if z_sign > 0 else (b4_neg, w4_neg)
        ldists, lidxs = tr.query(lpts, k=14)
        linv = 1.0 / ((ldists + 0.008) ** 2)
        linv /= linv.sum(axis=1, keepdims=True)
        lacc = np.zeros((n_pts, NB), dtype=np.float32)
        lrows = np.arange(n_pts)[:, None]
        for slot in range(4):
            np.add.at(lacc, (lrows, sb4[lidxs, slot]), linv * sw4[lidxs, slot])
        # Below the shoulder/hip blend zone (s_val > 0.20), strictly allow ONLY this leg's own bones (zero rib3/sternum pull!)
        low_m = s_val > 0.20
        if low_m.any():
            allow_mask = np.zeros(NB, dtype=np.float32)
            allow_mask[leg_bone_ids] = 1.0
            lacc[low_m] *= allow_mask[None, :]
            rs = lacc[low_m].sum(axis=1)
            empty = rs < 1e-6
            if empty.any():
                idx_low = np.where(low_m)[0][empty]
                lacc[idx_low, leg_bone_ids[-1]] = 1.0
        lb4, lw4 = top4_quant(lacc)
        return lx, ly, lz, lnx, lny, lnz, lcol, lsz, lb4, lw4

    n_each_leg = N_LEGS // 4
    leg_specs = [
        # Front-Near (+Z) and Front-Far (-Z): IDENTICAL radii & bone-chain lengths (100% symmetric!)
        ([rest[B["FNs"]] + np.array([-0.02, 0.09, -0.02]), rest[B["FNs"]], rest[B["FNu"]], rest[B["FNf"]], rest[B["FNp"]]],
         [0.106, 0.098, 0.078, 0.058, 0.058], [0.096, 0.090, 0.072, 0.054, 0.056], +1.0, 5, 1, [B["FNs"], B["FNu"], B["FNf"], B["FNp"]]),
        ([rest[B["FFs"]] + np.array([-0.02, 0.09, +0.02]), rest[B["FFs"]], rest[B["FFu"]], rest[B["FFf"]], rest[B["FFp"]]],
         [0.106, 0.098, 0.078, 0.058, 0.058], [0.096, 0.090, 0.072, 0.054, 0.056], -1.0, 6, 2, [B["FFs"], B["FFu"], B["FFf"], B["FFp"]]),
        # Rear-Near (+Z) and Rear-Far (-Z): IDENTICAL radii & bone-chain lengths (100% symmetric!)
        ([rest[B["pelvis"]] + np.array([0.02, -0.02, +0.140]), rest[B["RNh"]], rest[B["RNt"]], rest[B["RNs"]], rest[B["RNk"]], rest[B["RNp"]]],
         [0.138, 0.126, 0.098, 0.072, 0.056, 0.056], [0.118, 0.110, 0.088, 0.066, 0.052, 0.054], +1.0, 7, 3, [B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]]),
        ([rest[B["pelvis"]] + np.array([0.02, -0.02, -0.140]), rest[B["RFh"]], rest[B["RFt"]], rest[B["RFs"]], rest[B["RFk"]], rest[B["RFp"]]],
         [0.138, 0.126, 0.098, 0.072, 0.056, 0.056], [0.118, 0.110, 0.088, 0.066, 0.052, 0.054], -1.0, 8, 4, [B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]]),
    ]
    for c_pts, rx_l, rz_l, zs_l, r_id, s_off, lb_ids in leg_specs:
        lx, ly, lz, lnx, lny, lnz, lcol, lsz, lb4, lw4 = synth_3d_leg(c_pts, rx_l, rz_l, n_each_leg, zs_l, s_off, lb_ids)
        x   = np.concatenate([x, lx]);     y   = np.concatenate([y, ly]);     z   = np.concatenate([z, lz])
        nx  = np.concatenate([nx, lnx]);   ny  = np.concatenate([ny, lny]);   nz  = np.concatenate([nz, lnz])
        col = np.concatenate([col, lcol]); sz  = np.concatenate([sz, lsz])
        b4  = np.concatenate([b4, lb4], axis=0)
        w4  = np.concatenate([w4, lw4], axis=0)
        rid = np.concatenate([rid, np.full(n_each_leg, r_id, dtype=np.uint8)])
        u   = np.concatenate([u, np.zeros(n_each_leg, dtype=np.float32)])
        v   = np.concatenate([v, np.zeros(n_each_leg, dtype=np.float32)])

    # 3. Synthesize 13,000 silky-smooth STRAIGHT tapered 3D volumetric tail particles along tail0..tail13!
    t_x0 = float(rest[B["pelvis"], 0]) - 0.045
    t_x1 = float(rest[B["tail13"], 0]) - 0.032
    t_y0 = float(rest[B["pelvis"], 1]) - 0.008
    t_len = t_x0 - t_x1
    n_tsurf = 9600
    n_tvol  = N_TAIL - n_tsurf
    s_all = np.concatenate([rng.rand(n_tsurf) ** 0.92, rng.rand(n_tvol) ** 0.95]).astype(np.float32)
    tx = t_x0 - s_all * t_len
    r_base = 0.084 * ((1.0 - s_all) ** 1.25) + 0.023 * s_all
    tip_cap = np.where(s_all > 0.96, np.sqrt(np.clip(1.0 - ((s_all - 0.96) / 0.04) ** 2, 0.04, 1.0)), 1.0)
    r_t = r_base * tip_cap
    ang_t = rng.uniform(0.0, 2.0 * math.pi, N_TAIL).astype(np.float32)
    rad_frac = np.concatenate([
        rng.uniform(0.84, 1.0, n_tsurf),
        np.sqrt(rng.uniform(0.0, 0.80, n_tvol))
    ]).astype(np.float32)
    ty = t_y0 + r_t * rad_frac * np.sin(ang_t)
    tz = r_t * rad_frac * np.cos(ang_t)
    tnx = np.where(s_all > 0.96, -0.55, 0.0).astype(np.float32)
    tny = np.sin(ang_t).astype(np.float32)
    tnz = np.cos(ang_t).astype(np.float32)
    dorsal = np.clip(tny * 0.5 + 0.5, 0.0, 1.0)
    tip_glow = np.clip((s_all - 0.55) / 0.45, 0.0, 1.0) * 0.14
    tcol = np.zeros((N_TAIL, 3), dtype=np.float32)
    tcol[:, 0] = 0.02 + 0.04 * dorsal + 0.02 * tip_glow
    tcol[:, 1] = 0.14 + 0.44 * (dorsal ** 1.15) + 0.14 * tip_glow
    tcol[:, 2] = 0.52 + 0.42 * (dorsal ** 0.75) + 0.06 * tip_glow
    tcol[n_tsurf:] *= 0.68
    tcol *= rng.uniform(0.92, 1.08, (N_TAIL, 1)).astype(np.float32)
    tcol = np.clip(tcol, 0.0, 1.0)
    tsz = np.concatenate([
        0.56 + 0.30 * rng.rand(n_tsurf),
        0.50 + 0.24 * rng.rand(n_tvol)
    ]).astype(np.float32)

    # Transfer smooth 4-bone cotangent-Laplacian heat weights to straight tail particles
    t_pts3d = np.stack([tx, ty, tz], axis=1).astype(np.float32)
    t_tree = cKDTree(tail_pos.astype(np.float32))
    t_dists, t_idxs = t_tree.query(t_pts3d, k=12)
    t_inv = 1.0 / ((t_dists + 0.006) ** 2)
    t_inv /= t_inv.sum(axis=1, keepdims=True)
    t_acc = np.zeros((N_TAIL, NB), dtype=np.float32)
    t_rows = np.arange(N_TAIL)[:, None]
    for slot in range(4):
        np.add.at(t_acc, (t_rows, tail_b4[t_idxs, slot]), t_inv * tail_w4[t_idxs, slot])
    tb4, tw4 = top4_quant(t_acc)
    ord_t = {bid: i for i, bid in enumerate(TAIL_CHAIN)}
    for j in range(N_TAIL):
        o0 = ord_t.get(int(tb4[j, 0]), -99)
        for s_i in range(1, 4):
            if abs(o0 - ord_t.get(int(tb4[j, s_i]), -99)) > 2:
                tb4[j, s_i] = tb4[j, 0]; tw4[j, s_i] = 0.0
        sw_s = float(tw4[j].sum())
        if sw_s > 1e-6:
            tw4[j] /= sw_s
        else:
            tw4[j] = [1.0, 0.0, 0.0, 0.0]

    # Append straight tail arrays onto body arrays
    x   = np.concatenate([x, tx]);     y   = np.concatenate([y, ty]);     z   = np.concatenate([z, tz])
    nx  = np.concatenate([nx, tnx]);   ny  = np.concatenate([ny, tny]);   nz  = np.concatenate([nz, tnz])
    col = np.concatenate([col, tcol]); sz  = np.concatenate([sz, tsz])
    b4  = np.concatenate([b4, tb4], axis=0)
    w4  = np.concatenate([w4, tw4], axis=0)
    rid = np.concatenate([rid, np.full(N_TAIL, 4, dtype=np.uint8)])
    u   = np.concatenate([u, np.zeros(N_TAIL, dtype=np.float32)])
    v   = np.concatenate([v, np.zeros(N_TAIL, dtype=np.float32)])

    tail_only = np.array([B[f"tail{i}"] for i in range(14)], dtype=np.uint8)
    ghost_tail = int(((rid != 4) & np.isin(b4, tail_only).any(axis=1)).sum())
    tail_allow_arr = np.array(TAIL_CHAIN, dtype=np.uint8)
    m4 = rid == 4
    tail_bad = int((m4 & (~np.isin(b4, tail_allow_arr)).any(axis=1)).sum())
    print(f"AUDIT Straight 14-Bone Tail + 4-Bone Cotangent-Laplacian Shell: body+legs={int((rid!=4).sum())}, tail={int(m4.sum())}, tail_bad={tail_bad}, ghost_tail={ghost_tail}")
    assert ghost_tail == 0 and tail_bad == 0

    # 4. Crisp Hinged Lower Jaw (strict mouth-line split: 100% lower jaw & chin on jaw, smooth TMJ hinge fade into head)
    m2 = rid == 2
    if m2.any():
        jw = np.clip((u[m2] - 0.886) / 0.026, 0.15, 1.0).astype(np.float32)
        b4[m2] = np.stack([np.full(int(m2.sum()), B["jaw"], np.uint8), np.full(int(m2.sum()), B["head"], np.uint8),
                           np.full(int(m2.sum()), B["jaw"], np.uint8), np.full(int(m2.sum()), B["jaw"], np.uint8)], axis=1)
        w4[m2] = np.stack([jw, 1.0 - jw, np.zeros_like(jw), np.zeros_like(jw)], axis=1)
        print(f"AUDIT Hinged Lower Jaw: {int(m2.sum())} particles cleanly bound to jaw (head fade at TMJ hinge)")

    # Twin ears crisp bones
    m3 = rid == 3
    if m3.any():
        ear_b = np.where(z[m3] >= 0, B["earN"], B["earF"]).astype(np.uint8)
        ew = np.clip((v[m3] - 0.925) / 0.04, 0.3, 1.0).astype(np.float32)
        b4[m3] = np.stack([ear_b, np.full(int(m3.sum()), B["head"], np.uint8), ear_b, ear_b], axis=1)
        w4[m3] = np.stack([ew, 1.0 - ew, np.zeros_like(ew), np.zeros_like(ew)], axis=1)

    # ---- Hero Detail Particles (4,500 crisp points: canines, slit eyes, paws, dorsal ridge) ----
    hx, hy, hz_h = [], [], []
    hnx, hny, hnz = [], [], []
    hcol, hb4, hw4, hsz = [], [], [], []

    def add_cone(p0, p1, r0, r1, n, bone, c_rgb, sz_v):
        t = rng.rand(n)
        ang = rng.uniform(0, 2*math.pi, n)
        rad = (r0 + (r1 - r0) * t) * np.sqrt(rng.uniform(0.3, 1.0, n))
        d = np.array(p1) - np.array(p0)
        ln = np.linalg.norm(d) + 1e-8
        dn = d / ln
        up = np.array([0.0, 0.0, 1.0]) if abs(dn[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u1 = np.cross(dn, up); u1 /= np.linalg.norm(u1)
        u2 = np.cross(dn, u1)
        pts = np.array(p0)[None, :] + t[:, None]*d[None, :] + (rad*np.cos(ang))[:, None]*u1 + (rad*np.sin(ang))[:, None]*u2
        nrm = np.cos(ang)[:, None]*u1 + np.sin(ang)[:, None]*u2
        hx.append(pts[:, 0]); hy.append(pts[:, 1]); hz_h.append(pts[:, 2])
        hnx.append(nrm[:, 0]); hny.append(nrm[:, 1]); hnz.append(nrm[:, 2])
        hcol.append(np.tile(c_rgb, (n, 1)))
        hb = np.full((n, 4), bone, np.uint8)
        hw = np.zeros((n, 4), np.float32); hw[:, 0] = 1.0
        hb4.append(hb); hw4.append(hw)
        hsz.append(np.full(n, sz_v, np.float32))

    # Twin sharp UPPER canines (head bone)
    ux0, uy0 = uv_to_xy(0.968, 0.752, aspect)
    ux1, uy1 = uv_to_xy(0.963, 0.706, aspect)
    for zs in (+0.048, -0.048):
        add_cone((ux0, uy0, zs), (ux1, uy1, zs*0.92), 0.010, 0.0014, 460, B["head"], [0.88, 0.97, 1.0], 0.85)
    ix0, iy0 = uv_to_xy(0.978, 0.750, aspect)
    ix1, iy1 = uv_to_xy(0.976, 0.730, aspect)
    for zs in (+0.020, -0.020):
        add_cone((ix0, iy0, zs), (ix1, iy1, zs), 0.006, 0.0016, 150, B["head"], [0.75, 0.93, 1.0], 0.75)

    # Twin sharp LOWER canines (jaw bone)
    lx0, ly0 = uv_to_xy(0.953, 0.652, aspect)
    lx1, ly1 = uv_to_xy(0.958, 0.690, aspect)
    for zs in (+0.040, -0.040):
        add_cone((lx0, ly0, zs), (lx1, ly1, zs*0.92), 0.0085, 0.0014, 420, B["jaw"], [0.85, 0.96, 1.0], 0.85)

    # Twin glowing SLIT feline eyes (head bone)
    ex0, ey0 = uv_to_xy(0.932, 0.868, aspect)
    ex1, ey1 = uv_to_xy(0.958, 0.855, aspect)
    for zs in (+0.112, -0.112):
        add_cone((ex0, ey0, zs), (ex1, ey1, zs*0.86), 0.0035, 0.0065, 380, B["head"], [0.92, 0.98, 1.0], 0.88)

    # Crisp toe-ridge highlights on all 4 symmetric 3D muscular paws
    for pbone in [B["FNp"], B["FFp"], B["RNp"], B["RFp"]]:
        px0, py0, pz = float(rest[pbone, 0]), float(rest[pbone, 1]), float(rest[pbone, 2])
        for tz in (-0.032, 0.0, +0.032):
            add_cone((px0 - 0.016, py0 + 0.009, pz + tz), (px0 + 0.034, py0 - 0.006, pz + tz*1.08),
                     0.011, 0.0055, 95, pbone, [0.18, 0.78, 1.0], 0.72)

    # Remaining hero budget: dorsal & rib highlight ridge (symmetric across +-Z, torso/head only)
    used_hero = sum(len(a) for a in hx)
    rem_hero = max(0, N_HERO - used_hero)
    if rem_hero > 0:
        bright_m = fg_body & (lum > 0.78)
        bys, bxs = np.where(bright_m)
        bi = rng.choice(len(bxs), size=rem_hero, replace=True)
        bu = (bxs[bi] + rng.uniform(-0.3, 0.3, rem_hero)) / float(W - 1)
        bv = 1.0 - (bys[bi] + rng.uniform(-0.3, 0.3, rem_hero)) / float(H - 1)
        bx, by = uv_to_xy(bu, bv, aspect)
        brid = reg[bys[bi], bxs[bi]]
        bzc, bhz = depth_profile(bu, bv, brid, edt_solid[bys[bi], bxs[bi]], edt_reg[bys[bi], bxs[bi]], lum[bys[bi], bxs[bi]])
        bs = np.where(rng.rand(rem_hero) < 0.5, 1.0, -1.0)
        bz = bzc + bs * bhz * rng.uniform(0.86, 1.0, rem_hero)
        b_b0 = np.full(rem_hero, B["rib2"], np.uint8)
        b_b1 = np.full(rem_hero, B["rib2"], np.uint8)
        b_bw = np.ones(rem_hero, np.float32)
        bxy = np.stack([bx, by], axis=1)
        for rr, ch in [
            (1, SPINE_CHAIN), (4, TAIL_CHAIN),
            (5, FN_CHAIN), (6, FF_CHAIN),
            (7, RN_CHAIN), (8, RF_CHAIN),
        ]:
            mm = brid == rr
            if mm.any():
                b_b0[mm], b_b1[mm], b_bw[mm] = seg_weight_chain(bxy[mm], ch, rest)
        bhb = np.stack([b_b0, b_b1, b_b0, b_b0], axis=1)
        bhw = np.stack([b_bw, 1.0 - b_bw, np.zeros(rem_hero, np.float32), np.zeros(rem_hero, np.float32)], axis=1)
        hx.append(bx); hy.append(by); hz_h.append(bz)
        hnx.append(np.zeros(rem_hero)); hny.append(np.ones(rem_hero)*0.5); hnz.append(bs*0.85)
        hcol.append(rgb[bys[bi], bxs[bi]])
        hb4.append(bhb); hw4.append(bhw)
        hsz.append(np.full(rem_hero, 0.72, np.float32))

    X = np.concatenate([x] + hx).astype(np.float32)
    Y = np.concatenate([y] + hy).astype(np.float32)
    Z = np.concatenate([z] + hz_h).astype(np.float32)
    NX = np.concatenate([nx] + hnx).astype(np.float32)
    NY = np.concatenate([ny] + hny).astype(np.float32)
    NZ = np.concatenate([nz] + hnz).astype(np.float32)
    COL = np.concatenate([col] + hcol, axis=0).astype(np.float32)
    B4 = np.concatenate([b4] + hb4, axis=0).astype(np.uint8)
    W4 = np.concatenate([w4] + hw4, axis=0).astype(np.float32)
    SZ = np.concatenate([sz] + hsz).astype(np.float32)

    nl = np.sqrt(NX*NX + NY*NY + NZ*NZ) + 1e-6
    NX /= nl; NY /= nl; NZ /= nl

    N = len(X)
    perm = rng.permutation(N)
    X, Y, Z = X[perm], Y[perm], Z[perm]
    NX, NY, NZ = NX[perm], NY[perm], NZ[perm]
    COL = COL[perm]
    B4, W4, SZ = B4[perm], W4[perm], SZ[perm]

    # Quantize 4 weights to uint8 summing to exactly 255 (store w0,w1,w2; GPU computes w3 = 1 - w0 - w1 - w2)
    W4 = np.maximum(W4, 0.0)
    W4 /= np.maximum(W4.sum(axis=1, keepdims=True), 1e-8)
    wq = np.floor(W4 * 255.0 + 1e-6).astype(np.int32)
    rem_w = 255 - wq.sum(axis=1)
    wq[:, 0] += rem_w
    wq = np.clip(wq, 0, 255).astype(np.uint8)
    B4[wq == 0] = B4[:, 0:1].repeat(4, axis=1)[wq == 0]

    os.makedirs(os.path.dirname(OUT_BIN), exist_ok=True)
    # v25 4-bone packed record: 20 bytes (4-byte aligned for WebGL2)
    # magic = 0x504E5434 ('PNT4')
    rec_dt = np.dtype([
        ("p", "<i2", 3),   # 6B: int16 x, y, z
        ("n", "i1", 3),    # 3B: int8  nx, ny, nz
        ("c", "u1", 3),    # 3B: uint8 r, g, b
        ("b", "u1", 4),    # 4B: uint8 b0, b1, b2, b3
        ("w", "u1", 3),    # 3B: uint8 w0, w1, w2 (w3 = 255 - w0 - w1 - w2)
        ("s", "u1"),       # 1B: uint8 size
    ])
    assert rec_dt.itemsize == 20
    arr = np.zeros(N, dtype=rec_dt)
    arr["p"][:, 0] = np.clip(np.round(X / SCALE_P * 32767), -32767, 32767)
    arr["p"][:, 1] = np.clip(np.round(Y / SCALE_P * 32767), -32767, 32767)
    arr["p"][:, 2] = np.clip(np.round(Z / SCALE_P * 32767), -32767, 32767)
    arr["n"][:, 0] = np.clip(np.round(NX * 127), -127, 127)
    arr["n"][:, 1] = np.clip(np.round(NY * 127), -127, 127)
    arr["n"][:, 2] = np.clip(np.round(NZ * 127), -127, 127)
    arr["c"] = np.clip(np.round(COL * 255), 0, 255)
    arr["b"] = B4
    arr["w"] = wq[:, :3]
    arr["s"] = np.clip(np.round(SZ * 255), 0, 255)

    with open(OUT_BIN, "wb") as f:
        f.write(struct.pack("<IIfI", 0x504E5434, N, SCALE_P, NB))
        f.write(rest.astype("<f4").tobytes())
        f.write(arr.tobytes())
    print(f"Wrote {OUT_BIN} (PNT4 4-bone): {N} particles, {NB} bones ({os.path.getsize(OUT_BIN)} bytes)")
    print(f"Bounds: X=[{X.min():.3f},{X.max():.3f}] Y=[{Y.min():.3f},{Y.max():.3f}] Z=[{Z.min():.3f},{Z.max():.3f}]")
    # Verify chest/armpit release stats
    chest_zone = (X > 0.10) & (X < 0.45) & (Y > 0.42) & (Y < 0.85) & (np.abs(Z) < 0.08)
    arm_ids = np.array([B["FNu"], B["FNf"], B["FNp"], B["FFu"], B["FFf"], B["FFp"]], dtype=np.uint8)
    arm_leak = float((np.isin(B4[chest_zone], arm_ids) * (wq[chest_zone] / 255.0)).sum(axis=1).mean()) if chest_zone.any() else 0.0
    print(f"AUDIT Chest/Brisket Arm-Leak Mean Weight: {arm_leak:.4f} (target < 0.05)")
    render_turntable(X, Y, Z, COL, TURNTABLE_PNG)

if __name__ == "__main__":
    generate()
