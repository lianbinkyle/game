// MossRoute — 关卡：环形土路 + 溪流 + 集散点 + 配送目标
// 地形高度函数是**唯一真值**：网格、高度图、物理采样全部由它派生，保证一致性。

import { TerrainField, SURFACE } from '../physics/terrain.js';
import { makeHeightMaps } from '../render/procedural.js';
import { clamp, smoothstep, makeRng, valueNoise2 } from '../../engine/core/math.js';

export const WORLD_SIZE = 60;          // 场景边长（米）
export const WATER_LEVEL = 0.0;        // 水面高度
export const RING_RADIUS = 18;         // 环形路基准半径

/** 环形路半径（带起伏，避免过于规则） */
export function ringRadius(theta) {
  return RING_RADIUS + 2.6 * Math.sin(theta * 3 + 0.7) + 1.6 * Math.cos(theta * 5 - 1.2);
}

/** 溪流中心线 z 坐标（随 x 蜿蜒） */
export function riverCenter(x) {
  return 4.2 * Math.sin(x * 0.085) + 1.5 * Math.sin(x * 0.21 + 1.3) - 2.0;
}

/** 基础丘陵高度（多倍频） */
function baseHeight(x, z) {
  let h = 1.15;
  h += valueNoise2(x * 0.035 + 11.3, z * 0.035 - 4.1) * 1.45;
  h += valueNoise2(x * 0.085 - 3.7, z * 0.085 + 8.9) * 0.62;
  h += valueNoise2(x * 0.19 + 21.0, z * 0.19 - 13.0) * 0.22;
  h += Math.sin(x * 0.11 + z * 0.07) * 0.35;
  return Math.max(0.85, h);
}

// 环形路的基准高度剖面：沿环采样后做环形平滑，避免路面被高频噪声顶出陡坡
const RING_SAMPLES = 256;
const RING_PROFILE = (() => {
  const raw = new Float32Array(RING_SAMPLES);
  for (let i = 0; i < RING_SAMPLES; i++) {
    const theta = (i / RING_SAMPLES) * Math.PI * 2;
    const r = ringRadius(theta);
    raw[i] = baseHeight(Math.cos(theta) * r, Math.sin(theta) * r) - 0.35;
  }
  // 两次 5 抽头环形平滑
  let cur = raw;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(RING_SAMPLES);
    for (let i = 0; i < RING_SAMPLES; i++) {
      let sum = 0;
      for (let k = -2; k <= 2; k++) sum += cur[(i + k + RING_SAMPLES) % RING_SAMPLES];
      next[i] = sum / 5;
    }
    cur = next;
  }
  return cur;
})();

/** 环形路在给定角度处的平滑基准高度 */
function ringProfileHeight(theta) {
  let t = (theta / (Math.PI * 2)) * RING_SAMPLES;
  t = ((t % RING_SAMPLES) + RING_SAMPLES) % RING_SAMPLES;
  const i0 = Math.floor(t);
  const i1 = (i0 + 1) % RING_SAMPLES;
  const f = t - i0;
  return RING_PROFILE[i0] * (1 - f) + RING_PROFILE[i1] * f;
}

/** 到环形路的近似距离 */
export function distanceToRoad(x, z) {
  const theta = Math.atan2(z, x);
  const r = Math.hypot(x, z);
  return Math.abs(r - ringRadius(theta));
}

/** 地形高度（含溪流下切与道路压平） */
export function terrainHeight(x, z) {
  let h = baseHeight(x, z);

  // 溪流下切
  const dRiver = Math.abs(z - riverCenter(x));
  const carve = 1 - smoothstep(1.6, 7.0, dRiver);
  h -= carve * 2.55;

  // 道路压平到环形路对应点的平滑高度
  const theta = Math.atan2(z, x);
  const rr = ringRadius(theta);
  const roadX = Math.cos(theta) * rr;
  const roadZ = Math.sin(theta) * rr;
  const dRoad = distanceToRoad(x, z);
  if (dRoad < 6.0) {
    const roadH = ringProfileHeight(theta);
    const blend = 1 - smoothstep(1.9, 6.0, dRoad);
    h = h * (1 - blend) + roadH * blend;
    // 跨溪处抬起成堤道（相当于木桥的引道），避免车辆陷进河床
    const dRiverRoad = Math.abs(roadZ - riverCenter(roadX));
    if (dRiverRoad < 4.0) {
      const bridge = 1 - smoothstep(1.2, 4.0, dRiverRoad);
      h = Math.max(h, WATER_LEVEL + 0.35 * bridge + roadH * (1 - bridge));
    }
  }
  return h;
}

/** 表面类型 */
export function terrainSurface(x, z, y) {
  const dRoad = distanceToRoad(x, z);
  if (dRoad < 2.1) return SURFACE.ROAD;
  const dRiver = Math.abs(z - riverCenter(x));
  if (dRiver < 2.4 && y < WATER_LEVEL + 0.18) return SURFACE.WATER;
  if (dRiver < 3.6) return SURFACE.GRAVEL;
  const n = valueNoise2(x * 0.12 + 5.5, z * 0.12 - 2.2);
  if (n > 0.35) return SURFACE.GRASS;
  if (n < -0.45) return SURFACE.STONE;
  return SURFACE.MOSS;
}

/** 创建关卡（高度场 + 道路/目标/道具布置） */
export function createLevel(seed = 20261228) {
  const rng = makeRng(seed);
  const maps = makeHeightMaps(WORLD_SIZE, 192, terrainHeight, terrainSurface);
  const terrain = new TerrainField(maps.height, maps.surface, maps.meta);

  // --- 集散点（起点）与配送目标：沿环形路分布
  const depotTheta = -Math.PI / 2;
  const depotR = ringRadius(depotTheta);
  const depot = {
    x: Math.cos(depotTheta) * depotR,
    z: Math.sin(depotTheta) * depotR,
    name: '苔谷集散点',
  };

  const targetAngles = [0.15, 1.25, 2.35, 3.35, 4.35];
  const targetNames = ['石桥小屋', '老橡树门', '苔藓谷仓', '溪畔木台', '山脊灯屋'];
  const targets = targetAngles.map((theta, i) => {
    const r = ringRadius(theta);
    return {
      x: Math.cos(theta) * r,
      z: Math.sin(theta) * r,
      name: targetNames[i % targetNames.length],
      index: i,
    };
  });

  // --- 桥梁（跨溪处，先定义以便参与净空计算）
  const bridgeTheta = 0.0;
  const bridgeR = ringRadius(bridgeTheta);
  const bridge = {
    x: Math.cos(bridgeTheta) * bridgeR,
    z: Math.sin(bridgeTheta) * bridgeR,
    ry: -bridgeTheta,
  };

  // --- 沿路布置道具（树木、岩石、信箱等）
  //
  // 净空规则（重要）：障碍物若长在路面或任务点上，会把运输车顶死、导致关卡不可玩。
  // 因此树木/岩石必须在「路面净空带」与「任务点净空圈」之外。
  const ROAD_CLEAR = 3.4;    // 路面中心线两侧的净空半径（米）
  const CLEAR_ZONES = [
    { x: depot.x, z: depot.z, r: 6.0 },                     // 集散点：装卸 + 掉头空间
    ...targets.map((t) => ({ x: t.x, z: t.z, r: 5.0 })),     // 配送点
    { x: bridge.x, z: bridge.z, r: 5.0 },                   // 桥头引道
  ];
  const isClear = (x, z) => {
    if (distanceToRoad(x, z) < ROAD_CLEAR) return false;
    for (const c of CLEAR_ZONES) {
      if (Math.hypot(x - c.x, z - c.z) < c.r) return false;
    }
    return true;
  };

  const props = [];
  const treeCount = 190;
  let attempts = 0;
  while (props.filter((p) => p.kind === 'tree').length < treeCount && attempts < treeCount * 40) {
    attempts++;
    const theta = rng() * Math.PI * 2;
    const r = ringRadius(theta) + (rng() * 2 - 1) * 9 + (rng() < 0.5 ? 4.5 : -4.5);
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    if (Math.abs(x) > WORLD_SIZE / 2 - 1 || Math.abs(z) > WORLD_SIZE / 2 - 1) continue;
    if (!isClear(x, z)) continue;
    const y = terrainHeight(x, z);
    if (y < WATER_LEVEL + 0.1) continue;
    props.push({ kind: 'tree', x, y, z, ry: rng() * Math.PI * 2, scale: 0.75 + rng() * 0.7 });
  }
  const rockCount = 120;
  attempts = 0;
  while (props.filter((p) => p.kind === 'rock').length < rockCount && attempts < rockCount * 40) {
    attempts++;
    const theta = rng() * Math.PI * 2;
    const r = ringRadius(theta) + (rng() * 2 - 1) * 11;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    if (Math.abs(x) > WORLD_SIZE / 2 - 1 || Math.abs(z) > WORLD_SIZE / 2 - 1) continue;
    if (!isClear(x, z)) continue;
    const y = terrainHeight(x, z);
    if (y < WATER_LEVEL) continue;
    props.push({
      kind: 'rock', x, y, z, ry: rng() * Math.PI * 2,
      scale: 0.35 + rng() * 0.85, variant: Math.floor(rng() * 3),
    });
  }
  const grassCount = 2600;
  for (let i = 0; i < grassCount; i++) {
    const theta = rng() * Math.PI * 2;
    const r = ringRadius(theta) + (rng() * 2 - 1) * 13;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    if (Math.abs(x) > WORLD_SIZE / 2 - 1 || Math.abs(z) > WORLD_SIZE / 2 - 1) continue;
    const y = terrainHeight(x, z);
    if (y < WATER_LEVEL + 0.05) continue;
    const s = terrainSurface(x, z, y);
    if (s === SURFACE.WATER || s === SURFACE.ROAD) continue;
    props.push({
      kind: 'grass', x, y, z, ry: rng() * Math.PI * 2,
      scale: 0.7 + rng() * 0.9, phase: rng(), tint: [0.85 + rng() * 0.3, 0.95 + rng() * 0.2, 0.8 + rng() * 0.25],
    });
  }
  // 道路旁的木箱与邮筒（放在净空带之外的路肩上）
  for (let i = 0; i < 16; i++) {
    const theta = rng() * Math.PI * 2;
    const r = ringRadius(theta) + 3.6;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    props.push({
      kind: rng() < 0.5 ? 'crate' : 'mailbox',
      x, y: terrainHeight(x, z), z, ry: -theta + Math.PI / 2, scale: 1,
    });
  }

  // --- 碰撞体（圆）
  const obstacles = props
    .filter((p) => p.kind === 'tree' || p.kind === 'rock')
    .map((p) => ({ x: p.x, z: p.z, r: p.kind === 'tree' ? 0.42 * p.scale : 0.55 * p.scale }));

  return {
    seed, terrain, depot, targets, props, obstacles, bridge,
    size: WORLD_SIZE,
    waterLevel: WATER_LEVEL,
    // 车头朝向沿环形路的切线方向（而不是指向环心，否则一出门就是上坡）
    startYaw: -depotTheta,
  };
}

/**
 * 应用 Blender 导出的关卡布局（assets/scene/level.json）。
 *
 * 布局数据是**引擎坐标**（Y 向上，+Z 前进），由 Blender 侧按
 * (engine_x, engine_z) = (blender_x, -blender_y) 换算后写出。
 * 这里只覆盖「集散点 / 配送点 / 出生点 / 碰撞体」，
 * 地形高度与表面类型由 TerrainField（terrain_height.bin）负责。
 */
export function applyAssetLayout(level, layout) {
  if (!layout) return level;

  if (layout.depot && Number.isFinite(layout.depot.x)) {
    level.depot = {
      x: layout.depot.x,
      z: layout.depot.z,
      name: layout.depot.name || level.depot.name,
    };
  }

  if (Array.isArray(layout.targets) && layout.targets.length) {
    level.targets = layout.targets.map((t, i) => ({
      x: t.x,
      z: t.z,
      name: t.name || `配送点 ${i + 1}`,
      index: i,
    }));
  }

  if (layout.start) {
    if (Number.isFinite(layout.start.yaw)) level.startYaw = layout.start.yaw;
    if (Number.isFinite(layout.start.x)) {
      level.startPos = { x: layout.start.x, z: layout.start.z };
    }
  }

  if (Array.isArray(layout.colliders) && layout.colliders.length) {
    level.obstacles = layout.colliders
      .filter((c) => Number.isFinite(c.x) && Number.isFinite(c.r))
      .map((c) => ({ x: c.x, z: c.z, r: c.r, kind: c.kind || 'rock' }));
  }

  level.layoutSource = 'blender';
  return level;
}

/** 任务系统：取货 → 送达 → 下一单 */
export class TaskSystem {
  constructor(level, onEvent) {
    this.level = level;
    this.onEvent = onEvent || (() => {});
    this.reset();
  }

  reset() {
    this.state = 'pickup';
    this.targetIndex = 0;
    this.delivered = 0;
    this.time = 0;
    this.dwell = 0;
    this.cargo = 0;
    this.current = this.level.depot;
    this.lastMessage = '';
  }

  get isPickup() { return this.state === 'pickup'; }

  update(dt, vehicle) {
    this.time += dt;
    const dx = vehicle.position[0] - this.current.x;
    const dz = vehicle.position[2] - this.current.z;
    const dist = Math.hypot(dx, dz);
    const speed = Math.abs(vehicle.speed);

    if (dist < 2.6 && speed < 1.4) {
      this.dwell += dt;
      if (this.dwell > 0.8) {
        if (this.state === 'pickup') {
          this.cargo = 1 + Math.floor(Math.random() * 3);
          this.state = 'deliver';
          this.current = this.level.targets[this.targetIndex % this.level.targets.length];
          this.dwell = 0;
          this.onEvent({ type: 'pickup', cargo: this.cargo, target: this.current });
        } else {
          this.delivered++;
          this.cargo = 0;
          this.targetIndex++;
          this.state = 'pickup';
          this.current = this.level.depot;
          this.dwell = 0;
          this.onEvent({ type: 'delivered', count: this.delivered });
        }
      }
    } else {
      this.dwell = Math.max(0, this.dwell - dt * 2);
    }
  }

  /** 距离当前目标的距离（米） */
  distanceTo(vehicle) {
    return Math.hypot(vehicle.position[0] - this.current.x, vehicle.position[2] - this.current.z);
  }

  /** 导航提示：给出朝向目标的角度差（弧度，正=需右转） */
  headingError(vehicle) {
    const dx = this.current.x - vehicle.position[0];
    const dz = this.current.z - vehicle.position[2];
    const desired = Math.atan2(dx, dz);
    let diff = desired - vehicle.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }
}
