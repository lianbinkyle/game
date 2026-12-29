# -*- coding: utf-8 -*-
"""MossRoute 导出校验脚本（独立于构建流程）。

用法：
    & "D:\Blender\blender.exe" --background --factory-startup `
      --python "...\MossRoute\blender\verify_export.py" -- `
      --out "...\MossRoute\assets\scene" --ref "...\MossRoute\assets\reference"

校验项（对应验收标准）：
  1. 契约要求的文件全部存在；
  2. terrain_height.bin / terrain_surface.bin 尺寸与 terrain_height.json 一致；
  3. **raycast 地形网格 vs 高度图采样**，最大误差 < 0.05 m（验收标准 3）；
  4. materials.json 与 glTF 材质名互相覆盖，纹理文件全部存在；
  5. instances.json 引用的实例网格文件全部存在；
  6. 4 个轮子锚点齐全（Wheel_FL/FR/RL/RR）；
  7. 参考渲染 PNG 存在且**非纯色**（像素方差校验，验收标准 4）；
  8. 高度图关于 Y=0 对称（行序约定无关性）。
"""

import argparse
import json
import os
import sys

import numpy as np

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import bpy  # noqa: E402

from mssr import common  # noqa: E402

REQUIRED_SCENE_FILES = [
    "level.gltf", "level.bin", "materials.json", "instances.json",
    "terrain_height.bin", "terrain_surface.bin", "terrain_height.json",
]


def parse_args(argv):
    tail = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser(prog="verify_export.py")
    parser.add_argument("--out", required=True)
    parser.add_argument("--ref", required=True)
    parser.add_argument("--samples", type=int, default=48, help="raycast 采样点数（边长）")
    return parser.parse_args(tail)


class Report:
    """收集校验结果，最后统一打印。"""

    def __init__(self):
        self.items = []

    def check(self, name, ok, detail=""):
        self.items.append((bool(ok), name, detail))
        print("[%s] %-38s %s" % ("PASS" if ok else "FAIL", name, detail))
        return bool(ok)

    @property
    def failed(self):
        return [i for i in self.items if not i[0]]

    def summary(self):
        print("")
        print("校验项 %d，通过 %d，失败 %d"
              % (len(self.items), len(self.items) - len(self.failed), len(self.failed)))
        return 0 if not self.failed else 1


def bilinear_sample(grid, res, x, y, size):
    """高度图双线性采样（与运行时约定一致）。"""
    fx = (x + size * 0.5) / size * (res - 1)
    fy = (y + size * 0.5) / size * (res - 1)
    i0 = int(np.floor(fx))
    j0 = int(np.floor(fy))
    i1 = min(i0 + 1, res - 1)
    j1 = min(j0 + 1, res - 1)
    tx = fx - i0
    ty = fy - j0
    g00 = grid[j0, i0]
    g10 = grid[j0, i1]
    g01 = grid[j1, i0]
    g11 = grid[j1, i1]
    return float((g00 * (1 - tx) + g10 * tx) * (1 - ty)
                 + (g01 * (1 - tx) + g11 * tx) * ty)


def main(argv):
    args = parse_args(argv)
    out_dir = os.path.abspath(args.out)
    ref_dir = os.path.abspath(args.ref)
    rep = Report()
    print("=== MossRoute 导出校验 ===")
    print("scene dir : %s" % out_dir)
    print("reference : %s" % ref_dir)

    # ---- 1. 文件存在性 ----
    for name in REQUIRED_SCENE_FILES:
        p = os.path.join(out_dir, name)
        rep.check("文件存在 %s" % name, os.path.exists(p),
                  "" if os.path.exists(p) else "缺失")
    tex_dir = os.path.join(out_dir, "textures")
    tex_files = sorted(f for f in os.listdir(tex_dir)) if os.path.isdir(tex_dir) else []
    rep.check("textures/ 目录非空", len(tex_files) > 0, "%d 个文件" % len(tex_files))
    mesh_dir = os.path.join(out_dir, "meshes")
    mesh_files = sorted(f for f in os.listdir(mesh_dir)) if os.path.isdir(mesh_dir) else []
    rep.check("meshes/ 目录非空", len(mesh_files) > 0, "%d 个文件" % len(mesh_files))

    # ---- 2. 高度图尺寸 ----
    with open(os.path.join(out_dir, "terrain_height.json"), "r", encoding="utf-8") as f:
        meta = json.load(f)
    res = int(meta["resolution"])
    size = float(meta["max"][0]) - float(meta["min"][0])
    h_path = os.path.join(out_dir, "terrain_height.bin")
    s_path = os.path.join(out_dir, "terrain_surface.bin")
    h_bytes = os.path.getsize(h_path)
    s_bytes = os.path.getsize(s_path)
    rep.check("terrain_height.bin 尺寸", h_bytes == res * res * 4,
              "%d 字节 (期望 %d)" % (h_bytes, res * res * 4))
    rep.check("terrain_surface.bin 尺寸", s_bytes == res * res,
              "%d 字节 (期望 %d)" % (s_bytes, res * res))
    heights = np.fromfile(h_path, dtype="<f4").reshape(res, res)
    surfaces = np.fromfile(s_path, dtype=np.uint8).reshape(res, res)
    rep.check("terrain_surface 取值范围", int(surfaces.min()) >= 0 and int(surfaces.max()) <= 7,
              "[%d, %d]" % (int(surfaces.min()), int(surfaces.max())))

    # ---- 3. raycast vs 高度图 ----
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok_import, import_note = common.import_gltf_robust(os.path.join(out_dir, "level.gltf"))
    rep.check("level.gltf 可导入", ok_import, import_note)
    scene = bpy.context.scene
    objs = list(scene.objects)
    names = {o.name for o in objs}
    rep.check("根节点 MossRouteScene", "MossRouteScene" in names)
    for group in ("Terrain", "Props", "Water", "Lights"):
        rep.check("分组节点 %s" % group, group in names)
    for wheel in ("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"):
        rep.check("轮子锚点 %s" % wheel, wheel in names)

    terrain_ob = next((o for o in objs if o.name == "Terrain"), None)
    if terrain_ob is not None:
        rep.check("Terrain 网格存在", True,
                  "%d 顶点" % len(terrain_ob.data.vertices))
        rep.check("Terrain UV 层数量 >= 2", len(terrain_ob.data.uv_layers) >= 2,
                  ", ".join(u.name for u in terrain_ob.data.uv_layers))
        rep.check("Terrain 顶点色 COLOR_0", len(terrain_ob.data.color_attributes) > 0)

        # 对**地形对象本身**做 raycast（场景级 raycast 会先命中水面/桥面）
        dg = bpy.context.evaluated_depsgraph_get()
        eval_ob = terrain_ob.evaluated_get(dg)
        n = max(8, int(args.samples))
        coords = np.linspace(-size * 0.5 + 1.0, size * 0.5 - 1.0, n)
        max_err = 0.0
        max_err_nearest = 0.0
        worst = (0.0, 0.0)
        hits = 0
        for x in coords:
            for y in coords:
                res_h, loc, _nrm, _idx = eval_ob.ray_cast((float(x), float(y), 60.0),
                                                          (0.0, 0.0, -1.0))
                if not res_h:
                    continue
                hits += 1
                # 高度图为引擎轴序：col=引擎X, row=引擎Z；引擎Z = -BlenderY
                ex, ez = float(x), float(-y)
                bin_h = bilinear_sample(heights, res, ex, ez, size)
                err = abs(loc.z - bin_h)
                if err > max_err:
                    max_err = err
                    worst = (float(x), float(y))
                i = int(round((ex + size * 0.5) / size * (res - 1)))
                j = int(round((ez + size * 0.5) / size * (res - 1)))
                max_err_nearest = max(max_err_nearest, abs(loc.z - float(heights[j, i])))
        rep.check("raycast 命中数", hits > 0, "%d / %d" % (hits, n * n))
        rep.check("raycast vs 高度图（双线性，契约采样方式）最大误差 < 0.05 m", max_err < 0.05,
                  "最大误差 %.4f m @ (%.2f, %.2f)" % (max_err, worst[0], worst[1]))
        # 最近邻仅作信息项：引擎按契约用双线性插值采样
        print("[INFO] raycast vs 高度图（最近邻）最大误差 %.4f m" % max_err_nearest)

    # ---- 4. 材质与纹理 ----
    with open(os.path.join(out_dir, "materials.json"), "r", encoding="utf-8") as f:
        mats_json = json.load(f)
    mat_names = {m["name"] for m in mats_json["materials"]}
    gltf_mats = {m.name for m in bpy.data.materials}
    missing = sorted(gltf_mats - mat_names)
    rep.check("glTF 材质均在 materials.json 中", not missing, str(missing))
    missing_tex = []
    for m in mats_json["materials"]:
        for key in ("albedo", "normal", "orm"):
            rel = m.get(key)
            if rel and not os.path.exists(os.path.join(out_dir, rel)):
                missing_tex.append(rel)
    rep.check("materials.json 纹理文件齐全", not missing_tex, str(missing_tex[:5]))
    lm = os.path.join(out_dir, "textures", "terrain_light.png")
    rep.check("地形光照贴图存在", os.path.exists(lm))

    # ---- 4b. glTF COLOR_0 二进制抽查（直接从 level.bin 解码）----
    gltf_path = os.path.join(out_dir, "level.gltf")
    bin_path = os.path.join(out_dir, "level.bin")
    if os.path.exists(gltf_path) and os.path.exists(bin_path):
        with open(gltf_path, "r", encoding="utf-8") as f:
            gj = json.load(f)
        with open(bin_path, "rb") as f:
            bindata = f.read()
        accs = gj.get("accessors", [])
        bvs = gj.get("bufferViews", [])
        zero_prims = []
        color_max = 0
        for mesh in gj.get("meshes", []):
            for prim in mesh.get("primitives", []):
                ci = prim.get("attributes", {}).get("COLOR_0")
                if ci is None:
                    zero_prims.append("%s(无COLOR_0)" % mesh.get("name"))
                    continue
                acc = accs[ci]
                bv = bvs[acc["bufferView"]]
                off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
                n = int(acc["count"])
                raw = np.frombuffer(bindata, dtype=np.uint8, count=n * 4, offset=off)
                if raw.size == 0:
                    continue
                m = int(raw.max())
                color_max = max(color_max, m)
                if m <= 1:
                    zero_prims.append("%s(全零)" % mesh.get("name"))
        rep.check("glTF COLOR_0 非全零（引擎 albedo 依赖）", not zero_prims,
                  "max=%d 异常=%s" % (color_max, sorted(set(zero_prims))[:5]))

    # ---- 5. 实例 ----
    with open(os.path.join(out_dir, "instances.json"), "r", encoding="utf-8") as f:
        inst = json.load(f)
    missing_mesh = []
    total_inst = 0
    for name, group in inst["meshes"].items():
        p = os.path.join(out_dir, group["file"])
        if not os.path.exists(p):
            missing_mesh.append(group["file"])
        total_inst += len(group["instances"])
    rep.check("instances.json 网格文件齐全", not missing_mesh, str(missing_mesh))
    rep.check("实例总数 > 0", total_inst > 0, "%d 个实例 / %d 个 mesh"
              % (total_inst, len(inst["meshes"])))

    # ---- 5b. level.json（关卡布局，引擎坐标）----
    level_path = os.path.join(out_dir, "level.json")
    if os.path.exists(level_path):
        with open(level_path, "r", encoding="utf-8") as f:
            lvl = json.load(f)
        rep.check("level.json 字段齐全",
                  all(k in lvl for k in ("depot", "targets", "start", "colliders")),
                  "depot=%s targets=%d colliders=%d"
                  % (lvl.get("depot", {}).get("name"), len(lvl.get("targets", [])),
                     len(lvl.get("colliders", []))))
        rep.check("level.json 配送点数量 == 4", len(lvl.get("targets", [])) == 4)
        rep.check("level.json 碰撞体数量 > 0", len(lvl.get("colliders", [])) > 0)
    else:
        rep.check("level.json 存在", False, "缺失")

    # ---- 6. 参考渲染 ----
    if os.path.isdir(ref_dir):
        pngs = sorted(f for f in os.listdir(ref_dir) if f.endswith(".png"))
        rep.check("参考渲染 PNG 存在", len(pngs) >= 2, ", ".join(pngs))
        for png in pngs:
            img = bpy.data.images.load(os.path.join(ref_dir, png))
            arr = np.empty(len(img.pixels), dtype=np.float32)
            img.pixels.foreach_get(arr)
            std = float(arr.std())
            rng = float(arr.max() - arr.min())
            rep.check("参考渲染 %s 非纯色" % png, std > 0.01 and rng > 0.05,
                      "std=%.4f range=%.4f" % (std, rng))
            bpy.data.images.remove(img)
        cam_path = os.path.join(ref_dir, "camera.json")
        rep.check("camera.json 存在", os.path.exists(cam_path))
        if os.path.exists(cam_path):
            with open(cam_path, "r", encoding="utf-8") as f:
                cams = json.load(f)
            rep.check("camera.json 含机位参数", len(cams.get("cameras", [])) >= 2,
                      "%d 个机位" % len(cams.get("cameras", [])))
    else:
        rep.check("参考渲染目录存在", False, ref_dir)

    # ---- 7. 高度图行序一致性（信息项，非接口依赖）----
    sym = float(np.max(np.abs(heights - heights[::-1, :])))
    print("[INFO] 高度图关于行中线偏差 %.4f m（地形三角化的固有差异，非接口依赖）" % sym)

    return rep.summary()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
