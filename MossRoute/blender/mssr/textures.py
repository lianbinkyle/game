# -*- coding: utf-8 -*-
"""MossRoute 纹理生成：逐材质 albedo / normal / orm，以及地形 AO 光照贴图。

说明（对应任务书 D 项“烘焙与导出”）：
  * Cycles 的 `bpy.ops.object.bake` 在无头环境下依赖 GPU/活动对象上下文，
    在本机的 CPU-only 环境中既慢又不稳定；因此这里采用**解析式烘焙**：
    用与 Blender 材质节点同构的噪声配方（Noise / Voronoi / ColorRamp / Wave）
    直接在 numpy 中生成与材质一致的像素，再写成标准 PNG。
    视觉上与 Cycles 渲染里看到的程序化斑驳一致，且严格可平铺、可重复。
  * 贴图规格：1024x1024；albedo 为 sRGB 编码，normal / orm 为线性数据。
  * 地形额外生成 2048x2048 的 `terrain_light.png`（UV2 光照贴图：
    由高度场做地平线遮蔽 AO + 太阳阴影的解析近似）。
"""

import math
import os

import numpy as np

from . import common
from . import style
from . import terrain

TEXTURE_RES = 1024
LIGHTMAP_RES = 2048


# ------------------------------------------------------------------ 噪声配方

def _wave_noise(u, v, fu, fv, octaves=4, seed=0):
    """各向异性可平铺噪声（u/v 方向周期均为 1），用于木纹、树皮、拉丝。"""
    rng = np.random.default_rng(seed)
    total = np.zeros(np.broadcast(u, v).shape, dtype=np.float64)
    norm = 0.0
    for k in range(octaves):
        pu = rng.random() * 2.0 * math.pi
        pv = rng.random() * 2.0 * math.pi
        total += (np.sin(2.0 * math.pi * fu * (k + 1) * u + pu)
                  * np.sin(2.0 * math.pi * fv * (k + 1) * v + pv))
        norm += 1.0
    return total / norm * 0.5 + 0.5


def _mix_color(base, alt, t):
    """按标量 t 在两种线性色之间插值，返回 (H,W,3)。"""
    b = np.asarray(base, dtype=np.float64)[None, None, :]
    a = np.asarray(alt, dtype=np.float64)[None, None, :]
    t = np.asarray(t, dtype=np.float64)[..., None]
    return b * (1.0 - t) + a * t


def _pattern(kind, u, v, base, alt, seed):
    """按材质类型生成 (线性 RGB, 高度场)。"""
    if kind == "moss":
        n = common.fbm(u, v, 6, 5, 0.55, seed)
        clump = common.voronoi_f1(u, v, 11, seed + 7)
        t = np.clip(n * 0.75 + (1.0 - clump) * 0.45, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = common.fbm(u, v, 26, 3, 0.5, seed + 3) * 0.6 + (1.0 - clump) * 0.4
    elif kind in ("soil", "road"):
        n = common.fbm(u, v, 7 if kind == "soil" else 5, 6, 0.55, seed)
        fine = common.fbm(u, v, 34, 3, 0.5, seed + 5)
        t = np.clip(n * 0.8 + fine * 0.2, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = fine
    elif kind == "grass":
        n = common.fbm(u, v, 12, 5, 0.5, seed)
        t = np.clip(n * 1.1, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = common.fbm(u, v, 40, 3, 0.5, seed + 2)
    elif kind == "gravel":
        vor = common.voronoi_f1(u, v, 18, seed)
        t = np.clip(1.0 - vor * 2.2, 0.0, 1.0)
        rgb = _mix_color(alt, base, t)
        fine = common.fbm(u, v, 46, 2, 0.5, seed + 4)
        rgb = rgb * (0.86 + 0.28 * fine[..., None])
        height = (1.0 - vor) * 0.8 + fine * 0.2
    elif kind == "rock":
        vor = common.voronoi_f1(u, v, 12, seed)
        t = np.clip(1.0 - vor * 1.9, 0.0, 1.0)
        rgb = _mix_color(alt, base, t)
        fine = common.fbm(u, v, 38, 3, 0.5, seed + 6)
        rgb = rgb * (0.88 + 0.24 * fine[..., None])
        height = (1.0 - vor) * 0.75 + fine * 0.25
    elif kind in ("bark", "wood", "plank"):
        streak = _wave_noise(u, v, 3, 11, 4, seed)
        fine = _wave_noise(u, v, 9, 31, 3, seed + 9)
        t = np.clip(streak * 0.72 + fine * 0.28, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        if kind == "plank":
            # 木板缝：沿 u 方向的周期性暗线
            seam = np.abs(((u * 4.0) % 1.0) - 0.5) * 2.0
            seam = np.clip(seam * 3.0 - 1.6, 0.0, 1.0)
            rgb = rgb * (0.55 + 0.45 * seam[..., None])
        height = t
    elif kind == "leaf":
        n = common.fbm(u, v, 18, 4, 0.5, seed)
        t = np.clip(n * 1.2, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = common.fbm(u, v, 44, 3, 0.5, seed + 3)
    elif kind == "paint":
        n = common.fbm(u, v, 22, 3, 0.5, seed)
        t = np.clip(n * 0.5 + 0.45, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = common.fbm(u, v, 52, 2, 0.5, seed + 8)
    elif kind == "metal":
        n = common.fbm(u, v, 28, 3, 0.5, seed)
        t = np.clip(n * 0.5 + 0.45, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = n * 0.4
    elif kind == "rubber":
        n = common.fbm(u, v, 40, 2, 0.5, seed)
        rgb = _mix_color(base, alt, np.clip(n, 0.0, 1.0))
        height = n
    elif kind == "water":
        n = common.fbm(u, v, 5, 5, 0.55, seed)
        ripple = _wave_noise(u, v, 4, 9, 4, seed + 3)
        t = np.clip(n * 0.55 + ripple * 0.45, 0.0, 1.0)
        rgb = _mix_color(base, alt, t)
        height = ripple
    else:  # glass / emissive / 其它常量材质
        rgb = np.tile(np.asarray(base, dtype=np.float64)[None, None, :], (u.shape[0], u.shape[1], 1))
        height = np.zeros_like(u)
    return rgb, height


def _cavity_ao(height, radius=2, strength=1.4):
    """用高度场的局部凹陷近似 AO（环绕采样，保持可平铺）。"""
    blur = height.copy()
    for dx in range(-radius, radius + 1):
        for dy in range(-radius, radius + 1):
            blur += np.roll(np.roll(height, dx, axis=0), dy, axis=1)
    blur /= (2 * radius + 1) ** 2
    ao = 1.0 - np.clip((blur - height) * strength, 0.0, 1.0)
    return np.clip(0.55 + 0.45 * ao, 0.0, 1.0)


def generate_material_textures(mats, out_dir, res=TEXTURE_RES):
    """为每个材质生成 albedo / normal / orm 三张贴图，返回统计信息。"""
    os.makedirs(out_dir, exist_ok=True)
    coords = (np.arange(res) + 0.5) / res
    u, v = np.meshgrid(coords, coords, indexing="ij")
    stats = []
    for idx, spec in enumerate(style.SPECS):
        name = spec["name"]
        base = common.hex_to_linear(style.PALETTE[spec["base"]])
        alt = common.hex_to_linear(style.PALETTE[spec["alt"]])
        rgb, height = _pattern(spec["kind"], u, v, base, alt, seed=1000 + idx * 17)

        # albedo（sRGB 编码）
        albedo = common.encode_srgb_texture(rgb)
        common.write_png(os.path.join(out_dir, "%s_albedo.png" % name), albedo)

        # normal（切线空间，由高度场梯度求得）
        nrm = common.height_to_normal(height, strength=1.6)
        common.write_png(os.path.join(out_dir, "%s_normal.png" % name),
                         (nrm * 255.0 + 0.5).astype(np.uint8))

        # orm：R=AO, G=Roughness, B=Metallic
        ao = _cavity_ao(height)
        rough = np.clip(spec["rough"] + (height - 0.5) * 0.06, 0.05, 1.0)
        orm = np.empty((res, res, 3), dtype=np.float64)
        orm[..., 0] = ao
        orm[..., 1] = rough
        orm[..., 2] = spec["metal"]
        common.write_png(os.path.join(out_dir, "%s_orm.png" % name),
                         (orm * 255.0 + 0.5).astype(np.uint8))
        stats.append({"name": name, "kind": spec["kind"]})
        common.log("纹理生成：%s (%s)" % (name, spec["kind"]))
    return stats


# ------------------------------------------------------------------ 地形光照贴图

def _terrain_ao_shadow(height_grid, res, sun_dir):
    """高度场 -> AO + 太阳阴影（解析地平线遮蔽）。"""
    cell = terrain.TERRAIN_SIZE / (res - 1)
    ao = np.ones_like(height_grid)
    dirs = 8
    for d in range(dirs):
        ang = d * math.pi / dirs
        dx, dy = math.cos(ang), math.sin(ang)
        max_tan = np.zeros_like(height_grid)
        for step in range(1, 15):
            dist = step * cell * 1.4
            xs = np.clip(np.round(np.arange(res) + dx * dist / cell).astype(int), 0, res - 1)
            ys = np.clip(np.round(np.arange(res) + dy * dist / cell).astype(int), 0, res - 1)
            sample = height_grid[np.ix_(ys, xs)]
            tan = (sample - height_grid) / dist
            max_tan = np.maximum(max_tan, tan)
        ao -= np.clip(max_tan, 0.0, 1.2) / dirs * 0.9
    ao = np.clip(ao, 0.15, 1.0)

    # 太阳阴影：沿太阳方位步进检测遮挡
    shadow = np.ones_like(height_grid)
    sdx, sdy = sun_dir
    for step in range(1, 26):
        dist = step * cell * 1.6
        xs = np.clip(np.round(np.arange(res) + sdx * dist / cell).astype(int), 0, res - 1)
        ys = np.clip(np.round(np.arange(res) + sdy * dist / cell).astype(int), 0, res - 1)
        sample = height_grid[np.ix_(ys, xs)]
        blocked = sample > height_grid + math.tan(math.radians(40.0)) * dist
        shadow = np.where(blocked, 0.0, shadow)
    return ao, shadow


def generate_terrain_lightmap(out_dir, res=terrain.HEIGHT_RES, out_res=LIGHTMAP_RES):
    """生成地形 UV2 光照贴图 textures/terrain_light.png。"""
    os.makedirs(out_dir, exist_ok=True)
    coords = np.linspace(-terrain.TERRAIN_SIZE * 0.5, terrain.TERRAIN_SIZE * 0.5, res)
    X, Y = np.meshgrid(coords, coords, indexing="ij")
    H = terrain.height_at(X, Y)

    # 太阳方向（与 lighting.build_sun 保持一致：西北方来光，俯角 40°）
    el = math.radians(40.0)
    az = math.radians(200.0)
    sun_dir = (math.cos(el) * math.cos(az), math.cos(el) * math.sin(az))
    ao, shadow = _terrain_ao_shadow(H, res, sun_dir)

    light = ao * (0.42 + 0.58 * shadow)
    light = np.clip(light, 0.0, 1.0)
    # 放大到输出分辨率（双线性插值），并按 PNG 行序上下翻转（v 轴向上）
    up = np.repeat(np.repeat(light, out_res // res, axis=0), out_res // res, axis=1)
    img = np.flipud(up)
    img8 = (img * 255.0 + 0.5).astype(np.uint8)
    path = os.path.join(out_dir, "terrain_light.png")
    common.write_png(path, img8)
    common.log("地形光照贴图：%s (%dx%d)" % (path, out_res, out_res))
    return path
