#!/usr/bin/env python3
"""Generate forms/panther_clips.json — 35 dense keyframed feline mocap/stop-motion
micro-transition clips for seamless cross-fade playback in panther.js (v14).
"""
import json, math, os

OUT_JSON = "/workspace/dartmeadow-studio/forms/panther_clips.json"

def kf(t, rootY=0.77, pitch=0.0, arch=0.0, curve=0.0, hy=0.0, hp=0.0, jw=0.0, ea=0.0,
       shL=0.0, shR=0.0, feet=None):
    if feet is None:
        feet = [[0.82, 0.04, 0.0], [0.30, 0.05, 0.0], [-0.96, 0.05, 0.0], [-0.66, 0.05, 0.0]]
    return {
        "t": round(t, 3),
        "rY": round(rootY, 3),
        "pi": round(pitch, 3),
        "ar": round(arch, 3),
        "cu": round(curve, 3),
        "hy": round(hy, 3),
        "hp": round(hp, 3),
        "jw": round(jw, 3),
        "ea": round(ea, 3),
        "sL": round(shL, 3),
        "sR": round(shR, 3),
        "ft": [[round(v, 3) for v in f] for f in feet],
    }

def gait_clip(dur, stride_f, stride_r, lift_f, lift_r, root_base, bob, sway_amp, sh_amp, tail_mood):
    """Build a dense 9-keyframe relaxed quadruped gait cycle with alternating shoulder-blade glide."""
    keys = []
    # Phases: FN=0.0, FF=0.5, RN=0.25, RF=0.75
    cfgs = [
        (0.56, stride_f, lift_f, 0.00),
        (0.46, stride_f * 0.96, lift_f, 0.50),
        (-0.82, stride_r, lift_r, 0.25),
        (-0.72, stride_r * 0.96, lift_r, 0.75),
    ]
    for i in range(9):
        u = i / 8.0
        ft = []
        for cx, st, lh, ph0 in cfgs:
            ph = (u + ph0) % 1.0
            if ph < 0.42:
                s = ph / 0.42
                e = s * s * (3.0 - 2.0 * s)
                x = cx - st + e * st * 2.0
                l = math.sin(s * math.pi) * lh
            else:
                s = (ph - 0.42) / 0.58
                x = cx + st - s * st * 2.0
                l = 0.0
            ft.append([x, 0.04, l])
        shL = math.sin((u + 0.0) * math.pi * 2.0) * sh_amp
        shR = math.sin((u + 0.5) * math.pi * 2.0) * sh_amp
        keys.append(kf(
            u,
            rootY=root_base + math.sin(u * math.pi * 4.0) * bob,
            pitch=math.sin(u * math.pi * 2.0) * 0.022,
            curve=math.sin(u * math.pi * 2.0) * sway_amp,
            shL=shL, shR=shR, feet=ft
        ))
    return {"dur": dur, "loop": True, "tail": tail_mood, "low": False, "keys": keys}

def turn_clip(dur, sign, tight=False):
    """True skeletal 3D C-curve turnaround clip: head leads, spine curls cohesively,
    front paws cross-step to guide the turn, hindquarters follow, then spine straightens."""
    amp = 1.15 if tight else 0.94
    keys = []
    for i in range(9):
        u = i / 8.0
        curl = math.sin(u * math.pi) * amp * sign
        head_lead = math.sin(min(1.0, u * 1.38) * math.pi) * 0.50 * sign
        step_a = max(0.0, math.sin(u * math.pi * 4.0)) * 0.11
        step_b = max(0.0, math.sin(u * math.pi * 4.0 + math.pi)) * 0.11
        cx = math.sin(u * math.pi * 4.0) * (0.09 if tight else 0.14)
        ft = [
            [0.72 + cx, 0.04, step_a],
            [0.36 - cx, 0.04, step_b],
            [-0.84 - cx * 0.7, 0.04, step_b * 0.8],
            [-0.58 + cx * 0.7, 0.04, step_a * 0.8],
        ]
        keys.append(kf(
            u,
            rootY=0.76 - math.sin(u * math.pi) * 0.02,
            pitch=0.04 * math.sin(u * math.pi),
            curve=curl,
            hy=head_lead,
            hp=-0.06 * math.sin(u * math.pi),
            shL=step_a * 0.25, shR=step_b * 0.25,
            feet=ft,
        ))
    return {"dur": dur, "loop": False, "tail": "play", "low": False, "keys": keys}

def build_clips():
    clips = {}

    # ---- A. JUMP-UP / HIGH-PERCH MICRO-TRANSITION SEQUENCE (9 clips) ----
    clips["crouch_anticipate"] = {
        "dur": 0.26, "loop": False, "tail": "stalk", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0, arch=0.0, hp=0.0),
            kf(0.5, rootY=0.62, pitch=0.08, arch=0.10, hp=0.10, ea=-0.10,
               feet=[[0.72,0.04,0],[0.42,0.04,0],[-0.80,0.04,0],[-0.60,0.04,0]]),
            kf(1.0, rootY=0.52, pitch=0.14, arch=0.18, hp=0.16, ea=-0.16,
               feet=[[0.64,0.04,0],[0.46,0.04,0],[-0.68,0.04,0],[-0.54,0.04,0]]),
        ],
    }
    clips["weight_load"] = {
        "dur": 0.18, "loop": False, "tail": "stalk", "low": False,
        "keys": [
            kf(0.0, rootY=0.52, pitch=0.14, arch=0.18, hp=0.16, ea=-0.16,
               feet=[[0.64,0.04,0],[0.46,0.04,0],[-0.68,0.04,0],[-0.54,0.04,0]]),
            kf(1.0, rootY=0.46, pitch=0.22, arch=0.22, hp=0.22, ea=-0.20,
               feet=[[0.56,0.04,0],[0.40,0.04,0],[-0.62,0.04,0],[-0.48,0.04,0]]),
        ],
    }
    clips["rear_drive_launch"] = {
        "dur": 0.20, "loop": False, "tail": "play", "low": True,
        "keys": [
            kf(0.0, rootY=0.48, pitch=0.24, arch=0.18, hp=0.20,
               feet=[[0.62,0.08,0.04],[0.46,0.06,0.02],[-0.68,0.04,0],[-0.52,0.04,0]]),
            kf(1.0, rootY=0.76, pitch=0.38, arch=-0.14, hp=-0.10,
               feet=[[0.92,0.22,0.16],[0.68,0.16,0.12],[-1.06,0.08,0.04],[-0.88,0.06,0.02]]),
        ],
    }
    clips["air_ascend_stretch"] = {
        "dur": 0.28, "loop": False, "tail": "play", "low": True,
        "keys": [
            kf(0.0, rootY=0.76, pitch=0.34, arch=-0.16, hp=-0.12,
               feet=[[0.94,0.22,0.12],[0.70,0.16,0.08],[-1.08,0.14,0.08],[-0.90,0.10,0.06]]),
            kf(1.0, rootY=0.75, pitch=0.14, arch=-0.18, hp=-0.06,
               feet=[[0.92,0.18,0.10],[0.66,0.12,0.06],[-1.06,0.16,0.10],[-0.88,0.12,0.08]]),
        ],
    }
    clips["air_apex_tuck"] = {
        "dur": 0.26, "loop": False, "tail": "play", "low": True,
        "keys": [
            kf(0.0, rootY=0.75, pitch=0.10, arch=-0.12, hp=-0.04,
               feet=[[0.90,0.14,0.06],[0.64,0.10,0.04],[-1.02,0.14,0.06],[-0.84,0.10,0.04]]),
            kf(1.0, rootY=0.74, pitch=-0.22, arch=0.16, hp=0.12,
               feet=[[0.86,0.04,0.0],[0.60,0.04,0.0],[-0.84,0.06,0.02],[-0.66,0.06,0.02]]),
        ],
    }
    clips["forepaw_grab_ledge"] = {
        "dur": 0.20, "loop": False, "tail": "play", "low": True,
        "keys": [
            kf(0.0, rootY=0.72, pitch=0.22, arch=0.14, hp=-0.12,
               feet=[[0.90,0.05,0.0],[0.64,0.05,0.0],[-0.94,-0.16,0.0],[-0.76,-0.14,0.0]]),
            kf(1.0, rootY=0.68, pitch=0.16, arch=0.18, hp=-0.06,
               feet=[[0.82,0.04,0.0],[0.54,0.04,0.0],[-0.82,-0.04,0.0],[-0.64,-0.04,0.0]]),
        ],
    }
    clips["pullup_mantle"] = {
        "dur": 0.26, "loop": False, "tail": "stalk", "low": False,
        "keys": [
            kf(0.0, rootY=0.66, pitch=0.14, arch=0.16,
               feet=[[0.80,0.04,0],[0.50,0.04,0],[-0.86,0.06,0.04],[-0.66,0.05,0.02]]),
            kf(1.0, rootY=0.74, pitch=0.02, arch=0.04,
               feet=[[0.82,0.04,0],[0.34,0.04,0],[-0.94,0.04,0],[-0.66,0.04,0]]),
        ],
    }
    clips["land_absorb"] = {
        "dur": 0.26, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.75, pitch=-0.14, arch=0.12,
               feet=[[0.84,0.04,0],[0.38,0.04,0],[-0.94,0.04,0],[-0.66,0.04,0]]),
            kf(0.45, rootY=0.58, pitch=-0.10, arch=0.14,
               feet=[[0.80,0.04,0],[0.36,0.04,0],[-0.92,0.04,0],[-0.64,0.04,0]]),
            kf(1.0, rootY=0.76, pitch=0.0, arch=0.0,
               feet=[[0.82,0.04,0],[0.30,0.05,0],[-0.96,0.05,0],[-0.66,0.05,0]]),
        ],
    }
    clips["settle_stand"] = {
        "dur": 0.30, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.75, pitch=-0.02),
            kf(1.0, rootY=0.77, pitch=0.0),
        ],
    }

    # ---- B. JUMP-DOWN / ANGLED 3D DROP MICRO-TRANSITION SEQUENCE (6 clips) ----
    clips["edge_peer_down"] = {
        "dur": 0.32, "loop": False, "tail": "stalk", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0, hp=0.0),
            kf(1.0, rootY=0.72, pitch=-0.18, arch=0.06, hp=-0.34,
               feet=[[0.88,0.04,0],[0.42,0.04,0],[-0.94,0.04,0],[-0.66,0.04,0]]),
        ],
    }
    clips["drop_lean"] = {
        "dur": 0.24, "loop": False, "tail": "stalk", "low": True,
        "keys": [
            kf(0.0, rootY=0.72, pitch=-0.20, hp=-0.30,
               feet=[[0.88,0.04,0],[0.42,0.04,0],[-0.94,0.04,0],[-0.66,0.04,0]]),
            kf(1.0, rootY=0.70, pitch=-0.34, arch=-0.08, hp=-0.22,
               feet=[[0.92,-0.16,0],[0.52,-0.08,0],[-0.96,0.08,0],[-0.68,0.06,0]]),
        ],
    }
    clips["air_descend"] = {
        "dur": 0.28, "loop": False, "tail": "play", "low": True,
        "keys": [
            kf(0.0, rootY=0.72, pitch=-0.32, arch=-0.10, hp=-0.16,
               feet=[[0.90,-0.08,0],[0.60,-0.06,0],[-1.02,0.12,0],[-0.82,0.10,0]]),
            kf(1.0, rootY=0.74, pitch=-0.22, arch=0.08, hp=0.08,
               feet=[[0.86,0.02,0],[0.56,0.02,0],[-0.94,0.08,0],[-0.72,0.06,0]]),
        ],
    }
    clips["forepaw_absorb"] = {
        "dur": 0.22, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.70, pitch=-0.18, arch=0.10,
               feet=[[0.86,0.04,0],[0.48,0.04,0],[-0.96,0.12,0.06],[-0.70,0.10,0.04]]),
            kf(1.0, rootY=0.62, pitch=-0.06, arch=0.12,
               feet=[[0.82,0.04,0],[0.38,0.04,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
        ],
    }
    clips["hind_follow_land"] = {
        "dur": 0.22, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.64, pitch=-0.04, arch=0.08),
            kf(1.0, rootY=0.76, pitch=0.0, arch=0.0),
        ],
    }
    clips["stride_out"] = gait_clip(0.85, 0.30, 0.30, 0.11, 0.10, 0.77, 0.014, 0.10, 0.024, "stalk")
    clips["stride_out"]["loop"] = False

    # ---- C. LOCOMOTION, RELAXED PACING & BEHAVIORS (17 clips) ----
    clips["idle_breathe"] = {
        "dur": 3.2, "loop": True, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, hy=0.0, hp=0.0),
            kf(0.5, rootY=0.78, hy=0.12, hp=0.03),
            kf(1.0, rootY=0.77, hy=0.0, hp=0.0),
        ],
    }
    # Heavy, slow, confident predator stalk & relaxed pacing (Video 3 biomechanics!)
    clips["slow_stalk_stride"] = gait_clip(1.45, 0.30, 0.29, 0.10, 0.09, 0.72, 0.012, 0.13, 0.028, "stalk")
    clips["relaxed_prowl"]     = gait_clip(1.18, 0.34, 0.33, 0.12, 0.11, 0.77, 0.016, 0.12, 0.030, "stalk")
    clips["trot_stride"]       = gait_clip(0.76, 0.36, 0.35, 0.14, 0.13, 0.76, 0.022, 0.09, 0.026, "play")
    clips["sprint_bound"]      = gait_clip(0.52, 0.40, 0.39, 0.16, 0.15, 0.74, 0.030, 0.07, 0.024, "play")

    clips["sit_transition"] = {
        "dur": 0.65, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0),
            kf(1.0, rootY=0.52, pitch=0.34,
               feet=[[0.64,0.04,0],[0.44,0.04,0],[-0.56,0.04,0],[-0.40,0.04,0]]),
        ],
    }
    clips["sit_idle"] = {
        "dur": 2.8, "loop": True, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.52, pitch=0.34, hy=-0.18, hp=0.04,
               feet=[[0.64,0.04,0],[0.44,0.04,0],[-0.56,0.04,0],[-0.40,0.04,0]]),
            kf(0.5, rootY=0.53, pitch=0.34, hy=0.22, hp=-0.02,
               feet=[[0.64,0.04,0],[0.44,0.04,0],[-0.56,0.04,0],[-0.40,0.04,0]]),
            kf(1.0, rootY=0.52, pitch=0.34, hy=-0.18, hp=0.04,
               feet=[[0.64,0.04,0],[0.44,0.04,0],[-0.56,0.04,0],[-0.40,0.04,0]]),
        ],
    }
    clips["lie_transition"] = {
        "dur": 0.85, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0),
            kf(0.5, rootY=0.52, pitch=-0.05,
               feet=[[0.98,0.036,0],[0.40,0.038,0],[-0.98,0.04,0],[-0.66,0.04,0]]),
            kf(1.0, rootY=0.32, pitch=-0.05,
               feet=[[1.12,0.032,0],[0.46,0.034,0],[-1.02,0.036,0],[-0.66,0.036,0]]),
        ],
    }
    clips["lounge_idle"] = {
        "dur": 3.4, "loop": True, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.32, pitch=-0.05, hy=-0.24, hp=0.06,
               feet=[[1.12,0.032,0],[0.46,0.034,0],[-1.02,0.036,0],[-0.66,0.036,0]]),
            kf(0.5, rootY=0.33, pitch=-0.05, hy=0.28, hp=-0.02,
               feet=[[1.12,0.032,0],[0.46,0.034,0],[-1.02,0.036,0],[-0.66,0.036,0]]),
            kf(1.0, rootY=0.32, pitch=-0.05, hy=-0.24, hp=0.06,
               feet=[[1.12,0.032,0],[0.46,0.034,0],[-1.02,0.036,0],[-0.66,0.036,0]]),
        ],
    }
    clips["rise_from_lie"] = {
        "dur": 0.72, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.32, pitch=-0.05,
               feet=[[1.12,0.032,0],[0.46,0.034,0],[-1.02,0.036,0],[-0.66,0.036,0]]),
            kf(0.5, rootY=0.58, pitch=-0.08, arch=0.10,
               feet=[[0.94,0.04,0],[0.38,0.04,0],[-0.98,0.04,0],[-0.66,0.04,0]]),
            kf(1.0, rootY=0.77, pitch=0.0, arch=0.0),
        ],
    }
    clips["bow_stretch_in"] = {
        "dur": 0.70, "loop": False, "tail": "play", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0, arch=0.0, hp=0.0),
            kf(1.0, rootY=0.80, pitch=-0.34, arch=0.34, hp=0.30, ea=-0.12,
               feet=[[1.08,0.034,0],[0.88,0.036,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
        ],
    }
    clips["bow_stretch_hold"] = {
        "dur": 1.30, "loop": False, "tail": "play", "low": False,
        "keys": [
            kf(0.0, rootY=0.80, pitch=-0.34, arch=0.34, hp=0.30, hy=-0.06, ea=-0.12,
               feet=[[1.08,0.034,0],[0.88,0.036,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
            kf(0.5, rootY=0.81, pitch=-0.36, arch=0.36, hp=0.32, hy=0.08, ea=-0.12,
               feet=[[1.10,0.034,0],[0.90,0.036,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
            kf(1.0, rootY=0.80, pitch=-0.34, arch=0.34, hp=0.30, hy=-0.04, ea=-0.12,
               feet=[[1.08,0.034,0],[0.88,0.036,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
        ],
    }
    clips["bow_stretch_out"] = {
        "dur": 0.65, "loop": False, "tail": "idle", "low": False,
        "keys": [
            kf(0.0, rootY=0.80, pitch=-0.34, arch=0.34, hp=0.30, ea=-0.12,
               feet=[[1.08,0.034,0],[0.88,0.036,0],[-0.96,0.04,0],[-0.68,0.04,0]]),
            kf(1.0, rootY=0.77, pitch=0.0, arch=0.0, hp=0.0),
        ],
    }
    clips["alert_growl"] = {
        "dur": 1.65, "loop": False, "tail": "alert", "low": False,
        "keys": [
            kf(0.0, rootY=0.75, pitch=-0.04, arch=0.06, jw=0.20, ea=0.60),
            kf(0.25, rootY=0.68, pitch=-0.10, arch=0.14, hp=-0.08, jw=0.95, ea=1.0),
            kf(0.75, rootY=0.68, pitch=-0.09, arch=0.14, hp=-0.08, jw=0.82, ea=1.0),
            kf(1.0, rootY=0.76, pitch=0.0, arch=0.0, hp=0.0, jw=0.0, ea=0.10),
        ],
    }
    clips["snarl_recoil"] = {
        "dur": 1.35, "loop": False, "tail": "alert", "low": False,
        "keys": [
            kf(0.0, rootY=0.74, pitch=0.04, curve=-0.18, hy=-0.26, jw=0.65, ea=0.90),
            kf(0.35, rootY=0.72, pitch=0.06, curve=0.22, hy=0.32, jw=0.85, ea=0.95),
            kf(0.70, rootY=0.74, pitch=0.02, curve=-0.14, hy=-0.18, jw=0.55, ea=0.80),
            kf(1.0, rootY=0.77, pitch=0.0, curve=0.0, hy=0.0, jw=0.0, ea=0.0),
        ],
    }
    clips["play_pounce_wiggle"] = {
        "dur": 1.40, "loop": False, "tail": "play", "low": False,
        "keys": [
            kf(0.0, rootY=0.56, pitch=-0.16, arch=0.16, curve=-0.26, hp=0.18,
               feet=[[0.78,0.04,0],[0.54,0.04,0],[-0.76,0.04,0],[-0.58,0.04,0]]),
            kf(0.33, rootY=0.54, pitch=-0.18, arch=0.18, curve=0.28, hp=0.20,
               feet=[[0.78,0.04,0],[0.54,0.04,0],[-0.76,0.04,0],[-0.58,0.04,0]]),
            kf(0.66, rootY=0.55, pitch=-0.16, arch=0.16, curve=-0.22, hp=0.18,
               feet=[[0.78,0.04,0],[0.54,0.04,0],[-0.76,0.04,0],[-0.58,0.04,0]]),
            kf(1.0, rootY=0.76, pitch=0.0, arch=0.0, curve=0.0),
        ],
    }
    clips["hind_reach_up"] = {
        "dur": 2.40, "loop": False, "tail": "play", "low": False,
        "keys": [
            kf(0.0, rootY=0.77, pitch=0.0),
            kf(0.28, rootY=0.68, pitch=0.52, arch=0.0, hp=0.20, hy=0.14, ea=-0.14,
               feet=[[0.90,1.18,0.08],[0.74,1.06,0.08],[-0.58,0.04,0],[-0.40,0.04,0]]),
            kf(0.72, rootY=0.68, pitch=0.52, arch=0.0, hp=0.22, hy=-0.16, ea=-0.14,
               feet=[[0.94,1.22,0.08],[0.70,1.02,0.08],[-0.58,0.04,0],[-0.40,0.04,0]]),
            kf(1.0, rootY=0.77, pitch=0.0),
        ],
    }

    # ---- D. TRUE SKELETAL 3D CURL-AND-WALK TURNAROUNDS (3 clips) ----
    clips["turn_left_curl"]  = turn_clip(1.12, -1.0, tight=False)
    clips["turn_right_curl"] = turn_clip(1.12, +1.0, tight=False)
    clips["turn_tight_ledge"] = turn_clip(0.96, -1.0, tight=True)

    return clips

def main():
    clips = build_clips()
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w") as f:
        json.dump({"version": 14, "count": len(clips), "clips": clips}, f, separators=(",", ":"))
    print(f"Wrote {OUT_JSON}: {len(clips)} clips ({os.path.getsize(OUT_JSON)} bytes)")

if __name__ == "__main__":
    main()
