# -*- coding: utf-8 -*-
"""MossRoute 地形：解析高度场 + 连续网格 + 物理表面掩膜。

设计要点
--------
1. 场景范围 60m x 60m（[-30,30]^2），高精度网格 160x160 quad（51,200 三角面）。
2. 高度来自**同一个解析函数** `height_at(x, y)`：多倍频 fBm（余弦谐波实现，
   可精确重复求值）+ 域起伏 + 边缘抬升的“微缩底盘”碗形 + 溪流河谷切割
   + 环形土路的整平走廊。
3. 高度场关于 y=0 **严格对称**。这样 `terrain_height.bin` / `terrain_surface.bin`
   无论引擎按 (row=y) 还是 (row=-y) 索引，结果都一致，避免坐标约定歧义。
4. 溪流沿 y=0 自西向东流（世界 X 轴），环形土路绕过溪流西段，跨越两次：
   东侧为主木桥，西侧为小石桥/浅滩。
"""

import numpy as np

from . import common

# ------------------------------------------------------------------ 常量

TERRAIN_SIZE = 60.0            # 场景边长（米）
TERRAIN_SEGMENTS = 159        # 高精度版地形分段（160x160 顶点 / 50,562 三角面）
HEIGHT_RES = 256               # 物理高度图 / 表面图分辨率
HALF = TERRAIN_SIZE * 0.5

STREAM_Y = 0.0                 # 溪流中心线（世界 Y）
STREAM_BANK = 2.30             # 河岸过渡宽度（米）

ROAD_CENTER = (-8.0, 0.0)      # 环形土路中心
ROAD_RADIUS = 14.0             # 环路基准半径
ROAD_HALF = 1.65               # 路面半宽
ROAD_SHOULDER = 2.10           # 路肩过渡半宽（自路面边缘算起）
ROAD_STATIONS = 384            # 环路采样站数

SKIRT_BOTTOM = -2.6            # 微缩底盘厚度（地形侧壁下沿）

# 物理表面枚举（契约 §5.1）
SURF_MOSS, SURF_SOIL, SURF_GRAVEL, SURF_GRASS = 0, 1, 2, 3
SURF_WOOD, SURF_STONE, SURF_WATER, SURF_ROAD = 4, 5, 6, 7

SURFACE_NAMES = {
    SURF_MOSS: "moss", SURF_SOIL: "soil", SURF_GRAVEL: "gravel", SURF_GRASS: "grass",
    SURF_WOOD: "wood", SURF_STONE: "stone", SURF_WATER: "water", SURF_ROAD: "road",
}

# 表面类型 -> 地形材质名
SURFACE_MATERIAL = {
    SURF_MOSS: "moss_ground",
    SURF_SOIL: "soil_ground",
    SURF_GRAVEL: "gravel_ground",
    SURF_GRASS: "grass_ground",
    SURF_WOOD: "plank_ground",
    SURF_STONE: "stone_ground",
    SURF_WATER: "gravel_ground",   # 河床用砾石
    SURF_ROAD: "road_ground",
}


# ------------------------------------------------------------------ 谐波地形

def _make_hills():
    """生成确定性的谐波倍频表（固定种子，保证每次构建完全一致）。"""
    rng = np.random.default_rng(20241228)
    rows = []
    amp = 1.55
    for i in range(9):
        kx = 0.075 * (1.90 ** i) * (0.82 + 0.36 * rng.random())
        ky = 0.065 * (1.90 ** i) * (0.82 + 0.36 * rng.random())
        ph = rng.random() * 6.283185307179586
        rows.append((amp, kx, ky, ph))
        amp *= 0.56
    # 两条“岩脊”项，制造沟壑走向（|cos| 产生折线脊）
    rows.append((0.55, 0.151, 0.113, 1.05))
    rows.append((0.30, 0.337, 0.251, 4.02))
    return rows


_HILL_OCTAVES = _make_hills()

_MASK_OCTAVES = (
    # 低频：大块的苔藓/草地/土壤分布，避免逐面材质的碎锯齿感
    (0.62, 0.073, 0.061, 0.4),
    (0.34, 0.141, 0.117, 2.1),
    (0.15, 0.268, 0.223, 4.4),
)


def hills(x, y):
    """多倍频谐波丘陵高度（关于 y=0 偶对称）。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    h = np.zeros(np.broadcast(X, Y).shape, dtype=np.float64)
    for amp, kx, ky, ph in _HILL_OCTAVES:
        h += amp * np.cos(kx * X + ph) * np.cos(ky * Y)
    # 两条岩脊：|cos| 折线，只依赖 x 的部分保持 y 偶对称
    h += 0.55 * (1.0 - np.abs(np.cos(0.151 * X + 1.05))) * np.cos(0.113 * Y)
    h += 0.30 * (1.0 - np.abs(np.cos(0.337 * X + 4.02))) * np.cos(0.251 * Y)
    return h


def bowl(x, y):
    """边缘抬升：让地形像一块被切出来的微缩模型底盘。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    r = np.maximum(np.abs(X), np.abs(Y)) / HALF
    return 1.45 * common.smoothstep(0.58, 1.0, r)


def base_height(x, y):
    """未受溪流/道路影响的基础地形高度。"""
    return hills(x, y) + bowl(x, y) + 0.010 * np.asarray(x, dtype=np.float64)


def mask_noise(x, y):
    """地表覆盖分布噪声（偶对称），用于苔藓/草地/土壤的斑块。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    n = np.zeros(np.broadcast(X, Y).shape, dtype=np.float64)
    for amp, kx, ky, ph in _MASK_OCTAVES:
        n += amp * np.cos(kx * X + ph) * np.cos(ky * Y)
    return n


# ------------------------------------------------------------------ 溪流

def stream_width(x):
    """溪流半宽（米）：西段开阔、中段收窄、东段小水潭。"""
    X = np.asarray(x, dtype=np.float64)
    return (1.25
            + 0.95 * np.exp(-((X + 5.0) / 9.0) ** 2)
            + 0.55 * np.exp(-((X - 17.0) / 6.5) ** 2))


def stream_water_level(x):
    """溪流水面高度：自西向东缓缓降低。"""
    X = np.asarray(x, dtype=np.float64)
    return 2.35 - (X + 30.0) * 0.028


def stream_depth(x):
    """河床水深（米）。"""
    X = np.asarray(x, dtype=np.float64)
    return 0.50 + 0.50 * np.exp(-((X + 3.0) / 13.0) ** 2)


def stream_bed(x):
    """河床高度。"""
    return stream_water_level(x) - stream_depth(x)


# ------------------------------------------------------------------ 环形道路

def road_radius(theta):
    """环路半径调制（只用 cos 项 -> 关于 y=0 对称）。"""
    t = np.asarray(theta, dtype=np.float64)
    return ROAD_RADIUS * (1.0 + 0.10 * np.cos(2.0 * t)
                           + 0.055 * np.cos(3.0 * t)
                           + 0.03 * np.cos(5.0 * t))


def road_point(theta):
    """环路中心线点（世界 XY）。"""
    t = np.asarray(theta, dtype=np.float64)
    r = road_radius(t)
    return (ROAD_CENTER[0] + r * np.cos(t), ROAD_CENTER[1] + 0.82 * r * np.sin(t))


def _theta_delta(a, b):
    """环形角度差 [0, pi]。"""
    d = np.abs(a - b) % (2.0 * np.pi)
    return np.minimum(d, 2.0 * np.pi - d)


class _Road:
    """环形土路：中心线采样、弧长参数化、整平剖面。"""

    def __init__(self, stations=ROAD_STATIONS):
        self.stations = stations
        self.theta = np.linspace(0.0, 2.0 * np.pi, stations, endpoint=False)
        self.pts = np.array([road_point(t) for t in self.theta])
        seg = np.linalg.norm(np.roll(self.pts, -1, axis=0) - self.pts, axis=1)
        self.seg = seg
        self.seg_vec = np.roll(self.pts, -1, axis=0) - self.pts
        self.seg_len2 = (self.seg_vec ** 2).sum(axis=1)
        self.cum = np.concatenate([[0.0], np.cumsum(seg)])
        self.total = float(self.cum[-1] + seg[-1])
        # 两个过水点（y=0 的对称轴上）：theta=0（东，主木桥）与 theta=pi（西，小石桥）
        self.crossings = []
        for th in (0.0, np.pi):
            x, y = road_point(th)
            self.crossings.append((float(x), float(y), float(th)))
        # 剖面：基础地形高度 -> 环形平滑 -> 过水处压到水面上方
        h = base_height(self.pts[:, 0], self.pts[:, 1])
        h = self._smooth_ring(h, 7, 3)
        for cx, _cy, th in self.crossings:
            target = float(stream_water_level(cx)) + 0.55
            w = np.exp(-(_theta_delta(self.theta, th) / 0.17) ** 2)
            h = h * (1.0 - w) + target * w
        self.profile = h

    @staticmethod
    def _smooth_ring(values, radius, passes):
        """环形滑动平均（沿闭合环路平滑高程起伏）。"""
        v = values.copy()
        n = len(v)
        for _ in range(passes):
            acc = np.zeros_like(v)
            for k in range(-radius, radius + 1):
                acc += np.roll(v, k)
            v = acc / (2 * radius + 1)
        return v

    def query(self, px, py):
        """查询点到路网的距离与归一化弧长参数 s∈[0,1)。"""
        px = np.asarray(px, dtype=np.float64).ravel()
        py = np.asarray(py, dtype=np.float64).ravel()
        if px.size == 0:
            return np.zeros(0), np.zeros(0)
        if px.size <= 256:
            # 少量点：整段向量化，避免 Python 循环开销
            ax = self.pts[:, 0][:, None]
            ay = self.pts[:, 1][:, None]
            vx = self.seg_vec[:, 0][:, None]
            vy = self.seg_vec[:, 1][:, None]
            ll = np.maximum(self.seg_len2[:, None], 1e-12)
            wx = px[None, :] - ax
            wy = py[None, :] - ay
            tt = np.clip((wx * vx + wy * vy) / ll, 0.0, 1.0)
            cx = wx - tt * vx
            cy = wy - tt * vy
            d = cx * cx + cy * cy
            idx = np.argmin(d, axis=0)
            rows = np.arange(d.shape[1])
            best_d = d[idx, rows]
            best_s = (self.cum[idx] + tt[idx, rows] * self.seg[idx]) / self.total
            return np.sqrt(best_d), best_s
        best_d = np.full(px.shape, 1e9)
        best_s = np.zeros(px.shape)
        for i in range(self.stations):
            ax, ay = self.pts[i]
            vx, vy = self.seg_vec[i]
            ll = max(self.seg_len2[i], 1e-12)
            wx = px - ax
            wy = py - ay
            tt = np.clip((wx * vx + wy * vy) / ll, 0.0, 1.0)
            cx = wx - tt * vx
            cy = wy - tt * vy
            d = cx * cx + cy * cy
            m = d < best_d
            if np.any(m):
                best_d[m] = d[m]
                best_s[m] = (self.cum[i] + tt[m] * self.seg[i]) / self.total
        return np.sqrt(best_d), best_s

    def profile_at(self, s):
        """按弧长参数插值路面高程。"""
        s = np.asarray(s, dtype=np.float64) % 1.0
        target = s * self.total
        idx = np.clip(np.searchsorted(self.cum, target, side="right") - 1, 0, self.stations - 1)
        nxt = np.where(idx + 1 < self.stations,
                       self.cum[np.minimum(idx + 1, self.stations - 1)],
                       self.total)
        span = np.maximum(nxt - self.cum[idx], 1e-9)
        tt = np.clip((target - self.cum[idx]) / span, 0.0, 1.0)
        return (self.profile[idx] * (1.0 - tt)
                + self.profile[(idx + 1) % self.stations] * tt)

    def point_at(self, s):
        """按弧长参数取道路上的点（世界 XY）与前进方向（单位向量）。"""
        s = float(s) % 1.0
        target = s * self.total
        idx = int(np.searchsorted(self.cum, target, side="right") - 1)
        idx = max(0, min(self.stations - 1, idx))
        nxt = self.cum[idx + 1] if idx + 1 < self.stations else self.total
        span = max(nxt - self.cum[idx], 1e-9)
        tt = min(1.0, (target - self.cum[idx]) / span)
        a = self.pts[idx]
        b = self.pts[(idx + 1) % self.stations]
        p = a + (b - a) * tt
        d = b - a
        n = np.linalg.norm(d)
        dirv = (d / n) if n > 1e-9 else np.array([1.0, 0.0])
        return float(p[0]), float(p[1]), float(dirv[0]), float(dirv[1])

    def s_at_theta(self, theta):
        """由环路角度（弧度）反查归一化弧长参数。"""
        t = float(theta) % (2.0 * np.pi)
        idx = int(np.argmin(np.abs(self.theta - t)))
        return float(self.cum[idx] / self.total)


_ROAD = None


def road():
    """全局道路单例（首次调用时构建）。"""
    global _ROAD
    if _ROAD is None:
        _ROAD = _Road()
    return _ROAD


def crossing_mask(x, y):
    """两处过水点的路基掩膜（1=完整路基，0=正常河床）。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    m = np.zeros(np.broadcast(X, Y).shape, dtype=np.float64)
    for cx, cy, _th in road().crossings:
        d2 = (X - cx) ** 2 + (Y - cy) ** 2
        m = np.maximum(m, np.exp(-d2 / (3.2 ** 2)))
    return m


# ------------------------------------------------------------------ 高度场

def height_at(x, y):
    """地形解析高度（米）。支持标量与任意形状数组。

    顺序：基础丘陵 -> 道路整平 -> 溪流河谷切割（过桥处保留路基）。
    """
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    shape = np.broadcast(X, Y).shape
    X = np.broadcast_to(X, shape)
    Y = np.broadcast_to(Y, shape)

    h = base_height(X, Y)

    # 道路走廊整平
    d, s = road().query(X.ravel(), Y.ravel())
    prof = road().profile_at(s).reshape(shape)
    w = 1.0 - common.smoothstep(ROAD_HALF, ROAD_HALF + ROAD_SHOULDER, d.reshape(shape))
    h = h * (1.0 - w) + prof * w

    # 溪流河谷切割
    dstr = np.abs(Y - STREAM_Y)
    wc = stream_width(X)
    t = common.smoothstep(0.85 * wc, wc + STREAM_BANK, dstr)
    t = t * (1.0 - crossing_mask(X, Y))
    bed = stream_bed(X)
    h = h * (1.0 - t) + bed * t

    return h


def height_scalar(x, y):
    """标量高度（道具落地用）。"""
    return float(height_at(np.array([float(x)]), np.array([float(y)]))[0])


def slope_at(x, y, eps=0.35):
    """地面坡度（无量纲，tan 角）。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    hx = (height_at(X + eps, Y) - height_at(X - eps, Y)) / (2 * eps)
    hy = (height_at(X, Y + eps) - height_at(X, Y - eps)) / (2 * eps)
    return np.sqrt(hx * hx + hy * hy)


# ------------------------------------------------------------------ 物理表面

def surface_type(x, y, height=None, slope=None):
    """由坡度 + 河谷掩膜 + 道路掩膜决定物理表面类型（契约枚举）。"""
    X = np.asarray(x, dtype=np.float64)
    Y = np.asarray(y, dtype=np.float64)
    shape = np.broadcast(X, Y).shape
    X = np.broadcast_to(X, shape)
    Y = np.broadcast_to(Y, shape)

    if height is None:
        height = height_at(X, Y)
    if slope is None:
        slope = slope_at(X, Y)

    d_road, s_road = road().query(X.ravel(), Y.ravel())
    d_road = d_road.reshape(shape)
    s_road = s_road.reshape(shape)

    out = np.full(shape, SURF_SOIL, dtype=np.uint8)

    # 路面 / 木板段
    on_road = d_road < ROAD_HALF + 0.35
    out[on_road] = SURF_ROAD
    # 主木桥引道：东侧过水点附近改成木栈道
    cx, _cy, _th = road().crossings[0]
    plank = on_road & (np.abs(X - cx) < 4.2) & (np.abs(Y - STREAM_Y) < 3.0)
    out[plank] = SURF_WOOD

    # 河谷：水下为水，岸边为砾石
    wc = stream_width(X)
    dstr = np.abs(Y - STREAM_Y)
    wl = stream_water_level(X)
    bed = stream_bed(X)
    underwater = (dstr < wc * 0.95) & (height < wl - 0.02)
    out[underwater] = SURF_WATER
    bank = (dstr < wc + 1.15) & (dstr >= wc * 0.95) & ~on_road
    out[bank] = SURF_GRAVEL
    bedzone = (dstr < wc * 0.95) & ~underwater & ~on_road
    out[bedzone] = SURF_GRAVEL

    # 路肩砾石
    shoulder = (d_road >= ROAD_HALF + 0.35) & (d_road < ROAD_HALF + ROAD_SHOULDER * 0.75)
    out[shoulder] = SURF_GRAVEL

    # 陡坡 -> 石头
    steep = slope > 0.62
    out[steep] = SURF_STONE

    # 其余按地形起伏分布：苔藓在洼地与近水处，草地在脊线，土在过渡带
    # （用平滑的起伏分量做阈值，边界沿等高线走，比纯随机噪声自然）
    mn = mask_noise(X, Y)
    relief = hills(X, Y)
    signal = relief + 0.40 * mn
    soft = ~steep & ~on_road & ~shoulder & ~underwater & ~bank & ~bedzone
    out[soft & (signal < -0.45)] = SURF_MOSS
    out[soft & (signal > 0.55)] = SURF_GRASS
    out[soft & (signal >= -0.45) & (signal <= 0.55)] = SURF_SOIL
    moist = soft & (dstr < wc + 2.2)
    out[moist] = SURF_MOSS
    return out


# ------------------------------------------------------------------ 网格构建

def build_terrain(materials, segments=TERRAIN_SEGMENTS, size=TERRAIN_SIZE):
    """构建连续地形网格（含微缩底盘侧壁），返回对象。"""
    import bpy

    n = segments + 1
    coords = np.linspace(-size * 0.5, size * 0.5, n)
    X, Y = np.meshgrid(coords, coords, indexing="ij")
    H = height_at(X, Y)

    verts = np.stack([X, Y, H], axis=-1).reshape(-1, 3)
    uv0 = np.stack([X / 3.0, Y / 3.0], axis=-1).reshape(-1, 2)   # 3m 一个贴图循环
    uv2 = np.stack([(X + size * 0.5) / size, (Y + size * 0.5) / size], axis=-1).reshape(-1, 2)

    # 顶面四边形
    idx = np.arange(n * n).reshape(n, n)
    a = idx[:-1, :-1].ravel()
    b = idx[:-1, 1:].ravel()
    c = idx[1:, :-1].ravel()
    d = idx[1:, 1:].ravel()
    faces = np.stack([a, c, d, b], axis=1)

    # 面中心 -> 表面类型 -> 材质
    fx = (X[:-1, :-1] + X[:-1, 1:] + X[1:, :-1] + X[1:, 1:]) * 0.25
    fy = (Y[:-1, :-1] + Y[:-1, 1:] + Y[1:, :-1] + Y[1:, 1:]) * 0.25
    fz = (H[:-1, :-1] + H[:-1, 1:] + H[1:, :-1] + H[1:, 1:]) * 0.25
    ftype = surface_type(fx, fy, height=fz)
    fslope = slope_at(fx, fy)
    ftype = np.where(fslope > 0.62, SURF_STONE, ftype)

    # 侧壁 + 底面（微缩模型切面）：沿顶面外边界逆时针环生成竖直裙边
    ring = np.concatenate([
        idx[0, :],          # y = -30，自西向东
        idx[:, -1],         # x = +30，自南向北
        idx[-1, ::-1],      # y = +30，自东向西
        idx[::-1, 0],       # x = -30，自北向南
    ])
    skirt_start = len(verts)
    ring_pts = verts[ring]
    skirt_verts = np.stack([ring_pts[:, 0], ring_pts[:, 1],
                             np.full(len(ring), SKIRT_BOTTOM)], axis=1)
    m = len(ring)
    k_next = np.roll(np.arange(m), -1)
    wall_faces = np.stack([ring, skirt_start + np.arange(m),
                           skirt_start + k_next, ring[k_next]], axis=1)
    # 底盖（法线朝下）
    corners = np.array([[-size * 0.5, -size * 0.5],
                         [-size * 0.5, size * 0.5],
                         [size * 0.5, size * 0.5],
                         [size * 0.5, -size * 0.5]], dtype=np.float64)
    cap_verts = np.concatenate([corners,
                                 np.full((4, 1), SKIRT_BOTTOM)], axis=1)
    cap_index = skirt_start + m
    cap_face = np.array([[cap_index, cap_index + 1, cap_index + 2, cap_index + 3]])

    all_verts = np.concatenate([verts, skirt_verts, cap_verts], axis=0)
    all_faces = np.concatenate([faces, wall_faces, cap_face], axis=0)
    n_skirt = len(skirt_verts) + len(cap_verts)

    mesh = bpy.data.meshes.new("Terrain")
    mesh.from_pydata([tuple(v) for v in all_verts], [], [tuple(f) for f in all_faces])
    mesh.update()

    # 材质槽
    mat_names = ["moss_ground", "soil_ground", "gravel_ground", "grass_ground",
                 "road_ground", "plank_ground", "stone_ground"]
    mat_index = {name: i for i, name in enumerate(mat_names)}
    for name in mat_names:
        mesh.materials.append(materials[name])

    # 逐面材质索引
    poly_count = len(mesh.polygons)
    surf_top = np.empty(poly_count, dtype=np.uint8)
    surf_top[:len(ftype.ravel())] = ftype.ravel()
    surf_top[len(ftype.ravel()):] = SURF_SOIL
    mi = np.array([mat_index[SURFACE_MATERIAL[int(s)]] for s in surf_top], dtype=np.int32)
    mesh.polygons.foreach_set("material_index", mi)

    # UV：UV0 平铺，UV1（引擎称 UV2）用于光照贴图
    # 侧壁/底盖顶点没有对应 UV，填 0 占位
    uv0 = np.concatenate([uv0, np.zeros((n_skirt, 2), dtype=np.float64)])
    uv2 = np.concatenate([uv2, np.zeros((n_skirt, 2), dtype=np.float64)])
    uv_map = mesh.uv_layers.new(name="UVMap")
    uv_light = mesh.uv_layers.new(name="UVLight")
    loop_v = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", loop_v)
    uv_map.data.foreach_set("uv", uv0[loop_v].ravel())
    uv_light.data.foreach_set("uv", uv2[loop_v].ravel())

    # 顶点色：按表面类型给轻微色相/明度变化
    tint = np.ones((n * n, 4), dtype=np.float32)
    vtype = surface_type(X, Y).ravel()
    tint[vtype == SURF_MOSS] *= np.array([0.94, 1.02, 0.92, 1.0], dtype=np.float32)
    tint[vtype == SURF_GRASS] *= np.array([1.03, 1.00, 0.93, 1.0], dtype=np.float32)
    tint[vtype == SURF_GRAVEL] *= np.array([1.00, 0.99, 0.97, 1.0], dtype=np.float32)
    tint[vtype == SURF_SOIL] *= np.array([0.97, 0.96, 0.94, 1.0], dtype=np.float32)
    tint[vtype == SURF_STONE] *= np.array([0.99, 1.00, 1.00, 1.0], dtype=np.float32)
    tint[vtype == SURF_ROAD] *= np.array([1.00, 0.98, 0.95, 1.0], dtype=np.float32)
    tint[vtype == SURF_WOOD] *= np.array([1.00, 0.99, 0.96, 1.0], dtype=np.float32)
    tint[:] *= (0.97 + 0.06 * mask_noise(X, Y).reshape(-1, 1)).astype(np.float32)
    tint = np.clip(tint, 0.0, 1.4)
    full_tint = np.concatenate([tint, np.tile([1.0, 1.0, 1.0, 1.0], (n_skirt, 1))], axis=0)
    common.add_color_attribute(mesh, full_tint)

    common.shade_smooth(mesh, True)
    ob = common.new_object("Terrain", mesh)
    common.log("地形网格：%d 顶点 / %d 面" % (len(mesh.vertices), len(mesh.polygons)))
    return ob
