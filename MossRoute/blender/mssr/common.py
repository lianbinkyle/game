# -*- coding: utf-8 -*-
"""MossRoute Blender 公共工具层 / Shared helpers.

包含四类能力：
1. 日志与计时（无头模式下 stdout 需要及时 flush，便于 CI 抓取进度）；
2. 颜色转换（sRGB 十六进制 <-> 线性 RGB），用于材质、顶点色与纹理编码；
3. 可平铺的程序化噪声（value noise / fBm / Voronoi），只依赖 Blender 自带的 numpy；
4. 网格与 PNG 辅助（网格创建、顶点色、UV、三角面统计、自写 PNG 编码器）。
"""

import math
import os
import struct
import sys
import time
import zlib

import numpy as np

_T0 = time.time()


def log(msg):
    """统一日志输出，带相对耗时，方便无头构建时定位耗时阶段。"""
    print("[MossRoute %7.1fs] %s" % (time.time() - _T0, msg))
    sys.stdout.flush()


# ---------------------------------------------------------------- 颜色工具

def srgb_to_linear(c):
    """单通道 sRGB -> 线性（gamma 2.2 精确曲线）。"""
    c = float(c)
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c):
    """单通道 线性 -> sRGB。"""
    c = max(0.0, min(1.0, float(c)))
    if c <= 0.0031308:
        return c * 12.92
    return 1.055 * (c ** (1.0 / 2.4)) - 0.055


def hex_to_linear(h):
    """'#RRGGBB' -> 线性 RGB 三元组（供 Blender 材质 / 顶点色使用）。"""
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b))


def hex_to_srgb8(h):
    """'#RRGGBB' -> sRGB 0..255 三元组（供 PNG 字节写入使用）。"""
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def linear_rgb_to_srgb8(rgb):
    """线性 RGB -> sRGB 0..255 三元组。"""
    return tuple(int(round(linear_to_srgb(c) * 255.0)) for c in rgb[:3])


# ---------------------------------------------------------------- 数值工具

def smoothstep(edge0, edge1, x):
    """经典 smoothstep；edge0/edge1 可为标量或数组，edge0==edge1 时退化为阶跃。"""
    e0 = np.asarray(edge0, dtype=np.float64)
    e1 = np.asarray(edge1, dtype=np.float64)
    x = np.asarray(x, dtype=np.float64)
    span = e1 - e0
    safe = np.where(span == 0.0, 1.0, span)
    t = np.where(span == 0.0, (x >= e0).astype(np.float64), (x - e0) / safe)
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    """线性插值（支持标量与数组）。"""
    return a + (b - a) * t


# ---------------------------------------------------------------- 程序化噪声

def _hash01(ix, iz, seed):
    """整数格点散列 -> [0,1) 随机值（可平铺噪声的基础）。"""
    x = (ix.astype(np.int64) * np.int64(1619)
         + iz.astype(np.int64) * np.int64(31337)
         + np.int64(seed) * np.int64(6971)) & np.int64(0x7FFFFFFF)
    x = ((x ^ (x >> 13)) * np.int64(60493)) & np.int64(0x7FFFFFFF)
    x = x ^ (x >> 16)
    return (x & np.int64(0xFFFFFF)).astype(np.float64) / 16777216.0


def value_noise(u, v, freq, seed=0):
    """可平铺的二维值噪声。

    u/v 为以“平铺单元”为单位的坐标（通常 [0,1)），freq 必须为整数，
    格点索引按 freq 取模，因此纹理在 [0,1) 边界处严格无缝。
    """
    freq = int(freq)
    x = np.asarray(u, dtype=np.float64) * freq
    y = np.asarray(v, dtype=np.float64) * freq
    i = np.floor(x).astype(np.int64)
    j = np.floor(y).astype(np.int64)
    fx = x - i
    fy = y - j
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    i0 = i % freq
    i1 = (i + 1) % freq
    j0 = j % freq
    j1 = (j + 1) % freq
    n00 = _hash01(i0, j0, seed)
    n10 = _hash01(i1, j0, seed)
    n01 = _hash01(i0, j1, seed)
    n11 = _hash01(i1, j1, seed)
    return ((n00 * (1.0 - ux) + n10 * ux) * (1.0 - uy)
            + (n01 * (1.0 - ux) + n11 * ux) * uy)


def fbm(u, v, freq, octaves=4, gain=0.5, seed=0):
    """可平铺 fBm（频率每层翻倍，保证 freq*2^k 仍为整数）。"""
    total = np.zeros(np.broadcast(np.asarray(u), np.asarray(v)).shape, dtype=np.float64)
    amp = 1.0
    norm = 0.0
    f = int(freq)
    for o in range(octaves):
        total = total + amp * value_noise(u, v, f, seed + o * 37)
        norm += amp
        amp *= gain
        f *= 2
    return total / norm


def voronoi_f1(u, v, cells, seed=0, jitter=0.85):
    """可平铺的 Voronoi F1 距离场（岩石颗粒 / 苔藓结块纹理）。"""
    cells = int(cells)
    rng = np.random.default_rng(seed)
    px = rng.random((cells, cells))
    py = rng.random((cells, cells))
    u = np.asarray(u, dtype=np.float64)
    v = np.asarray(v, dtype=np.float64)
    fu = u * cells
    fv = v * cells
    iu = np.floor(fu).astype(np.int64)
    iv = np.floor(fv).astype(np.int64)
    best = np.full(fu.shape, 1e9, dtype=np.float64)
    for du in (-1, 0, 1):
        for dv in (-1, 0, 1):
            cu = (iu + du) % cells
            cv = (iv + dv) % cells
            off_u = (iu + du) - cu
            off_v = (iv + dv) - cv
            fx = (cu + 0.5 + (px[cu, cv] - 0.5) * jitter + off_u) / cells
            fy = (cv + 0.5 + (py[cu, cv] - 0.5) * jitter + off_v) / cells
            d = (fx - u) ** 2 + (fy - v) ** 2
            best = np.minimum(best, d)
    return np.sqrt(best)


def height_to_normal(height, strength=1.0):
    """高度场 -> 切线空间法线贴图（RGB，0..255）。

    梯度采用环绕采样（wrap），保证可平铺噪声生成的法线贴图同样无缝。
    """
    h = np.asarray(height, dtype=np.float64)
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(nx)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv
    ny *= inv
    nz *= inv
    out = np.empty(h.shape + (3,), dtype=np.float64)
    out[..., 0] = nx * 0.5 + 0.5
    out[..., 1] = ny * 0.5 + 0.5
    out[..., 2] = nz * 0.5 + 0.5
    return np.clip(out, 0.0, 1.0)


# ---------------------------------------------------------------- PNG 编码

def write_png(path, arr):
    """写 8bit PNG（灰度 / RGB / RGBA），不依赖外部图像库。

    arr: uint8 numpy 数组，形状 HxW、HxWx3 或 HxWx4。
    """
    arr = np.ascontiguousarray(np.asarray(arr, dtype=np.uint8))
    h, w = arr.shape[:2]
    if arr.ndim == 2:
        color_type, channels = 0, 1
    elif arr.shape[2] == 3:
        color_type, channels = 2, 3
    elif arr.shape[2] == 4:
        color_type, channels = 6, 4
    else:
        raise ValueError("write_png: 不支持的形状 %r" % (arr.shape,))

    flat = arr.reshape(h, w * channels)
    rows = np.empty((h, w * channels + 1), dtype=np.uint8)
    rows[:, 0] = 0  # filter type 0 (None)
    rows[:, 1:] = flat
    raw = rows.tobytes()

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, color_type, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 6))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)
    return len(png)


def encode_srgb_texture(linear_rgb):
    """线性 RGB 数组 -> sRGB 8bit 数组（albedo 贴图要求 sRGB 编码）。"""
    a = np.asarray(linear_rgb, dtype=np.float64)
    a = np.clip(a, 0.0, 1.0)
    return np.where(a <= 0.0031308, a * 12.92,
                    1.055 * np.power(a, 1.0 / 2.4) - 0.055) * 255.0 + 0.5


# ---------------------------------------------------------------- Blender 网格

def new_object(name, mesh, collection=None):
    """创建对象并挂到指定集合（默认场景根集合）。"""
    import bpy
    ob = bpy.data.objects.new(name, mesh)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def new_empty(name, location=(0, 0, 0), collection=None, parent=None):
    """创建空节点（车辆轮子锚点 / 场景分组用）。"""
    import bpy
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = "PLAIN_AXES"
    ob.empty_display_size = 0.25
    ob.location = location
    (collection or bpy.context.scene.collection).objects.link(ob)
    if parent is not None:
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return ob


def add_color_attribute(mesh, colors, name="Col"):
    """写入顶点色（点域 FLOAT_COLOR），运行时对应 glTF 的 COLOR_0。

    注意：glTF 导出器在 export_vertex_color="ACTIVE" 时**只导出 active color
    attribute**。新建的属性默认不一定是 active，导出会得到另一条全零属性，
    因此这里显式把新属性设为 active / render color。
    """
    if mesh.color_attributes.get(name) is not None:
        mesh.color_attributes.remove(mesh.color_attributes[name])
    attr = mesh.color_attributes.new(name=name, type="FLOAT_COLOR", domain="POINT")
    n = len(mesh.vertices)
    arr = np.asarray(colors, dtype=np.float32).reshape(-1, 4)
    if arr.shape[0] != n:
        raise ValueError("顶点色数量(%d)与顶点数(%d)不匹配" % (arr.shape[0], n))
    attr.data.foreach_set("color", arr.ravel())
    _activate_color(mesh, attr)
    mesh.update()
    return attr


def _activate_color(mesh, attr):
    """把指定颜色属性设为 active / render color（glTF 导出器依赖它）。"""
    try:
        mesh.color_attributes.active_color = attr
        mesh.color_attributes.render_color = attr
    except (AttributeError, TypeError):
        try:
            mesh.color_attributes.active_color_index = \
                mesh.color_attributes.find(attr.name)
            mesh.color_attributes.render_color_index = \
                mesh.color_attributes.find(attr.name)
        except (AttributeError, TypeError):
            pass
    return attr


def ensure_color_attribute(mesh, name="Col", value=(1.0, 1.0, 1.0, 1.0)):
    """确保网格带有指定顶点色层（缺失则填白），避免材质采样到黑。"""
    attr = mesh.color_attributes.get(name)
    if attr is None:
        attr = mesh.color_attributes.new(name=name, type="FLOAT_COLOR", domain="POINT")
        attr.data.foreach_set("color", np.tile(np.asarray(value, dtype=np.float32),
                                                 len(mesh.vertices)))
        _activate_color(mesh, attr)
        mesh.update()
    else:
        _activate_color(mesh, attr)
    return attr


def set_uv_layer(mesh, name, uv_per_loop):
    """写入 UV 层；uv_per_loop 长度须等于 loop 总数。"""
    uv = mesh.uv_layers.get(name) or mesh.uv_layers.new(name=name)
    vals = np.asarray(uv_per_loop, dtype=np.float32).reshape(-1, 2)
    if len(vals) != len(uv.data):
        raise ValueError("UV 数量(%d)与 loop 数(%d)不匹配" % (len(vals), len(uv.data)))
    uv.data.foreach_set("uv", vals.ravel())
    mesh.update()
    return uv


def grid_uvs(mesh, name="UVMap"):
    """按 loop 的顶点索引展开 UV（网格构建时并行计算 UV 数组）。"""
    uv = mesh.uv_layers.get(name) or mesh.uv_layers.new(name=name)
    return uv


def count_triangles(obj):
    """统计对象在修改器求值后的三角面数。"""
    import bpy
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    try:
        tris = 0
        for poly in me.polygons:
            tris += max(0, len(poly.vertices) - 2)
        return tris
    finally:
        ev.to_mesh_clear()


def count_scene_triangles(objects=None):
    """统计一组对象的三角面总数。"""
    import bpy
    if objects is None:
        objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    return sum(count_triangles(o) for o in objects)


def shade_smooth(mesh, smooth=True):
    """整体设置平滑/平面着色（4.x 兼容写法：逐 polygon 设置 use_smooth）。"""
    for poly in mesh.polygons:
        poly.use_smooth = smooth


def directory_size(path):
    """递归统计目录磁盘占用（字节）。"""
    total = 0
    for root, _dirs, files in os.walk(path):
        for f in files:
            fp = os.path.join(root, f)
            if os.path.isfile(fp):
                total += os.path.getsize(fp)
    return total


def human_size(n):
    """字节数 -> 可读字符串。"""
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024.0 or unit == "GB":
            return "%.1f %s" % (n, unit)
        n /= 1024.0
    return "%.1f GB" % n


# ---------------------------------------------------------------- 坐标换算

def blender_to_engine(x, y, z):
    """Blender(Z-up) -> 引擎(Y-up) 坐标换算。

    与实测探针一致：
        engine_x = blender_x
        engine_y = blender_z   （高度）
        engine_z = -blender_y
    """
    return (float(x), float(z), float(-y))


def blender_xy_to_engine_xz(x, y):
    """Blender 地面坐标 -> 引擎地面坐标 (X, Z)。"""
    return (float(x), float(-y))


def import_gltf_robust(gltf_path):
    """导入 glTF；若严格 schema 校验失败则用“清洗副本”重试。

    部分下游后处理工具会写出 `min/max: [null, null, null]` 这类非法 accessor 边界，
    Blender 导入器（以及严格校验器）会直接拒绝解析整个文件。这里把非法 min/max
    剔除后写到临时目录再导入，保证校验流程不被下游产物阻断。
    返回 (是否成功, 说明)。
    """
    import bpy
    import json as _json
    import shutil as _shutil
    import tempfile as _tempfile

    try:
        bpy.ops.import_scene.gltf(filepath=gltf_path)
        return True, ""
    except Exception as exc:
        first_error = str(exc)

    base = os.path.dirname(os.path.abspath(gltf_path))
    tmp = _tempfile.mkdtemp(prefix="mossroute_verify_")
    for fn in os.listdir(base):
        if fn.endswith(".gltf") or fn.endswith(".bin"):
            try:
                _shutil.copy(os.path.join(base, fn), os.path.join(tmp, fn))
            except OSError:
                pass
    name = os.path.basename(gltf_path)
    target = os.path.join(tmp, name)
    with open(target, "r", encoding="utf-8") as f:
        gj = _json.load(f)
    fixed = 0
    for acc in gj.get("accessors", []):
        for key in ("min", "max"):
            val = acc.get(key)
            if isinstance(val, list) and any(v is None for v in val):
                acc.pop(key, None)
                fixed += 1
    with open(target, "w", encoding="utf-8") as f:
        _json.dump(gj, f)
    bpy.ops.import_scene.gltf(filepath=target)
    return True, "首次导入失败(%s)，已剔除 %d 个非法 min/max 后导入" % (first_error[:60], fixed)
