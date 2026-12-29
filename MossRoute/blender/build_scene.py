# -*- coding: utf-8 -*-
"""MossRoute Blender 构建入口（无头模式）。

用法（Windows PowerShell）：
    & "D:\Blender\blender.exe" --background --factory-startup `
      --python "...\MossRoute\blender\build_scene.py" -- `
      --out "...\MossRoute\assets\scene" --ref "...\MossRoute\assets\reference"

参数：
    --out DIR       运行时资源输出目录（assets/scene）
    --ref DIR       参考渲染输出目录（assets/reference）
    --skip-render   跳过 Cycles 参考渲染
    --samples N     覆盖参考渲染采样数
    --quick         快速迭代模式（低分辨率/低采样/低面数）
    --seed N        随机种子（默认 20241228）
"""

import argparse
import json
import math
import os
import sys
import time

# 让脚本可以直接从 blender/ 目录以脚本方式运行（支持包内相对导入）
_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import bpy  # noqa: E402

from mssr import common  # noqa: E402
from mssr import export as export_mod  # noqa: E402
from mssr import reference_render  # noqa: E402
from mssr import scene_build  # noqa: E402
from mssr import style  # noqa: E402
from mssr import terrain  # noqa: E402
from mssr import textures as textures_mod  # noqa: E402


def parse_args(argv):
    """解析 Blender 在 "--" 之后传递的命令行参数。"""
    tail = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser(prog="build_scene.py", description="MossRoute Blender 资产生成")
    parser.add_argument("--out", required=True, help="运行时资源输出目录")
    parser.add_argument("--ref", required=True, help="参考渲染输出目录")
    parser.add_argument("--skip-render", action="store_true", help="跳过 Cycles 参考渲染")
    parser.add_argument("--samples", type=int, default=0, help="覆盖参考渲染采样数")
    parser.add_argument("--quick", action="store_true", help="快速迭代模式")
    parser.add_argument("--seed", type=int, default=20241228, help="随机种子")
    return parser.parse_args(tail)


def check_height_symmetry():
    """验证高度场关于 Y=0 严格对称（保证物理高度图行序无关）。"""
    import numpy as np
    coords = np.linspace(-12.0, 12.0, 33)
    X, Y = np.meshgrid(coords, coords, indexing="ij")
    a = terrain.height_at(X, Y)
    b = terrain.height_at(X, -Y)
    err = float(np.max(np.abs(a - b)))
    common.log("高度场 Y 对称性校验：最大偏差 %.3e m" % err)
    return err


def main(argv):
    args = parse_args(argv)
    out_dir = os.path.abspath(args.out)
    ref_dir = os.path.abspath(args.ref)
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(ref_dir, exist_ok=True)

    t_start = time.time()
    common.log("=== MossRoute 资产构建开始（quick=%s, seed=%d）==="
               % (args.quick, args.seed))

    # 1) 干净场景
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"

    # 2) 材质库
    mats = style.build_library()

    # 3) 高度场对称性自检
    sym_err = check_height_symmetry()
    if sym_err > 1e-6:
        common.log("  [警告] 高度场对称性偏差超过 1e-6 m，请检查地形函数")

    # 4) 关卡组装
    level = scene_build.build_level(mats, seed=args.seed, quick=args.quick,
                                     vegetation_scale=0.35 if args.quick else 1.0)

    # 5) 纹理
    t_tex = time.time()
    tex_res = 256 if args.quick else textures_mod.TEXTURE_RES
    textures_mod.generate_material_textures(mats, os.path.join(out_dir, "textures"), res=tex_res)
    textures_mod.generate_terrain_lightmap(os.path.join(out_dir, "textures"),
                                            out_res=512 if args.quick else textures_mod.LIGHTMAP_RES)
    tex_seconds = time.time() - t_tex
    common.log("纹理生成耗时 %.1fs" % tex_seconds)

    # 6) 物理数据与契约 JSON
    export_mod.write_terrain_bins(out_dir, terrain_ob=level["terrain"])
    export_mod.write_materials_json(out_dir)
    export_mod.write_instances_json(out_dir, level["instances"])
    export_mod.write_level_json(out_dir, level)

    # 7) 实例网格（meshes/*.glb）—— 导出后原型对象会被删除
    export_mod.export_instance_meshes(out_dir, level["prototypes"])

    # 8) 主场景 level.gltf / level.bin
    gltf_path = os.path.join(out_dir, "level.gltf")
    export_mod.gltf_export(gltf_path, use_selection=False, export_format="GLTF_SEPARATE")
    common.log("主场景导出：%s" % gltf_path)

    # 9) 参考渲染
    render_results = []
    truck = level["truck"]
    cameras = reference_render.setup_cameras(
        truck_position=(truck.location.x, truck.location.y, truck.location.z),
        truck_heading=truck.rotation_euler.z, quick=args.quick)
    if args.samples > 0:
        for cam in cameras:
            cam["samples"] = args.samples
            cam["object"].data.lens = cam["focalLength"]
    if not args.skip_render:
        render_results = reference_render.render_cameras(cameras, ref_dir, quick=args.quick)
    reference_render.write_camera_json(cameras, ref_dir, render_results)

    # 10) 导出后自检（重新导入 level.gltf）
    ok, check_info = export_mod.self_check_import(gltf_path)

    # 11) 统计输出
    total_seconds = time.time() - t_start
    stats = level["stats"]
    tex_dir = os.path.join(out_dir, "textures")
    tex_files = [f for f in os.listdir(tex_dir) if f.endswith(".png")]
    tex_bytes = sum(os.path.getsize(os.path.join(tex_dir, f)) for f in tex_files)
    mesh_dir = os.path.join(out_dir, "meshes")
    mesh_files = [f for f in os.listdir(mesh_dir) if f.endswith(".glb")] if os.path.isdir(mesh_dir) else []
    mesh_bytes = sum(os.path.getsize(os.path.join(mesh_dir, f)) for f in mesh_files)
    scene_tris = (stats["terrain_tris"] + stats["water_tris"] + stats["truck_tris"]
                  + stats["prop_tris"] + stats["foliage_tris"])

    report = {
        "quick": bool(args.quick),
        "triangles": {
            "terrain": stats["terrain_tris"],
            "water": stats["water_tris"],
            "truck": stats["truck_tris"],
            "props": stats["prop_tris"],
            "foliage": stats["foliage_tris"],
            "scene_total": scene_tris,
            "instance_prototypes": stats["prototype_tris"],
        },
        "instances": stats["instances"],
        "textures": {"count": len(tex_files), "bytes": tex_bytes},
        "instance_meshes": {"count": len(mesh_files), "bytes": mesh_bytes},
        "scene_dir_bytes": common.directory_size(out_dir),
        "reference_dir_bytes": common.directory_size(ref_dir),
        "timings": {
            "textures_seconds": round(tex_seconds, 2),
            "render_seconds": round(sum(r["seconds"] for r in render_results), 2),
            "total_seconds": round(total_seconds, 2),
        },
        "renders": render_results,
        "self_check": {"passed": bool(ok), "info": check_info},
        "height_symmetry_error": sym_err,
    }
    with open(os.path.join(out_dir, "build_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print("")
    print("================ MossRoute 构建统计 ================")
    print("地形三角面        : %d" % stats["terrain_tris"])
    print("水面三角面        : %d" % stats["water_tris"])
    print("车辆三角面        : %d" % stats["truck_tris"])
    print("道具三角面        : %d" % stats["prop_tris"])
    print("植物三角面        : %d" % stats["foliage_tris"])
    print("场景总三角面      : %d (+实例原型 %d)"
          % (scene_tris, stats["prototype_tris"]))
    print("实例总数          : %d" % stats["instances"])
    print("纹理数量/占用     : %d 张 / %s" % (len(tex_files), common.human_size(tex_bytes)))
    print("实例网格/占用     : %d 个 / %s" % (len(mesh_files), common.human_size(mesh_bytes)))
    print("assets/scene 占用 : %s" % common.human_size(report["scene_dir_bytes"]))
    print("assets/reference  : %s" % common.human_size(report["reference_dir_bytes"]))
    print("参考渲染耗时      : %.1fs" % report["timings"]["render_seconds"])
    print("总耗时            : %.1fs" % total_seconds)
    print("导出自检          : %s" % ("通过" if ok else "失败"))
    print("====================================================")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
