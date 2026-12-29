# MossRoute 移动端方案

## 1. 触屏操控

`game/ui/input.js` 同时处理键盘与触屏，输出统一的 `{throttle, brake, steer, handbrake}`。

- **左下虚拟摇杆**（`#touch-stick`）：手指在摇杆盘内按下 → 记录中心；
  **横向拖动 = 转向**（±1），**纵向拖动 = 油门/刹车**（上推加油、下拉刹车）。
  同时支持鼠标（桌面调试）与触摸。
- **右下双踏板**：`#touch-throttle`（油）/ `#touch-brake`（刹），按住生效。
- 触屏 UI 由 `matchMedia('(pointer: coarse)')` 自动启用，也可用
  `MCR.debug.setTouchUI(true/false)` 强制切换（自动化测试用）。
- 所有控件 `touch-action: none`，避免浏览器手势抢事件；按压态有缩放反馈。

## 2. 分辨率自适应

`engine/render/renderer.js` 的 `resize()`：

```
dpr        = min(window.devicePixelRatio, quality.maxPixelRatio)   // 低 1.0 / 中 1.25 / 高 2.0
renderSize = cssSize · dpr · quality.renderScale                   // 低 0.60 / 中 0.80 / 高 1.00
canvas.width/height = renderSize
```

- 渲染分辨率与 CSS 尺寸解耦：低档位下 1080p 手机实际只渲染约 60% 像素，
  再由 FXAA（高档）/ 色调映射后的柔和画面掩盖，视觉损失可接受而帧率大幅提升。
- `window.resize` 与 `visualViewport` 变化都会触发重算。
- HUD 用 `env(safe-area-inset-*)` 适配刘海与手势条。

## 3. 画质分级

见 [ENGINE.md §7](ENGINE.md)。运行时按 `hardwareConcurrency` / `deviceMemory` / 移动端 UA
自动选档，玩家可用 `Q`/`E` 或 `MCR.debug.setQuality()` 切换。

| 档位 | 渲染缩放 | 阴影 | 泛光 | 景深 | FXAA | 探针 | 实例 | 像素比上限 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 低 | 0.60 | 1024 | 关 | 关 | 关 | 64 | 40% | 1.0 |
| 中 | 0.80 | 1536 | 开 | 开 | 开 | 96 | 70% | 1.25 |
| 高 | 1.00 | 2048 | 开 | 开 | 开 | 128 | 100% | 2.0 |

## 4. 纹理格式兼容

构建期用 ASTC Encoder 生成 `.astc`，同时保留 PNG。运行时按能力探测顺序回退：

```
WEBGL_compressed_texture_astc → WEBGL_compressed_texture_etc → EXT_texture_compressed_bptc
→ WEBGL_compressed_texture_s3tc → 原始 PNG
```

`engine/core/textures.js` 的 `TextureLibrary` 通过 `textures/index.json` 解析逻辑名到实际文件，
`.astc` 容器头自行解析（magic `0x13ABA15C` + 块尺寸），用 `compressedTexImage2D` 直接上传。

## 5. Capacitor 封装

```powershell
npm.cmd install @capacitor/core @capacitor/cli @capacitor/android \
                @capacitor/splash-screen @capacitor/status-bar
node tools/build_web.mjs          # 产出 dist/（index.html + engine/ + game/ + assets/）
node tools/build_apk.mjs          # 一键：build_web → cap sync → gradlew assembleDebug
```

- `capacitor.config.json`：`webDir = "dist"`，`appId = com.mossroute.game`，
  状态栏/启动屏配色与游戏一致（`#14180f`），`androidScheme = https`（避免明文流量限制）。
- `tools/build_web.mjs` 负责把 `web/ engine/ game/ assets/scene/` 汇总到 `dist/`，
  并输出 `build-manifest.json`（文件数与体积清单）。
- `tools/build_apk.mjs` 串起整条链路：构建 web 发行包 → `cap sync android` →
  `gradlew assembleDebug` → 打印 APK 路径、体积与 `aapt2 dump badging` 摘要。

### 5.1 发行包瘦身

`tools/build_web.mjs` 会跳过三类**运行时用不到**的资源：

| 排除项 | 体积 | 原因 |
| --- | --- | --- |
| `assets/scene/textures/src/**` | 25.4 MB | 降分辨率之前的高分辨率原图，解析式生成、随时可由 `blender/build_scene.py` 再生，运行时也不读 |
| `*.orig` | 8.8 MB | 流水线加工前的备份副本（`level.bin.orig` / `level.gltf.orig`） |
| `assets/scene/textures/_*.astc` | 1.0 MB | 编码验证时留下的实验产物，`textures/index.json` 里没有引用 |

打包后 `dist/` 从 61.88 MB 降到 **26.67 MB**（195 个文件），
APK 体积随之控制在 30 MB 以内（见第 7 节的性能守护目标）。

### 5.2 原生工程的 SDK 版本

Capacitor 9.2.1 生成的 `android/variables.gradle` 默认写的是
`compileSdkVersion = 37 / targetSdkVersion = 37`，**本项目保持这个默认值不改**。

踩过的坑：中途曾把它压到 36，结果 `checkDebugAarMetadata` 直接失败 ——

```
Dependency 'androidx.core:core-ktx:1.19.1' requires libraries and applications
that depend on it to compile against version 37 or later of the Android APIs.
:app is currently compiled against android-36.
```

所以正确做法是**把平台 37 装上**，而不是降版本：

- Google 仓库里的平台包名带小版本：`platforms;android-37.0` → `platform-37.0_r02.zip`；
- AGP 的 `compileSdk = 37` 会解析到 `platforms/android-37.0`，
  工具链安装时把同一份内容同时放到 `platforms/android-37` 与 `platforms/android-37.0`
  两个目录名，两种解析方式都能命中；
- `build-tools` 同样要 37（`build-tools_r37_windows.zip`）。

### 5.3 APK 实测产物

`node tools/build_apk.mjs` 的产出（debug 包，可用 `adb install` 直接安装）：

| 项 | 值 |
| --- | --- |
| 产物 | `android/app/build/outputs/apk/debug/app-debug.apk` |
| 体积 | **14.25 MB**（目标 < 30 MB ✓） |
| 包名 / 版本 | `com.mossroute.game` / versionCode 1 · versionName 1.0 |
| 应用名 | 苔径速运 |
| minSdk / targetSdk | 26 / 37 |
| compileSdk | 37 |
| 权限 | `INTERNET`、`DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` |
| 签名 | V2 调试签名（`CN=Android Debug`） |
| 条目数 | 652 |
| 纹理 | ASTC 73 张 + PNG 73 张（双份，运行时按能力探测回退） |

`node tools/verify_apk.mjs` 会把上面这些逐项核对一遍，
同时检查载荷完整性（引擎、着色器、场景资产、网格、纹理索引、`classes.dex`、
`AndroidManifest.xml` 是否齐全）以及有没有混进 `.orig` / `textures/src` 这类非运行时资源。

> APK 里带的是 **ASTC 优先** 的纹理目录：本机没有 ASTC 硬件时运行时自动回退 PNG，
> 但真机（Adreno / Mali 近几代都支持 ASTC）会直接命中 `.astc`，
> 纹理显存从 55 MB 降到约 6.8 MB。

### 5.4 工具链（不污染系统）

`tools/build_apk.mjs` 按以下顺序定位工具链：

1. 环境变量 `ANDROID_HOME` / `ANDROID_SDK_ROOT` + `JAVA_HOME`
2. 项目同级的便携工具链 `../_androidtoolchain/`（`android-sdk/` + `jdk21/`）
3. 系统 PATH

国内网络下有几个坑，已在脚本里绕开：

| 问题 | 现象 | 绕法 |
| --- | --- | --- |
| `dl.google.com` 极慢 | 实测 0.06 MB/s，且下载中途 `Peer disconnected` | 组件改从 `mirrors.cloud.tencent.com/AndroidSDK/` 直链下载（实测 8.1 MB/s，快 38 倍），用 `curl -C -` 断点续传 |
| `sdkmanager` 被新版 cmdline-tools 废弃 | 新版 `sdkmanager.bat` 只是转发给需要另行下载的 `android` CLI，下载同样会断连 | 绕过 sdkmanager，直接下 `platform-*.zip` / `build-tools_*.zip` / `platform-tools_*.zip` 解压到约定目录 |
| 手工装的包 AGP 认不出 | 缺 `package.xml`（sdkmanager 写的完整元数据），AGP 会认为「没装」并自己去 dl.google.com 下载 —— 那条链路拿到的是反爬页面，报 `Archive is not a ZIP archive` | 从仓库 XML 里把对应的 `<remotePackage>` 转成 `<localPackage>` 写进包目录 |
| 许可文件缺失 | 报 `License for package Android SDK Platform 37.0 not accepted` | 直接写标准的 `<sdk>/licenses/android-sdk-license` hash 文件 |
| Gradle wrapper 拿到反爬页面 | 镜像对「整包 GET」返回 JS 挑战页，报 `is no valid zip file` | 用 `curl` 先把发行包装进 wrapper 缓存目录，并把 `distributionSha256Sum` 固定下来，wrapper 就只解压不联网 |
| Maven / AGP 依赖拉不动 | `google()` / `mavenCentral()` 直连超时 | 独立的 `GRADLE_USER_HOME` + `init.gradle` 把仓库改写到阿里云镜像 |



## 6. 性能守护

- 引擎内建 `stats`：FPS、帧时间 p50/p95、Draw Call、三角面、实例数、纹理内存、着色器程序数
- 暴露为 `window.MCR.debug.getStats()`，自动化测试直接采样
- 建议接入**动态降档**：连续 2 秒 p50 帧时间 > 33 ms（<30FPS）则自动降一档画质，
  连续 5 秒 < 14 ms（>70FPS）且未手动锁定则升一档

## 7. 真机测试

### 7.1 自动化：一条命令测完一台手机

`tests/playwright/device.mjs` 会完成「安装 APK → 启动应用 → 通过 WebView 的
DevTools 通道直连引擎 → 逐档画质采样 → 行驶状态采样 → 截图 → 出报告」全流程：

```powershell
node tests/playwright/device.mjs --apk android/app/build/outputs/apk/debug/app-debug.apk
node tests/playwright/device.mjs --list          # 只列出已连接设备
```

原理：`capacitor.config.json` 里开了 `webContentsDebuggingEnabled`，
应用起来后 WebView 会暴露 `localabstract:webview_devtools_remote_<pid>`，
用 `adb forward` 把这个抽象 socket 转到本机端口，再用原生 CDP 协议
`Runtime.evaluate` 直接读引擎内的 `window.MCR.debug.getStats()`，
拿到的就是**真机上的真实渲染指标**，而不是浏览器模拟值。

产物：`tests/perf/device.json`（设备信息 / WebGL 能力 / 三档画质 / 行驶采样）
与 `tests/screenshots/device-android.png`（设备截图）。

手机需开启「USB 调试」；也支持无线调试，先 `adb connect <手机IP>:5555`。

### 7.2 人工测试清单

- [ ] 中端 Android（Mali-G57 / Adreno 618 级）与低端机（Adreno 506）各一台
- [ ] iPhone SE（375×667）与 iPhone 13 各一台
- [ ] 横屏 / 竖屏切换、后台切前台、来电中断
- [ ] 连续游玩 20 分钟观察发热与降频
- [ ] 安装包体积与首次进入时间（目标 < 30 MB，首屏 < 3 s）

### 7.3 当前状态

| 项目 | 状态 |
| --- | --- |
| APK 构建链路 | ✅ 已打通，`node tools/build_apk.mjs` 可直接产出可安装的 debug 包 |
| 真机性能采样脚本 | ✅ `tests/playwright/device.mjs` 已就绪（需连接实体设备） |
| 实体设备实测数据 | ⏳ **待补**：构建机未接手机，且 Windows 11 家庭版无 Hyper-V/WHPX，模拟器无法硬件加速 |
| 移动端仿真（浏览器设备仿真） | ✅ Pixel 5 / iPhone 13 / iPad mini 均 59.9 FPS |
| APK 内载荷的仿真复测 | ✅ 对 `dist/`（打进 APK 的那一份）跑同一套设备仿真 |

