# 赤岩荒境

[在线游玩](https://lianbinkyle.github.io/game/games/%E8%B5%A4%E5%B2%A9%E8%8D%92%E5%A2%83.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · MIT](LICENSE) · [素材与依赖](../../NOTICES.md)

![赤岩荒境 游戏画面](../../arcade/covers/RedBasin.jpg)

在 Windows 上用 Chrome 或 Edge 打开上一级目录的 **赤岩荒境.html**。这个文件包含游戏代码和全部素材，可以单独复制与离线游玩。需要 WebGL 2 和键鼠。窗口失去焦点后会暂停。按 Esc 打开勘探手册，可以切换画质、音效、回营补给或开始新一轮探险。

## 第一次出发

1. 用 WASD 或方向键开车。松开油门减速，按空格刹停。沿营地前方的车辙去风蚀哨站，在旗杆附近停车，按住 E 校准仪器。
2. 按 M 看等高线与河道。浅色实线是车辙，虚线仅指向目标，遇到岩壁请绕行。点地图放置自定义航点，点侧栏可以追踪另一项调查。
3. 过河前按 Q 起飞，WASD 移动无人机，滚轮调高度。将准星对准水面看水深，E 标记浅滩，Q 收回。红白标杆之间的水通常较浅。深水持续 3.6 秒会导致发动机熄火。
4. T 降胎压，L 挂低速挡，Z 切换后驱和四驱，X 切换差速锁。泥里空转会让轮胎逐渐下陷。锁止差速器能增加牵引，但转弯半径也更大。
5. 拖动鼠标看向脱困方向，F 会优先选择前方岩石或树木，附近没有合适锚点时会部署地锚。再按 F 收缆。R 将车送回先前的安全位置。
6. 在裂谷之眼停车后，按 Q 起飞，将无人机保持在测站上空，向下滚动滚轮升至 45 米以上，再按住 E 扫描。在回声峡口停稳后按住 F 回收探头。
7. 五座主线测站都调查完即可结算，另外还有三处支线。主线和支线都可自由选择顺序。每个测站完成时补充部分燃油并恢复少量车况。营地可完全补给。
8. C 切换追尾、车顶和高位视角。拖动鼠标环视，滚轮调整镜头距离，H 隐藏或恢复界面。

游戏会定期将进度写入浏览器的本地存储。使用同一浏览器打开同一路径才便于续玩。移动文件、清除浏览器数据、无痕模式或禁用本地存储可能导致无法读档。

## 技术说明

这是原创单车单地图的实时 3D 游戏。地形采用程序化高度场，车辆以每秒 90 次的固定步长计算四个轮位接地高度、纵横坡、抓地、惯性和车身弹簧响应。泥地有下陷与轮迹效果，路面没有持久的体积变形。岩壁与树木用近似碰撞体，悬挂和侧翻属于简化模拟。

- world.mjs 定义地貌、任务与路线。
- drive.mjs 负责驾驶与救援。
- land.mjs、model.mjs 分别生成场景与越野车。
- game.mjs 和 view.html 负责游戏流程、镜头、音效和界面。
- 在本目录先运行 `npm ci`，再运行 `node build.cjs` 可重新打包。依赖 Three.js 0.160.0 和 esbuild。运行 `node roadtest.mjs` 可检查路线与车辆通行性。
- 本机浏览器测试依赖 playwright-core 与 Chrome。先运行 `node test.cjs play.txt` 测试驾驶与界面，再用 `node test.cjs check.txt` 测试分站交互。测试使用独立浏览器上下文。

## 素材

地表与天空来自 Poly Haven 的 CC0 资源 [Red Sand](https://polyhaven.com/a/red_sand)、[Rock Face](https://polyhaven.com/a/rock_face)、[Rocky Terrain](https://polyhaven.com/a/rocky_terrain)、[Kloppenheim 03 Pure Sky](https://polyhaven.com/a/kloppenheim_03_puresky)。Three.js 的 MIT 许可已随游戏内嵌。引擎和行驶声由 Web Audio 实时合成。
