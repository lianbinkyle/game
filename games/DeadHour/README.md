# 日落尸潮

[在线游玩](https://lianbinkyle.github.io/game/games/%E6%97%A5%E8%90%BD%E5%B0%B8%E6%BD%AE.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · MIT](LICENSE) · [素材与依赖](../../NOTICES.md)

![日落尸潮 游戏画面](../../arcade/covers/DeadHour.jpg)

## 逃生指南

点击「开始逃生」，沿第七大道向上跑，在日落前抵达绿色避难所。车辆之间的缺口可以通行。听到某侧传来的嘶吼时，向另一侧绕开。失败后从街区检查点重试。

- 方向键或 WASD 移动，支持斜向跑动。按住空格减速并拉远视野，提前观察埋伏。
- 手机使用摇杆和「查看」键。Esc 暂停，右上角可以静音或全屏。

## 开发

安装 Node.js 后直接运行 `node build.cjs`。脚本先用 `assets/` 下的三张 PNG 和两段音频生成 `media.js`，再写出上级目录的 `日落尸潮.html`。运行时不需要下载外部媒体。`game.js` 控制状态和追逐，`graphics.js` 和 `street.js` 绘制街区。美术来源与提示词见 [art-prompts.md](art-prompts.md)。测试脚本需要 Python、Playwright 和 Chrome。
