# 蟹潮渔屋

[在线游玩](https://lianbinkyle.github.io/game/games/CrabTide/%E8%9F%B9%E6%BD%AE%E6%B8%94%E5%B1%8B.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · MIT](LICENSE) · [素材与依赖](../../NOTICES.md)

![蟹潮渔屋 游戏画面](../../arcade/covers/CrabTide.jpg)

## 从第一钩到第一笔订单

点击「开始经营」。A、D 转动吊臂，W、S 伸缩，把钩子放到鱼群上方后按空格。咬钩时按 ↑ 提竿，按住 ↑ 或 Shift 收线，松开放线。尽量让张力停在绿色区。进入红区就松手，避免断线。

- 按 E 卖鱼，数字键 1 至 3 交付对应订单。注意当天潮位和天气，收工时选择升级。
- 螃蟹靠近时按 F 敲铃，也可以用吊钩砸晕。铁桶蟹要砸两下，耳罩蟹不怕铃。
- B 看图鉴，P 暂停，M 切换声音。鼠标拖动旋转，滚轮缩放。进度保存在这个浏览器中，五天结算后可以继续无尽模式。

## 开发

在本目录执行 `npm ci` 和 `npm run build`，输出 `蟹潮渔屋.html`。`npm run dev` 生成未压缩版本。`src/config.js` 管理鱼种、潮汐、难度和每日事件，`src/game.js` 管理订单与存档，`src/world/` 和 `src/entities/` 负责场景和角色。
