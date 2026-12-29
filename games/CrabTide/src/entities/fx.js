import * as THREE from 'three';
import { rnd, toScreen, glowTex } from '../util.js';

const MAX = 420;
const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

// 粒子、水波、雨、飘字
export class FX {
  constructor(scene, camera, layer) {
    this.scene = scene;
    this.camera = camera;
    this.layer = layer;
    this.shake = 0;

    this.pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
    this.pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pm.setColorAt(0, _c.set(0xffffff));
    this.pm.count = 0;
    this.pm.frustumCulled = false;
    scene.add(this.pm);
    this.parts = [];

    const ringGeo = new THREE.RingGeometry(0.86, 1, 40);
    this.ripples = [];
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      m.visible = false;
      scene.add(m);
      this.ripples.push({ m, t: 0, dur: 0, size: 1, delay: 0 });
    }
    this.bell = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.bell.rotation.x = -Math.PI / 2;
    this.bell.renderOrder = 3;
    this.bell.visible = false;
    this.bellT = 0;
    scene.add(this.bell);

    this.flashes = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
      s.visible = false;
      s.renderOrder = 4;
      scene.add(s);
      this.flashes.push({ s, t: 0, dur: 0, size: 1 });
    }

    const N = 700;
    this.rainN = N;
    this.rainP = new Float32Array(N * 3);
    const rp = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      this.rainP[i * 3] = rnd(-32, 30);
      this.rainP[i * 3 + 1] = rnd(0, 24);
      this.rainP[i * 3 + 2] = rnd(-34, 18);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xd6ecff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.rain.renderOrder = 3;
    scene.add(this.rain);
  }

  _part(x, y, z, vx, vy, vz, life, size, color, grav = 12, grow = 0, drag = 0.5) {
    if (this.parts.length >= MAX) this.parts.shift();
    _c.set(color);
    this.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, grow, grav, drag, r: _c.r, g: _c.g, b: _c.b });
  }

  ripple(x, y, z, size = 1, dur = 0.9, delay = 0) {
    const r = this.ripples.find((q) => !q.m.visible) || this.ripples[0];
    r.m.position.set(x, y + 0.03, z);
    r.m.visible = true;
    r.t = 0;
    r.dur = dur;
    r.size = size;
    r.delay = delay;
  }

  splash(x, y, z, str = 2) {
    const n = Math.min(22, 5 + Math.round(str * 3));
    for (let i = 0; i < n; i++) {
      const a = rnd(Math.PI * 2), s = rnd(0.4, 1.6) * (0.6 + str / 6);
      this._part(x, y, z, Math.cos(a) * s, rnd(1.8, 4.2) * (0.6 + str / 7), Math.sin(a) * s, rnd(0.5, 0.9), rnd(0.05, 0.11), i % 3 ? '#eaf8ff' : '#bfe6f7');
    }
    this.ripple(x, y, z, 0.7 + str * 0.14, 0.9);
    this.ripple(x, y, z, 1.2 + str * 0.2, 1.2, 0.16);
  }

  burst(x, y, z, color = '#ffd75a', n = 12, power = 3) {
    for (let i = 0; i < n; i++) {
      const a = rnd(Math.PI * 2), e = rnd(0.2, 1.3);
      this._part(x, y, z, Math.cos(a) * Math.cos(e) * power * rnd(0.5, 1), Math.sin(e) * power * rnd(0.6, 1.2), Math.sin(a) * Math.cos(e) * power * rnd(0.5, 1), rnd(0.4, 0.8), rnd(0.05, 0.1), color);
    }
  }

  bubble(x, y, z) {
    this._part(x + rnd(-0.1, 0.1), y, z + rnd(-0.1, 0.1), 0, rnd(0.5, 0.9), 0, 3, rnd(0.035, 0.07), '#d9f4ff', -0.2, 0.3, 1.5);
  }

  smoke(x, y, z) {
    this._part(x + rnd(-0.05, 0.05), y, z + rnd(-0.05, 0.05), rnd(0.1, 0.35), rnd(0.5, 0.8), rnd(-0.1, 0.1), rnd(2.6, 3.8), rnd(0.14, 0.2), '#e9e4dc', -0.05, 0.16, 0.4);
  }

  flash(x, y, z, color = 0xffffff, size = 2, dur = 0.35) {
    const f = this.flashes.find((q) => !q.s.visible) || this.flashes[0];
    f.s.position.set(x, y, z);
    f.s.material.color.set(color);
    f.s.visible = true;
    f.t = 0;
    f.dur = dur;
    f.size = size;
  }

  ringBell(x, y, z) {
    this.bell.position.set(x, y, z);
    this.bell.visible = true;
    this.bellT = 0;
  }

  text(x, y, z, str, cls = '') {
    const w = window.innerWidth, h = window.innerHeight;
    const p = toScreen(this.camera, x, y, z, w, h);
    if (p.behind) return;
    const el = document.createElement('div');
    el.className = 'pop ' + cls;
    el.textContent = str;
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }

  update(dt, waterY, rainAmt) {
    // 粒子
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0 || (p.grav > 0 && p.y < waterY - 0.15)) {
        this.parts.splice(i, 1);
        continue;
      }
      p.vy -= p.grav * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.grav < 0 && p.y > waterY - 0.05) p.life = 0;
    }
    for (const p of this.parts) {
      const k = p.life / p.max;
      const s = (p.size + p.grow * (p.max - p.life)) * (p.grav > 0 ? Math.sqrt(k) : Math.min(1, k * 2.5));
      _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
      this.pm.setMatrixAt(n, _m);
      this.pm.setColorAt(n, _c.setRGB(p.r, p.g, p.b));
      n++;
    }
    this.pm.count = n;
    this.pm.instanceMatrix.needsUpdate = true;
    if (this.pm.instanceColor) this.pm.instanceColor.needsUpdate = true;

    for (const r of this.ripples) {
      if (!r.m.visible) continue;
      if (r.delay > 0) {
        r.delay -= dt;
        r.m.material.opacity = 0;
        continue;
      }
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        r.m.visible = false;
        continue;
      }
      const e = 1 - (1 - k) * (1 - k);
      r.m.scale.setScalar(r.size * (0.25 + 0.75 * e));
      r.m.material.opacity = 0.75 * (1 - k);
      r.m.position.y = waterY + 0.04;
    }

    if (this.bell.visible) {
      this.bellT += dt;
      const k = this.bellT / 0.8;
      if (k >= 1) this.bell.visible = false;
      else {
        this.bell.scale.setScalar(1 + k * 17);
        this.bell.material.opacity = 0.8 * (1 - k);
      }
    }
    for (const f of this.flashes) {
      if (!f.s.visible) continue;
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) f.s.visible = false;
      else {
        f.s.scale.setScalar(f.size * (0.5 + k));
        f.s.material.opacity = 0.9 * (1 - k);
      }
    }

    this.rain.visible = rainAmt > 0.02;
    if (this.rain.visible) {
      this.rain.material.opacity = rainAmt * 0.42;
      const a = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < this.rainN; i++) {
        let x = this.rainP[i * 3] + 5 * dt, y = this.rainP[i * 3 + 1] - 32 * dt;
        const z = this.rainP[i * 3 + 2];
        if (y < waterY) {
          y += 24;
          x = rnd(-32, 30);
        }
        if (x > 30) x -= 62;
        this.rainP[i * 3] = x;
        this.rainP[i * 3 + 1] = y;
        a[i * 6] = x;
        a[i * 6 + 1] = y;
        a[i * 6 + 2] = z;
        a[i * 6 + 3] = x - 0.16;
        a[i * 6 + 4] = y + 1.0;
        a[i * 6 + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
  }
}
