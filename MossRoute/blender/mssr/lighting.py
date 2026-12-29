# -*- coding: utf-8 -*-
"""MossRoute 灯光：太阳主光 + 天空冷色补光 + 柔和面光。

这一套灯光**同时**用于 Cycles 参考渲染，是整张图的光影基准：
  * 太阳：暖色、偏侧（西北方来光、俯角约 40°），能显出微缩模型的体积感；
  * 世界：冷色天空渐变（顶蓝底灰），作为环境补光并给背景；
  * 补光：顶部偏北的大型柔和面光，避免阴影死黑。
"""

import math

import bpy
from mathutils import Vector


def aim(obj, direction):
    """让物体的 -Z 轴指向 direction（太阳/相机的标准朝向方式）。"""
    d = Vector(direction).normalized()
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return obj


def build_sun(collection, energy=3.6, elevation_deg=40.0, azimuth_deg=200.0):
    """太阳主光（暖色、侧向）。azimuth_deg 为光源所在的方位角（0=东，逆时针为正）。"""
    data = bpy.data.lights.new("Sun_Key", type="SUN")
    data.energy = energy
    data.color = (1.0, 0.92, 0.80)
    data.angle = math.radians(4.5)      # 轻微柔化的阴影边缘
    ob = bpy.data.objects.new("Sun_Key", data)
    collection.objects.link(ob)
    el = math.radians(elevation_deg)
    az = math.radians(azimuth_deg)
    # 光源方向（从场景指向太阳）
    sun_dir = Vector((math.cos(el) * math.cos(az),
                      math.cos(el) * math.sin(az),
                      math.sin(el)))
    aim(ob, -sun_dir)                   # 灯光沿 -sun_dir 传播
    ob.location = sun_dir * 40.0
    return ob


def build_world(scene, strength=0.38):
    """天空世界光：顶部冷蓝、地平线暖灰的渐变。"""
    world = bpy.data.worlds.new("MossRoute_Sky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (400, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (200, 0)
    bg.inputs["Strength"].default_value = strength
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-40, 0)
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.30, 0.29, 0.27, 1.0)   # 地平线暖灰
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.30, 0.42, 0.58, 1.0)   # 天顶冷蓝
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-240, 0)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-440, 0)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return world


def build_fill(collection, energy=1400.0, size=20.0, location=(2.0, 6.0, 16.0)):
    """柔和补光：顶部偏北的大型面光。"""
    data = bpy.data.lights.new("Fill_Soft", type="AREA")
    data.energy = energy
    data.size = size
    data.color = (0.86, 0.91, 1.0)
    data.shape = "SQUARE"
    ob = bpy.data.objects.new("Fill_Soft", data)
    collection.objects.link(ob)
    ob.location = location
    aim(ob, (0.0, 0.0, -1.0))
    return ob


def build_lighting(scene, collection):
    """一次性构建完整灯光设置，返回对象列表。"""
    sun = build_sun(collection)
    world = build_world(scene)
    fill = build_fill(collection)
    common_log = "灯光：太阳 %.1fW / 天空 %.2f / 补光 %.0fW" % (
        sun.data.energy, world.node_tree.nodes["Background"].inputs["Strength"].default_value,
        fill.data.energy)
    print("[MossRoute] " + common_log)
    return {"sun": sun, "world": world, "fill": fill}


def configure_render(scene, samples=64, resolution=(1280, 720)):
    """Cycles CPU 渲染设置（无 GPU 的机器上必须显式指定 CPU）。"""
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.preview_samples = 16
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except TypeError:
        pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = 256
    scene.render.resolution_x = resolution[0]
    scene.render.resolution_y = resolution[1]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.threads_mode = "AUTO"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium Contrast"
    except (TypeError, AttributeError):
        pass
    scene.view_settings.exposure = 0.0
    return scene
