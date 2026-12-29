// 全部可调数值集中在这里。坐标：x 向右，y 向上，z 朝向镜头（海在 -z 方向）。
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const bump = (u) => (u >= 1 ? 0 : (1 - u * u) * (1 - u * u));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

// ---------- 场地布局 ----------
export const DECK_Y = 1.2;
export const PLATFORM = { x0: -3.6, x1: 3.2, z0: -1.8, z1: 3.4 };
export const HUT = { x0: -1.7, x1: 1.3, z0: 1.0, z1: 3.2, wall: 1.9, ridge: 1.26, over: 0.32 };
export const PIVOT = { x: 2.1, y: DECK_Y, z: -0.7 };
export const BOOM_Y = 3.3;
export const BOOM_TILT = 0.09;
export const R_MIN = 1.8;
export const PHI_MIN = (-108 * Math.PI) / 180;
export const PHI_MAX = (115 * Math.PI) / 180;
export const PIER = { x0: -11.0, x1: -3.6, z0: -0.1, z1: 1.1 };
export const BASKET = { x: -2.75, y: DECK_Y, z: 0.45, r: 0.85 };
export const CAGE = { x: -2.85, y: DECK_Y, z: -0.95, r: 0.7 };
export const BELL = { x: -1.75, y: DECK_Y, z: -1.55 };
export const BEACH = { x: -14.6, z: 0.9, rx: 5.8, rz: 4.4 };
export const BURROW = { x: -14.9, z: 1.5 };
export const REEF = { x: 8.4, z: -3.4 };
export const ZONES = {
  shallows: { x0: -9.5, x1: 6.0, z0: -6.4, z1: -2.3 },
  reef: { x: REEF.x, z: REEF.z, r: 4.3 },
  trench: { x0: -7.5, x1: 10.5, z0: -12.4, z1: -8.0 },
};
export const TIDE = { low: -0.6, high: 0.6 };

// ---------- 时间 ----------
export const DAY_LEN = 240; // 一天的现实秒数
export const HOURS = { start: 6, end: 24, night: 18.5 };
export const NIGHT_LEN = (DAY_LEN * (HOURS.end - HOURS.night)) / (HOURS.end - HOURS.start);

export function seabedY(x, z) {
  let h = -1.5 - 0.1 * Math.max(0, -z - 1.0);
  h -= 5.4 * smooth(6.9, 8.9, -z);
  h += 3.5 * smooth(13.2, 18.0, -z);
  const dr = Math.hypot(x - REEF.x, z - REEF.z);
  h -= 1.3 * bump(dr / 5.2);
  h += 1.9 * bump(dr / 1.7);
  const db = Math.hypot((x - BEACH.x) / BEACH.rx, (z - BEACH.z) / BEACH.rz);
  let beach = lerp(-2.2, 1.5, smooth(1.0, 0.5, db));
  if (db > 1) beach -= (db - 1) * 30;
  if (beach > h) h = beach;
  if (h < -0.4) h += 0.16 * Math.sin(x * 0.9 + z * 0.7) * Math.cos(x * 0.5 - z * 1.1);
  return h;
}

export function roofY(x, z) {
  const H = HUT;
  const x0 = H.x0 - H.over, x1 = H.x1 + H.over, z0 = H.z0 - H.over, z1 = H.z1 + H.over;
  if (x < x0 || x > x1 || z < z0 || z > z1) return -Infinity;
  const mid = (H.x0 + H.x1) / 2;
  const half = (H.x1 - H.x0) / 2;
  const slope = H.ridge / half;
  return DECK_Y + H.wall + slope * (half + H.over - Math.abs(x - mid));
}

export function deckAt(x, z) {
  return (
    (x >= PLATFORM.x0 && x <= PLATFORM.x1 && z >= PLATFORM.z0 && z <= PLATFORM.z1) ||
    (x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1)
  );
}

export function surfaceY(x, z) {
  let y = seabedY(x, z);
  if (deckAt(x, z)) y = Math.max(y, DECK_Y);
  const r = roofY(x, z);
  return r > y ? r : y;
}

// ---------- 吊机 ----------
export const CRANE = {
  swing: 1.25, // 弧度/秒
  trolley: 3.4,
  lower: 5.2,
  raise: 3.0,
  lMin: 0.9,
  lMax: 16,
  hookR: 0.45,
};

// ---------- 鱼 ----------
// n: [白天数量, 夜晚数量]；depth: 离水面深度；bait/line: 需要的饵料/钓线等级；pull/stamina: 搏鱼强度
export const SPECIES = {
  sardine: {
    name: '沙丁鱼', zone: 'shallows', n: [9, 4], depth: [0.45, 1.15], speed: 1.5, len: 0.55, school: 5,
    bait: 0, line: 0, weight: 1, value: 8, pull: 0.12, stamina: 2.0, run: [1.6, 2.6], runLen: [0.6, 1.0],
    notice: 3.2, shy: 0.9, time: 'day', colors: ['#2f6fb0', '#f6fcff', '#1f4a7c'],
    desc: '成群结队，最容易上钩。',
  },
  mackerel: {
    name: '鲭鱼', zone: 'shallows', n: [5, 2], depth: [0.9, 1.6], speed: 2.3, len: 0.75, school: 3,
    bait: 0, line: 0, weight: 1.5, value: 13, pull: 0.25, stamina: 3.2, run: [1.3, 2.2], runLen: [0.7, 1.2],
    notice: 2.8, shy: 0.6, time: 'day', colors: ['#1f7f74', '#f4faf6', '#145a5c'],
    desc: '游得飞快，挣扎起来一惊一乍。',
  },
  bream: {
    name: '鲷鱼', zone: 'reef', n: [5, 2], depth: [1.2, 2.3], speed: 1.3, len: 0.8, school: 3,
    bait: 1, line: 0, weight: 2, value: 22, pull: 0.35, stamina: 4.5, run: [1.4, 2.4], runLen: [0.8, 1.4],
    notice: 2.6, shy: 0.5, time: 'day', colors: ['#ee6f6a', '#ffd9c9', '#c94a55'],
    desc: '住在礁石边，肉质鲜甜，镇上抢着要。',
  },
  bass: {
    name: '鲈鱼', zone: 'reef', n: [2, 1], depth: [1.6, 2.4], speed: 1.7, len: 1.05, school: 1,
    bait: 1, line: 1, weight: 3.5, value: 34, pull: 0.55, stamina: 7, run: [1.2, 2.0], runLen: [1.0, 1.7],
    notice: 2.3, shy: 0.35, time: 'day', colors: ['#73964c', '#f1f0d2', '#4a6a35'],
    desc: '大块头，冲起来线会绷得很紧。',
  },
  flounder: {
    name: '比目鱼', zone: 'reef', n: [2, 1], depth: [0, 0], speed: 0.5, len: 0.85, school: 1, bottom: true,
    bait: 1, line: 1, weight: 3, value: 38, pull: 0.4, stamina: 5, run: [1.5, 2.5], runLen: [0.8, 1.3],
    notice: 1.9, shy: 0.5, time: 'any', colors: ['#b99b6b', '#e9dcb8', '#7d6440'],
    desc: '趴在沙底装死。把钩子沉到它身边等它。',
  },
  puffer: {
    name: '河豚', zone: 'reef', n: [2, 1], depth: [1.2, 2.1], speed: 0.8, len: 0.6, school: 1,
    bait: 2, line: 1, weight: 2.5, value: 42, pull: 0.3, stamina: 4, run: [1.6, 2.4], runLen: [0.6, 1.0],
    notice: 2.4, shy: 0.5, time: 'day', colors: ['#f2d24a', '#fffbe6', '#b88a2a'], puff: true,
    desc: '一受惊就鼓成球，占两个鱼篓位置。',
  },
  lantern: {
    name: '灯笼鱼', zone: 'trench', n: [0, 5], depth: [2.2, 4.4], speed: 1.0, len: 0.6, school: 2,
    bait: 1, line: 1, weight: 2, value: 46, pull: 0.3, stamina: 4.5, run: [1.5, 2.4], runLen: [0.7, 1.2],
    notice: 3.6, shy: 0.6, time: 'night', colors: ['#2a4585', '#7fdcff', '#1b2c5c'], glow: '#7ff0ff',
    desc: '只在夜里出现，自己会发光。',
  },
  eel: {
    name: '鳗鱼', zone: 'trench', n: [0, 2], depth: [3.4, 5.6], speed: 1.5, len: 1.5, school: 1,
    bait: 2, line: 1, weight: 5, value: 60, pull: 0.65, stamina: 9, run: [1.1, 1.9], runLen: [1.1, 1.8],
    notice: 2.2, shy: 0.35, time: 'night', colors: ['#4a4566', '#d8cf8a', '#2c2940'],
    desc: '深沟里的夜行客，力气大得惊人。',
  },
  jelly: {
    name: '水母', zone: 'trench', n: [1, 4], depth: [1.4, 5.0], speed: 0.25, len: 0.6, school: 1,
    bait: 9, line: 9, weight: 1, value: 0, pull: 0, stamina: 0, run: [9, 9], runLen: [0, 0],
    notice: 0, shy: 0, time: 'any', colors: ['#ff9ad5', '#ffe3f4', '#d86ab0'], hazard: true,
    desc: '碰到它，绞盘会被电得罢工几秒。绕着走。',
  },
  gold: {
    name: '金鳞鱼', zone: 'trench', n: [0, 1], depth: [1.6, 3.2], speed: 2.8, len: 0.95, school: 1,
    bait: 3, line: 2, weight: 4, value: 160, pull: 0.75, stamina: 12, run: [0.9, 1.6], runLen: [1.2, 2.0],
    notice: 2.4, shy: 0.14, time: 'night', colors: ['#ffc93a', '#fff4b8', '#e08a1a'], glow: '#ffd75a', skittish: true,
    desc: '传说级的鱼。钩子稍一晃动它就跑。',
  },
  chest: {
    name: '宝箱', zone: 'trench', n: [1, 1], depth: [0, 0], speed: 0, len: 0.9, school: 1, bottom: true, fixed: { x: 3.6, z: -10.6 },
    bait: 9, line: 2, weight: 8, value: 240, pull: 0.5, stamina: 6, run: [1.6, 2.2], runLen: [0.6, 1.0],
    notice: 0, shy: 0, time: 'any', colors: ['#8a5a2c', '#ffd75a', '#4a4f58'],
    desc: '沉在深沟底。得用够结实的线才拉得动。',
  },
  boot: {
    name: '旧靴子', zone: 'shallows', n: [2, 2], depth: [0, 0], speed: 0, len: 0.5, school: 1, bottom: true,
    bait: 9, line: 0, weight: 2, value: 1, pull: 0, stamina: 0.5, run: [9, 9], runLen: [0, 0],
    notice: 0, shy: 0, time: 'any', colors: ['#6a4a34', '#4a3526', '#2c2420'],
    desc: '不知道谁扔的。',
  },
};
export const SPECIES_ORDER = ['sardine', 'mackerel', 'bream', 'bass', 'flounder', 'puffer', 'lantern', 'eel', 'jelly', 'gold', 'chest', 'boot'];

// ---------- 螃蟹 ----------
// bold: 钩子离多近会吓得停下；patience: 被盯多久后撤退；grab: 在鱼篓边翻找的时间
export const CRAB_LEVELS = [
  null,
  { name: '小钳', speed: 1.15, bold: 2.5, patience: 3.0, grab: 2.2, stun: 4.5, size: 0.85, value: 18, color: '#f0603a' },
  { name: '快步', speed: 1.55, bold: 2.1, patience: 2.2, grab: 1.8, stun: 4.0, size: 0.95, value: 26, color: '#e8452f', feint: 0.3 },
  { name: '铁桶', speed: 1.85, bold: 1.8, patience: 1.6, grab: 1.4, stun: 3.5, size: 1.05, value: 36, color: '#d0402f', helmet: true, feint: 0.3 },
  { name: '老耳', speed: 2.15, bold: 1.5, patience: 1.1, grab: 1.1, stun: 3.0, size: 1.15, value: 48, color: '#b83a6a', helmet: true, deaf: true, feint: 0.4 },
  { name: '蟹王', speed: 1.7, bold: 1.3, patience: 1.1, grab: 1.0, stun: 3.2, size: 1.9, value: 120, color: '#8f1d2c', helmet: true, deaf: true, carry: 2, boss: true },
];

// ---------- 升级 ----------
export const UPGRADES = {
  winch: { name: '绞盘', desc: '收线更快', cost: [30, 70, 130], vals: [1, 1.3, 1.6, 2.0], fmt: (v) => `收线速度 ×${v}` },
  line: { name: '钓线', desc: '拉得起更重的鱼', cost: [40, 90, 150], vals: [3, 5, 8, 12], fmt: (v) => `承重 ${v}` },
  boom: { name: '吊臂', desc: '够得更远：外礁、深沟、更长的栈桥', cost: [50, 100, 170], vals: [7.5, 9, 10.8, 12.6], fmt: (v) => `臂长 ${v} 米` },
  basket: { name: '鱼篓', desc: '装得更多', cost: [30, 70, 130], vals: [6, 8, 10, 13], fmt: (v) => `容量 ${v}` },
  bell: { name: '铜铃', desc: '吓退螃蟹，冷却更短', cost: [30, 70, 120], vals: [14, 11, 8, 6], fmt: (v) => `冷却 ${v} 秒` },
  cage: { name: '蟹笼', desc: '把砸晕的螃蟹关起来卖钱', cost: [40, 80, 140], vals: [0, 1, 2, 3], fmt: (v) => (v ? `每天可关 ${v} 只` : '未拥有') },
  lantern: { name: '灯笼', desc: '夜里照亮水面，夜鱼更爱靠近', cost: [30, 60, 110], vals: [0, 1, 2, 3], fmt: (v) => (v ? `亮度 ${v} 级` : '未拥有') },
  bait: { name: '饵料', desc: '更好的饵能引来更好的鱼', cost: [40, 90, 160], vals: [0, 1, 2, 3], fmt: (v) => ['面包', '虾', '鱿鱼', '秘制'][v] },
  gull: { name: '海鸥', desc: '蹲在栈桥上，替你啄靠近鱼篓的螃蟹', cost: [50, 100, 160], vals: [0, 25, 17, 10], fmt: (v) => (v ? `每 ${v} 秒啄一次` : '未拥有') },
};
export const UPGRADE_ORDER = ['bait', 'line', 'boom', 'winch', 'basket', 'bell', 'cage', 'lantern', 'gull'];

// ---------- 每日奇遇（每天三选一） ----------
export const PERKS = {
  plenty: { name: '丰收时刻', desc: '今天鱼群更密集（数量 +40%）' },
  lazy: { name: '懒蟹', desc: '今天螃蟹走得慢（速度 -25%）' },
  bigbasket: { name: '大号鱼篓', desc: '今天鱼篓容量 +4' },
  haggler: { name: '议价高手', desc: '今天卖鱼收入 +25%' },
  lowtide: { name: '退潮日', desc: '今天全天低潮，螃蟹只能绕沙滩走远路' },
  lucky: { name: '香饵', desc: '今天鱼咬钩更快' },
  echo: { name: '回音铃', desc: '今天铜铃冷却减半' },
  crabfeast: { name: '蟹宴', desc: '今天蟹笼容量 +2，螃蟹售价 ×1.5' },
  nightowl: { name: '夜猫子', desc: '今天夜鱼售价 +50%' },
  gull: { name: '海鸥来访', desc: '今天有只海鸥帮你啄螃蟹（每 18 秒）' },
};

// ---------- 每日安排 ----------
export const DAYS = [
  { weather: 'clear', name: '初来乍到', crabs: [1], maxCrab: 1, gap: [17, 25] },
  { weather: 'clear', name: '蟹影重重', crabs: [1, 2], maxCrab: 2, gap: [14, 21] },
  { weather: 'rain', name: '雨天蟹忙', crabs: [2, 2], maxCrab: 2, gap: [11, 17] },
  { weather: 'cloudy', name: '大潮将至', crabs: [3, 2, 3], maxCrab: 3, gap: [9, 14] },
  { weather: 'storm', name: '蟹潮之夜', crabs: [4, 3, 4], maxCrab: 3, gap: [9, 13], boss: true },
];
export const WEATHER = {
  clear: { name: '晴', amp: 1.0, bite: 1.0, crab: 1.0 },
  cloudy: { name: '多云', amp: 1.3, bite: 1.0, crab: 1.0 },
  rain: { name: '雨', amp: 1.5, bite: 1.25, crab: 1.1 },
  storm: { name: '暴风雨', amp: 2.2, bite: 1.35, crab: 1.15 },
};

export const DIFFICULTY = {
  easy: { name: '轻松', debt: 400, crabSpeed: 0.85, gap: 1.2 },
  normal: { name: '标准', debt: 550, crabSpeed: 1.0, gap: 1.0 },
  hard: { name: '硬核', debt: 750, crabSpeed: 1.12, gap: 0.82 },
};

export const CUSTOMERS = ['酒馆老板', '老船长', '灯塔看守', '面包师', '镇长', '渔具铺掌柜', '码头阿婆', '修船匠'];

export const RANKS = [
  { at: 0, name: '铜牌渔夫' },
  { at: 900, name: '银牌渔夫' },
  { at: 1250, name: '金牌渔夫' },
  { at: 1700, name: '蟹潮传奇' },
];
