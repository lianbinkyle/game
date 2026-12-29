# -*- coding: utf-8 -*-
"""MossRoute / mssr —— Blender 侧资产生成库。

模块划分：
    common.py         公共工具（日志、颜色、可平铺噪声、PNG 编码、网格辅助）
    style.py          全场景统一调色板与材质库
    terrain.py        解析高度场 + 连续地形网格 + 物理掩膜
    vehicle.py        原创运输车（车身 + 4 轮锚点）
    flora.py          草簇 / 苔藓 / 灌木 / 蘑菇 / 圆头树 / 树桩
    rocks.py          三种尺寸的石块
    props.py          木桥 / 木箱 / 邮筒 / 指示牌 / 栅栏 / 路灯 / 水井 等道具
    water.py          溪流水面
    lighting.py       太阳光 + 天空光 + 柔和补光（同时用于 Cycles 参考渲染）
    scene_build.py    关卡组装（闭合环形路线、仓库、四个配送目标点）
    textures.py       逐材质纹理生成（albedo / normal / orm）与地形光照贴图
    export.py         GLTF_SEPARATE 导出、JSON 契约文件、物理高度/表面二进制
    reference_render.py  Cycles CPU 参考渲染与机位导出
"""

__all__ = [
    "common", "style", "terrain", "vehicle", "flora", "rocks", "props",
    "water", "lighting", "scene_build", "textures", "export", "reference_render",
]
