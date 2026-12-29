/**
 * MossRoute — 桌面端自动化驱动器
 *
 * 流程：拉起静态服务器 → 启动浏览器 → 等待引擎就绪 → 模拟驾驶 → 截图 → 采集性能
 *      → 与 Blender 参考图对比 → 产出 tests/perf/latest.json 与 report.md
 *
 * 用法：
 *   node tests/playwright/run.mjs --port 8787 --viewport 1280x720 --dsf 2
 */
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseArgs, printHelp } from './lib/cli.mjs';
import { launchBrowser, probePageWebGL2 } from './lib/browser.mjs';
import { startStaticServer } from './lib/server.mjs';
import {
  waitForReady, getStats, setInput, teleport, setQuality, setTouchUI, readLoadTiming,
} from './lib/engine.mjs';
import { compareImages, decodePng } from './lib/png.mjs';
import { sleep, percentile, summarize, round, formatBytes } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SHOT_DIR = path.join(ROOT, 'tests', 'screenshots');
const PERF_DIR = path.join(ROOT, 'tests', 'perf');
const REF_DIR = path.join(ROOT, 'assets', 'reference');

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp('tests/playwright/run.mjs');
    return 0;
  }
  await mkdir(SHOT_DIR, { recursive: true });
  await mkdir(PERF_DIR, { recursive: true });

  const report = {
    startedAt: new Date().toISOString(),
    url: null,
    webgl: null,
    ready: null,
    capabilities: null,
    screenshots: [],
    stats: null,
    referenceCompare: null,
    errors: [],
  };

  const server = await startStaticServer({
    scriptPath: path.join(ROOT, 'tools', 'serve.cjs'),
    root: ROOT,
    port: opts.port,
  });
  report.url = opts.url || `http://127.0.0.1:${server.port}/web/index.html`;
  console.log(`[run] 服务器已启动 ${report.url}`);

  let browser = null;
  try {
    const launched = await launchBrowser({ headless: !opts.headed });
    browser = launched.browser;
    report.webgl = launched.probe;
    console.log(`[run] 浏览器 ${launched.channel} 启动，WebGL2: ${launched.probe.ok ? launched.probe.renderer : launched.probe.reason}`);

    const context = await browser.newContext({
      viewport: opts.viewport,
      deviceScaleFactor: opts.dsf,
      hasTouch: true,
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => report.errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') report.errors.push(`console: ${msg.text()}`);
    });

    await page.goto(report.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    report.pageWebgl = await probePageWebGL2(page);

    const ready = await waitForReady(page, { timeoutMs: opts.timeout * 1000 });
    report.ready = ready;
    const isReady = ready.ok === true || ready.ready === true;
    console.log(`[run] 引擎就绪: ${isReady} (信号=${ready.signal}, 耗时 ${ready.elapsedMs}ms)`);

    if (!isReady) {
      await page.screenshot({ path: path.join(SHOT_DIR, '99-failure.png') });
      report.screenshots.push('99-failure.png');
      throw new Error(`引擎未就绪: ${ready.reason || '未知原因'}`);
    }

    report.capabilities = await page.evaluate('window.MCR && window.MCR.debug ? window.MCR.debug.capabilities() : null');
    report.loadTiming = await readLoadTiming(page);

    // ---------------- 截图序列 ----------------
    const shot = async (name) => {
      const file = path.join(SHOT_DIR, name);
      await page.screenshot({ path: file });
      report.screenshots.push(name);
      console.log(`[run] 截图 ${name}`);
    };

    await shot('01-initial.png');

    // 前进一段
    await setInput(page, { throttle: 0.85, brake: 0, steer: 0 });
    await sleep(1600);
    await shot('02-driving.png');

    // 带转向
    await setInput(page, { throttle: 0.6, brake: 0, steer: 0.55 });
    await sleep(1200);
    await shot('03-turning.png');

    // 制动
    await setInput(page, { throttle: 0, brake: 1, steer: 0 });
    await sleep(900);
    await shot('04-braking.png');

    await setInput(page, { throttle: 0, brake: 0, steer: 0 });
    await sleep(600);

    // 画质分级
    for (const q of ['low', 'medium', 'high']) {
      const r = await setQuality(page, q);
      console.log(`[run] 画质 ${q}: ${r.available ? '已切换' : '不可用（' + r.reason + '）'}`);
      await sleep(700);
      await shot(`05-quality-${q}.png`);
    }
    await setQuality(page, 'medium');

    // 触屏 UI
    await setTouchUI(page, true);
    await sleep(600);
    await shot('06-touch-ui.png');
    await setTouchUI(page, false);

    // ---------------- 性能采样 ----------------
    await setInput(page, { throttle: 0.8, brake: 0, steer: 0.15 });
    const samples = [];
    const probeSamples = [];
    for (let i = 0; i < 30; i++) {
      await sleep(250);
      const s = await getStats(page);
      if (!s.available || !s.stats) continue;
      // 反射探针重拍那一帧要把场景重画 6 遍，属于周期性尖峰，
      // 单独归类，不混进常态帧的 draw call / 三角面统计。
      if (s.stats.probeFrame) probeSamples.push(s.stats);
      else samples.push(s.stats);
    }
    await setInput(page, { throttle: 0, brake: 0, steer: 0 });

    const frameTimes = samples.map((s) => s.frameMs).filter((v) => typeof v === 'number' && v > 0);
    const fpsList = samples.map((s) => s.fps).filter((v) => typeof v === 'number' && v > 0);
    report.stats = {
      sampleCount: samples.length,
      fps: fpsList.length ? round(percentile(fpsList, 0.5), 1) : null,
      fpsP05: fpsList.length ? round(percentile(fpsList, 0.05), 1) : null,
      frameMsP50: frameTimes.length ? round(percentile(frameTimes, 0.5), 2) : null,
      frameMsP95: frameTimes.length ? round(percentile(frameTimes, 0.95), 2) : null,
      drawCalls: samples.length ? Math.max(...samples.map((s) => s.drawCalls || 0)) : null,
      triangles: samples.length ? Math.max(...samples.map((s) => s.triangles || 0)) : null,
      instances: samples.length ? Math.max(...samples.map((s) => s.instances || 0)) : null,
      culledInstances: samples.length ? Math.max(...samples.map((s) => s.culledInstances || 0)) : null,
      resolutionScale: samples.length ? samples[samples.length - 1].resolutionScale ?? null : null,
      textureBytes: samples.length ? Math.max(...samples.map((s) => s.textureBytes || 0)) : null,
      programs: samples.length ? Math.max(...samples.map((s) => s.programs || 0)) : null,
      probeFrameCount: probeSamples.length,
      probeDrawCalls: probeSamples.length ? Math.max(...probeSamples.map((s) => s.drawCalls || 0)) : null,
      probeTriangles: probeSamples.length ? Math.max(...probeSamples.map((s) => s.triangles || 0)) : null,
      raw: samples,
    };
    console.log('[run] 性能采样完成', JSON.stringify({
      fps: report.stats.fps, frameMsP50: report.stats.frameMsP50,
      drawCalls: report.stats.drawCalls, triangles: report.stats.triangles,
      culledInstances: report.stats.culledInstances,
      resolutionScale: report.stats.resolutionScale,
      probeFrames: report.stats.probeFrameCount, probeDrawCalls: report.stats.probeDrawCalls,
    }));

    // ---------------- 与 Blender 参考图对比 ----------------
    report.referenceCompare = await compareWithReference(report.screenshots);

    // 页面级异常视为失败：渲染循环一旦抛错，画面会静默停在上一帧
    const pageErrors = (report.errors || []).filter((e) => e.startsWith('pageerror:'));
    if (pageErrors.length) {
      throw new Error(`页面抛出 ${pageErrors.length} 个异常，例如：${pageErrors[0].slice(0, 240)}`);
    }

    await writeFile(path.join(PERF_DIR, 'latest.json'), JSON.stringify(report, null, 2), 'utf8');
    await writeFile(path.join(PERF_DIR, 'report.md'), renderReport(report), 'utf8');
    console.log(`[run] 报告已写入 ${path.join(PERF_DIR, 'report.md')}`);
    await context.close();
    return 0;
  } catch (err) {
    report.errors.push(err && err.message ? err.message : String(err));
    console.error(`[run] 失败: ${report.errors[report.errors.length - 1]}`);
    try {
      await writeFile(path.join(PERF_DIR, 'latest.json'), JSON.stringify(report, null, 2), 'utf8');
      await writeFile(path.join(PERF_DIR, 'report.md'), renderReport(report), 'utf8');
    } catch { /* 忽略写入失败 */ }
    return 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.stop().catch(() => {});
  }
}

/**
 * 与 assets/reference 下的 Cycles 参考图做像素级差异对比。
 *
 * 只有 `reference.mjs` 生成的同机位截图（`ref_<机位名>.png`）才可比；
 * 跟随视角的截图与俯视参考图机位不同，逐像素对比没有意义，这里跳过。
 */
async function compareWithReference(screenshots) {
  if (!existsSync(REF_DIR)) return { available: false, reason: '缺少 assets/reference 目录' };
  const refs = (await readdir(REF_DIR)).filter((f) => /^ref_.*\.png$/i.test(f));
  if (!refs.length) return { available: false, reason: '没有找到参考图' };
  const shots = (await readdir(SHOT_DIR)).filter((f) => /^ref_Cam.*\.png$/i.test(f));
  if (!shots.length) {
    return { available: false, reason: '没有同机位截图（先跑 tests/playwright/reference.mjs）' };
  }
  const results = [];
  for (const refName of refs) {
    const refBuf = await readFile(path.join(REF_DIR, refName));
    const refImg = await decodePng(refBuf);
    for (const shotName of shots) {
      const shotBuf = await readFile(path.join(SHOT_DIR, shotName));
      const shotImg = await decodePng(shotBuf);
      const cmp = compareImages(refImg, shotImg, { width: 480 });
      results.push({
        reference: refName, screenshot: shotName,
        meanAbsDiff: round(cmp.meanAbsDiff, 2),
        maxDiff: cmp.maxDiff,
        histogramSimilarity: round(cmp.histogramSimilarity, 4),
        mismatchRatio: round(cmp.pixelMismatchRatio, 4),
      });
    }
  }
  return { available: true, pairs: results };
}

function renderReport(report) {
  const s = report.stats;
  const lines = [];
  lines.push('# MossRoute 自动化测试报告');
  lines.push('');
  lines.push(`- 运行时间：${report.startedAt}`);
  lines.push(`- 页面：${report.url}`);
  lines.push(`- WebGL2：${report.webgl && report.webgl.ok ? report.webgl.renderer : '不可用'}`);
  // waitForReady 返回的是 { ok, signal, elapsedMs, reason }，读成 .ready 会永远显示「否」
  lines.push(`- 引擎就绪：${report.ready && (report.ready.ok || report.ready.ready) ? '是' : '否'}（信号 ${report.ready && report.ready.signal}）`);
  if (s) {
    lines.push('');
    lines.push('## 性能');
    lines.push('');
    lines.push('| 指标 | 数值 |');
    lines.push('| --- | --- |');
    lines.push(`| FPS (p50) | ${s.fps} |`);
    lines.push(`| FPS (p05 最低) | ${s.fpsP05} |`);
    lines.push(`| 帧时间 p50 | ${s.frameMsP50} ms |`);
    lines.push(`| 帧时间 p95 | ${s.frameMsP95} ms |`);
    lines.push(`| Draw Call | ${s.drawCalls} |`);
    lines.push(`| 三角面 | ${s.triangles} |`);
    lines.push(`| 实例数 | ${s.instances} |`);
    lines.push(`| 纹理内存 | ${s.textureBytes ? formatBytes(s.textureBytes) : 'n/a'} |`);
    lines.push(`| 着色器程序数 | ${s.programs} |`);
  }
  if (report.loadTiming) {
    lines.push('');
    lines.push('## 加载耗时');
    lines.push('');
    lines.push('```json');
    lines.push(JSON.stringify(report.loadTiming, null, 2));
    lines.push('```');
  }
  if (report.referenceCompare && report.referenceCompare.available) {
    lines.push('');
    lines.push('## 与 Blender 参考图对比');
    lines.push('');
    lines.push('| 参考图 | 截图 | 平均绝对差 | 最大差 | 直方图相似度 | 超阈值像素比 |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const p of report.referenceCompare.pairs) {
      lines.push(`| ${p.reference} | ${p.screenshot} | ${p.meanAbsDiff} | ${p.maxDiff} | ${p.histogramSimilarity} | ${p.mismatchRatio} |`);
    }
  }
  lines.push('');
  lines.push('## 截图');
  lines.push('');
  for (const shot of report.screenshots) lines.push(`- tests/screenshots/${shot}`);
  if (report.errors && report.errors.length) {
    lines.push('');
    lines.push('## 错误');
    lines.push('');
    for (const e of report.errors) lines.push(`- ${e}`);
  }
  lines.push('');
  return lines.join('\n');
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(err);
  process.exit(1);
});
