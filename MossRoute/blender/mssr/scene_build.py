# -*- coding: utf-8 -*-
"""MossRoute 关卡组装：闭合环形路线、起点仓库、四个配送目标点、溪流与植被。

场景结构（契约 §2.1 节点命名约定）：
    MossRouteScene
      ├── Terrain                 连续地形网格（多材质面片 + UV2 光照贴图）
      ├── Props                   普通静态道具（Props_*）
      │     └── Foliage_*         树木/灌木/树桩/苔藓丘
      ├── Water                   水体（Water_Stream）
      ├── Truck_Transport         玩家车辆（Wheel_FL/FR/RL/RR 锚点）
      └── Lights                  灯光组（编辑器预览用，运行时用自己的光照）

路线：一条绕溪流西段的**闭合环形土路**，沿路布置仓库与 4 个配送目标点。
"""

import math

import bpy
import numpy as np
from mathutils import Quaternion, Vector

from . import common
from . import flora
from . import lighting
from . import props
from . import rocks
from . import terrain
from . import vehicle
from . import water


# ------------------------------------------------------------------ 高度采样

class HeightField:
    """地形高度/表面/法线的快速双线性采样器（供散布与落位使用）。"""

    def __init__(self, res=256):
        self.res = res
        self.size = terrain.TERRAIN_SIZE
        self.coords = np.linspace(-self.size * 0.5, self.size * 0.5, res)
        X, Y = np.meshgrid(self.coords, self.coords, indexing="ij")
        self.H = terrain.height_at(X, Y)
        self.S = terrain.surface_type(X, Y, height=self.H)

    def _idx(self, v):
        return np.clip((v + self.size * 0.5) / self.size * (self.res - 1), 0, self.res - 1)

    def height(self, x, y):
        fx, fy = self._idx(x), self._idx(y)
        i0 = int(np.floor(fx))
        j0 = int(np.floor(fy))
        i1 = min(i0 + 1, self.res - 1)
        j1 = min(j0 + 1, self.res - 1)
        tx, ty = fx - i0, fy - j0
        h00 = self.H[i0, j0]
        h10 = self.H[i1, j0]
        h01 = self.H[i0, j1]
        h11 = self.H[i1, j1]
        return float((h00 * (1 - tx) + h10 * tx) * (1 - ty)
                     + (h01 * (1 - tx) + h11 * tx) * ty)

    def surface(self, x, y):
        i = int(round(self._idx(x)))
        j = int(round(self._idx(y)))
        return int(self.S[i, j])

    def normal(self, x, y):
        e = self.size / (self.res - 1)
        hx = (self.height(x + e, y) - self.height(x - e, y)) / (2 * e)
        hy = (self.height(x, y + e) - self.height(x, y - e)) / (2 * e)
        n = Vector((-hx, -hy, 1.0)).normalized()
        return n


# ------------------------------------------------------------------ 放置辅助

def place(ob, hf, x, y, rot_z=0.0, tilt=False, sink=0.03, z_extra=0.0):
    """把对象放到地表：可按法线倾斜，并下沉一点点避免悬空。"""
    z = hf.height(x, y) - sink + z_extra
    ob.location = (x, y, z)
    if tilt:
        n = hf.normal(x, y)
        q = Vector((0.0, 0.0, 1.0)).rotation_difference(n)
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = q
        # 叠加随机自转
        ob.rotation_quaternion = (q @ Quaternion((0, 0, 1), rot_z))
    else:
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0.0, 0.0, rot_z)
    return ob


# ------------------------------------------------------------------ 主流程

def build_level(mats, seed=20241228, quick=False, vegetation_scale=1.0):
    """组装完整关卡。

    返回 dict：
        root/groups   节点句柄
        instances     实例化散布数据（写 instances.json）
        prototypes    实例原型网格（导出 meshes/*.glb）
        stats         三角面等统计
    """
    rng = np.random.default_rng(seed)
    scene = bpy.context.scene

    # 集合
    coll = bpy.data.collections.new("MossRoute")
    scene.collection.children.link(coll)
    proto_coll = bpy.data.collections.new("MossRoute_Prototypes")
    scene.collection.children.link(proto_coll)

    # 节点层级
    root = common.new_empty("MossRouteScene", collection=coll)
    g_props = common.new_empty("Props", collection=coll, parent=root)
    g_water = common.new_empty("Water", collection=coll, parent=root)
    g_foliage = common.new_empty("Foliage", collection=coll, parent=root)
    g_lights = common.new_empty("Lights", collection=coll, parent=root)

    hf = HeightField(res=192 if quick else 256)

    # ---- 地形 ----
    terrain_ob = terrain.build_terrain(mats, segments=96 if quick else terrain.TERRAIN_SEGMENTS)
    terrain_ob.parent = root

    # ---- 水面 ----
    water_ob = water.build_water(mats, coll, segments=110 if quick else 190)
    water_ob.parent = g_water

    # ---- 车辆（停在起点仓库旁的道路上） ----
    start_s = terrain.road().s_at_theta(math.radians(60.0))
    sx, sy, dx, dy = terrain.road().point_at(start_s)
    heading = math.atan2(dx, -dy)          # 局部 -Y 为车头
    truck_root, truck_stats = vehicle.build_truck(
        mats, coll, location=(sx, sy, hf.height(sx, sy) - 0.02), heading=heading)
    truck_root.parent = root

    # ---- 仓库（起点集散点） ----
    depot_angle = math.radians(60.0)
    dpx = -4.2
    dpy = 5.2
    depot = props.build_depot(mats, coll)
    place(depot, hf, dpx, dpy, rot_z=math.pi, sink=0.06)
    depot.parent = g_props
    depot.name = "Props_Depot"

    # 仓库附属：货架 + 木箱堆 + 指示牌 + 长凳 + 水井
    rack = props.build_rack(mats, coll)
    place(rack, hf, dpx - 1.9, dpy + 0.6, rot_z=math.pi * 0.5, sink=0.05)
    rack.parent = g_props
    rack.name = "Props_Rack_01"

    for k in range(4):
        crate = props.build_crate(mats, coll)
        px = dpx + 1.6 + (k % 2) * 0.55
        py = dpy + 0.2 + (k // 2) * 0.55
        place(crate, hf, px, py, rot_z=rng.random() * 3.14, sink=0.05)
        crate.parent = g_props
        crate.name = "Props_Crate_%02d" % (k + 1)

    sign = props.build_signpost(mats, coll)
    place(sign, hf, dpx + 2.6, dpy - 1.4, rot_z=rng.random() * 3.14, sink=0.04)
    sign.parent = g_props
    sign.name = "Props_Sign_01"

    bench = props.build_bench(mats, coll)
    place(bench, hf, dpx - 0.4, dpy - 2.6, rot_z=0.25, sink=0.04)
    bench.parent = g_props
    bench.name = "Props_Bench_01"

    well = props.build_well(mats, coll)
    place(well, hf, dpx - 4.6, dpy + 1.4, rot_z=rng.random() * 3.14, sink=0.05)
    well.parent = g_props
    well.name = "Props_Well_01"

    # ---- 环形道路沿线的公共道具 ----
    lamp_count = 6
    for k in range(lamp_count):
        s = (start_s + 0.06 + k * 0.145) % 1.0
        rx, ry, rdx, rdy = terrain.road().point_at(s)
        side = 1.0 if k % 2 == 0 else -1.0
        # 沿道路法线方向偏移到路肩
        nx, ny = -rdy * side, rdx * side
        px, py = rx + nx * 2.35, ry + ny * 2.35
        lamp = props.build_lamp(mats, coll)
        place(lamp, hf, px, py, rot_z=math.atan2(rdx, rdy), sink=0.05)
        lamp.parent = g_props
        lamp.name = "Props_Lamp_%02d" % (k + 1)

    for k in range(5):
        s = (start_s + 0.03 + k * 0.19) % 1.0
        rx, ry, rdx, rdy = terrain.road().point_at(s)
        side = -1.0 if k % 2 == 0 else 1.0
        nx, ny = -rdy * side, rdx * side
        px, py = rx + nx * 2.2, ry + ny * 2.2
        fence = props.build_fence(mats, coll, length=2.2)
        place(fence, hf, px, py, rot_z=math.atan2(rdx, rdy), sink=0.04)
        fence.parent = g_props
        fence.name = "Props_Fence_%02d" % (k + 1)

    # ---- 两处过水点的桥 ----
    crossings = terrain.road().crossings
    # 东侧主木桥
    cx, cy, _th = crossings[0]
    deck_z = float(terrain.stream_water_level(cx)) + 0.55
    bridge = props.build_bridge(mats, coll, span=5.0, width=2.0)
    bridge.location = (cx, cy, deck_z + 0.06)
    bridge.rotation_euler = (0.0, 0.0, 0.0)
    bridge.parent = g_props
    bridge.name = "Props_Bridge_Main"

    # 西侧小木桥
    cx2, cy2, _th2 = crossings[1]
    deck_z2 = float(terrain.stream_water_level(cx2)) + 0.55
    bridge2 = props.build_bridge(mats, coll, span=3.6, width=1.5, planks=11)
    bridge2.location = (cx2, cy2, deck_z2 + 0.06)
    bridge2.rotation_euler = (0.0, 0.0, 0.0)
    bridge2.parent = g_props
    bridge2.name = "Props_Bridge_West"

    # 桥头指示牌
    for idx, (bx, by, _t) in enumerate(crossings):
        sg = props.build_signpost(mats, coll)
        place(sg, hf, bx + 3.2, by + 1.8, rot_z=rng.random() * 3.14, sink=0.04)
        sg.parent = g_props
        sg.name = "Props_Sign_Bridge_%d" % (idx + 1)

    # ---- 四个配送目标点 ----
    target_specs = [
        (math.radians(28.0), 4.4, "cabin"),
        (math.radians(112.0), 4.0, "cabin"),
        (math.radians(196.0), 4.2, "porch"),
        (math.radians(292.0), 4.0, "porch"),
    ]
    target_positions = []
    marker_positions = []
    for idx, (ang, offset, kind) in enumerate(target_specs, start=1):
        r = float(terrain.road_radius(ang))
        bx = terrain.ROAD_CENTER[0] + r * math.cos(ang)
        by = terrain.ROAD_CENTER[1] + 0.82 * r * math.sin(ang)
        _rx, _ry, rdx, rdy = terrain.road().point_at(terrain.road().s_at_theta(ang))
        rad = Vector((bx - terrain.ROAD_CENTER[0], by - terrain.ROAD_CENTER[1]))
        rad = rad.normalized() if rad.length > 1e-6 else Vector((1.0, 0.0))
        tan = Vector((rdx, rdy))
        base = Vector((bx, by))
        pos = base + rad * offset
        tx, ty = pos.x, pos.y
        target_positions.append((tx, ty))
        # 建筑正面朝向道路（局部 -Y 对准 -rad）
        face = math.atan2(-rad.x, rad.y)

        if kind == "cabin":
            cabin = props.build_cabin(mats, coll)
            place(cabin, hf, tx, ty, rot_z=face, sink=0.05)
            cabin.parent = g_props
            cabin.name = "Props_Cabin_T%d" % idx
        else:
            porch = props.build_porch(mats, coll)
            place(porch, hf, tx, ty, rot_z=face, sink=0.04)
            porch.parent = g_props
            porch.name = "Props_Porch_T%d" % idx

        mb = props.build_mailbox(mats, coll)
        place(mb, hf, tx + tan.x * 2.4 + rad.x * 0.4, ty + tan.y * 2.4 + rad.y * 0.4,
              rot_z=rng.random() * 3.14, sink=0.04)
        mb.parent = g_props
        mb.name = "Props_Mailbox_T%d" % idx

        mk = props.build_marker(mats, coll)
        mk_x = tx - tan.x * 2.1 + rad.x * 0.5
        mk_y = ty - tan.y * 2.1 + rad.y * 0.5
        place(mk, hf, mk_x, mk_y, rot_z=math.atan2(rad.x, rad.y), sink=0.04)
        mk.parent = g_props
        mk.name = "Props_Marker_T%d" % idx
        marker_positions.append((mk_x, mk_y))

        # 目标点木箱
        crate = props.build_crate(mats, coll)
        place(crate, hf, tx + tan.x * 1.1 - rad.x * 1.4, ty + tan.y * 1.1 - rad.y * 1.4,
              rot_z=rng.random() * 3.14, sink=0.04)
        crate.parent = g_props
        crate.name = "Props_Crate_T%d" % idx

    # ---- 可碰撞岩石 ----
    colliders = []

    def clear_ok(x, y, depot_dist=6.0, target_dist=5.0):
        """净空规则：避开集散点与配送点（引擎侧需要能自由掉头/停车）。"""
        if math.hypot(x - dpx, y - dpy) < depot_dist:
            return False
        for (tpx, tpy) in target_positions:
            if math.hypot(x - tpx, y - tpy) < target_dist:
                return False
        return True

    rock_specs = [
        ("large", 0.62, 26), ("medium", 0.34, 34), ("small", 0.17, 40),
    ]
    for vname, radius, count in rock_specs:
        placed = 0
        attempts = 0
        while placed < count and attempts < count * 40:
            attempts += 1
            x = rng.uniform(-28.5, 28.5)
            y = rng.uniform(-28.5, 28.5)
            surf = hf.surface(x, y)
            if surf in (terrain.SURF_WATER, terrain.SURF_ROAD):
                continue
            # 溪流两岸与路边更密；道路净空 >= 3.4 m（引擎侧路面不能有障碍）
            d_stream = abs(y)
            d_road, _s = terrain.road().query(np.array([x]), np.array([y]))
            if d_road[0] < 3.4:
                continue
            if not clear_ok(x, y):
                continue
            if d_stream > terrain.stream_width(x) + 2.5 and rng.random() > 0.4:
                continue
            ob = rocks.build_rock(mats, coll, name="rock_%s" % vname, seed=seed + placed * 7)
            s = float(rng.uniform(0.75, 1.35))
            place(ob, hf, x, y, rot_z=float(rng.random() * 6.28), tilt=True, sink=0.08)
            ob.scale = (s, s, s)
            ob.parent = g_props
            ob.name = "Props_Rock_%s_%02d" % (vname, placed + 1)
            colliders.append({"x": float(x), "y": float(y),
                               "r": 0.55 * s, "kind": "rock"})
            placed += 1

    # ---- 树木 / 灌木 / 树桩 / 苔藓丘 ----
    tree_count = int(22 * vegetation_scale)
    shrub_count = int(30 * vegetation_scale)
    stump_count = int(7 * vegetation_scale)
    mound_count = int(16 * vegetation_scale)

    def scatter_objects(count, builder, prefix, surf_ok, min_road, min_stream, scale_rng,
                        collider=None, clearance=True):
        placed = 0
        attempts = 0
        objs = []
        while placed < count and attempts < count * 60:
            attempts += 1
            x = rng.uniform(-28.5, 28.5)
            y = rng.uniform(-28.5, 28.5)
            if hf.surface(x, y) not in surf_ok:
                continue
            d_road, _s = terrain.road().query(np.array([x]), np.array([y]))
            if d_road[0] < min_road:
                continue
            if abs(y) < min_stream:
                continue
            if clearance and not clear_ok(x, y):
                continue
            ob = builder()
            place(ob, hf, x, y, rot_z=float(rng.random() * 6.28), tilt=True, sink=0.06)
            s = float(rng.uniform(*scale_rng))
            ob.scale = (s, s, s)
            ob.parent = g_foliage
            ob.name = "%s_%02d" % (prefix, placed + 1)
            objs.append(ob)
            if collider is not None:
                kind, radius = collider
                colliders.append({"x": float(x), "y": float(y),
                                   "r": radius * s, "kind": kind})
            placed += 1
        return objs

    scatter_objects(tree_count, lambda: flora.build_round_tree(mats, coll, seed=seed + int(rng.random() * 9999)),
                    "Foliage_Tree", {terrain.SURF_MOSS, terrain.SURF_GRASS, terrain.SURF_SOIL},
                    5.0, 3.2, (0.8, 1.35), collider=("tree", 0.42))
    scatter_objects(shrub_count, lambda: flora.build_shrub(mats, coll, seed=seed + int(rng.random() * 9999)),
                    "Foliage_Shrub", {terrain.SURF_MOSS, terrain.SURF_GRASS, terrain.SURF_SOIL},
                    3.4, 2.4, (0.75, 1.25))
    scatter_objects(stump_count, lambda: flora.build_stump(mats, coll, seed=seed + int(rng.random() * 9999)),
                    "Foliage_Stump", {terrain.SURF_MOSS, terrain.SURF_GRASS},
                    4.0, 3.0, (0.8, 1.3))
    scatter_objects(mound_count, lambda: flora.build_moss_mound(mats, coll, seed=seed + int(rng.random() * 9999)),
                    "Foliage_MossMound", {terrain.SURF_MOSS},
                    3.4, 2.0, (0.8, 1.5))

    # ---- 实例化散布（写 instances.json，原型网格导出 meshes/*.glb） ----
    prototypes = {
        "grass_tuft": flora.build_grass_tuft(mats, proto_coll, seed=seed + 1),
        "moss_ball": flora.build_moss_ball(mats, proto_coll, seed=seed + 2),
        "rock_small": rocks.build_rock(mats, proto_coll, name="rock_small", seed=seed + 3),
        "mushroom": flora.build_mushroom(mats, proto_coll, seed=seed + 4),
        "moss_mound": flora.build_moss_mound(mats, proto_coll, seed=seed + 5),
    }
    proto_materials = {
        "grass_tuft": "foliage",
        "moss_ball": "foliage_moss",
        "rock_small": "rock_stone",
        "mushroom": "mushroom_cap",
        "moss_mound": "foliage_moss",
    }
    instances = {name: {"material": proto_materials[name], "instances": []} for name in prototypes}

    def scatter_instances(mesh_name, count, surf_ok, min_road, min_stream,
                          scale_rng, tint_rng, wind=1.0):
        placed = 0
        attempts = 0
        group = instances[mesh_name]["instances"]
        while placed < count and attempts < count * 50:
            attempts += 1
            x = rng.uniform(-29.0, 29.0)
            y = rng.uniform(-29.0, 29.0)
            if hf.surface(x, y) not in surf_ok:
                continue
            d_road, _s = terrain.road().query(np.array([x]), np.array([y]))
            if d_road[0] < min_road:
                continue
            if abs(y) < min_stream:
                continue
            group.append({
                "p": [round(float(x), 4), round(float(y), 4),
                      round(float(hf.height(x, y) - 0.02), 4)],
                "ry": round(float(rng.random() * 6.283185), 4),
                "s": round(float(rng.uniform(*scale_rng)), 4),
                "tint": [round(float(rng.uniform(*tint_rng)), 4) for _ in range(3)],
                "phase": round(float(rng.random()), 4),
                "wind": round(float(rng.uniform(0.6, 1.4) * wind), 4),
            })
            placed += 1

    vscale = vegetation_scale
    scatter_instances("grass_tuft", int(760 * vscale),
                      {terrain.SURF_MOSS, terrain.SURF_GRASS}, 1.9, 1.1,
                      (0.75, 1.35), (0.84, 1.06), wind=1.0)
    scatter_instances("moss_ball", int(150 * vscale),
                      {terrain.SURF_MOSS}, 2.2, 1.6, (0.7, 1.4), (0.82, 1.04), wind=0.25)
    scatter_instances("rock_small", int(190 * vscale),
                      {terrain.SURF_MOSS, terrain.SURF_GRASS, terrain.SURF_SOIL, terrain.SURF_GRAVEL},
                      1.6, 0.9, (0.65, 1.5), (0.86, 1.08), wind=0.0)
    scatter_instances("mushroom", int(58 * vscale),
                      {terrain.SURF_MOSS}, 2.4, 2.0, (0.8, 1.25), (0.86, 1.08), wind=0.2)
    scatter_instances("moss_mound", int(26 * vscale),
                      {terrain.SURF_MOSS}, 2.6, 2.2, (0.8, 1.45), (0.86, 1.04), wind=0.15)

    # ---- 灯光 ----
    lights = lighting.build_lighting(scene, coll)
    lights["sun"].parent = g_lights
    lights["fill"].parent = g_lights

    # ---- 统计 ----
    meshes = [o for o in scene.objects if o.type == "MESH"]
    stats = {
        "terrain_tris": common.count_triangles(terrain_ob),
        "water_tris": common.count_triangles(water_ob),
        "truck_tris": truck_stats["body_tris"] + truck_stats["wheel_tris"],
        "prop_tris": sum(common.count_triangles(o) for o in meshes
                         if o.name.startswith("Props_")),
        "foliage_tris": sum(common.count_triangles(o) for o in meshes
                            if o.name.startswith("Foliage_")),
        "instances": sum(len(g["instances"]) for g in instances.values()),
        "prototype_tris": sum(common.count_triangles(o) for o in prototypes.values()),
        "target_positions": target_positions,
        "truck_position": [sx, sy, hf.height(sx, sy)],
    }
    common.log("关卡组装完成：%d 个网格对象" % len(meshes))
    layout = {
        # 集散点 = 卡车的出发点（仓库旁路面上的停靠点）
        "depot": (float(sx), float(sy)),
        "depot_name": "苔谷集散点",
        # 配送点 = 木屋/门廊旁的指示牌位置
        "markers": marker_positions,
        "target_names": ["石桥小屋", "老橡树门", "苔藓谷仓", "溪畔木台"],
        # 车辆起点
        "start": (float(sx), float(sy)),
        "start_yaw": float(heading),
        # 实际放置的树与石（碰撞体）
        "colliders": colliders,
    }
    return {
        "root": root,
        "groups": {"Props": g_props, "Water": g_water, "Foliage": g_foliage, "Lights": g_lights},
        "terrain": terrain_ob,
        "water": water_ob,
        "truck": truck_root,
        "prototypes": prototypes,
        "instances": instances,
        "layout": layout,
        "stats": stats,
        "hf": hf,
    }
