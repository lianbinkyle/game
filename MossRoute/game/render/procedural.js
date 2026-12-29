// MossRoute — 程序化几何生成器（回退场景用）
// 当 Blender 资产不可用时，用这里的代码现场生成一套风格一致的微缩场景，
// 保证「引擎 + 玩法」这条链路始终可运行、可测试。

import { makeRng, clamp } from '../../engine/core/math.js';

// ---------------------------------------------------------------- 基础图元
export function makeBox(sx, sy, sz, color = [0.8, 0.8, 0.8], uvScale = 1) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const faces = [
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
  ];
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  faces.forEach((f, fi) => {
    const uvsFace = [[0, 0], [1, 0], [1, 1], [0, 1]];
    f.v.forEach((p, i) => {
      positions.push(p[0], p[1], p[2]);
      normals.push(f.n[0], f.n[1], f.n[2]);
      uvs.push(uvsFace[i][0] * uvScale, uvsFace[i][1] * uvScale);
      colors.push(color[0], color[1], color[2], 1);
    });
    const b = fi * 4;
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return { positions, normals, uvs, colors, indices };
}

export function makeCylinder(radius, height, segments = 12, color = [0.5, 0.5, 0.5]) {
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const half = height / 2;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    positions.push(x, -half, z, x, half, z);
    normals.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 0, Math.sin(a));
    uvs.push(i / segments, 0, i / segments, 1);
    colors.push(color[0], color[1], color[2], 1, color[0], color[1], color[2], 1);
  }
  for (let i = 0; i < segments; i++) {
    const b = i * 2;
    indices.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  // 顶盖
  const capStart = positions.length / 3;
  positions.push(0, half, 0); normals.push(0, 1, 0); uvs.push(0.5, 0.5);
  colors.push(color[0], color[1], color[2], 1);
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    positions.push(Math.cos(a) * radius, half, Math.sin(a) * radius);
    normals.push(0, 1, 0);
    uvs.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
    colors.push(color[0], color[1], color[2], 1);
  }
  for (let i = 0; i < segments; i++) {
    indices.push(capStart, capStart + 1 + i, capStart + 2 + i);
  }
  return { positions, normals, uvs, colors, indices };
}

export function makeIcosphere(radius, subdivisions = 1, color = [0.6, 0.6, 0.6], noiseFn = null) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let s = 0; s < subdivisions; s++) {
    const mid = new Map();
    const next = [];
    const midpoint = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (mid.has(key)) return mid.get(key);
      const va = verts[a], vb = verts[b];
      const m = [(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2];
      verts.push(m);
      mid.set(key, verts.length - 1);
      return verts.length - 1;
    };
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const n = verts.length;
  const displaced = verts.map((v) => {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    let x = v[0] / len, y = v[1] / len, z = v[2] / len;
    const d = noiseFn ? noiseFn(x, y, z) : 1;
    return [x * radius * d, y * radius * d, z * radius * d];
  });
  for (const v of displaced) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    positions.push(v[0], v[1], v[2]);
    normals.push(v[0] / len, v[1] / len, v[2] / len);
    uvs.push(0.5 + Math.atan2(v[2], v[0]) / (Math.PI * 2), 0.5 + Math.asin(clamp(v[1] / len, -1, 1)) / Math.PI);
    const shade = 0.85 + 0.15 * (v[1] / len);
    colors.push(color[0] * shade, color[1] * shade, color[2] * shade, 1);
  }
  for (const [a, b, c] of faces) indices.push(a, b, c);
  return { positions, normals, uvs, colors, indices };
}

/** 草簇：几片交叉的窄面片（双面） */
export function makeGrassTuft(color = [0.35, 0.5, 0.22]) {
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const blades = 5;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + 0.4;
    const w = 0.045, h = 0.30 + (i % 3) * 0.06;
    const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    const tipX = Math.cos(a) * 0.05, tipZ = Math.sin(a) * 0.05;
    const base = positions.length / 3;
    positions.push(-dx, 0, -dz, dx, 0, dz, tipX, h, tipZ, -tipX * 0.4, h * 0.85, -tipZ * 0.4);
    for (let k = 0; k < 4; k++) {
      normals.push(0, 0.3, 1);
      uvs.push(k === 0 || k === 3 ? 0 : 1, k < 2 ? 0 : 1);
      const shade = 0.8 + 0.2 * (k >= 2 ? 1 : 0);
      colors.push(color[0] * shade, color[1] * shade, color[2] * shade, 1);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, normals, uvs, colors, indices };
}

/** 圆头小树：树干 + 球冠 */
export function makeTree(rng, trunkColor = [0.32, 0.22, 0.15], leafColor = [0.24, 0.42, 0.2]) {
  const trunk = makeCylinder(0.10, 0.9, 7, trunkColor);
  const crown = makeIcosphere(0.62, 1, leafColor, (x, y, z) => 0.85 + 0.3 * Math.abs(y));
  return mergePrims([
    { ...trunk, offset: [0, 0.45, 0] },
    { ...crown, offset: [0, 1.25, 0] },
  ]);
}

export function mergePrims(list) {
  const out = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
  for (const p of list) {
    const base = out.positions.length / 3;
    const off = p.offset || [0, 0, 0];
    for (let i = 0; i < p.positions.length; i += 3) {
      out.positions.push(p.positions[i] + off[0], p.positions[i + 1] + off[1], p.positions[i + 2] + off[2]);
    }
    out.normals.push(...p.normals);
    out.uvs.push(...p.uvs);
    out.colors.push(...p.colors);
    for (const idx of p.indices) out.indices.push(idx + base);
  }
  return out;
}

/** 小运输车：车斗 + 驾驶室 + 4 轮 + 车灯 */
export function makeTruck(bodyColor = [0.61, 0.29, 0.2], roofColor = [0.26, 0.35, 0.22]) {
  const parts = [];
  // 车斗
  parts.push({ ...makeBox(1.55, 0.62, 1.85, bodyColor), offset: [0, 0.12, 0.75] });
  parts.push({ ...makeBox(1.55, 0.12, 1.85, roofColor), offset: [0, 0.45, 0.75] });
  // 驾驶室
  parts.push({ ...makeBox(1.42, 0.86, 1.05, bodyColor), offset: [0, 0.16, -0.62] });
  parts.push({ ...makeBox(1.30, 0.16, 1.00, roofColor), offset: [0, 0.62, -0.62] });
  // 挡风玻璃（深色）
  parts.push({ ...makeBox(1.16, 0.42, 0.06, [0.16, 0.22, 0.26]), offset: [0, 0.40, -1.16] });
  // 保险杠
  parts.push({ ...makeBox(1.50, 0.16, 0.16, [0.35, 0.33, 0.3]), offset: [0, -0.06, -1.22] });
  // 车灯
  parts.push({ ...makeBox(0.22, 0.16, 0.08, [0.95, 0.88, 0.6]), offset: [-0.45, 0.16, -1.18] });
  parts.push({ ...makeBox(0.22, 0.16, 0.08, [0.95, 0.88, 0.6]), offset: [0.45, 0.16, -1.18] });
  // 车轮
  const wheel = makeCylinder(0.34, 0.24, 10, [0.12, 0.12, 0.13]);
  const hub = makeCylinder(0.16, 0.26, 8, [0.72, 0.7, 0.66]);
  const wx = 0.78, wz = 0.95;
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const rot = makeCylinder(0.34, 0.24, 10, [0.12, 0.12, 0.13]);
    // 轮子轴向沿 X：把 Y 轴圆柱绕 Z 转 90°
    const rotated = rotatePrimZ(rot, Math.PI / 2);
    parts.push({ ...rotated, offset: [sx * wx, -0.30, sz * wz] });
    const rotatedHub = rotatePrimZ(hub, Math.PI / 2);
    parts.push({ ...rotatedHub, offset: [sx * (wx + 0.02), -0.30, sz * wz] });
  }
  return mergePrims(parts);
}

function rotatePrimZ(prim, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const positions = [], normals = [];
  for (let i = 0; i < prim.positions.length; i += 3) {
    const x = prim.positions[i], y = prim.positions[i + 1], z = prim.positions[i + 2];
    positions.push(x * c - y * s, x * s + y * c, z);
    const nx = prim.normals[i], ny = prim.normals[i + 1], nz = prim.normals[i + 2];
    normals.push(nx * c - ny * s, nx * s + ny * c, nz);
  }
  return { ...prim, positions, normals };
}

// ---------------------------------------------------------------- 地形
/**
 * 生成带高度场的地面网格 + 高度采样场
 * @param heightFn (x,z) → y
 * @param colorFn (x,z,y,slope) → [r,g,b]
 */
export function makeGroundMesh(size, resolution, heightFn, colorFn) {
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const half = size / 2;
  const step = size / (resolution - 1);
  for (let j = 0; j < resolution; j++) {
    for (let i = 0; i < resolution; i++) {
      const x = -half + i * step;
      const z = -half + j * step;
      const y = heightFn(x, z);
      positions.push(x, y, z);
      const n = normalFromHeight(heightFn, x, z, 0.4);
      normals.push(n[0], n[1], n[2]);
      uvs.push((x + half) / size * 6, (z + half) / size * 6);
      const c = colorFn(x, z, y, 1 - n[1]);
      colors.push(c[0], c[1], c[2], 1);
    }
  }
  for (let j = 0; j < resolution - 1; j++) {
    for (let i = 0; i < resolution - 1; i++) {
      const a = j * resolution + i;
      const b = a + 1;
      const c = a + resolution;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, normals, uvs, colors, indices };
}

export function normalFromHeight(heightFn, x, z, eps = 0.3) {
  const hL = heightFn(x - eps, z), hR = heightFn(x + eps, z);
  const hD = heightFn(x, z - eps), hU = heightFn(x, z + eps);
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  const len = Math.hypot(dx, 1, dz);
  return [-dx / len, 1 / len, -dz / len];
}

/** 生成与高度函数一致的高度图/表面图（供物理使用） */
export function makeHeightMaps(size, resolution, heightFn, surfaceFn) {
  const res = resolution;
  const height = new Float32Array(res * res);
  const surface = new Uint8Array(res * res);
  const half = size / 2;
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x = -half + (i / (res - 1)) * size;
      const z = -half + (j / (res - 1)) * size;
      const y = heightFn(x, z);
      height[j * res + i] = y;
      surface[j * res + i] = surfaceFn(x, z, y);
    }
  }
  return { height, surface, meta: { min: [-half, -half], max: [half, half], resolution: res } };
}
