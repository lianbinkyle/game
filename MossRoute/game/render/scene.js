// MossRoute — 场景装配
// 优先使用 Blender 导出的资产（level.gltf + instances.json + materials.json）；
// 资产缺失时自动回退到程序化场景，保证游戏始终可玩、可测试。

import { loadGLTF, flattenNodes, computeBounds } from '../../engine/core/gltf.js';
import { m4, v3 } from '../../engine/core/math.js';
import { Material } from '../../engine/render/materials.js';
import {
  makeBox, makeCylinder, makeIcosphere, makeGrassTuft, makeTree,
  makeTruck, makeGroundMesh,
} from './procedural.js';
import { terrainHeight, terrainSurface, riverCenter, WATER_LEVEL, ringRadius } from '../world/level.js';
import { SURFACE } from '../physics/terrain.js';

const SURFACE_COLORS = {
  [SURFACE.MOSS]: [0.215, 0.300, 0.150],
  [SURFACE.SOIL]: [0.330, 0.240, 0.155],
  [SURFACE.GRAVEL]: [0.430, 0.415, 0.375],
  [SURFACE.GRASS]: [0.255, 0.400, 0.185],
  [SURFACE.WOOD]: [0.360, 0.255, 0.150],
  [SURFACE.STONE]: [0.455, 0.445, 0.420],
  [SURFACE.WATER]: [0.180, 0.270, 0.280],
  [SURFACE.ROAD]: [0.420, 0.335, 0.235],
};

/**
 * 各类实例的距离淡出区间（米，高画质档），返回 [淡出起点, 完全剔除距离]。
 *
 * 草簇只有 0.4 m 高，30 m 外就只剩一两个像素 —— 实时光栅化会把它画成暗色噪点，
 * 而 Cycles + OIDN 降噪会把这一层糊掉，所以远景草簇既该剔掉、也该剔得比石头早。
 * 石头在参考图里远景仍能看见白点，所以给到更远。
 *
 * 这里存的是**基础值**，实际生效距离由渲染器按画质档位（quality.instanceFade）缩放，
 * 这样切换画质时不用重建实例缓冲。
 */
const INSTANCE_FADE = {
  grass_tuft: [26, 34],
  moss_ball: [34, 44],
  moss_mound: [34, 44],
  mushroom: [28, 38],
  rock_small: [48, 62],
};

function fadeRange(name) {
  return INSTANCE_FADE[name] || [0, 0];
}

export async function buildScene(renderer, level) {
  const scene = {
    statics: [], instances: [], waters: [],
    shadowFocus: [0, 0, 0],
    truck: null, marker: null,
    source: 'procedural',
  };

  let loaded = false;
  try {
    loaded = await buildFromAssets(renderer, level, scene);
  } catch (err) {
    console.warn('[scene] Blender 资产不可用，回退程序化场景：' + err.message);
    console.warn('[scene] 详细堆栈：\n' + (err.stack || '(无堆栈)'));
  }
  if (!loaded) buildProcedural(renderer, level, scene);
  return scene;
}

// ---------------------------------------------------------------- Blender 资产
async function buildFromAssets(renderer, level, scene) {
  const base = new URL('../../assets/scene/', import.meta.url).href;
  const res = await fetch(base + 'level.gltf');
  if (!res.ok) throw new Error('level.gltf 不存在');
  const gltf = await loadGLTF(base + 'level.gltf');

  // Blender 导出器（export_yup=True）已经把 Z-up 转成 glTF 标准 Y-up，
  // 与引擎坐标系完全一致（Y 向上 / +Z 前进 / X 右手），因此这里**不再施加额外旋转**。
  // 参见 docs/ASSET_CONTRACT.md §1。
  const root = m4.create();

  const flat = flattenNodes(gltf);
  const materialNames = new Set(gltf.materials.map((m) => m.name));
  const worldByIndex = new Map(flat.map((e) => [e.index, e.world]));
  const parents = buildParentMap(gltf);

  ensureFallbackMaterials(renderer);

  // --- 玩家车辆：Blender 的 Truck_Transport 子树（车身与车轮分件，保留各自材质）
  const truck = extractTruckParts(renderer, gltf, worldByIndex, parents, materialNames, scene);

  for (const entry of flat) {
    const node = entry.node;
    if (node.mesh === undefined || node.mesh === null) continue;
    if (truck.nodeIndices.has(entry.index)) continue;   // 车辆由物理驱动，单独更新
    const meshDef = gltf.meshes[node.mesh];
    const world = m4.multiply(m4.create(), root, entry.world);
    for (const prim of meshDef.primitives) {
      const matName = materialNames.has(gltf.materials[prim.materialIndex]?.name)
        ? gltf.materials[prim.materialIndex].name
        : '__fallback__';
      const bounds = computeBounds(prim, world);

      // 水体走专用着色器（菲涅尔 + 反射探针 + 顶点波动）
      if (/water/i.test(meshDef.name)) {
        const wmesh = renderer.createMesh(prim, { bounds });
        scene.waters.push({
          mesh: wmesh, matrix: world, bounds,
          deepColor: new Float32Array([0.055, 0.115, 0.115]),
          shallowColor: new Float32Array([0.16, 0.26, 0.235]),
          reflectivity: 1.0,
        });
        continue;
      }

      const mesh = renderer.createMesh(prim, { bounds });
      scene.statics.push({
        mesh, materialName: matName, matrix: world, bounds,
        castShadow: !/foliage|grass/i.test(meshDef.name),
        name: meshDef.name + (node.name ? '/' + node.name : ''),
        baseMeshName: meshDef.name,
        lods: null, lodDistances: [34, 72],
      });
    }
  }

  // LOD 链：Blender 导出的网格经 tools/pipeline.mjs 减面后会追加 `名称#lod1/#lod2` 网格
  const lodMeshes = new Map();
  gltf.meshes.forEach((meshDef, index) => {
    const m = /^(.*)#lod(\d+)$/.exec(meshDef.name || '');
    if (!m) return;
    if (!lodMeshes.has(m[1])) lodMeshes.set(m[1], []);
    lodMeshes.get(m[1]).push({ level: parseInt(m[2], 10), index });
  });
  for (const obj of scene.statics) {
    const list = lodMeshes.get(obj.baseMeshName);
    if (!list || !list.length) continue;
    const chain = [];
    for (const entry of list.sort((a, b) => a.level - b.level)) {
      const prim = gltf.meshes[entry.index].primitives[0];
      if (!prim) continue;
      chain.push(renderer.createMesh(prim, { bounds: obj.bounds }));
    }
    if (chain.length) obj.lods = chain;
  }

  // 实例化布置
  const instRes = await fetch(base + 'instances.json');
  if (instRes.ok) {
    const inst = await instRes.json();
    for (const [name, def] of Object.entries(inst.meshes || {})) {
      const glbRes = await fetch(base + def.file);
      if (!glbRes.ok) continue;
      const instGltf = await loadGLTF(base + def.file);
      const prim = instGltf.meshes[0]?.primitives?.[0];
      if (!prim) continue;
      const list = def.instances || [];
      const ratio = renderer.quality.instanceRatio;
      const picked = ratio >= 1 ? list : list.filter((_, i) => (i % 100) / 100 < ratio);
      const mesh = renderer.createMesh(prim, { bounds: { center: [0, 0, 0], radius: 1 } });
      const fade = fadeRange(name);
      const set = renderer.createInstanceSet(mesh, picked, {
        fadeStart: fade[0], fadeEnd: fade[1], name,
      });
      set.materialName = def.material || '__fallback__';
      set.castShadow = !/foliage|grass/i.test(name);
      scene.instances.push(set);
    }
  }

  if (!scene.statics.length) throw new Error('level.gltf 中没有可用的网格');

  // --- 目标标记环（Blender 场景里没有，运行时补一个作为任务指引）
  const markerPrim = makeCylinder(2.3, 0.08, 28, [0.95, 0.72, 0.25]);
  const markerMesh = renderer.createMesh(toPrim(markerPrim), { bounds: { center: [0, 0, 0], radius: 2.4 } });
  scene.marker = {
    mesh: markerMesh, materialName: 'marker', matrix: m4.create(),
    bounds: { center: [0, 0, 0], radius: 2.4 }, castShadow: false, name: 'Marker',
  };
  scene.statics.push(scene.marker);

  scene.source = 'blender';
  return true;
}

// ---------------------------------------------------------------- 车辆（Blender 导出）
/** 与 Vehicle.DEFAULT_VEHICLE.rideHeight 保持一致：车体原点离地高度 */
const TRUCK_RIDE_HEIGHT = 0.42;

/**
 * 从 glTF 中抽出玩家车辆（Truck_Transport 子树）。
 * 车身与车轮保持为独立网格（各自材质不丢失），每帧用车辆物理矩阵驱动。
 */
function extractTruckParts(renderer, gltf, worldByIndex, parents, materialNames, scene) {
  const out = { nodeIndices: new Set(), parts: [] };

  let rootIndex = gltf.nodes.findIndex((n) => n.name === 'Truck_Transport');
  if (rootIndex < 0) {
    rootIndex = gltf.nodes.findIndex((n) => /^Truck/i.test(n.name)
      && n.mesh === undefined && n.children.length);
  }
  if (rootIndex < 0) return out;

  const truckWorld = worldByIndex.get(rootIndex);
  if (!truckWorld) return out;
  const inv = m4.invert(m4.create(), truckWorld);

  for (const idx of collectSubtree(gltf, rootIndex)) {
    const node = gltf.nodes[idx];
    if (node.mesh === undefined || node.mesh === null) continue;
    out.nodeIndices.add(idx);

    const primWorld = worldByIndex.get(idx);
    const local = m4.multiply(m4.create(), inv, primWorld);
    // Blender 的车辆以「轮子触地」为基准建模，引擎的车辆原点在骑乘高度 → 下移一个 rideHeight
    local[13] -= TRUCK_RIDE_HEIGHT;

    // 轮子锚点 → 轮轴位置（车辆局部坐标），用于滚动动画
    let anchorLocal = null;
    let a = parents.get(idx);
    while (a !== undefined) {
      const an = gltf.nodes[a];
      if (an && /^Wheel_/i.test(an.name)) {
        const aw = worldByIndex.get(a);
        if (aw) {
          const lp = m4.multiply(m4.create(), inv, aw);
          anchorLocal = [lp[12], lp[13] - TRUCK_RIDE_HEIGHT, lp[14]];
        }
        break;
      }
      a = parents.get(a);
    }

    const meshDef = gltf.meshes[node.mesh];
    for (const prim of meshDef.primitives) {
      const matName = materialNames.has(gltf.materials[prim.materialIndex]?.name)
        ? gltf.materials[prim.materialIndex].name
        : '__fallback__';
      const localBounds = computeBounds(prim, local);
      const mesh = renderer.createMesh(prim, { bounds: localBounds });
      const obj = {
        mesh, materialName: matName,
        matrix: local.slice(),                          // 首帧占位（每帧由物理矩阵覆盖）
        bounds: { center: localBounds.center.slice(), radius: localBounds.radius },
        castShadow: true,
        name: 'Truck/' + meshDef.name,
        baseMeshName: meshDef.name,
        lods: null, lodDistances: [34, 72],
        localMatrix: local,
        localCenter: localBounds.center.slice(),
        anchorLocal,
      };
      scene.statics.push(obj);
      out.parts.push(obj);
    }
  }
  scene.truckParts = out.parts;
  return out;
}

/** 每帧用车辆物理矩阵刷新车辆各部件（含车轮自转） */
export function updateTruckParts(parts, vehicleMatrix, wheelSpin) {
  if (!parts || !parts.length) return;
  const spin = m4.create();
  m4.fromRotationX(spin, wheelSpin);
  for (const part of parts) {
    let local = part.localMatrix;
    if (part.anchorLocal) {
      const p = part.anchorLocal;
      const t1 = m4.create(); t1[12] = p[0]; t1[13] = p[1]; t1[14] = p[2];
      const t2 = m4.create(); t2[12] = -p[0]; t2[13] = -p[1]; t2[14] = -p[2];
      const rot = m4.multiply(m4.create(), m4.multiply(m4.create(), t1, spin), t2);
      local = m4.multiply(m4.create(), rot, part.localMatrix);
    }
    const world = m4.multiply(m4.create(), vehicleMatrix, local);
    part.matrix.set(world);
    const c = part.localCenter;
    part.bounds.center[0] = world[0] * c[0] + world[4] * c[1] + world[8] * c[2] + world[12];
    part.bounds.center[1] = world[1] * c[0] + world[5] * c[1] + world[9] * c[2] + world[13];
    part.bounds.center[2] = world[2] * c[0] + world[6] * c[1] + world[10] * c[2] + world[14];
  }
}

function buildParentMap(gltf) {
  const parents = new Map();
  gltf.nodes.forEach((n, i) => {
    for (const c of n.children) parents.set(c, i);
  });
  return parents;
}

function collectSubtree(gltf, rootIndex) {
  const out = [];
  const stack = [rootIndex];
  while (stack.length) {
    const idx = stack.pop();
    const node = gltf.nodes[idx];
    if (!node) continue;
    out.push(idx);
    for (const c of node.children) stack.push(c);
  }
  return out;
}

/** 程序化回退场景与 Blender 场景共用的兜底材质 */
function ensureFallbackMaterials(renderer) {
  const mats = renderer.materials;
  const register = (name, opts) => {
    if (!mats.materials.has(name)) mats.materials.set(name, new Material(name, opts));
  };
  register('ground', { roughness: 0.94, metallic: 0, surface: 'moss' });
  register('foliage', { roughness: 0.86, metallic: 0, surface: 'grass', flags: { doubleSided: true, foliage: true } });
  register('bark', { roughness: 0.92, metallic: 0, surface: 'wood' });
  register('rock', { roughness: 0.88, metallic: 0, surface: 'stone' });
  register('paint', { roughness: 0.42, metallic: 0.08, surface: 'wood' });
  register('metal', { roughness: 0.35, metallic: 0.75, surface: 'stone' });
  register('marker', { roughness: 0.5, metallic: 0, surface: 'stone', flags: { emissive: true } });
}

// ---------------------------------------------------------------- 程序化回退
function buildProcedural(renderer, level, scene) {
  ensureFallbackMaterials(renderer);

  // --- 地面
  const groundPrim = makeGroundMesh(level.size, 110, terrainHeight, (x, z, y, slope) => {
    const s = terrainSurface(x, z, y);
    const base = SURFACE_COLORS[s] || SURFACE_COLORS[SURFACE.MOSS];
    const tint = 0.92 + 0.16 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
    const rock = slope > 0.35 ? Math.min((slope - 0.35) * 1.2, 0.5) : 0;
    return [
      base[0] * tint * (1 - rock) + 0.45 * rock,
      base[1] * tint * (1 - rock) + 0.44 * rock,
      base[2] * tint * (1 - rock) + 0.42 * rock,
    ];
  });
  const groundMesh = renderer.createMesh(toPrim(groundPrim), { bounds: { center: [0, 1, 0], radius: level.size } });
  scene.statics.push({
    mesh: groundMesh, materialName: 'ground', matrix: m4.create(),
    bounds: { center: [0, 1, 0], radius: level.size * 0.75 }, castShadow: false, name: 'Terrain',
    lods: null, lodDistances: [26, 52],
  });

  // 地面 LOD：远处用低分网格（减面 3/4），显著降低三角面与顶点带宽
  const groundLod1 = makeGroundMesh(level.size, 56, terrainHeight, (x, z, y, slope) => {
    const s = terrainSurface(x, z, y);
    const base = SURFACE_COLORS[s] || SURFACE_COLORS[SURFACE.MOSS];
    const tint = 0.92 + 0.16 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
    return [base[0] * tint, base[1] * tint, base[2] * tint];
  });
  const groundLod2 = makeGroundMesh(level.size, 28, terrainHeight, (x, z, y) => {
    const s = terrainSurface(x, z, y);
    const base = SURFACE_COLORS[s] || SURFACE_COLORS[SURFACE.MOSS];
    return [base[0], base[1], base[2]];
  });
  const ground = scene.statics[scene.statics.length - 1];
  ground.lods = [
    renderer.createMesh(toPrim(groundLod1), { bounds: { center: [0, 1, 0], radius: level.size } }),
    renderer.createMesh(toPrim(groundLod2), { bounds: { center: [0, 1, 0], radius: level.size } }),
  ];

  // --- 玩家车辆
  const truckPrim = makeTruck();
  const truckMesh = renderer.createMesh(toPrim(truckPrim), { bounds: { center: [0, 0.3, 0], radius: 1.9 } });
  scene.truck = {
    mesh: truckMesh, materialName: 'paint',
    matrix: m4.create(),
    bounds: { center: [0, 0.6, 0], radius: 1.9 },
    castShadow: true, name: 'Truck',
  };
  scene.statics.push(scene.truck);

  // --- 目标标记环
  const markerPrim = makeCylinder(2.3, 0.08, 28, [0.95, 0.72, 0.25]);
  const markerMesh = renderer.createMesh(toPrim(markerPrim), { bounds: { center: [0, 0, 0], radius: 2.4 } });
  scene.marker = {
    mesh: markerMesh, materialName: 'marker', matrix: m4.create(),
    bounds: { center: [0, 0, 0], radius: 2.4 }, castShadow: false, name: 'Marker',
  };
  scene.statics.push(scene.marker);

  // --- 树木实例
  const treePrim = makeTree(makeRngLocal(7), [0.30, 0.21, 0.14], [0.22, 0.38, 0.18]);
  const treeMesh = renderer.createMesh(toPrim(treePrim), { bounds: { center: [0, 0.9, 0], radius: 1.0 } });
  const treeInstances = level.props.filter((p) => p.kind === 'tree')
    .map((p) => ({
      p: [p.x, p.y, p.z], ry: p.ry, s: p.scale,
      tint: [0.85 + (p.scale - 0.75) * 0.2, 0.95, 0.85], wind: 0.4, phase: (p.x * 0.13 + p.z * 0.17) % 1,
    }));
  const treeSet = renderer.createInstanceSet(treeMesh, treeInstances, { fadeStart: 50, fadeEnd: 66 });
  treeSet.materialName = 'foliage';
  treeSet.castShadow = true;
  scene.instances.push(treeSet);

  // --- 石块实例
  const rockPrims = [
    makeIcosphere(0.5, 1, [0.44, 0.43, 0.40], (x, y, z) => 0.78 + 0.34 * Math.abs(Math.sin(x * 4 + z * 3))),
    makeIcosphere(0.5, 1, [0.40, 0.39, 0.36], (x, y, z) => 0.72 + 0.40 * Math.abs(Math.cos(y * 5 + x * 2))),
    makeIcosphere(0.5, 0, [0.47, 0.45, 0.41], (x, y, z) => 0.85 + 0.25 * Math.abs(x * z * 6)),
  ];
  const rockMeshes = rockPrims.map((p) => renderer.createMesh(toPrim(p), { bounds: { center: [0, 0, 0], radius: 0.6 } }));
  const rockGroups = [[], [], []];
  for (const p of level.props) {
    if (p.kind !== 'rock') continue;
    const g = rockGroups[p.variant % 3];
    g.push({
      p: [p.x, p.y + 0.1 * p.scale, p.z], ry: p.ry, s: p.scale,
      tint: [1, 1, 1], wind: 0, phase: 0,
    });
  }
  rockGroups.forEach((g, i) => {
    if (!g.length) return;
    const set = renderer.createInstanceSet(rockMeshes[i], g, { fadeStart: 48, fadeEnd: 62 });
    set.materialName = 'rock';
    set.castShadow = true;
    scene.instances.push(set);
  });

  // --- 草丛实例
  const grassPrim = makeGrassTuft([0.30, 0.45, 0.19]);
  const grassMesh = renderer.createMesh(toPrim(grassPrim), { bounds: { center: [0, 0.15, 0], radius: 0.3 } });
  const grassInstances = level.props.filter((p) => p.kind === 'grass')
    .map((p) => ({
      p: [p.x, p.y, p.z], ry: p.ry, s: p.scale,
      tint: p.tint || [1, 1, 1], wind: 1, phase: p.phase,
    }));
  const ratio = renderer.quality.instanceRatio;
  const grassSet = renderer.createInstanceSet(grassMesh,
    ratio >= 1 ? grassInstances : grassInstances.filter((_, i) => (i % 100) / 100 < ratio),
    { fadeStart: 26, fadeEnd: 34 });
  grassSet.materialName = 'foliage';
  grassSet.castShadow = false;
  scene.instances.push(grassSet);

  // --- 水面（沿溪流的条带）
  const waterPrim = makeWaterStrip(level.size, WATER_LEVEL);
  const waterMesh = renderer.createMesh(toPrim(waterPrim), { bounds: { center: [0, WATER_LEVEL, 0], radius: level.size } });
  scene.waters.push({
    mesh: waterMesh, matrix: m4.create(),
    bounds: { center: [0, WATER_LEVEL, 0], radius: level.size * 0.75 },
    deepColor: new Float32Array([0.055, 0.115, 0.115]),
    shallowColor: new Float32Array([0.16, 0.26, 0.235]),
    reflectivity: 1.0,
  });
}

// ---------------------------------------------------------------- 工具
function toPrim(p) {
  return {
    positions: new Float32Array(p.positions),
    normals: new Float32Array(p.normals),
    uvs: new Float32Array(p.uvs),
    colors: new Float32Array(p.colors),
    indices: new Uint32Array(p.indices),
    vertexCount: p.positions.length / 3,
  };
}

function makeRngLocal(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** 沿溪流中心线生成水面条带 */
function makeWaterStrip(size, level) {
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const steps = 96;
  const halfW = 6.2;
  const cols = 8;
  for (let i = 0; i <= steps; i++) {
    const x = -size / 2 + (i / steps) * size;
    const cz = riverCenter(x);
    for (let j = 0; j <= cols; j++) {
      const t = j / cols;
      const z = cz + (t - 0.5) * 2 * halfW;
      positions.push(x, level, z);
      normals.push(0, 1, 0);
      uvs.push(x / size * 4, t);
      colors.push(1, 1, 1, 1);
    }
  }
  const row = cols + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, normals, uvs, colors, indices };
}
