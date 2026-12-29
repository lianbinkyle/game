# -*- coding: utf-8 -*-
"""MossRoute 溪流水面：沿中心线的带状网格 + 静态波形。

节点命名遵循契约 §2.1 的 `Water_*` 约定（引擎据此启用菲涅尔/反射/波动着色）。
水面高度严格等于 terrain.stream_water_level(x)，与河床、地形掩膜一致。
"""

import numpy as np

from . import common
from . import geom
from . import terrain


def build_water(mats, collection, segments=190, across=9):
    """构建溪流水面网格。"""
    half = terrain.TERRAIN_SIZE * 0.5
    xs = np.linspace(-half, half, segments + 1)
    verts = []
    uvs = []
    colors = []
    for x in xs:
        w = terrain.stream_width(float(x)) * 1.06
        wl = float(terrain.stream_water_level(x))
        for j in range(across):
            t = j / (across - 1.0)
            y = -w + 2.0 * w * t
            # 静态波形：两组不同频率/方向的行波
            wave = (0.020 * np.sin(2.9 * x + 2.1 * y)
                    + 0.013 * np.sin(6.1 * x - 3.4 * y)
                    + 0.007 * np.sin(11.3 * x + 5.9 * y))
            # 靠岸处略微抬起，模拟水面与岸线的接触
            edge = abs(2.0 * t - 1.0)
            z = wl + wave + 0.012 * (1.0 - edge ** 2)
            verts.append([float(x), float(y), float(z)])
            uvs.append([float(x) / 2.5, float(y) / 2.5])
            colors.append([1.0, 1.0, 1.0, 1.0])
    verts = np.asarray(verts)
    uvs = np.asarray(uvs)
    colors = np.asarray(colors)

    faces = []
    for i in range(segments):
        for j in range(across - 1):
            a = i * across + j
            b = a + 1
            c = (i + 1) * across + j
            d = c + 1
            faces.append((a, c, d, b))

    ob = geom.mesh_from_arrays("Water_Stream", verts, faces, uvs, colors,
                               mats["water_surface"], smooth=True, collection=collection)
    common.log("水面网格：%d 顶点 / %d 三角面" % (len(verts), len(faces) * 2))
    return ob
