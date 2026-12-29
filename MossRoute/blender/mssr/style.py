# -*- coding: utf-8 -*-
"""MossRoute 统一美术风格：调色板 + 材质库 / Unified palette & material library.

风格基调（“桌上微缩模型”，低饱和暖色自然系）：
  * 苔藓绿 #4E6B3A / #6E8C4E，深苔绿车顶 #35452B；
  * 石灰岩灰白 #C9C2B4，暖树皮褐 #6B4A32 / #8A6242，湿土深棕 #4A3728；
  * 锈红车漆 #9C4A32，溪水青灰 #3F5A60 / #6E8A90。

约束（与任务书一致）：
  * 主体材质 roughness 0.65~0.95，metallic 0（车漆允许 0.1），杜绝塑料高光；
  * 水面与玻璃为功能性例外（需要菲涅尔/反射），已在 SPEC 中注明；
  * 苔藓与叶片使用少量次表面（Subsurface Weight）模拟透光；
  * 所有纹理均为 Blender 程序化噪声（Noise / Voronoi / ColorRamp / Wave），
    不依赖任何外部图片；
  * 微观色差由顶点色（COLOR_0）提供，见各生成器。
"""

from . import common

# ------------------------------------------------------------------ 调色板

PALETTE = {
    "moss_dark": "#4E6B3A",
    "moss_light": "#6E8C4E",
    "moss_deep": "#35452B",
    "lime_stone": "#C9C2B4",
    "lime_light": "#D9D3C6",
    "lime_shade": "#A79F90",
    "bark_dark": "#5A4030",
    "bark_light": "#8A6242",
    "soil_wet": "#4A3728",
    "soil_light": "#6B5340",
    "gravel": "#7D7365",
    "road": "#7A6B55",
    "leaf": "#54703C",
    "leaf_light": "#7B9455",
    "mushroom": "#A8613F",
    "cream": "#D8CDB4",
    "wood_plank": "#9A7448",
    "metal_dark": "#3A3A38",
    "truck_rust": "#9C4A32",
    "truck_roof": "#35452B",
    "water_deep": "#3F5A60",
    "water_light": "#6E8A90",
    "rubber": "#26262A",
}

# ------------------------------------------------------------------ 材质清单
# name        : 材质名（必须与 materials.json 中的 name 一致）
# kind        : 程序化纹理配方类型
# coord       : 'uv' 使用 UV0 坐标（地形），'obj' 使用物体坐标（道具）
# surface     : 契约 §3 物理表面枚举
# flags       : doubleSided / foliage / water / emissive

SPECS = [
    # ---- 地形材质组（多材质面片，物理表面由 terrain_surface.bin 决定）----
    # 地形材质额外引用 UV2 光照贴图 textures/terrain_light.png
    dict(name="moss_ground", base="moss_dark", alt="moss_light", kind="moss",
         rough=0.94, metal=0.0, sss=0.12, coord="uv", surface="moss", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="soil_ground", base="soil_wet", alt="soil_light", kind="soil",
         rough=0.93, metal=0.0, sss=0.04, coord="uv", surface="soil", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="gravel_ground", base="gravel", alt="soil_light", kind="gravel",
         rough=0.90, metal=0.0, sss=0.0, coord="uv", surface="gravel", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="grass_ground", base="moss_light", alt="leaf_light", kind="grass",
         rough=0.92, metal=0.0, sss=0.10, coord="uv", surface="grass", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="road_ground", base="road", alt="soil_light", kind="road",
         rough=0.95, metal=0.0, sss=0.0, coord="uv", surface="road", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="plank_ground", base="wood_plank", alt="bark_light", kind="plank",
         rough=0.88, metal=0.0, sss=0.0, coord="uv", surface="wood", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="stone_ground", base="lime_stone", alt="lime_shade", kind="rock",
         rough=0.92, metal=0.0, sss=0.0, coord="uv", surface="stone", lightmap=True,
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="water_surface", base="water_deep", alt="water_light", kind="water",
         rough=0.28, metal=0.0, sss=0.0, coord="obj", surface="water",
         flags={"doubleSided": False, "foliage": False, "water": True, "emissive": False}),

    # ---- 自然物件 ----
    dict(name="rock_stone", base="lime_stone", alt="lime_shade", kind="rock",
         rough=0.89, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="bark", base="bark_dark", alt="bark_light", kind="bark",
         rough=0.92, metal=0.0, sss=0.05, coord="obj", surface="wood",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="wood_plank", base="wood_plank", alt="bark_light", kind="wood",
         rough=0.86, metal=0.0, sss=0.03, coord="obj", surface="wood",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="foliage", base="moss_light", alt="leaf_light", kind="leaf",
         rough=0.88, metal=0.0, sss=0.16, coord="obj", surface="grass",
         flags={"doubleSided": True, "foliage": True, "water": False, "emissive": False}),
    dict(name="foliage_moss", base="moss_dark", alt="moss_light", kind="moss",
         rough=0.93, metal=0.0, sss=0.10, coord="obj", surface="moss",
         flags={"doubleSided": False, "foliage": True, "water": False, "emissive": False}),
    dict(name="foliage_leaf", base="leaf", alt="leaf_light", kind="leaf",
         rough=0.86, metal=0.0, sss=0.18, coord="obj", surface="grass",
         flags={"doubleSided": True, "foliage": True, "water": False, "emissive": False}),
    dict(name="mushroom_cap", base="mushroom", alt="cream", kind="leaf",
         rough=0.80, metal=0.0, sss=0.14, coord="obj", surface="grass",
         flags={"doubleSided": False, "foliage": True, "water": False, "emissive": False}),
    dict(name="mushroom_stem", base="cream", alt="soil_light", kind="leaf",
         rough=0.88, metal=0.0, sss=0.12, coord="obj", surface="grass",
         flags={"doubleSided": False, "foliage": True, "water": False, "emissive": False}),

    # ---- 载具 ----
    dict(name="truck_paint", base="truck_rust", alt="truck_rust", kind="paint",
         rough=0.66, metal=0.1, sss=0.0, coord="obj", surface="road",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="truck_roof", base="truck_roof", alt="moss_deep", kind="paint",
         rough=0.80, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="truck_trim", base="metal_dark", alt="metal_dark", kind="metal",
         rough=0.72, metal=0.1, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="truck_glass", base="water_deep", alt="water_deep", kind="glass",
         rough=0.22, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="tire", base="rubber", alt="rubber", kind="rubber",
         rough=0.90, metal=0.0, sss=0.0, coord="obj", surface="road",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),

    # ---- 道具 ----
    dict(name="marker_paint", base="cream", alt="truck_rust", kind="paint",
         rough=0.70, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="cream_marker", base="cream", alt="cream", kind="paint",
         rough=0.72, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": False}),
    dict(name="lamp_lens", base="cream", alt="cream", kind="emissive",
         rough=0.40, metal=0.0, sss=0.0, coord="obj", surface="stone",
         flags={"doubleSided": False, "foliage": False, "water": False, "emissive": True}),
]


def specs_by_name():
    """返回 name -> spec 的字典。"""
    return {s["name"]: s for s in SPECS}


def material_json_entry(spec):
    """生成 materials.json 中的单条材质记录（契约 §3 字段）。"""
    name = spec["name"]
    return {
        "name": name,
        "albedo": "textures/%s_albedo.png" % name,
        "normal": "textures/%s_normal.png" % name,
        "orm": "textures/%s_orm.png" % name,
        "lightmap": "textures/terrain_light.png" if spec.get("lightmap") else None,
        "uvScale": [1.0, 1.0],
        "normalStrength": spec.get("normalStrength", 1.0),
        "roughness": float(spec["rough"]),
        "metallic": float(spec["metal"]),
        "surface": spec["surface"],
        "flags": dict(spec["flags"]),
    }


# ------------------------------------------------------------------ 节点构建

def _nodes(mat):
    return mat.node_tree.nodes, mat.node_tree.links


def _coord_node(nt, kind, loc=(-1200, 0)):
    """建立纹理坐标节点：地形用 UV，道具用物体坐标。"""
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = loc
    if kind == "uv":
        return tc.outputs["UV"]
    return tc.outputs["Object"]


def _ramp(nt, pos, c0, c1, p0=0.25, p1=0.75):
    """建立 ColorRamp（两色渐变），返回节点。"""
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = pos
    e = ramp.color_ramp.elements
    e[0].position = p0
    e[0].color = (c0[0], c0[1], c0[2], 1.0)
    e[1].position = p1
    e[1].color = (c1[0], c1[1], c1[2], 1.0)
    return ramp


def _mix(nt, pos, blend="MIX", fac=1.0):
    """建立 MixRGB 节点。"""
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = blend
    mix.inputs[0].default_value = fac
    mix.location = pos
    return mix


def build_material(spec):
    """按 spec 生成一个 Blender 材质（程序化节点，不依赖外部图片）。"""
    import bpy

    mat = bpy.data.materials.new(spec["name"])
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.location = (400, 0)
    out = nt.nodes.get("Material Output")
    out.location = (700, 0)

    base = common.hex_to_linear(PALETTE[spec["base"]])
    alt = common.hex_to_linear(PALETTE[spec["alt"]])
    # 材质基础色：同时写进 socket 默认值，导出 glTF 时作为 baseColorFactor 兜底
    bsdf.inputs["Base Color"].default_value = (base[0], base[1], base[2], 1.0)
    bsdf.inputs["Roughness"].default_value = float(spec["rough"])
    bsdf.inputs["Metallic"].default_value = float(spec["metal"])
    if spec.get("sss", 0.0) > 0.0:
        bsdf.inputs["Subsurface Weight"].default_value = float(spec["sss"])
        bsdf.inputs["Subsurface Radius"].default_value = (0.09, 0.16, 0.07)
        bsdf.inputs["Subsurface Scale"].default_value = 0.08
    mat.diffuse_color = (base[0], base[1], base[2], 1.0)
    mat.roughness = float(spec["rough"])
    mat.metallic = float(spec["metal"])

    coord = _coord_node(nt, spec.get("coord", "obj"))
    kind = spec["kind"]
    color_out = None
    height_out = None

    def noise(scale, detail, loc, rough=0.5):
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.location = loc
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        nt.links.new(coord, n.inputs["Vector"])
        return n

    def voronoi(scale, loc, feature="F1"):
        v = nt.nodes.new("ShaderNodeTexVoronoi")
        v.location = loc
        v.feature = feature
        v.inputs["Scale"].default_value = scale
        nt.links.new(coord, v.inputs["Vector"])
        return v

    if kind == "moss":
        n = noise(6.5, 8.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.30, 0.72)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        vor = voronoi(11.0, (-950, -180))
        vramp = _ramp(nt, (-700, -180), base, alt, 0.15, 0.85)
        nt.links.new(vor.outputs["Distance"], vramp.inputs["Fac"])
        m = _mix(nt, (-420, 60), "MIX", 0.45)
        nt.links.new(ramp.outputs["Color"], m.inputs[1])
        nt.links.new(vramp.outputs["Color"], m.inputs[2])
        color_out = m.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind in ("soil", "road", "grass", "rubber"):
        n = noise(9.0 if kind != "road" else 5.5, 6.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.28, 0.74)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind == "gravel":
        vor = voronoi(16.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), alt, base, 0.05, 0.55)
        nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
        sp = noise(48.0, 2.0, (-950, -200))
        m = _mix(nt, (-450, 80), "MIX", 0.22)
        nt.links.new(ramp.outputs["Color"], m.inputs[1])
        nt.links.new(sp.outputs["Color"], m.inputs[2])
        color_out = m.outputs["Color"]
        height_out = vor.outputs["Distance"]
    elif kind == "rock":
        vor = voronoi(11.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), alt, base, 0.08, 0.62)
        nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
        fine = noise(42.0, 4.0, (-950, -220))
        m = _mix(nt, (-450, 80), "MIX", 0.25)
        nt.links.new(ramp.outputs["Color"], m.inputs[1])
        nt.links.new(fine.outputs["Fac"], m.inputs[2])
        color_out = m.outputs["Color"]
        height_out = vor.outputs["Distance"]
    elif kind in ("bark", "wood", "plank"):
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.location = (-1000, 200)
        mapping.inputs["Scale"].default_value = (1.0, 1.0, 7.0) if kind == "bark" else (1.0, 9.0, 1.0)
        nt.links.new(coord, mapping.inputs["Vector"])
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.location = (-800, 200)
        n.inputs["Scale"].default_value = 7.0
        n.inputs["Detail"].default_value = 8.0
        nt.links.new(mapping.outputs["Vector"], n.inputs["Vector"])
        ramp = _ramp(nt, (-560, 200), base, alt, 0.32, 0.70)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind == "leaf":
        n = noise(18.0, 6.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.30, 0.70)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind == "paint":
        n = noise(22.0, 3.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.42, 0.62)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind == "metal":
        n = noise(30.0, 3.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.45, 0.60)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
    elif kind == "glass":
        color_out = None
        height_out = None
    elif kind == "emissive":
        color_out = None
        height_out = None
        # 发光强度保持 1.0：glTF 导出器只在强度 != 1 时写 KHR_materials_emissive_strength，
        # 而契约 §2 的扩展白名单里没有该扩展。
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.86, 0.62, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    elif kind == "water":
        n = noise(4.5, 6.0, (-950, 200))
        ramp = _ramp(nt, (-700, 200), base, alt, 0.35, 0.68)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        color_out = ramp.outputs["Color"]
        height_out = n.outputs["Fac"]
        # 水面保持不透明 + 低粗糙度：运行时由引擎做菲涅尔/反射（契约 §2.1），
        # 且避免导出 KHR_materials_transmission / ior / specular 等白名单外扩展。
        bsdf.inputs["Transmission Weight"].default_value = 0.0
        bsdf.inputs["Specular IOR Level"].default_value = 0.5
    else:
        color_out = None
        height_out = None

    # 顶点色参与：轻微色相/明度变化（COLOR_0），乘法混合保持整体色相
    # （玻璃/发光件保持常量色，不参与顶点色）
    if color_out is not None:
        vc = nt.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        vc.location = (-420, -260)
        mix = _mix(nt, (-160, 60), "MULTIPLY", 1.0)
        nt.links.new(vc.outputs["Color"], mix.inputs[1])
        nt.links.new(color_out, mix.inputs[2])
        nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])

    if height_out is not None:
        bump = nt.nodes.new("ShaderNodeBump")
        bump.location = (120, -260)
        bump.inputs["Strength"].default_value = 0.28 if kind in ("moss", "gravel", "rock") else 0.16
        bump.inputs["Distance"].default_value = 0.05
        nt.links.new(height_out, bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # 叶片/草：双面渲染（不启用 sheen，避免导出白名单外的 KHR_materials_sheen）
    if spec["flags"].get("foliage") or spec["flags"].get("doubleSided"):
        mat.use_backface_culling = False
        if bsdf.inputs.get("Sheen Weight"):
            bsdf.inputs["Sheen Weight"].default_value = 0.0

    return mat


def build_library():
    """构建全部材质，返回 name -> material 字典。"""
    mats = {}
    for spec in SPECS:
        mats[spec["name"]] = build_material(spec)
    common.log("材质库构建完成：%d 个材质" % len(mats))
    return mats
