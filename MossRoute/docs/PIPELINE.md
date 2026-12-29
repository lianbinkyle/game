# MossRoute 资产流水线

从**Blender 高精度场景**到**手机可跑的低成本实时场景**的完整链路。

```
① Blender Python 程序化生成        blender/mssr/*.py
        ↓  （纯代码生成，无外部贴图依赖）
② Cycles 烘焙 + 参考渲染           albedo / normal / ORM / lightmap + ref_*.png
        ↓
③ GLTF_SEPARATE 导出                level.gltf + level.bin + textures/*.png + instances.json
        ↓
④ Node 资产转换流水线               tools/pipeline.mjs
      · Meshoptimizer 减面 → LOD 链（xxx#lod1 / #lod2）
      · ASTC Encoder 压缩 PNG → .astc（保留 PNG 作兼容回退）
      · 生成 textures/index.json（运行时按设备能力选格式）
        ↓
⑤ 运行时加载                        engine/core/gltf.js + engine/core/textures.js
```

## ① 程序化生成（Blender 侧）

| 模块 | 产出 |
| --- | --- |
| `mssr/style.py` | 统一调色板与材质库：苔藓绿 / 石灰岩 / 暖树皮 / 锈红车漆 / 溪水青灰；统一 roughness 0.65–0.95，微量次表面 |
| `mssr/terrain.py` | 解析高度场（多倍频 fBm + 域扭曲）、溪流河谷下切、环形土路压平；坡度/河谷掩膜决定表面类型 |
| `mssr/vehicle.py` | 原创小型运输车：方头驾驶室 + 敞开货斗 + 四轮 + 车灯 + 保险杠，含 4 个轮子锚点空节点 |
| `mssr/flora.py` | 草簇（≈40 三角面）、苔藓球、灌木、蘑菇、圆头小树 |
| `mssr/rocks.py` | 石块：二十面体 + 噪声位移 + 平面着色，3 种变体 |
| `mssr/props.py` | 木桥、木箱、邮筒、指示牌、栅栏、路灯、水井等 ≥8 种 |
| `mssr/water.py` | 溪流水面网格与材质 |
| `mssr/lighting.py` | 暖色太阳 + 冷色天光 + 柔和补光（**参考渲染与实时的光照基准**） |

运行（无头）：

```powershell
& "D:\Blender\blender.exe" --background --factory-startup `
  --python "MossRoute\blender\build_scene.py" -- `
  --out "MossRoute\assets\scene" --ref "MossRoute\assets\reference"
```

参数：`--skip-render`（跳过 Cycles）、`--samples N`、`--quick`（低采样快速迭代）。

## ② Cycles 烘焙与参考渲染

- **参考渲染**：CPU Cycles（1280×720，64 采样 + OIDN 降噪），两个机位——
  ① 游戏第三人称跟随视角（车后上方约 6 m，俯角 18°）② 微缩全景俯视。
  机位参数写入 `assets/reference/camera.json`，引擎调试模式复用同一机位做对比。
- **纹理烘焙**：逐材质生成 `albedo / normal / orm`（1024²），地面额外烘焙
  **光照贴图 / AO atlas**（UV2，2048²）→ `terrain_light.png`。
- 无头环境下 `bpy.ops.object.bake` 需要 `bpy.context.temp_override` 指定活动对象；
  若某种 bake 类型失败，退化为顶点色 AO（引擎同样支持）。

## ③ 导出格式

遵循 [ASSET_CONTRACT.md](ASSET_CONTRACT.md)：

```
assets/scene/
├── level.gltf          GLTF_SEPARATE
├── level.bin           几何数据
├── materials.json      材质表（显式纹理角色 + surface 类型 + 渲染参数）
├── instances.json      实例化布置（位置/旋转/缩放/染色/风相位）
├── terrain_height.bin  float32 高度图（256×256，覆盖 [-30,30]²）
├── terrain_surface.bin uint8 表面类型图（同尺寸）
├── terrain_height.json 高度图元数据
├── meshes/*.glb        实例化用的单体网格
└── textures/*.png      源纹理（压缩前）
```

**坐标约定**：Blender 是 Z-up，引擎是 Y-up。**转换已由 glTF 导出器完成**
（`export_yup=True`，换算 `(bx, bz, -by)`），引擎不再施加任何额外旋转，
详见契约 §1。

## ④ 转换流水线（tools/pipeline.mjs）

```powershell
node tools/pipeline.mjs              # 全流程
node tools/pipeline.mjs --merge-grid 3   # 静态合并的空间格数（默认 3×3）
```

流水线按顺序做五件事：

1. **孤儿节点剪枝 + BIN 紧凑化**
   Blender 端为了压 Draw Call 已把静态道具合并成 `Merged_*` 节点，但合并前的原始
   道具对象仍留在导出文件里（无父无子的孤儿）。引擎只渲染 `scenes[scene].nodes`
   可达的节点，这批几何永远不显示，却实打实占着下载体积。
   本步删除不可达节点及其独占的 mesh / accessor / bufferView，并把保留下来的
   bufferView 紧密重排，产出一个更小的 `level.bin`（实测 15.3 MB → 9.6 MB）。

2. **静态物件合并（材质 × 空间格）**
   同材质 + 同空间格的静态网格合并成一个大网格，一次 draw call 画完。
   保留空间分块，视锥剔除依然有效；地形、水体、玩家车辆子树排除在外
   （车辆要由物理矩阵逐帧驱动）。

3. **减面与 LOD**：用 `meshoptimizer` 的 `MeshoptSimplifier.simplify` 对每个网格生成
   0.5 / 0.25 两级 LOD，写回 `level.gltf`（新增 `xxx#lod1` 网格与对应 bufferView/accessor），
   顶点按新索引压缩重排，法线与 UV 同步搬运。
   减面器在 WASM 里要求索引为 `Uint32Array`、顶点为 `Float32Array`，
   且索引越界或顶点含非有限值会直接断言失败 —— 流水线会先做预检并降级重试。

4. **贴图降分辨率（移动端显存）**
   按用途分档：albedo / normal → 512²，ORM → 128²，光照贴图 → 1024²。
   降分辨率前的原图留档在 `textures/src/`，便于重新换档位。

5. **纹理压缩**：调用 `astcenc-avx2.exe`（ARM 官方 ASTC Encoder 5.7.1）。
   5.x 的命令行语法固定为：

   ```
   astcenc {-cl|-cs} <in> <out> <blocksize> <quality> [options]
   ```

   - 基色图用 `-cs`（sRGB），法线图用 `-cl` + `-normal`（线性 + 法线模式），
     ORM / 光照贴图按线性数据用 `-cl`
   - 块尺寸：albedo / normal 用 4×4 保细节，ORM / light 用 6×6 省体积
   - 质量预设要带前导连字符：`-medium`
   - **`-normal` 属于 options，必须放在位置参数之后**，否则参数解析错位会报
     "Unknown compressed input file type"
   - 输出 `.astc` 容器，运行时用 `compressedTexImage2D` 直接上传
   - 同时写 `textures/index.json`，运行时按 `ASTC → ETC2 → BPTC → S3TC → PNG`
     的顺序回退（`engine/core/textures.js`）

### 幂等机制

流水线会改写 `level.gltf` / `level.bin`，因此需要区分「Blender 原始导出」与
「上一轮流水线产物」：

- `level.gltf.orig` / `level.bin.orig` 保存原始导出的副本；
- `pipeline-source.json` 记录 `sourceHash`（原始导出）与 `outputHash`（流水线产物）；
- 再次运行时若当前 `level.gltf` 的哈希等于 `outputHash`，说明它是上轮产物 →
  以 `.orig` 为源；否则视为 Blender 重新导出 → 刷新 `.orig` 再处理。

这样反复跑流水线不会把合并结果再合并一次，Blender 重新导出后也能自动接续。

产物统计写入 `assets/scene/pipeline-report.json`。

## ⑤ 运行时加载

- `engine/core/gltf.js` 解析 JSON + BIN，读取 accessor（支持 ubyte/ushort/uint/float 与 normalized），
  还原节点树与世界矩阵，计算每个 primitive 的包围球。
- 节点树从 `json.scenes[json.scene].nodes` 开始遍历 —— 导出器常把真正的场景根放在
  最后一个节点（例如 `MossRouteScene`），若默认从 0 号节点开始遍历会漏掉整棵子树。
- `engine/core/textures.js` 按 `textures/index.json` 选格式；ASTC 头自行解析（16 字节 magic + 块尺寸），
  用 `gl.COMPRESSED_RGBA_ASTC_*_KHR` 直接上传；失败自动回退 PNG。

## ⑥ 与 Cycles 参考图同机位对比

`assets/reference/camera.json` 记录了 Cycles 参考渲染用的两台相机（位置 / 目标 / FOV），
坐标是 **Blender Z-up**。引擎调试接口可以直接锁定到同一台相机：

```js
await window.MCR.debug.setReferenceCamera('Cam_Diorama');   // 俯视全景
await window.MCR.debug.setReferenceCamera('Cam_Follow');    // 跟随视角
await window.MCR.debug.setReferenceCamera(null);            // 解除锁定
```

`tests/playwright/reference.mjs` 自动完成整个闭环：起服务 → 开浏览器 → 逐机位锁定 →
截图 → 与参考图做像素级差异统计 → 产出「参考 | 实时 | 差异×4」三联图。

```powershell
node tests/playwright/reference.mjs --port 8790
```

结果写入 `tests/perf/reference-compare.json` 与 `tests/perf/reference-report.md`，
三联图写入 `tests/screenshots/cmp_*.png`。


## 资产缺失时的回退

`game/render/scene.js` 在 `level.gltf` 不可用时，自动切到**程序化场景**
（`game/render/procedural.js`）：同一套高度函数生成地面网格 + 高度图 + 道路 + 溪流，
树木/石块/草簇用实例化铺设，货车由盒体与圆柱拼装。
这样**引擎与玩法链路始终可运行、可测试**，Blender 资产到位后无缝替换。
