#!/usr/bin/env node
/**
 * MossRoute — 资产契约校验器
 *
 * 依据 docs/ASSET_CONTRACT.md 校验 Blender 导出的运行时资产：
 *   1. level.gltf 能被自研 glTF 解析器解析
 *   2. glTF 里用到的材质名都存在于 materials.json
 *   3. instances.json 引用的实例网格文件都存在
 *   4. terrain_height.bin / terrain_surface.bin 尺寸与 terrain_height.json 一致
 *   5. 4 个轮子锚点齐全
 *   6. 高度图轴序与地形网格一致（col↔引擎X, row↔引擎Z）—— 错轴会让车浮空/陷地
 *
 * 用法：node tools/validate_scene.mjs [--scene assets/scene]
 */

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadGLTF, flattenNodes } from '../engine/core/gltf.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const problems = [];
const notes = [];
let checks = 0;

function check(name, ok, detail) {
  checks++;
  const line = `[${ok ? ' OK ' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`;
  console.log(line);
  if (!ok) problems.push(name + (detail ? '：' + detail : ''));
}

/** 把本地目录映射成 fetch 兼容的读取器 */
function localFetch(baseDir) {
  return async (url) => {
    const rel = url.replace(/^https?:\/\/[^/]+\//, '');
    const abs = path.resolve(baseDir, rel);
    const buf = await readFile(abs);
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(buf.toString('utf8')),
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    };
  };
}

async function exists(p) {
  try { await stat(p); return true; } catch { return false; }
}

async function main() {
  const argScene = process.argv.indexOf('--scene');
  const sceneDir = path.resolve(ROOT, argScene > -1 ? process.argv[argScene + 1] : 'assets/scene');
  console.log(`校验目录：${sceneDir}\n`);

  const fetchImpl = localFetch(sceneDir);

  // ---------- 1. 解析 level.gltf ----------
  let gltf = null;
  try {
    gltf = await loadGLTF(path.join(sceneDir, 'level.gltf').replace(/\\/g, '/'), fetchImpl);
    check('level.gltf 可被解析', true, `${gltf.meshes.length} 网格 / ${gltf.nodes.length} 节点 / ${gltf.materials.length} 材质`);
  } catch (err) {
    check('level.gltf 可被解析', false, err.message);
    return finish();
  }

  const nodeNames = gltf.nodes.map((n) => n.name);
  const meshNames = gltf.meshes.map((m) => m.name);

  // ---------- 2. 材质表 ----------
  let materialsJson = null;
  try {
    materialsJson = JSON.parse(await readFile(path.join(sceneDir, 'materials.json'), 'utf8'));
    const declared = new Set((materialsJson.materials || []).map((m) => m.name));
    const used = new Set(gltf.materials.map((m) => m.name));
    const missing = [...used].filter((n) => !declared.has(n));
    check('材质名都在 materials.json 中', missing.length === 0,
      missing.length ? '缺失: ' + missing.slice(0, 6).join(', ') : `${used.size} 个材质全部登记`);
  } catch (err) {
    check('materials.json 可读', false, err.message);
  }

  // ---------- 3. 实例网格文件 ----------
  try {
    const inst = JSON.parse(await readFile(path.join(sceneDir, 'instances.json'), 'utf8'));
    const entries = Object.entries(inst.meshes || {});
    const missing = [];
    let total = 0;
    for (const [name, def] of entries) {
      total += (def.instances || []).length;
      const rel = String(def.file || '').replace('textures/../', '');
      if (!(await exists(path.join(sceneDir, rel)))) missing.push(name);
    }
    check('实例网格文件都存在', missing.length === 0,
      missing.length ? '缺失: ' + missing.join(', ') : `${entries.length} 个网格 / ${total} 个实例`);
  } catch (err) {
    check('instances.json 可读', false, err.message);
  }

  // ---------- 4. 高度图尺寸 ----------
  let meta = null;
  try {
    meta = JSON.parse(await readFile(path.join(sceneDir, 'terrain_height.json'), 'utf8'));
    const res = meta.resolution;
    const hBytes = (await stat(path.join(sceneDir, 'terrain_height.bin'))).size;
    const sBytes = (await stat(path.join(sceneDir, 'terrain_surface.bin'))).size;
    const expectH = res * res * 4;
    const expectS = res * res;
    check('高度图/表面图尺寸一致', hBytes === expectH && sBytes === expectS,
      `res=${res} height=${hBytes}/${expectH} surface=${sBytes}/${expectS}`);
    const minOK = Array.isArray(meta.min) && meta.min.length === 2;
    const maxOK = Array.isArray(meta.max) && meta.max.length === 2;
    check('terrain_height.json 元信息完整', minOK && maxOK,
      `min=${JSON.stringify(meta.min)} max=${JSON.stringify(meta.max)}`);
  } catch (err) {
    check('高度图文件可读', false, err.message);
  }

  // ---------- 5. 轮子锚点 ----------
  const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'];
  const missingWheels = wheels.filter((w) => !nodeNames.includes(w));
  check('4 个轮子锚点齐全', missingWheels.length === 0,
    missingWheels.length ? '缺失: ' + missingWheels.join(', ') : wheels.join(', '));
  const truckRoot = nodeNames.find((n) => /^Truck/i.test(n) && !gltf.nodes[nodeNames.indexOf(n)].mesh);
  check('存在玩家车辆根节点', !!truckRoot, truckRoot || '未找到 Truck* 根节点');

  // ---------- 6. 高度图轴序 vs 地形网格 ----------
  if (meta) {
    const terrainIdx = gltf.meshes.findIndex((m) => /terrain/i.test(m.name || ''));
    if (terrainIdx < 0) {
      check('高度图轴序与地形网格一致', false, '未在 level.gltf 中找到 Terrain 网格');
    } else {
      const flat = flattenNodes(gltf);
      const entry = flat.find((e) => e.node.mesh === terrainIdx);
      const world = entry ? entry.world : null;
      const pts = [];
      for (const prim of gltf.meshes[terrainIdx].primitives) {
        const p = prim.positions;
        for (let i = 0; i < p.length; i += 3) {
          const x = world ? (world[0] * p[i] + world[4] * p[i + 1] + world[8] * p[i + 2] + world[12]) : p[i];
          const y = world ? (world[1] * p[i] + world[5] * p[i + 1] + world[9] * p[i + 2] + world[13]) : p[i + 1];
          const z = world ? (world[2] * p[i] + world[6] * p[i + 1] + world[10] * p[i + 2] + world[14]) : p[i + 2];
          pts.push([x, y, z]);
        }
      }
      if (!pts.length) {
        check('高度图轴序与地形网格一致', false, '地形网格没有顶点');
      } else {
        // 地形是规则晶格；带"微缩底盘"侧壁时边界 (x,z) 有两个顶点（顶面 + 裙边），
        // 只保留最高者，避免裙边高度污染比对。
        const xs = [...new Set(pts.map((p) => +p[0].toFixed(4)))].sort((a, b) => a - b);
        const zs = [...new Set(pts.map((p) => +p[2].toFixed(4)))].sort((a, b) => a - b);
        const nx = xs.length, nz = zs.length;
        const x0 = xs[0], z0 = zs[0];
        const dx = nx > 1 ? (xs[1] - xs[0]) : 1;
        const dz = nz > 1 ? (zs[1] - zs[0]) : 1;
        const H = new Float32Array(nx * nz).fill(NaN);
        for (const [x, y, z] of pts) {
          const i = Math.round((x - x0) / dx);
          const j = Math.round((z - z0) / dz);
          if (i < 0 || i >= nx || j < 0 || j >= nz) continue;
          const k = i * nz + j;
          if (Number.isNaN(H[k]) || y > H[k]) H[k] = y;
        }
        const sampleMesh = (x, z) => {
          const fi = (x - x0) / dx, fj = (z - z0) / dz;
          const i0 = Math.floor(fi), j0 = Math.floor(fj);
          const tx = fi - i0, tz = fj - j0;
          const g = (i, j) => H[i * nz + j];
          const h00 = g(i0, j0), h10 = g(i0 + 1, j0), h01 = g(i0, j0 + 1), h11 = g(i0 + 1, j0 + 1);
          if ([h00, h10, h01, h11].some(Number.isNaN)) return NaN;
          return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
        };

        const res2 = meta.resolution;
        const hBuf2 = await readFile(path.join(sceneDir, 'terrain_height.bin'));
        const map2 = new Float32Array(hBuf2.buffer.slice(hBuf2.byteOffset, hBuf2.byteOffset + hBuf2.byteLength));
        const [mnX, mnZ] = meta.min, [mxX, mxZ] = meta.max;

        const score = (pick) => {
          let maxErr = 0, hits = 0;
          for (let r = 0; r < res2; r += 3) {
            for (let c = 0; c < res2; c += 3) {
              const x = mnX + (c / (res2 - 1)) * (mxX - mnX);
              const z = mnZ + (r / (res2 - 1)) * (mxZ - mnZ);
              const h = sampleMesh(x, z);
              if (Number.isNaN(h)) continue;
              maxErr = Math.max(maxErr, Math.abs(pick(r, c) - h));
              hits++;
            }
          }
          return { maxErr, hits };
        };

        const expected = score((r, c) => map2[r * res2 + c]);
        const transposed = score((r, c) => map2[c * res2 + r]);
        // 网格离散化会带来 ~0.15 m 量级误差；转置错轴则是米级
        const ok = expected.maxErr < 0.35 && expected.maxErr < transposed.maxErr;
        check('高度图轴序与地形网格一致', ok,
          `引擎轴序 maxErr=${expected.maxErr.toFixed(3)} m（${expected.hits} 采样），`
          + `转置轴序 maxErr=${transposed.maxErr.toFixed(3)} m`);
        if (!ok) {
          notes.push('高度图行/列轴序与地形网格不匹配：导出端必须按 col↔引擎X、row↔引擎Z 写盘');
        }
      }
    }
  }

  return finish();
}

function finish() {
  console.log('');
  if (notes.length) {
    console.log('提示：');
    for (const n of notes) console.log('  · ' + n);
    console.log('');
  }
  if (problems.length) {
    console.log(`校验未通过：${problems.length}/${checks} 项失败`);
    for (const p of problems) console.log('  · ' + p);
    process.exit(1);
  }
  console.log(`校验通过：${checks}/${checks} 项`);
  process.exit(0);
}

main().catch((err) => {
  console.error('校验器异常：', err);
  process.exit(1);
});
