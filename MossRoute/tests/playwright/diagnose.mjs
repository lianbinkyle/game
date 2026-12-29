/**
 * MossRoute — 启动诊断
 *
 * 启动游戏、等待引擎就绪，并打印**完整控制台输出**（含 warning）、设备能力与渲染统计。
 * 资产回退、shader 编译失败、资源 404 等问题都会在这里直接暴露。
 *
 * 用法：node tests/playwright/diagnose.mjs --port 8840
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseArgs } from './lib/cli.mjs';
import { launchBrowser } from './lib/browser.mjs';
import { startStaticServer } from './lib/server.mjs';
import { sleep } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const server = await startStaticServer({
    scriptPath: path.join(ROOT, 'tools', 'serve.cjs'),
    root: ROOT,
    port: opts.port,
  });
  const url = `http://127.0.0.1:${server.port}/web/index.html`;
  console.log(`[diagnose] ${url}\n`);

  let browser = null;
  try {
    const launched = await launchBrowser({ headless: !opts.headed });
    browser = launched.browser;
    const context = await browser.newContext({ viewport: opts.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();

    const logs = [];
    page.on('console', (m) => logs.push({ type: m.type(), text: m.text() }));
    page.on('pageerror', (e) => logs.push({ type: 'pageerror', text: e.message + (e.stack ? '\n' + e.stack : '') }));
    page.on('requestfailed', (r) => logs.push({ type: 'requestfailed', text: `${r.url()} — ${r.failure()?.errorText}` }));
    page.on('response', (r) => {
      if (r.status() >= 400) logs.push({ type: 'http' + r.status(), text: r.url() });
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const ready = await page.waitForFunction('window.MCR && window.MCR.ready === true', { timeout: 60000 })
      .then(() => true).catch(() => false);
    await sleep(1500);

    const caps = await page.evaluate('window.MCR ? window.MCR.debug.capabilities() : null').catch(() => null);
    const stats = await page.evaluate('window.MCR ? window.MCR.debug.getStats() : null').catch(() => null);

    console.log('引擎就绪 :', ready);
    console.log('设备能力 :', JSON.stringify(caps, null, 1));
    if (stats) {
      console.log('渲染统计 :', JSON.stringify({
        fps: stats.fps, frameMs: stats.frameMs, drawCalls: stats.drawCalls,
        triangles: stats.triangles, instances: stats.instances,
        textureBytes: stats.textureBytes, programs: stats.programs,
      }, null, 1));
    }

    console.log('\n--- 控制台输出 ---');
    if (!logs.length) console.log('（无）');
    for (const l of logs) console.log(`[${l.type}] ${l.text}`);

    await mkdir(path.join(ROOT, 'tests', 'perf'), { recursive: true });
    await writeFile(path.join(ROOT, 'tests', 'perf', 'diagnose.json'),
      JSON.stringify({ url, ready, capabilities: caps, stats, logs }, null, 2), 'utf8');

    const bad = logs.filter((l) => l.type === 'error' || l.type === 'pageerror' || l.type === 'requestfailed');
    console.log(`\n[diagnose] 错误/失败 ${bad.length} 条`);
    await context.close();
    return bad.length === 0 ? 0 : 1;
  } catch (err) {
    console.error('[diagnose] 失败：', err);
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
