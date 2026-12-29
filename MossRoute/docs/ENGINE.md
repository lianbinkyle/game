# MossRoute 渲染引擎

自研的 WebGL2 渲染器，不依赖 three.js / Babylon 等第三方图形库。目标是**在移动端稳定 30FPS、
并向 60FPS 优化**，同时保留"照片级微缩景观"的画面质感。

## 1. 模块划分

```
engine/core/math.js      mat4 / vec3 / quat / 视锥平面 / 确定性随机 / value noise
engine/core/gl.js        GLContext（能力探测）、着色器程序、纹理、帧缓冲、阴影目标、立方体探针
engine/core/gltf.js      自研 glTF 2.0 解析器（JSON+BIN、accessor、节点树、包围球）
engine/core/textures.js  PNG / ASTC 纹理加载与格式回退
engine/render/materials.js 材质系统：纹理通道绑定、参数、缺省贴图占位
engine/render/shaderlib.js 着色器加载器（含 //#include 预处理）与程序变体缓存
engine/render/shaders/   GLSL ES 3.00 源文件（common / pbr / shadow / water / sky / post / …）
engine/render/renderer.js 渲染器主体：多 Pass 管线、剔除、LOD、探针、统计
```

## 2. 渲染管线（每帧）

```
1. 阴影 Pass      正交投影贴图（1024/1536/2048，按画质），只画投影体，正面剔除减少 peter-panning
2. 反射探针       立方体贴图（64/96/128），按距离与帧数低频重拍，探针内不做阴影采样
3. 主 Pass        RGBA16F HDR 目标
     3.1 天空     全屏三角形 + 逆 VP 反算射线方向，渐变天穹 + 日盘 + 大气光晕
     3.2 不透明   PBR：法线贴图（屏幕空间导数切线基）+ 半球环境光 + 顶点 AO + 光照贴图
                   + 方向光 PCF 阴影 + GGX 高光 + 探针镜面 + 高度雾 + 叶片透光
     3.3 水面     三频波形顶点位移 + 菲涅尔 + 探针反射 + 阳光高光 + 雾
4. 泛光 Pass     亮度阈值提取（半分辨率）→ 可分离高斯模糊 ×2
5. 后期 Pass     景深（按深度算 CoC，10 抽样黄金角圆盘）→ 泛光合成 → ACES 色调映射
                   → 微缩感调色（去饱和 7% + 抬黑位 + 暖高光）→ 暗角 → 胶片颗粒
6. FXAA Pass     最终抗锯齿（低画质关闭）
```

## 3. 材质系统

一个材质 = 若干纹理通道 + 若干渲染参数：

| 通道 | 格式 | 用途 |
| --- | --- | --- |
| albedo | sRGB | 基色，与顶点色、实例染色相乘 |
| normal | 线性 | 切线空间法线（用屏幕空间导数构造切线基，**不占用顶点属性**） |
| orm | 线性 | R=AO，G=Roughness，B=Metallic |
| lightmap | 线性 | Cycles 预计算的静态光照（UV2） |

缺省处理：没有 normal 贴图时用 `(128,128,255)` 平坦法线占位；没有 orm 贴图时按材质参数
生成 1×1 占位（避免"金属度=1"的错误）。顶点色（COLOR_0）承载程序化色差。

## 4. 实例化渲染

草簇、苔藓球、石块、小树等重复物件走**实例化**：

- 顶点属性 5/6/7 = 实例偏移+缩放 / 旋转(cos,sin)+风强度+相位 / 染色
- 每实例 48 字节，静态缓冲，一次 `drawElementsInstanced`
- 实例包围球参与视锥剔除；画质分级按 `instanceRatio` 抽样实例数量
- **逐实例距离淡出与剔除**：一个 instance set 只有一个包围球，整体剔除对散布实例几乎无效，
  所以按**到相机的距离**逐个筛选，超过 `fadeEnd` 的实例从实例缓冲里剔掉，
  剩下的按 `fadeStart..fadeEnd` 在顶点着色器里渐变缩小，消除硬切跳变。
  阴影通道必须用**同一套偏移与淡出区间**，否则会出现「有影无形」的黑斑。

  | 实例类型 | 淡出起 / 止（基础值，米） |
  | --- | --- |
  | 草簇 `grass_tuft` | 26 / 34 |
  | 蘑菇 `mushroom` | 28 / 38 |
  | 苔藓球 `moss_ball` / 苔丘 `moss_mound` | 34 / 44 |
  | 小石 `rock_small` | 48 / 62 |

  实际生效距离 = 基础值 × `quality.instanceFade`（低 0.62 / 中 0.82 / 高 1.0）。
  切换画质会改变淡出区间，因此必须触发一次重新剔除。
  实测可见量见 [PERFORMANCE.md](PERFORMANCE.md#13-草簇距离淡出与剔除)。

## 5. 视锥剔除与 LOD

- 每帧从 view-projection 推出 6 个平面，对**每个静态物体、每组实例**做包围球测试
- LOD 链由 `tools/pipeline.mjs` 用 Meshoptimizer 生成（网格名 `xxx#lod1` / `#lod2`），
  运行时按到相机的距离选择（默认切换距离 34 m / 72 m）

## 6. 光照贴图与反射探针

- **光照贴图**：Blender 侧用 Cycles 烘焙静态光照/AO 到 UV2，运行时的片元着色器乘到环境光上，
  大幅降低实时开销
- **反射探针**：立方体贴图，在玩家附近按 `probeInterval`（帧）或 `probeIntervalMeters`（米）触发重拍，
  为水面与光滑表面提供环境反射。探针渲染时关闭阴影采样以省开销
- ⚠️ **探针 Pass 的两个坑**：
  1. `uShadowMap`（`sampler2DShadow`）与 `uProbe`（`samplerCube`）必须**显式指定纹理单元**。
     不指定时它们会默认指向单元 0（albedo，`TEXTURE_2D`），触发
     "Two textures of different types use the same sampler location"，
     整趟探针绘制失效、探针内容变成垃圾。
  2. 探针 Pass 正在把 `probeTarget` 当渲染目标，**不能**再把同一张 cubemap 绑给 `uProbe`，
     否则构成 "Feedback loop formed between Framebuffer and active Texture"。
     引擎用一张 1×1 的占位 cubemap（`probeFallbackCube`）顶替。

## 7. 相机

`game/render/camera.js` 的 `FollowCamera` 支持三种状态：

| 状态 | 行为 |
| --- | --- |
| `follow`（默认） | 弹簧臂跟随车辆，带侧滑滞后、速度感 FOV、路面颠簸传导、轻微镜头震动 |
| `hood` | 驾驶位视角（`C` 键切换） |
| 固定机位 | `setFixedPose()` 锁定到指定 position/target/FOV，用于与 Blender Cycles 参考图同机位对比 |

固定机位下震动与跟随被完全关闭，景深对焦到目标点、范围放宽（`focusRange = 120`），
以便一眼看清整个微缩场景。

## 8. 画质分级

| 档位 | 渲染缩放 | 阴影贴图 | 泛光 | 景深 | FXAA | 探针 | 实例比例 | 淡出缩放 | 最远距离 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 低 | 0.60 | 1024 | 关 | 关 | 关 | 64 | 40% | 0.62 | 48 m |
| 中 | 0.80 | 1536 | 开 | 开 | 开 | 96 | 70% | 0.82 | 64 m |
| 高 | 1.00 | 2048 | 开 | 开 | 开 | 128 | 100% | 1.00 | 88 m |

初始档位依据 `hardwareConcurrency` / `deviceMemory` / 是否移动端自动选择，运行中可用 `Q`/`E` 切换。

### 8.1 动态分辨率

在画质档之上还有一层分辨率倍率（`resolutionScale`，0.5 ~ 1.0），由 `game/main.js` 的自适应逻辑实时调整：

- 每 1.5 s 评估一次平均帧时间，**> 24 ms 降一档，< 13.5 ms 升一档**；
- 降档后 4 s、升档后 8 s 的**冷静期**，避免来回抖动；
- **跳过反射探针重拍帧**（那一帧要把场景重画 6 遍，是周期性尖峰而非常态负载）；
- 只改变渲染目标尺寸，不重建材质与几何。

> 冷静期和探针帧跳过是必须的：没有它们时，换档本身要重建渲染目标（很慢），
> 适配器会把自己的副作用当成性能问题，形成「降档 → 更慢 → 再降档」的抖动，
> 实测能把 60 FPS 打到 30 FPS。

## 9. 移动端相关的取舍

- 不使用 MSAA，改为 FXAA（移动端带宽友好）
- 法线贴图不预烘焙切线（省 4 个顶点属性，改用屏幕空间导数）
- HDR 目标在不支持 `EXT_color_buffer_float` 时自动降级为 RGBA8
- 压缩纹理按 `WEBGL_compressed_texture_astc → etc → bptc → s3tc → PNG` 顺序回退
- 全屏三角形用 `gl_VertexID` 生成，省一个 VBO 与一次属性绑定

## 10. 调试接口

自动化测试通过 `window.MCR` 驱动游戏：

```js
window.MCR.ready                                  // 引擎是否就绪
window.MCR.debug.getStats()                       // fps / frameMs / drawCalls / triangles / textureBytes …
window.MCR.debug.setInput({throttle, brake, steer})   // 模拟驾驶输入
window.MCR.debug.teleport(x, z)                   // 传送车辆
window.MCR.debug.setQuality('low'|'medium'|'high')
window.MCR.debug.setTouchUI(true)                 // 触屏控件
window.MCR.debug.capabilities()                   // 渲染器 / 压缩格式 / 场景来源
window.MCR.debug.setReferenceCamera('Cam_Diorama')  // 锁定到 Cycles 参考机位
window.MCR.debug.setReferenceCamera(null)            // 解除锁定
window.MCR.debug.setInstanceFade(name, start, end)   // 改某类实例的淡出区间（null = 关闭）
window.MCR.debug.setResolutionScale(s)            // 手动设定分辨率倍率（0.5 ~ 1.0）
window.MCR.debug.setAdaptiveResolution(on)        // 开/关动态分辨率
```
