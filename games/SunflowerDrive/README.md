# 向日葵公路 2D

[在线游玩](https://lianbinkyle.github.io/game/games/SunflowerDrive/%E5%90%91%E6%97%A5%E8%91%B5%E5%85%AC%E8%B7%AF.html) · [游戏大厅](https://lianbinkyle.github.io/game/) · [原创代码许可 · MIT](LICENSE) · [素材与依赖](../../NOTICES.md)

![向日葵公路 2D 游戏画面](../../arcade/covers/SunflowerDrive.jpg)

## 选择旅程

2D 版自动前进，左右键或 A、D 换道，上下键调速。E 切换开车与步行，空格暂停，R 从最近一站重试。触屏可以滑动换道。两条路线分别收集向日葵和枫叶。详见 [操作与存档](使用说明.md) 和 [油画素材说明](素材说明.md)。

想自由转向、倒车、环视或离车徒步，可以试试独立的 [3D 版](3D/)。两版的操作方式和存档独立。

## 重新打包

开发时用静态服务器打开本目录的 `index.html`。生成离线文件需要 Python、Chrome 和 Playwright。在此目录执行 `python -m pip install playwright`，然后运行 `python dev/pack.py`。打包脚本通过 Chrome 将六张 PNG 编码为 WebP，嵌入字体和脚本，写出 `向日葵公路.html`。
