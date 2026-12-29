# 远汐航线

[在线游玩](https://lianbinkyle.github.io/game/games/%E8%BF%9C%E6%B1%90%E8%88%AA%E7%BA%BF.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · MIT](LICENSE) · [素材与依赖](../../NOTICES.md)

![远汐航线 游戏画面](../../arcade/covers/FarTide.jpg)

## 试航

从起点出发，按顺序穿过六道浮标门抵达港湾。先对准下一对浮标再加速，急转弯前松开油门。切换载具时保留航向、油门与航线进度。

| 操作 | 功能 |
| --- | --- |
| W / S，A / D | 加减速、转向，也能使用方向键和触屏按钮 |
| V，数字 1 至 6 | 打开船坞或直接换船 |
| C，M | 切换镜头、开关声音 |
| 空格、P 或 Esc | 暂停或继续 |
| R | 重新出发 |

## 开发

运行 `npm ci`、`npm run build`，输出上级目录的 `远汐航线.html`。用本机 Chrome 运行 `node offline.cjs` 检查断网加载、重试、航线进度和触屏操作。`game.js` 管理航行与浮标，`fleet.js` 生成载具，`dock.js` 负责船坞，`motor.js` 合成引擎和尾流声。
