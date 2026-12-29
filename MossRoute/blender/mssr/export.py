# -*- coding: utf-8 -*-
"""MossRoute 导出：契约 JSON / 二进制 + GLTF_SEPARATE + 导出后自检。

产出（全部位于 assets/scene/，路径与契约 §0/§3/§4/§5 一致）：
    level.gltf / level.bin        主场景（地形/道具/水面/车辆/植物）
    materials.json                材质表（显式纹理角色 + 渲染参数）
    instances.json                实例化散布表
    terrain_height.bin            256x256 float32 高度图（little-endian）
    terrain_surface.bin           256x256 uint8 物理表面图
    terrain_height.json           高度图元信息
    textures/*.png                逐材质 albedo/normal/orm + terrain_light
    meshes/*.glb                  实例网格（grass_tuft / moss_ball / ...）
"""

import json
import os
import shutil

import bpy
import numpy as np

from . import common
from . import style
from . import terrain


# ------------------------------------------------------------------ glTF 导出

def gltf_export(filepath, use_selection=False, export_format="GLTF_SEPARATE"):
    """调用 glTF 导出器（自动过滤当前版本不存在的参数）。"""
    import bpy
    op = bpy.ops.export_scene.gltf
    allowed = set(op.get_rna_type().properties.keys())
    kwargs = dict(
        filepath=filepath,
        export_format=export_format,
        export_apply=True,           # 烘焙修改器（倒角等）
        export_yup=True,             # Blender Z-up -> glTF Y-up（契约 §1）
        use_selection=use_selection,
        export_cameras=False,
        export_lights=False,         # 契约 §2 扩展白名单不含 KHR_lights_punctual
        export_animations=False,
        export_skins=False,
        export_extras=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",  # 顶点色 -> COLOR_0
        export_image_format="AUTO",
        export_tangents=False,
    )
    kwargs = {k: v for k, v in kwargs.items() if k in allowed}
    op(**kwargs)
    return filepath


def export_instance_meshes(out_dir, prototypes):
    """把实例原型网格导出为 meshes/<name>.glb（GLB 便于运行时 instanced draw）。"""
    import bpy
    mesh_dir = os.path.join(out_dir, "meshes")
    os.makedirs(mesh_dir, exist_ok=True)
    written = []
    for name, ob in prototypes.items():
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        path = os.path.join(mesh_dir, "%s.glb" % name)
        gltf_export(path, use_selection=True, export_format="GLB")
        written.append(path)
        common.log("实例网格导出：%s" % os.path.basename(path))
        # 原型对象不进入主场景，导出后删除
        bpy.data.objects.remove(ob, do_unlink=True)
    return written


# ------------------------------------------------------------------ 契约文件

def write_terrain_bins(out_dir, terrain_ob=None,
                       res=terrain.HEIGHT_RES, size=terrain.TERRAIN_SIZE):
    """写出 terrain_height.bin / terrain_surface.bin / terrain_height.json。

    **引擎轴序**（index = row * res + col）：
        col ← 引擎 X，从 -size/2 递增到 +size/2
        row ← 引擎 Z，从 -size/2 递增到 +size/2
        高度值 = 引擎 Y（= Blender Z）
    引擎 Z = -Blender Y，故 Blender Y = -engine Z。

    高度来源：地形网格由同一个解析高度函数 `terrain.height_at` 生成；
    这里优先对**已建成的地形网格**做 raycast 采样，保证物理高度图与
    视觉网格严格一致（误差只剩双线性插值项）；没有网格时回退解析函数。
    """
    os.makedirs(out_dir, exist_ok=True)
    xs = np.linspace(-size * 0.5, size * 0.5, res)     # 引擎 X
    zs = np.linspace(-size * 0.5, size * 0.5, res)     # 引擎 Z
    by = (-zs)[None, :]                                # Blender Y = -引擎 Z
    bx = xs[:, None]                                   # Blender X = 引擎 X

    A = terrain.height_at(bx, by)                       # 解析高度 (x_idx, z_idx)
    slope = terrain.slope_at(bx, by)

    heights = A
    if terrain_ob is not None:
        # 对地形网格本身 raycast：得到网格真实三角面高度
        dg = bpy.context.evaluated_depsgraph_get()
        ev = terrain_ob.evaluated_get(dg)
        inset = size * 0.5 - 1e-3
        mesh_h = np.full(A.shape, np.nan, dtype=np.float64)
        for i, x in enumerate(xs):
            for j, z in enumerate(zs):
                hit, loc, _n, _idx = ev.ray_cast((float(x), float(-z), 80.0),
                                                 (0.0, 0.0, -1.0))
                if not hit:
                    # 正好落在网格边界：向内收缩 1mm 重试
                    xi = min(max(float(x), -inset), inset)
                    yi = min(max(float(-z), -inset), inset)
                    hit, loc, _n, _idx = ev.ray_cast((xi, yi, 80.0),
                                                     (0.0, 0.0, -1.0))
                if hit:
                    mesh_h[i, j] = loc.z
        valid = ~np.isnan(mesh_h)
        if valid.all():
            heights = mesh_h
        elif valid.any():
            heights = np.where(valid, mesh_h, A)
        common.log("高度图来源：地形网格 raycast（命中 %d/%d）"
                   % (int(valid.sum()), valid.size))
    else:
        common.log("高度图来源：解析高度函数")

    # 引擎布局：H[z_idx, x_idx]，行沿引擎 Z 递增
    H = np.ascontiguousarray(heights.T.astype("<f4"))
    # 表面类型：与高度使用同一套自变量
    SURF = terrain.surface_type(bx, by, height=heights, slope=slope)
    SURF = np.ascontiguousarray(SURF.T.astype(np.uint8))

    h_path = os.path.join(out_dir, "terrain_height.bin")
    s_path = os.path.join(out_dir, "terrain_surface.bin")
    H.tofile(h_path)
    SURF.tofile(s_path)

    meta = {
        "min": [-size * 0.5, -size * 0.5],
        "max": [size * 0.5, size * 0.5],
        "resolution": res,
        "dtype": "float32",
        "endian": "little",
        "layout": "row-major",
        "indexFormula": "index = row * resolution + col",
        "axes": {
            "col": "engine X (-30 -> +30)",
            "row": "engine Z (-30 -> +30)",
            "value": "height in meters = engine Y",
        },
        "rowOrder": "ascending-engine-z",
        "source": "terrain mesh raycast" if terrain_ob is not None else "analytic height field",
        "note": "引擎坐标系：engine_x = blender_x, engine_y = blender_z(高度), engine_z = -blender_y",
    }
    with open(os.path.join(out_dir, "terrain_height.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    common.log("地形物理数据（引擎轴序）：height %s / surface %s (%dx%d)"
               % (common.human_size(os.path.getsize(h_path)),
                  common.human_size(os.path.getsize(s_path)), res, res))
    return h_path, s_path


def write_materials_json(out_dir):
    """写出 materials.json（契约 §3）。"""
    entries = []
    for spec in style.SPECS:
        entry = style.material_json_entry(spec)
        entries.append(entry)
    path = os.path.join(out_dir, "materials.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"materials": entries}, f, ensure_ascii=False, indent=2)
    common.log("materials.json：%d 个材质" % len(entries))
    return path


def write_instances_json(out_dir, instance_groups):
    """写出 instances.json（契约 §4）。

    instance_groups: { mesh_name: {"material": str, "instances": [ {...} ]} }
    实例位置由 Blender 坐标转换为引擎坐标：
        engine_x = blender_x, engine_y = blender_z(高度), engine_z = -blender_y
    """
    meshes = {}
    for name, group in instance_groups.items():
        converted = []
        for inst in group["instances"]:
            bx, by, bz = inst["p"]
            ex, ey, ez = common.blender_to_engine(bx, by, bz)
            converted.append({
                "p": [round(ex, 4), round(ey, 4), round(ez, 4)],
                "ry": inst["ry"],
                "s": inst["s"],
                "tint": inst["tint"],
                "phase": inst["phase"],
                "wind": inst["wind"],
            })
        meshes[name] = {
            "file": "textures/../meshes/%s.glb" % name,
            "material": group["material"],
            "instances": converted,
        }
    path = os.path.join(out_dir, "instances.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"meshes": meshes}, f, ensure_ascii=False, indent=1)
    total = sum(len(g["instances"]) for g in instance_groups.values())
    common.log("instances.json：%d 个 mesh / %d 个实例（引擎坐标）" % (len(meshes), total))
    return path


def write_level_json(out_dir, level):
    """写出 assets/scene/level.json —— 关卡布局的权威数据（引擎坐标）。

    depot      : 卡车出发点（起点仓库旁路面上的停靠点）
    targets    : 4 个配送点（对应木屋/门廊旁的指示牌位置）
    start      : 车辆起始位姿（yaw 满足 forward = (sin(yaw), 0, cos(yaw))）
    colliders  : 实际放置的树与石（不含实例原型）
    """
    layout = level.get("layout", {})
    depot_x, depot_z = common.blender_xy_to_engine_xz(
        layout["depot"][0], layout["depot"][1])
    targets = []
    for i, (mx, my) in enumerate(layout["markers"]):
        ex, ez = common.blender_xy_to_engine_xz(mx, my)
        targets.append({
            "x": round(ex, 4),
            "z": round(ez, 4),
            "name": layout["target_names"][i],
            "index": i,
        })
    sx, sy = layout["start"][0], layout["start"][1]
    start_x, start_z = common.blender_xy_to_engine_xz(sx, sy)
    colliders = []
    for c in layout["colliders"]:
        ex, ez = common.blender_xy_to_engine_xz(c["x"], c["y"])
        colliders.append({
            "x": round(ex, 4),
            "z": round(ez, 4),
            "r": round(float(c["r"]), 4),
            "kind": c["kind"],
        })
    data = {
        "depot": {"x": round(depot_x, 4), "z": round(depot_z, 4),
                  "name": layout.get("depot_name", "苔谷集散点")},
        "targets": targets,
        "start": {"x": round(start_x, 4), "z": round(start_z, 4),
                  "yaw": round(float(layout["start_yaw"]), 5)},
        "colliders": colliders,
        "coordinateSystem": "engine Y-up: engine_x = blender_x, engine_y = blender_z, engine_z = -blender_y",
    }
    path = os.path.join(out_dir, "level.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    common.log("level.json：%d 个配送点 / %d 个碰撞体（引擎坐标）"
               % (len(targets), len(colliders)))
    return path


# ------------------------------------------------------------------ 导出后自检

def self_check_import(gltf_path):
    """重新导入导出的 level.gltf，校验结构（节点层级 / 材质 / 轮子锚点 / UV）。"""
    import bpy
    common.log("=== 导出自检：重新导入 %s ===" % os.path.basename(gltf_path))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imported, import_note = common.import_gltf_robust(gltf_path)
    if import_note:
        common.log("  [自检提示] %s" % import_note)
    if not imported:
        return False, {"problems": ["level.gltf 无法重新导入"], "tris": 0}
    scene = bpy.context.scene

    objs = list(scene.objects)
    names = {o.name for o in objs}
    gltf_materials = {m.name for m in bpy.data.materials}
    contract_mats = {s["name"] for s in style.SPECS}

    problems = []
    if "MossRouteScene" not in names:
        problems.append("缺少根节点 MossRouteScene")
    for group in ("Props", "Water", "Lights"):
        if group not in names:
            problems.append("缺少分组节点 %s" % group)
    if "Terrain" not in names:
        problems.append("缺少 Terrain 节点")
    for wheel in ("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"):
        if wheel not in names:
            problems.append("缺少轮子锚点 %s" % wheel)

    missing_mats = sorted(m for m in gltf_materials if m not in contract_mats)
    if missing_mats:
        problems.append("导出材质不在 materials.json 中：%s" % missing_mats)

    terrain_ob = next((o for o in objs if o.name == "Terrain"), None)
    tris = 0
    if terrain_ob is not None:
        tris = sum(max(0, len(p.vertices) - 2) for p in terrain_ob.data.polygons)
        if not terrain_ob.data.uv_layers:
            problems.append("Terrain 缺少 UV 层")
        else:
            names_uv = [u.name for u in terrain_ob.data.uv_layers]
            if len(names_uv) < 2:
                problems.append("Terrain 缺少第二套 UV（光照贴图）")
        if not terrain_ob.data.color_attributes:
            problems.append("Terrain 缺少顶点色 COLOR_0")
    else:
        problems.append("未找到 Terrain 网格")

    # 校验 glTF 原始 JSON 中的扩展白名单
    with open(gltf_path, "r", encoding="utf-8") as f:
        gj = json.load(f)
    used = set(gj.get("extensionsUsed", []))
    allowed_ext = {"KHR_materials_unlit", "KHR_texture_transform"}
    extra = used - allowed_ext
    if extra:
        problems.append("出现白名单外的扩展：%s" % sorted(extra))
    if gj.get("asset", {}).get("version") != "2.0":
        problems.append("asset.version 不是 2.0")

    # 顶点色自检：COLOR_0 不能是全零（否则运行时 albedo 被乘成黑色）
    accessors = gj.get("accessors", [])
    zero_color = []
    for mesh in gj.get("meshes", []):
        for prim in mesh.get("primitives", []):
            ci = prim.get("attributes", {}).get("COLOR_0")
            if ci is None:
                zero_color.append("%s:无 COLOR_0" % mesh.get("name"))
                continue
            acc = accessors[ci]
            mn = acc.get("min")
            mx = acc.get("max")
            if mx is not None and all(float(v) <= 0.0001 for v in mx):
                zero_color.append("%s:COLOR_0 全零" % mesh.get("name"))
    if zero_color:
        problems.append("顶点色异常：%s" % sorted(set(zero_color))[:6])
    # 导入后的实际顶点色抽样复核
    import numpy as _np
    sampled = []
    for o in objs:
        if o.type != "MESH" or not o.data.color_attributes:
            continue
        attr = o.data.color_attributes.active_color
        if attr is None:
            continue
        vals = _np.empty(len(attr.data) * 4, dtype=_np.float32)
        attr.data.foreach_get("color", vals)
        sampled.append(float(_np.abs(vals).max()))
    if sampled and max(sampled) < 0.01:
        problems.append("导入后所有网格顶点色均为 0")

    tris_all = 0
    for o in objs:
        if o.type == "MESH":
            tris_all += sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)

    if problems:
        for p in problems:
            common.log("  [自检失败] %s" % p)
        return False, {"problems": problems, "tris": tris_all}
    common.log("  [自检通过] 节点 %d / 材质 %d / 三角面 %d"
               % (len(objs), len(gltf_materials), tris_all))
    return True, {"problems": [], "tris": tris_all,
                  "terrain_tris": tris, "objects": len(objs)}
