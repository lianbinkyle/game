# -*- coding: utf-8 -*-
"""MossRoute 车辆：原创小型运输车（方头驾驶室 + 敞开货斗 + 4 轮）。

坐标约定（契约 §5.2）：
  * 车辆局部坐标：-Y 为车头方向，轮轴沿 X，Z 向上，局部原点在地面接触中心；
  * 轮心高度 = 轮胎半径 0.33 m；
  * 由于 forward = -Y、up = +Z，右手系下车辆左侧为 +X，
    故 Wheel_FL 位于 +X，Wheel_FR 位于 -X；
  * 四个轮子锚点是**空节点**，局部原点即轮心，轮子网格作为其子节点，
    运行时可直接驱动锚点做滚动/转向。
"""

import math

import bpy

from . import common
from . import geom

WHEEL_RADIUS = 0.33
WHEEL_WIDTH = 0.22
WHEELBASE_FRONT = -0.86     # 前轴 Y
WHEELBASE_REAR = 0.82       # 后轴 Y
TRACK = 0.66                 # 半轮距（轮心 |X|）

BODY_LENGTH = 2.58
BODY_WIDTH = 1.32


def _wheels(mats, collection):
    """生成 4 个轮子（轮胎 + 轮毂 + 辐条），返回 (锚点空节点, 轮子网格) 列表。"""
    anchors = []
    meshes = []
    spec = [
        ("Wheel_FL", TRACK, WHEELBASE_FRONT),
        ("Wheel_FR", -TRACK, WHEELBASE_FRONT),
        ("Wheel_RL", TRACK, WHEELBASE_REAR),
        ("Wheel_RR", -TRACK, WHEELBASE_REAR),
    ]
    for name, x, y in spec:
        parts = []
        tire = geom.add_cylinder(name + "_Tire", WHEEL_RADIUS, WHEEL_WIDTH,
                                 location=(0, 0, 0), rotation=(0.0, math.pi / 2.0, 0.0),
                                 segments=16, material=mats["tire"], bevel=0.03,
                                 collection=collection)
        parts.append(tire)
        hub = geom.add_cylinder(name + "_Hub", 0.155, WHEEL_WIDTH + 0.02,
                                location=(0, 0, 0), rotation=(0.0, math.pi / 2.0, 0.0),
                                segments=12, material=mats["truck_trim"], bevel=0.012,
                                collection=collection)
        parts.append(hub)
        # 辐条：5 根小方块，块面化玩具感
        for k in range(5):
            ang = k * (2.0 * math.pi / 5.0)
            spoke = geom.add_box(
                name + "_Spoke",
                size=(WHEEL_WIDTH * 0.62, 0.26, 0.055),
                location=(0.0, math.cos(ang) * 0.20, math.sin(ang) * 0.20),
                rotation=(ang, 0.0, 0.0),
                material=mats["truck_trim"], bevel=0.008, segments=1,
                collection=collection)
            parts.append(spoke)
        wheel = geom.join(parts, name + "_Wheel")
        common.shade_smooth(wheel.data, False)
        anchors.append((name, (x, y, WHEEL_RADIUS)))
        meshes.append(wheel)
    return anchors, meshes


def _body(mats, collection):
    """生成车身（驾驶室 + 货斗 + 保险杠 + 灯 + 后视镜 + 货箱）。"""
    parts = []
    half = BODY_WIDTH * 0.5

    # 底盘大梁
    parts.append(geom.add_box("Truck_Frame", size=(1.18, 2.44, 0.16),
                               location=(0, 0, 0.38), material=mats["truck_trim"],
                               bevel=0.02, segments=3, collection=collection))
    # 驾驶室下半（方头）
    parts.append(geom.add_box("Truck_CabLower", size=(1.26, 1.04, 0.42),
                               location=(0, -0.72, 0.67), material=mats["truck_paint"],
                               bevel=0.045, segments=3, collection=collection))
    # 驾驶室上半（略收窄，前脸后倾）
    parts.append(geom.add_box("Truck_CabUpper", size=(1.16, 0.96, 0.62),
                               location=(0, -0.70, 1.19), material=mats["truck_paint"],
                               bevel=0.05, segments=3, collection=collection))
    # 车顶（深苔绿，微出檐）
    parts.append(geom.add_box("Truck_Roof", size=(1.24, 1.02, 0.09),
                               location=(0, -0.70, 1.55), material=mats["truck_roof"],
                               bevel=0.03, segments=3, collection=collection))
    # 前挡风玻璃（前倾）
    parts.append(geom.add_box("Truck_Windshield", size=(1.02, 0.05, 0.40),
                               location=(0, -1.175, 1.26), rotation=(-0.16, 0, 0),
                               material=mats["truck_glass"], bevel=0.012, segments=1,
                               collection=collection))
    # 侧窗
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_SideWindow", size=(0.05, 0.46, 0.34),
                                   location=(sx * (half - 0.01), -0.74, 1.28),
                                   material=mats["truck_glass"], bevel=0.01, segments=1,
                                   collection=collection))
    # 前保险杠 + 格栅
    parts.append(geom.add_box("Truck_BumperFront", size=(1.40, 0.16, 0.18),
                               location=(0, -1.30, 0.55), material=mats["truck_trim"],
                               bevel=0.025, segments=3, collection=collection))
    parts.append(geom.add_box("Truck_Grille", size=(0.70, 0.07, 0.22),
                               location=(0, -1.245, 0.82), material=mats["truck_trim"],
                               bevel=0.012, segments=1, collection=collection))
    # 前大灯
    for sx in (1, -1):
        parts.append(geom.add_cylinder("Truck_Headlight", 0.095, 0.07,
                                        location=(sx * 0.44, -1.245, 0.82),
                                        rotation=(math.pi / 2.0, 0, 0), segments=12,
                                        material=mats["lamp_lens"], bevel=0.008,
                                        collection=collection))
    # 货斗地板
    parts.append(geom.add_box("Truck_BedFloor", size=(1.30, 1.44, 0.08),
                               location=(0, 0.56, 0.50), material=mats["wood_plank"],
                               bevel=0.012, segments=1, collection=collection))
    # 货斗侧板
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_BedSide", size=(0.07, 1.44, 0.42),
                                   location=(sx * (half - 0.03), 0.56, 0.72),
                                   material=mats["truck_paint"], bevel=0.02, segments=3,
                                   collection=collection))
    # 货斗前挡板
    parts.append(geom.add_box("Truck_BedBulkhead", size=(1.30, 0.07, 0.46),
                               location=(0, -0.14, 0.73), material=mats["truck_paint"],
                               bevel=0.02, segments=3, collection=collection))
    # 尾门
    parts.append(geom.add_box("Truck_Tailgate", size=(1.26, 0.07, 0.40),
                               location=(0, 1.26, 0.71), material=mats["truck_paint"],
                               bevel=0.02, segments=3, collection=collection))
    # 尾门横档
    parts.append(geom.add_box("Truck_TailRail", size=(1.30, 0.06, 0.06),
                               location=(0, 1.30, 0.92), material=mats["truck_trim"],
                               bevel=0.01, segments=1, collection=collection))
    # 后保险杠
    parts.append(geom.add_box("Truck_BumperRear", size=(1.38, 0.14, 0.16),
                               location=(0, 1.34, 0.52), material=mats["truck_trim"],
                               bevel=0.025, segments=3, collection=collection))
    # 尾灯
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_Taillight", size=(0.16, 0.05, 0.12),
                                   location=(sx * 0.48, 1.30, 0.78),
                                   material=mats["marker_paint"], bevel=0.012,
                                   segments=1, collection=collection))
    # 后视镜
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_MirrorArm", size=(0.16, 0.04, 0.04),
                                   location=(sx * (half + 0.07), -0.52, 1.16),
                                   material=mats["truck_trim"], bevel=0.008, segments=1,
                                   collection=collection))
        parts.append(geom.add_box("Truck_Mirror", size=(0.06, 0.16, 0.22),
                                   location=(sx * (half + 0.14), -0.52, 1.14),
                                   material=mats["truck_trim"], bevel=0.02, segments=3,
                                   collection=collection))
    # 货斗里的两个木箱
    parts.append(geom.add_box("Truck_CargoA", size=(0.46, 0.44, 0.38),
                               location=(-0.28, 0.42, 0.73), rotation=(0, 0, 0.22),
                               material=mats["wood_plank"], bevel=0.02, segments=3,
                               collection=collection))
    parts.append(geom.add_box("Truck_CargoB", size=(0.38, 0.38, 0.30),
                               location=(0.30, 0.86, 0.69), rotation=(0, 0, -0.35),
                               material=mats["wood_plank"], bevel=0.02, segments=3,
                               collection=collection))
    # 车顶行李架 + 小木箱
    parts.append(geom.add_box("Truck_RoofRack", size=(1.00, 0.70, 0.06),
                               location=(0, -0.70, 1.63), material=mats["truck_trim"],
                               bevel=0.012, segments=1, collection=collection))
    parts.append(geom.add_box("Truck_RoofBox", size=(0.44, 0.38, 0.30),
                               location=(0.05, -0.72, 1.81), rotation=(0, 0, 0.18),
                               material=mats["wood_plank"], bevel=0.02, segments=3,
                               collection=collection))
    # 挡泥板
    for sx in (1, -1):
        for y in (WHEELBASE_FRONT, WHEELBASE_REAR):
            parts.append(geom.add_box("Truck_Fender", size=(0.10, 0.86, 0.16),
                                       location=(sx * (half + 0.03), y, 0.72),
                                       material=mats["truck_paint"], bevel=0.03,
                                       segments=3, collection=collection))
    # 车门细节：把手 / 下沿饰条 / 侧窗框 / 上车踏板
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_DoorHandle", size=(0.04, 0.16, 0.04),
                                   location=(sx * (half + 0.01), -0.52, 0.86),
                                   material=mats["truck_trim"], bevel=0.008,
                                   segments=1, collection=collection))
        parts.append(geom.add_box("Truck_DoorTrim", size=(0.04, 0.92, 0.05),
                                   location=(sx * (half + 0.01), -0.72, 0.50),
                                   material=mats["truck_trim"], bevel=0.008,
                                   segments=1, collection=collection))
        for zz in (1.10, 1.46):
            parts.append(geom.add_box("Truck_WindowFrame", size=(0.04, 0.50, 0.04),
                                       location=(sx * (half + 0.005), -0.74, zz),
                                       material=mats["truck_trim"], bevel=0.008,
                                       segments=1, collection=collection))
        parts.append(geom.add_box("Truck_Step", size=(0.16, 0.42, 0.05),
                                   location=(sx * (half - 0.02), -0.52, 0.40),
                                   material=mats["truck_trim"], bevel=0.01,
                                   segments=1, collection=collection))
    # 前保险杠护杠
    parts.append(geom.add_box("Truck_BumperGuard", size=(0.80, 0.06, 0.06),
                               location=(0, -1.38, 0.47), material=mats["truck_trim"],
                               bevel=0.01, segments=1, collection=collection))
    for sx in (1, -1):
        parts.append(geom.add_box("Truck_BumperStay", size=(0.05, 0.05, 0.22),
                                   location=(sx * 0.34, -1.38, 0.40),
                                   material=mats["truck_trim"], bevel=0.008,
                                   segments=1, collection=collection))

    body = geom.join(parts, "Truck_Body")
    common.shade_smooth(body.data, False)
    return body


def build_truck(mats, collection, location=(0.0, 0.0, 0.0), heading=0.0):
    """构建整辆车，返回 (根节点 Truck_Transport, 统计信息)。

    heading：车头方向在 Blender 世界 XY 中的方位角（弧度，绕 +Z）。
    """
    root = common.new_empty("Truck_Transport", location=location, collection=collection)
    root.rotation_euler = (0.0, 0.0, heading)

    body = _body(mats, collection)
    body.parent = root

    anchors, wheels = _wheels(mats, collection)
    for (name, local_pos), wheel in zip(anchors, wheels):
        anchor = common.new_empty(name, location=local_pos, collection=collection)
        anchor.parent = root
        wheel.parent = anchor

    stats = {
        "body_tris": common.count_triangles(body),
        "wheel_tris": sum(common.count_triangles(w) for w in wheels),
        "anchors": [a[0] for a in anchors],
    }
    common.log("车辆构建完成：车身 %d 三角面 / 轮组 %d 三角面"
               % (stats["body_tris"], stats["wheel_tris"]))
    return root, stats
