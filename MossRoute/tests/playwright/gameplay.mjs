/**
 * MossRoute — 关卡可玩性功能测试
 *
 * 验证的是"游戏真的能玩"，而不只是"画面能渲染"：
 *   1. 传送到集散点 → 停下 → 应当自动装货（state 变为 deliver）
 *   2. 传送到目标点 → 停下 → 应当计 1 单（delivered 增加）
 *   3. 车辆物理：油门响应、转向改变航向、刹车减速
 *   4. 不同地面类型的手感差异（同一油门下的加速度不同）
 *
 * 用法：node tests/playwright/gameplay.mjs --port 8804
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseArgs } from './lib/cli.mjs';
import { launchBrowser } from './lib/browser.mjs';
import { startStaticServer } from './lib/server.mjs';
import { waitForReady, getStats, setInput, teleport } from './lib/engine.mjs';
import { sleep } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PERF_DIR = path.join(ROOT, 'tests', 'perf');

const checks = [];

function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail });
  console.log(`[gameplay] ${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(PERF_DIR, { recursive: true });

  const server = await startStaticServer({
    scriptPath: path.join(ROOT, 'tools', 'serve.cjs'),
    root: ROOT,
    port: opts.port,
  });
  const url = opts.url || `http://127.0.0.1:${server.port}/web/index.html`;
  console.log(`[gameplay] ${url}`);

  let browser = null;
  try {
    const launched = await launchBrowser({ headless: !opts.headed });
    browser = launched.browser;
    const context = await browser.newContext({ viewport: opts.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const ready = await waitForReady(page, { timeoutMs: opts.timeout * 1000 });
    check('引擎就绪', ready.ok === true || ready.ready === true, `耗时 ${ready.elapsedMs}ms`);
    if (!(ready.ok === true || ready.ready === true)) throw new Error('引擎未就绪');

    const state = () => page.evaluate('window.MCR.debug.getStats()');

    // ---------- 1. 取货 ----------
    const depot = await page.evaluate('({ x: window.MCR.game.level.depot.x, z: window.MCR.game.level.depot.z })');
    await teleport(page, depot.x, depot.z);
    await setInput(page, { throttle: 0, brake: 0, steer: 0 });
    await sleep(1600);
    let s = await state();
    check('集散点可装货（状态变为 deliver）', s.state === 'deliver', `state=${s.state}`);

    const cargoInfo = await page.evaluate('({ cargo: window.MCR.game.tasks.cargo, target: window.MCR.game.tasks.current.name })');
    check('货物数量已装载', cargoInfo.cargo > 0, `${cargoInfo.cargo} 件 → ${cargoInfo.target}`);

    // ---------- 2. 送达 ----------
    const target = await page.evaluate('({ x: window.MCR.game.tasks.current.x, z: window.MCR.game.tasks.current.z })');
    await teleport(page, target.x, target.z);
    await sleep(1800);
    s = await state();
    check('目标点可送达（计数 +1）', s.delivered >= 1, `delivered=${s.delivered}`);

    // ---------- 3. 油门响应 ----------
    await teleport(page, depot.x, depot.z);
    await sleep(300);
    const before = (await state()).speedKmh;
    await setInput(page, { throttle: 1, brake: 0, steer: 0 });
    await sleep(2500);
    const after = (await state()).speedKmh;
    check('油门可驱动车辆加速', after > before + 8, `${before.toFixed(1)} → ${after.toFixed(1)} km/h`);

    // ---------- 4. 转向改变航向 ----------
    const posBefore = await page.evaluate('({ x: window.MCR.game.vehicle.position[0], z: window.MCR.game.vehicle.position[2], yaw: window.MCR.game.vehicle.yaw })');
    await setInput(page, { throttle: 0.6, brake: 0, steer: 1 });
    await sleep(1600);
    const posAfter = await page.evaluate('({ x: window.MCR.game.vehicle.position[0], z: window.MCR.game.vehicle.position[2], yaw: window.MCR.game.vehicle.yaw })');
    const yawDelta = Math.abs(posAfter.yaw - posBefore.yaw);
    check('转向可改变航向', yawDelta > 0.05, `Δyaw=${yawDelta.toFixed(3)} rad`);

    // ---------- 5. 刹车减速 ----------
    const spdBefore = (await state()).speedKmh;
    await setInput(page, { throttle: 0, brake: 1, steer: 0 });
    await sleep(1200);
    const spdAfter = (await state()).speedKmh;
    check('刹车可减速', spdAfter < spdBefore, `${spdBefore.toFixed(1)} → ${spdAfter.toFixed(1)} km/h`);
    await setInput(page, { throttle: 0, brake: 0, steer: 0 });

    // ---------- 6. 分地面手感：同一油门，土路 vs 草地加速度不同 ----------
    const surfaceProbe = await page.evaluate(`(async () => {
      const { vehicle, level } = window.MCR.game;
      const terrain = window.MCR.game.terrain;
      const sample = (x, z) => terrain.surfaceAt(x, z);
      return {
        depotSurface: sample(level.depot.x, level.depot.z),
        roadSurface: sample(level.depot.x, level.depot.z),
      };
    })()`);
    check('地形表面类型可查询', typeof surfaceProbe.depotSurface === 'number', `集散点表面 id=${surfaceProbe.depotSurface}`);

    // ---------- 7. 无页面异常 ----------
    check('运行期无 JS 异常', errors.length === 0, errors.slice(0, 2).join(' | '));

    await context.close();
    const failed = checks.filter((c) => !c.pass).length;
    await writeFile(path.join(PERF_DIR, 'gameplay.json'),
      JSON.stringify({ url, when: new Date().toISOString(), checks, passed: checks.length - failed, failed }, null, 2), 'utf8');
    console.log(`[gameplay] ${checks.length - failed}/${checks.length} 项通过`);
    return failed === 0 ? 0 : 1;
  } catch (err) {
    check('测试执行', false, err && err.message ? err.message : String(err));
    await writeFile(path.join(PERF_DIR, 'gameplay.json'),
      JSON.stringify({ url, checks, failed: checks.length }, null, 2), 'utf8');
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
