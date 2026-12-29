#!/usr/bin/env node
/**
 * MossRoute — Android APK 构建
 *
 * 依次执行：
 *   1. tools/build_web.mjs   → dist/（Capacitor 的 webDir）
 *   2. npx cap sync android  → 把 dist/ 与 capacitor.config.json 同步进原生工程
 *   3. gradlew assembleDebug → android/app/build/outputs/apk/debug/app-debug.apk
 *
 * 工具链来源（按优先级）：
 *   - 环境变量 ANDROID_HOME / ANDROID_SDK_ROOT + JAVA_HOME
 *   - 项目同级目录的便携工具链 ../_androidtoolchain（android-sdk / jdk21）
 *   - 系统 PATH 上的 adb / gradle
 *
 * 用法：
 *   node tools/build_apk.mjs
 *   node tools/build_apk.mjs --release     # 产出未签名的 release 包
 *   node tools/build_apk.mjs --out <apk路径>
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opt = (name, def = null) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};

const log = (...a) => console.log('[apk]', ...a);

function firstExisting(...cands) {
  for (const c of cands) if (c && fs.existsSync(c)) return c;
  return null;
}

const LOCAL_TC = path.resolve(ROOT, '..', '_androidtoolchain');
const SDK = firstExisting(
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  path.join(LOCAL_TC, 'android-sdk'),
  'C:/Users/' + process.env.USERNAME + '/AppData/Local/Android/Sdk',
);
const JDK = firstExisting(
  process.env.JAVA_HOME,
  path.join(LOCAL_TC, 'jdk21'),
);
const ADB = firstExisting(
  path.join(SDK || '', 'platform-tools', 'adb.exe'),
  path.join(SDK || '', 'platform-tools', 'adb'),
);

if (!SDK || !fs.existsSync(path.join(SDK, 'platforms'))) {
  console.error('[apk] 找不到 Android SDK。请设置 ANDROID_HOME，或把便携工具链放在 '
    + path.join(LOCAL_TC, 'android-sdk'));
  process.exit(2);
}
if (!JDK || !fs.existsSync(path.join(JDK, 'bin', 'java.exe'))) {
  console.error('[apk] 找不到 JDK。请设置 JAVA_HOME，或把便携工具链放在 '
    + path.join(LOCAL_TC, 'jdk21'));
  process.exit(2);
}

const env = {
  ...process.env,
  JAVA_HOME: JDK,
  ANDROID_HOME: SDK,
  ANDROID_SDK_ROOT: SDK,
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || path.join(LOCAL_TC, 'gradle-home'),
  PATH: [
    path.join(JDK, 'bin'),
    path.join(SDK, 'platform-tools'),
    // build-tools：取已安装的最高版本
    (() => {
      const d = path.join(SDK, 'build-tools');
      if (!fs.existsSync(d)) return '';
      const vs = fs.readdirSync(d).filter((v) => fs.statSync(path.join(d, v)).isDirectory());
      vs.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return vs.length ? path.join(d, vs[vs.length - 1]) : '';
    })(),
    process.env.PATH,
  ].filter(Boolean).join(path.delimiter),
};
log('JAVA_HOME    =', JDK);
log('ANDROID_HOME =', SDK);
if (ADB) log('adb         =', ADB);

function run(cmd, args, opts = {}) {
  log('$', [cmd, ...args].join(' '));
  const r = spawnSync(cmd, args, { cwd: ROOT, env, stdio: 'inherit', shell: false, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} 退出码 ${r.status}`);
}

// 1) web 发行包
run(process.execPath, [path.join(ROOT, 'tools', 'build_web.mjs')]);

// 2) 同步到原生工程
// 直接调 @capacitor/cli 的入口脚本：Windows 上 spawnSync 不能直接跑 .cmd（EINVAL），
// 走 node 执行 CLI 的 js 入口最稳。
const capCli = path.join(ROOT, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
if (!fs.existsSync(capCli)) {
  console.error('[apk] 找不到 Capacitor CLI，请先 npm install');
  process.exit(2);
}
run(process.execPath, [capCli, 'sync', 'android']);

// 3) Gradle 构建
const task = has('--release') ? 'assembleRelease' : 'assembleDebug';
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const gradleArgs = [`--project-dir`, '.', task, '--no-daemon'];
if (has('--offline')) gradleArgs.push('--offline');
log('$ gradle', gradleArgs.join(' '));
const g = spawnSync(gradlew, gradleArgs, {
  cwd: path.join(ROOT, 'android'),
  env,
  stdio: 'inherit',
  shell: true,
});
if (g.error) { console.error('[apk] Gradle 启动失败：', g.error.message); process.exit(1); }
if (g.status !== 0) { console.error('[apk] Gradle 构建失败，退出码', g.status); process.exit(g.status || 1); }

// 4) 汇总产物
const variant = has('--release') ? 'release' : 'debug';
const apkDir = path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', variant);
const apks = fs.existsSync(apkDir)
  ? fs.readdirSync(apkDir).filter((f) => f.endsWith('.apk')).map((f) => path.join(apkDir, f))
  : [];
if (!apks.length) { console.error('[apk] 构建结束但没找到 APK：', apkDir); process.exit(1); }

const out = opt('--out');
for (const a of apks) {
  const mb = (fs.statSync(a).size / 1048576).toFixed(2);
  log(`产出 ${a} (${mb} MB)`);
  if (out) {
    fs.copyFileSync(a, path.resolve(out));
    log(`已复制到 ${path.resolve(out)}`);
  }
}

// APK 内容抽查
const aapt2 = path.join(SDK, 'build-tools', '36.0.0', 'aapt2.exe');
if (fs.existsSync(aapt2) && apks.length) {
  const r = spawnSync(aapt2, ['dump', 'badging', apks[0]], { encoding: 'utf8' });
  if (r.stdout) {
    for (const line of r.stdout.split(/\r?\n/).slice(0, 6)) log('  ', line);
  }
}
log('完成');
