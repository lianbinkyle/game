import * as THREE from 'three';
import { TAU } from '../config.js';
import { Builder, MAT, jitter, loft, xform } from '../geo.js';
import { rnd, glowTex } from '../util.js';
import { waveAt } from './water.js';

// 远景：岛屿、灯塔、帆船、海鸥
export class Scenery {
  constructor(scene) {
    const b = new Builder();
    const ISL = [[-46, -58, 14, 6], [-20, -88, 20, 9], [24, -96, 24, 11], [62, -70, 16, 7], [-80, -28, 13, 5], [78, -22, 12, 5], [-60, 30, 10, 4]];
    for (const [x, z, r, h] of ISL) {
      b.cyl(r * 1.02, r * 1.25, 1.0, 14, '#e8d6a4', x, 0.0, z);
      b.cone(r, h, 9, jitter('#6fae5a', 0.05), x, 0.5 + h / 2, z);
      b.cone(r * 0.62, h * 0.72, 7, jitter('#7dbb62', 0.05), x + r * 0.45, 0.5 + h * 0.36, z + r * 0.2);
      for (let i = 0; i < 9; i++) {
        const a = rnd(TAU), rr = rnd(r * 0.85);
        const tx = x + Math.cos(a) * rr, tz = z + Math.sin(a) * rr;
        const ty = 0.5 + h * (1 - rr / r);
        b.cone(0.95, 2.8, 6, jitter('#2f7a4a', 0.08), tx, ty + 1.6, tz);
        b.cyl(0.16, 0.16, 0.7, 5, '#6a4a2c', tx, ty + 0.2, tz);
      }
      for (let i = 0; i < 4; i++) {
        const a = rnd(TAU);
        b.add(new THREE.IcosahedronGeometry(rnd(0.8, 1.6), 0), jitter('#9a8f80', 0.06), xform(x + Math.cos(a) * r * 1.15, 0.1, z + Math.sin(a) * r * 1.15, rnd(TAU), rnd(TAU), 0, 1, 0.7, 1));
      }
    }

    // 灯塔
    const lx = 40, lz = -52;
    b.add(new THREE.IcosahedronGeometry(4.2, 0), '#8a8176', xform(lx, 0.3, lz, 0.3, 0.6, 0, 1.25, 0.55, 1.1));
    b.cyl(1.5, 1.3, 3, 10, '#f7f3ea', lx, 3.6, lz);
    b.cyl(1.3, 1.1, 3, 10, '#d9483b', lx, 6.6, lz);
    b.cyl(1.1, 0.92, 3, 10, '#f7f3ea', lx, 9.6, lz);
    b.cyl(0.92, 0.82, 2.2, 10, '#d9483b', lx, 12.2, lz);
    b.cyl(1.35, 1.35, 0.25, 10, '#3a4650', lx, 13.4, lz);
    b.cone(1.05, 1.0, 10, '#d9483b', lx, 15.2, lz);
    b.box(0.7, 1.2, 0.2, '#5a3d28', lx, 2.9, lz + 1.42);
    scene.add(b.build(MAT.flat, false, false));

    this.lampMat = new THREE.MeshStandardMaterial({ color: '#fff2b8', emissive: '#ffd45a', emissiveIntensity: 0.2, roughness: 0.4 });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.15, 10), this.lampMat);
    lamp.position.set(lx, 14.1, lz);
    scene.add(lamp);
    this.lampGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    );
    this.lampGlow.position.set(lx, 14.1, lz);
    this.lampGlow.scale.set(16, 16, 1);
    scene.add(this.lampGlow);
    this.beam = new THREE.Group();
    this.beam.position.set(lx, 14.1, lz);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.beamMat = beamMat;
    for (const s of [0, Math.PI]) {
      const g = new THREE.ConeGeometry(5, 60, 10, 1, true);
      g.translate(0, -30, 0);
      g.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(g, beamMat);
      m.rotation.y = s;
      this.beam.add(m);
    }
    scene.add(this.beam);

    // 帆船
    this.boats = [];
    const hull = loft(
      [{ x: -1.3, ry: 0.22, rz: 0.3 }, { x: -0.6, ry: 0.36, rz: 0.62 }, { x: 0.4, ry: 0.36, rz: 0.64 }, { x: 1.2, ry: 0.3, rz: 0.4 }, { x: 1.7, ry: 0.12, rz: 0.05 }],
      7,
      (i, j) => (j === 1 || j === 2 ? '#7a3a2a' : '#c0563a')
    );
    for (const [x, z, v, sail] of [[-30, -36, 0.35, '#ffffff'], [26, -44, -0.28, '#ffe9c9'], [52, -24, 0.22, '#ffd0c0'], [-52, -14, -0.3, '#ffffff']]) {
      const bb = new Builder();
      bb.add(hull, null);
      bb.box(2.2, 0.06, 1.0, '#e6c79a', 0.1, 0.3, 0);
      bb.cyl(0.04, 0.05, 3.2, 5, '#6a4a2c', 0.2, 1.9, 0);
      bb.prism([0.25, 0.6], [0.25, 3.4], [-1.2, 0.6], 0.04, sail);
      bb.prism([0.32, 0.7], [0.32, 3.0], [1.5, 0.7], 0.04, jitter(sail, 0.05));
      const m = bb.build(MAT.flat, false, false);
      m.position.set(x, 0, z);
      m.scale.setScalar(1.25);
      if (v < 0) m.rotation.y = Math.PI;
      scene.add(m);
      this.boats.push({ obj: m, v, p: rnd(TAU) });
    }

    // 海鸥
    this.gulls = [];
    const gb = new Builder();
    gb.ball(0.16, '#ffffff', 0, 0, 0, 1.8, 0.8, 0.8, 0);
    gb.cone(0.05, 0.16, 4, '#f2a23a', 0.32, 0.02, 0, 0, 0, -Math.PI / 2);
    const body = gb.build(MAT.flat, false, false);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.1, 0, 0, 0.1, 0.02, 0, 0.95], 3));
    wingGeo.computeVertexNormals();
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      g.add(body);
      const wl = new THREE.Mesh(wingGeo, wingMat), wr = new THREE.Mesh(wingGeo, wingMat);
      wr.scale.z = -1;
      g.add(wl, wr);
      scene.add(g);
      this.gulls.push({ g, wl, wr, r: rnd(12, 30), h: rnd(8, 15), a: rnd(TAU), v: rnd(0.12, 0.22) * (i % 2 ? 1 : -1), p: rnd(TAU), cx: rnd(-8, 6), cz: rnd(-12, -2) });
    }
  }

  update(t, dt, night, level, amp) {
    this.lampMat.emissiveIntensity = 0.25 + night * 2.2;
    this.lampGlow.material.opacity = night * 0.85;
    this.beamMat.opacity = night * 0.09;
    this.beam.rotation.y = t * 0.5;
    this.beam.visible = night > 0.02;
    for (const b of this.boats) {
      b.obj.position.x += b.v * dt;
      if (b.obj.position.x > 90) b.obj.position.x = -90;
      if (b.obj.position.x < -90) b.obj.position.x = 90;
      b.obj.position.y = level + waveAt(b.obj.position.x, b.obj.position.z, t, amp) * 0.8;
      b.obj.rotation.z = Math.sin(t * 0.9 + b.p) * 0.06 * amp;
      b.obj.rotation.x = Math.cos(t * 0.7 + b.p) * 0.04 * amp;
    }
    for (const s of this.gulls) {
      s.a += s.v * dt;
      const x = s.cx + Math.cos(s.a) * s.r, z = s.cz + Math.sin(s.a) * s.r;
      s.g.position.set(x, s.h + Math.sin(t * 0.6 + s.p) * 1.2, z);
      s.g.rotation.y = -s.a - (s.v > 0 ? Math.PI / 2 : -Math.PI / 2);
      const f = Math.sin(t * 7 + s.p) * 0.55 + 0.15;
      s.wl.rotation.x = -f;
      s.wr.rotation.x = f;
    }
  }
}
