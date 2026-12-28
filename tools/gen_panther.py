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
import os, struct, math
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, binary_closing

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
)
NB = 38
SCALE_P = 2.0

SPINE_CHAIN = [
    B["pelvis"], B["lumbar1"], B["lumbar2"],
    B["rib1"], B["rib2"], B["rib3"],
    B["chest"], B["neck1"], B["neck2"], B["head"],
]
TAIL_CHAIN = [
    B["pelvis"], B["tail0"], B["tail1"], B["tail2"],
    B["tail3"], B["tail4"], B["tail5"], B["tail6"],
]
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
    fg = lum > 0.045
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
    sr("jaw",     0.90, 0.710, 0.0)
    sr("earN",    0.89, 0.940, +0.105)
    sr("earF",    0.89, 0.940, -0.105)

    # 7-joint S-curve tail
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

    # Front-Near leg (z = +0.145 for muscular shoulder breadth)
    sr("FNs", 0.69, 0.66, +0.145)
    sr("FNu", 0.73, 0.40, +0.145)
    sr("FNf", 0.83, 0.12, +0.145)
    sr("FNp", 0.91, 0.04, +0.145)

    # Front-Far leg (z = -0.145)
    sr("FFs", 0.58, 0.60, -0.145)
    sr("FFu", 0.55, 0.37, -0.145)
    sr("FFf", 0.55, 0.13, -0.145)
    sr("FFp", 0.60, 0.05, -0.145)

    # Rear-Near leg (z = +0.155 for muscular haunches)
    sr("RNh", 0.30, 0.68, +0.155)
    sr("RNt", 0.22, 0.52, +0.155)
    sr("RNs", 0.14, 0.39, +0.155)
    sr("RNk", 0.06, 0.16, +0.155)
    sr("RNp", 0.07, 0.06, +0.155)

    # Rear-Far leg (z = -0.155)
    sr("RFh", 0.36, 0.61, -0.155)
    sr("RFt", 0.31, 0.45, -0.155)
    sr("RFs", 0.23, 0.33, -0.155)
    sr("RFk", 0.21, 0.12, -0.155)
    sr("RFp", 0.25, 0.05, -0.155)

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

    tail_line = 0.47 + (u - 0.0) * 1.15
    is_tail = fg & (u < 0.265) & (v > tail_line)
    is_tail |= fg & (u < 0.20) & (v > 0.68)
    reg[is_tail] = 4

    rn_rf_split = 0.15 + 0.21 * np.clip(v / 0.60, 0, 1) ** 1.15
    is_rn = fg & (~is_tail) & (u < rn_rf_split) & (v < 0.64)
    is_rf = fg & (~is_tail) & (u >= rn_rf_split) & (u < 0.44) & (v < 0.56)
    is_rf &= (v < 0.56 - (u - 0.34) * 0.65)
    reg[is_rn] = 7
    reg[is_rf] = 8

    is_ff = fg & (u > 0.49) & (u < 0.635) & (v < 0.475)
    reg[is_ff] = 6

    fn_left = 0.695 - (v - 0.41) * 0.32
    fn_top = np.where(u < 0.77, 0.61 + (u - 0.67) * 0.4, 0.65 - (u - 0.77) * 1.6)
    is_fn = fg & (u > fn_left) & (v < fn_top)
    reg[is_fn] = 5

    is_jaw = fg & (u > 0.895) & (v > 0.56) & (v < 0.715)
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

    ys_fg, xs_fg = np.where(fg)
    probs = weight_map[ys_fg, xs_fg]
    probs /= probs.sum()

    N_SURF = 90000
    N_VOL  = 25500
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

    # ---- Seamless Solid-Shell Bone Skinning Weight Transfer (38-bone dense spine rig) ----
    shell_mask = binary_closing(fg, iterations=20) | fg
    shell_f = shell_mask.astype(np.float32)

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

    assign_chain(fg_rid == 1, SPINE_CHAIN)
    assign_chain(fg_rid == 4, TAIL_CHAIN)
    assign_chain(fg_rid == 5, FN_CHAIN)
    assign_chain(fg_rid == 6, FF_CHAIN)
    assign_chain(fg_rid == 7, RN_CHAIN)
    assign_chain(fg_rid == 8, RF_CHAIN)

    m_jaw_fg = fg_rid == 2
    if m_jaw_fg.any():
        W_raw[B["head"], fg_ys[m_jaw_fg], fg_xs[m_jaw_fg]] = 1.0
    m_ear_fg = fg_rid == 3
    if m_ear_fg.any():
        W_raw[B["head"], fg_ys[m_ear_fg], fg_xs[m_ear_fg]] = 1.0

    # Fill closed cutout gaps inside solid shell via nearest foreground pixel
    gap = shell_mask & (~fg)
    if gap.any():
        _, (ny_idx, nx_idx) = distance_transform_edt(~fg, return_indices=True)
        gy, gx = np.where(gap)
        W_raw[:, gy, gx] = W_raw[:, ny_idx[gy, gx], nx_idx[gy, gx]]

    # Strictly prevent front-leg bones from bleeding onto the central chest/ribcage wall!
    # Keep chest/ribcage mass rock-solid on chest/rib1..3 while letting shoulder blades glide cleanly.
    torso_m = (reg == 1)
    front_leg_bones = [B["FNs"], B["FNu"], B["FNf"], B["FNp"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]]
    for fb in front_leg_bones:
        W_raw[fb][torso_m] = 0.0

    # Prevent curled tail tip (tail1..tail6) from bleeding onto rump/thigh during 2D shell diffusion
    non_tail = (reg != 4)
    for tb in [B["tail1"], B["tail2"], B["tail3"], B["tail4"], B["tail5"], B["tail6"]]:
        W_raw[tb][non_tail] = 0.0

    # Diffuse weights continuously across the closed solid shell:
    # sigma=18 at shoulder/hip joins keeps limbs 100% seamless while preserving all 9 spine segments!
    shell_blur_wide = gaussian_filter(shell_f, sigma=18.0) + 1e-6
    shell_blur_mid  = gaussian_filter(shell_f, sigma=8.0) + 1e-6
    W_wide = np.zeros_like(W_raw)
    W_mid  = np.zeros_like(W_raw)
    shell_blur_tight = gaussian_filter(shell_f, sigma=6.5) + 1e-6
    front_leg_set = {B["FNs"], B["FNu"], B["FNf"], B["FNp"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]}
    for bi in range(NB):
        if W_raw[bi].max() > 0:
            if bi in front_leg_set:
                # Tight socket falloff so front-leg motion NEVER pulls the central chest wall!
                W_wide[bi] = gaussian_filter(W_raw[bi] * shell_f, sigma=6.5) / shell_blur_tight
                W_mid[bi]  = gaussian_filter(W_raw[bi] * shell_f, sigma=4.5) / (gaussian_filter(shell_f, sigma=4.5) + 1e-6)
            else:
                W_wide[bi] = gaussian_filter(W_raw[bi] * shell_f, sigma=18.0) / shell_blur_wide
                W_mid[bi]  = gaussian_filter(W_raw[bi] * shell_f, sigma=8.0) / shell_blur_mid

    t_join = np.clip((v - 0.30) / 0.16, 0.0, 1.0)
    t_join = t_join * t_join * (3.0 - 2.0 * t_join)
    is_tail_tip = (rid == 4) & (u < 0.21)
    t_join = np.where(is_tail_tip, 0.0, t_join)

    w_raw_p  = W_raw[:, pyi, pxi]
    w_mid_p  = W_mid[:, pyi, pxi]
    w_wide_p = W_wide[:, pyi, pxi]

    w_p = (1.0 - t_join)[None, :] * (0.65 * w_raw_p + 0.35 * w_mid_p) + t_join[None, :] * w_wide_p

    # Hard chest-wall stability guard: zero out front-leg bleed on central chest & ribcage particles
    # so chest stays 100% anchored to chest/rib1..3 while only the outer shoulder socket glides with FNs/FFs!
    is_central_chest = (rid == 1) & ((np.abs(z) < 0.135) | (v > 0.62) | (u > 0.75) | (u < 0.54))
    for fb in [B["FNs"], B["FNu"], B["FNf"], B["FNp"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]]:
        w_p[fb, is_central_chest] = 0.0
    # Lower front-arm bones (FNu..FNp, FFu..FFp) NEVER influence any torso particle (rid == 1)
    is_torso_p = (rid == 1)
    for fb in [B["FNu"], B["FNf"], B["FNp"], B["FFu"], B["FFf"], B["FFp"]]:
        w_p[fb, is_torso_p] = 0.0

    top2 = np.argpartition(w_p, -2, axis=0)[-2:, :]
    w_a = w_p[top2[0], np.arange(n_main)]
    w_b = w_p[top2[1], np.arange(n_main)]
    swap = w_b > w_a
    b0 = np.where(swap, top2[1], top2[0]).astype(np.uint8)
    b1 = np.where(swap, top2[0], top2[1]).astype(np.uint8)
    w0_val = np.where(swap, w_b, w_a)
    w1_val = np.where(swap, w_a, w_b)
    bw = np.clip(w0_val / (w0_val + w1_val + 1e-6), 0.0, 1.0).astype(np.float32)

    # Tail (rid == 4): strictly consecutive 1D chain weights along [pelvis, tail0..tail6]
    # with smooth S-curve overlap and zero cross-bleed across the S-loop or onto the rear thigh!
    m4 = rid == 4
    if m4.any():
        txy = np.stack([x[m4], y[m4]], axis=1)
        tb0, tb1, tbw = seg_weight_chain(txy, TAIL_CHAIN, rest)
        b0[m4] = tb0
        b1[m4] = tb1
        bw[m4] = tbw
        t_order = {bid: idx for idx, bid in enumerate(TAIL_CHAIN)}
        bad = sum(1 for a, b in zip(tb0, tb1) if abs(t_order.get(int(a), -99) - t_order.get(int(b), -99)) > 1)
        print(f"Tail weight check: {int(m4.sum())} particles, non-consecutive pairs = {bad}")
    fl_ids = [B["FNs"], B["FNu"], B["FNf"], B["FNp"], B["FFs"], B["FFu"], B["FFf"], B["FFp"]]
    cc_bleed = int((is_central_chest & (np.isin(b0, fl_ids) | np.isin(b1, fl_ids))).sum())
    print(f"Chest-wall stability check: {int(is_central_chest.sum())} central chest/rib particles, front-leg bleed = {cc_bleed}")

    # Also ensure non-tail rump/thigh particles never grab tail1..tail6
    non_tail_p = (rid != 4)
    tail_tip_ids = {B["tail1"], B["tail2"], B["tail3"], B["tail4"], B["tail5"], B["tail6"]}
    bad_b0 = non_tail_p & np.isin(b0, list(tail_tip_ids))
    bad_b1 = non_tail_p & np.isin(b1, list(tail_tip_ids))
    if bad_b0.any():
        b0[bad_b0] = B["pelvis"]
    if bad_b1.any():
        b1[bad_b1] = B["pelvis"]

    # Jaw crisp hinge
    m2 = rid == 2
    if m2.any():
        jx, jy = rest[B["jaw"], 0], rest[B["jaw"], 1]
        d_hinge = np.hypot(x[m2] - jx, y[m2] - jy)
        b0[m2] = B["jaw"]
        b1[m2] = B["head"]
        bw[m2] = np.clip((d_hinge - 0.01) / 0.06, 0.2, 1.0)

    # Twin ears crisp bones
    m3 = rid == 3
    if m3.any():
        ear_b = np.where(z[m3] >= 0, B["earN"], B["earF"]).astype(np.uint8)
        b0[m3] = ear_b
        b1[m3] = B["head"]
        bw[m3] = np.clip((v[m3] - 0.925) / 0.04, 0.3, 1.0)

    # ---- Hero Detail Particles (4,500 crisp points: canines, slit eyes, paws, dorsal ridge) ----
    hx, hy, hz_h = [], [], []
    hnx, hny, hnz = [], [], []
    hcol, hb0, hb1, hbw, hsz = [], [], [], [], []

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
        hb0.append(np.full(n, bone, np.uint8))
        hb1.append(np.full(n, bone, np.uint8))
        hbw.append(np.ones(n, np.float32))
        hsz.append(np.full(n, sz_v, np.float32))

    # Twin sharp UPPER canines (head bone, wider for broad feline muzzle)
    ux0, uy0 = uv_to_xy(0.968, 0.752, aspect)
    ux1, uy1 = uv_to_xy(0.963, 0.706, aspect)
    for zs in (+0.048, -0.048):
        add_cone((ux0, uy0, zs), (ux1, uy1, zs*0.92), 0.010, 0.0014, 460, B["head"], [0.88, 0.97, 1.0], 0.85)
    # Upper incisors
    ix0, iy0 = uv_to_xy(0.978, 0.750, aspect)
    ix1, iy1 = uv_to_xy(0.976, 0.730, aspect)
    for zs in (+0.020, -0.020):
        add_cone((ix0, iy0, zs), (ix1, iy1, zs), 0.006, 0.0016, 150, B["head"], [0.75, 0.93, 1.0], 0.75)

    # Twin sharp LOWER canines (jaw bone)
    lx0, ly0 = uv_to_xy(0.953, 0.652, aspect)
    lx1, ly1 = uv_to_xy(0.958, 0.690, aspect)
    for zs in (+0.040, -0.040):
        add_cone((lx0, ly0, zs), (lx1, ly1, zs*0.92), 0.0085, 0.0014, 420, B["jaw"], [0.85, 0.96, 1.0], 0.85)

    # Twin glowing SLIT feline eyes (flush on broader rounded skull cheeks)
    ex0, ey0 = uv_to_xy(0.932, 0.868, aspect)
    ex1, ey1 = uv_to_xy(0.958, 0.855, aspect)
    for zs in (+0.112, -0.112):
        add_cone((ex0, ey0, zs), (ex1, ey1, zs*0.86), 0.0035, 0.0065, 380, B["head"], [0.92, 0.98, 1.0], 0.88)

    # Crisp toe-ridge highlights on all 4 wider muscular paws
    paws = [
        (B["FNp"], 0.915, 0.042, +0.145),
        (B["FFp"], 0.605, 0.052, -0.145),
        (B["RNp"], 0.075, 0.062, +0.155),
        (B["RFp"], 0.255, 0.052, -0.155),
    ]
    for pbone, pu, pv, pz in paws:
        px0, py0 = uv_to_xy(pu, pv, aspect)
        for tz in (-0.036, 0.0, +0.036):
            add_cone((px0 - 0.016, py0 + 0.009, pz + tz), (px0 + 0.034, py0 - 0.006, pz + tz*1.08),
                     0.012, 0.006, 95, pbone, [0.18, 0.78, 1.0], 0.72)

    # Remaining hero budget: dorsal & rib highlight ridge (symmetric across ±Z)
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
        hx.append(bx); hy.append(by); hz_h.append(bz)
        hnx.append(np.zeros(rem_hero)); hny.append(np.ones(rem_hero)*0.5); hnz.append(bs*0.85)
        hcol.append(rgb[bys[bi], bxs[bi]])
        hb0.append(b_b0); hb1.append(b_b1); hbw.append(b_bw)
        hsz.append(np.full(rem_hero, 0.72, np.float32))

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

    nl = np.sqrt(NX*NX + NY*NY + NZ*NZ) + 1e-6
    NX /= nl; NY /= nl; NZ /= nl

    N = len(X)
    perm = rng.permutation(N)
    X, Y, Z = X[perm], Y[perm], Z[perm]
    NX, NY, NZ = NX[perm], NY[perm], NZ[perm]
    COL = COL[perm]
    B0, B1, BW, SZ = B0[perm], B1[perm], BW[perm], SZ[perm]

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
        f.write(struct.pack("<IIfI", 0x504E5448, N, SCALE_P, NB))
        f.write(rest.astype("<f4").tobytes())
        f.write(arr.tobytes())
    print(f"Wrote {OUT_BIN}: {N} particles, {NB} bones ({os.path.getsize(OUT_BIN)} bytes)")
    print(f"Bounds: X=[{X.min():.3f},{X.max():.3f}] Y=[{Y.min():.3f},{Y.max():.3f}] Z=[{Z.min():.3f},{Z.max():.3f}]")
    render_turntable(X, Y, Z, COL, TURNTABLE_PNG)

if __name__ == "__main__":
    generate()
