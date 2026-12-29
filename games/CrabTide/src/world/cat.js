import * as THREE from 'three';
import { Builder, MAT } from '../geo.js';
import { clamp, damp } from '../config.js';

const ORANGE = '#f2a03d', CREAM = '#fff1d6', PINK = '#f28a9a', HAT = '#e8c66a';

// 站在转盘上摇绞盘的橘猫渔夫
export class Cat {
  constructor() {
    this.group = new THREE.Group();
    const b = new Builder();
    b.ball(0.27, ORANGE, 0, 0.38, 0, 1, 1.15, 0.92, 1);
    b.ball(0.2, CREAM, 0, 0.34, -0.1, 1, 1.1, 0.8, 1);
    b.ball(0.11, ORANGE, -0.12, 0.07, -0.04, 1.1, 0.7, 1.4, 0);
    b.ball(0.11, ORANGE, 0.12, 0.07, -0.04, 1.1, 0.7, 1.4, 0);
    b.torus(0.2, 0.055, '#3f8f8a', 0, 0.62, 0, Math.PI / 2, 0, 0, 6, 12);
    b.box(0.09, 0.26, 0.06, '#3f8f8a', 0.12, 0.5, 0.2, 0.5, 0, 0.2);
    b.ball(0.07, ORANGE, 0.1, 0.26, 0.24, 1, 1, 1, 0);
    b.ball(0.065, ORANGE, 0.16, 0.4, 0.33, 1, 1, 1, 0);
    b.ball(0.06, CREAM, 0.18, 0.54, 0.36, 1, 1, 1, 0);
    b.box(0.09, 0.3, 0.09, ORANGE, -0.25, 0.5, -0.16, -1.1, 0, 0);
    this.group.add(b.build(MAT.smooth));

    this.head = new THREE.Group();
    this.head.position.set(0, 0.8, -0.03);
    const hb = new Builder();
    hb.ball(0.245, ORANGE, 0, 0, 0, 1.05, 0.95, 1, 1);
    hb.ball(0.1, CREAM, 0, -0.06, -0.19, 1.25, 0.8, 0.8, 1);
    hb.ball(0.03, PINK, 0, -0.03, -0.275, 1, 1, 1, 0);
    hb.ball(0.036, '#2a2420', -0.095, 0.04, -0.215, 1, 1.2, 1, 1);
    hb.ball(0.036, '#2a2420', 0.095, 0.04, -0.215, 1, 1.2, 1, 1);
    hb.cone(0.085, 0.16, 4, ORANGE, -0.14, 0.22, 0, 0, 0.3, 0.25);
    hb.cone(0.085, 0.16, 4, ORANGE, 0.14, 0.22, 0, 0, -0.3, -0.25);
    hb.cyl(0.36, 0.36, 0.03, 14, HAT, 0, 0.19, 0);
    hb.cyl(0.15, 0.2, 0.15, 12, HAT, 0, 0.27, 0);
    hb.torus(0.2, 0.022, '#d9483b', 0, 0.215, 0, Math.PI / 2, 0, 0, 5, 14);
    this.head.add(hb.build(MAT.smooth));
    this.group.add(this.head);

    this.arm = new THREE.Group();
    this.arm.position.set(0.25, 0.6, -0.05);
    const ab = new Builder();
    ab.box(0.09, 0.3, 0.09, ORANGE, 0, -0.13, 0);
    ab.ball(0.06, CREAM, 0, -0.3, 0, 1, 1, 1, 0);
    this.arm.add(ab.build(MAT.smooth));
    this.arm.rotation.x = -1.1;
    this.group.add(this.arm);
  }

  // look: 目标在猫的局部坐标中的位置（或 null）
  update(dt, t, crank, look) {
    this.group.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    this.arm.rotation.x = -1.1 + Math.sin(t * 9) * 0.35 * crank;
    let yaw = 0, pitch = 0;
    if (look) {
      yaw = clamp(Math.atan2(-look.x, -look.z), -1.3, 1.3);
      pitch = clamp(Math.atan2(look.y - 0.8, Math.hypot(look.x, look.z)), -0.5, 0.5);
    }
    this.head.rotation.y = damp(this.head.rotation.y, yaw, 6, dt);
    this.head.rotation.x = damp(this.head.rotation.x, pitch, 6, dt);
  }
}
