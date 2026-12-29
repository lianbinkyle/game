# -*- coding: utf-8 -*-
"""MossRoute 参考渲染：Cycles CPU 机位设置与出图。

两个机位（同时写入 assets/reference/camera.json，供运行时调试模式复用）：
  * follow  —— 游戏第三人称跟随视角：车后上方约 6 m、俯角 18°，
               能同时看到运输车与前方道路；
  * diorama —— 微缩全景俯视：能看清整条环形路线与穿过的溪流。

CPU 渲染预算（Intel 4 核 / 8 线程）：
  * follow  : 1280x720，64 采样 + OpenImageDenoise
  * diorama :  960x540，48 采样 + OpenImageDenoise
"""

import json
import math
import os
import time

import bpy
from mathutils import Vector

from . import common
from . import lighting


def _camera(name, position, target, focal, resolution, samples, near=0.05, far=600.0):
    """创建相机对象并返回描述字典。"""
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = focal
    cam_data.sensor_width = 36.0
    cam_data.clip_start = near
    cam_data.clip_end = far
    ob = bpy.data.objects.new(name, cam_data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = Vector(position)
    direction = (Vector(target) - Vector(position)).normalized()
    ob.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    # 水平视场角（弧度 + 度）
    fov = 2.0 * math.atan(cam_data.sensor_width / (2.0 * focal))
    return {
        "object": ob,
        "data": cam_data,
        "name": name,
        "position": [round(float(v), 5) for v in position],
        "target": [round(float(v), 5) for v in target],
        "forward": [round(float(v), 5) for v in direction],
        "up": [round(float(v), 5) for v in ob.rotation_euler.to_matrix() @ Vector((0, 0, 1))],
        "fov": round(float(fov), 5),
        "fovDegrees": round(math.degrees(fov), 3),
        "focalLength": float(focal),
        "sensorWidth": float(cam_data.sensor_width),
        "near": float(near),
        "far": float(far),
        "resolution": [int(resolution[0]), int(resolution[1])],
        "samples": int(samples),
    }


def setup_cameras(truck_position, truck_heading, quick=False):
    """按车辆位置/朝向建立两个参考机位。"""
    px, py, pz = truck_position
    # 车辆局部 -Y 为车头方向；heading 为绕 +Z 的角度
    fwd = Vector((math.sin(truck_heading), -math.cos(truck_heading), 0.0)).normalized()

    # --- 第三人称跟随机位：车后上方约 8 m、俯角 24°（能同时看到车与前路）---
    dist = 8.0
    pitch = math.radians(24.0)
    horiz = dist * math.cos(pitch)
    height = dist * math.sin(pitch)
    cam_pos = Vector((px, py, pz)) - fwd * horiz + Vector((0.0, 0.0, height))
    look_dir = (fwd * math.cos(pitch) + Vector((0.0, 0.0, -math.sin(pitch)))).normalized()
    follow_target = cam_pos + look_dir * 18.0
    follow = _camera("Cam_Follow", cam_pos, follow_target,
                     focal=32.0,
                     resolution=(640, 360) if quick else (1280, 720),
                     samples=8 if quick else 64)

    # --- 微缩全景俯视机位 ---
    center = Vector((-4.0, 0.0, 1.4))
    aerial_pitch = math.radians(47.0)
    aerial_dist = 42.0
    cam_pos2 = center + Vector((0.42, -0.36, 0.0)).normalized() * (
        aerial_dist * math.cos(aerial_pitch)) + Vector((0.0, 0.0, aerial_dist * math.sin(aerial_pitch)))
    diorama = _camera("Cam_Diorama", cam_pos2, center,
                      focal=30.0,
                      resolution=(480, 270) if quick else (960, 540),
                      samples=8 if quick else 48)
    return [follow, diorama]


def render_cameras(cameras, out_dir, quick=False):
    """逐机位渲染 PNG，返回统计（耗时/路径）。"""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    results = []
    for cam in cameras:
        scene.camera = cam["object"]
        scene.render.resolution_x = cam["resolution"][0]
        scene.render.resolution_y = cam["resolution"][1]
        scene.cycles.samples = cam["samples"]
        path = os.path.join(out_dir, "ref_%s.png" % cam["name"].replace("Cam_", ""))
        scene.render.filepath = path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        size = os.path.getsize(path) if os.path.exists(path) else 0
        common.log("参考渲染：%s %dx%d %d采样 用时 %.1fs（%s）"
                   % (os.path.basename(path), cam["resolution"][0], cam["resolution"][1],
                      cam["samples"], dt, common.human_size(size)))
        results.append({"name": cam["name"], "path": path, "seconds": round(dt, 2),
                        "bytes": size, "resolution": cam["resolution"],
                        "samples": cam["samples"]})
    return results


def write_camera_json(cameras, out_dir, render_results=None):
    """写出 assets/reference/camera.json（机位参数供运行时调试模式复用）。"""
    entries = []
    for cam in cameras:
        entry = {k: v for k, v in cam.items() if k not in ("object", "data")}
        entry["file"] = "ref_%s.png" % cam["name"].replace("Cam_", "")
        if render_results:
            for r in render_results:
                if r["name"] == cam["name"]:
                    entry["renderSeconds"] = r["seconds"]
        entries.append(entry)
    data = {
        "cameras": entries,
        "default": entries[0]["name"] if entries else None,
        "engine": "Blender Cycles (CPU)",
        "note": "坐标系与 level.gltf 一致（glTF Y-up），引擎按需在根节点做 Y-up→Z-up 旋转",
    }
    path = os.path.join(out_dir, "camera.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    common.log("机位参数写出：%s" % path)
    return path
