# MossRoute 资产契约（Blender → 运行时）

> 本文件是 Blender 侧生成脚本与 WebGL2 引擎之间的**唯一接口定义**。
> 任何一边改动格式，必须先改本文件。

## 0. 目录约定

```
assets/
  scene/
    level.gltf          # 主场景（地形/道具/静态物件），glTF 2.0 binary (.glb)
    level.bin?          # 由 .glb 内部 BIN chunk 提供，不需要单独文件
    instances.json      # 实例化布置（草簇/苔藓团/小石块等重复物件）
    materials.json      # 材质表（显式纹理角色 + 渲染参数）
    textures/
      <name>_albedo.png  # 基色（sRGB）
      <name>_normal.png  # 切线空间法线
      <name>_orm.png     # R=AO, G=Roughness, B=Metallic
      <name>_light.png   # 光照贴图（线性，UV2）
  reference/
    ref_<camera>.png     # Cycles 参考渲染（基准画质对照）
```

## 1. 坐标与单位

- **Blender 是 Z-up**（Blender 默认），**运行时引擎是 Y-up**。
- glTF 导出时使用 `export_yup=True`，导出器**已经**完成 Blender → glTF 标准 Y-up 的转换。
  换算关系（已用 Blender 4.5 实测验证）：

  ```
  engine_x = blender_x
  engine_y = blender_z      (高度)
  engine_z = -blender_y
  ```

  因此**引擎加载场景时不再施加任何额外旋转**。
  实测依据：Blender XY 平面上 10×4 的地面导出后为 glTF `X[-5,5] / Y[0,0] / Z[-2,2]`；
  位于 Blender `(1,2,3)` 的立方体导出后节点平移为 `(1,3,-2)`。
- 引擎空间里：上方 = +Y，车辆**前进方向 = +Z**，右方 = +X。
- Blender 侧车辆**车头朝 -Y**（Blender 惯例），经上面的换算后正好是引擎的 +Z。
- 1 Blender 单位 = 1 米。车辆长约 2.6 m，场景范围约 60 m × 60 m。
- 地形高度由脚本烘焙进网格顶点，引擎**不做**三角形级地形求交，
  而是用脚本额外导出的高度图采样（见 §5.1）。
- **旁路数据文件**（`instances.json`、`terrain_height.bin`、`level.json`）不是 glTF 节点树，
  不会被导出器转换，**必须由脚本自己按上面的换算写成引擎坐标**。

### 1.1 引擎坐标系速查

| 概念 | 引擎坐标 | Blender 坐标 |
|---|---|---|
| 上方 | +Y | +Z |
| 前进 | +Z | -Y |
| 右方 | +X | +X |
| 偏航 yaw（forward = (sin yaw, 0, cos yaw)） | yaw | `atan2(dir_x, -dir_y)` |

## 2. `level.glb`（glTF 2.0）

- `asset.version = "2.0"`，`gltf.asset.generator = "MossRoute/mssr"`.
- 允许的扩展：**仅** `KHR_materials_unlit`（用于水面/发光件）与 `KHR_texture_transform`（可选）。
- 每个 primitive 必须包含：`POSITION`, `NORMAL`, `TEXCOORD_0`；有光照贴图的再加 `TEXCOORD_1`；
  顶点色用 `COLOR_0`（float 或 normalized ubyte）。
- 索引 `SCALAR` / `uint32` 或 `uint16`。
- 材质名（`mesh.primitives[].material`）必须存在于 `materials.json` 中。
- 节点层级：根节点 `MossRouteScene`，其下按逻辑分组：`Terrain`、`Props`、`Foliage`、
  `Water`、`Lights`（灯光为 KHR_lights_punctual，仅用于编辑器预览，运行时用自己的光照）、
  `Truck_Transport`（玩家车辆）。
  ⚠️ 只有 `scenes[scene].nodes` 树上的节点会被引擎渲染；
  不在该树上的节点即使存在也会被 `tools/pipeline.mjs` 的孤儿剪枝删除。

### 2.1 命名约定（引擎按名字做行为特化）

| 节点名 | 引擎行为 |
|---|---|
| `Terrain` | 接收阴影、接收光照贴图、地面物理表面（多材质面片） |
| `Water_*` | 特殊着色：菲涅尔 + 反射探针 + 顶点波动，物理表面 = 溪流 |
| `Foliage_*` | 顶点风摆（sway），双面渲染，不投影（可选） |
| `Truck_*` | 玩家车辆（引擎按节点名找轮子锚点，见 §5.2） |
| `Props_*` | 普通静态道具 |

## 3. `materials.json`

```json
{
  "materials": [
    {
      "name": "moss_ground",
      "albedo": "textures/moss_ground_albedo.png",
      "normal": "textures/moss_ground_normal.png",
      "orm": "textures/moss_ground_orm.png",
      "lightmap": "textures/moss_ground_light.png",
      "uvScale": [1,1],
      "normalStrength": 1.0,
      "roughness": 0.92,
      "metallic": 0.0,
      "surface": "moss",
      "flags": { "doubleSided": false, "foliage": false, "water": false, "emissive": false }
    }
  ]
}
```

- `surface`：物理表面类型，取值 `moss | soil | gravel | grass | wood | stone | water | road`。
  引擎用它决定轮胎抓地力与滚动阻力。
- 纹理路径相对 `assets/scene/`。**缺失字段视为 null**（引擎回退到纯色）。

## 4. `instances.json`

重复物件（草簇、苔藓球、小石块、蘑菇）用实例化渲染，每实例一组变换：

```json
{
  "meshes": {
    "grass_tuft": {
      "file": "textures/../meshes/grass_tuft.glb",
      "material": "foliage",
      "instances": [
        { "p": [x,y,z], "ry": 0.37, "s": 1.0, "tint": [0.86,0.92,0.74], "phase": 0.2, "wind": 1.0 }
      ]
    }
  }
}
```

- `p` 位置（**引擎坐标**，见 §1：X 右 / Y 上 / Z 前进），`ry` 绕 Y 轴弧度，
  `s` 统一缩放，`tint` 线性 RGB 乘色，`phase` 风摆相位（0~1），`wind` 风摆强度（0=静止）。
- 引擎用 **instanced draw**，一个 mesh 一批。
- ⚠️ 实例位置不经过 glTF 导出器的坐标转换，脚本必须自己按 §1 的换算写出：
  `p_engine = (blender_x, blender_z, -blender_y)`。

## 5. 物理表面与车辆锚点

### 5.1 地面判定

引擎对地面网格做**射线求交**（GPU picking 不用；用 CPU 侧的**高度图采样**）：
脚本必须额外导出 `assets/scene/terrain_height.bin`：

```
float32 little-endian 数组，尺寸 W×H（W=H=256），覆盖 [-30,30] × [-30,30] 米，
高度值 = 地形网格在 XZ 平面上的真实高度（米），双线性插值采样。
```

**轴序（引擎轴，不是 Blender 轴）**：

```
index = row * resolution + col
col ← 引擎 X，从 -30 递增到 +30
row ← 引擎 Z，从 -30 递增到 +30
值  = 高度（米）
```

因为 `engine_z = -blender_y`，写盘时必须把 Blender 的行（Y）**翻转**后再转置，
不能依赖"地形关于 Y=0 对称所以行序无所谓"——那只是巧合，轴序错误会让物理地形与
画面网格错位（车会浮空或陷地）。

配套 `terrain_height.json`：`{ "min": [-30,-30], "max": [30,30], "resolution": 256 }`。

物理表面类型由 `terrain_surface.bin`（同尺寸 uint8，0=moss,1=soil,2=gravel,3=grass,4=wood,5=stone,6=water,7=road）决定，
轴序与高度图完全一致。

### 5.2 车辆轮子锚点

`Truck_*` 节点下必须有 4 个空节点：`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`，
其局部原点即轮心，**-Y 为前进方向**（车头朝 -Y），轮轴沿 X。

## 6. 参考渲染

Cycles，CPU，带降噪，两个机位：

| 机位 | 分辨率 | 用途 |
| --- | --- | --- |
| `Cam_Diorama` | 960×540 | 微缩全景俯视 —— 检视整张地图的布局、配色、光影 |
| `Cam_Follow` | 1280×720 | 游戏第三人称跟随视角 —— 检视地面材质、车辆、景深 |

相机参数（位置 / 目标 / FOV）写在 `assets/reference/camera.json`。
⚠️ 该文件里的坐标是 **Blender Z-up**，与 `level.gltf` 里的 glTF Y-up 不同 ——
引擎复用该机位时必须自己按 §1 换算：`engine = (bx, bz, -by)`。

引擎侧复用方式（调试接口）：

```js
await window.MCR.debug.setReferenceCamera('Cam_Diorama');   // 锁定到参考机位
await window.MCR.debug.setReferenceCamera(null);            // 解除，回到跟随相机
```

`tests/playwright/reference.mjs` 用它做同机位截图与像素级差异统计，
产出「参考 | 实时 | 差异×4」三联图。

## 7. 校验

`tools/validate_scene.mjs` 必须通过：
1. `level.gltf` 能被自研 glTF 解析器解析（`engine/core/gltf.js`）；
2. 所有材质名在 `materials.json` 中存在；
3. 所有实例 mesh 文件存在；
4. `terrain_height.bin` / `terrain_surface.bin` 尺寸与 `terrain_height.json` 一致；
5. 4 个轮子锚点齐全；
6. **高度图轴序校验**：用晶格双线性插值，把高度图采样值与地形网格顶点高度逐一比对，
   轴序写反时误差会达到米级（实测正确轴序 maxErr ≈ 0.02 m，转置后 ≈ 2.59 m）。

## 8. `level.json`（关卡布局，引擎坐标）

Blender 场景是**关卡布局的权威来源**：集散点、配送点、碰撞体都必须与画面里的
仓库/木屋/岩石一致，所以由脚本导出，引擎读取后覆盖程序化布局。

```json
{
  "depot":    { "x": 12.3, "z": -4.5, "name": "苔谷集散点" },
  "targets":  [ { "x": -3.2, "z": 18.9, "name": "石桥小屋", "index": 0 } ],
  "start":    { "x": 10.1, "z": -6.2, "yaw": 1.05 },
  "colliders": [ { "x": 4.4, "z": 9.1, "r": 0.31, "kind": "tree" } ]
}
```

- `depot`：集散点（装货点）。取**玩家能开到的地面点**，不要放仓库建筑本体。
- `targets`：配送点。取**木屋/门廊旁的指示牌位置**，不要放建筑本体（实心，车开不进去）。
- `start.yaw`：引擎偏航角，`forward = (sin yaw, 0, cos yaw)`。
  Blender 侧的 `heading = atan2(dir_x, -dir_y)` 恰好等于引擎 yaw，可直接使用。
- `colliders`：所有**实际放置**的树与石（不含实例原型），
  半径约定 树 `0.42*scale`、石 `0.55*scale`，与引擎车辆碰撞半径 0.95 m 配套。
- 全部为**引擎坐标**：`x = blender_x`，`z = -blender_y`。
