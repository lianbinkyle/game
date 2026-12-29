# -*- coding: utf-8 -*-
"""MossRoute 石块：二十面体 + 噪声位移 + 平面着色，三种尺寸变体。

小石块用于实例化散布（instances.json），中/大石块作为可碰撞静态物件放入关卡。
"""

import numpy as np

from . import common
from . import geom

# 名称 -> (半径, 二十面体细分数, 位移强度)
VARIANTS = {
    "rock_small": (0.17, 2, 0.055),
    "rock_medium": (0.34, 2, 0.10),
    "rock_large": (0.66, 3, 0.17),
}


def build_rock(mats, collection, name="rock_small", seed=0, scale=1.0):
    """构建一块石头（噪声位移的不规则二十面体）。"""
    radius, subdiv, disp = VARIANTS[name]
    rng = np.random.default_rng(seed)
    ob = geom.add_ico(name, radius * scale, subdivisions=subdiv,
                      material=mats["rock_stone"], collection=collection)
    geom.jitter_vertices(ob, amount=disp * scale, seed=seed, freq=4.5 + rng.random() * 3.0)
    # 轻微压扁，接近真实卵石比例
    for v in ob.data.vertices:
        v.co.z *= 0.78
    ob.data.update()
    common.shade_smooth(ob.data, False)
    tint = np.array([rng.uniform(0.90, 1.08), rng.uniform(0.93, 1.05),
                     rng.uniform(0.90, 1.04)], dtype=np.float32)
    geom.set_vertex_tint(ob, tint)
    return ob
