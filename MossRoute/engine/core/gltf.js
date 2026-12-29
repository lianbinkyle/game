// MossRoute — 自研 glTF 2.0 解析器（只实现引擎需要的子集）
// 支持：.gltf + 外部 .bin + 外部图片，或 .glb 内嵌。
// 不支持：Draco 压缩、KHR_draco、稀疏访问器（我们的流程用 meshoptimizer 的量化而非 Draco）。

const COMPONENT = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};

const NUM_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export async function loadGLTF(url, fetchImpl = fetch) {
  const isGlb = url.toLowerCase().endsWith('.glb');
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`加载 ${url} 失败: HTTP ${response.status}`);
  let json, binChunk = null;
  if (isGlb) {
    const buf = await response.arrayBuffer();
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('非法 GLB 头');
    let off = 12;
    while (off < dv.byteLength) {
      const len = dv.getUint32(off, true);
      const type = dv.getUint32(off + 4, true);
      const data = buf.slice(off + 8, off + 8 + len);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(data));
      else if (type === 0x004E4942) binChunk = data;
      off += 8 + len + ((4 - (len % 4)) % 4);
    }
  } else {
    json = await response.json();
  }

  const baseDir = url.slice(0, url.lastIndexOf('/') + 1);
  const buffers = await Promise.all((json.buffers || []).map(async (b) => {
    if (b.uri === undefined) {
      if (!binChunk) throw new Error('缺少 GLB 二进制块');
      return binChunk;
    }
    if (b.uri.startsWith('data:')) {
      const b64 = b.uri.substring(b.uri.indexOf(',') + 1);
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr.buffer;
    }
    const r = await fetchImpl(baseDir + decodeURIComponent(b.uri));
    if (!r.ok) throw new Error(`加载 ${b.uri} 失败: HTTP ${r.status}`);
    return await r.arrayBuffer();
  }));

  const bufferViews = (json.bufferViews || []).map((v) => ({
    buffer: v.buffer,
    byteOffset: v.byteOffset || 0,
    byteLength: v.byteLength,
    byteStride: v.byteStride || 0,
    target: v.target,
  }));

  function readAccessor(index) {
    const acc = json.accessors[index];
    const bv = bufferViews[acc.bufferView];
    const comps = NUM_COMPONENTS[acc.type];
    const Ctor = COMPONENT[acc.componentType];
    if (!Ctor) throw new Error(`未知 componentType ${acc.componentType}`);
    const count = acc.count;
    // 归一化整数（normalized）与 float32 都必须存进 Float32Array：
    // 若存进 Uint16Array，0.93 这类归一化浮点会被截断成 0（顶点色全黑）。
    const asFloat = !!acc.normalized || acc.componentType === 5126;
    const out = asFloat ? new Float32Array(count * comps) : new Ctor(count * comps);
    if (acc.bufferView === undefined) return out; // 稀疏/全零，留空
    const base = buffers[bv.buffer];
    // base 是 ArrayBuffer，没有 byteOffset 属性（undefined 会把偏移算成 NaN → 0）
    const baseOffset = base.byteOffset || 0;
    const stride = bv.byteStride || comps * Ctor.BYTES_PER_ELEMENT;
    const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const dv = new DataView(base);
    for (let i = 0; i < count; i++) {
      const src = baseOffset + byteOffset + i * stride;
      for (let k = 0; k < comps; k++) {
        const off = src + k * Ctor.BYTES_PER_ELEMENT;
        let value;
        // 必须按 componentType 分支：5126 是 float32，不能当 uint32 读
        switch (acc.componentType) {
          case 5126: value = dv.getFloat32(off, true); break;
          case 5125: value = dv.getUint32(off, true); break;
          case 5123: value = dv.getUint16(off, true); break;
          case 5122: value = dv.getInt16(off, true); break;
          case 5120: value = dv.getInt8(off); break;
          default: value = dv.getUint8(off);
        }
        if (acc.normalized) value = normalizeInt(value, acc.componentType);
        out[i * comps + k] = value;
      }
    }
    return out;
  }

  const meshes = (json.meshes || []).map((m, mi) => ({
    name: m.name || `mesh_${mi}`,
    primitives: (m.primitives || []).map((p) => {
      const attrs = p.attributes || {};
      const prim = {
        materialIndex: p.material !== undefined ? p.material : -1,
        mode: p.mode !== undefined ? p.mode : 4,
        positions: attrs.POSITION !== undefined ? readAccessor(attrs.POSITION) : null,
        normals: attrs.NORMAL !== undefined ? readAccessor(attrs.NORMAL) : null,
        uvs: attrs.TEXCOORD_0 !== undefined ? readAccessor(attrs.TEXCOORD_0) : null,
        uv1s: attrs.TEXCOORD_1 !== undefined ? readAccessor(attrs.TEXCOORD_1) : null,
        colors: attrs.COLOR_0 !== undefined ? readAccessor(attrs.COLOR_0) : null,
        joints: attrs.JOINTS_0 !== undefined ? readAccessor(attrs.JOINTS_0) : null,
      };
      if (p.indices !== undefined) {
        const raw = readAccessor(p.indices);
        // 索引可能是 uint16/uint32，必须逐元素转换，不能按 buffer 重解释
        prim.indices = raw instanceof Uint32Array ? raw : Uint32Array.from(raw);
        prim.indexType = 5125;
      } else {
        prim.indices = null;
        prim.indexType = 0;
      }
      prim.vertexCount = prim.positions ? prim.positions.length / 3 : 0;
      return prim;
    }),
  }));

  const nodes = (json.nodes || []).map((n, ni) => ({
    name: n.name || `node_${ni}`,
    children: n.children || [],
    mesh: n.mesh,
    matrix: n.matrix || null,
    translation: n.translation || null,
    rotation: n.rotation || null,
    scale: n.scale || null,
  }));

  const materials = (json.materials || []).map((m, i) => ({
    name: m.name || `material_${i}`,
    index: i,
    doubleSided: !!m.doubleSided,
    alphaMode: m.alphaMode || 'OPAQUE',
    baseColor: m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor
      ? m.pbrMetallicRoughness.baseColorFactor : [1, 1, 1, 1],
    metallic: m.pbrMetallicRoughness ? (m.pbrMetallicRoughness.metallicFactor ?? 1) : 1,
    roughness: m.pbrMetallicRoughness ? (m.pbrMetallicRoughness.roughnessFactor ?? 1) : 1,
    emissive: m.emissiveFactor || [0, 0, 0],
  }));

  return { json, meshes, nodes, materials, baseDir };
}

function normalizeInt(v, componentType) {
  switch (componentType) {
    case 5120: return Math.max(v / 127, -1);
    case 5121: return v / 255;
    case 5122: return Math.max(v / 32767, -1);
    case 5123: return v / 65535;
    default: return v;
  }
}

/**
 * 遍历节点树，产出带世界矩阵的扁平列表。
 *
 * 根节点取自 `json.scenes[json.scene].nodes` —— 导出器常把真正的场景根放在
 * 最后一个节点（例如 "MossRouteScene"），若默认从 0 号节点开始遍历会漏掉整棵子树。
 */
export function flattenNodes(gltf, rootIndex = null) {
  const out = [];
  const visit = (idx, parentMatrix, depth) => {
    const node = gltf.nodes[idx];
    if (!node) return;
    const local = nodeMatrix(node);
    const world = multiplyMat(parentMatrix, local);
    out.push({ node, world, depth, index: idx });
    for (const c of node.children) visit(c, world, depth + 1);
  };
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  let roots;
  if (rootIndex !== null && rootIndex !== undefined) {
    roots = [rootIndex];
  } else {
    const scenes = gltf.json.scenes || [];
    const scene = scenes[gltf.json.scene ?? 0];
    roots = (scene && scene.nodes && scene.nodes.length) ? scene.nodes.slice() : [0];
  }
  for (const r of roots) visit(r, identity, 0);
  return out;
}

function nodeMatrix(node) {
  if (node.matrix) return new Float32Array(node.matrix);
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  // 四元数 → 3x3（列主序）
  const [x, y, z, w] = r;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const m = new Float32Array(16);
  m[0] = (1 - (yy + zz)) * s[0]; m[1] = (xy + wz) * s[0]; m[2] = (xz - wy) * s[0]; m[3] = 0;
  m[4] = (xy - wz) * s[1]; m[5] = (1 - (xx + zz)) * s[1]; m[6] = (yz + wx) * s[1]; m[7] = 0;
  m[8] = (xz + wy) * s[2]; m[9] = (yz - wx) * s[2]; m[10] = (1 - (xx + yy)) * s[2]; m[11] = 0;
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; m[15] = 1;
  return m;
}

function multiplyMat(a, b) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    o[i * 4] = b0 * a[0] + b1 * a[4] + b2 * a[8] + b3 * a[12];
    o[i * 4 + 1] = b0 * a[1] + b1 * a[5] + b2 * a[9] + b3 * a[13];
    o[i * 4 + 2] = b0 * a[2] + b1 * a[6] + b2 * a[10] + b3 * a[14];
    o[i * 4 + 3] = b0 * a[3] + b1 * a[7] + b2 * a[11] + b3 * a[15];
  }
  return o;
}

/** 计算 glTF 网格在世界空间的包围球 */
export function computeBounds(prim, worldMatrix) {
  const p = prim.positions;
  if (!p) return { center: [0, 0, 0], radius: 1 };
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  const r = 0.5 * Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  // 应用世界矩阵（仅缩放+旋转+平移，取包围球近似）
  const s = [
    Math.hypot(worldMatrix[0], worldMatrix[1], worldMatrix[2]),
    Math.hypot(worldMatrix[4], worldMatrix[5], worldMatrix[6]),
    Math.hypot(worldMatrix[8], worldMatrix[9], worldMatrix[10]),
  ];
  const maxScale = Math.max(s[0], s[1], s[2]);
  const wx = worldMatrix[0] * cx + worldMatrix[4] * cy + worldMatrix[8] * cz + worldMatrix[12];
  const wy = worldMatrix[1] * cx + worldMatrix[5] * cy + worldMatrix[9] * cz + worldMatrix[13];
  const wz = worldMatrix[2] * cx + worldMatrix[6] * cy + worldMatrix[10] * cz + worldMatrix[14];
  return { center: [wx, wy, wz], radius: r * maxScale + 0.001 };
}
