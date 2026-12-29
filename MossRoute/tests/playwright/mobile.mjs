/**
 * MossRoute — 移动端仿真测试
 *
 * 用 Playwright 设备描述（触屏 + 移动视口）跑一遍核心流程：
 * 触屏操控、分辨率自适应检查、画质分级切换、帧率与内存。
 *
 * 用法：node tests/playwright/mobile.mjs [--port 8787]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseArgs } from './lib/cli.mjs';
import { launchBrowser } from './lib/browser.mjs';
import { startStaticServer } from './lib/server.mjs';
import { waitForReady, getStats, setInput, setQuality, setTouchUI } from './lib/engine.mjs';
import { sleep, percentile, round, formatBytes } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PERF_DIR = path.join(ROOT, 'tests', 'perf');
const SHOT_DIR = path.join(ROOT, 'tests', 'screenshots');

const DEVICES = [
  { name: 'pixel5', viewport: { width: 393, height: 851 }, dsf: 2.75 },
  { name: 'iphone13', viewport: { width: 390, height: 844 }, dsf: 3 },
  { name: 'ipad-mini', viewport: { width: 768, height: 1024 }, dsf: 2 },
];

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(PERF_DIR, { recursive: true });
  await mkdir(SHOT_DIR, { recursive: true });

  const results = [];
  // --root 可以指向 dist/（Capacitor 打进 APK 的那一份载荷），
  // 这样测的就是真正装进手机里的东西，而不是源码树。
  const siteRoot = opts.root ? path.resolve(ROOT, opts.root) : ROOT;
  const server = await startStaticServer({
    scriptPath: path.join(ROOT, 'tools', 'serve.cjs'),
    root: siteRoot,
    port: opts.port,
  });
  const url = opts.url || `http://127.0.0.1:${server.port}/${opts.root ? '' : 'web/'}index.html`;
  console.log(`[mobile] 站点根 ${siteRoot}`);

  let browser = null;
  try {
    const launched = await launchBrowser({ headless: !opts.headed });
    browser = launched.browser;

    for (const device of DEVICES) {
      const entry = { device: device.name, viewport: device.viewport, dsf: device.dsf, errors: [] };
      const context = await browser.newContext({
        viewport: device.viewport,
        deviceScaleFactor: device.dsf,
        hasTouch: true,
        isMobile: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Mobile MossRouteTest',
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => entry.errors.push(e.message));

      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const ready = await waitForReady(page, { timeoutMs: opts.timeout * 1000 });
      entry.ready = ready.ok === true || ready.ready === true;
      entry.readySignal = ready.signal;
      entry.readyMs = ready.elapsedMs;

      if (entry.ready) {
        // 分辨率自适应：canvas backing store 与 CSS 尺寸比
        entry.resolution = await page.evaluate(`(() => {
          const c = document.querySelector('canvas');
          if (!c) return null;
          const r = c.getBoundingClientRect();
          return {
            cssWidth: Math.round(r.width), cssHeight: Math.round(r.height),
            bufferWidth: c.width, bufferHeight: c.height,
            ratio: c.width / Math.max(r.width, 1),
            devicePixelRatio: window.devicePixelRatio,
          };
        })()`);

        // 触屏 UI 开启并用触屏事件驱动
        await setTouchUI(page, true);
        await sleep(400);
        const touch = await page.evaluate(`(() => {
          const el = document.getElementById('touch-controls') || document.querySelector('[data-touch-zone]');
          return el ? { found: true, rect: el.getBoundingClientRect().toJSON() } : { found: false };
        })()`);
        entry.touchControls = touch.found;

        await setInput(page, { throttle: 0.8, brake: 0, steer: 0.2 });
        const samples = [];
        const probeSamples = [];
        for (let i = 0; i < 20; i++) {
          await sleep(250);
          const s = await getStats(page);
          if (!s.available || !s.stats) continue;
          // 反射探针重拍那一帧要把场景重画 6 遍，属于周期性尖峰，
          // 与桌面端 run.mjs 保持一致，单独归类不混进常态帧统计。
          if (s.stats.probeFrame) probeSamples.push(s.stats);
          else samples.push(s.stats);
        }
        await setInput(page, { throttle: 0, brake: 0, steer: 0 });

        const ft = samples.map((s) => s.frameMs).filter((v) => typeof v === 'number' && v > 0);
        const fps = samples.map((s) => s.fps).filter((v) => typeof v === 'number' && v > 0);
        entry.fps = fps.length ? round(percentile(fps, 0.5), 1) : null;
        entry.frameMsP95 = ft.length ? round(percentile(ft, 0.95), 2) : null;
        entry.drawCalls = samples.length ? Math.max(...samples.map((s) => s.drawCalls || 0)) : null;
        entry.triangles = samples.length ? Math.max(...samples.map((s) => s.triangles || 0)) : null;
        entry.textureBytes = samples.length ? Math.max(...samples.map((s) => s.textureBytes || 0)) : null;
        entry.instances = samples.length ? Math.max(...samples.map((s) => s.instances || 0)) : null;
        entry.culledInstances = samples.length ? Math.max(...samples.map((s) => s.culledInstances || 0)) : null;
        entry.probeFrameCount = probeSamples.length;
        entry.probeDrawCalls = probeSamples.length ? Math.max(...probeSamples.map((s) => s.drawCalls || 0)) : null;

        // 画质分级
        entry.qualities = {};
        for (const q of ['low', 'medium', 'high']) {
          const r = await setQuality(page, q);
          await sleep(600);
          const s = await getStats(page);
          entry.qualities[q] = r.available
            ? { fps: s.stats ? round(s.stats.fps, 1) : null, drawCalls: s.stats ? s.stats.drawCalls : null }
            : { available: false, reason: r.reason };
        }

        await page.screenshot({ path: path.join(SHOT_DIR, `mobile-${device.name}.png`) });
      }
      results.push(entry);
      console.log(`[mobile] ${device.name}: ready=${entry.ready} fps=${entry.fps ?? 'n/a'} drawCalls=${entry.drawCalls ?? 'n/a'}`);
      await context.close();
    }

    await writeFile(path.join(PERF_DIR, 'mobile.json'), JSON.stringify({ url, results }, null, 2), 'utf8');
    console.log(`[mobile] 结果已写入 ${path.join(PERF_DIR, 'mobile.json')}`);
    return 0;
  } catch (err) {
    console.error(`[mobile] 失败: ${err && err.message ? err.message : err}`);
    await writeFile(path.join(PERF_DIR, 'mobile.json'),
      JSON.stringify({ url, results, error: err && err.message ? err.message : String(err) }, null, 2), 'utf8');
    return 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.stop().catch(() => {});
  }
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(err);
  process.exit(1);
});
