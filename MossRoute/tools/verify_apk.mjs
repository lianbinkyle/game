#!/usr/bin/env node
/**
 * MossRoute — APK 校验
 *
 * 检查产出包是否真的能装、该有的东西在不在：
 *   1. 包名 / 版本 / minSdk / targetSdk / 权限
 *   2. assets/public 里的游戏载荷是否齐全（引擎、着色器、场景资产、纹理索引）
 *   3. 是否有可用的调试签名（apksigner verify）
 *   4. 纹理压缩格式是否真的被打进去了（ASTC / PNG）
 *
 * 用法：node tools/verify_apk.mjs [apk 路径]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const opt = (name, def = null) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};

const LOCAL_TC = path.resolve(ROOT, '..', '_androidtoolchain');
const SDK = process.env.ANDROID_HOME || path.join(LOCAL_TC, 'android-sdk');
const BT = (() => {
  const d = path.join(SDK, 'build-tools');
  if (!fs.existsSync(d)) return '';
  const vs = fs.readdirSync(d).filter((v) => fs.statSync(path.join(d, v)).isDirectory());
  vs.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return vs.length ? path.join(d, vs[vs.length - 1]) : '';
})();

const apk = path.resolve(argv.find((a) => !a.startsWith('--')) || path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'));
if (!fs.existsSync(apk)) {
  console.error('[verify] 找不到 APK：', apk);
  process.exit(2);
}

const log = (...a) => console.log('[verify]', ...a);
let failures = 0;
const check = (ok, label, detail = '') => {
  if (!ok) failures++;
  log(`${ok ? '[OK]' : '[NG]'} ${label}${detail ? '  ' + detail : ''}`);
};

log('APK:', apk);
log('体积:', (fs.statSync(apk).size / 1048576).toFixed(2), 'MB');

// ---- 1. 包信息 ----
const aapt2 = path.join(BT, 'aapt2.exe');
if (fs.existsSync(aapt2)) {
  const r = spawnSync(aapt2, ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const out = r.stdout || '';
  const pick = (re) => (out.match(re) || [])[1] || '';
  const pkg = pick(/^package: name='([^']+)'/m);
  const ver = pick(/^package: name='[^']+' versionCode='([^']+)' versionName='([^']+)'/);
  const minSdk = pick(/^(?:minSdkVersion|sdkVersion):'([^']+)'/m);
  const targetSdk = pick(/^targetSdkVersion:'([^']+)'/m);
  const perms = [...out.matchAll(/^uses-permission: name='([^']+)'/gm)].map((m) => m[1]);
  log('  package     =', pkg);
  log('  version     =', ver);
  log('  minSdk      =', minSdk, ' targetSdk =', targetSdk);
  log('  permissions =', perms.length ? perms.join(', ') : '（无）');
  check(pkg === 'com.mossroute.game', '包名正确', pkg);
  check(!!minSdk, 'minSdk 已声明', minSdk);
  check(!!targetSdk, 'targetSdk 已声明', targetSdk);
} else {
  check(false, 'aapt2 可用（build-tools 缺失）');
}

// ---- 2. 载荷内容 ----
const zipEntries = (() => {
  try {
    const r = spawnSync('tar.exe', ['-tf', apk], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return (r.stdout || '').split(/\r?\n/).filter(Boolean);
  } catch { return []; }
})();
const entries = new Set(zipEntries);
log('  条目数 =', entries.size);

const REQUIRED = [
  'assets/public/index.html',
  'assets/public/game/main.js',
  'assets/public/engine/render/renderer.js',
  'assets/public/engine/render/shaders/pbr.vert',
  'assets/public/engine/render/shaders/pbr.frag',
  'assets/public/engine/render/shaders/shadow.vert',
  'assets/public/engine/core/textures.js',
  'assets/public/assets/scene/level.gltf',
  'assets/public/assets/scene/level.bin',
  'assets/public/assets/scene/instances.json',
  'assets/public/assets/scene/materials.json',
  'assets/public/assets/scene/meshes/grass_tuft.glb',
  'assets/public/assets/scene/textures/index.json',
  'assets/capacitor.config.json',
  'classes.dex',
  'AndroidManifest.xml',
];
for (const e of REQUIRED) check(entries.has(e), `载荷含 ${e}`);

// 纹理：ASTC 与 PNG 两套都在
const astc = zipEntries.filter((e) => e.endsWith('.astc')).length;
const png = zipEntries.filter((e) => e.endsWith('.png') && e.includes('/textures/')).length;
check(astc > 0, 'ASTC 纹理已打包', `${astc} 个`);
check(png > 0, 'PNG 回退纹理已打包', `${png} 个`);

// 不该带的
const junk = zipEntries.filter((e) => /\.orig$|\/textures\/src\//.test(e));
check(junk.length === 0, '没有混入 .orig / textures-src', junk.slice(0, 3).join(', '));

// ---- 3. 签名 ----
const apksigner = path.join(BT, 'apksigner.bat');
if (fs.existsSync(apksigner)) {
  const r = spawnSync(apksigner, ['verify', '--print-certs', apk], { encoding: 'utf8', shell: true });
  const ok = r.status === 0;
  check(ok, '调试签名可验证');
  const txt = `${r.stdout || ''}\n${r.stderr || ''}`;
  if (ok) {
    const cert = (txt.match(/certificate DN:\s*(.+)/) || [])[1] || '';
    const sha = (txt.match(/certificate SHA-256 digest:\s*([0-9a-f]+)/) || [])[1] || '';
    const scheme = (txt.match(/^(V\d(?:\.\d)?) Signer/m) || [])[1] || '';
    log('  签名方案 =', scheme);
    log('  签名 DN =', cert);
    log('  SHA-256 =', sha);
  } else {
    log('  apksigner 输出:', txt.slice(0, 300));
  }
}

// ---- 4. 汇总 ----
log(failures === 0 ? '全部检查通过 ✓' : `有 ${failures} 项未通过`);
process.exit(failures === 0 ? 0 : 1);
