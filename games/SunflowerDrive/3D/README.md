# 向日葵公路 3D

[在线游玩](https://lianbinkyle.github.io/game/games/SunflowerDrive/3D/%E5%90%91%E6%97%A5%E8%91%B5%E5%85%AC%E8%B7%AF3D.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · ISC](LICENSE) · [素材与依赖](../../../NOTICES.md)

![向日葵公路 3D 游戏画面](../../../arcade/covers/Sunflower3D.jpg)

## 旅行路线

驾驶小车穿过四道彩旗，避开路障，沿途收集 20 朵向日葵。按 E 下车，跟随指针走进秋林，绕过或跳过横木，寻找 16 片枫叶和四处检查点。返回车旁按 E 上车。两条路线都完成后仍可探索。

| 操作 | 驾驶 | 步行 |
| --- | --- | --- |
| WASD 或方向键 | 前进、刹车倒车、转向 | 移动 |
| 空格 | 手刹 | 跳跃 |
| Shift | — | 奔跑 |
| 拖动、滚轮 | 环视、缩放 | 环视、缩放 |
| V、C | 切换视角、镜头归位 | 切换视角、镜头归位 |

触屏可按住方向键和踏板，滑动画面环视。P 暂停，R 重试，M 切换声音。与 [2D 版](../) 相比，这个版本需要 WebGL 2 和浏览器硬件加速。

## 开发

在当前目录运行 `npm ci` 和 `npm run build`，生成开发页使用的 `bundle.js` 和可离线运行的 `向日葵公路3D.html`。入口在 `src/main.js`，操控在 `src/controls.js`，地景和模型见 `src/environment.js`、`src/places.js`、`src/models.js`。

[完整操作、地图图例与存档说明](使用说明.md)
