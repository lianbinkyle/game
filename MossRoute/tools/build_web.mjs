/**
 * MossRoute — Web 发行包构建
 * 把 web/ engine/ game/ assets/ 汇总成 dist/（Capacitor 的 webDir，或直接部署的静态站点）
 *
 * 用法：node tools/build_web.mjs [--out dist] [--minify]
 */
import { cp, mkdir, rm, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

/**
 * 不进发行包的资源。
 *
 * - `textures/src/` 是降分辨率之前的高分辨率原图（25.4 MB），
 *   解析式生成、随时可由 blender/build_scene.py 再生，运行时也不读它；
 * - `*.orig` 是流水线加工前的备份副本；
 * - `textures/_*.astc` 是编码验证时留下的实验产物，textures/index.json 里没有引用。
 *
 * 少带这 34 MB，APK 才能压在 30 MB 以内（见 docs/MOBILE.md 的性能守护）。
 */
function skipAsset(rel) {
  if (rel.endsWith('.orig')) return true;
  if (rel.startsWith('textures/src/')) return true;
  if (/^textures\/_/.test(rel)) return true;
  return false;
}

/** 带过滤的递归拷贝（Node 的 cp 不支持排除规则） */
async function copyFiltered(src, dst, relBase = '') {
  const { readdir } = await import('node:fs/promises');
  let n = 0;
  for (const entry of await readdir(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await mkdir(d, { recursive: true });
      n += await copyFiltered(s, d, rel);
    } else {
      if (skipAsset(rel)) continue;
      await cp(s, d);
      n++;
    }
  }
  return n;
}

async function dirSize(dir) {
  let total = 0;
  let files = 0;
  const walk = async (d) => {
    for (const entry of await (await import('node:fs/promises')).readdir(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) await walk(p);
      else { total += (await stat(p)).size; files++; }
    }
  };
  if (existsSync(dir)) await walk(dir);
  return { total, files };
}

async function countFiles(dir) {
  const { readdir } = await import('node:fs/promises');
  let n = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += await countFiles(path.join(dir, entry.name));
    else n++;
  }
  return n;
}

async function main() {
  const outIdx = process.argv.indexOf('--out');
  const out = path.resolve(ROOT, outIdx > 0 ? process.argv[outIdx + 1] : 'dist');

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const copies = [
    ['web', out],            // index.html + styles.css 落到根
    ['engine', path.join(out, 'engine')],
    ['game', path.join(out, 'game')],
  ];
  for (const [from, to] of copies) {
    const src = path.join(ROOT, from);
    if (!existsSync(src)) continue;
    if (from === 'web') {
      const page = await readFile(path.join(src, 'index.html'), 'utf8');
      await writeFile(path.join(to, 'index.html'), page.replace('../game/main.js', './game/main.js'));
      await cp(path.join(src, 'styles.css'), path.join(to, 'styles.css'));
      const vendor = path.join(src, 'vendor');
      if (existsSync(vendor)) await cp(vendor, path.join(to, 'vendor'), { recursive: true });
    } else {
      await cp(src, to, { recursive: true });
    }
  }

  // 资源：优先带 ASTC 纹理，体积小很多；src/ 原图与 .orig 备份不进包
  const sceneSrc = path.join(ROOT, 'assets', 'scene');
  let skipped = 0;
  if (existsSync(sceneSrc)) {
    const before = await countFiles(sceneSrc);
    await copyFiltered(sceneSrc, path.join(out, 'assets', 'scene'));
    skipped = before - await countFiles(path.join(out, 'assets', 'scene'));
    if (skipped) console.log(`[build:web] 跳过 ${skipped} 个非运行时资源（高分辨率原图 / .orig 备份）`);
  }

  // manifest
  const stats = {
    builtAt: new Date().toISOString(),
    files: [],
    totalBytes: 0,
  };
  const walk = async (d, rel = '') => {
    const { readdir } = await import('node:fs/promises');
    for (const entry of await readdir(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(p, r);
      else {
        const s = (await stat(p)).size;
        stats.files.push({ path: r, bytes: s });
        stats.totalBytes += s;
      }
    }
  };
  await walk(out);
  stats.fileCount = stats.files.length;
  await writeFile(path.join(out, 'build-manifest.json'), JSON.stringify(stats, null, 2), 'utf8');

  const mb = (stats.totalBytes / 1024 / 1024).toFixed(2);
  console.log(`[build:web] 输出 ${out}`);
  console.log(`[build:web] ${stats.fileCount} 个文件，共 ${mb} MB`);
  const big = stats.files.sort((a, b) => b.bytes - a.bytes).slice(0, 6);
  for (const f of big) {
    console.log(`  ${(f.bytes / 1024).toFixed(0).padStart(7)} KB  ${f.path}`);
  }
}

main().catch((err) => {
  console.error('[build:web] 失败:', err);
  process.exit(1);
});
