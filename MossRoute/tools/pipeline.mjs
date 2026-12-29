/**
 * MossRoute — 资产转换流水线
 *
 *  1. 用 Meshoptimizer 对 Blender 导出的网格做减面，生成 LOD 链（1.0 / 0.5 / 0.25）
 *  2. 用 ASTC Encoder 把 PNG 纹理压成 .astc，同时保留 PNG 作为兼容回退
 *  3. 生成 textures/index.json（运行时按设备能力挑格式）与 pipeline-report.json
 *
 * 用法：
 *   node tools/pipeline.mjs [--scene assets/scene] [--astc <astcenc.exe>] [--lods 3]
 */

import { readFile, writeFile, readdir, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MeshoptSimplifier } from 'meshoptimizer';

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const ASTC_DEFAULT = path.resolve(ROOT, '..', '_toolchain', 'bin', 'astcenc-avx2.exe');

function parseArgs(argv) {
  const opts = {
    scene: path.join(ROOT, 'assets', 'scene'), astc: ASTC_DEFAULT, lods: 3,
    ratios: [0.5, 0.25], mergeGrid: 3, quiet: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scene') opts.scene = path.resolve(argv[++i]);
    else if (a === '--astc') opts.astc = path.resolve(argv[++i]);
    else if (a === '--lods') opts.lods = parseInt(argv[++i], 10);
    else if (a === '--merge-grid') opts.mergeGrid = parseInt(argv[++i], 10);
    else if (a === '--quiet') opts.quiet = true;
  }
  return opts;
}

const log = (...a) => { if (!parseArgs.quiet) console.log(...a); };

// ------------------------------------------------------------ 文件系统版 fetch
function makeFileFetch(baseDir) {
  return async (url) => {
    const p = url.startsWith('file://') ? url.slice(7) : path.join(baseDir, url);
    const buf = await readFile(p);
    const ct = p.endsWith('.gltf') ? 'application/json' : p.endsWith('.png') ? 'image/png' : 'application/octet-stream';
    return {
      ok: true, status: 200,
      json: async () => JSON.parse(buf.toString('utf8')),
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    };
  };
}

// ------------------------------------------------------------ 网格减面
async function buildLods(gltf, binBuffer, lodCount, ratios, state) {
  await MeshoptSimplifier.ready;
  const report = { meshes: [], trianglesBefore: 0, trianglesAfter: 0 };

  const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const NUMC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  function readAccessor(index) {
    const acc = gltf.accessors[index];
    const bv = gltf.bufferViews[acc.bufferView];
    const comps = NUMC[acc.type];
    const Ctor = COMP[acc.componentType];
    const base = binBuffer;
    // 归一化整数必须存进 Float32Array，否则 0.93 会被截断成 0
    const asFloat = !!acc.normalized || acc.componentType === 5126;
    const out = asFloat ? new Float32Array(acc.count * comps) : new Ctor(acc.count * comps);
    const stride = bv.byteStride || comps * Ctor.BYTES_PER_ELEMENT;
    const start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const dv = new DataView(base.buffer, base.byteOffset, base.byteLength);
    for (let i = 0; i < acc.count; i++) {
      for (let k = 0; k < comps; k++) {
        const off = start + i * stride + k * Ctor.BYTES_PER_ELEMENT;
        let v;
        // 必须按 componentType 区分：5126 是 float32，不能当成 uint32 读
        switch (acc.componentType) {
          case 5126: v = dv.getFloat32(off, true); break;
          case 5125: v = dv.getUint32(off, true); break;
          case 5123: v = dv.getUint16(off, true); break;
          case 5122: v = dv.getInt16(off, true); break;
          case 5120: v = dv.getInt8(off); break;
          default: v = dv.getUint8(off);
        }
        out[i * comps + k] = v;
      }
    }
    return out;
  }

  // 把新顶点/索引写进 BIN 尾部，并登记 bufferView / accessor
  const chunks = state.chunks;
  const align4 = (n) => (n + 3) & ~3;

  function appendBufferView(bytes, target) {
    const padding = align4(state.offset) - state.offset;
    if (padding) { chunks.push(Buffer.alloc(padding)); state.offset += padding; }
    const offset = state.offset;
    chunks.push(bytes);
    state.offset += bytes.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    return gltf.bufferViews.length - 1;
  }

  function appendAccessor(bufferView, comps, count, type, componentType, min, max) {
    gltf.accessors.push({
      bufferView, componentType, count, type,
      ...(min ? { min } : {}), ...(max ? { max } : {}),
    });
    return gltf.accessors.length - 1;
  }

  const lodMeshes = [];
  // 只给仍被节点引用的网格生成 LOD（合并后旧网格已无节点引用）
  const referenced = new Set();
  for (const n of gltf.nodes) if (n.mesh !== undefined && n.mesh !== null) referenced.add(n.mesh);

  for (let mi = 0; mi < gltf.meshes.length; mi++) {
    if (!referenced.has(mi)) continue;
    const mesh = gltf.meshes[mi];
    const prim = mesh.primitives[0];
    if (!prim || prim.indices === undefined || prim.attributes.POSITION === undefined) continue;
    // meshoptimizer 的 WASM 入口要求索引必须是 Uint32Array、顶点必须是 Float32Array，
    // 直接喂 Uint16Array 会在 WASM 里触发 "Assertion failed"。
    const rawIndices = readAccessor(prim.indices);
    const indices = rawIndices instanceof Uint32Array ? rawIndices : Uint32Array.from(rawIndices);
    const rawPositions = readAccessor(prim.attributes.POSITION);
    const positions = rawPositions instanceof Float32Array ? rawPositions : Float32Array.from(rawPositions);
    const tris = indices.length / 3;
    report.trianglesBefore += tris;

    // 预检：索引越界或非有限顶点会让减面器在 WASM 里直接断言失败
    const vcount = positions.length / 3;
    let invalid = false;
    for (let i = 0; i < indices.length; i++) {
      if (indices[i] >= vcount) { invalid = true; break; }
    }
    if (!invalid) {
      for (let i = 0; i < positions.length; i++) {
        if (!Number.isFinite(positions[i])) { invalid = true; break; }
      }
    }
    if (invalid) {
      console.warn(`[pipeline] ${mesh.name} 跳过 LOD：索引越界或顶点含非有限值`);
      report.meshes.push({ name: mesh.name, triangles: tris, lods: [] });
      continue;
    }

    // 拓扑预检：Blender 平面着色导出的网格常常是一堆**互不相连的孤立三角形**
    // （每个三角形三条边都是边界边、顶点位置大量重合）。
    // 这种网格没有可合并的邻接关系，减面器要么在低目标下断言失败、
    // 要么返回个位数索引的垃圾结果，意义也不大 —— 直接跳过 LOD。
    const edgeUse = new Map();
    for (let i = 0; i < indices.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const u = indices[i + e], v = indices[i + ((e + 1) % 3)];
        const key = u < v ? u * 1e7 + v : v * 1e7 + u;
        edgeUse.set(key, (edgeUse.get(key) || 0) + 1);
      }
    }
    let sharedEdges = 0;
    for (const [, c] of edgeUse) if (c > 1) sharedEdges++;
    if (sharedEdges * 2 < indices.length / 3) {
      report.meshes.push({ name: mesh.name, triangles: tris, lods: [], skipped: '无共享边（孤立三角形）' });
      continue;
    }

    const chain = [];
    for (let l = 0; l < Math.min(lodCount - 1, ratios.length); l++) {
      const ratio = ratios[l];
      const target = Math.max(12, Math.floor(indices.length * ratio));
      // 目标索引数太小（或原网格本来就只有几十个三角形）时，
      // meshoptimizer 会在 WASM 里直接断言失败，而这种网格减面本来也省不下什么。
      if (target < 24 || indices.length < 96) break;
      let simplified;
      try {
        simplified = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.02, ['LockBorder']);
      } catch (err) {
        // LockBorder 在某些退化网格上会触发断言，退一步用无选项重试
        try {
          simplified = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.02);
        } catch (err2) {
          console.warn(`[pipeline] ${mesh.name} LOD${l + 1} 减面失败: ${err2.message}`);
          break;
        }
      }
      if (!simplified || simplified.length >= indices.length) break;
      // 减面结果必须是完整三角形的整数倍；返回个位数索引说明减面器没能真正工作
      if (simplified.length % 3 !== 0 || simplified.length < 3) break;

      // 顶点压缩：只保留被引用的顶点
      const remap = new Int32Array(positions.length / 3).fill(-1);
      const newIndices = new Uint32Array(simplified.length);
      let n = 0;
      for (let i = 0; i < simplified.length; i++) {
        const v = simplified[i];
        if (remap[v] === -1) remap[v] = n++;
        newIndices[i] = remap[v];
      }
      const newPositions = new Float32Array(n * 3);
      for (let v = 0; v < remap.length; v++) {
        if (remap[v] === -1) continue;
        newPositions[remap[v] * 3] = positions[v * 3];
        newPositions[remap[v] * 3 + 1] = positions[v * 3 + 1];
        newPositions[remap[v] * 3 + 2] = positions[v * 3 + 2];
      }

      const posBytes = Buffer.from(newPositions.buffer, newPositions.byteOffset, newPositions.byteLength);
      const posView = appendBufferView(posBytes, 34962);
      // glTF 规范要求 POSITION accessor 带 min/max
      const pMin = [Infinity, Infinity, Infinity];
      const pMax = [-Infinity, -Infinity, -Infinity];
      for (let v = 0; v < n; v++) {
        for (let c = 0; c < 3; c++) {
          const val = newPositions[v * 3 + c];
          if (val < pMin[c]) pMin[c] = val;
          if (val > pMax[c]) pMax[c] = val;
        }
      }
      const posAcc = appendAccessor(posView, 3, n, 'VEC3', 5126, pMin, pMax);

      const idxBytes = Buffer.from(newIndices.buffer, newIndices.byteOffset, newIndices.byteLength);
      const idxView = appendBufferView(idxBytes, 34963);
      const idxAcc = appendAccessor(idxView, 1, newIndices.length, 'SCALAR', 5125);

      const attributes = { POSITION: posAcc };
      // 法线/UV 沿用原 accessor（顶点被压缩后索引会错位 → 保守起见只保留位置，法线重算代价高）
      // 为了正确性，法线与 UV 按新索引重新取原顶点数据
      const origNormals = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
      const origUVs = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(prim.attributes.TEXCOORD_0) : null;
      if (origNormals) {
        const arr = new Float32Array(n * 3);
        for (let v = 0; v < remap.length; v++) {
          if (remap[v] === -1) continue;
          arr[remap[v] * 3] = origNormals[v * 3];
          arr[remap[v] * 3 + 1] = origNormals[v * 3 + 1];
          arr[remap[v] * 3 + 2] = origNormals[v * 3 + 2];
        }
        const bv = appendBufferView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), 34962);
        attributes.NORMAL = appendAccessor(bv, 3, n, 'VEC3', 5126);
      }
      if (origUVs) {
        const arr = new Float32Array(n * 2);
        for (let v = 0; v < remap.length; v++) {
          if (remap[v] === -1) continue;
          arr[remap[v] * 2] = origUVs[v * 2];
          arr[remap[v] * 2 + 1] = origUVs[v * 2 + 1];
        }
        const bv = appendBufferView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), 34962);
        attributes.TEXCOORD_0 = appendAccessor(bv, 2, n, 'VEC2', 5126);
      }

      gltf.meshes.push({
        name: `${mesh.name}#lod${l + 1}`,
        primitives: [{ attributes, indices: idxAcc, material: prim.material, mode: prim.mode ?? 4 }],
      });
      chain.push({ index: gltf.meshes.length - 1, ratio, triangles: newIndices.length / 3 });
    }
    report.meshes.push({ name: mesh.name, trianglesBefore: tris, lods: chain });
    report.trianglesAfter += tris;   // LOD0 仍是原网格
  }

  return { chunks, report };
}

// ------------------------------------------------------------ 孤儿节点剪枝
/**
 * 删除场景树里不可达的节点，并重新紧凑化 BIN。
 *
 * 背景：Blender 端为了压 Draw Call 已经把静态道具合并成了 `Merged_*` 节点，
 * 但合并前的原始道具对象仍留在导出文件里 —— 它们既没有父节点也没有子节点，
 * 成了「孤儿」。引擎只渲染 `scenes[scene].nodes` 可达的节点，所以这批几何
 * 永远不会被显示，却实打实撑起了大半个 level.bin（下载、白解码都要付钱）。
 *
 * 这里做两件事：
 *   1) 删掉不可达节点，以及只被它们引用的 mesh / accessor / bufferView；
 *   2) 把保留下来的 bufferView 紧密重排，产出一个更小的 BIN，并同步改写
 *      所有索引（node / mesh / accessor / bufferView）。
 *
 * 返回紧凑化后的 BIN；调用方需要用返回值替换原来的 binBuffer。
 */
function pruneOrphanNodes(gltf, binBuffer) {
  const scenes = gltf.scenes || [];
  const scene = scenes[gltf.scene ?? 0];
  const roots = (scene && scene.nodes && scene.nodes.length) ? scene.nodes : [0];

  // --- 1. 可达节点集合 ---
  const reach = new Set();
  const stack = [...roots];
  while (stack.length) {
    const i = stack.pop();
    if (reach.has(i) || !gltf.nodes[i]) continue;
    reach.add(i);
    for (const c of gltf.nodes[i].children || []) stack.push(c);
  }
  const orphanNodes = [];
  for (let i = 0; i < gltf.nodes.length; i++) if (!reach.has(i)) orphanNodes.push(i);
  if (!orphanNodes.length) {
    return { prunedNodes: 0, prunedMeshes: 0, before: binBuffer.length, after: binBuffer.length, bin: binBuffer };
  }

  // --- 2. 保留的 mesh ---
  const keepMeshes = new Set();
  for (const i of reach) {
    const n = gltf.nodes[i];
    if (n.mesh !== undefined && n.mesh !== null) keepMeshes.add(n.mesh);
  }

  // --- 3. 保留的 accessor ---
  const keepAccessors = new Set();
  const addPrimAccessors = (prim) => {
    for (const k of Object.keys(prim.attributes || {})) keepAccessors.add(prim.attributes[k]);
    if (prim.indices !== undefined && prim.indices !== null) keepAccessors.add(prim.indices);
    for (const t of prim.targets || []) {
      for (const k of Object.keys(t)) keepAccessors.add(t[k]);
    }
  };
  for (const mi of keepMeshes) {
    const mesh = gltf.meshes[mi];
    if (!mesh) continue;
    for (const prim of mesh.primitives || []) addPrimAccessors(prim);
  }
  // 动画 / 蒙皮也要留住它们引用的 accessor
  for (const anim of gltf.animations || []) {
    for (const s of anim.samplers || []) {
      if (s.input !== undefined) keepAccessors.add(s.input);
      if (s.output !== undefined) keepAccessors.add(s.output);
    }
  }
  for (const skin of gltf.skins || []) {
    if (skin.inverseBindMatrices !== undefined) keepAccessors.add(skin.inverseBindMatrices);
  }

  // --- 4. 保留的 bufferView ---
  const keepViews = new Set();
  for (const ai of keepAccessors) {
    const a = gltf.accessors[ai];
    if (a && a.bufferView !== undefined && a.bufferView !== null) keepViews.add(a.bufferView);
  }
  for (const img of gltf.images || []) {
    if (img.bufferView !== undefined && img.bufferView !== null) keepViews.add(img.bufferView);
  }

  // --- 5. 重排 bufferView，产出紧凑 BIN ---
  const oldViews = gltf.bufferViews || [];
  const viewRemap = new Map();
  const newViews = [];
  const parts = [];
  let offset = 0;
  for (let vi = 0; vi < oldViews.length; vi++) {
    if (!keepViews.has(vi)) continue;
    const v = oldViews[vi];
    const src = v.byteOffset || 0;
    const len = v.byteLength;
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); offset += pad; }
    parts.push(binBuffer.subarray(src, src + len));
    const nv = { ...v, byteOffset: offset, byteLength: len };
    viewRemap.set(vi, newViews.length);
    newViews.push(nv);
    offset += len;
  }
  const newBin = Buffer.concat(parts);

  // --- 6. 重映射 accessor ---
  const accRemap = new Map();
  const newAccessors = [];
  for (let ai = 0; ai < gltf.accessors.length; ai++) {
    if (!keepAccessors.has(ai)) continue;
    const a = gltf.accessors[ai];
    const nv = { ...a };
    if (a.bufferView !== undefined && a.bufferView !== null) nv.bufferView = viewRemap.get(a.bufferView);
    accRemap.set(ai, newAccessors.length);
    newAccessors.push(nv);
  }

  // --- 7. 重映射 mesh ---
  const meshRemap = new Map();
  const newMeshes = [];
  for (let mi = 0; mi < gltf.meshes.length; mi++) {
    if (!keepMeshes.has(mi)) continue;
    const m = gltf.meshes[mi];
    const prims = (m.primitives || []).map((p) => {
      const attributes = {};
      for (const k of Object.keys(p.attributes || {})) attributes[k] = accRemap.get(p.attributes[k]);
      const np = { ...p, attributes };
      if (p.indices !== undefined && p.indices !== null) np.indices = accRemap.get(p.indices);
      if (p.targets) {
        np.targets = p.targets.map((t) => {
          const nt = {};
          for (const k of Object.keys(t)) nt[k] = accRemap.get(t[k]);
          return nt;
        });
      }
      return np;
    });
    meshRemap.set(mi, newMeshes.length);
    newMeshes.push({ ...m, primitives: prims });
  }

  // --- 8. 重映射 node（两遍：先算索引，再填 children） ---
  const nodeRemap = new Map();
  const newNodes = [];
  for (let i = 0; i < gltf.nodes.length; i++) {
    if (!reach.has(i)) continue;
    nodeRemap.set(i, newNodes.length);
    newNodes.push({ ...gltf.nodes[i] });
  }
  for (let i = 0; i < gltf.nodes.length; i++) {
    if (!reach.has(i)) continue;
    const nn = newNodes[nodeRemap.get(i)];
    const src = gltf.nodes[i];
    if (src.mesh !== undefined && src.mesh !== null) nn.mesh = meshRemap.get(src.mesh);
    if (src.children) {
      nn.children = src.children.map((c) => nodeRemap.get(c)).filter((v) => v !== undefined);
    }
  }

  // --- 9. 写回 gltf ---
  const oldMeshCount = gltf.meshes.length;
  gltf.nodes = newNodes;
  gltf.meshes = newMeshes;
  gltf.accessors = newAccessors;
  gltf.bufferViews = newViews;
  for (const s of gltf.scenes || []) {
    if (s.nodes) s.nodes = s.nodes.map((n) => nodeRemap.get(n)).filter((v) => v !== undefined);
  }
  if (gltf.buffers && gltf.buffers[0]) gltf.buffers[0].byteLength = newBin.length;

  return {
    prunedNodes: orphanNodes.length,
    prunedMeshes: oldMeshCount - newMeshes.length,
    before: binBuffer.length,
    after: newBin.length,
    bin: newBin,
  };
}

// ------------------------------------------------------------ 静态物件合并
/**
 * 把静态道具按「材质 × 空间格」合并成大网格。
 *
 * 动机：Blender 导出的场景里每个道具都是一个独立网格（几百个），
 * 逐个 draw 会让 Draw Call 达到数百个，移动端光是提交命令就吃不消，
 * 而且反射探针 Pass 要把整个场景重画 6 遍，代价被放大 6 倍。
 *
 * 合并规则：
 *   - 同一材质 + 同一空间格 → 一个网格、一次 draw call；
 *   - 保留空间分块，视锥剔除依然有效（不会把整张地图的道具塞进一个包围球）；
 *   - 排除地形（要独立 UV2 光照贴图与 LOD）、水体（专用着色器）、
 *     玩家车辆子树（由车辆物理驱动，不能烘进静态网格）。
 */
function mergeStaticByMaterial(gltf, state, binBuffer, opts = {}) {
  const gridCount = opts.grid ?? 3;          // 每轴空间分块数
  const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const NUMC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  const dv = new DataView(binBuffer.buffer, binBuffer.byteOffset, binBuffer.byteLength);
  function readAccessor(index) {
    const acc = gltf.accessors[index];
    const bv = gltf.bufferViews[acc.bufferView];
    const comps = NUMC[acc.type];
    const Ctor = COMP[acc.componentType];
    // 归一化整数必须存进 Float32Array，否则 0.93 会被截断成 0
    const asFloat = !!acc.normalized || acc.componentType === 5126;
    const out = asFloat ? new Float32Array(acc.count * comps) : new Ctor(acc.count * comps);
    const stride = bv.byteStride || comps * Ctor.BYTES_PER_ELEMENT;
    const start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    for (let i = 0; i < acc.count; i++) {
      for (let k = 0; k < comps; k++) {
        const off = start + i * stride + k * Ctor.BYTES_PER_ELEMENT;
        let v;
        switch (acc.componentType) {
          case 5126: v = dv.getFloat32(off, true); break;
          case 5125: v = dv.getUint32(off, true); break;
          case 5123: v = dv.getUint16(off, true); break;
          case 5122: v = dv.getInt16(off, true); break;
          case 5120: v = dv.getInt8(off); break;
          default: v = dv.getUint8(off);
        }
        if (acc.normalized) v = acc.componentType === 5123 ? v / 65535 : v / 255;
        out[i * comps + k] = v;
      }
    }
    return out;
  }

  // --- 节点树与世界矩阵 ---
  const parents = new Map();
  gltf.nodes.forEach((n, i) => { for (const c of n.children || []) parents.set(c, i); });

  const nodeMatrix = (node) => {
    if (node.matrix) return new Float32Array(node.matrix);
    const t = node.translation || [0, 0, 0];
    const r = node.rotation || [0, 0, 0, 1];
    const s = node.scale || [1, 1, 1];
    const [x, y, z, w] = r;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = z * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const m = new Float32Array(16);
    m[0] = (1 - (yy + zz)) * s[0]; m[1] = (xy + wz) * s[0]; m[2] = (xz - wy) * s[0]; m[3] = 0;
    m[4] = (xy - wz) * s[1]; m[5] = (1 - (xx + zz)) * s[1]; m[6] = (yz + wx) * s[1]; m[7] = 0;
    m[8] = (xz + wy) * s[2]; m[9] = (yz - wx) * s[2]; m[10] = (1 - (xx + yy)) * s[2]; m[11] = 0;
    m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; m[15] = 1;
    return m;
  };

  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++) {
      const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
      o[i * 4] = b0 * a[0] + b1 * a[4] + b2 * a[8] + b3 * a[12];
      o[i * 4 + 1] = b0 * a[1] + b1 * a[5] + b2 * a[9] + b3 * a[13];
      o[i * 4 + 2] = b0 * a[2] + b1 * a[6] + b2 * a[10] + b3 * a[14];
      o[i * 4 + 3] = b0 * a[3] + b1 * a[7] + b2 * a[11] + b3 * a[15];
    }
    return o;
  };

  const worldOf = new Map();
  const visit = (idx, parentM) => {
    const node = gltf.nodes[idx];
    if (!node) return;
    const w = mul(parentM, nodeMatrix(node));
    worldOf.set(idx, w);
    for (const c of node.children || []) visit(c, w);
  };
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const scenes = gltf.scenes || [];
  const scene = scenes[gltf.scene ?? 0];
  const roots = (scene && scene.nodes && scene.nodes.length) ? scene.nodes : [0];
  for (const r of roots) visit(r, identity);

  // --- 需要排除的子树 ---
  const excluded = new Set();
  const markExcluded = (idx) => {
    if (excluded.has(idx)) return;
    excluded.add(idx);
    for (const c of gltf.nodes[idx].children || []) markExcluded(c);
  };
  for (let i = 0; i < gltf.nodes.length; i++) {
    const n = gltf.nodes[i];
    if (n.mesh === undefined && n.mesh !== null) continue;
    const name = n.name || '';
    if (/terrain/i.test(name) || /water/i.test(name) || /^truck/i.test(name)) markExcluded(i);
  }
  // 车辆根节点（空节点）也要排除其子树
  for (let i = 0; i < gltf.nodes.length; i++) {
    const n = gltf.nodes[i];
    if (n.mesh === undefined && /^truck/i.test(n.name || '')) markExcluded(i);
  }

  // --- 收集可合并的 primitive ---
  const groups = new Map();
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const candidates = [];
  for (let i = 0; i < gltf.nodes.length; i++) {
    const node = gltf.nodes[i];
    if (node.mesh === undefined || node.mesh === null) continue;
    if (excluded.has(i)) continue;
    const w = worldOf.get(i);
    if (!w) continue;
    const mesh = gltf.meshes[node.mesh];
    for (const prim of mesh.primitives) {
      const pos = readAccessor(prim.attributes.POSITION);
      let cx = 0, cz = 0;
      const n = pos.length / 3;
      for (let v = 0; v < n; v++) {
        const x = w[0] * pos[v * 3] + w[4] * pos[v * 3 + 1] + w[8] * pos[v * 3 + 2] + w[12];
        const z = w[2] * pos[v * 3] + w[6] * pos[v * 3 + 1] + w[10] * pos[v * 3 + 2] + w[14];
        cx += x; cz += z;
      }
      cx /= n; cz /= n;
      minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
      minZ = Math.min(minZ, cz); maxZ = Math.max(maxZ, cz);
      candidates.push({ nodeIndex: i, prim, w, cx, cz });
    }
  }
  if (!candidates.length) return { merged: 0, groups: 0 };

  const spanX = Math.max(1e-3, maxX - minX);
  const spanZ = Math.max(1e-3, maxZ - minZ);
  for (const c of candidates) {
    const ix = Math.min(gridCount - 1, Math.max(0, Math.floor((c.cx - minX) / spanX * gridCount)));
    const iz = Math.min(gridCount - 1, Math.max(0, Math.floor((c.cz - minZ) / spanZ * gridCount)));
    const key = `${c.prim.material ?? 0}|${ix}|${iz}`;
    if (!groups.has(key)) groups.set(key, { material: c.prim.material ?? 0, ix, iz, items: [] });
    groups.get(key).items.push(c);
  }

  // --- 逐组合并 ---
  const align4 = (n) => (n + 3) & ~3;
  const appendBufferView = (bytes, target) => {
    const padding = align4(state.offset) - state.offset;
    if (padding) { state.chunks.push(Buffer.alloc(padding)); state.offset += padding; }
    const offset = state.offset;
    state.chunks.push(bytes);
    state.offset += bytes.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    return gltf.bufferViews.length - 1;
  };

  const matName = (idx) => (gltf.materials && gltf.materials[idx] ? gltf.materials[idx].name : `mat${idx}`);
  const mergedNodeIndices = [];

  for (const [, group] of groups) {
    if (group.items.length < 2) continue;   // 只有一个就没什么可合的
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    let vBase = 0;
    let hasUv = true, hasColor = true;

    for (const item of group.items) {
      const { prim, w } = item;
      const pos = readAccessor(prim.attributes.POSITION);
      const nor = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
      const uv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(prim.attributes.TEXCOORD_0) : null;
      const col = prim.attributes.COLOR_0 !== undefined ? readAccessor(prim.attributes.COLOR_0) : null;
      if (!uv) hasUv = false;
      if (!col) hasColor = false;

      const n = pos.length / 3;
      for (let v = 0; v < n; v++) {
        const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
        positions.push(
          w[0] * x + w[4] * y + w[8] * z + w[12],
          w[1] * x + w[5] * y + w[9] * z + w[13],
          w[2] * x + w[6] * y + w[10] * z + w[14]);
        if (nor) {
          const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
          let tx = w[0] * nx + w[4] * ny + w[8] * nz;
          let ty = w[1] * nx + w[5] * ny + w[9] * nz;
          let tz = w[2] * nx + w[6] * ny + w[10] * nz;
          const len = Math.hypot(tx, ty, tz) || 1;
          normals.push(tx / len, ty / len, tz / len);
        } else normals.push(0, 1, 0);
        if (uv) uvs.push(uv[v * 2], uv[v * 2 + 1]); else uvs.push(0, 0);
        if (col) {
          if (col.length / n >= 4) colors.push(col[v * 4], col[v * 4 + 1], col[v * 4 + 2], col[v * 4 + 3]);
          else colors.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2], 1);
        } else colors.push(1, 1, 1, 1);
      }

      if (prim.indices !== undefined) {
        const idx = readAccessor(prim.indices);
        for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vBase);
      } else {
        for (let v = 0; v < n; v++) indices.push(v + vBase);
      }
      vBase += n;
    }

    const posArr = new Float32Array(positions);
    const posBytes = Buffer.from(posArr.buffer, posArr.byteOffset, posArr.byteLength);
    const posView = appendBufferView(posBytes, 34962);
    const pMin = [Infinity, Infinity, Infinity], pMax = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < posArr.length / 3; v++) {
      for (let c = 0; c < 3; c++) {
        const val = posArr[v * 3 + c];
        if (val < pMin[c]) pMin[c] = val;
        if (val > pMax[c]) pMax[c] = val;
      }
    }
    const attributes = { POSITION: gltf.accessors.push({ bufferView: posView, componentType: 5126, count: vBase, type: 'VEC3', min: pMin, max: pMax }) - 1 };

    const norArr = new Float32Array(normals);
    const norBytes = Buffer.from(norArr.buffer, norArr.byteOffset, norArr.byteLength);
    const norView = appendBufferView(norBytes, 34962);
    attributes.NORMAL = gltf.accessors.push({ bufferView: norView, componentType: 5126, count: vBase, type: 'VEC3' }) - 1;

    if (hasUv) {
      const uvArr = new Float32Array(uvs);
      const uvBytes = Buffer.from(uvArr.buffer, uvArr.byteOffset, uvArr.byteLength);
      const uvView = appendBufferView(uvBytes, 34962);
      attributes.TEXCOORD_0 = gltf.accessors.push({ bufferView: uvView, componentType: 5126, count: vBase, type: 'VEC2' }) - 1;
    }
    if (hasColor) {
      const colArr = new Float32Array(colors);
      const colBytes = Buffer.from(colArr.buffer, colArr.byteOffset, colArr.byteLength);
      const colView = appendBufferView(colBytes, 34962);
      attributes.COLOR_0 = gltf.accessors.push({ bufferView: colView, componentType: 5126, count: vBase, type: 'VEC4' }) - 1;
    }

    const idxArr = new Uint32Array(indices);
    const idxBytes = Buffer.from(idxArr.buffer, idxArr.byteOffset, idxArr.byteLength);
    const idxView = appendBufferView(idxBytes, 34963);
    const idxAcc = gltf.accessors.push({ bufferView: idxView, componentType: 5125, count: indices.length, type: 'SCALAR' }) - 1;

    const meshIndex = gltf.meshes.push({
      name: `Merged_${matName(group.material)}_${group.ix}${group.iz}`,
      primitives: [{ attributes, indices: idxAcc, material: group.material, mode: 4 }],
    }) - 1;
    mergedNodeIndices.push({ meshIndex, items: group.items });
  }

  // --- 用合并网格替换原节点 ---
  const removed = new Set();
  for (const { meshIndex, items } of mergedNodeIndices) {
    for (const it of items) removed.add(it.nodeIndex);
    const nodeIndex = gltf.nodes.push({ mesh: meshIndex, name: gltf.meshes[meshIndex].name, children: [] }) - 1;
    // 挂到场景根下（几何已是世界坐标，节点变换为单位阵）
    for (const r of roots) {
      const rn = gltf.nodes[r];
      if (!rn.children) rn.children = [];
      rn.children.push(nodeIndex);
    }
  }
  for (const [idx, parent] of parents) {
    if (!removed.has(idx)) continue;
    const p = gltf.nodes[parent];
    if (p && p.children) p.children = p.children.filter((c) => c !== idx);
  }

  return {
    merged: mergedNodeIndices.length,
    groups: groups.size,
    removedNodes: removed.size,
  };
}

// ------------------------------------------------------------ 贴图降分辨率
/**
 * 按用途把运行时贴图降到移动端友好的分辨率。
 *
 * 为什么要做：Blender 侧按 1024² 生成贴图，73 张贴图在显存里要 400 MB+
 * （含 mipmap），移动端直接爆显存。这里按角色降采样：
 *   albedo / normal → 512²，ORM → 128²，光照贴图 → 1024²
 * 原始大图保存在 textures/src/ 下（只保留一次），供高画质与排查使用。
 */
function resizeRgba(src, sw, sh, dw, dh) {
  const out = new Uint8Array(dw * dh * 4);
  const sx = sw / dw, sy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = (y + 0.5) * sy - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = (x + 0.5) * sx - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;
      const d = (y * dw + x) * 4;
      const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4;
      const c = (y1 * sw + x0) * 4, e = (y1 * sw + x1) * 4;
      for (let k = 0; k < 4; k++) {
        const top = src[a + k] * (1 - wx) + src[b + k] * wx;
        const bot = src[c + k] * (1 - wx) + src[e + k] * wx;
        out[d + k] = Math.round(top * (1 - wy) + bot * wy);
      }
    }
  }
  return out;
}

async function downscaleTextures(sceneDir, opts = {}) {
  const { PNG } = await import('pngjs');
  const texDir = path.join(sceneDir, 'textures');
  if (!existsSync(texDir)) return { resized: 0, beforeBytes: 0, afterBytes: 0 };

  const srcDir = path.join(texDir, 'src');
  const files = (await readdir(texDir)).filter((f) => f.toLowerCase().endsWith('.png'));
  let resized = 0;
  let beforeBytes = 0, afterBytes = 0;

  for (const file of files) {
    const p = path.join(texDir, file);
    const lower = file.toLowerCase();
    const target = lower.includes('orm') ? (opts.ormSize || 128)
      : lower.includes('light') ? (opts.lightSize || 1024)
      : (opts.albedoSize || 512);

    const buf = await readFile(p);
    const png = PNG.sync.read(buf);
    beforeBytes += buf.length;
    if (png.width <= target && png.height <= target) {
      afterBytes += buf.length;
      continue;
    }
    // 原始大图留档一次
    if (!existsSync(srcDir)) await mkdir(srcDir, { recursive: true });
    const srcPath = path.join(srcDir, file);
    if (!existsSync(srcPath)) await writeFile(srcPath, buf);

    const dw = Math.min(target, png.width);
    const dh = Math.min(target, png.height);
    const data = resizeRgba(png.data, png.width, png.height, dw, dh);
    const out = new PNG({ width: dw, height: dh });
    out.data = Buffer.from(data);
    const outBuf = PNG.sync.write(out);
    await writeFile(p, outBuf);
    afterBytes += outBuf.length;
    resized++;
  }
  return { resized, beforeBytes, afterBytes };
}

// ------------------------------------------------------------ 纹理压缩
async function compressTextures(sceneDir, astcExe) {
  const texDir = path.join(sceneDir, 'textures');
  const index = { format: 'astc', generated: new Date().toISOString(), textures: {} };
  if (!existsSync(texDir)) return index;

  const hasAstc = existsSync(astcExe);
  const files = (await readdir(texDir)).filter((f) => f.toLowerCase().endsWith('.png'));
  let astcBytes = 0, pngBytes = 0;

  for (const file of files) {
    const base = file.replace(/\.png$/i, '');
    const src = path.join(texDir, file);
    const pngSize = (await stat(src)).size;
    pngBytes += pngSize;

    const entry = { png: `textures/${file}` };
    const lower = base.toLowerCase();
    const isNormal = lower.includes('normal');
    const isAlbedo = lower.includes('albedo') || lower.includes('basecolor') || lower.includes('diffuse');
    // ORM / 光照贴图是平滑数据，用 6x6 块省体积；其余用 4x4 保证细节
    const blockSize = (lower.includes('orm') || lower.includes('light')) ? '6x6' : '4x4';

    if (hasAstc) {
      const out = path.join(texDir, base + '.astc');
      // astcenc 5.x CLI 语法固定为：
      //   astcenc {-cl|-cs} <in> <out> <blocksize> <quality> [options]
      // -cs = LDR sRGB，-cl = LDR 线性，-normal = 法线贴图（属于 options，
      // 必须放在位置参数之后）。质量预设要带前导连字符（-medium）。
      // 旧版的 -dl/-srgb 已移除。
      const args = [isAlbedo ? '-cs' : '-cl', src, out, blockSize, '-medium'];
      if (isNormal) args.push('-normal');
      try {
        await execFileAsync(astcExe, args, { timeout: 180000 });
        if (existsSync(out)) {
          entry.astc = `textures/${base}.astc`;
          astcBytes += (await stat(out)).size;
        }
      } catch (err) {
        console.warn(`[pipeline] ASTC 压缩失败 ${file}: ${String(err.stderr || err.message).split('\n')[0]}`);
      }
    }
    index.textures[base] = entry;
  }
  index.stats = { astcBytes, pngBytes, count: Object.keys(index.textures).length };
  await writeFile(path.join(texDir, 'index.json'), JSON.stringify(index, null, 2), 'utf8');
  return index;
}

// ------------------------------------------------------------ 主流程
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`[pipeline] 场景目录 ${opts.scene}`);

  const gltfPath = path.join(opts.scene, 'level.gltf');
  let meshReport = null;
  if (existsSync(gltfPath)) {
    // 流水线会改写 level.gltf / level.bin。用内容哈希区分「Blender 原始导出」与
    // 「上一轮流水线产物」，保证：
    //   · 反复跑流水线幂等（不会把合并结果再合并一次）
    //   · Blender 重新导出后，流水线自动以新的原始导出为源
    const origGltf = path.join(opts.scene, 'level.gltf.orig');
    const origBin = path.join(opts.scene, 'level.bin.orig');
    const statePath = path.join(opts.scene, 'pipeline-source.json');

    const hash = async (p) => {
      const { createHash } = await import('node:crypto');
      const buf = await readFile(p);
      return createHash('sha256').update(buf).digest('hex');
    };
    const curHash = await hash(gltfPath);
    let state = null;
    if (existsSync(statePath)) {
      try { state = JSON.parse(await readFile(statePath, 'utf8')); } catch { state = null; }
    }

    let sourceGltf = gltfPath;
    let sourceBin = path.join(opts.scene, 'level.bin');
    if (state && state.outputHash && state.outputHash === curHash && existsSync(origGltf)) {
      // 当前文件就是上一轮流水线的产物 → 用原始副本作为源
      sourceGltf = origGltf;
      sourceBin = existsSync(origBin) ? origBin : sourceBin;
    } else if (existsSync(origGltf)) {
      const origHash = await hash(origGltf);
      if (origHash !== curHash) {
        // Blender 重新导出过 → 刷新原始副本
        await writeFile(origGltf, await readFile(gltfPath));
        if (existsSync(sourceBin)) await writeFile(origBin, await readFile(sourceBin));
        sourceGltf = origGltf;
        sourceBin = origBin;
        console.log('[pipeline] 检测到 Blender 重新导出，已刷新原始副本');
      } else {
        sourceGltf = origGltf;
        sourceBin = existsSync(origBin) ? origBin : sourceBin;
      }
    } else {
      // 首次运行：当前文件即原始导出
      await writeFile(origGltf, await readFile(gltfPath));
      if (existsSync(sourceBin)) await writeFile(origBin, await readFile(sourceBin));
      sourceGltf = origGltf;
      sourceBin = origBin;
    }

    const gltf = JSON.parse(await readFile(sourceGltf, 'utf8'));
    const binPath = path.join(opts.scene, 'level.bin');
    let binBuffer = Buffer.alloc(0);
    const srcBin = existsSync(sourceBin)
      ? sourceBin
      : path.join(opts.scene, path.basename(gltf.buffers?.[0]?.uri || 'level.bin'));
    if (existsSync(srcBin)) binBuffer = await readFile(srcBin);
    const sourceHash = await hash(sourceGltf);
    if (binBuffer.length) {
      // 0) 先剪掉场景树里的孤儿节点并紧凑化 BIN
      //    Blender 端合并后残留的原始道具几何既不显示又撑大下载体积
      const prune = pruneOrphanNodes(gltf, binBuffer);
      if (prune.prunedNodes) {
        console.log(`[pipeline] 孤儿剪枝：删除 ${prune.prunedNodes} 个不可达节点 / `
          + `${prune.prunedMeshes} 个网格，BIN ${(prune.before / 1048576).toFixed(1)} MB → `
          + `${(prune.after / 1048576).toFixed(1)} MB`);
        binBuffer = prune.bin;
      }

      // 1) 先把静态道具按「材质 × 空间格」合并，显著降低 Draw Call
      const state = { chunks: [], offset: binBuffer.length };
      const mergeReport = mergeStaticByMaterial(gltf, state, binBuffer, { grid: opts.mergeGrid });
      if (mergeReport.merged) {
        console.log(`[pipeline] 静态合并：${mergeReport.removedNodes} 个节点 → `
          + `${mergeReport.merged} 个合并网格（${mergeReport.groups} 个材质×空间格分组）`);
      }

      // 2) 再为合并后的网格生成 LOD 链
      //    合并数据追加在 BIN 尾部，LOD 生成必须能从**完整** BIN 里读取访问器
      const fullBin = Buffer.concat([binBuffer, ...state.chunks]);
      const { report } = await buildLods(gltf, fullBin, opts.lods, opts.ratios, state);
      const newBin = Buffer.concat([binBuffer, ...state.chunks]);
      await writeFile(binPath, newBin);
      await writeFile(gltfPath, JSON.stringify(gltf, null, 1), 'utf8');
      await writeFile(statePath, JSON.stringify({
        sourceHash,
        outputHash: await hash(gltfPath),
        processedAt: new Date().toISOString(),
      }, null, 2), 'utf8');
      meshReport = report;
      console.log(`[pipeline] 网格 LOD 完成：${report.meshes.length} 个网格，LOD 链 `
        + report.meshes.filter((m) => m.lods.length).length + ' 条');
    }
  } else {
    console.log('[pipeline] 未找到 level.gltf，跳过网格处理（程序化回退场景不需要）');
  }

  // 先按用途降分辨率（移动端显存），再压缩成 ASTC
  const ds = await downscaleTextures(opts.scene, opts);
  if (ds.resized) {
    console.log(`[pipeline] 贴图降分辨率：${ds.resized} 张，`
      + `PNG ${(ds.beforeBytes / 1024 / 1024).toFixed(1)} MB → ${(ds.afterBytes / 1024 / 1024).toFixed(1)} MB`);
  }
  const texIndex = await compressTextures(opts.scene, opts.astc);
  console.log(`[pipeline] 纹理处理完成：${texIndex.stats ? texIndex.stats.count : 0} 张，`
    + `ASTC ${texIndex.stats ? (texIndex.stats.astcBytes / 1024).toFixed(0) : 0} KB / `
    + `PNG ${texIndex.stats ? (texIndex.stats.pngBytes / 1024).toFixed(0) : 0} KB`);

  const report = {
    generated: new Date().toISOString(),
    scene: opts.scene,
    meshes: meshReport,
    textures: texIndex.stats,
    astcEncoder: existsSync(opts.astc) ? opts.astc : null,
  };
  await writeFile(path.join(opts.scene, 'pipeline-report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log('[pipeline] 报告已写入 ' + path.join(opts.scene, 'pipeline-report.json'));
}

main().catch((err) => {
  console.error('[pipeline] 失败:', err);
  process.exit(1);
});
