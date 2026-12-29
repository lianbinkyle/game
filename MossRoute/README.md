# 苔径速运

[在线游玩](https://lianbinkyle.github.io/game/MossRoute/web/index.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · ISC](LICENSE) · [素材与依赖](../NOTICES.md)

![苔径速运 游戏画面](../arcade/covers/MossRoute.jpg)

## 第一次配送

W、S 控制油门和刹车，A、D 转向，空格手刹。按 C 换视角，R 返回起点，Q、E 调节画质。手机建议横屏，左侧摇杆转向，右侧控制踏板。到集散点装货，按任务提示到收货点停车，观察右上角的送达数。

[下载 Android 调试包](https://raw.githubusercontent.com/lianbinkyle/game/main/MossRoute/release/MossRoute-debug.apk) · [构建与移动端说明](docs/MOBILE.md)

该包使用调试签名并开启 WebView 调试，声明联网权限，最低 Android 8.0，目标 SDK 37。已通过包内容和签名检查，尚未进行实体设备测试。Windows 构建时把仓库放在纯英文路径下，设置 `JAVA_HOME` 和 `ANDROID_HOME`。建议用 JDK 21。只在浏览器玩可以直接点击上方链接。

## 工程概览

一个**照片级微缩景观质感的 3D 休闲运输游戏**：你开着一辆小运输车，在长满苔藓、植物、石块与溪流的
微缩世界里完成配送任务。

技术路线不使用 Unity / Unreal / Godot，而是：

```
Blender 4.5 (Python 程序化生成 + Cycles 参考渲染)
        ↓  自动减面 / LOD / UV / 法线与 AO 烘焙 / ASTC 压缩
自研 WebGL2 渲染器 (JavaScript + GLSL ES 3.00)
        ↓  材质系统 · 实例化 · 视锥剔除 · 光照贴图 · 反射探针 · 动态阴影
浏览器 / Capacitor 移动端封装（触屏操控 · 分辨率自适应 · 画质分级）
```

## 快速开始

```powershell
npm ci
# 1) 起本地服务器（必须，ES Module + fetch 纹理需要 http）
node tools/serve.cjs --port 8787
# 打开 http://127.0.0.1:8787/web/index.html

# 2) 自动化测试：模拟驾驶 → 截图 → 性能采集
node tests/playwright/run.mjs          # 桌面端视觉 + 性能
node tests/playwright/mobile.mjs       # 移动端设备仿真
node tests/playwright/gameplay.mjs     # 可玩性 9 项功能测试
node tests/playwright/reference.mjs    # 与 Cycles 参考图同机位对比
node tests/playwright/device.mjs       # Android 真机性能（需连实体设备）
node tools/validate_scene.mjs          # 资产契约校验（8 项）

# 3) Android APK（需要 Android SDK + JDK）
node tools/build_apk.mjs               # build_web → cap sync → gradlew assembleDebug
node tools/verify_apk.mjs              # 校验包信息 / 载荷完整性 / 签名
```

## 原开发环境实测数据（Intel Iris Xe 核显 / Chrome / 1280×720 / medium）

| 指标 | 数值 |
| --- | --- |
| FPS | **59.9**（帧时间 p50 16.7 ms / p95 16.7 ms） |
| Draw Call | 77 中位（区间 46 – 90） |
| 三角面 | 201k 中位（区间 132k – 222k） |
| 距离淡出剔除掉的实例 | 656 中位（场景实例共 1,184 个） |
| 纹理内存 | 55 MB（PNG 回退口径）/ **6.8 MB**（ASTC 口径） |
| 引擎就绪 | 1.7 – 5.1 s |
| 移动端仿真 | Pixel 5 / iPhone 13 / iPad mini 均 **59.9 FPS**（源码树与 APK 载荷一致） |
| 与 Cycles 参考图（俯视全景） | 平均绝对差 **14.77**，直方图相似度 **0.689** |
| Android APK | **14.25 MB**（`com.mossroute.game`，minSdk 26 / targetSdk 37，V2 调试签名） |

细节见 [docs/PERFORMANCE.md](docs/PERFORMANCE.md)。

## 操作

| 键位 | 作用 | 触屏 |
| --- | --- | --- |
| `W` / `↑` | 油门 | 右下「油」按钮 |
| `S` / `↓` | 刹车 / 倒车 | 右下「刹」按钮 |
| `A` `D` / `←` `→` | 转向 | 左下虚拟摇杆（横拖） |
| `空格` | 手刹（甩尾） | — |
| `R` | 回到集散点 | — |
| `C` | 切换跟随 / 驾驶位视角 | — |
| `Q` / `E` | 降低 / 提高画质 | — |
| `P` | 暂停 | — |

玩法：到**集散点**停下装货 → 开到发光圆环标记的**收货点**停下卸货 → 循环，计分看用时与单量。

## 目录结构

```
MossRoute/
├── blender/                Blender Python 资产生成（程序化几何 / 材质 / 烘焙 / 导出 / 参考渲染）
│   ├── build_scene.py      命令行入口
│   ├── mssr/               style · terrain · vehicle · flora · rocks · props · water · export …
│   └── verify_export.py    导出产物自检（高度图与网格一致性）
├── engine/                 自研 WebGL2 引擎
│   ├── core/               math · gl · gltf · textures
│   └── render/             renderer · materials · shaderlib · shaders/*.glsl
├── game/                   玩法层
│   ├── main.js             装配与主循环
│   ├── physics/            vehicle（悬挂/抓地/载重/坡度）· terrain（高度场采样）
│   ├── world/level.js      关卡布局与任务系统
│   ├── render/             scene（资产装配 + 程序化回退）· camera · procedural
│   └── ui/                 input（键鼠触屏）· hud
├── web/                    index.html + styles.css + 触屏 UI
├── android/                Capacitor 原生工程（Gradle 工程 + assets/public 载荷）
├── tools/                  serve.cjs · pipeline.mjs（剪枝/合并/LOD/ASTC）· build_web.mjs
│                           validate_scene.mjs（契约校验）· package.mjs（交付打包）
│                           build_apk.mjs（构建 APK）· verify_apk.mjs（校验 APK）
├── tests/playwright/       自动化驱动（截图 / 性能 / 移动端仿真 / 可玩性 / 参考图对比 / 真机）
├── assets/scene/           运行时资产（由 Blender 导出 + 流水线加工）
├── assets/reference/       Cycles 参考渲染（视觉基准，附机位参数）
└── docs/                   开发文档
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/ASSET_CONTRACT.md](docs/ASSET_CONTRACT.md) | Blender → 引擎的唯一接口契约 |
| [docs/PIPELINE.md](docs/PIPELINE.md) | 高精度场景 → 低成本实时的完整流水线 |
| [docs/ENGINE.md](docs/ENGINE.md) | 渲染器架构、材质系统、渲染管线 |
| [docs/GAMEPLAY.md](docs/GAMEPLAY.md) | 车辆物理、地面手感、任务系统 |
| [docs/MOBILE.md](docs/MOBILE.md) | 触屏操控、分辨率自适应、画质分级、Capacitor 打包 |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | 实测性能数据与优化记录 |

## 现状

- ✅ 引擎链路全通：自研 WebGL2 渲染器 + 材质/实例化/剔除/阴影/探针/后期
- ✅ Blender 资产流水线：`blender/` 17 个 Python 模块程序化生成地形/车辆/植被/道具/水，
      烘焙 albedo/normal/ORM/光照贴图，导出 glTF + 旁路数据，Cycles 出两张参考图
- ✅ 资产转换流水线：孤儿剪枝 + BIN 紧凑化 + 静态合并 + LOD + 贴图降分辨率 + ASTC 压缩
- ✅ 可玩关卡：环形土路 + 溪流 + 4 个配送点，任务闭环（取货 → 送达 → 计分），
      碰撞体 122 个由 Blender 场景导出
- ✅ 车辆手感：转向、悬挂、抓地、载重、坡度、分地面摩擦
- ✅ 植被与剔除：1,184 个实例化植被按距离渐隐并逐实例剔除（低/中/高画质分别保留
      247 / 474 / 623 簇草），阴影通道同步偏移与淡出
- ✅ 自适应画质：动态分辨率（0.5 ~ 1.0）按帧时间自动升降档，带冷静期避免抖动
- ✅ 自动化：Playwright 驱动、截图、性能采样、同机位参考图对比（可玩性 9/9、契约 8/8）
- ✅ **Android 原生封装**：Capacitor 9 工程已落地，`tools/build_apk.mjs` 一键产出
      14.25 MB 的可安装 APK（`tools/verify_apk.mjs` 逐项校验包信息 / 载荷 / 签名）
- ✅ 真机测试台：`tests/playwright/device.mjs` 通过 WebView 的 DevTools 通道直连引擎，
      插上手机即可读真机帧率与各画质档指标
- 🔄 视觉对齐：实时渲染与 Cycles 参考图同机位平均差 14.77 / 直方图相似度 0.689，
      剩余差异主要是无 GI、远景 mip 平均化与亚像素植被的渲染方法差异
- ⏳ 真机实测数据：构建机未连安卓手机，且 Windows 11 家庭版无 Hyper-V/WHPX，
      模拟器无法硬件加速 —— 需在有实体设备的机器上跑 `tests/playwright/device.mjs`（见 docs/MOBILE.md）
