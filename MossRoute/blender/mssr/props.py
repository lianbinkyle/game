# -*- coding: utf-8 -*-
"""MossRoute 道具库：木桥、木箱、邮筒、指示牌、栅栏、路灯、水井、
仓库/集散点、小木屋、门口平台、目标标记、货架、长凳等 13 类。

所有道具的局部原点位于地面接触中心（z=0），便于按地形高度直接落位。
"""

import math

import numpy as np

from . import common
from . import geom


# ------------------------------------------------------------------ 木桥

def build_bridge(mats, collection, span=4.6, width=1.9, planks=15):
    """木桥：跨越溪流，桥面沿局部 Y 轴，局部原点位于桥面中心。"""
    parts = []
    # 桥面板
    step = span / planks
    for i in range(planks):
        y = -span * 0.5 + step * (i + 0.5)
        parts.append(geom.add_box("bridge_plank",
                                   size=(width, step * 0.88, 0.07),
                                   location=(0.0, y, -0.035),
                                   material=mats["wood_plank"], bevel=0.012,
                                   segments=1, collection=collection))
    # 纵梁
    for sx in (-1, 1):
        parts.append(geom.add_box("bridge_beam", size=(0.14, span + 0.4, 0.16),
                                   location=(sx * (width * 0.5 - 0.12), 0, -0.15),
                                   material=mats["bark"], bevel=0.015, segments=1,
                                   collection=collection))
    # 栏杆立柱 + 横杆
    for sx in (-1, 1):
        for k in range(4):
            y = -span * 0.5 + span * k / 3.0
            parts.append(geom.add_box("bridge_post", size=(0.09, 0.09, 0.52),
                                       location=(sx * (width * 0.5 - 0.08), y, 0.26),
                                       material=mats["bark"], bevel=0.012, segments=1,
                                       collection=collection))
        parts.append(geom.add_box("bridge_rail", size=(0.07, span * 0.96, 0.07),
                                   location=(sx * (width * 0.5 - 0.08), 0, 0.48),
                                   material=mats["wood_plank"], bevel=0.012, segments=1,
                                   collection=collection))
    # 桥台（石块）
    for sy in (-1, 1):
        parts.append(geom.add_box("bridge_abutment", size=(width + 0.35, 0.55, 0.75),
                                   location=(0.0, sy * (span * 0.5 + 0.18), -0.42),
                                   material=mats["rock_stone"], bevel=0.04, segments=2,
                                   collection=collection))
    ob = geom.join(parts, "bridge")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 木箱

def build_crate(mats, collection, size=0.46):
    """木箱：箱体 + 四角立边 + 两道横带。"""
    parts = []
    parts.append(geom.add_box("crate_body", size=(size, size, size * 0.86),
                               location=(0, 0, size * 0.43),
                               material=mats["wood_plank"], bevel=0.018, segments=2,
                               collection=collection))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(geom.add_box("crate_corner", size=(0.055, 0.055, size * 0.9),
                                       location=(sx * (size * 0.5 - 0.02),
                                                 sy * (size * 0.5 - 0.02), size * 0.45),
                                       material=mats["bark"], bevel=0.008, segments=1,
                                       collection=collection))
    for zz in (size * 0.22, size * 0.66):
        parts.append(geom.add_box("crate_band", size=(size * 1.02, size * 0.14, 0.045),
                                   location=(0, 0, zz), material=mats["bark"],
                                   bevel=0.008, segments=1, collection=collection))
    ob = geom.join(parts, "crate")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 邮筒

def build_mailbox(mats, collection):
    """邮筒：立柱 + 圆角箱体 + 投信口 + 小旗。"""
    parts = []
    parts.append(geom.add_box("mail_post", size=(0.10, 0.10, 0.72),
                               location=(0, 0, 0.36), material=mats["bark"],
                               bevel=0.012, segments=1, collection=collection))
    parts.append(geom.add_box("mail_base", size=(0.30, 0.26, 0.08),
                               location=(0, 0, 0.04), material=mats["rock_stone"],
                               bevel=0.02, segments=1, collection=collection))
    parts.append(geom.add_box("mail_box", size=(0.32, 0.40, 0.38),
                               location=(0, 0, 0.86), material=mats["truck_paint"],
                               bevel=0.07, segments=3, collection=collection))
    parts.append(geom.add_box("mail_slot", size=(0.22, 0.03, 0.035),
                               location=(0, -0.205, 0.94), material=mats["truck_trim"],
                               bevel=0.005, segments=1, collection=collection))
    parts.append(geom.add_box("mail_flag", size=(0.02, 0.02, 0.16),
                               location=(0.17, 0.05, 1.02), material=mats["marker_paint"],
                               bevel=0.004, segments=1, collection=collection))
    ob = geom.join(parts, "mailbox")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 指示牌

def build_signpost(mats, collection):
    """指示牌：立柱 + 两块箭头木牌 + 顶帽。"""
    parts = []
    parts.append(geom.add_box("sign_post", size=(0.09, 0.09, 1.05),
                               location=(0, 0, 0.52), material=mats["bark"],
                               bevel=0.012, segments=1, collection=collection))
    parts.append(geom.add_box("sign_board_a", size=(0.62, 0.05, 0.17),
                               location=(0.16, 0, 0.86), rotation=(0, 0, 0.08),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    parts.append(geom.add_box("sign_arrow_a", size=(0.14, 0.05, 0.17),
                               location=(0.50, 0, 0.86), rotation=(0, 0, -0.785),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    parts.append(geom.add_box("sign_board_b", size=(0.52, 0.05, 0.15),
                               location=(-0.14, 0, 0.66), rotation=(0, 0, -0.06),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    parts.append(geom.add_box("sign_cap", size=(0.13, 0.13, 0.07),
                               location=(0, 0, 1.07), material=mats["bark"],
                               bevel=0.02, segments=2, collection=collection))
    ob = geom.join(parts, "signpost")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 栅栏

def build_fence(mats, collection, length=2.4):
    """栅栏：两根立柱 + 两道横杆 + 三根竖条。"""
    parts = []
    for sx in (-1, 1):
        parts.append(geom.add_box("fence_post", size=(0.10, 0.10, 0.62),
                                   location=(sx * length * 0.5, 0, 0.31),
                                   material=mats["bark"], bevel=0.012, segments=1,
                                   collection=collection))
    for zz in (0.24, 0.48):
        parts.append(geom.add_box("fence_rail", size=(length, 0.05, 0.07),
                                   location=(0, 0, zz), material=mats["wood_plank"],
                                   bevel=0.01, segments=1, collection=collection))
    for k in (-1, 0, 1):
        parts.append(geom.add_box("fence_picket", size=(0.06, 0.04, 0.50),
                                   location=(k * length * 0.3, 0, 0.25),
                                   material=mats["wood_plank"], bevel=0.008, segments=1,
                                   collection=collection))
    ob = geom.join(parts, "fence")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 路灯

def build_lamp(mats, collection, height=1.7):
    """路灯：石基 + 灯杆 + 灯罩 + 发光灯面。"""
    parts = []
    parts.append(geom.add_cylinder("lamp_base", 0.13, 0.14, location=(0, 0, 0.07),
                                   segments=10, material=mats["rock_stone"], bevel=0.015,
                                   collection=collection))
    parts.append(geom.add_cylinder("lamp_pole", 0.042, height, location=(0, 0, height * 0.5),
                                   segments=8, material=mats["truck_trim"], bevel=0.008,
                                   collection=collection))
    parts.append(geom.add_box("lamp_arm", size=(0.26, 0.05, 0.05),
                               location=(0.12, 0, height - 0.04),
                               material=mats["truck_trim"], bevel=0.01, segments=1,
                               collection=collection))
    parts.append(geom.add_cone("lamp_hood", 0.16, 0.16, location=(0.22, 0, height - 0.11),
                                segments=10, material=mats["truck_trim"],
                                collection=collection))
    parts.append(geom.add_sphere("lamp_lens", 0.075, location=(0.22, 0, height - 0.17),
                                  segments=10, rings=6, material=mats["lamp_lens"],
                                  smooth=True, collection=collection))
    ob = geom.join(parts, "lamp")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 水井

def build_well(mats, collection):
    """水井：石砌井圈 + 支架 + 小顶棚 + 吊桶。"""
    parts = []
    for k in range(12):
        a = k * 2.0 * math.pi / 12.0
        parts.append(geom.add_box("well_stone",
                                   size=(0.30, 0.16, 0.34),
                                   location=(math.cos(a) * 0.42, math.sin(a) * 0.42, 0.17),
                                   rotation=(0, 0, a),
                                   material=mats["rock_stone"], bevel=0.025, segments=1,
                                   collection=collection))
    for sx in (-1, 1):
        parts.append(geom.add_box("well_post", size=(0.09, 0.09, 0.92),
                                   location=(sx * 0.40, 0, 0.46), material=mats["bark"],
                                   bevel=0.012, segments=1, collection=collection))
    parts.append(geom.add_box("well_roof", size=(1.12, 0.86, 0.08),
                               location=(0, 0, 0.98), rotation=(0, 0.42, 0),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    parts.append(geom.add_box("well_roof2", size=(1.12, 0.86, 0.08),
                               location=(0, 0, 0.98), rotation=(0, -0.42, 0),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    parts.append(geom.add_cylinder("well_roller", 0.035, 0.78,
                                    location=(0, 0, 0.86), rotation=(0, math.pi / 2.0, 0),
                                    segments=8, material=mats["bark"], bevel=0.005,
                                    collection=collection))
    parts.append(geom.add_cylinder("well_bucket", 0.10, 0.16, location=(0, 0, 0.42),
                                    segments=10, material=mats["wood_plank"], bevel=0.012,
                                    collection=collection))
    ob = geom.join(parts, "well")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 仓库 / 集散点

def build_depot(mats, collection, width=3.4, depth=2.6, height=1.9):
    """起点仓库：木墙 + 双坡顶 + 门洞 + 窗 + 招牌 + 货箱堆。"""
    parts = []
    # 墙体
    parts.append(geom.add_box("depot_wall", size=(width, depth, height),
                               location=(0, 0, height * 0.5),
                               material=mats["wood_plank"], bevel=0.03, segments=2,
                               collection=collection))
    # 双坡屋顶
    parts.append(geom.add_box("depot_roof", size=(width + 0.36, depth * 0.62, 0.10),
                               location=(0, -depth * 0.25, height + 0.30),
                               rotation=(0.42, 0, 0), material=mats["truck_roof"],
                               bevel=0.02, segments=1, collection=collection))
    parts.append(geom.add_box("depot_roof2", size=(width + 0.36, depth * 0.62, 0.10),
                               location=(0, depth * 0.25, height + 0.30),
                               rotation=(-0.42, 0, 0), material=mats["truck_roof"],
                               bevel=0.02, segments=1, collection=collection))
    # 门洞（内凹深色）
    parts.append(geom.add_box("depot_door", size=(0.86, 0.10, 1.20),
                               location=(0, -depth * 0.5 + 0.02, 0.60),
                               material=mats["truck_trim"], bevel=0.02, segments=1,
                               collection=collection))
    # 窗
    parts.append(geom.add_box("depot_window", size=(0.56, 0.08, 0.44),
                               location=(width * 0.28, -depth * 0.5 + 0.01, 1.12),
                               material=mats["truck_glass"], bevel=0.01, segments=1,
                               collection=collection))
    # 招牌
    parts.append(geom.add_box("depot_sign", size=(1.10, 0.06, 0.24),
                               location=(-width * 0.26, -depth * 0.5 - 0.02, 1.52),
                               material=mats["marker_paint"], bevel=0.015, segments=1,
                               collection=collection))
    # 门前台阶
    parts.append(geom.add_box("depot_step", size=(1.20, 0.42, 0.10),
                               location=(0, -depth * 0.5 - 0.20, 0.05),
                               material=mats["stone_ground"], bevel=0.02, segments=1,
                               collection=collection))
    ob = geom.join(parts, "depot")
    common.shade_smooth(ob.data, False)
    return ob


def build_rack(mats, collection, width=1.5, height=1.2):
    """货架：木框架 + 三层隔板。"""
    parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(geom.add_box("rack_post", size=(0.08, 0.08, height),
                                       location=(sx * width * 0.5, sy * 0.28, height * 0.5),
                                       material=mats["bark"], bevel=0.01, segments=1,
                                       collection=collection))
    for k, zz in enumerate((0.34, 0.72, 1.10)):
        parts.append(geom.add_box("rack_shelf", size=(width + 0.08, 0.62, 0.06),
                                   location=(0, 0, zz), material=mats["wood_plank"],
                                   bevel=0.012, segments=1, collection=collection))
    ob = geom.join(parts, "rack")
    common.shade_smooth(ob.data, False)
    return ob


# ------------------------------------------------------------------ 配送目标

def build_cabin(mats, collection, width=2.1, depth=1.9, height=1.5):
    """小木屋：墙 + 人字屋顶 + 门 + 窗 + 烟囱。"""
    parts = []
    parts.append(geom.add_box("cabin_wall", size=(width, depth, height),
                               location=(0, 0, height * 0.5),
                               material=mats["wood_plank"], bevel=0.03, segments=2,
                               collection=collection))
    parts.append(geom.add_box("cabin_roof", size=(width + 0.30, depth * 0.60, 0.09),
                               location=(0, -depth * 0.26, height + 0.28),
                               rotation=(0.46, 0, 0), material=mats["truck_roof"],
                               bevel=0.02, segments=1, collection=collection))
    parts.append(geom.add_box("cabin_roof2", size=(width + 0.30, depth * 0.60, 0.09),
                               location=(0, depth * 0.26, height + 0.28),
                               rotation=(-0.46, 0, 0), material=mats["truck_roof"],
                               bevel=0.02, segments=1, collection=collection))
    parts.append(geom.add_box("cabin_door", size=(0.52, 0.08, 0.92),
                               location=(-width * 0.22, -depth * 0.5 + 0.02, 0.46),
                               material=mats["truck_roof"], bevel=0.02, segments=1,
                               collection=collection))
    parts.append(geom.add_box("cabin_window", size=(0.42, 0.07, 0.36),
                               location=(width * 0.24, -depth * 0.5 + 0.01, 0.98),
                               material=mats["truck_glass"], bevel=0.01, segments=1,
                               collection=collection))
    parts.append(geom.add_box("cabin_chimney", size=(0.22, 0.22, 0.52),
                               location=(width * 0.26, depth * 0.18, height + 0.42),
                               material=mats["rock_stone"], bevel=0.02, segments=1,
                               collection=collection))
    ob = geom.join(parts, "cabin")
    common.shade_smooth(ob.data, False)
    return ob


def build_porch(mats, collection, width=1.5, depth=1.0):
    """门口平台：木台面 + 两级台阶 + 侧栏杆。"""
    parts = []
    parts.append(geom.add_box("porch_deck", size=(width, depth, 0.12),
                               location=(0, 0, 0.24), material=mats["wood_plank"],
                               bevel=0.015, segments=1, collection=collection))
    for k in range(2):
        parts.append(geom.add_box("porch_step", size=(width * 0.7, 0.22, 0.09),
                                   location=(0, -depth * 0.5 - 0.12 - k * 0.2, 0.19 - k * 0.08),
                                   material=mats["wood_plank"], bevel=0.012, segments=1,
                                   collection=collection))
    for sx in (-1, 1):
        parts.append(geom.add_box("porch_post", size=(0.07, 0.07, 0.42),
                                   location=(sx * (width * 0.5 - 0.05), depth * 0.42, 0.51),
                                   material=mats["bark"], bevel=0.01, segments=1,
                                   collection=collection))
    ob = geom.join(parts, "porch")
    common.shade_smooth(ob.data, False)
    return ob


def build_marker(mats, collection, height=1.25):
    """目标标记：红白条纹立柱 + 圆形标牌 + 顶旗。"""
    parts = []
    parts.append(geom.add_box("marker_base", size=(0.26, 0.26, 0.08),
                               location=(0, 0, 0.04), material=mats["rock_stone"],
                               bevel=0.02, segments=1, collection=collection))
    # 条纹柱：交替红白短段
    seg_h = height / 6.0
    for k in range(6):
        mat = mats["marker_paint"] if k % 2 == 0 else mats["cream_marker"]
        parts.append(geom.add_box("marker_seg", size=(0.11, 0.11, seg_h * 0.92),
                                   location=(0, 0, seg_h * (k + 0.5)),
                                   material=mat, bevel=0.012, segments=1,
                                   collection=collection))
    parts.append(geom.add_cylinder("marker_board", 0.20, 0.05,
                                    location=(0, 0, height + 0.10),
                                    rotation=(math.pi / 2.0, 0, 0), segments=12,
                                    material=mats["marker_paint"], bevel=0.01,
                                    collection=collection))
    parts.append(geom.add_box("marker_flag", size=(0.02, 0.18, 0.12),
                               location=(0, 0.11, height + 0.30),
                               material=mats["truck_paint"], bevel=0.006, segments=1,
                               collection=collection))
    ob = geom.join(parts, "target_marker")
    common.shade_smooth(ob.data, False)
    return ob


def build_bench(mats, collection):
    """长凳：座板 + 靠背 + 两条腿。"""
    parts = []
    parts.append(geom.add_box("bench_seat", size=(1.05, 0.34, 0.08),
                               location=(0, 0, 0.30), material=mats["wood_plank"],
                               bevel=0.012, segments=1, collection=collection))
    parts.append(geom.add_box("bench_back", size=(1.05, 0.07, 0.26),
                               location=(0, 0.15, 0.48), rotation=(-0.18, 0, 0),
                               material=mats["wood_plank"], bevel=0.012, segments=1,
                               collection=collection))
    for sx in (-1, 1):
        parts.append(geom.add_box("bench_leg", size=(0.09, 0.30, 0.28),
                                   location=(sx * 0.42, 0, 0.14),
                                   material=mats["bark"], bevel=0.01, segments=1,
                                   collection=collection))
    ob = geom.join(parts, "bench")
    common.shade_smooth(ob.data, False)
    return ob
