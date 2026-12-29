// MossRoute — 轻量数学库（无第三方依赖）
// 约定：矩阵列主序（与 OpenGL 一致），Y-up 世界坐标在根节点转 Z-up。

export const EPS = 1e-6;
export const DEG = Math.PI / 180;

export function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || EPS), 0, 1);
  return t * t * (3 - 2 * t);
}
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

// ---------------------------------------------------------------- vec3
export const v3 = {
  create: (x = 0, y = 0, z = 0) => new Float32Array([x, y, z]),
  set: (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; },
  copy: (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; },
  add: (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; },
  sub: (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  scale: (o, a, s) => { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; },
  addScaled: (o, a, b, s) => { o[0] = a[0] + b[0] * s; o[1] = a[1] + b[1] * s; o[2] = a[2] + b[2] * s; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  lenSq: (a) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
  cross: (o, a, b) => {
    const ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2];
    o[0] = ay * bz - az * by; o[1] = az * bx - ax * bz; o[2] = ax * by - ay * bx;
    return o;
  },
  normalize: (o, a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o;
  },
  lerp: (o, a, b, t) => {
    o[0] = a[0] + (b[0] - a[0]) * t;
    o[1] = a[1] + (b[1] - a[1]) * t;
    o[2] = a[2] + (b[2] - a[2]) * t;
    return o;
  },
  transformMat4: (o, a, m) => {
    const x = a[0], y = a[1], z = a[2];
    let w = m[3] * x + m[7] * y + m[11] * z + m[15];
    w = w || 1;
    o[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    o[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    o[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
    return o;
  },
};

// ---------------------------------------------------------------- mat4
export const m4 = {
  create: () => {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },
  identity: (o) => {
    o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o;
  },
  copy: (o, a) => { o.set(a); return o; },

  multiply: (o, a, b) => {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    for (let i = 0; i < 4; i++) {
      const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
      o[i * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      o[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      o[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      o[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    }
    return o;
  },

  perspective: (o, fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2);
    o.fill(0);
    o[0] = f / aspect; o[5] = f; o[11] = -1;
    o[10] = (far + near) / (near - far);
    o[14] = (2 * far * near) / (near - far);
    return o;
  },

  ortho: (o, l, r, b, t, n, f) => {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[15] = 1;
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n);
    return o;
  },

  lookAt: (o, eye, center, up) => {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz);
    if (l < 1e-6) { xx = 1; xy = 0; xz = 0; } else { xx /= l; xy /= l; xz /= l; }
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    o[15] = 1;
    return o;
  },

  fromTRS: (o, t, ry, s) => {
    const c = Math.cos(ry), sn = Math.sin(ry);
    o[0] = c * s[0]; o[1] = 0; o[2] = -sn * s[0]; o[3] = 0;
    o[4] = 0; o[5] = s[1]; o[6] = 0; o[7] = 0;
    o[8] = sn * s[2]; o[9] = 0; o[10] = c * s[2]; o[11] = 0;
    o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
    return o;
  },

  fromTranslation: (o, t) => {
    m4.identity(o); o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; return o;
  },

  fromScale: (o, s) => {
    o.fill(0); o[0] = s[0]; o[5] = s[1]; o[10] = s[2]; o[15] = 1; return o;
  },

  /** 平移 + 偏航(Y) + 俯仰(X) + 侧倾(Z)，顺序 R = Ry · Rx · Rz */
  fromYPR: (o, t, yaw, pitch, roll, scale = 1) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    o[0] = (cy * cr + sy * sp * sr) * scale;
    o[1] = (cp * sr) * scale;
    o[2] = (-sy * cr + cy * sp * sr) * scale;
    o[3] = 0;
    o[4] = (-cy * sr + sy * sp * cr) * scale;
    o[5] = (cp * cr) * scale;
    o[6] = (sy * sr + cy * sp * cr) * scale;
    o[7] = 0;
    o[8] = (sy * cp) * scale;
    o[9] = (-sp) * scale;
    o[10] = (cy * cp) * scale;
    o[11] = 0;
    o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
    return o;
  },

  // 绕 X 轴旋转（车辆俯仰/侧倾用）
  fromRotationX: (o, r) => {
    const c = Math.cos(r), s = Math.sin(r);
    o.fill(0); o[0] = 1; o[5] = c; o[6] = s; o[9] = -s; o[10] = c; o[15] = 1;
    return o;
  },
  fromRotationZ: (o, r) => {
    const c = Math.cos(r), s = Math.sin(r);
    o.fill(0); o[0] = c; o[1] = s; o[4] = -s; o[5] = c; o[10] = 1; o[15] = 1;
    return o;
  },

  invert: (o, a) => {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return m4.identity(o);
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },

  transpose: (o, a) => {
    if (o === a) {
      let t;
      t = a[1]; o[1] = a[4]; o[4] = t;
      t = a[2]; o[2] = a[8]; o[8] = t;
      t = a[3]; o[3] = a[12]; o[12] = t;
      t = a[6]; o[6] = a[9]; o[9] = t;
      t = a[7]; o[7] = a[13]; o[13] = t;
      t = a[11]; o[11] = a[14]; o[14] = t;
      return o;
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j * 4 + i];
    return o;
  },

  // 3x3 法线矩阵（逆转置的上 3x3），写入 mat3（9 元素）
  normalFromMat4: (o9, a) => {
    const inv = m4.invert(new Float32Array(16), a);
    o9[0] = inv[0]; o9[1] = inv[4]; o9[2] = inv[8];
    o9[3] = inv[1]; o9[4] = inv[5]; o9[5] = inv[9];
    o9[6] = inv[2]; o9[7] = inv[6]; o9[8] = inv[10];
    return o9;
  },

  getTranslation: (o, m) => { o[0] = m[12]; o[1] = m[13]; o[2] = m[14]; return o; },
};

// ---------------------------------------------------------------- 四元数（车辆姿态）
export const q4 = {
  create: () => new Float32Array([0, 0, 0, 1]),
  set: (o, x, y, z, w) => { o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o; },
  copy: (o, a) => { o.set(a); return o; },
  multiply: (o, a, b) => {
    const ax = a[0], ay = a[1], az = a[2], aw = a[3];
    const bx = b[0], by = b[1], bz = b[2], bw = b[3];
    o[0] = ax * bw + aw * bx + ay * bz - az * by;
    o[1] = ay * bw + aw * by + az * bx - ax * bz;
    o[2] = az * bw + aw * bz + ax * by - ay * bx;
    o[3] = aw * bw - ax * bx - ay * by - az * bz;
    return o;
  },
  normalize: (o, a) => {
    const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1;
    o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; o[3] = a[3] / l;
    return o;
  },
  fromAxisAngle: (o, axis, rad) => {
    const h = rad * 0.5, s = Math.sin(h);
    o[0] = axis[0] * s; o[1] = axis[1] * s; o[2] = axis[2] * s; o[3] = Math.cos(h);
    return o;
  },
  // 从 yaw(y) + pitch(x) + roll(z) 构造，顺序 Y→X→Z
  fromYawPitchRoll: (o, yaw, pitch, roll) => {
    const cy = Math.cos(yaw * 0.5), sy = Math.sin(yaw * 0.5);
    const cp = Math.cos(pitch * 0.5), sp = Math.sin(pitch * 0.5);
    const cr = Math.cos(roll * 0.5), sr = Math.sin(roll * 0.5);
    // q = qy * qx * qz
    const q1x = 0, q1y = sy, q1z = 0, q1w = cy;
    const q2x = sp, q2y = 0, q2z = 0, q2w = cp;
    const ax = q1w * q2x + q1x * q2w + q1y * q2z - q1z * q2y;
    const ay = q1w * q2y - q1x * q2z + q1y * q2w + q1z * q2x;
    const az = q1w * q2z + q1x * q2y - q1y * q2x + q1z * q2w;
    const aw = q1w * q2w - q1x * q2x - q1y * q2y - q1z * q2z;
    const q3x = 0, q3y = 0, q3z = sr, q3w = cr;
    o[0] = aw * q3x + ax * q3w + ay * q3z - az * q3y;
    o[1] = aw * q3y - ax * q3z + ay * q3w + az * q3x;
    o[2] = aw * q3z + ax * q3y - ay * q3x + az * q3w;
    o[3] = aw * q3w - ax * q3x - ay * q3y - az * q3z;
    return o;
  },
  toMat4: (o, q) => {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    o[0] = 1 - (yy + zz); o[1] = xy + wz; o[2] = xz - wy; o[3] = 0;
    o[4] = xy - wz; o[5] = 1 - (xx + zz); o[6] = yz + wx; o[7] = 0;
    o[8] = xz + wy; o[9] = yz - wx; o[10] =  1 - (xx + yy); o[11] = 0;
    o[12] = 0; o[13] = 0; o[14] = 0; o[15] = 1;
    return o;
  },
  slerp: (o, a, b, t) => {
    let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let s0, s1;
    if (1 - cos > 1e-6) {
      const omega = Math.acos(cos), sinOm = Math.sin(omega);
      s0 = Math.sin((1 - t) * omega) / sinOm;
      s1 = Math.sin(t * omega) / sinOm;
    } else { s0 = 1 - t; s1 = t; }
    o[0] = s0 * a[0] + s1 * bx;
    o[1] = s0 * a[1] + s1 * by;
    o[2] = s0 * a[2] + s1 * bz;
    o[3] = s0 * a[3] + s1 * bw;
    return o;
  },
};

// ---------------------------------------------------------------- 视锥剔除
// 以 6 个平面 (a,b,c,d) 存储，平面法线指向内部。
export function frustumFromViewProj(out, m) {
  // rows of m (column-major) → planes
  const planes = out || [];
  const set = (i, a, b, c, d) => {
    const p = planes[i] || (planes[i] = new Float32Array(4));
    const l = Math.hypot(a, b, c) || 1;
    p[0] = a / l; p[1] = b / l; p[2] = c / l; p[3] = d / l;
  };
  set(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); // left
  set(1, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]); // right
  set(2, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); // bottom
  set(3, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]); // top
  set(4, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]); // near
  set(5, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]); // far
  return planes;
}

export function sphereInFrustum(planes, cx, cy, cz, r) {
  for (let i = 0; i < 6; i++) {
    const p = planes[i];
    if (p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -r) return false;
  }
  return true;
}

// ---------------------------------------------------------------- 确定性随机（场景布置可复现）
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// 2D value noise（地形高程采样备用 / 风场扰动）
export function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
export function valueNoise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
