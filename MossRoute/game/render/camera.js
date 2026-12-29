// MossRoute — 跟随式相机
// 弹簧臂跟随 + 速度感 FOV + 路面颠簸传导 + 轻微镜头震动 + 景深对焦距离

import { v3, m4, clamp, damp, lerp } from '../../engine/core/math.js';

export class FollowCamera {
  constructor(opts = {}) {
    this.distance = opts.distance ?? 7.2;
    this.height = opts.height ?? 3.1;
    this.lookHeight = opts.lookHeight ?? 1.15;
    this.baseFov = opts.fov ?? 58 * Math.PI / 180;
    this.fovSpeedGain = opts.fovSpeedGain ?? 9 * Math.PI / 180;
    this.pos = v3.create(0, 5, -10);
    this.target = v3.create(0, 1, 0);
    this.shake = 0;
    this.shakeSeed = Math.random() * 1000;
    this.mode = 'follow';        // follow | top | hood
    this.fixedPose = null;       // 参考相机（与 Blender Cycles 同机位对比时使用）
    this._tmp = v3.create();
    this._desired = v3.create();
    this._look = v3.create();
  }

  /**
   * 锁定到一台固定相机。
   *
   * pose 形如 { position:[x,y,z], target:[x,y,z], fov:<弧度> }，坐标已经是引擎的 Y-up。
   * 用于让实时渲染与 Blender Cycles 参考图在同一机位下对比。
   */
  setFixedPose(pose) {
    if (!pose) { this.fixedPose = null; return null; }
    this.fixedPose = {
      position: v3.set(v3.create(), pose.position[0], pose.position[1], pose.position[2]),
      target: v3.set(v3.create(), pose.target[0], pose.target[1], pose.target[2]),
      fov: pose.fov ?? this.baseFov,
    };
    v3.copy(this.pos, this.fixedPose.position);
    v3.copy(this.target, this.fixedPose.target);
    this.fov = this.fixedPose.fov;
    return this.fixedPose;
  }
  /** 每帧更新；vehicle 提供位置/朝向/速度/悬挂状态 */
  update(dt, vehicle, terrain) {
    // 固定参考相机：直接使用给定机位，不做跟随与震动
    if (this.fixedPose) {
      v3.copy(this.pos, this.fixedPose.position);
      v3.copy(this.target, this.fixedPose.target);
      this.fov = this.fixedPose.fov;
      this.shake = 0;
      return;
    }
    const yaw = vehicle.yaw;
    const speed = Math.abs(vehicle.speed);

    // 相机后摆点（跟随朝向，但加入一点侧滑滞后，行驶更有味道）
    const slipLag = clamp(-vehicle.lateralSpeed * 0.08, -0.5, 0.5);
    const yawFollow = yaw + slipLag;
    const dist = this.distance + Math.min(speed * 0.14, 1.3);
    const height = this.height + Math.min(speed * 0.045, 0.5);

    const fx = Math.sin(yawFollow), fz = Math.cos(yawFollow);
    this._desired[0] = vehicle.position[0] - fx * dist;
    this._desired[2] = vehicle.position[2] - fz * dist;

    // 相机不穿地
    const groundY = terrain ? terrain.heightAt(this._desired[0], this._desired[2]) : 0;
    this._desired[1] = Math.max(vehicle.position[1] + height, groundY + 1.1);

    // 弹簧跟随（横向快、纵向慢，避免抖动）
    this.pos[0] = damp(this.pos[0], this._desired[0], 6.5, dt);
    this.pos[1] = damp(this.pos[1], this._desired[1], 7.5, dt);
    this.pos[2] = damp(this.pos[2], this._desired[2], 6.5, dt);

    // 注视点：车前方一点，偏向目标方向
    const lookAhead = Math.min(speed * 0.22, 3.0);
    this._look[0] = vehicle.position[0] + fx * lookAhead;
    this._look[1] = vehicle.position[1] + this.lookHeight;
    this._look[2] = vehicle.position[2] + fz * lookAhead;
    this.target[0] = damp(this.target[0], this._look[0], 9, dt);
    this.target[1] = damp(this.target[1], this._look[1], 9, dt);
    this.target[2] = damp(this.target[2], this._look[2], 9, dt);

    // 震动：路面颠簸 + 高速 + 打滑
    const rumble = vehicle.slipAmount * 0.6 + Math.min(speed / 12, 1) * 0.18 + vehicle.bounce * 0.8;
    this.shake = damp(this.shake, rumble, 8, dt);

    this.fov = this.baseFov + Math.min(speed * 0.012, this.fovSpeedGain);
  }

  /** 生成带震动的最终相机参数 */
  applyTo(camera, time) {
    if (this.fixedPose) {
      camera.position.set(this.fixedPose.position);
      camera.target.set(this.fixedPose.target);
      camera.fov = this.fixedPose.fov;
      // 固定机位对焦到目标点，景深范围放宽以便看清整个微缩场景
      const dx = camera.position[0] - camera.target[0];
      const dy = camera.position[1] - camera.target[1];
      const dz = camera.position[2] - camera.target[2];
      camera.focusDistance = Math.hypot(dx, dy, dz);
      camera.focusRange = 120.0;
      camera.aperture = 0.06;
      return camera;
    }
    const s = this.shake;
    const t = time * 26 + this.shakeSeed;
    const ox = Math.sin(t * 1.7) * s * 0.055;
    const oy = Math.sin(t * 2.3 + 1.1) * s * 0.045;
    const oz = Math.sin(t * 1.3 + 2.2) * s * 0.035;

    camera.position[0] = this.pos[0] + ox;
    camera.position[1] = this.pos[1] + oy;
    camera.position[2] = this.pos[2] + oz;
    camera.target[0] = this.target[0];
    camera.target[1] = this.target[1] + oy * 0.5;
    camera.target[2] = this.target[2];
    camera.fov = this.fov;

    // 对焦到车辆前方的地面（景深）
    const dx = camera.position[0] - this.target[0];
    const dy = camera.position[1] - this.target[1];
    const dz = camera.position[2] - this.target[2];
    camera.focusDistance = Math.hypot(dx, dy, dz);
    camera.focusRange = 17.0;
    camera.aperture = 0.30;
    return camera;
  }

  toggleMode() {
    this.mode = this.mode === 'follow' ? 'hood' : 'follow';
    if (this.mode === 'hood') {
      this.distance = 0.2;
      this.height = 1.25;
      this.lookHeight = 1.0;
    } else {
      this.distance = 7.2;
      this.height = 3.1;
      this.lookHeight = 1.15;
    }
    return this.mode;
  }
}
