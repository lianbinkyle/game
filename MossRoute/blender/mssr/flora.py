# -*- coding: utf-8 -*-
"""MossRoute 植物：草簇、苔藓球/苔藓丘、灌木、蘑菇、圆头树、树桩。

风格约束：
  * 低面数（草簇 ~40 三角面、苔藓球 ~120 三角面），运行时用实例化渲染；
  * 叶片类材质双面渲染，着色带一点次表面透光感（见 style.py）；
  * 每株植物写入逐顶点/逐实例色差（COLOR_0），避免大面积塑料感。
"""

import math

import numpy as np

from . import common
from . import geom


# ------------------------------------------------------------------ 草簇

def build_grass_tuft(mats, collection, seed=0, blades=6):
    """草簇：若干弯曲叶片，单簇约 36 三角面。"""
    rng = np.random.default_rng(seed)
    verts = []
    uvs = []
    colors = []
    faces = []
    rows_t = (0.0, 0.42, 0.76, 1.0)
    for b in range(blades):
        ang = rng.random() * 2.0 * math.pi
        lean = rng.uniform(0.22, 0.62)
        h = rng.uniform(0.13, 0.23)
        w = rng.uniform(0.026, 0.042)
        dx, dy = math.cos(ang), math.sin(ang)
        px, py = -dy, dx                      # 叶片宽度方向
        base_x = rng.uniform(-0.035, 0.035)
        base_y = rng.uniform(-0.035, 0.035)
        # 每片叶的轻微色相/明度差
        tint = np.array([rng.uniform(0.90, 1.06), rng.uniform(0.94, 1.04),
                         rng.uniform(0.88, 1.02)], dtype=np.float32)
        row_idx = []
        for si, t in enumerate(rows_t):
            off = lean * h * (t ** 1.6)
            zz = h * t
            cx = base_x + dx * off
            cy = base_y + dy * off
            # 末行收成近似尖点（保留两个顶点以维持统一四边形拓扑）
            hw = w * (1.0 - t * 0.985) * 0.5
            for sgn in (-1, 1):
                row_idx.append(len(verts))
                verts.append([cx + px * hw * sgn, cy + py * hw * sgn, zz])
                uvs.append([0.5 + 0.5 * sgn, t])
                colors.append([tint[0], tint[1], tint[2], 1.0])
        # 4 行 -> 3 段，每段 2 个三角面
        for si in range(3):
            r0 = row_idx[si * 2]
            r1 = row_idx[si * 2 + 1]
            r2 = row_idx[si * 2 + 2]
            r3 = row_idx[si * 2 + 3]
            faces.append((r0, r1, r3))
            faces.append((r0, r3, r2))
    ob = geom.mesh_from_arrays("grass_tuft", verts, faces, uvs, colors,
                                mats["foliage"], smooth=False, collection=collection)
    return ob


# ------------------------------------------------------------------ 苔藓

def build_moss_ball(mats, collection, seed=0):
    """苔藓球：主体二十面体 + 两个小瘤，约 120 三角面。"""
    rng = np.random.default_rng(seed)
    parts = []
    main = geom.add_ico("moss_ball", 0.19, subdivisions=2, material=mats["foliage_moss"],
                        collection=collection)
    geom.jitter_vertices(main, amount=0.055, seed=seed, freq=9.0)
    parts.append(main)
    for k in range(2):
        ang = rng.random() * 2.0 * math.pi
        r = 0.10
        lobe = geom.add_ico("moss_lobe", r, subdivisions=1,
                            location=(math.cos(ang) * 0.13, math.sin(ang) * 0.13,
                                      rng.uniform(-0.06, 0.10)),
                            material=mats["foliage_moss"], collection=collection)
        geom.jitter_vertices(lobe, amount=0.05, seed=seed + k + 1, freq=12.0)
        parts.append(lobe)
    ob = geom.join(parts, "moss_ball")
    common.shade_smooth(ob.data, False)
    tint = np.array([rng.uniform(0.90, 1.05), rng.uniform(0.95, 1.05),
                     rng.uniform(0.88, 1.00)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob


def build_moss_mound(mats, collection, seed=0, radius=0.62, rings=4, segments=10):
    """苔藓丘：低矮穹顶 + 噪声起伏，约 160 三角面。"""
    rng = np.random.default_rng(seed)
    verts = [[0.0, 0.0, 0.16]]
    uvs = [[0.5, 0.5]]
    colors = [[1.0, 1.0, 1.0, 1.0]]
    faces = []
    for ri in range(1, rings + 1):
        t = ri / rings
        rr = radius * t
        zz = 0.16 * (1.0 - t * t)
        for sj in range(segments):
            a = sj * 2.0 * math.pi / segments
            bump = 1.0 + 0.12 * math.sin(a * 3.0 + seed) + rng.uniform(-0.04, 0.04)
            verts.append([math.cos(a) * rr * bump, math.sin(a) * rr * bump,
                          zz + rng.uniform(-0.015, 0.015)])
            uvs.append([0.5 + 0.5 * t * math.cos(a), 0.5 + 0.5 * t * math.sin(a)])
            colors.append([1.0, 1.0, 1.0, 1.0])
    # 侧面裙边
    skirt = len(verts)
    for sj in range(segments):
        a = sj * 2.0 * math.pi / segments
        verts.append([math.cos(a) * radius, math.sin(a) * radius, -0.04])
        uvs.append([0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a)])
        colors.append([1.0, 1.0, 1.0, 1.0])
    # 顶面扇形
    for sj in range(segments):
        sj2 = (sj + 1) % segments
        faces.append((0, 1 + sj, 1 + sj2))
    for ri in range(rings - 1):
        b0 = 1 + ri * segments
        b1 = 1 + (ri + 1) * segments
        for sj in range(segments):
            sj2 = (sj + 1) % segments
            faces.append((b0 + sj, b1 + sj, b1 + sj2))
            faces.append((b0 + sj, b1 + sj2, b0 + sj2))
    last = 1 + (rings - 1) * segments
    for sj in range(segments):
        sj2 = (sj + 1) % segments
        faces.append((last + sj, skirt + sj, skirt + sj2))
        faces.append((last + sj, skirt + sj2, last + sj2))
    tint = np.array([rng.uniform(0.92, 1.05), rng.uniform(0.96, 1.05),
                     rng.uniform(0.88, 1.00)], dtype=np.float32)
    colors = [list(np.array(c[:3]) * tint) + [1.0] for c in colors]
    ob = geom.mesh_from_arrays("moss_mound", verts, faces, uvs, colors,
                                mats["foliage_moss"], smooth=False, collection=collection)
    return ob


# ------------------------------------------------------------------ 灌木

def build_shrub(mats, collection, seed=0, height=0.55):
    """小灌木：木质枝干 + 3~4 个叶团，约 260 三角面。"""
    rng = np.random.default_rng(seed)
    parts = []
    trunk = geom.add_cylinder("shrub_trunk", 0.035, height * 0.55,
                               location=(0, 0, height * 0.27), segments=6,
                               material=mats["bark"], bevel=0.004, collection=collection)
    parts.append(trunk)
    for k in range(4):
        ang = rng.random() * 2.0 * math.pi
        rr = rng.uniform(0.10, 0.17)
        blob = geom.add_ico("shrub_leaf", rr, subdivisions=2,
                            location=(math.cos(ang) * rr * 0.9,
                                      math.sin(ang) * rr * 0.9,
                                      height * rng.uniform(0.45, 0.78)),
                            material=mats["foliage_leaf"], collection=collection)
        geom.jitter_vertices(blob, amount=0.05, seed=seed + k + 5, freq=7.0)
        parts.append(blob)
    ob = geom.join(parts, "shrub")
    common.shade_smooth(ob.data, False)
    tint = np.array([rng.uniform(0.92, 1.06), rng.uniform(0.95, 1.05),
                     rng.uniform(0.88, 1.02)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob


# ------------------------------------------------------------------ 蘑菇

def build_mushroom(mats, collection, seed=0):
    """蘑菇：半球帽 + 菌柄，约 150 三角面。"""
    rng = np.random.default_rng(seed)
    scale = rng.uniform(0.85, 1.25)
    stem = geom.add_cylinder("mushroom_stem", 0.035 * scale, 0.16 * scale,
                              location=(0, 0, 0.08 * scale), segments=8,
                              material=mats["mushroom_stem"], bevel=0.006,
                              collection=collection)
    cap = geom.add_sphere("mushroom_cap", 0.10 * scale, location=(0, 0, 0.16 * scale),
                           segments=12, rings=6, scale=(1.0, 1.0, 0.75),
                           material=mats["mushroom_cap"], smooth=True,
                           collection=collection)
    ob = geom.join([stem, cap], "mushroom")
    common.shade_smooth(ob.data, True)
    tint = np.array([rng.uniform(0.90, 1.08), rng.uniform(0.92, 1.04),
                     rng.uniform(0.88, 1.02)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob


# ------------------------------------------------------------------ 树 / 树桩

def build_round_tree(mats, collection, seed=0, height=1.5):
    """圆头树：锥形树干 + 3 个叶团，约 300 三角面。"""
    rng = np.random.default_rng(seed)
    parts = []
    trunk = geom.add_cylinder("tree_trunk", 0.085, height * 0.62,
                               location=(0, 0, height * 0.31), segments=8,
                               material=mats["bark"], bevel=0.008, collection=collection)
    parts.append(trunk)
    for k in range(3):
        a = rng.random() * 2.0 * math.pi
        rr = rng.uniform(0.34, 0.46)
        blob = geom.add_ico("tree_canopy", rr, subdivisions=2,
                            location=(math.cos(a) * 0.12, math.sin(a) * 0.12,
                                      height * 0.72 + rng.uniform(-0.08, 0.10)),
                            material=mats["foliage_leaf"], collection=collection)
        geom.jitter_vertices(blob, amount=0.07, seed=seed + k + 11, freq=5.5)
        parts.append(blob)
    ob = geom.join(parts, "round_tree")
    common.shade_smooth(ob.data, False)
    tint = np.array([rng.uniform(0.90, 1.05), rng.uniform(0.94, 1.05),
                     rng.uniform(0.86, 1.00)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob


def build_stump(mats, collection, seed=0):
    """树桩：短粗树干 + 顶部断面 + 根部凸起，约 90 三角面。"""
    rng = np.random.default_rng(seed)
    parts = []
    body = geom.add_cylinder("stump_body", 0.17, 0.28, location=(0, 0, 0.14),
                              segments=10, material=mats["bark"], bevel=0.01,
                              collection=collection)
    parts.append(body)
    top = geom.add_cylinder("stump_top", 0.165, 0.03, location=(0, 0, 0.285),
                            segments=10, material=mats["wood_plank"], bevel=0.005,
                            collection=collection)
    parts.append(top)
    for k in range(4):
        a = rng.random() * 2.0 * math.pi
        root = geom.add_cone("stump_root", 0.05, 0.16,
                             location=(math.cos(a) * 0.14, math.sin(a) * 0.14, 0.03),
                             rotation=(math.pi / 2.0, 0.0, a), segments=6,
                             material=mats["bark"], collection=collection)
        parts.append(root)
    ob = geom.join(parts, "stump")
    common.shade_smooth(ob.data, False)
    tint = np.array([rng.uniform(0.90, 1.05), rng.uniform(0.94, 1.04),
                     rng.uniform(0.88, 1.00)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob
