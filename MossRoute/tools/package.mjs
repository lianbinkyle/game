#!/usr/bin/env node
/**
 * MossRoute — 交付打包
 *
 * 把源码、Blender 生成脚本、着色器、工具、文档、截图与性能报告打包成一个 ZIP。
 *
 * 默认输出：<项目父目录>/MossRoute-<版本>-<日期>.zip
 * 用法：node tools/package.mjs [--out <zip 路径>] [--include-dist]
 */

import { readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync, createWriteStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRaw } from 'node:zlib';
import { promisify } from 'node:util';

const deflateRawAsync = promisify(deflateRaw);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// 不进包的东西
const EXCLUDE_DIRS = new Set([
  'node_modules', '__pycache__', '.git', '.cache', 'dist',
  // Gradle / Android 原生工程的构建产物（android/ 下有 90+ MB）
  'build', '.gradle', '.cxx',
  '_diag_out', '_diag_ref', '_scratch', '_probe_out',
]);
const EXCLUDE_FILES = new Set(['.DS_Store', 'Thumbs.db', 'local.properties']);
// 临时诊断脚本、Blender 探针输出、流水线的原始导出副本都不进交付包
const EXCLUDE_PREFIX = ['_probe', '_build.log', '.pytest_cache', '_tmp', '_diag', '_scratch'];
const EXCLUDE_SUFFIX = ['.orig'];
// 这些是交付的一部分，需要保留
const KEEP = new Set(['index.html', 'styles.css']);
// 高分辨率原图留档（降分辨率之前的那一份，25 MB）。
// 贴图是解析式生成的，重跑 blender/build_scene.py 就能再生，
// 默认不进包（移动端 APK 不该带这份）；需要时用 --with-sources 带上。
const SOURCE_TEX_DIR = 'assets/scene/textures/src/';

async function walk(dir, base = dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    const rel = path.relative(base, abs).replace(/\\/g, '/');
    if (e.isDirectory()) {
      if (EXCLUDE_DIRS.has(e.name)) continue;
      out.push(...await walk(abs, base));
    } else {
      if (EXCLUDE_FILES.has(e.name)) continue;
      if (EXCLUDE_PREFIX.some((p) => e.name.startsWith(p))) continue;
      if (EXCLUDE_SUFFIX.some((s) => e.name.endsWith(s))) continue;
      out.push({ abs, rel, size: (await stat(abs)).size });
    }
  }
  return out;
}

// ---- 最小 ZIP 写入器（deflate + CRC32）----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosTime(d) {
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31);
  const date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, date };
}

async function main() {
  const args = process.argv.slice(2);
  let outPath = null;
  const includeDist = args.includes('--include-dist');
  const withSources = args.includes('--with-sources');
  for (let i = 0; i < args.length; i++) if (args[i] === '--out') outPath = path.resolve(args[++i]);

  const pkg = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.version || '1.0.0';
  if (!outPath) {
    const stamp = new Date().toISOString().slice(0, 10);
    outPath = path.resolve(ROOT, '..', `MossRoute-${version}-${stamp}.zip`);
  }

  console.log(`[package] 收集文件：${ROOT}`);
  const files = (await walk(ROOT)).filter((f) => {
    const top = f.rel.split('/')[0];
    if (top === 'dist') return includeDist;
    if (!withSources && f.rel.startsWith(SOURCE_TEX_DIR)) return false;
    return true;
  });
  if (!withSources) {
    const skipped = (await walk(ROOT)).filter((f) => f.rel.startsWith(SOURCE_TEX_DIR));
    const mb = skipped.reduce((a, f) => a + f.size, 0) / 1048576;
    if (skipped.length) {
      console.log(`[package] 跳过 ${skipped.length} 张高分辨率原图（${mb.toFixed(1)} MB，`
        + '可用 --with-sources 带上）');
    }
  }

  // 顶层放一份清单
  const manifest = {
    project: 'MossRoute 苔径速运',
    version,
    packagedAt: new Date().toISOString(),
    fileCount: files.length,
    files: files.map((f) => ({ path: f.rel, bytes: f.size })),
  };
  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');

  const entries = [
    { rel: 'DELIVERY_MANIFEST.json', buf: manifestBuf, mtime: new Date() },
  ];
  for (const f of files) {
    const { readFile } = await import('node:fs/promises');
    entries.push({ rel: f.rel, buf: await readFile(f.abs), mtime: (await stat(f.abs)).mtime });
  }

  const chunks = [];
  const central = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.rel.replace(/\\/g, '/'), 'utf8');
    const comp = await deflateRawAsync(e.buf, { level: 9 });
    const useDeflate = comp.length < e.buf.length;
    const data = useDeflate ? comp : e.buf;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(e.buf);
    const { time, date } = dosTime(e.mtime);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);   // UTF-8 文件名
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(e.buf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    chunks.push(local, nameBuf, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(time, 12);
    cd.writeUInt16LE(date, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(e.buf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);

    offset += local.length + nameBuf.length + data.length;
  }

  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);

  await mkdir(path.dirname(outPath), { recursive: true });
  const out = createWriteStream(outPath);
  for (const c of chunks) out.write(c);
  out.write(centralBuf);
  out.write(end);
  await new Promise((res, rej) => { out.end(() => res()); out.on('error', rej); });

  const total = entries.reduce((a, e) => a + e.buf.length, 0);
  console.log(`[package] 已写出 ${outPath}`);
  console.log(`[package] 文件 ${entries.length} 个 / 原始 ${(total / 1024 / 1024).toFixed(2)} MB / `
    + `压缩后 ${((await stat(outPath)).size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error('[package] 失败：', err);
  process.exit(1);
});
