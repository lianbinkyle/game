#!/usr/bin/env node
/**
 * MossRoute — Android 真机性能测试
 *
 * 流程：
 *   adb 找到设备 → 安装 APK → 启动应用 → 通过 WebView 的 DevTools 通道
 *   （adb forward localabstract:webview_devtools_remote_<pid>）
 *   用原生 CDP 连进 WebView，读引擎内的 window.MCR.debug.getStats() 采样
 *   → 截图 → 写 tests/perf/device.json
 *
 * 用法：
 *   node tests/playwright/device.mjs --apk android/app/build/outputs/apk/debug/app-debug.apk
 *   node tests/playwright/device.mjs --list          # 只列出设备
 *
 * 需要：adb（platform-tools）已加入 PATH 或用 --adb 指定；设备已开启 USB 调试。
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SHOT_DIR = path.join(ROOT, 'tests', 'screenshots');
const PERF_DIR = path.join(ROOT, 'tests', 'perf');

const argv = process.argv.slice(2);
const opt = (name, def = null) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};
const has = (name) => argv.includes(name);

const APP_ID = 'com.mossroute.game';
const MAIN_ACTIVITY = 'com.mossroute.game/.MainActivity';
const CDP_PORT = Number(opt('--cdp-port', '9222'));
const SAMPLES = Number(opt('--samples', '30'));
const SAMPLE_MS = Number(opt('--interval', '120'));

function log(...a) { console.log('[device]', ...a); }

function findAdb() {
  if (opt('--adb')) return opt('--adb');
  const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const candidates = [];
  if (fromEnv) candidates.push(path.join(fromEnv, 'platform-tools', 'adb.exe'));
  candidates.push(path.join(ROOT, '..', '_androidtoolchain', 'android-sdk', 'platform-tools', 'adb.exe'));
  candidates.push(path.join(ROOT, '..', '_androidtoolchain', 'android-sdk', 'cmdline-tools', 'latest', 'bin', 'adb.exe'));
  for (const c of candidates) if (c && fs.existsSync(c)) return c;
  const which = (() => { try { return execFileSync('where', ['adb'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim(); } catch { return null; } })();
  return which || null;
}

function adb(adbPath, args, opts = {}) {
  return execFileSync(adbPath, args, { encoding: 'utf8', ...opts });
}

function listDevices(adbPath) {
  const out = adb(adbPath, ['devices', '-l']);
  const rows = out.split(/\r?\n/).slice(1).filter((l) => l.trim());
  return rows.map((l) => {
    const [serial, state, ...rest] = l.trim().split(/\s+/);
    const model = (rest.find((t) => t.startsWith('model:')) || '').split(':')[1] || '';
    return { serial, state, model };
  });
}

// ---------------- 极简 CDP 客户端（WebView 的 DevTools 端点） ----------------
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', (e) => rej(new Error('WebSocket 错误：' + (e.message || 'unknown'))));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
        else res(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP 超时：${method}`));
        }
      }, 30000);
    });
  }

  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true, timeout: 20000,
    });
    if (r.exceptionDetails) {
      throw new Error('页面异常：' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result?.value;
  }

  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function fetchJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch { /* WebView 还没起来 */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`无法连接 CDP 端点 ${url}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(PERF_DIR, { recursive: true });

  const adbPath = findAdb();
  if (!adbPath) {
    console.error('[device] 找不到 adb：请用 --adb <路径> 指定，或把 platform-tools 加入 PATH');
    return 2;
  }
  log('adb:', adbPath);
  adb(adbPath, ['start-server'], { stdio: 'ignore' });

  const devices = listDevices(adbPath);
  log('已连接设备：', devices.length ? JSON.stringify(devices) : '（无）');
  if (has('--list')) return devices.some((d) => d.state === 'device') ? 0 : 3;

  const target = devices.find((d) => d.state === 'device');
  if (!target) {
    console.error('[device] 没有处于 `device` 状态的安卓设备。'
      + '请插上手机并开启「USB 调试」，然后确认「adb devices」能看到它。');
    return 3;
  }
  log('目标设备：', target.serial, target.model);

  const apk = opt('--apk');
  if (!apk || !fs.existsSync(apk)) {
    console.error('[device] 找不到 APK，用 --apk <路径> 指定');
    return 2;
  }
  log('安装 APK：', apk);
  adb(adbPath, ['-s', target.serial, 'install', '-r', '-t', apk], { stdio: 'inherit' });

  // 设备信息
  const prop = (k) => { try { return adb(adbPath, ['-s', target.serial, 'shell', 'getprop', k]).trim(); } catch { return ''; } };
  const deviceInfo = {
    serial: target.serial,
    model: prop('ro.product.model'),
    manufacturer: prop('ro.product.manufacturer'),
    brand: prop('ro.product.brand'),
    androidVersion: prop('ro.build.version.release'),
    sdkInt: prop('ro.build.version.sdk'),
    abi: prop('ro.product.cpu.abilist'),
    hardware: prop('ro.hardware'),
    board: prop('ro.board.platform'),
  };
  log('设备：', `${deviceInfo.manufacturer} ${deviceInfo.model} / Android ${deviceInfo.androidVersion} (API ${deviceInfo.sdkInt}) / ${deviceInfo.hardware}`);

  // 启动应用
  log('启动应用…');
  try { adb(adbPath, ['-s', target.serial, 'shell', 'am', 'force-stop', APP_ID]); } catch { /* ignore */ }
  adb(adbPath, ['-s', target.serial, 'shell', 'am', 'start', '-n', MAIN_ACTIVITY], { stdio: 'inherit' });

  // 等 WebView 起来
  let pid = null;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    try {
      const p = adb(adbPath, ['-s', target.serial, 'shell', 'pidof', APP_ID]).trim();
      if (p) { pid = p.split(/\s+/)[0]; break; }
    } catch { /* 还没起 */ }
  }
  if (!pid) { console.error('[device] 应用进程没起来'); return 4; }
  log('应用 pid =', pid);

  // 转发 WebView 的 DevTools socket
  const sock = `webview_devtools_remote_${pid}`;
  try { adb(adbPath, ['-s', target.serial, 'forward', '--remove-all']); } catch { /* ignore */ }
  adb(adbPath, ['-s', target.serial, 'forward', `tcp:${CDP_PORT}`, `localabstract:${sock}`], { stdio: 'inherit' });
  log('DevTools 通道已转发：', `tcp:${CDP_PORT} → localabstract:${sock}`);

  const targets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json`);
  const page = targets.find((t) => t.type === 'page' && /webview_devtools|index\.html/i.test(t.url || ''))
    || targets.find((t) => t.type === 'page');
  if (!page) {
    console.error('[device] 找不到 WebView 页面 target：', JSON.stringify(targets));
    return 4;
  }
  log('WebView target：', page.url);

  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Runtime.enable');

  // 等引擎就绪
  log('等待引擎就绪…');
  let ready = false;
  for (let i = 0; i < 120; i++) {
    const v = await cdp.evaluate('!!(window.MCR && window.MCR.ready)');
    if (v) { ready = true; break; }
    await sleep(1000);
  }
  if (!ready) { console.error('[device] 引擎未就绪（120 s 超时）'); cdp.close(); return 4; }
  log('引擎已就绪');

  const caps = await cdp.evaluate('JSON.stringify(window.MCR.capabilities ? window.MCR.capabilities() : (window.MCR.debug.capabilities()))');
  const capabilities = JSON.parse(caps);
  log('WebGL：', capabilities.renderer);
  log('压缩格式：', capabilities.compressedFormat, '| ASTC:', capabilities.astc, '| ETC:', capabilities.etc);

  // 触屏 UI 与画质：真机上按设备能力选档，并逐档实测
  await cdp.evaluate('window.MCR.debug.setTouchUI(true)');
  const qualityResults = [];
  for (const q of ['low', 'medium', 'high']) {
    await cdp.evaluate(`window.MCR.debug.setQuality(${JSON.stringify(q)})`);
    await sleep(1500);
    const s = await cdp.evaluate('JSON.stringify(window.MCR.debug.getStats())');
    qualityResults.push({ quality: q, ...JSON.parse(s) });
    log(`画质 ${q}: fps=${JSON.parse(s).fps} dc=${JSON.parse(s).drawCalls} tri=${JSON.parse(s).triangles}`);
  }

  // 回到 medium 采样行驶状态
  await cdp.evaluate('window.MCR.debug.setQuality("medium")');
  await sleep(1200);

  // 模拟驾驶：踩油门 + 转向
  log('采样行驶状态…');
  await cdp.evaluate('window.MCR.debug.setInput({throttle: 0.85, brake: 0, steer: 0.15})');
  const raw = [];
  for (let i = 0; i < SAMPLES; i++) {
    await sleep(SAMPLE_MS);
    const s = JSON.parse(await cdp.evaluate('JSON.stringify(window.MCR.debug.getStats())'));
    raw.push(s);
  }
  await cdp.evaluate('window.MCR.debug.setInput({throttle: 0, brake: 0, steer: 0})');

  const norm = raw.filter((s) => !s.probeFrame);
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const stats = {
    fps: med(norm.map((s) => s.fps)),
    frameMsP50: med(norm.map((s) => s.frameMs)),
    frameMsP95: med(norm.map((s) => s.frameMsP95)),
    drawCalls: med(norm.map((s) => s.drawCalls)),
    triangles: med(norm.map((s) => s.triangles)),
    instances: med(norm.map((s) => s.instances)),
    culledInstances: med(norm.map((s) => s.culledInstances)),
    textureBytes: med(norm.map((s) => s.textureBytes)),
    resolutionScale: med(norm.map((s) => s.resolutionScale ?? 1)),
    probeFrameCount: raw.length - norm.length,
  };

  // 设备截图
  const shot = path.join(SHOT_DIR, 'device-android.png');
  try {
    const png = execFileSync(adbPath, ['-s', target.serial, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(shot, png);
    log('设备截图：', shot);
  } catch (e) {
    log('截图失败：', e.message);
  }

  // 温控状态
  let thermals = null;
  try {
    const raw2 = adb(adbPath, ['-s', target.serial, 'shell', 'dumpsys', 'thermalservice']);
    const m = raw2.match(/mStatus=(\d+)/);
    if (m) thermals = { status: Number(m[1]) };
  } catch { /* ignore */ }

  const report = {
    startedAt: new Date().toISOString(),
    device: deviceInfo,
    capabilities,
    qualityResults,
    drivingStats: stats,
    thermals,
    sampleCount: raw.length,
    raw,
    screenshot: 'tests/screenshots/device-android.png',
  };
  fs.writeFileSync(path.join(PERF_DIR, 'device.json'), JSON.stringify(report, null, 2), 'utf8');

  log('--- 真机行驶采样（medium） ---');
  log(`  FPS ${stats.fps} / 帧时间 p50 ${stats.frameMsP50} ms / p95 ${stats.frameMsP95} ms`);
  log(`  Draw Call ${stats.drawCalls} / 三角面 ${stats.triangles} / 实例 ${stats.instances}（剔除 ${stats.culledInstances}）`);
  log(`  纹理内存 ${(stats.textureBytes / 1048576).toFixed(1)} MB / 分辨率倍率 ${stats.resolutionScale}`);
  log('报告已写入 tests/perf/device.json');

  cdp.close();
  try { adb(adbPath, ['-s', target.serial, 'forward', '--remove-all']); } catch { /* ignore */ }
  return 0;
}

main().then((code) => process.exit(code || 0)).catch((err) => {
  console.error('[device] 失败：', err && err.message ? err.message : err);
  process.exit(1);
});
void os;
