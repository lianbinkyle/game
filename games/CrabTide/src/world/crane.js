import * as THREE from 'three';
import { DECK_Y, PIVOT, BOOM_Y, BOOM_TILT, R_MIN, PHI_MIN, PHI_MAX, CRANE, surfaceY, clamp, damp } from '../config.js';
import { Builder, MAT, tube } from '../geo.js';
import { Cat } from './cat.js';

const WOOD = '#b8834f', WOOD_D = '#8a5a34', WOOD_DD = '#6a4326', ROPE = '#efe2b8', METAL = '#c9ced6';
const BASE_Y = 0.32;
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const BAIT_COLORS = ['#f0d9a0', '#ff8a6a', '#f1ecff', '#c77dff'];

// 木吊机：转台 + 吊臂 + 小车 + 缆绳 + 吊钩。钩子是一个带阻尼的摆锤。
export class Crane {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.position.set(PIVOT.x, DECK_Y, PIVOT.z);
    scene.add(this.group);
    const fb = new Builder();
    fb.box(2.1, 0.14, 2.1, WOOD_D, 0, 0.07, 0);
    fb.cyl(0.98, 1.04, 0.18, 16, WOOD_DD, 0, 0.23, 0);
    this.group.add(fb.build(MAT.flat));

    this.rot = new THREE.Group();
    this.rot.position.y = BASE_Y;
    this.group.add(this.rot);
    const rb = new Builder();
    rb.cyl(0.9, 0.94, 0.14, 16, WOOD, 0, 0.07, 0);
    rb.cyl(0.14, 0.19, BOOM_Y + 0.55, 8, WOOD_D, 0, (BOOM_Y + 0.55) / 2, 0);
    rb.cyl(0.21, 0.21, 0.08, 8, WOOD_DD, 0, BOOM_Y + 0.55, 0);
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tube(rb, [sx * 0.72, 0.14, sz * 0.72], [sx * 0.1, 1.35, sz * 0.1], 0.055, WOOD_DD);
    rb.box(0.08, 0.62, 0.5, WOOD_DD, -0.3, 0.45, 0.3);
    rb.box(0.08, 0.62, 0.5, WOOD_DD, 0.3, 0.45, 0.3);
    tube(rb, [0, 0.75, 0.2], [0, BOOM_Y + 0.5, 0.05], 0.02, ROPE, 4);
    rb.prism([0, 0], [0.5, 0.13], [0, 0.28], 0.02, '#e2483a', new THREE.Matrix4().makeTranslation(0, BOOM_Y + 0.6, 0));
    this.rot.add(rb.build(MAT.flat));

    this.drum = new THREE.Group();
    this.drum.position.set(0, 0.62, 0.32);
    const db = new Builder();
    db.cyl(0.14, 0.14, 0.52, 10, '#c9a36a', 0, 0, 0, 0, 0, Math.PI / 2);
    db.cyl(0.2, 0.2, 0.04, 10, WOOD_DD, -0.27, 0, 0, 0, 0, Math.PI / 2);
    db.cyl(0.2, 0.2, 0.04, 10, WOOD_DD, 0.27, 0, 0, 0, 0, Math.PI / 2);
    db.box(0.05, 0.3, 0.05, METAL, 0.33, 0.12, 0);
    db.cyl(0.035, 0.035, 0.2, 6, WOOD_DD, 0.43, 0.26, 0, 0, 0, Math.PI / 2);
    this.drum.add(db.build(MAT.flat));
    this.rot.add(this.drum);

    this.cat = new Cat();
    this.cat.group.position.set(0, 0.14, 0.7);
    this.rot.add(this.cat.group);

    this.boomG = new THREE.Group();
    this.boomG.position.y = BOOM_Y;
    this.boomG.rotation.x = BOOM_TILT;
    this.rot.add(this.boomG);
    this.boom = null;
    this.stays = null;
    this.setBoom(7.5);

    this.trolley = new THREE.Group();
    this.boomG.add(this.trolley);
    const tb = new Builder();
    tb.box(0.58, 0.1, 0.44, '#5a6a78', 0, -0.12, 0);
    for (const sx of [-0.27, 0.27]) for (const sz of [-0.14, 0.14]) tb.cyl(0.07, 0.07, 0.06, 8, '#3a4650', sx, -0.03, sz, 0, 0, Math.PI / 2);
    tb.cyl(0.05, 0.05, 0.12, 6, METAL, 0, -0.2, 0);
    tb.cone(0.11, 0.09, 6, '#3a4650', 0, -0.26, 0.14);
    this.trolley.add(tb.build(MAT.flat));
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffb84a', emissiveIntensity: 0.3 });
    const lampMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.15, 8), this.lampMat);
    lampMesh.position.set(0, -0.37, 0.14);
    this.trolley.add(lampMesh);
    this.lamp = new THREE.PointLight(0xffc27a, 0, 14, 1.4);
    this.lamp.position.set(0, -0.6, 0);
    this.trolley.add(this.lamp);
    this.lampLevel = 0;

    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 5), new THREE.MeshStandardMaterial({ color: ROPE, roughness: 1 }));
    this.rope.castShadow = true;
    scene.add(this.rope);

    this.hookG = new THREE.Group();
    scene.add(this.hookG);
    const hb = new Builder();
    hb.cyl(0.04, 0.04, 0.2, 6, METAL, 0, -0.04, 0);
    hb.ball(0.06, METAL, 0, 0.06, 0, 1, 1, 1, 0);
    hb.torus(0.16, 0.045, METAL, 0, -0.28, 0, 0, 0, Math.PI / 2, 6, 10, Math.PI * 1.4);
    this.hookG.add(hb.build(MAT.metal));
    this.hookG.scale.setScalar(1.6);
    this.baitMat = new THREE.MeshStandardMaterial({ color: BAIT_COLORS[0], roughness: 0.7, emissive: '#000000' });
    this.bait = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1), this.baitMat);
    this.bait.position.set(0.02, -0.44, 0);
    this.hookG.add(this.bait);

    const fl = new Builder();
    fl.ball(0.1, '#e2483a', 0, 0.04, 0, 1, 1, 1, 1);
    fl.ball(0.1, '#f7f3ea', 0, -0.05, 0, 1, 0.8, 1, 1);
    this.float = fl.build(MAT.smooth, false, false);
    this.float.visible = false;
    scene.add(this.float);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, fog: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.39, 28), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.14, 16), ringMat.clone());
    this.aim.material.opacity = 0.4;
    this.aim.rotation.x = -Math.PI / 2;
    this.aim.renderOrder = 2;
    scene.add(this.ring, this.aim);

    this.phi = 0.4;
    this.phiV = 0;
    this.r = 4;
    this.rV = 0;
    this.L = 1.4;
    this.LV = 0;
    this.anchor = { x: 0, y: 0, z: 0 };
    this.hook = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
    this.inWater = false;
    this.grounded = false;
    this.floorFn = null;
    this.splashV = 0;
    this.onSplash = null;
    this.crank = 0;
    this._anchor();
    const a = this.anchor;
    Object.assign(this.hook, { x: a.x, y: a.y - this.L, z: a.z });
  }

  setBoom(len) {
    if (this.boom) {
      this.boomG.remove(this.boom);
      this.boom.geometry.dispose();
      this.rot.remove(this.stays);
      this.stays.geometry.dispose();
    }
    this.boomLen = len;
    const b = new Builder();
    const back = 1.4, L = len, total = L + back;
    for (const sx of [-0.21, 0.21]) b.box(0.1, 0.14, total, WOOD, sx, 0, (back - L) / 2);
    const n = Math.round(total / 0.9);
    for (let i = 0; i <= n; i++) b.box(0.52, 0.07, 0.09, WOOD_D, 0, 0, back - (i / n) * total);
    for (let i = 0; i < n; i++) {
      const seg = total / n;
      b.box(0.05, 0.05, Math.hypot(0.42, seg), WOOD_DD, 0, 0, back - ((i + 0.5) / n) * total, 0, (i % 2 ? 1 : -1) * Math.atan2(0.42, seg), 0);
    }
    b.ball(0.13, '#e2483a', 0, 0.16, -L, 1, 1, 1, 1);
    b.ball(0.09, '#f7f3ea', 0, 0.16, -L + 0.2, 1, 1, 1, 1);
    b.torus(0.12, 0.04, METAL, 0, -0.1, -L + 0.06, 0, Math.PI / 2, 0, 5, 12);
    b.box(0.62, 0.46, 0.5, '#8a7a6a', 0, -0.3, back - 0.1);
    b.ball(0.2, '#9a958c', -0.12, -0.02, back - 0.1, 1.2, 0.8, 1, 0);
    b.ball(0.17, '#8a857c', 0.14, -0.04, back - 0.05, 1, 0.8, 1, 0);
    this.boom = b.build(MAT.flat);
    this.boomG.add(this.boom);
    const sb = new Builder();
    const top = [0, BOOM_Y + 0.55, 0];
    tube(sb, top, [0, BOOM_Y + L * Math.sin(BOOM_TILT), -L * Math.cos(BOOM_TILT)], 0.022, ROPE, 4);
    tube(sb, top, [0, BOOM_Y - back * Math.sin(BOOM_TILT), back * Math.cos(BOOM_TILT)], 0.022, ROPE, 4);
    this.stays = sb.build(MAT.flat, false, false);
    this.rot.add(this.stays);
    if (this.r > len) this.r = len;
  }

  setBait(level) {
    this.baitMat.color.set(BAIT_COLORS[level]);
    this.baitMat.emissive.set(level === 3 ? '#7a3fd0' : '#000000');
    this.baitMat.emissiveIntensity = level === 3 ? 0.8 : 0;
  }

  _anchor() {
    const a = this.anchor;
    a.x = PIVOT.x + this.r * Math.sin(this.phi);
    a.z = PIVOT.z - this.r * Math.cos(this.phi);
    a.y = DECK_Y + BASE_Y + BOOM_Y + this.r * Math.sin(BOOM_TILT) - 0.22;
  }

  // ctl: { swing, trolley, lower, raise, ropeSpeed? }；env: { waterY, winchMul, swingMul }
  update(dt, ctl, env) {
    this.phiV = damp(this.phiV, ctl.swing * CRANE.swing * (env.swingMul || 1), 7, dt);
    this.phi += this.phiV * dt;
    if (this.phi < PHI_MIN) {
      this.phi = PHI_MIN;
      this.phiV = Math.max(0, this.phiV);
    } else if (this.phi > PHI_MAX) {
      this.phi = PHI_MAX;
      this.phiV = Math.min(0, this.phiV);
    }
    this.rV = damp(this.rV, ctl.trolley * CRANE.trolley, 8, dt);
    this.r = clamp(this.r + this.rV * dt, R_MIN, this.boomLen);
    let target = 0;
    if (ctl.ropeSpeed != null) target = ctl.ropeSpeed;
    else if (ctl.lower && !ctl.raise) target = CRANE.lower;
    else if (ctl.raise && !ctl.lower) target = -CRANE.raise * (env.winchMul || 1);
    else if (this.grounded) {
      // 钩子搁在甲板、沙滩或海底时，自动把松掉的缆绳收紧，吊臂一动钩子就跟着走
      const k = this.hook, a = this.anchor;
      if (this.L > Math.hypot(k.x - a.x, k.y - a.y, k.z - a.z) + 0.08) target = -3;
    }
    this.LV = damp(this.LV, target, target === 0 ? 16 : 9, dt);
    this.L = clamp(this.L + this.LV * dt, CRANE.lMin, CRANE.lMax);
    if (this.L <= CRANE.lMin || this.L >= CRANE.lMax) this.LV = 0;
    this._anchor();
    const n = Math.max(1, Math.ceil(dt / (1 / 90)));
    const wasIn = this.inWater;
    for (let i = 0; i < n; i++) this._step(dt / n, env.waterY);
    if (!wasIn && this.inWater && Math.abs(this.splashV) > 1.2 && this.onSplash) this.onSplash(Math.abs(this.splashV));
    this.crank = damp(this.crank, clamp(-this.LV / 3, -1, 1), 10, dt);
    this.drum.rotation.x += this.crank * dt * 9;
    this._sync(dt, env);
  }

  _step(h, waterY) {
    const k = this.hook, a = this.anchor;
    if (k.y < waterY) {
      if (!this.inWater) this.splashV = k.vy;
      this.inWater = true;
    } else this.inWater = false;
    k.vy -= (this.inWater ? 7 : 26) * h;
    const dh = Math.exp(-(this.inWater ? 3.2 : 0.7) * h), dv = Math.exp(-(this.inWater ? 0.8 : 0.35) * h);
    k.vx *= dh;
    k.vz *= dh;
    k.vy *= dv;
    k.x += k.vx * h;
    k.y += k.vy * h;
    k.z += k.vz * h;
    const dx = k.x - a.x, dy = k.y - a.y, dz = k.z - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > this.L) {
      const s = this.L / d;
      k.x = a.x + dx * s;
      k.y = a.y + dy * s;
      k.z = a.z + dz * s;
      const nx = dx / d, ny = dy / d, nz = dz / d;
      const vn = k.vx * nx + k.vy * ny + k.vz * nz;
      if (vn > 0) {
        k.vx -= nx * vn;
        k.vy -= ny * vn;
        k.vz -= nz * vn;
      }
    }
    const fy = (this.floorFn ? Math.max(surfaceY(k.x, k.z), this.floorFn(k.x, k.z)) : surfaceY(k.x, k.z)) + CRANE.hookR;
    if (k.y < fy) {
      k.y = fy;
      if (k.vy < 0) k.vy = 0;
      // 屋顶、沙滩这类斜面：钩子会往下滑，不会卡住
      const sx = surfaceY(k.x + 0.15, k.z) - surfaceY(k.x - 0.15, k.z), sz = surfaceY(k.x, k.z + 0.15) - surfaceY(k.x, k.z - 0.15);
      if (sx * sx + sz * sz > 0.02) {
        k.vx -= sx * 16 * h;
        k.vz -= sz * 16 * h;
      }
      const f = Math.exp(-3 * h);
      k.vx *= f;
      k.vz *= f;
      this.grounded = true;
    } else this.grounded = false;
  }

  _sync(dt, env) {
    this.rot.rotation.y = -this.phi;
    this.trolley.position.z = -this.r;
    const a = this.anchor, k = this.hook;
    const dx = k.x - a.x, dy = k.y - a.y, dz = k.z - a.z;
    const len = Math.hypot(dx, dy, dz) || 0.001;
    this.rope.position.set((a.x + k.x) / 2, (a.y + k.y) / 2, (a.z + k.z) / 2);
    this.rope.scale.set(1, len, 1);
    _q.setFromUnitVectors(_up, _v.set(-dx / len, -dy / len, -dz / len));
    this.rope.quaternion.copy(_q);
    this.hookG.position.set(k.x, k.y, k.z);
    this.hookG.quaternion.copy(_q);
    if (k.y < env.waterY - 0.08 && a.y > env.waterY) {
      const t = (a.y - env.waterY) / (a.y - k.y);
      this.float.position.set(a.x + dx * t, env.waterY + 0.03, a.z + dz * t);
      this.float.visible = true;
    } else this.float.visible = false;
    const sy = Math.max(surfaceY(k.x, k.z), env.waterY) + 0.05;
    this.ring.position.set(k.x, sy, k.z);
    this.ring.visible = k.y - sy > 0.45;
    this.aim.position.set(a.x, Math.max(surfaceY(a.x, a.z), env.waterY) + 0.05, a.z);
    this.aim.visible = this.ring.visible;
    this.cat.update(dt, env.t || 0, this.crank, env.look || null);
  }

  setLamp(level, night) {
    this.lampLevel = level;
    this.lamp.intensity = (level ? [10, 22, 38][level - 1] : 4) * night;
    this.lamp.distance = level ? [9, 12, 16][level - 1] : 6;
    this.lampMat.emissiveIntensity = 0.3 + night * (level ? 2.4 : 1.2);
  }
}
