# MossRoute 自动化测试

本目录是用 Playwright 驱动的**真实浏览器**自动化测试：拉起静态服务器 → 打开游戏 →
等待引擎就绪 → 模拟玩家驾驶 → 截图 → 采集性能 → 与 Blender Cycles 参考图做像素差异对比。

## 前置

- Node ≥ 18（本机 v26.7.0）
- 已安装 npm 依赖：`npm.cmd install`
- 本机已装 **Chrome 或 Edge**（脚本用 `channel: 'chrome'`，失败自动回退 `msedge`），
  **不需要**下载 Playwright 自带浏览器。

## 运行

```powershell
# 桌面端完整流程（截图 + 性能 + 参考图对比）
node tests/playwright/run.mjs --port 8787 --viewport 1280x720 --dsf 2

# 移动端仿真（触屏 + 多设备视口）
node tests/playwright/mobile.mjs --port 8790
```

常用参数：`--port`（起始端口，被占用自动 +1）、`--viewport WxH`、`--dsf`（deviceScaleFactor）、
`--timeout`（引擎就绪等待秒数，默认 90）、`--headed`（有头模式）、`--url`（指定页面）。

## 产物

| 路径 | 内容 |
| --- | --- |
| `tests/screenshots/*.png` | 关键画面截图（初始/行驶/转向/制动/三种画质/触屏 UI） |
| `tests/perf/latest.json` | 结构化指标：FPS 分位、帧时间分位、Draw Call、三角面、纹理内存、加载耗时 |
| `tests/perf/report.md` | 人读报告 |
| `tests/perf/mobile.json` | 移动端各设备的帧率与分辨率自适应数据 |

## 引擎调试接口约定

测试通过 `window.MCR.debug` 与游戏通信，引擎未实现对应方法时脚本会**优雅降级**
（记录 `available:false` 并继续跑完其余步骤）：

| 方法 | 说明 |
| --- | --- |
| `MCR.ready` | 布尔，就绪后置 true |
| `MCR.debug.getStats()` | `{ fps, frameMs, drawCalls, triangles, textureBytes, programs, instances }` |
| `MCR.debug.setInput({throttle, brake, steer, handbrake})` | 直接写入输入状态 |
| `MCR.debug.teleport(x, z)` | 瞬移到世界坐标 |
| `MCR.debug.setQuality('low'\|'medium'\|'high')` | 切换画质分级 |
| `MCR.debug.setTouchUI(bool)` | 开关触屏 UI |
| `MCR.debug.capabilities()` | 返回当前渲染后端/压缩纹理格式等信息 |

## 故障排查

- **引擎未就绪**：脚本会保存 `tests/screenshots/99-failure.png` 并以非零码退出，
  同时把浏览器控制台错误写进 `tests/perf/latest.json` 的 `errors`。
- **端口占用**：服务器会自动 +1 重试（最多 10 次），实际端口会打印在 `listening on ...`。
- **残留进程**：脚本在 `finally` 中关闭浏览器并 `taskkill /T /F` 服务器进程树。
- **WebGL2 不可用**：脚本会先在空白页探测 WebGL2，再决定是否换用 Edge；
  软件渲染回退靠 `--enable-unsafe-swiftshader`。
