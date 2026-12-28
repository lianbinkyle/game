# 苔间邮路 · Moss Post

[在线游玩](https://lianbinkyle.github.io/game/MossPost/www/index.html) · [下载离线 HTML](https://raw.githubusercontent.com/lianbinkyle/game/main/MossPost/release/MossPost.html) · [下载 Android 测试包](https://raw.githubusercontent.com/lianbinkyle/game/main/MossPost/release/MossPost.apk) · [画面对照](https://lianbinkyle.github.io/game/MossPost/qa/compare.html)

![运输车驶上苔溪木桥的实时游戏画面](qa/mobile-stream.png)

本目录下的原创代码、模型、纹理与其他原创素材按 [MIT 许可证](LICENSE) 开源。第三方组件保留[各自的许可证](licenses/)。本授权仅适用于 MossPost，不涉及仓库中的其他游戏。

这是一个面向横屏的原创微缩运输游戏原型。当前关卡长约 36 个世界单位。黄色小货车从苔地邮站出发，经木桥抵达溪畔花房，再把最后一件包裹送到蕨叶小屋。初始已经装好三件货。完成后可以重开，尝试无碰撞送达。

## 直接玩

- 在电脑上用支持 WebGL2 的 Chrome 或 Edge 打开 [独立版](release/MossPost.html)。页面内嵌代码和资源，离线运行。开发目录下的 www/index.html 需要 HTTP 服务。
- [Android 原型包](release/MossPost.apk) 采用原生 WebView，最低 Android 8，目标 Android 15，需要支持 WebGL2 的系统 WebView 和 OpenGL ES 3.0。使用本地测试签名，未上架。没有请求网络权限。
- 暂停菜单可以切换晴天和细雨、辅助转向、性能显示以及自动、省电、均衡、精细四档设置。默认开启辅助转向。关闭后由玩家自行控制转角，路沿仍会限制行驶范围。

| 动作 | 触屏 | 键盘 |
| --- | --- | --- |
| 前进 | 长按右下金色箭头 | W 或 ↑ |
| 刹车、倒车 | 长按向下箭头 | S 或 ↓ |
| 转向 | 左下两个箭头，可与油门同时按 | A、D 或 ←、→ |
| 停车交付 | 到站松开油门，点击交付包裹 | 空格刹车，到站后空格交付 |
| 回正 | 右上回转箭头 | R |
| 暂停和继续 | 右上暂停 | P 或 Esc |

进入站点 1.65 个单位范围，速度低于 0.74 单位/秒即可签收。花房收走两件，载重参数从 38 降至 14，第二段加速更快。高速碰撞路沿会扣货物完好度。方向标记显示前方道路上的引导点，距离数字给出到目标的直线距离。到站区有限速，按住油门也会在站点末端停下。

## 看成品和过程

- [Blender 工程](art/MossPost.blend) 内嵌两张 1536 × 3072 地表纹理，打开后按 F12 使用 Cycles 渲染。
- [Cycles 参考图](art/reference.png) 与 [实时截图](qa/realtime.png) 对应同一出发点。打开 [拖动对照页](qa/compare.html) 比较优化前后。此页面依赖相邻的 art 和 qa 图片。
- [触屏过桥](qa/mobile-stream.png)、[第一站](qa/mobile-arrival.png)、[雨天卸货](qa/mobile-rain.png)、[结算](qa/mobile-delivered.png) 和 [性能叠层](qa/mobile-telemetry.png) 均来自 Playwright 运行。游戏不加载参考图、截图或任何视频。
- [机器可读测试摘要](qa/summary.json) 含运行结果、性能统计、文件 SHA-256 和图像误差。[每种模型的三角形数](art/triangle-counts.json) 按高模、近景、可选远景排列。

## 本次实测和边界

测试使用 Windows、Chrome 159、Intel Iris Xe、ANGLE D3D11 和 RGBA8 兼容纹理。两次都从单文件 HTML 启动，完成两站签收、天气切换、结算和重开，之后单独验证关闭辅助转向、手动左转、倒车、回正与画质切换。触屏模拟用 Chrome DevTools Protocol 派发触摸按下与松开。两轮 WebGL 错误码均为 0。

| 条件 | 桌面均衡 | 触屏模拟省电 |
| --- | ---: | ---: |
| 分辨率 | 1200 × 750 | 844 × 390 |
| 首帧提交耗时 | 511 ms | 615 ms |
| 平均帧间隔 | 16.67 ms | 16.67 ms |
| P95 帧间隔 | 16.80 ms | 16.80 ms |
| 峰值提交三角形 | 271,363 | 187,713 |
| 峰值 Draw Call | 57 | 57 |
| 估算纹理含离屏缓冲 | 32.20 MiB | 24.84 MiB |

首帧从 game.js 开始执行计到第一次提交绘制，未包含系统启动 WebView 和解析内嵌数据的时间。帧间隔取 requestAnimationFrame，保留最后 600 个有效样本，统计时去掉开头 3 个，暂停时不采样。结果反映约 60 Hz 的桌面刷新，不能推断手机 GPU 耗时。三角形和调用次数由绘制入口计数，包含实例、阴影和后处理。内存按纹理尺寸、格式、mip 和深度缓冲估算，未计驱动对齐、浏览器交换链、网格、JS 堆与图片解码临时内存。

本机 ADB 没有连接设备，Android 安装、真机稳定 30 FPS、60 FPS 档位、温升、WebView 兼容性和 ASTC 硬件采样均待真机验证。APK 已通过压缩包完整性、DEX 存在性、内嵌网页一致性、v2 和 v3 签名校验。两个包是调试原型，随包不分发签名私钥。

目前只有一条短路线、两站和两种手动切换的天气。画面以微缩模型为目标，近看仍能发现低面数叶片和材质重复。植物会在远近景之间直接切换，水面使用静态全景探针和滚动扰动，无法实时映出卡车。车辆采用简化的轮地采样和弹簧，路沿与桥梁限制采用几何边界。没有刚体货物碰撞、开放世界、其他地图或 iOS 包。

## 复现构建

以下命令在项目根目录的 PowerShell 中运行。本次环境为 Blender 4.5.18 LTS、Python 3.12、Node 26、JDK 24 和 Android SDK 35。Node 包版本由 package-lock.json 固定。运行独立 HTML 无需安装这些开发工具。

~~~powershell
npm.cmd ci
python -m pip install numpy scipy pillow
python -m http.server 8080 --directory www --bind 127.0.0.1
~~~

访问 http://127.0.0.1:8080/ 。查询参数 q=1、q=2、q=3 分别选择省电、均衡、精细，省略 q 为自动。stats 显示计数，clean 隐藏界面。控制台 runInfo() 可读取位置、帧间隔、任务和绘制统计。

### 全量资源

~~~powershell
python tools/ground.py
D:\Blender\blender.exe -b --factory-startup -t 6 --python-exit-code 1 -P tools/studio.py
python tools/texture.py
node tools/pack.mjs
node tools/offline.mjs
~~~

1. ground.py 用带固定种子的多尺度噪声生成地面色彩、车辙、石粒、苔藓与高度差分切线法线。道路中心、溪流和高程函数也供 Blender 使用。地形范围 X 为 −14 至 14，Y 为 −16 至 40，Z 向上，车头指向局部 +Y。
2. studio.py 用 BMesh 构建车身、轮胎、窗框、包裹、邮筒、木桥、屋顶、花叶和不规则卵石。world.py 以固定种子布置链接实例。地表按 XY 生成无重叠 UV，采样为 169 × 337。保存高模工程后先渲染 1440 × 900 的 20 样本参考图，再隐藏车辆，输出 512 × 256 等距柱状环境探针，烘焙地表漫反射直接光和间接光、AO。UV 和法线贴图主要用于地面，其他物体使用顶点色、程序纹理与几何法线。未为每个道具独立烘焙高低模切线法线。
3. export.py 使用 Blender Decimate 生成自然物两级 LOD。货车、房子与桥保留原轮廓。若只改模型并希望跳过参考渲染与烘焙，在 Blender 命令后加 -- export。调整障碍或光源后仍建议重烘焙。
4. texture.py 保留原图到 art，滤除光照噪声并合成 illum，R 为压缩到低亮度区间的静态光，G 为 AO，B 保留蓝通道。运行时根据烘焙范围恢复直射权重。移动地面颜色为 1024 × 2048，法线为 768 × 1536。
5. pack.mjs 修复减面后退化的零法线，按包裹拆分子网格，使用 Meshoptimizer 的 reorderMesh 优化索引和顶点顺序。每顶点 20 字节，位置为三个 float32，法线为三个归一化 int8 和一个填充字节，RGB 与材质编号各占一个 uint8。索引用 uint16，mesh.json 给出字节偏移、顶点数、索引数。world.json 记录模型名、XYZ、绕 Z 轴角度和等比缩放。height.bin 是小端 float32 高程。仅重做网格可运行 node tools/pack.mjs --mesh。
6. mips.py 配合 ASTC Encoder 对每张纹理生成五级 6×6 压缩数据。每个 .astc 文件按从大到小串接五个带 16 字节头的标准 ASTC 数据块，自研加载器逐层上传。五张图净载荷共 2,499,776 字节。无扩展时使用 JPEG 或 PNG，生成 RGBA8 mip 链约占 21.33 MiB。两种资源都嵌入单文件。编码器默认走 Windows x64 SSE2，其他环境可设置 ASTCENC 为编码器路径。
7. offline.mjs 将 GLSL、图片、网格、JS 和样式内嵌到 HTML。Android 与桌面使用相同的页面。仅改 JS、GLSL、HTML 或 CSS 时直接运行这一阶段即可。

### 实时渲染与物理

renderer.js 仅依赖 gl-matrix 进行数学运算。按模型和 LOD 归组，用投影边界、距离、相机遮挡规则剔除实例。通过 VAO 和 drawElementsInstanced 绘制。每帧依次进行跟车正交深度阴影、离屏颜色深度和全屏处理。scene.vert 负责变换与植物摆动，scene.frag 包含金属、车漆、玻璃、木材、植被、苔石、地形和水面。screen.frag 结合深度近似屏幕空间接触遮蔽、邻域抗锯齿、景深、暗角和雨丝。省电、均衡、精细长边上限分别为 960、1344、1920，阴影边长分别为 512、1024、1536。自动模式初始均衡，平均间隔高于 36 ms 时降低分辨率和 LOD，低于 19 ms 时逐步恢复分辨率。

game.js 用 1/90 秒固定步长更新车辆。根据前后轮高差估计俯仰，左右轮高差估计侧倾，车体高度采用阻尼弹簧。轮距 1.12，轴距 1.344。转向使用单轨模型，侧向速度跟随抓地系数。泥土、木桥和苔藓的基础抓地系数分别为 1、0.81、0.52。雨天降低抓地，坡度和载重改变加速。车轮独立滚动，前轮根据输入转向。桥面使用与 Blender 桥板相同的余弦高度函数。新增地图需要同时更新 ground.py 与 game.js 中的道路函数、任务坐标、桥面和投影边界。

### Android

tools/apk.ps1 默认从 .sdk/android-35 读取平台，从 .sdk/android-15 读取解压后的 Windows Build Tools 35，从 .sdk/platform-tools 获取 adb。可使用已有的对应 SDK，或在接受适用 SDK 许可后用 python tools/sdk.py 分段下载 Google 官方 Windows 工具压缩包。路径不同可调整脚本开头的 build 和 android 变量。

~~~powershell
./tools/apk.ps1 -JavaHome D:\javajdk
.sdk\platform-tools\adb.exe devices -l
~~~

脚本调用 aapt2、javac、D8、jar、zipalign 和 apksigner。首次构建在 build 生成本地测试密钥。发行时需要另行配置持久的正式签名和版本号。Main.java 将本地页面放在硬件加速的 WebView 中，限制外部导航和网络访问，失焦后台暂停。

连接授权手机后，可在专用测试机上运行以下命令。若有同包名但不同签名的版本，Android 会拒绝覆盖。

~~~powershell
.sdk\platform-tools\adb.exe install -r release/MossPost.apk
.sdk\platform-tools\adb.exe shell am start -n studio.moss.post/.Main
~~~

建议记录设备、系统、WebView 版本和刷新率。打开性能显示，分别测试省电、均衡、精细和自动模式，核实纹理格式、冷启动、连续十分钟驾驶的帧间隔和发热降频。重点检查过桥与雨天帧耗、后台恢复以及连续多点触控。30 FPS 对应 33.33 ms，60 FPS 对应 16.67 ms。

### 自动化回归

~~~powershell
$env:CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
$env:GAME=([Uri](Resolve-Path release/MossPost.html).Path).AbsoluteUri
node tools/check.mjs mobile *> qa/mobile.log
node tools/check.mjs *> qa/desktop.log
python tools/verify.py
~~~

如果省略 GAME，测试会临时启动仅监听 127.0.0.1 的静态服务并加载 www。附加 smoke 参数只拍起点。verify.py 核验网格索引与法线、ASTC 各级长度、APK 与独立 HTML 一致性、通关状态和错误码。对照统计采用缩至 400 × 250 的 sRGB 图像，RGB 平均绝对差从首轮 0.210 降至 0.164。此指标受景深、相机与叶片摆动影响，只供同场景迭代参考。

### 第三方组件

运行时数学库 gl-matrix 的 MIT 许可附于 licenses。Meshoptimizer、ASTC Encoder 和 Playwright Core 只参与构建或测试，各自版本和许可见 package-lock.json、licenses 与相应 npm 包。模型、地貌和材质均由项目脚本生成。
