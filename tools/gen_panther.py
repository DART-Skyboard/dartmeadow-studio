#!/usr/bin/env python3
"""Generate forms/panther.bin — 120,000-particle 3D volumetric Blue Panther cloud
derived directly from the high-res Blue Panther silhouette & color map, with
3D anatomical depth-lofting, 4 separated limbs, twin ears, canines, eyes, and
smooth 2-bone linear-blend skinning weights for the 34-bone quadruped rig.

Binary format:
  Header: 16 bytes
    uint32 magic   = 0x504E5448 ('PNTH')
    uint32 count   = 120000
    float32 scaleP = 2.0  (positions encoded as int16 in [-scaleP, +scaleP])
    uint32 flags   = 0
  Followed by: 34 * 3 float32 rest joint positions (408 bytes)
  Followed by: count * 16 bytes per particle:
    int16  x, y, z       (6 bytes, / 32767 * scaleP)
    int8   nx, ny, nz    (3 bytes, / 127)
    uint8  r, g, b       (3 bytes, sRGB)
    uint8  b0, b1        (2 bytes, bone indices 0..33)
    uint8  w             (1 byte, weight of b0 in [0..255])
    uint8  sz            (1 byte, size/feature: 0..255)
"""
import os, struct, math
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, binary_closing

SRC_PNG = "/home/box/agent-data/agents/5c66a4f3-22f0-4d2e-bcf2-427852431fd7/attachments/828a1b3c3e0b71c70b98c4b22c49b28930e7b79ed857adb6d276a0f88193f3d2.png"
OUT_BIN = "/workspace/dartmeadow-studio/forms/panther.bin"
DEBUG_PNG = "/workspace/dartmeadow-studio-verify/gen_debug.png"

# Bone indices (must match panther.js)
B = dict(
    pelvis=0, lumbar=1, rib=2, chest=3, neck=4, head=5, jaw=6, earN=7, earF=8,
    tail0=9, tail1=10, tail2=11, tail3=12, tail4=13, tail5=14, tail6=15,
    FNs=16, FNu=17, FNf=18, FNp=19,
    FFs=20, FFu=21, FFf=22, FFp=23,
    RNh=24, RNt=25, RNs=26, RNk=27, RNp=28,
    RFh=29, RFt=30, RFs=31, RFk=32, RFp=33,
)
NB = 34
SCALE_P = 2.0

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
    # Clean foreground mask
    fg = lum > 0.045
    aspect = (x1 - x0 + 1) / float(y1 - y0 + 1)
    return rgb, fg, W, H, aspect

def uv_to_xy(u, v, aspect):
    return (u - 0.52) * aspect, v

def xy_to_uv(x, y, aspect):
    return x / aspect + 0.52, y

def build_rest_skeleton(aspect):
    """Exact anatomical joint rest positions matching the reference PNG silhouette."""
    rest = np.zeros((NB, 3), dtype=np.float32)
    def sr(name, u, v, z=0.0):
        x, y = uv_to_xy(u, v, aspect)
        rest[B[name]] = (x, y, z)

    # Spine & head (sleek low predatory line)
    sr("pelvis", 0.31, 0.78, 0.0)
    sr("lumbar", 0.43, 0.80, 0.0)
    sr("rib",    0.55, 0.79, 0.0)
    sr("chest",  0.68, 0.80, 0.0)
    sr("neck",   0.79, 0.83, 0.0)
    sr("head",   0.89, 0.83, 0.0)
    sr("jaw",    0.90, 0.71, 0.0)
    sr("earN",   0.89, 0.94, +0.055)
    sr("earF",   0.89, 0.94, -0.055)

    # 7-joint S-curve tail tracing the exact reference tail
    tail_uv = [
        (0.26, 0.80),
        (0.20, 0.72),
        (0.14, 0.61),
        (0.08, 0.53),
        (0.02, 0.60),
        (0.06, 0.72),
        (0.14, 0.76),
    ]
    for i, (tu, tv) in enumerate(tail_uv):
        sr(f"tail{i}", tu, tv, 0.0)

    # Front-Near leg (leading, extended forward right, z = +0.072)
    sr("FNs", 0.69, 0.66, +0.072)
    sr("FNu", 0.73, 0.40, +0.072)
    sr("FNf", 0.83, 0.12, +0.072)
    sr("FNp", 0.91, 0.04, +0.072)

    # Front-Far leg (trailing vertical under chest, z = -0.072)
    sr("FFs", 0.58, 0.60, -0.072)
    sr("FFu", 0.55, 0.37, -0.072)
    sr("FFf", 0.55, 0.13, -0.072)
    sr("FFp", 0.60, 0.05, -0.072)

    # Rear-Near leg (sweeping back left, z = +0.078)
    sr("RNh", 0.30, 0.68, +0.078)
    sr("RNt", 0.22, 0.52, +0.078)
    sr("RNs", 0.14, 0.39, +0.078)
    sr("RNk", 0.06, 0.16, +0.078)
    sr("RNp", 0.07, 0.06, +0.078)

    # Rear-Far leg (stepping under, z = -0.078)
    sr("RFh", 0.36, 0.61, -0.078)
    sr("RFt", 0.31, 0.45, -0.078)
    sr("RFs", 0.23, 0.33, -0.078)
    sr("RFk", 0.21, 0.12, -0.078)
    sr("RFp", 0.25, 0.05, -0.078)

    return rest

def segment_regions(fg, W, H):
    """Segment the 2D silhouette mask into clean anatomical region IDs:
      1 = torso/neck/head
      2 = jaw
      3 = ear
      4 = tail
      5 = FN (front-near leg)
      6 = FF (front-far leg)
      7 = RN (rear-near leg)
      8 = RF (rear-far leg)
    """
    yy, xx = np.mgrid[0:H, 0:W]
    u = xx / float(W - 1)
    v = 1.0 - yy / float(H - 1)

    reg = np.zeros((H, W), dtype=np.uint8)
    reg[fg] = 1  # default torso/head

    # Tail: left of rump cut line (u < 0.255 and above the diagonal separating tail from rear-near leg)
    tail_line = 0.47 + (u - 0.0) * 1.15  # at u=0.0 -> v=0.47, u=0.25 -> v=0.76
    is_tail = fg & (u < 0.265) & (v > tail_line)
    # Also catch the curled upper tip of the tail (u < 0.20, v > 0.72)
    is_tail |= fg & (u < 0.20) & (v > 0.68)
    reg[is_tail] = 4

    # Rear-Near (RN) vs Rear-Far (RF) legs: below v < 0.63 on the left side (u < 0.43)
    # Separating line between RN (left) and RF (right):
    # At v=0.0 -> u=0.15, at v=0.35 -> u=0.20, at v=0.58 -> u=0.32
    rn_rf_split = 0.15 + 0.21 * np.clip(v / 0.60, 0, 1) ** 1.15
    is_rn = fg & (~is_tail) & (u < rn_rf_split) & (v < 0.64)
    is_rf = fg & (~is_tail) & (u >= rn_rf_split) & (u < 0.44) & (v < 0.56)
    # Smoothly trim RF top where it meets belly (diagonal up-right)
    is_rf &= (v < 0.56 - (u - 0.34) * 0.65)
    reg[is_rn] = 7
    reg[is_rf] = 8

    # Front-Far leg (FF): vertical column under ribs (0.49 < u < 0.64, v < 0.51)
    is_ff = fg & (u > 0.49) & (u < 0.635) & (v < 0.475)
    reg[is_ff] = 6

    # Front-Near leg (FN): leading foreleg right of the dark diagonal shoulder slash!
    # The black slash runs from (u=0.64, v=0.58) down-right to (u=0.695, v=0.41)
    fn_left = 0.695 - (v - 0.41) * 0.32
    fn_top = np.where(u < 0.77, 0.61 + (u - 0.67) * 0.4, 0.65 - (u - 0.77) * 1.6)
    is_fn = fg & (u > fn_left) & (v < fn_top)
    reg[is_fn] = 5

    # Jaw: lower jaw below mouth opening (u > 0.895, v < 0.715)
    is_jaw = fg & (u > 0.895) & (v > 0.56) & (v < 0.715)
    reg[is_jaw] = 2

    # Ears: top of skull (u > 0.86, u < 0.94, v > 0.925)
    is_ear = fg & (u > 0.86) & (u < 0.945) & (v > 0.925)
    reg[is_ear] = 3

    return reg, u, v

def seg_weight_chain(pts_xy, chain_ids, rest):
    """Given N points (x, y) and an ordered list of bone IDs forming a chain,
    compute smooth 2-bone LBS (b0, b1, w0) by projecting onto the polyline segments."""
    N = len(pts_xy)
    K = len(chain_ids)
    joints = rest[chain_ids, :2]  # (K, 2)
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

    # Smooth S-curve weight across each bone segment so joints bend organically!
    # At t=0 -> 100% b0; at t=1 -> 100% b1; smoothstep in between
    t_s = best_t * best_t * (3.0 - 2.0 * best_t)
    b0 = np.array([chain_ids[s] for s in best_seg], dtype=np.uint8)
    b1 = np.array([chain_ids[s + 1] for s in best_seg], dtype=np.uint8)
    w0 = (1.0 - t_s).astype(np.float32)
    return b0, b1, w0

def generate():
    rng = np.random.RandomState(42)
    rgb, fg, W, H, aspect = load_cropped()
    rest = build_rest_skeleton(aspect)
    reg, U, V = segment_regions(fg, W, H)

    # Global EDT on full silhouette (for smooth torso/head depth)
    edt_all = distance_transform_edt(fg).astype(np.float32)
    edt_all_s = gaussian_filter(edt_all, sigma=2.5)
    # Per-region EDT for limbs & tail so each leg is a clean rounded 3D cylinder/muscle!
    edt_reg = np.zeros_like(edt_all)
    for rid in range(1, 9):
        m = reg == rid
        if m.any():
            d = distance_transform_edt(m).astype(np.float32)
            mx = float(d.max()) + 1e-6
            edt_reg[m] = np.clip(d[m] / mx, 0.0, 1.0)

    # Compute local contrast / edge weight to put extra particle density on
    # silhouette edges, ribcage grooves, shoulder slash, face, and paws!
    lum = rgb.max(axis=2)
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    grad = np.hypot(gx, gy)
    is_edge = fg & (edt_all < 4.5)
    weight_map = np.zeros((H, W), dtype=np.float32)
    weight_map[fg] = 1.0 + 2.2 * np.clip(grad[fg] * 6.0, 0, 1) + 1.4 * is_edge[fg].astype(np.float32)
    # Boost head, ribcage, and paws slightly for crisp detail
    weight_map[fg & (U > 0.80)] *= 1.55
    weight_map[fg & (U > 0.48) & (U < 0.72) & (V > 0.54)] *= 1.30
    weight_map[fg & (V < 0.14)] *= 1.35

    # Normalize sampling probability
    ys_fg, xs_fg = np.where(fg)
    probs = weight_map[ys_fg, xs_fg]
    probs /= probs.sum()

    N_SURF = 94000
    N_VOL  = 22000
    N_HERO = 4000
    N_TOTAL = N_SURF + N_VOL + N_HERO

    # Helper to compute anatomical z_center and half_z for arrays of (u, v, rid, edt_all, edt_reg, lum)
    def depth_profile(u, v, rid, da, dr, lval):
        zc = np.zeros_like(u)
        hz = np.zeros_like(u)

        # Torso / Neck / Head (rid == 1)
        m1 = rid == 1
        if m1.any():
            uu = u[m1]
            # Sleek feline lateral half-width profile matching Tripo3D top/bottom views:
            # rump(0.30):0.13, waist(0.45):0.105, rib/shoulder(0.66):0.138, neck(0.80):0.102, skull(0.90):0.092, muzzle(0.99):0.052
            max_w = np.interp(uu,
                [0.24, 0.32, 0.45, 0.58, 0.68, 0.78, 0.86, 0.92, 0.99],
                [0.10, 0.132, 0.106, 0.132, 0.140, 0.104, 0.096, 0.088, 0.050])
            # Normalize local distance against local vertical thickness (~55px torso, ~28px head)
            ref_d = np.interp(uu, [0.25, 0.65, 0.82, 0.95], [48.0, 56.0, 38.0, 22.0])
            dn = np.clip(da[m1] / ref_d, 0.0, 1.0)
            h = max_w * np.sqrt(np.clip(dn, 0.02, 1.0))
            # Subtle 3D ribcage sculptural relief (bright ribs protrude slightly, dark grooves recess)
            in_rib = (uu > 0.48) & (uu < 0.68) & (v[m1] > 0.55)
            h[in_rib] *= (0.84 + 0.24 * np.clip(lval[m1][in_rib], 0, 1))
            hz[m1] = h

        # Jaw (rid == 2)
        m2 = rid == 2
        if m2.any():
            hz[m2] = 0.050 * np.sqrt(np.clip(dr[m2], 0.05, 1.0))

        # Ears (rid == 3) -> split into near (+0.055) and far (-0.055)
        m3 = rid == 3
        if m3.any():
            side = np.where(rng.rand(m3.sum()) < 0.5, 1.0, -1.0)
            zc[m3] = side * 0.055
            hz[m3] = 0.022 * np.sqrt(np.clip(dr[m3], 0.05, 1.0))

        # Tail (rid == 4)
        m4 = rid == 4
        if m4.any():
            # Taper from root (u=0.25) to curled tip (u=0.0..0.14 upper)
            tw = np.interp(u[m4], [0.02, 0.12, 0.25], [0.016, 0.024, 0.040])
            hz[m4] = tw * np.sqrt(np.clip(dr[m4], 0.08, 1.0))

        # 4 Legs: cleanly separated in Z!
        leg_cfg = [
            (5, +0.072, 0.056, 0.032),  # FN
            (6, -0.072, 0.050, 0.030),  # FF
            (7, +0.078, 0.062, 0.032),  # RN
            (8, -0.078, 0.056, 0.030),  # RF
        ]
        for lrid, z_off, w_top, w_bot in leg_cfg:
            ml = rid == lrid
            if ml.any():
                vv = v[ml]
                # Smoothly taper z_off slightly inward at top hip/shoulder join for seamless 3/4 blend
                top_blend = np.clip((vv - 0.46) / 0.20, 0.0, 1.0)
                zc[ml] = z_off * (1.0 - 0.55 * top_blend)
                lw = w_bot + (w_top - w_bot) * np.clip(vv / 0.62, 0, 1)
                # Slightly wider cushioned feline paw at bottom
                lw = np.where(vv < 0.09, lw * 1.25, lw)
                hz[ml] = lw * np.sqrt(np.clip(dr[ml], 0.06, 1.0))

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
    dr = edt_reg[pyi, pxi]
    lval = lum[pyi, pxi]

    zc, hz = depth_profile(u, v, rid, da, dr, lval)

    # Surface points (first N_SURF): place on 3D outer shell with crisp normals!
    z = np.zeros(n_main, dtype=np.float32)
    nx = np.zeros(n_main, dtype=np.float32)
    ny = np.zeros(n_main, dtype=np.float32)
    nz = np.zeros(n_main, dtype=np.float32)
    sz = np.zeros(n_main, dtype=np.float32)

    # Surface gradient of EDT for 2D outward normal component
    gy_d, gx_d = np.gradient(edt_all_s)
    # Outward normal points down the EDT gradient: (-gx_d, +gy_d) because y is flipped
    onx = -gx_d[pyi, pxi]
    ony = +gy_d[pyi, pxi]
    onlen = np.hypot(onx, ony) + 1e-6
    onx /= onlen
    ony /= onlen

    # For surface shell: sign s in {-1, +1} (slightly favor near side +1 for 58% so front face is ultra-crisp)
    s_side = np.where(rng.rand(N_SURF) < 0.58, 1.0, -1.0)
    # On outer silhouette edge (da < 3.5), sample around the rounded rim angle;
    # on interior pixels, sit cleanly on the 3D surface shell (±hz) with tiny micro-jitter
    rim_fac = np.clip((4.5 - da[:N_SURF]) / 4.5, 0.0, 1.0)
    theta = rng.uniform(0.0, math.pi * 0.5, N_SURF)
    # Surface z offset: near center -> ±hz; near edge -> ±hz * sin(theta) to wrap smoothly around the 3D silhouette!
    z_shell = np.where(rim_fac > 0.2, np.sin(theta), 0.96 + 0.04 * rng.rand(N_SURF))
    z[:N_SURF] = zc[:N_SURF] + s_side * hz[:N_SURF] * z_shell

    # Surface normal: blend between outward 2D rim normal and ±Z face normal
    nz_s = s_side * np.sqrt(np.clip(1.0 - rim_fac * rim_fac * 0.85, 0.08, 1.0))
    nxy_s = np.sqrt(np.clip(1.0 - nz_s * nz_s, 0.0, 1.0))
    nx[:N_SURF] = onx[:N_SURF] * nxy_s
    ny[:N_SURF] = ony[:N_SURF] * nxy_s
    nz[:N_SURF] = nz_s

    # Preserve exact color contrast! Darken far-side slightly for strong 3D depth separation
    far_mask = s_side < 0
    col[:N_SURF][far_mask] *= 0.72
    # Size: ultra-fine pinpoint particles (smaller on body/ribs for razor detail, slightly crisper on rim)
    sz[:N_SURF] = 0.55 + 0.35 * rim_fac + 0.15 * rng.rand(N_SURF)

    # Volumetric interior points (N_SURF..n_main): fill 3D core with rich deep cobalt/navy volume
    z_vol = rng.uniform(-0.85, 0.85, N_VOL)
    z[N_SURF:] = zc[N_SURF:] + hz[N_SURF:] * z_vol
    nx[N_SURF:] = onx[N_SURF:] * 0.5
    ny[N_SURF:] = ony[N_SURF:] * 0.5
    nz[N_SURF:] = np.sign(z_vol + 1e-4) * 0.7
    col[N_SURF:] *= 0.62  # rich deep volumetric interior
    sz[N_SURF:] = 0.50 + 0.25 * rng.rand(N_VOL)

    # ---- Seamless Solid-Shell Bone Skinning Weight Transfer ----
    # Treat the panther as ONE continuous solid shell (closing graphic cutouts like the
    # dark shoulder slash and ribcage grooves) to compute smooth multi-bone weights across
    # shoulders (chest <-> FNs/FFs), hips (pelvis/lumbar <-> RNh/RFh), neck, spine, and tail
    # root, then transfer those smooth weights onto the 120,000 volumetric particles so limbs
    # never split or break away from the torso during animation.
    b0 = np.zeros(n_main, dtype=np.uint8)
    b1 = np.zeros(n_main, dtype=np.uint8)
    bw = np.ones(n_main, dtype=np.float32)
    xy = np.stack([x, y], axis=1)

    # Step 1: Close graphic cutouts into one continuous solid shell
    shell_mask = binary_closing(fg, iterations=18) | fg
    shell_f = shell_mask.astype(np.float32)

    # Step 2: Populate raw 34-bone weight tensor on foreground pixels
    W_raw = np.zeros((NB, H, W), dtype=np.float32)
    fg_ys, fg_xs = np.where(fg)
    fg_u = fg_xs / float(W - 1)
    fg_v = 1.0 - fg_ys / float(H - 1)
    fg_x, fg_y = uv_to_xy(fg_u, fg_v, aspect)
    fg_xy = np.stack([fg_x, fg_y], axis=1)
    fg_rid = reg[fg_ys, fg_xs]

    def assign_chain(mask_1d, chain):
        if not mask_1d.any():
            return
        cb0, cb1, cw = seg_weight_chain(fg_xy[mask_1d], chain, rest)
        ys_m = fg_ys[mask_1d]
        xs_m = fg_xs[mask_1d]
        W_raw[cb0, ys_m, xs_m] += cw
        W_raw[cb1, ys_m, xs_m] += (1.0 - cw)

    assign_chain(fg_rid == 1, [B["pelvis"], B["lumbar"], B["rib"], B["chest"], B["neck"], B["head"]])
    assign_chain(fg_rid == 4, [B["pelvis"], B["tail0"], B["tail1"], B["tail2"], B["tail3"], B["tail4"], B["tail5"], B["tail6"]])
    assign_chain(fg_rid == 5, [B["chest"], B["FNs"], B["FNu"], B["FNf"], B["FNp"]])
    assign_chain(fg_rid == 6, [B["rib"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]])
    assign_chain(fg_rid == 7, [B["pelvis"], B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]])
    assign_chain(fg_rid == 8, [B["pelvis"], B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]])

    # Jaw & ears keep crisp hinge weights on raw grid
    m_jaw_fg = fg_rid == 2
    if m_jaw_fg.any():
        W_raw[B["head"], fg_ys[m_jaw_fg], fg_xs[m_jaw_fg]] = 1.0
    m_ear_fg = fg_rid == 3
    if m_ear_fg.any():
        W_raw[B["head"], fg_ys[m_ear_fg], fg_xs[m_ear_fg]] = 1.0

    # Fill closed cutout gaps inside shell_mask via nearest foreground pixel so the shell has zero holes
    gap = shell_mask & (~fg)
    if gap.any():
        _, (ny_idx, nx_idx) = distance_transform_edt(~fg, return_indices=True)
        gy, gx = np.where(gap)
        W_raw[:, gy, gx] = W_raw[:, ny_idx[gy, gx], nx_idx[gy, gx]]

    # Step 3: Diffuse weights continuously across the solid shell (normalized by shell density)
    shell_blur_wide = gaussian_filter(shell_f, sigma=22.0) + 1e-6
    shell_blur_mid  = gaussian_filter(shell_f, sigma=9.0) + 1e-6
    W_wide = np.zeros_like(W_raw)
    W_mid  = np.zeros_like(W_raw)
    for bi in range(NB):
        if W_raw[bi].max() > 0:
            W_wide[bi] = gaussian_filter(W_raw[bi] * shell_f, sigma=22.0) / shell_blur_wide
            W_mid[bi]  = gaussian_filter(W_raw[bi] * shell_f, sigma=9.0) / shell_blur_mid

    # Blend seamlessly: wide smooth diffusion across shoulder/hip/torso/upper-limb joins (v >= 0.34),
    # mid smoothing along spine & mid-limbs, crisp separation on lower legs/paws (v < 0.32) and tail tip
    # so FN/FF and RN/RF never glue together at the knees/paws while staying 100% seamless at shoulders & hips!
    t_join = np.clip((v - 0.30) / 0.16, 0.0, 1.0)
    t_join = t_join * t_join * (3.0 - 2.0 * t_join)  # smoothstep 0..1

    # Tail tip (u < 0.21) keeps mid/raw weights so curled tail doesn't pull on rear thigh
    is_tail_tip = (rid == 4) & (u < 0.21)
    t_join = np.where(is_tail_tip, 0.0, t_join)

    # Sample weight vectors for all main particles
    w_raw_p  = W_raw[:, pyi, pxi]    # (NB, n_main)
    w_mid_p  = W_mid[:, pyi, pxi]
    w_wide_p = W_wide[:, pyi, pxi]

    # Blend: lower limbs use raw+mid; upper limbs/shoulders/hips/torso use wide seamless shell weights!
    w_p = (1.0 - t_join)[None, :] * (0.65 * w_raw_p + 0.35 * w_mid_p) + t_join[None, :] * w_wide_p

    # Extract top-2 bone weights per particle for 2-bone GPU LBS
    top2 = np.argpartition(w_p, -2, axis=0)[-2:, :]  # (2, n_main)
    w_a = w_p[top2[0], np.arange(n_main)]
    w_b = w_p[top2[1], np.arange(n_main)]
    swap = w_b > w_a
    b0 = np.where(swap, top2[1], top2[0]).astype(np.uint8)
    b1 = np.where(swap, top2[0], top2[1]).astype(np.uint8)
    w0_val = np.where(swap, w_b, w_a)
    w1_val = np.where(swap, w_a, w_b)
    bw = np.clip(w0_val / (w0_val + w1_val + 1e-6), 0.0, 1.0).astype(np.float32)

    # Region 2: jaw (crisp hinge with head so open-jaw growl stays razor sharp)
    m2 = rid == 2
    if m2.any():
        jx, jy = rest[B["jaw"], 0], rest[B["jaw"], 1]
        d_hinge = np.hypot(x[m2] - jx, y[m2] - jy)
        b0[m2] = B["jaw"]
        b1[m2] = B["head"]
        bw[m2] = np.clip((d_hinge - 0.01) / 0.06, 0.2, 1.0)

    # Region 3: twin ears (crisp near/far ear bones)
    m3 = rid == 3
    if m3.any():
        ear_b = np.where(z[m3] >= 0, B["earN"], B["earF"]).astype(np.uint8)
        b0[m3] = ear_b
        b1[m3] = B["head"]
        bw[m3] = np.clip((v[m3] - 0.925) / 0.04, 0.3, 1.0)

    # ---- Hero Detail Particles (4,000 crisp points: canines, slit eyes, toe tips, ear rims) ----
    hx, hy, hz_h = [], [], []
    hnx, hny, hnz = [], [], []
    hcol, hb0, hb1, hbw, hsz = [], [], [], [], []

    def add_cone(p0, p1, r0, r1, n, bone, c_rgb, sz_v):
        t = rng.rand(n)
        ang = rng.uniform(0, 2*math.pi, n)
        rad = (r0 + (r1 - r0) * t) * np.sqrt(rng.uniform(0.3, 1.0, n))
        # local basis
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
        hb0.append(np.full(n, bone, np.uint8))
        hb1.append(np.full(n, bone, np.uint8))
        hbw.append(np.ones(n, np.float32))
        hsz.append(np.full(n, sz_v, np.float32))

    # Twin sharp UPPER canines (head bone)
    ux0, uy0 = uv_to_xy(0.968, 0.752, aspect)
    ux1, uy1 = uv_to_xy(0.963, 0.708, aspect)
    for zs in (+0.025, -0.025):
        add_cone((ux0, uy0, zs), (ux1, uy1, zs*0.9), 0.0085, 0.0012, 450, B["head"], [0.88, 0.97, 1.0], 0.85)
    # Smaller upper incisors
    ix0, iy0 = uv_to_xy(0.978, 0.750, aspect)
    ix1, iy1 = uv_to_xy(0.976, 0.730, aspect)
    for zs in (+0.010, -0.010):
        add_cone((ix0, iy0, zs), (ix1, iy1, zs), 0.005, 0.0015, 150, B["head"], [0.75, 0.93, 1.0], 0.75)

    # Twin sharp LOWER canines (jaw bone -> move with jaw when growling!)
    lx0, ly0 = uv_to_xy(0.953, 0.652, aspect)
    lx1, ly1 = uv_to_xy(0.958, 0.688, aspect)
    for zs in (+0.021, -0.021):
        add_cone((lx0, ly0, zs), (lx1, ly1, zs*0.9), 0.0075, 0.0012, 400, B["jaw"], [0.85, 0.96, 1.0], 0.85)

    # Twin glowing SLIT feline eyes (tucked flush on skull cheeks)
    ex0, ey0 = uv_to_xy(0.932, 0.868, aspect)
    ex1, ey1 = uv_to_xy(0.956, 0.855, aspect)
    for zs in (+0.056, -0.056):
        add_cone((ex0, ey0, zs), (ex1, ey1, zs*0.88), 0.0028, 0.0055, 360, B["head"], [0.90, 0.98, 1.0], 0.85)

    # Crisp toe-ridge highlights on all 4 paws (3 toes per paw)
    paws = [
        (B["FNp"], 0.915, 0.042, +0.072),
        (B["FFp"], 0.605, 0.052, -0.072),
        (B["RNp"], 0.075, 0.062, +0.078),
        (B["RFp"], 0.255, 0.052, -0.078),
    ]
    for pbone, pu, pv, pz in paws:
        px0, py0 = uv_to_xy(pu, pv, aspect)
        for tz in (-0.022, 0.0, +0.022):
            add_cone((px0 - 0.015, py0 + 0.008, pz + tz), (px0 + 0.032, py0 - 0.006, pz + tz*1.1),
                     0.010, 0.005, 90, pbone, [0.18, 0.78, 1.0], 0.70)

    # Remaining hero budget: extra crisp cyan dorsal highlight ridge (back, shoulder, tail)
    used_hero = sum(len(a) for a in hx)
    rem_hero = max(0, N_HERO - used_hero)
    if rem_hero > 0:
        bright_m = fg & (lum > 0.78)
        bys, bxs = np.where(bright_m)
        bi = rng.choice(len(bxs), size=rem_hero, replace=True)
        bu = (bxs[bi] + rng.uniform(-0.3, 0.3, rem_hero)) / float(W - 1)
        bv = 1.0 - (bys[bi] + rng.uniform(-0.3, 0.3, rem_hero)) / float(H - 1)
        bx, by = uv_to_xy(bu, bv, aspect)
        brid = reg[bys[bi], bxs[bi]]
        bzc, bhz = depth_profile(bu, bv, brid, edt_all_s[bys[bi], bxs[bi]], edt_reg[bys[bi], bxs[bi]], lum[bys[bi], bxs[bi]])
        bs = np.where(rng.rand(rem_hero) < 0.65, 1.0, -1.0)
        bz = bzc + bs * bhz * rng.uniform(0.85, 1.0, rem_hero)
        # Assign bone via nearest spine/tail/leg
        b_b0 = np.full(rem_hero, B["rib"], np.uint8)
        b_b1 = np.full(rem_hero, B["rib"], np.uint8)
        b_bw = np.ones(rem_hero, np.float32)
        bxy = np.stack([bx, by], axis=1)
        for rr, ch in [
            (1, [B["pelvis"], B["lumbar"], B["rib"], B["chest"], B["neck"], B["head"]]),
            (4, [B["pelvis"], B["tail0"], B["tail1"], B["tail2"], B["tail3"], B["tail4"], B["tail5"], B["tail6"]]),
            (5, [B["chest"], B["FNs"], B["FNu"], B["FNf"], B["FNp"]]),
            (6, [B["rib"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]]),
            (7, [B["pelvis"], B["RNh"], B["RNt"], B["RNs"], B["RNk"], B["RNp"]]),
            (8, [B["pelvis"], B["RFh"], B["RFt"], B["RFs"], B["RFk"], B["RFp"]]),
        ]:
            mm = brid == rr
            if mm.any():
                b_b0[mm], b_b1[mm], b_bw[mm] = seg_weight_chain(bxy[mm], ch, rest)
        hx.append(bx); hy.append(by); hz_h.append(bz)
        hnx.append(np.zeros(rem_hero)); hny.append(np.ones(rem_hero)*0.5); hnz.append(bs*0.85)
        hcol.append(rgb[bys[bi], bxs[bi]])
        hb0.append(b_b0); hb1.append(b_b1); hbw.append(b_bw)
        hsz.append(np.full(rem_hero, 0.72, np.float32))

    # Concatenate all particles
    X = np.concatenate([x] + hx).astype(np.float32)
    Y = np.concatenate([y] + hy).astype(np.float32)
    Z = np.concatenate([z] + hz_h).astype(np.float32)
    NX = np.concatenate([nx] + hnx).astype(np.float32)
    NY = np.concatenate([ny] + hny).astype(np.float32)
    NZ = np.concatenate([nz] + hnz).astype(np.float32)
    COL = np.concatenate([col] + hcol, axis=0).astype(np.float32)
    B0 = np.concatenate([b0] + hb0).astype(np.uint8)
    B1 = np.concatenate([b1] + hb1).astype(np.uint8)
    BW = np.concatenate([bw] + hbw).astype(np.float32)
    SZ = np.concatenate([sz] + hsz).astype(np.float32)

    # Normalize normals
    nl = np.sqrt(NX*NX + NY*NY + NZ*NZ) + 1e-6
    NX /= nl; NY /= nl; NZ /= nl

    # Deterministic permutation so any prefix (e.g. mobile 52k subset) has uniform density & all features!
    N = len(X)
    perm = rng.permutation(N)
    X, Y, Z = X[perm], Y[perm], Z[perm]
    NX, NY, NZ = NX[perm], NY[perm], NZ[perm]
    COL = COL[perm]
    B0, B1, BW, SZ = B0[perm], B1[perm], BW[perm], SZ[perm]

    # Pack binary file
    os.makedirs(os.path.dirname(OUT_BIN), exist_ok=True)
    rec_dt = np.dtype([
        ("p", "<i2", 3),
        ("n", "i1", 3),
        ("c", "u1", 3),
        ("b", "u1", 2),
        ("w", "u1"),
        ("s", "u1"),
    ])
    assert rec_dt.itemsize == 16
    arr = np.zeros(N, dtype=rec_dt)
    arr["p"][:, 0] = np.clip(np.round(X / SCALE_P * 32767), -32767, 32767)
    arr["p"][:, 1] = np.clip(np.round(Y / SCALE_P * 32767), -32767, 32767)
    arr["p"][:, 2] = np.clip(np.round(Z / SCALE_P * 32767), -32767, 32767)
    arr["n"][:, 0] = np.clip(np.round(NX * 127), -127, 127)
    arr["n"][:, 1] = np.clip(np.round(NY * 127), -127, 127)
    arr["n"][:, 2] = np.clip(np.round(NZ * 127), -127, 127)
    arr["c"] = np.clip(np.round(COL * 255), 0, 255)
    arr["b"][:, 0] = B0
    arr["b"][:, 1] = B1
    arr["w"] = np.clip(np.round(BW * 255), 0, 255)
    arr["s"] = np.clip(np.round(SZ * 255), 0, 255)

    with open(OUT_BIN, "wb") as f:
        f.write(struct.pack("<IIfI", 0x504E5448, N, SCALE_P, 0))
        f.write(rest.astype("<f4").tobytes())
        f.write(arr.tobytes())

    print(f"Wrote {OUT_BIN}: {N} particles ({os.path.getsize(OUT_BIN)} bytes)")

if __name__ == "__main__":
    generate()
