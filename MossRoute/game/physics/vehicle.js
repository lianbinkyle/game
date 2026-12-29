// MossRoute — 车辆物理
// 街机化但保留真实感：转向、悬挂、轮胎抓地、货物重量、坡度影响、分地面手感。
// 引擎空间：Y 轴向上，+Z 为车头方向。

import { clamp, lerp, damp, makeRng } from '../../engine/core/math.js';
import { SURFACE_PROPS, SURFACE } from './terrain.js';

const G = 9.81;

export const DEFAULT_VEHICLE = {
  baseMass: 760,          // kg（空车）
  maxCargo: 420,          // kg（最大载重）
  wheelbase: 2.62,        // m
  trackWidth: 1.68,       // m
  wheelRadius: 0.34,      // m
  rideHeight: 0.42,       // m（底盘离地）
  suspensionRest: 0.30,   // m
  suspensionStiff: 34000, // N/m
  suspensionDamp: 3600,   // N·s/m
  enginePower: 19000,     // W
  maxForce: 3400,         // N
  maxSpeed: 13.5,         // m/s
  reverseSpeed: 5.0,      // m/s
  brakeForce: 7200,       // N
  maxSteerLow: 0.56,      // rad（约 32°）
  maxSteerHigh: 0.20,     // rad
  dragCoef: 8.2,          // 空气阻力系数（含风阻与微缩感阻尼）
  rollResistBase: 0.02,
  yawResponse: 7.5,       // 转向响应速度
  gravity: G,
};

export class Vehicle {
  constructor(config = {}) {
    this.cfg = Object.assign({}, DEFAULT_VEHICLE, config);
    this.position = [0, 0, 0];
    this.velocity = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.yawRate = 0;
    this.bounceVel = 0;
    this.bounce = 0;
    this.speed = 0;          // 纵向速度（m/s，负为倒车）
    this.lateralSpeed = 0;
    this.cargoMass = 0;
    this.wheelSpin = 0;       // 累计转角（视觉用）
    this.steerAngle = 0;
    this.slipAmount = 0;      // 0~1 打滑程度（音效/粒子用）
    this.airborne = false;
    this.lastSurface = SURFACE.SOIL;
    this.odometer = 0;
    this.rng = makeRng(20261228);

    // 四个车轮（局部坐标：x 左右，y 高度，z 前后；+Z 为车头）
    const halfTrack = this.cfg.trackWidth / 2;
    const halfBase = this.cfg.wheelbase / 2;
    this.wheels = [
      { name: 'FL', local: [-halfTrack, 0, halfBase], steer: true, drive: false, load: 0, contact: true, compression: 0, surface: SURFACE.SOIL, slip: 0, spin: 0 },
      { name: 'FR', local: [halfTrack, 0, halfBase], steer: true, drive: false, load: 0, contact: true, compression: 0, surface: SURFACE.SOIL, slip: 0, spin: 0 },
      { name: 'RL', local: [-halfTrack, 0, -halfBase], steer: false, drive: true, load: 0, contact: true, compression: 0, surface: SURFACE.SOIL, slip: 0, spin: 0 },
      { name: 'RR', local: [halfTrack, 0, -halfBase], steer: false, drive: true, load: 0, contact: true, compression: 0, surface: SURFACE.SOIL, slip: 0, spin: 0 },
    ];
  }

  reset(x, y, z, yaw = 0) {
    this.position = [x, y, z];
    this.velocity = [0, 0, 0];
    this.yaw = yaw;
    this.pitch = 0; this.roll = 0;
    this.pitchVel = 0; this.rollVel = 0; this.yawRate = 0;
    this.speed = 0; this.lateralSpeed = 0;
    this.bounce = 0; this.bounceVel = 0;
  }

  setCargo(kg) {
    this.cargoMass = clamp(kg, 0, this.cfg.maxCargo);
  }

  get mass() { return this.cfg.baseMass + this.cargoMass; }

  /** 当前总牵引力上限（受货物重量影响：越重越难加速） */
  get powerScale() {
    return this.cfg.baseMass / this.mass;         // 0.64 ~ 1.0
  }

  forward(out = [0, 0, 1]) {
    out[0] = Math.sin(this.yaw); out[1] = 0; out[2] = Math.cos(this.yaw);
    return out;
  }

  right(out = [0, 0, 0]) {
    out[0] = Math.cos(this.yaw); out[1] = 0; out[2] = -Math.sin(this.yaw);
    return out;
  }

  /**
   * @param dt 秒
   * @param input {throttle:-1..1, brake:0..1, steer:-1..1, handbrake:bool}
   * @param terrain TerrainField
   * @param obstacles [{x,z,r}] 圆形碰撞体（岩石、树）
   */
  update(dt, input, terrain, obstacles) {
    const cfg = this.cfg;
    const steps = Math.max(1, Math.min(4, Math.ceil(dt / 0.012)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this._step(h, input, terrain, obstacles);

    // 里程与轮子自转
    this.odometer += Math.abs(this.speed) * dt;
    this.wheelSpin += (this.speed / cfg.wheelRadius) * dt;
  }

  _step(dt, input, terrain, obstacles) {
    const cfg = this.cfg;
    const throttle = clamp(input.throttle || 0, -1, 1);
    const brake = clamp(input.brake || 0, 0, 1);
    const steerInput = clamp(input.steer || 0, -1, 1);
    const handbrake = !!input.handbrake;

    const fwd = this.forward();
    const right = this.right();

    // ---------- 车轮接地采样 ----------
    let groundSum = 0;
    let frontH = 0, rearH = 0, leftH = 0, rightH = 0;
    for (const w of this.wheels) {
      const wx = this.position[0] + right[0] * w.local[0] + fwd[0] * w.local[2];
      const wz = this.position[2] + right[2] * w.local[0] + fwd[2] * w.local[2];
      const gh = terrain.heightAt(wx, wz);
      const surf = terrain.surfaceAt(wx, wz);
      w.surface = surf;
      w.contact = true;
      w.worldX = wx; w.worldZ = wz; w.groundY = gh;
      groundSum += gh;
      if (w.local[2] > 0) frontH += gh * 0.5; else rearH += gh * 0.5;
      if (w.local[0] < 0) leftH += gh * 0.5; else rightH += gh * 0.5;
    }
    const groundAvg = groundSum / this.wheels.length;
    this.lastSurface = this.wheels[2].surface;

    // 悬挂：目标姿态 = 地形姿态，弹簧跟随
    const targetPitch = Math.atan2(rearH - frontH, cfg.wheelbase);
    const targetRoll = Math.atan2(leftH - rightH, cfg.trackWidth);
    const springK = 62, springD = 13;
    this.pitchVel += (targetPitch - this.pitch) * springK * dt - this.pitchVel * springD * dt;
    this.rollVel += (targetRoll - this.roll) * springK * dt - this.rollVel * springD * dt;
    this.pitch += this.pitchVel * dt;
    this.roll += this.rollVel * dt;

    // 加减速造成的车身姿态（刹车点头、转向侧倾）
    const prevAccel = this._lastAccel || 0;
    const targetPitch2 = this.pitch - clamp(prevAccel * 0.012, -0.09, 0.09);
    const targetRoll2 = this.roll + clamp(this.yawRate * this.speed * 0.016, -0.14, 0.14);
    this.pitch = damp(this.pitch, targetPitch2, 9, dt);
    this.roll = damp(this.roll, targetRoll2, 9, dt);

    // 车身高度（地形跟随 + 颠簸）
    const surfProps = SURFACE_PROPS[this.lastSurface] || SURFACE_PROPS[1];
    const roughness = surfProps.rough * (0.4 + Math.abs(this.speed) * 0.12);
    const bump = (this.rng() - 0.5) * roughness * Math.min(Math.abs(this.speed), 8) * 0.02;
    this.bounceVel += (-this.bounce * 90 - this.bounceVel * 11) * dt;
    this.bounce += this.bounceVel * dt;
    const rideY = groundAvg + cfg.rideHeight + this.bounce + bump;
    this.position[1] = damp(this.position[1], rideY, 16, dt);

    // ---------- 速度分解 ----------
    const vF = this.velocity[0] * fwd[0] + this.velocity[2] * fwd[2];
    const vR = this.velocity[0] * right[0] + this.velocity[2] * right[2];
    this.speed = vF;
    this.lateralSpeed = vR;

    const load = this.mass * G;
    const grip = surfProps.grip * (this.lastSurface === SURFACE.WATER ? 0.7 : 1);
    const tractionLimit = grip * load * 1.25;

    // ---------- 纵向力 ----------
    let force = 0;
    const absSpeed = Math.abs(vF);
    if (throttle > 0.01) {
      const powerForce = cfg.enginePower * this.powerScale / Math.max(absSpeed, 3.0);
      force += Math.min(cfg.maxForce * this.powerScale, powerForce) * throttle;
    } else if (throttle < -0.01 && vF > 0.4) {
      // 反向输入且仍在前进 → 当作刹车
      force -= Math.min(cfg.brakeForce * this.powerScale, tractionLimit) * -throttle;
    } else if (throttle < -0.01) {
      const powerForce = cfg.enginePower * 0.45 * this.powerScale / Math.max(absSpeed, 3.0);
      force -= Math.min(cfg.maxForce * 0.5 * this.powerScale, powerForce) * -throttle;
    }
    if (brake > 0.01 && absSpeed > 0.05) {
      force -= Math.sign(vF) * Math.min(cfg.brakeForce * this.powerScale * brake, tractionLimit);
    }
    if (handbrake) {
      force -= Math.sign(vF) * Math.min(cfg.brakeForce * 0.8, tractionLimit);
    }
    // 限速
    if (vF > cfg.maxSpeed) force -= (vF - cfg.maxSpeed) * 900;
    if (vF < -cfg.reverseSpeed) force -= (vF + cfg.reverseSpeed) * 900;

    // 滚动阻力与空气阻力
    force -= Math.sign(vF) * surfProps.roll * load;
    force -= cfg.dragCoef * vF * Math.abs(vF) * 0.08;

    // ---------- 坡度影响 ----------
    // 重力沿坡面的切向分量：a = g · n.y · (n·forward)
    // 上坡时 n·forward < 0 → 分量为负 → 掉速；下坡反之。
    // 0.85 是街机化系数：坡度仍然重要，但不至于让小车在缓坡上完全推不动。
    const n = terrain.normalAt(this.position[0], this.position[2]);
    const slopeAccel = cfg.gravity * n[1] * (n[0] * fwd[0] + n[2] * fwd[2]) * 0.85;
    force += slopeAccel * this.mass;

    // 牵引极限：超出则打滑（驱动力被截断，速度损失 + 打滑量）
    const demanded = Math.abs(force);
    if (demanded > tractionLimit) {
      this.slipAmount = damp(this.slipAmount, clamp((demanded - tractionLimit) / tractionLimit, 0, 1), 8, dt);
      force = Math.sign(force) * tractionLimit;
    } else {
      this.slipAmount = damp(this.slipAmount, 0, 6, dt);
    }

    // ---------- 横向抓地 ----------
    const rearGrip = handbrake ? grip * 0.35 : grip;
    const latLimit = (grip * 0.95 + rearGrip * 0.05) * load * 0.9;
    let latForce = -vR * this.mass * 7.5;
    if (Math.abs(latForce) > latLimit) {
      latForce = Math.sign(latForce) * latLimit;
      this.slipAmount = Math.max(this.slipAmount, 0.35);
    }
    const latAccel = latForce / this.mass;

    // ---------- 转向 ----------
    const speedFactor = clamp(Math.abs(vF) / cfg.maxSpeed, 0, 1);
    const maxSteer = lerp(cfg.maxSteerLow, cfg.maxSteerHigh, Math.pow(speedFactor, 0.7));
    const targetSteer = steerInput * maxSteer;
    this.steerAngle = damp(this.steerAngle, targetSteer, 12, dt);

    const gripFactor = clamp(1 - this.slipAmount * 0.55, 0.25, 1);
    const targetYawRate = (vF * Math.tan(this.steerAngle) / cfg.wheelbase) * gripFactor;
    // 速度越高转向越沉
    const yawLerp = 1 - Math.exp(-cfg.yawResponse * (1 - 0.45 * speedFactor) * dt);
    this.yawRate += (targetYawRate - this.yawRate) * yawLerp;
    this.yaw += this.yawRate * dt;

    // ---------- 积分 ----------
    const accelLong = force / this.mass;
    this._lastAccel = accelLong;
    const newF = vF + accelLong * dt;
    const newR = vR + latAccel * dt;

    this.velocity[0] = fwd[0] * newF + right[0] * newR;
    this.velocity[1] = 0;
    this.velocity[2] = fwd[2] * newF + right[2] * newR;

    this.position[0] += this.velocity[0] * dt;
    this.position[2] += this.velocity[2] * dt;

    // ---------- 障碍物碰撞 ----------
    if (obstacles && obstacles.length) {
      for (const o of obstacles) {
        const dx = this.position[0] - o.x;
        const dz = this.position[2] - o.z;
        const dist = Math.hypot(dx, dz);
        const minDist = o.r + 0.95;
        if (dist < minDist && dist > 1e-4) {
          const push = (minDist - dist);
          const nx = dx / dist, nz = dz / dist;
          this.position[0] += nx * push;
          this.position[2] += nz * push;
          // 撞墙损失速度并轻微反弹
          const vn = this.velocity[0] * nx + this.velocity[2] * nz;
          if (vn < 0) {
            this.velocity[0] -= nx * vn * 1.4;
            this.velocity[2] -= nz * vn * 1.4;
            this.slipAmount = Math.max(this.slipAmount, 0.5);
          }
        }
      }
    }

    // 轮胎打滑量与自转
    for (const w of this.wheels) {
      const s = SURFACE_PROPS[w.surface] || SURFACE_PROPS[1];
      w.slip = this.slipAmount * (s.grip < 0.8 ? 1.2 : 0.8);
      w.spin = this.wheelSpin;
      w.load = load * 0.25;
      w.compression = clamp(this.cfg.rideHeight - (this.position[1] - w.groundY), -0.2, 0.4);
    }
  }

  /** 当前速度（km/h），HUD 用 */
  get speedKmh() { return Math.abs(this.speed) * 3.6; }
}
