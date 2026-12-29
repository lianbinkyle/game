import * as THREE from 'three';
import { CRAB_LEVELS, DECK_Y, PIER, BASKET, BURROW, seabedY, deckAt, clamp, damp, angDiff, TAU } from '../config.js';
import { Builder, MAT } from '../geo.js';
import { rnd, rndInt, emoteTex } from '../util.js';

const SCALE = 1.25;
const LEG_Z = [0.15, 0.05, -0.06, -0.17];
const BASKET_FRONT = { x: BASKET.x - 1.05, z: BASKET.z };

function crabY(x, z) {
  return deckAt(x, z) ? DECK_Y : seabedY(x, z);
}

export class Crab {
  constructor(scene, level, dir) {
    this.scene = scene;
    this.dir = dir;
    this.level = level;
    const lv = (this.lv = CRAB_LEVELS[level]);
    const color = lv.color, dark = new THREE.Color(color).multiplyScalar(0.72);
    this.helmet = !!lv.helmet;

    const g = (this.g = new THREE.Group());
    const inner = (this.inner = new THREE.Group());
    g.add(inner);
    const bb = new Builder();
    bb.ball(0.42, color, 0, 0.3, 0, 1, 0.5, 0.78, 1);
    bb.ball(0.37, '#f7d9b8', 0, 0.235, 0, 1, 0.36, 0.76, 1);
    for (const s of [-1, 1]) {
      bb.cyl(0.025, 0.03, 0.17, 5, color, s * 0.13, 0.48, 0.2);
      bb.ball(0.072, '#ffffff', s * 0.13, 0.585, 0.21, 1, 1, 1, 1);
      bb.ball(0.036, '#111111', s * 0.13, 0.59, 0.268, 1, 1, 1, 0);
    }
    bb.box(0.13, 0.03, 0.03, '#7a2a1a', 0, 0.255, 0.315);
    for (let i = 0; i < 5; i++) bb.ball(0.045, dark, -0.24 + i * 0.12, 0.46, -0.02, 1, 0.6, 1, 0);
    inner.add(bb.build(MAT.smooth));

    const lb = new Builder();
    lb.box(0.26, 0.06, 0.06, color, 0.13, 0.045, 0, 0, 0, 0.35);
    lb.box(0.06, 0.3, 0.06, dark, 0.3, -0.1, 0, 0, 0, -0.25);
    const legGeo = lb.geometry();
    this.legs = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Group();
        leg.position.set(s * 0.36, 0.28, LEG_Z[i]);
        leg.scale.x = s;
        leg.add(new THREE.Mesh(legGeo, MAT.smooth));
        inner.add(leg);
        this.legs.push({ g: leg, s, i });
      }
    }

    const ab = new Builder();
    ab.box(0.1, 0.1, 0.22, color, 0.02, 0, 0.1);
    ab.ball(0.12, color, 0.02, 0.02, 0.26, 1, 0.85, 1.25, 1);
    ab.cone(0.06, 0.2, 5, dark, 0.02, -0.03, 0.42, Math.PI / 2, 0, 0);
    const armGeo = ab.geometry();
    const fg = new THREE.ConeGeometry(0.055, 0.22, 5);
    fg.translate(0, 0.11, 0);
    fg.rotateX(Math.PI / 2);
    const fb = new Builder();
    fb.add(fg, color);
    const fingerGeo = fb.geometry();
    this.arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.33, 0.3, 0.24);
      arm.scale.x = s;
      arm.add(new THREE.Mesh(armGeo, MAT.smooth));
      const finger = new THREE.Mesh(fingerGeo, MAT.smooth);
      finger.position.set(0.02, 0.04, 0.34);
      arm.add(finger);
      inner.add(arm);
      this.arms.push({ g: arm, finger });
    }

    const hb = new Builder();
    if (lv.boss) {
      hb.cyl(0.21, 0.19, 0.15, 8, '#f2c14a', 0, 0.72, 0.06);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        hb.cone(0.05, 0.13, 4, '#f2c14a', Math.cos(a) * 0.18, 0.86, 0.06 + Math.sin(a) * 0.18);
      }
      hb.ball(0.04, '#e2483a', 0, 0.74, 0.26, 1, 1, 1, 0);
    } else {
      hb.cyl(0.2, 0.25, 0.27, 10, '#9aa3ab', 0, 0.69, 0.12, 0.12, 0, 0.08);
      hb.torus(0.25, 0.02, '#6a737b', 0, 0.57, 0.105, Math.PI / 2 + 0.12, 0, 0.08, 4, 12);
    }
    if (lv.deaf) {
      for (const s of [-1, 1]) hb.ball(0.1, '#f2c14a', s * 0.4, 0.36, 0.05, 1, 1, 1, 1);
      hb.torus(0.4, 0.025, '#6a4326', 0, 0.36, 0.05, 0, 0, 0, 4, 10, Math.PI);
    }
    this.hat = hb.build(MAT.flat);
    this.hat.visible = this.helmet;
    inner.add(this.hat);

    this.holder = new THREE.Object3D();
    this.holder.position.set(0, 0.92, 0.3);
    g.add(this.holder);
    this.emoteSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoteTex('eyes'), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.emoteSprite.scale.setScalar(0.9);
    this.emoteSprite.position.set(0, 1.35, 0);
    this.emoteSprite.renderOrder = 6;
    this.emoteSprite.visible = false;
    g.add(this.emoteSprite);

    g.scale.setScalar(SCALE * lv.size);
    g.visible = false;
    scene.add(g);

    this.x = BURROW.x;
    this.z = BURROW.z;
    this.y = crabY(this.x, this.z);
    this.rot = 0;
    this.face = null;
    this.state = 'idle';
    this.st = 0;
    this.route = [];
    this.pi = 0;
    this.carry = [];
    this.threat = 0;
    this.burst = rnd(0.5, 1.1);
    this.pause = 0;
    this.feinted = false;
    this.feintT = 0;
    this.dash = 0;
    this.entry = null;
    this.rise = 0;
    this.walk = 0;
    this.moving = false;
    this.emoteT = 0;
    this.flip = 0;
    this.hookT = 0;
    this.trips = 0;
  }

  get active() {
    return this.state !== 'done' && this.state !== 'caged' && this.state !== 'idle';
  }

  _emote(kind, dur = 1.5) {
    this.emoteSprite.material.map = emoteTex(kind);
    this.emoteSprite.material.needsUpdate = true;
    this.emoteSprite.visible = true;
    this.emoteT = dur;
  }

  // 被砸：返回 'helmet'（帽子掉了）或 'stun'
  bonk() {
    if (!this.active || this.state === 'hooked' || this.state === 'stunned') return null;
    if (this.helmet) {
      this.helmet = false;
      this.hat.visible = false;
      this.state = 'stunned';
      this.st = 1.3;
      this._emote('dizzy', 1.3);
      return 'helmet';
    }
    this.state = 'stunned';
    this.st = this.lv.stun;
    this._emote('dizzy', this.lv.stun);
    return 'stun';
  }

  // 敲铃：返回 true 表示被吓到
  scare() {
    if (!this.active || this.state === 'stunned' || this.state === 'hooked') return false;
    if (this.lv.deaf) {
      this._emote('angry', 1.2);
      return false;
    }
    this._emote('sweat', 1.2);
    this._retreat();
    return true;
  }

  setCarry(items, makeDisplay) {
    this.clearCarry();
    this.carry = items;
    items.forEach((it, i) => {
      const m = makeDisplay(it.id);
      m.scale.setScalar(0.55);
      m.position.set((i - (items.length - 1) / 2) * 0.5, i * 0.12, 0);
      m.rotation.set(0, rnd(TAU), 0);
      this.holder.add(m);
    });
  }

  takeCarry() {
    const c = this.carry;
    this.clearCarry();
    return c;
  }

  clearCarry() {
    for (const m of [...this.holder.children]) this.holder.remove(m);
    this.carry = [];
  }

  _retreat() {
    if (this.state === 'flee' || this.state === 'carry') return;
    this.state = 'flee';
    this.pi = Math.max(0, this.route.length - 2);
    this.pause = 0;
    this.threat = 0;
    this.feintT = 0;
    this.dash = 0;
  }

  _routeHome() {
    if (this.entry) {
      this.x = this.entry.x;
      this.z = this.entry.z;
      this.y = -5;
    } else {
      this.x = BURROW.x;
      this.z = BURROW.z;
      this.y = crabY(this.x, this.z);
    }
    this.g.visible = false;
    this.state = 'done';
  }

  wake(env) {
    this.trips++;
    this.g.visible = true;
    this.rise = 0;
    this.threat = 0;
    this.feinted = false;
    this.feintT = 0;
    this.dash = 0;
    if (env.tide > 0.3) {
      this.entry = { x: -8.6 + rndInt(0, 10) * 0.4, z: rnd() < 0.5 ? PIER.z0 - 0.35 : PIER.z1 + 0.35 };
      this.x = this.entry.x;
      this.z = this.entry.z;
      this.y = env.waterY - 0.5;
      this.state = 'climb';
      this.st = 2.2;
      this.route = [{ x: this.entry.x, z: 0.5 }, { x: -3.9, z: 0.5 }, BASKET_FRONT];
      this.pi = 0;
      this.rot = this.entry.z < 0.5 ? 0 : Math.PI;
      this.dir.cb.appear(this, true);
    } else {
      this.x = BURROW.x;
      this.z = BURROW.z;
      this.y = crabY(this.x, this.z);
      this.state = 'peek';
      this.st = rnd(1.6, 2.8);
      this.route = [{ x: -12.7, z: 0.9 }, { x: -11.4, z: 0.5 }, { x: -3.9, z: 0.5 }, BASKET_FRONT];
      this.pi = 0;
      this.rot = Math.PI / 2;
      this._emote('eyes', 99);
      this.dir.cb.appear(this, false);
    }
  }

  _threatened(h) {
    return Math.hypot(h.x - this.x, h.z - this.z) < this.lv.bold && h.y - DECK_Y < 3.0 && h.y > h.waterY - 0.5;
  }

  _moveTo(tx, tz, speed, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const step = Math.min(d, speed * dt);
    this.x += (dx / d) * step;
    this.z += (dz / d) * step;
    this.face = Math.atan2(-dz, dx);
    this.walk += step * 5.5;
    return false;
  }

  _distLeft() {
    if (this.pi >= this.route.length) return 0;
    let d = Math.hypot(this.route[this.pi].x - this.x, this.route[this.pi].z - this.z);
    for (let i = this.pi; i < this.route.length - 1; i++) d += Math.hypot(this.route[i + 1].x - this.route[i].x, this.route[i + 1].z - this.route[i].z);
    return d;
  }

  // env: { waterY, tide, hook:{x,y,z,waterY}, basket, speedMul }
  update(dt, t, env) {
    const lv = this.lv, h = env.hook;
    this.moving = false;
    if (this.emoteT > 0) {
      this.emoteT -= dt;
      if (this.emoteT <= 0) this.emoteSprite.visible = false;
    }
    switch (this.state) {
      case 'peek': {
        this.rise = Math.min(1, this.rise + dt * 2);
        this.st -= dt;
        if (this.st <= 0) {
          if (env.basket > 0) {
            this.state = 'walk';
            this.emoteSprite.visible = false;
          } else {
            this._emote('sleep', 1.2);
            this.st = rnd(2.5, 4);
            this.rise = 0;
            this.dir.cb.leave(this);
            this._routeHome();
          }
        }
        break;
      }
      case 'climb': {
        this.st -= dt;
        if (this.st > 1.1) {
          this.y = env.waterY - 0.5 + (2.2 - this.st) * 0.3;
        } else {
          if (this.st + dt > 1.1) {
            this._emote('alert', 1.2);
            this.dir.cb.emerge(this);
          }
          const k = clamp(1 - this.st / 1.1, 0, 1);
          this.y = env.waterY - 0.2 + (DECK_Y - env.waterY + 0.2) * k;
          this.z = this.entry.z + (0.5 - this.entry.z) * k * k;
          this.walk += dt * 9;
          this.moving = true;
          if (this.st <= 0) {
            this.state = 'walk';
            this.x = this.entry.x;
            this.z = 0.5;
          }
        }
        break;
      }
      case 'walk': {
        if (this._threatened(h)) {
          this.threat += dt;
          if (this.threat > lv.patience) {
            this._emote('sweat', 1.2);
            this.dir.cb.scared(this);
            this._retreat();
            break;
          }
          if (this.emoteT <= 0) this._emote('sweat', 0.6);
          break;
        }
        this.threat = Math.max(0, this.threat - dt * 0.6);
        if (this.feintT > 0) {
          this.feintT -= dt;
          this._moveTo(this.fx, this.fz, lv.speed * env.speedMul * 0.9, dt);
          this.moving = true;
          if (this.feintT <= 0) this.dash = 1.7;
          break;
        }
        if (this.dash > 0) this.dash -= dt;
        if (this.pause > 0) {
          this.pause -= dt;
        } else {
          this.burst -= dt;
          if (this.burst <= 0) {
            this.pause = rnd(0.22, 0.55) * (lv.boss ? 0.5 : 1);
            this.burst = rnd(0.6, 1.25);
          }
          const tgt = this.route[this.pi];
          if (this._moveTo(tgt.x, tgt.z, lv.speed * env.speedMul * (this.dash > 0 ? 1.7 : 1), dt)) this.pi++;
          this.moving = true;
          if (lv.feint && !this.feinted && this.pi >= 2) {
            const dl = this._distLeft();
            if (dl < 6 && dl > 3 && rnd() < lv.feint * dt * 2) {
              this.feinted = true;
              this.feintT = 0.8;
              const dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz) || 1;
              this.fx = this.x - (dx / d) * 1.3;
              this.fz = this.z - (dz / d) * 1.3;
            }
          }
        }
        if (this.pi >= this.route.length) {
          if (env.basket > 0) {
            this.state = 'grab';
            this.st = lv.grab;
            this.face = null;
            this._emote('alert', lv.grab);
            this.dir.cb.atBasket(this);
          } else {
            this._emote('angry', 1.2);
            this.dir.cb.empty(this);
            this._retreat();
          }
        }
        break;
      }
      case 'grab': {
        this.st -= dt;
        if (env.basket <= 0) {
          this._emote('angry', 1.2);
          this.dir.cb.empty(this);
          this._retreat();
          break;
        }
        if (!lv.helmet && this._threatened(h)) {
          this.threat += dt;
          if (this.threat > 0.7) {
            this._emote('sweat', 1.2);
            this.dir.cb.scared(this);
            this._retreat();
            break;
          }
        }
        if (this.st <= 0) {
          const items = this.dir.cb.take(this, lv.carry || 1);
          if (!items.length) {
            this._retreat();
            break;
          }
          this.state = 'carry';
          this.pi = this.route.length - 2;
          this._emote('note', 99);
          this.dir.cb.grabbed(this);
        }
        break;
      }
      case 'carry':
      case 'flee': {
        const sp = lv.speed * env.speedMul * (this.state === 'carry' ? 1.2 : 1.6);
        const tgt = this.route[this.pi];
        if (this._moveTo(tgt.x, tgt.z, sp, dt)) this.pi--;
        this.moving = true;
        if (this.pi < 0) {
          if (this.state === 'carry') {
            const items = this.takeCarry();
            this.dir.cb.stolen(this, items);
          }
          this._routeHome();
        }
        break;
      }
      case 'stunned': {
        this.st -= dt;
        if (this.st <= 0) {
          this.state = 'flee';
          this.pi = Math.max(0, this.route.length - 2);
          this._emote('angry', 1.5);
        }
        break;
      }
      default:
        break;
    }
    if (this.state === 'done' || this.state === 'caged') return;
    if (this.state !== 'hooked' && this.state !== 'climb') {
      const gy = crabY(this.x, this.z);
      this.y = damp(this.y, gy, 12, dt);
    }
    this._animate(dt, t);
  }

  // 被钩子提起时由 Game 摆位
  poseHooked(x, y, z, dt, t) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.hookT += dt;
    this.rot += dt * 1.5;
    this._animate(dt, t);
  }

  _animate(dt, t) {
    const g = this.g, inner = this.inner;
    g.position.set(this.x, this.y - (this.state === 'peek' ? (1 - this.rise) * 0.55 : 0), this.z);
    let want = this.face;
    if (want == null) {
      if (this.state === 'grab' || this.state === 'peek') want = Math.atan2(BASKET.x - this.x, BASKET.z - this.z);
      else want = this.rot;
    }
    this.rot += angDiff(this.rot, want) * Math.min(1, dt * 9);
    g.rotation.y = this.rot;
    const stunned = this.state === 'stunned' || this.state === 'hooked';
    this.flip = damp(this.flip, stunned ? 1 : 0, 12, dt);
    inner.rotation.z = this.flip * Math.PI;
    inner.position.y = this.flip * 0.62 + (this.moving ? Math.abs(Math.sin(this.walk * 0.9)) * 0.03 : 0);
    if (stunned) this.walk += dt * 15;
    for (const L of this.legs) {
      const ph = this.walk + (L.i % 2 ? Math.PI : 0) + (L.s > 0 ? 0 : Math.PI);
      L.g.rotation.y = Math.sin(ph) * 0.38 * (stunned ? 1.4 : 1);
      L.g.rotation.z = Math.max(0, Math.cos(ph)) * 0.34 * (stunned ? 1.6 : 1) + (stunned ? 0.25 : 0);
    }
    const up = this.state === 'grab' || this.state === 'carry';
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i];
      let ax = up ? -1.15 : -0.15 + Math.sin(t * 2.2 + i) * 0.08;
      if (this.state === 'grab') ax = -0.7 + Math.sin(t * 14 + i * 2) * 0.45;
      if (stunned) ax = -0.6 + Math.sin(t * 12 + i * 3) * 0.5;
      a.g.rotation.x = damp(a.g.rotation.x, ax, 10, dt);
      a.finger.rotation.x = up ? -0.02 : -0.3 + Math.sin(t * 3 + i * 1.7) * 0.22;
    }
    this.emoteSprite.position.y = 1.35 + Math.sin(t * 5) * 0.04;
  }
}

// 螃蟹调度：按当天的阵容轮流出场
export class CrabDirector {
  constructor(scene) {
    this.scene = scene;
    this.crabs = [];
    this.roster = [];
    this.cb = {
      appear() {}, emerge() {}, leave() {}, atBasket() {}, take() { return []; }, grabbed() {}, stolen() {}, scared() {}, empty() {},
    };
    this.makeDisplay = null;
    this.hold = false;
  }

  startDay(cfg, diff, scale = 0) {
    for (const c of this.crabs) this.scene.remove(c.g);
    this.crabs = [];
    this.roster = cfg.crabs.map((l) => ({ level: Math.min(5, l + scale), count: 0 }));
    this.max = cfg.maxCrab + (scale > 1 ? 1 : 0);
    this.gap = cfg.gap.map((g) => g * Math.pow(0.9, scale));
    this.gapMul = diff.gap;
    this.speedMul = diff.crabSpeed;
    this.timer = 9;
    this.boss = cfg.boss ? { level: 5, count: 0, launched: false } : null;
    this.tide = -1;
  }

  clear() {
    for (const c of this.crabs) this.scene.remove(c.g);
    this.crabs = [];
  }

  spawn(level, env) {
    const c = new Crab(this.scene, level, this);
    this.crabs.push(c);
    c.wake(env);
    return c;
  }

  update(dt, t, env) {
    env.speedMul = this.speedMul;
    this.timer -= dt;
    if (!this.hold && this.timer <= 0) {
      const active = this.crabs.filter((c) => c.active).length;
      if (active < this.max) {
        const r = this.roster.reduce((a, b) => (b.count < a.count ? b : a));
        r.count++;
        this.spawn(r.level, env);
        this.timer = (rnd(this.gap[0], this.gap[1]) * this.gapMul * (env.night ? 0.55 : 1)) / env.crabMul;
      } else this.timer = 2;
    }
    if (this.boss && env.night && !this.boss.launched && env.nightT > 8) {
      this.boss.launched = true;
      this.boss.count++;
      this.spawn(5, env);
    }
    for (const c of this.crabs) if (c.state !== 'caged' && c.state !== 'hooked') c.update(dt, t, env);
    for (let i = this.crabs.length - 1; i >= 0; i--) {
      if (this.crabs[i].state === 'done') {
        this.scene.remove(this.crabs[i].g);
        this.crabs.splice(i, 1);
      }
    }
  }
}
