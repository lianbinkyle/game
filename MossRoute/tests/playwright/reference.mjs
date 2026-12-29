#!/usr/bin/env node
/**
 * MossRoute — 参考图同机位对比
 *
 * 流程：拉起服务器 → 启动浏览器 → 等待引擎就绪
 *      → 读取 assets/reference/camera.json（Blender Cycles 参考图用的相机）
 *      → 逐台把引擎锁到同一机位、截屏
 *      → 与参考图做像素级差异统计，产出「参考 | 实时 | 差异」三联图
 *
 * 这是「实时渲染 ↔ Blender 参考画面」闭环的核心环节：
 * 参考图由 Cycles 在 CPU 上以 48~64 采样渲染，引擎用实时管线出图，
 * 两者机位完全一致，差异直接反映材质、光照、几何的还原度。
 *
 * 用法：
 *   node tests/playwright/reference.mjs --port 8790 --timeout 90
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

import { parseArgs, printHelp } from './lib/cli.mjs';
import { launchBrowser } from './lib/browser.mjs';
import { startStaticServer } from './lib/server.mjs';
import { waitForReady, getStats } from './lib/engine.mjs';
import { decodePng, compareImages, resizeImage } from './lib/png.mjs';
import { sleep, round, formatBytes } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SHOT_DIR = path.join(ROOT, 'tests', 'screenshots');
const PERF_DIR = path.join(ROOT, 'tests', 'perf');
const REF_DIR = path.join(ROOT, 'assets', 'reference');

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { printHelp('tests/playwright/reference.mjs'); return 0; }
  // 同机位像素级对比要求截图分辨率与参考图一致，默认用 1:1 的 deviceScaleFactor
  if (!process.argv.some((a) => a === '--dsf' || a.startsWith('--dsf='))) opts.dsf = 1;

  await mkdir(SHOT_DIR, { recursive: true });
  await mkdir(PERF_DIR, { recursive: true });

  const camPath = path.join(REF_DIR, 'camera.json');
  if (!existsSync(camPath)) {
    console.error('[ref] 缺少 assets/reference/camera.json，先跑 Blender 参考渲染');
    return 1;
  }
  const camDoc = JSON.parse(await readFile(camPath, 'utf8'));
  const cameras = camDoc.cameras || [];
  if (!cameras.length) { console.error('[ref] camera.json 里没有相机'); return 1; }

  const server = await startStaticServer({
    scriptPath: path.join(ROOT, 'tools', 'serve.cjs'),
    root: ROOT,
    port: opts.port,
  });
  const url = opts.url || `http://127.0.0.1:${server.port}/web/index.html`;
  console.log(`[ref] 服务器已启动 ${url}`);

  let browser = null;
  const report = { startedAt: new Date().toISOString(), url, comparisons: [], errors: [] };
  try {
    const launched = await launchBrowser({ headless: !opts.headed });
    browser = launched.browser;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: opts.dsf || 1,
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') report.errors.push('console: ' + m.text().slice(0, 200));
    });

    await page.goto(url, { waitUntil: 'load' });
    // 参考图里没有 HUD，截图前把它藏掉，否则 UI 会污染像素级对比
    await page.addStyleTag({
      content: '#hud, #touch-controls, #loading { display: none !important; }',
    }).catch(() => {});
    const ready = await waitForReady(page, { timeoutMs: opts.timeout * 1000 });
    report.ready = ready;
    if (!ready.ok) throw new Error(`引擎未就绪（信号 ${ready.signal}）：${ready.reason || ''}`);
    console.log('[ref] 引擎已就绪，开始逐机位对比');

    for (const cam of cameras) {
      const refPath = path.join(REF_DIR, cam.file);
      if (!existsSync(refPath)) {
        console.warn(`[ref] 跳过 ${cam.name}：缺少 ${cam.file}`);
        continue;
      }
      const res = cam.resolution || [1280, 720];
      await page.setViewportSize({ width: res[0], height: res[1] });
      await sleep(400);

      const applied = await page.evaluate(async (name) => {
        try {
          const r = await window.MCR.debug.setReferenceCamera(name);
          return { ok: true, pose: r.pose };
        } catch (err) {
          return { ok: false, error: String(err && err.message ? err.message : err) };
        }
      }, cam.name);
      if (!applied.ok) {
        report.errors.push(`setReferenceCamera(${cam.name}) 失败：${applied.error}`);
        continue;
      }
      // 等反射探针、阴影与光照贴图在新机位下稳定
      await sleep(1800);

      const shotBuf = await page.screenshot({ type: 'png' });
      const shotName = `ref_${cam.name}.png`;
      await writeFile(path.join(SHOT_DIR, shotName), shotBuf);

      const refImg = await decodePng(await readFile(refPath));
      const shotImg = await decodePng(shotBuf);
      const cmp = compareImages(refImg, shotImg, { width: 480 });

      const triptych = buildTriptych(refImg, shotImg, cam.name);
      const cmpName = `cmp_${cam.name}.png`;
      await writeFile(path.join(SHOT_DIR, cmpName), triptych);

      const stats = await getStats(page);
      const entry = {
        camera: cam.name,
        reference: `assets/reference/${cam.file}`,
        screenshot: `tests/screenshots/${shotName}`,
        triptych: `tests/screenshots/${cmpName}`,
        resolution: res,
        meanAbsDiff: round(cmp.meanAbsDiff, 2),
        maxDiff: cmp.maxDiff,
        rmse: round(cmp.rmse, 2),
        histogramSimilarity: round(cmp.histogramSimilarity, 4),
        pixelMismatchRatio: round(cmp.pixelMismatchRatio, 4),
        verdict: cmp.verdict,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        textureBytes: stats.textureBytes,
        fps: stats.fps,
      };
      report.comparisons.push(entry);
      console.log(`[ref] ${cam.name}: 平均差 ${entry.meanAbsDiff} / 直方图相似度 `
        + `${entry.histogramSimilarity} / 超阈值像素比 ${entry.pixelMismatchRatio} → ${entry.verdict}`);
    }

    // 复位到跟随相机
    await page.evaluate(() => window.MCR.debug.setReferenceCamera(null)).catch(() => {});
    report.summary = summarize(report.comparisons);
    await writeFile(path.join(PERF_DIR, 'reference-compare.json'), JSON.stringify(report, null, 2), 'utf8');
    await writeFile(path.join(PERF_DIR, 'reference-report.md'), renderReport(report), 'utf8');
    console.log(`[ref] 报告已写入 ${path.join(PERF_DIR, 'reference-report.md')}`);
    await context.close();
    return report.errors.length ? 1 : 0;
  } catch (err) {
    report.errors.push(err && err.message ? err.message : String(err));
    console.error('[ref] 失败:', report.errors[report.errors.length - 1]);
    return 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.stop().catch(() => {});
  }
}

function summarize(list) {
  if (!list.length) return null;
  const mean = (k) => round(list.reduce((a, b) => a + b[k], 0) / list.length, 4);
  return {
    cameras: list.length,
    avgMeanAbsDiff: mean('meanAbsDiff'),
    avgHistogramSimilarity: mean('histogramSimilarity'),
    avgPixelMismatchRatio: mean('pixelMismatchRatio'),
    maxDrawCalls: Math.max(...list.map((c) => c.drawCalls || 0)),
    maxTriangles: Math.max(...list.map((c) => c.triangles || 0)),
    maxTextureBytes: Math.max(...list.map((c) => c.textureBytes || 0)),
  };
}

/**
 * 拼「参考 | 实时 | 差异」三联图。
 * 差异图取逐像素绝对差并放大 4 倍，让色彩/光照偏差一眼可见。
 */
function buildTriptych(refImg, shotImg, label) {
  const W = 480;
  const refW = resizeImage(refImg, W, Math.round((W * refImg.height) / refImg.width));
  const shotW = resizeImage(shotImg, W, Math.round((W * shotImg.height) / shotImg.width));
  const H = Math.max(refW.height, shotW.height);

  const out = new PNG({ width: W * 3 + 16, height: H });
  out.data.fill(0);

  const blit = (img, ox) => {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const si = (y * img.width + x) << 2;
        const di = ((y) * out.width + (ox + x)) << 2;
        out.data[di] = img.data[si];
        out.data[di + 1] = img.data[si + 1];
        out.data[di + 2] = img.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
  };
  blit(refW, 0);
  blit(shotW, W + 8);

  // 差异图
  const ox = W * 2 + 16;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const di = (y * out.width + (ox + x)) << 2;
      const ri = (Math.min(y, refW.height - 1) * refW.width + Math.min(x, refW.width - 1)) << 2;
      const si = (Math.min(y, shotW.height - 1) * shotW.width + Math.min(x, shotW.width - 1)) << 2;
      out.data[di] = Math.min(255, Math.abs(refW.data[ri] - shotW.data[si]) * 4);
      out.data[di + 1] = Math.min(255, Math.abs(refW.data[ri + 1] - shotW.data[si + 1]) * 4);
      out.data[di + 2] = Math.min(255, Math.abs(refW.data[ri + 2] - shotW.data[si + 2]) * 4);
      out.data[di + 3] = 255;
    }
  }

  // 顶部标签条
  const barH = 18;
  const shifted = new PNG({ width: out.width, height: out.height + barH });
  shifted.data.fill(24);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const si = (y * out.width + x) << 2;
      const di = ((y + barH) * shifted.width + x) << 2;
      shifted.data[di] = out.data[si];
      shifted.data[di + 1] = out.data[si + 1];
      shifted.data[di + 2] = out.data[si + 2];
      shifted.data[di + 3] = 255;
    }
  }
  // 用简单色块标记三个分区
  const mark = (x0, w, rgb) => {
    for (let x = x0; x < Math.min(x0 + w, shifted.width); x++) {
      for (let y = 0; y < barH; y++) {
        const di = (y * shifted.width + x) << 2;
        shifted.data[di] = rgb[0]; shifted.data[di + 1] = rgb[1]; shifted.data[di + 2] = rgb[2];
        shifted.data[di + 3] = 255;
      }
    }
  };
  mark(0, W, [80, 160, 255]);
  mark(W + 8, W, [120, 220, 120]);
  mark(ox, W, [255, 120, 80]);
  void label;
  return PNG.sync.write(shifted);
}

function renderReport(report) {
  const lines = [];
  lines.push('# MossRoute 参考图同机位对比');
  lines.push('');
  lines.push(`- 运行时间：${report.startedAt}`);
  lines.push(`- 页面：${report.url}`);
  lines.push('- 参考图：Blender Cycles（CPU），与实时渲染共用同一台相机');
  lines.push('');
  if (report.summary) {
    lines.push('## 汇总');
    lines.push('');
    lines.push('| 指标 | 数值 |');
    lines.push('| --- | --- |');
    lines.push(`| 对比机位 | ${report.summary.cameras} |`);
    lines.push(`| 平均绝对差 | ${report.summary.avgMeanAbsDiff} |`);
    lines.push(`| 直方图相似度 | ${report.summary.avgHistogramSimilarity} |`);
    lines.push(`| 超阈值像素比 | ${report.summary.avgPixelMismatchRatio} |`);
    lines.push(`| 最大 Draw Call | ${report.summary.maxDrawCalls} |`);
    lines.push(`| 最大三角面 | ${report.summary.maxTriangles} |`);
    lines.push(`| 最大纹理内存 | ${formatBytes(report.summary.maxTextureBytes)} |`);
    lines.push('');
  }
  lines.push('## 逐机位明细');
  lines.push('');
  lines.push('| 机位 | 分辨率 | 平均绝对差 | RMSE | 直方图相似度 | 超阈值像素比 | 结论 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const c of report.comparisons) {
    lines.push(`| ${c.camera} | ${c.resolution.join('×')} | ${c.meanAbsDiff} | ${c.rmse} | `
      + `${c.histogramSimilarity} | ${c.pixelMismatchRatio} | ${c.verdict} |`);
  }
  lines.push('');
  lines.push('## 产物');
  lines.push('');
  for (const c of report.comparisons) {
    lines.push(`- 三联图：${c.triptych}（左：Cycles 参考 / 中：实时渲染 / 右：差异×4）`);
    lines.push(`- 实时截图：${c.screenshot}`);
  }
  if (report.errors && report.errors.length) {
    lines.push('');
    lines.push('## 错误');
    lines.push('');
    for (const e of report.errors) lines.push(`- ${e}`);
  }
  lines.push('');
  return lines.join('\n');
}

main().then((code) => process.exit(code || 0)).catch((err) => {
  console.error('[ref] 未捕获异常:', err);
  process.exit(1);
});
