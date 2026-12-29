import * as THREE from 'three';
import { SPECIES, ZONES, seabedY, clamp, damp, angDiff, TAU } from '../config.js';
import { Builder, loft, MAT } from '../geo.js';
import { rnd, rndInt, glowTex, emoteTex } from '../util.js';

export const FISH_SCALE = 2.1;
const UP = new THREE.Vector3(0, 1, 0);

function zonePoint(zone, out, edge = false) {
  if (zone.r) {
    const a = rnd(TAU), r = edge ? zone.r : 1.7 + Math.sqrt(rnd()) * (zone.r - 1.7);
    out.x = zone.x + Math.cos(a) * r;
    out.z = zone.z + Math.sin(a) * r;
  } else {
    out.x = rnd(zone.x0, zone.x1);
    out.z = edge ? (rnd() < 0.5 ? zone.z0 : zone.z1) : rnd(zone.z0, zone.z1);
  }
  return out;
}

// ---------- 模型 ----------
function buildModel(id) {
  const sp = SPECIES[id];
  const [back, belly, fin] = sp.colors.map((c) => new THREE.Color(c));
  const side = back.clone().lerp(belly, 0.55);
  const b = new Builder();
  const L = sp.len;
  const m = { tail: null, tailX: 0, glow: sp.glow || null, glowSize: 1.5, glowX: 0, glowY: 0, segs: 0, flat: false };
  const eye = (x, y, z, r) => {
    b.ball(r, '#ffffff', x, y, z, 1, 1, 1, 0);
    b.ball(r * 0.55, '#151515', x + r * 0.5, y, z + Math.sign(z) * r * 0.5, 1, 1, 1, 0);
  };

  if (id === 'eel') {
    m.segs = 7;
    b.ball(0.13, back, 0, 0, 0, 1.7, 0.9, 0.8, 1);
    b.ball(0.1, belly, 0.03, -0.05, 0, 1.5, 0.6, 0.7, 1);
    eye(0.12, 0.05, 0.07, 0.035);
    eye(0.12, 0.05, -0.07, 0.035);
    b.prism([-0.1, 0.08], [0.08, 0.1], [-0.12, 0.17], 0.015, fin);
  } else if (id === 'jelly') {
    const dome = new THREE.SphereGeometry(0.3, 10, 5, 0, TAU, 0, Math.PI / 2);
    b.add(dome, back);
    b.cyl(0.3, 0.26, 0.05, 10, belly, 0, -0.02, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const g = new THREE.ConeGeometry(0.025, 0.55, 4);
      g.rotateX(Math.PI);
      g.translate(Math.cos(a) * 0.18, -0.3, Math.sin(a) * 0.18);
      b.add(g, fin);
    }
    m.glowSize = 1.6;
    m.glowY = 0.05;
  } else if (id === 'chest') {
    b.box(0.8, 0.4, 0.55, back, 0, 0.2, 0);
    const lid = new THREE.CylinderGeometry(0.275, 0.275, 0.8, 8, 1, false, 0, Math.PI);
    lid.rotateZ(Math.PI / 2);
    lid.rotateX(-Math.PI / 2);
    b.add(lid, back.clone().multiplyScalar(1.15), new THREE.Matrix4().makeTranslation(0, 0.4, 0));
    for (const x of [-0.26, 0.26]) b.box(0.07, 0.46, 0.6, belly, x, 0.21, 0);
    b.box(0.14, 0.16, 0.06, belly, 0, 0.36, 0.29);
    m.glowSize = 2.2;
    m.glowY = 0.35;
  } else if (id === 'boot') {
    b.cyl(0.13, 0.11, 0.42, 7, back, -0.06, 0.21, 0);
    b.box(0.38, 0.17, 0.22, back, 0.06, 0.085, 0);
    b.box(0.4, 0.04, 0.24, fin, 0.06, 0.02, 0);
    b.cyl(0.14, 0.14, 0.04, 7, belly, -0.06, 0.42, 0);
  } else {
    const flat = id === 'flounder';
    const H = flat ? 0.1 * L : L * { puffer: 0.62, bass: 0.34, bream: 0.46, gold: 0.36 }[id] || L * 0.3;
    const W = flat ? 0.52 * L : L * (id === 'puffer' ? 0.6 : 0.2);
    const prof = id === 'puffer' ? [0.22, 0.7, 0.96, 1.0, 0.96, 0.7, 0.2] : [0.16, 0.5, 0.82, 1.0, 0.92, 0.6, 0.14];
    const ts = [0, 0.14, 0.34, 0.55, 0.74, 0.9, 1];
    const bl = L * 0.74, x0 = -bl / 2;
    const secs = ts.map((t, i) => ({ x: x0 + t * bl, ry: (H / 2) * prof[i], rz: (W / 2) * Math.min(1, prof[i] * 1.15) }));
    const segs = 6;
    b.add(
      loft(secs, segs, (i, j) => {
        const c = Math.cos((j / segs) * TAU);
        let col = c > 0.3 ? back : c < -0.3 ? belly : side;
        if (id === 'mackerel' && c > 0.3 && i % 2) col = back.clone().multiplyScalar(0.55);
        if (id === 'bass' && c > 0.3 && i % 2) col = back.clone().multiplyScalar(0.75);
        if (id === 'puffer' && c > 0.3 && (i + j) % 2) col = fin;
        if (flat && (i * 2 + j) % 3 === 0) col = fin;
        return col;
      }),
      null
    );
    if (id === 'puffer') {
      for (let i = 0; i < 14; i++) {
        const y = 1 - (i / 13) * 1.7, r = Math.sqrt(1 - y * y), a = i * 2.4;
        const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
        b.add(new THREE.ConeGeometry(0.03, 0.12, 4), fin, new THREE.Matrix4().compose(d.clone().multiplyScalar(H * 0.5), q, new THREE.Vector3(1, 1, 1)));
      }
    } else if (!flat) {
      b.prism([x0 + 0.28 * bl, H * 0.44], [x0 + 0.64 * bl, H * 0.46], [x0 + 0.3 * bl, H * 0.5 + H * 0.32], 0.02, fin);
      for (const s of [-1, 1]) {
        b.prism([0, 0], [-0.17 * L, 0.03], [-0.13 * L, -0.13 * L], 0.015, fin, new THREE.Matrix4().compose(new THREE.Vector3(x0 + 0.66 * bl, -H * 0.08, s * W * 0.47), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * 0.7, 0, 0)), new THREE.Vector3(1, 1, 1)));
      }
    }
    if (flat) {
      eye(x0 + 0.8 * bl, H * 0.5, 0.07 * L, 0.035);
      eye(x0 + 0.72 * bl, H * 0.5, -0.05 * L, 0.035);
    } else {
      const er = 0.045 * (L / 0.6);
      eye(x0 + 0.84 * bl, H * 0.1, W * 0.36, er);
      eye(x0 + 0.84 * bl, H * 0.1, -W * 0.36, er);
    }
    const tb = new Builder();
    const rot = flat ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : null;
    const fork = id === 'puffer' ? 0.12 : 0.2;
    tb.prism([0, 0], [-0.3 * L, fork * L], [-0.13 * L, 0], 0.02, fin, rot);
    tb.prism([0, 0], [-0.13 * L, 0], [-0.3 * L, -fork * L], 0.02, fin, rot);
    m.tail = tb.geometry();
    m.tailX = x0;
    m.flat = flat;
    if (id === 'lantern') {
      m.glowX = 0.42 * L;
      m.glowY = 0.12;
      m.glowSize = 1.3;
      b.cyl(0.012, 0.012, 0.2, 4, fin, 0.36 * L, 0.16, 0, 0, 0, -0.5);
      b.ball(0.045, '#eaffff', 0.42 * L, 0.25, 0, 1, 1, 1, 1);
    }
    if (id === 'gold') {
      m.glowSize = 2.0;
    }
  }
  const mat = MAT.fish.clone();
  if (id === 'lantern') {
    mat.emissive = new THREE.Color('#2a7fb0');
    mat.emissiveIntensity = 0.9;
  } else if (id === 'gold') {
    mat.emissive = new THREE.Color('#a86a00');
    mat.emissiveIntensity = 0.55;
  } else if (id === 'jelly') {
    mat.transparent = true;
    mat.opacity = 0.72;
    mat.emissive = new THREE.Color('#ff5fb8');
    mat.emissiveIntensity = 0.5;
    mat.side = THREE.DoubleSide;
    mat.depthWrite = false;
  }
  m.geo = b.geometry();
  m.mat = mat;
  return m;
}

const _pt = { x: 0, z: 0 };

// ---------- 鱼群 ----------
export class FishManager {
  constructor(scene) {
    this.scene = scene;
    this.models = {};
    this.fish = [];
    this.schools = [];
    this.target = {};
    this.engaged = null;
    this.checkT = 0;
    this.popT = 0;
    this.cb = { curious() {}, nibble() {}, bite() {}, missed() {}, shock() {}, snag() {} };
    this.glowMats = {};
  }

  model(id) {
    return this.models[id] || (this.models[id] = buildModel(id));
  }

  // 放进鱼篓、螃蟹钳子里的展示用小模型
  display(id) {
    const m = this.model(id);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(m.geo, m.mat));
    if (m.tail) {
      const t = new THREE.Mesh(m.tail, m.mat);
      t.position.x = m.tailX;
      g.add(t);
    }
    return g;
  }

  clear() {
    for (const f of this.fish) this.scene.remove(f.g);
    this.fish.length = 0;
    this.schools.length = 0;
    this.engaged = null;
  }

  setTargets(night, mult = 1) {
    for (const id in SPECIES) this.target[id] = Math.round(SPECIES[id].n[night ? 1 : 0] * mult);
  }

  populate(night, mult = 1) {
    this.clear();
    this.setTargets(night, mult);
    for (const id in SPECIES) {
      const sp = SPECIES[id];
      const n = this.target[id];
      if (sp.school > 1 && n > 0) {
        const zone = ZONES[sp.zone];
        for (let i = 0; i < Math.ceil(n / sp.school); i++) {
          zonePoint(zone, _pt);
          this.schools.push({ id, zone, x: _pt.x, z: _pt.z, tx: _pt.x, tz: _pt.z, timer: rnd(1, 5), speed: sp.speed, n: 0 });
        }
      }
      for (let i = 0; i < n; i++) this._spawn(id, false);
    }
  }

  _spawn(id, edge) {
    const sp = SPECIES[id];
    let x, z;
    if (sp.fixed) {
      x = sp.fixed.x;
      z = sp.fixed.z;
    } else {
      zonePoint(ZONES[sp.zone], _pt, edge);
      x = _pt.x;
      z = _pt.z;
    }
    const m = this.model(id);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(m.geo, m.mat));
    let tail = null;
    if (m.tail) {
      tail = new THREE.Mesh(m.tail, m.mat);
      tail.position.x = m.tailX;
      g.add(tail);
    }
    let segs = null;
    if (m.segs) {
      segs = [];
      const sg = new THREE.IcosahedronGeometry(0.115, 1);
      for (let i = 0; i < m.segs; i++) {
        const s = new THREE.Mesh(sg, m.mat);
        const k = 1 - (i / m.segs) * 0.55;
        s.scale.set(1.9 * k, 0.85 * k, 0.72 * k);
        g.add(s);
        segs.push(s);
      }
    }
    if (m.glow) {
      const gm = this.glowMats[m.glow] || (this.glowMats[m.glow] = new THREE.SpriteMaterial({ map: glowTex(), color: m.glow, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      const s = new THREE.Sprite(gm);
      s.scale.setScalar(m.glowSize);
      s.position.set(m.glowX, m.glowY, 0);
      g.add(s);
    }
    const size = rnd(0.86, 1.2);
    g.scale.setScalar(FISH_SCALE * size);
    this.scene.add(g);
    const f = {
      id, sp, g, tail, segs, size, x, z, y: 0, vx: 0, vz: 0, heading: rnd(TAU), state: 'swim', t: 0, st: 0, managed: true,
      phase: rnd(TAU), depth: rnd(sp.depth[0], sp.depth[1]), nibbles: 0, tugT: 0, school: null, ox: 0, oz: 0,
      wx: x, wz: z, wander: rnd(2, 6), snag: 0, emote: null, puff: 0,
      value: Math.max(1, Math.round(sp.value * size * size)),
    };
    if (sp.bottom) f.y = seabedY(x, z) + 0.1;
    else f.y = -f.depth;
    if (sp.school > 1) {
      const list = this.schools.filter((s) => s.id === id && s.n < sp.school);
      if (list.length) {
        f.school = list[0];
        f.school.n++;
        const a = rnd(TAU), r = rnd(0.3, 1.0);
        f.ox = Math.cos(a) * r;
        f.oz = Math.sin(a) * r;
      }
    }
    this.fish.push(f);
    return f;
  }

  remove(f) {
    this.scene.remove(f.g);
    if (f.school) f.school.n--;
    if (this.engaged === f) this.engaged = null;
    f.state = 'gone';
    const i = this.fish.indexOf(f);
    if (i >= 0) this.fish.splice(i, 1);
  }

  setEmote(f, kind) {
    if (f.emote === kind) return;
    f.emote = kind;
    if (!kind) {
      if (f.emoteSprite) f.emoteSprite.visible = false;
      return;
    }
    if (!f.emoteSprite) {
      f.emoteSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoteTex(kind), transparent: true, depthTest: false, depthWrite: false, fog: false }));
      f.emoteSprite.renderOrder = 5;
      f.g.add(f.emoteSprite);
    }
    f.emoteSprite.material.map = emoteTex(kind);
    f.emoteSprite.material.needsUpdate = true;
    f.emoteSprite.scale.setScalar(0.95 / f.g.scale.x);
    f.emoteSprite.position.set(0, 0.55 / f.g.scale.x, 0);
    f.emoteSprite.visible = true;
  }

  // 咬钩后被提竿：进入搏鱼
  hook(f) {
    f.state = 'hooked';
    f.t = 0;
    this.setEmote(f, null);
  }

  // 搏鱼结束，挂在钩子上
  land(f) {
    f.state = 'held';
    this.engaged = null;
  }

  flee(f, from) {
    const dx = f.x - from.x, dz = f.z - from.z, d = Math.hypot(dx, dz) || 1;
    f.fx = f.x + (dx / d) * 4;
    f.fz = f.z + (dz / d) * 4;
    f.state = 'flee';
    f.st = rnd(1.4, 2.4);
    if (this.engaged === f) this.engaged = null;
    this.setEmote(f, null);
  }

  // env: { waterY, hook:{x,y,z,vx,vy,vz}, hookActive, bait, biteMul, noticeMul, night }
  update(dt, t, env) {
    for (const s of this.schools) {
      s.timer -= dt;
      if (s.timer <= 0) {
        zonePoint(s.zone, _pt);
        s.tx = _pt.x;
        s.tz = _pt.z;
        s.timer = rnd(5, 10);
      }
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
      if (d > 0.2) {
        const v = Math.min(d, s.speed * 0.4 * dt);
        s.x += (dx / d) * v;
        s.z += (dz / d) * v;
      }
    }
    const h = env.hook;
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (f.sp.hazard && env.hookActive && f.state !== 'flee' && Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z) < 0.62) {
        this.cb.shock(f);
        this.flee(f, h);
      }
      this._updateFish(f, dt, t, env);
    }
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.15;
      this._check(env);
    }
    this.popT -= dt;
    if (this.popT <= 0) {
      this.popT = 1.2;
      for (const id in this.target) {
        let n = 0;
        for (const f of this.fish) if (f.id === id && f.state !== 'leave') n++;
        if (n < this.target[id]) this._spawn(id, true);
        else if (n > this.target[id]) {
          const f = this.fish.find((x) => x.id === id && x.state === 'swim');
          if (f) {
            f.state = 'leave';
            f.lx = f.x + (f.x > 0 ? 9 : -9);
            f.lz = f.z - 6;
          }
        }
      }
    }
  }

  _check(env) {
    const h = env.hook;
    if (this.engaged || !env.hookActive || h.y > env.waterY - 0.12) return;
    const hs = Math.hypot(h.vx, h.vy, h.vz);
    for (const f of this.fish) {
      if (f.state !== 'swim' || !(f.sp.fixed || f.id === 'boot')) continue;
      if (Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z) < 0.85) {
        f.snag += 0.15;
        if (f.snag > (f.id === 'chest' ? 1.5 : 0.25)) {
          f.state = 'hooked';
          f.t = 0;
          this.engaged = f;
          this.cb.snag(f);
          return;
        }
      } else f.snag = 0;
    }
    if (hs > 1.3) return;
    let best = null, bd = 1e9;
    for (const f of this.fish) {
      if (f.state !== 'swim' || f.sp.hazard || f.sp.fixed || f.id === 'boot' || f.sp.bait > env.bait) continue;
      const d = Math.hypot(h.x - f.x, h.z - f.z);
      if (d > f.sp.notice * env.noticeMul * 1.15 || Math.abs(h.y - f.y) > 1.3) continue;
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    if (best && rnd() < best.sp.shy * env.biteMul * 0.8) {
      best.state = 'curious';
      best.t = 0;
      this.engaged = best;
      this.setEmote(best, 'question');
      this.cb.curious(best);
    }
  }

  _updateFish(f, dt, t, env) {
    const sp = f.sp, h = env.hook;
    f.t += dt;
    if (f.state === 'hooked' || f.state === 'held') {
      this._poseHeld(f, dt, t);
      return;
    }
    let tx = f.x, tz = f.z, ty = f.y, speed = sp.speed, turn = 3;
    if (f.state === 'swim') {
      if (f.school) {
        tx = f.school.x + f.ox;
        tz = f.school.z + f.oz;
      } else {
        f.wander -= dt;
        if (f.wander <= 0) {
          zonePoint(ZONES[sp.zone], _pt);
          f.wx = _pt.x;
          f.wz = _pt.z;
          f.wander = rnd(4, 9);
        }
        tx = f.wx;
        tz = f.wz;
      }
      ty = sp.bottom ? seabedY(f.x, f.z) + 0.1 : env.waterY - f.depth + Math.sin(t * 0.5 + f.phase) * 0.12;
      if (env.hookActive) {
        const d = Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z), hs = Math.hypot(h.vx, h.vy, h.vz);
        if ((d < 0.9 && hs > 3.4) || (sp.skittish && d < 3.4 && hs > 0.45)) this.flee(f, h);
      }
    } else if (f.state === 'flee') {
      tx = f.fx;
      tz = f.fz;
      speed *= 2.6;
      turn = 9;
      f.st -= dt;
      if (f.st <= 0) f.state = 'swim';
    } else if (f.state === 'leave') {
      tx = f.lx;
      tz = f.lz;
      speed *= 1.7;
      if (Math.hypot(tx - f.x, tz - f.z) < 0.6) {
        this.remove(f);
        return;
      }
    } else if (f.state === 'curious' || f.state === 'nibble' || f.state === 'bite') {
      const d = Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z), hs = Math.hypot(h.vx, h.vy, h.vz);
      if (f.state !== 'bite' && (hs > 3.4 || d > sp.notice * env.noticeMul + 1.0 || f.t > 10 || !env.hookActive)) {
        f.state = 'swim';
        if (this.engaged === f) this.engaged = null;
        this.setEmote(f, null);
      } else {
        const off = f.state === 'curious' ? 0.42 : 0.34;
        tx = h.x - Math.cos(f.heading) * off;
        tz = h.z - Math.sin(f.heading) * off;
        ty = sp.bottom ? seabedY(f.x, f.z) + 0.12 : h.y - 0.05;
        speed *= f.state === 'curious' ? 1.0 : 0.5;
        turn = 6;
        if (f.state === 'curious' && d < 0.6) {
          f.state = 'nibble';
          f.nibbles = rndInt(1, 2);
          f.tugT = rnd(0.3, 0.55);
        } else if (f.state === 'nibble') {
          f.tugT -= dt;
          if (f.tugT <= 0) {
            f.tugT = rnd(0.35, 0.65);
            if (f.nibbles-- <= 0) {
              f.state = 'bite';
              f.st = 1.4;
              this.setEmote(f, 'alert');
              this.cb.bite(f);
            } else this.cb.nibble(f);
          }
        } else if (f.state === 'bite') {
          tx = h.x;
          tz = h.z;
          f.st -= dt;
          if (f.st <= 0) {
            this.cb.missed(f);
            this.flee(f, h);
          }
        }
      }
    }

    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
    if (d > 0.12) f.heading += clamp(angDiff(f.heading, Math.atan2(dz, dx)), -turn * dt, turn * dt);
    const v = speed * (d < 0.7 ? 0.25 + (d / 0.7) * 0.75 : 1);
    f.vx = damp(f.vx, Math.cos(f.heading) * v, 4, dt);
    f.vz = damp(f.vz, Math.sin(f.heading) * v, 4, dt);
    f.x += f.vx * dt;
    f.z += f.vz * dt;
    f.y = damp(f.y, ty, 2.5, dt);
    const bed = seabedY(f.x, f.z) + (sp.bottom ? 0.08 : 0.3);
    if (f.y < bed) f.y = bed;
    if (!sp.bottom && f.y > env.waterY - 0.25) f.y = env.waterY - 0.25;
    this._pose(f, t, Math.hypot(f.vx, f.vz));
  }

  _pose(f, t, spd) {
    const g = f.g;
    g.position.set(f.x, f.y, f.z);
    const wag = 5 + spd * 4 + (f.state === 'flee' ? 8 : 0);
    g.rotation.set(0, -f.heading + Math.sin(t * wag * 0.5 + f.phase) * 0.1, Math.sin(t * wag * 0.25 + f.phase) * 0.05);
    if (f.tail) f.tail.rotation.y = Math.sin(t * wag + f.phase) * 0.55;
    if (f.segs) {
      for (let i = 0; i < f.segs.length; i++) {
        f.segs[i].position.set(-0.2 - i * 0.2, 0, Math.sin(t * 5 - i * 0.9 + f.phase) * 0.03 * (i + 1));
      }
    }
    if (f.sp.hazard) {
      const p = 1 + Math.sin(t * 2.2 + f.phase) * 0.14;
      g.scale.set(FISH_SCALE * f.size * p, FISH_SCALE * f.size * (2 - p), FISH_SCALE * f.size * p);
    }
    if (f.sp.puff) {
      const k = f.puff > 0 ? 1.55 : 1;
      g.scale.setScalar(damp(g.scale.x, FISH_SCALE * f.size * k, 6, 0.016));
    }
    if (f.emoteSprite && f.emoteSprite.visible) f.emoteSprite.position.y = (0.55 + Math.sin(t * 5) * 0.04) / g.scale.x;
  }

  _poseHeld(f, dt, t) {
    const g = f.g;
    const half = f.sp.len * FISH_SCALE * f.size * 0.5;
    if (f.state === 'hooked') {
      f.x = f.hx + Math.sin(t * 13 + f.phase) * 0.12;
      f.z = f.hz + Math.cos(t * 11 + f.phase) * 0.12;
      f.y = f.hy - 0.8 - half * 0.4;
      g.rotation.set(Math.sin(t * 17) * 0.3, -f.heading + Math.sin(t * 15) * 0.5, -Math.PI / 2 + Math.sin(t * 19) * 0.45);
    } else {
      f.x = f.hx;
      f.z = f.hz;
      f.y = f.hy - 0.8 - half;
      g.rotation.set(0, f.hang || 0, Math.PI / 2 + Math.sin(t * 4 + f.phase) * 0.1);
    }
    g.position.set(f.x, f.y, f.z);
    const wag = f.state === 'hooked' ? 22 : 7;
    if (f.tail) f.tail.rotation.y = Math.sin(t * wag + f.phase) * (f.state === 'hooked' ? 0.8 : 0.4);
    if (f.segs) {
      for (let i = 0; i < f.segs.length; i++) {
        const s = f.state === 'hooked' ? 0.09 : 0.03;
        f.segs[i].position.set(-0.2 - i * 0.2, 0, Math.sin(t * (f.state === 'hooked' ? 14 : 4) - i * 0.9 + f.phase) * s * (i + 1));
      }
    }
    if (f.sp.puff) g.scale.setScalar(damp(g.scale.x, FISH_SCALE * f.size * (f.state === 'hooked' ? 1.6 : 1), 5, dt));
    if (f.emoteSprite && f.emoteSprite.visible) f.emoteSprite.position.y = 0.55 / g.scale.x;
  }
}
