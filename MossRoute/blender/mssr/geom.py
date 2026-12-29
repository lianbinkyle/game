# -*- coding: utf-8 -*-
"""MossRoute 几何辅助：基础体块、倒角、合并。

所有生成器共用这里的函数，保证：
  * 物体缩放写进网格数据（对象变换保持单位矩阵），导出 glTF 后无需额外缩放；
  * 倒角通过修改器实现，导出时 export_apply=True 会烘焙进网格；
  * 合并后的道具只保留一个材质槽组，便于契约里的“按名字取材质”。
"""

import math

import bpy
import numpy as np

from . import common


def move_to_collection(ob, collection):
    """把对象移动到指定集合（先从所有集合解绑）。"""
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    collection.objects.link(ob)
    return ob


def _apply_matrix(ob, location, rotation, scale):
    """把 location/rotation/scale 烘焙进网格数据，对象变换保持单位。"""
    from mathutils import Euler, Matrix
    mat = (Matrix.Translation(location)
           @ Euler(rotation, "XYZ").to_matrix().to_4x4()
           @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0)))
    ob.data.transform(mat)
    ob.location = (0.0, 0.0, 0.0)
    ob.rotation_euler = (0.0, 0.0, 0.0)
    ob.scale = (1.0, 1.0, 1.0)
    return ob


def add_bevel(ob, width=0.015, segments=2, angle=50.0):
    """添加倒角修改器（块面化微缩玩具感的关键）。"""
    mod = ob.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle)
    mod.harden_normals = False
    return mod


def add_box(name, size, location=(0, 0, 0), rotation=(0, 0, 0), material=None,
            bevel=0.015, segments=2, collection=None):
    """创建一个（可选倒角的）盒体。"""
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, rotation, size)
    if material is not None:
        ob.data.materials.append(material)
    if bevel and bevel > 0.0:
        add_bevel(ob, bevel, segments)
    common.ensure_color_attribute(ob.data)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def add_cylinder(name, radius, depth, location=(0, 0, 0), rotation=(0, 0, 0),
                 segments=12, material=None, bevel=0.008, cap=True, collection=None):
    """创建一个圆柱（可作轮子、树干、灯杆等）。"""
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth,
                                        vertices=segments, end_fill_type="NGON" if cap else "NOTHING")
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, rotation, (1, 1, 1))
    if material is not None:
        ob.data.materials.append(material)
    if bevel and bevel > 0.0:
        add_bevel(ob, bevel, 1)
    common.ensure_color_attribute(ob.data)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def add_cone(name, radius, depth, location=(0, 0, 0), rotation=(0, 0, 0),
             segments=10, material=None, radius2=None, collection=None):
    """创建一个圆锥（树冠、蘑菇帽、灯罩等）。"""
    r2 = radius if radius2 is None else radius2
    try:
        bpy.ops.mesh.primitive_cone_add(radius1=radius, radius2=r2, depth=depth,
                                        vertices=segments)
    except TypeError:
        bpy.ops.mesh.primitive_cone_add(radius=radius, depth=depth, vertices=segments)
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, rotation, (1, 1, 1))
    if material is not None:
        ob.data.materials.append(material)
    common.ensure_color_attribute(ob.data)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def add_sphere(name, radius, location=(0, 0, 0), segments=12, rings=8, scale=(1, 1, 1),
               material=None, smooth=True, collection=None):
    """创建一个 UV 球（树冠、蘑菇帽等）。"""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=segments, ring_count=rings)
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, (0, 0, 0), scale)
    if material is not None:
        ob.data.materials.append(material)
    common.ensure_color_attribute(ob.data)
    common.shade_smooth(ob.data, smooth)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def add_ico(name, radius, location=(0, 0, 0), subdivisions=2, material=None,
            collection=None):
    """创建一个二十面体（石块基底，之后做噪声位移 + 平面着色）。"""
    bpy.ops.mesh.primitive_ico_sphere_add(radius=radius, subdivisions=subdivisions)
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, (0, 0, 0), (1, 1, 1))
    if material is not None:
        ob.data.materials.append(material)
    common.ensure_color_attribute(ob.data)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def add_plane(name, size, location=(0, 0, 0), rotation=(0, 0, 0), material=None,
              collection=None):
    """创建一个平面（水面片段、招牌面等）。"""
    bpy.ops.mesh.primitive_plane_add(size=size)
    ob = bpy.context.active_object
    ob.name = name
    _apply_matrix(ob, location, rotation, (1, 1, 1))
    if material is not None:
        ob.data.materials.append(material)
    common.ensure_color_attribute(ob.data)
    if collection is not None:
        move_to_collection(ob, collection)
    return ob


def join(objects, name=None):
    """合并多个对象为单个网格对象（保持材质槽）。"""
    objects = [o for o in objects if o is not None]
    if not objects:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    if name:
        ob.name = name
        ob.data.name = name
    bpy.ops.object.select_all(action="DESELECT")
    return ob


def set_vertex_tint(ob, rgb=(1.0, 1.0, 1.0)):
    """整体设置顶点色（用于给单体道具一个统一乘色）。"""
    n = len(ob.data.vertices)
    arr = np.tile(np.array([rgb[0], rgb[1], rgb[2], 1.0], dtype=np.float32), (n, 1))
    common.add_color_attribute(ob.data, arr)
    return ob


def jitter_vertices(ob, amount=0.03, seed=0, freq=6.0):
    """对网格顶点做低频噪声位移（石块/苔藓球的不规则外形）。"""
    rng = np.random.default_rng(seed)
    co = np.empty(len(ob.data.vertices) * 3, dtype=np.float32)
    ob.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    # 三组不同相位的正弦叠加模拟低频噪声
    phases = rng.random((3, 3)) * 6.2831853
    for k in range(3):
        d = (np.cos(co[:, 0] * freq + phases[k, 0])
             * np.cos(co[:, 1] * freq * 1.13 + phases[k, 1])
             * np.cos(co[:, 2] * freq * 0.91 + phases[k, 2]))
        co += (d * (amount / 3.0))[:, None] * np.array([1.0, 1.0, 1.0])
    ob.data.vertices.foreach_set("co", co.ravel())
    ob.data.update()
    return ob


def mesh_from_arrays(name, verts, faces, uvs=None, colors=None, material=None,
                     smooth=False, collection=None, location=(0.0, 0.0, 0.0)):
    """用 numpy 数组直接构建网格（自建几何：草叶、树冠、水面等）。

    verts: (N,3)；faces: (M,3) 或 (M,4)；uvs: (N,2) 逐顶点；
    colors: (N,4) 逐顶点（写入 COLOR_0）。
    """
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(float(c) for c in v) for v in verts],
                     [], [tuple(int(i) for i in f) for f in faces])
    mesh.update()
    if material is not None:
        mesh.materials.append(material)
    if uvs is not None:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        loop_v = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get("vertex_index", loop_v)
        uv_layer.data.foreach_set("uv", np.asarray(uvs, dtype=np.float32)[loop_v].ravel())
    if colors is not None:
        common.add_color_attribute(mesh, np.asarray(colors, dtype=np.float32))
    else:
        common.ensure_color_attribute(mesh)
    common.shade_smooth(mesh, smooth)
    ob = common.new_object(name, mesh, collection=collection)
    ob.location = location
    return ob
