import * as THREE from 'three';
import {
  DECK_Y, PIVOT, BASKET, CAGE, BELL, PIER, CRANE, SPECIES, SPECIES_ORDER, UPGRADES, PERKS, DAYS, WEATHER, DIFFICULTY, CUSTOMERS, CRAB_LEVELS,
  TIDE, DAY_LEN, HOURS, NIGHT_LEN, clamp, lerp, damp, TAU, surfaceY,
} from './config.js';
import { Sky } from './world/sky.js';
import { Water } from './world/water.js';
import { Terrain } from './world/terrain.js';
import { Scenery } from './world/scenery.js';
import { Hut } from './world/hut.js';
import { Crane } from './world/crane.js';
import { FishManager } from './entities/fish.js';
import { CrabDirector } from './entities/crab.js';
import { FX } from './entities/fx.js';
import { rnd, rndInt, rndPick, toScreen } from './util.js';
import { Builder, MAT } from './geo.js';

const SAVE_KEY = 'crabtide.save.v1', META_KEY = 'crabtide.meta.v1';
const NIGHT_FISH = { lantern: 1, eel: 1, gold: 1 };
const _v = new THREE.Vector3();

export class Game {
  constructor({ scene, camera, ui, audio, input }) {
    this.scene = scene;
    this.camera = camera;
    this.ui = ui;
    this.audio = audio;
    this.input = input;
    this.sky = new Sky(scene);
    this.water = new Water(scene);
    this.terrain = new Terrain(scene);
    this.scenery = new Scenery(scene);
    this.hut = new Hut(scene);
    this.crane = new Crane(scene);
    this.fish = new FishManager(scene);
    this.crabs = new CrabDirector(scene);
    this.fx = new FX(scene, camera, ui.el.hPops);
    this.crabs.makeDisplay = (id) => this.fish.display(id);

    this.t = 0;
    this.state = 'title';
    this.overlay = null;
    this.overlayFrom = null;
    this.meta = this._loadMeta();
    this.cam = { yaw: 0.12, pitch: 0.52, dist: 23, focus: new THREE.Vector3(-2.2, 0.5, -3.4), base: new THREE.Vector3(-2.2, 0.5, -3.4) };
    this.hours = 17.3;
    this.dayT = 0.62;
    this.tide = -0.2;
    this.waterY = -0.2;
    this.weather = 'clear';
    this.wx = WEATHER.clear;
    this.night = false;
    this.nightT = 0;
    this.rain = 0;
    this.smokeT = 0;
    this.bubbleT = 0;
    this.lightT = 6;
    this.flashT = 0;
    this.fishEnv = { waterY: 0, hook: this.crane.hook, hookActive: false, bait: 0, biteMul: 1, noticeMul: 1, night: false };
    this.crabEnv = { waterY: 0, tide: 0, hook: { x: 0, y: 0, z: 0, waterY: 0 }, basket: 0, night: false, nightT: 0, crabMul: 1, speedMul: 1 };
    this._wire();
    this._buildGull();
    this.crane.floorFn = (x, z) => {
      if (Math.hypot(x - BASKET.x, z - BASKET.z) < BASKET.r * 0.9) return DECK_Y + 0.72 * this.hut.basket.scale.x;
      if (this.cageCap > 0 && Math.hypot(x - CAGE.x, z - CAGE.z) < CAGE.r) return DECK_Y + 0.8;
      return -99;
    };
    this.resetRun('normal');
    this.fish.populate(false, 1);
  }

  // ---------- 存档 ----------
  _loadMeta() {
    let m = {};
    try {
      m = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    } catch (e) {
      m = {};
    }
    return { best: m.best || 0, codex: m.codex || {}, tutDone: !!m.tutDone, sound: m.sound || 0, diff: m.diff || 'normal' };
  }

  _saveMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(this.meta));
    } catch (e) {
      /* 隐私模式下存不了就算了 */
    }
  }

  _save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, diff: this.diff, day: this.day, coins: this.coins, up: this.up, stats: this.stats, endless: this.endless }));
    } catch (e) {
      /* ignore */
    }
  }

  loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      return s && s.v === 1 && s.day > 1 ? s : null;
    } catch (e) {
      return null;
    }
  }

  _clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  // ---------- 开局 ----------
  resetRun(diff) {
    this.diff = diff;
    this.debt = DIFFICULTY[diff].debt;
    this.coins = 0;
    this.day = 1;
    this.endless = false;
    this.up = {};
    for (const k in UPGRADES) this.up[k] = 0;
    this.stats = { caught: 0, stolen: 0, stolenValue: 0, bonks: 0, scared: 0, caged: 0, orders: 0, lost: 0, earned: 0, biggest: null };
    this.perk = {};
    this.mods = {};
    this.basket = [];
    this.basketCap = 6;
    this.cageCap = 0;
    this.cageToday = 0;
    this.bellCd = 0;
    this.bellMax = 14;
    this.orders = [];
    this.flops = [];
    this.dayStats = { sold: 0, soldValue: 0, orders: 0, orderValue: 0, stolen: 0, stolenValue: 0, lost: 0, caged: 0, cagedValue: 0 };
    this.hook = { state: 'idle', fish: null, crab: null, fight: null, shockT: 0, rigT: 0, autoReel: false, st: 0 };
    this.tut = -1;
    this.tutT = 0;
    this.firstCrabT = -1;
    this.endT = 0;
    this._applyUpgrades();
  }

  startRun(diff, cont) {
    this.resetRun(diff);
    if (cont) {
      this.day = cont.day;
      this.coins = cont.coins;
      this.up = { ...this.up, ...cont.up };
      this.stats = { ...this.stats, ...cont.stats };
      this.endless = !!cont.endless;
    }
    this.ui.diff = diff;
    this._setupDay();
  }

  _applyUpgrades() {
    const u = this.up;
    this.crane.setBoom(UPGRADES.boom.vals[u.boom]);
    this.crane.setBait(u.bait);
    this.hut.setBasketScale(u.basket);
    this.basketCap = UPGRADES.basket.vals[u.basket] + (this.mods.bigbasket ? 4 : 0);
    this.cageCap = UPGRADES.cage.vals[u.cage] + (this.mods.crabfeast ? 2 : 0);
    this.hut.setCage(this.cageCap > 0 ? 1 : 0);
    this.bellMax = UPGRADES.bell.vals[u.bell] * (this.mods.echo ? 0.5 : 1);
    this.gull.on = u.gull > 0 || !!this.mods.gull;
    this.gull.interval = u.gull > 0 ? UPGRADES.gull.vals[u.gull] : 18;
    this.gull.g.visible = this.gull.on;
  }

  _setupDay() {
    const idx = Math.min(this.day - 1, DAYS.length - 1);
    const cfg = DAYS[idx];
    const scale = Math.max(0, this.day - DAYS.length);
    this.weather = cfg.weather;
    this.wx = WEATHER[cfg.weather];
    this.mods = { ...this.perk };
    this.perk = {};
    this.basket = [];
    this.cageToday = 0;
    for (const f of this.flops) this.scene.remove(f.g);
    this.flops = [];
    for (const s of this.hut.cageSlots) for (const m of [...s.children]) s.remove(m);
    this.orders = this._genOrders();
    this.hook = { state: 'idle', fish: null, crab: null, fight: null, shockT: 0, rigT: 0, autoReel: false, st: 0 };
    this.dayT = 0;
    this.hours = HOURS.start;
    this.night = false;
    this.nightT = 0;
    this.tide = TIDE.low;
    this.waterY = this.tide;
    this.bellCd = 0;
    this.tideAnnounced = false;
    this.dayStats = { sold: 0, soldValue: 0, orders: 0, orderValue: 0, stolen: 0, stolenValue: 0, lost: 0, caged: 0, cagedValue: 0 };
    const cr = this.crane;
    cr.phi = 0.45;
    cr.phiV = cr.rV = cr.LV = 0;
    cr.r = 4;
    cr.L = 1.4;
    cr._anchor();
    Object.assign(cr.hook, { x: cr.anchor.x, y: cr.anchor.y - cr.L, z: cr.anchor.z, vx: 0, vy: 0, vz: 0 });
    this.fish.populate(false, this.mods.plenty ? 1.4 : 1);
    this.crabs.startDay(cfg, DIFFICULTY[this.diff], scale);
    this.crabs.hold = this.day === 1;
    this.firstCrabT = -1;
    this._applyUpgrades();
    this.gull.state = 'perch';
    this.gull.t = 6;
    this.gull.g.position.copy(this.gull.perch);
    this.state = 'playing';
    this.ui.screen(null);
    this.ui.hud(true);
    this.ui.banner(`第 ${this.day} 天 · ${cfg.name}`, 'day', 3.2);
    this.audio.dayStart();
    this.tut = this.day === 1 && !this.meta.tutDone ? 0 : -1;
    this.tutT = 0;
  }

  // ---------- 回调 ----------
  _wire() {
    const { crane, fish, crabs, audio, fx, ui } = this;
    crane.onSplash = (sp) => {
      const h = crane.hook;
      fx.splash(h.x, this.waterY, h.z, sp);
      audio.splash(sp);
      for (const f of fish.fish) if (f.state === 'swim' && Math.hypot(f.x - h.x, f.y - h.y, f.z - h.z) < 0.9 + sp * 0.12) fish.flee(f, h);
    };
    fish.cb.nibble = () => {
      audio.nibble();
      fx.ripple(crane.hook.x, this.waterY, crane.hook.z, 0.5, 0.5);
    };
    fish.cb.bite = (f) => {
      this.hook.state = 'bite';
      this.hook.fish = f;
      this.hook.st = 1.4;
      audio.bite();
      fx.splash(crane.hook.x, this.waterY, crane.hook.z, 1.5);
      fx.flash(crane.hook.x, this.waterY + 0.2, crane.hook.z, 0xffffff, 1.8, 0.3);
    };
    fish.cb.missed = (f) => {
      if (this.hook.fish === f) {
        this.hook.state = 'idle';
        this.hook.fish = null;
        fx.text(crane.hook.x, crane.hook.y + 0.9, crane.hook.z, '跑掉了…', 'bad');
      }
    };
    fish.cb.shock = () => this._shock();
    fish.cb.snag = (f) => {
      this.hook.fish = f;
      fx.text(f.x, f.y + 1, f.z, f.id === 'chest' ? '钩住宝箱了！' : '钩到一只旧靴子', 'good');
      this._startFight(f);
    };
    crabs.cb.appear = (c, water) => {
      audio.crabAlert();
      ui.banner(water ? `${c.lv.name} 正从水里爬上来！` : `${c.lv.name} 盯上了你的鱼篓`, 'warn');
      if (water) fx.ripple(c.x, this.waterY, c.z, 1.3, 1.3);
      if (this.tut >= 0 && this.tut < 4) this.tut = 4;
    };
    crabs.cb.emerge = (c) => {
      fx.splash(c.x, this.waterY, c.z, 2);
      audio.splash(2);
    };
    crabs.cb.atBasket = () => audio.crabAlert();
    crabs.cb.take = (c, n) => {
      const items = this._steal(n);
      c.setCarry(items, (id) => fish.display(id));
      return items;
    };
    crabs.cb.grabbed = (c) => {
      audio.grabbed();
      ui.banner(`${c.lv.name} 叼走了你的鱼！`, 'warn');
    };
    crabs.cb.stolen = (c, items) => {
      let v = 0;
      for (const it of items) v += it.value;
      this.stats.stolen += items.length;
      this.stats.stolenValue += v;
      this.dayStats.stolen += items.length;
      this.dayStats.stolenValue += v;
      audio.stolen();
      ui.banner(`${c.lv.name} 得手了，丢了 ${items.length} 条鱼`, 'warn');
      fx.text(c.x, Math.max(c.y, this.waterY) + 1.5, c.z, `−${v}`, 'bad');
    };
    crabs.cb.scared = () => {
      this.stats.scared++;
    };
  }

  _buildGull() {
    const b = new Builder();
    b.ball(0.17, '#ffffff', 0, 0, 0, 1.7, 0.9, 0.9, 1);
    b.ball(0.11, '#ffffff', 0.26, 0.12, 0, 1, 1, 1, 1);
    b.cone(0.04, 0.14, 4, '#f2a23a', 0.4, 0.11, 0, 0, 0, -Math.PI / 2);
    b.ball(0.03, '#111111', 0.31, 0.16, 0.08, 1, 1, 1, 0);
    b.ball(0.03, '#111111', 0.31, 0.16, -0.08, 1, 1, 1, 0);
    b.cone(0.08, 0.3, 4, '#c9ced6', -0.34, -0.02, 0, 0, 0, Math.PI / 2);
    const g = new THREE.Group();
    g.add(b.build(MAT.smooth));
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([0.12, 0, -0.06, 0.12, 0, 0.06, -0.1, 0, 0.75], 3));
    wg.computeVertexNormals();
    const wm = new THREE.MeshBasicMaterial({ color: 0xf4f6f8, side: THREE.DoubleSide });
    const wl = new THREE.Mesh(wg, wm), wr = new THREE.Mesh(wg, wm);
    wr.scale.z = -1;
    g.add(wl, wr);
    g.visible = false;
    this.scene.add(g);
    this.gull = { g, wl, wr, on: false, t: 0, state: 'perch', st: 0, interval: 0, target: null, perch: new THREE.Vector3(PIER.x0 + 6.9, DECK_Y + 0.95, PIER.z1 + 0.02) };
  }

  // ---------- 数值 ----------
  sellMul() {
    return this.mods.haggler ? 1.25 : 1;
  }

  itemValue(it) {
    return Math.round(it.value * this.sellMul() * (this.mods.nightowl && NIGHT_FISH[it.id] ? 1.5 : 1));
  }

  forecast() {
    const i = Math.min(this.day, DAYS.length - 1), cfg = DAYS[i], sc = Math.max(0, this.day + 1 - DAYS.length);
    const cnt = {};
    for (const l of cfg.crabs) {
      const n = CRAB_LEVELS[Math.min(5, l + sc)].name;
      cnt[n] = (cnt[n] || 0) + 1;
    }
    const list = Object.entries(cnt).map(([n, c]) => (c > 1 ? `${n}×${c}` : n)).join('、');
    return `明天：${WEATHER[cfg.weather].name}　螃蟹：${list}${cfg.boss ? '，夜里还有蟹王' : ''}`;
  }

  _genOrders() {
    const ok = SPECIES_ORDER.filter((id) => {
      const sp = SPECIES[id];
      if (sp.hazard || id === 'boot' || id === 'chest' || id === 'gold') return false;
      if (sp.bait > this.up.bait || sp.line > this.up.line) return false;
      if (sp.time === 'night' && (this.day < 3 || this.up.boom < 1)) return false;
      if (sp.zone === 'trench' && this.up.boom < 1) return false;
      return true;
    });
    const n = this.day >= 4 ? 3 : 2;
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = rndPick(ok);
      const needs = {};
      const cnt = (id) => clamp(Math.round(46 / SPECIES[id].value), 1, 4);
      needs[a] = cnt(a);
      if (rnd() < 0.55 && ok.length > 1) {
        const b = rndPick(ok.filter((x) => x !== a && SPECIES[x].zone !== SPECIES[a].zone)) || rndPick(ok.filter((x) => x !== a));
        if (b) needs[b] = Math.max(1, cnt(b) - 1);
      }
      let v = 0;
      for (const id in needs) v += SPECIES[id].value * needs[id];
      out.push({ customer: rndPick(CUSTOMERS), needs, reward: Math.round(v * 1.7 + 10), done: false });
    }
    return out;
  }

  // ---------- 主循环 ----------
  update(dt) {
    this.t += dt;
    if (this.state === 'playing') this._play(dt);
    else if (this.state === 'ending') {
      this._world(dt, false);
      this.endT -= dt;
      if (this.endT <= 0) this._market();
    } else this._world(dt, false);
    this._camera(dt);
    const amp = this.wx.amp;
    this.sky.update(this.hours, this.weather, this.camera, dt);
    if (this.flashT > 0) this.sky.hemi.intensity *= 1 + 2.5 * (this.flashT / 0.35) * (Math.random() > 0.35 ? 1 : 0.15);
    this.water.update(this.t, this.waterY, amp, this.sky.pal, this.sky.sunDir, this.scene.fog, this.sky.night);
    const lv = this.up.lantern, nt = this.sky.night;
    this.water.uni.uLamp.value.set(this.crane.anchor.x, this.crane.anchor.z, lv ? [3.6, 5.2, 7][lv - 1] : 2.4, nt * (lv ? [0.2, 0.3, 0.4][lv - 1] : 0.1));
    this.terrain.update(this.t);
    this.scenery.update(this.t, dt, nt, this.waterY, amp);
    this.hut.update(this.t, dt, nt, this.waterY, amp);
    this.crane.setLamp(lv, nt);
    this.fx.update(dt, this.waterY, this.rain);
    this.audio.update(dt, { rain: this.rain, storm: this.weather === 'storm' ? 1 : 0, night: this.night });
    this._tag();
    this.ui.update(this, dt);
  }

  // 非游玩状态下的世界动画
  _world(dt, playing) {
    const cr = this.crane;
    cr.update(dt, { swing: 0, trolley: 0, lower: false, raise: false, ropeSpeed: playing ? null : -1.2 }, { waterY: this.waterY, t: this.t, look: null });
    const fe = this.fishEnv;
    fe.waterY = this.waterY;
    fe.hookActive = false;
    fe.night = this.night;
    this.fish.update(dt, this.t, fe);
    this._ambient(dt);
  }

  _ambient(dt) {
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.28;
      this.fx.smoke(this.hut.chimney.x, this.hut.chimney.y, this.hut.chimney.z);
    }
    this.rain = damp(this.rain, this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.6 : 0, 1.2, dt);
    if (this.weather === 'storm' && this.state !== 'title') {
      this.lightT -= dt;
      this.flashT = Math.max(0, this.flashT - dt);
      if (this.lightT <= 0) {
        this.lightT = rnd(7, 14);
        this.flashT = 0.35;
        this.audio.burst(1.6, { freq: 220, to: 60, vol: 0.35 });
      }
    }
  }

  _play(dt) {
    const inp = this.input;
    if (inp.pressed('pause')) return this.togglePause();
    if (inp.pressed('codex')) return this.toggleCodex();
    if (inp.pressed('mute')) return this.cycleSound();
    if (inp.pressed('camreset')) Object.assign(this.cam, { yaw: 0.12, pitch: 0.52, dist: 23 });

    this.dayT += dt / DAY_LEN;
    if (this.dayT >= 1) return this._endDay();
    const hours = HOURS.start + (HOURS.end - HOURS.start) * this.dayT;
    const wasNight = this.night;
    this.hours = hours;
    this.night = hours >= HOURS.night;
    this.nightT = this.night ? ((hours - HOURS.night) / (HOURS.end - HOURS.night)) * NIGHT_LEN : 0;
    const tp = this.mods.lowtide ? 0 : clamp(this.dayT / 0.72, 0, 1);
    this.tide = lerp(TIDE.low, TIDE.high, 0.5 - 0.5 * Math.cos(Math.PI * tp));
    this.waterY = this.tide;
    if (!this.tideAnnounced && this.tide > 0.3) {
      this.tideAnnounced = true;
      this.ui.banner('涨潮了！螃蟹会从水里爬上栈桥', 'warn');
      this.audio.tide();
    }
    if (this.night && !wasNight) {
      this.ui.banner('入夜了——夜鱼出现，螃蟹也更活跃', 'night', 3.4);
      this.audio.night();
      this.fish.setTargets(true, this.mods.plenty ? 1.4 : 1);
    }

    if (inp.pressed('sell')) this.sell(false);
    for (let i = 0; i < 3; i++) if (inp.pressed('o' + (i + 1))) this.deliver(i);
    if (inp.pressed('bell')) this.ringBell();

    this._crane(dt);
    this._fish(dt);
    this._crabs(dt);
    this._flops(dt);
    this._gull(dt);
    this._ambient(dt);
    this._tutorial(dt);

    if (this.bellCd > 0) this.bellCd -= dt;
    if (this.firstCrabT > 0) {
      this.firstCrabT -= dt;
      if (this.firstCrabT <= 0) {
        this.crabs.hold = false;
        this.crabs.timer = 0;
      }
    }
    if (this.basket.length >= this.basketCap && this.tut < 0) this.ui.hint('鱼篓满了——按 <kbd>E</kbd> 卖鱼');
    else if (this.tut < 0) this.ui.hint('');
  }

  // ---------- 吊机 ----------
  _crane(dt) {
    const hk = this.hook, cr = this.crane, inp = this.input;
    const ctl = { swing: 0, trolley: 0, lower: false, raise: false, ropeSpeed: null };
    let swingMul = 1;
    let winchMul = UPGRADES.winch.vals[this.up.winch];
    if (hk.rigT > 0) hk.rigT -= dt;
    if (hk.state === 'fight') ctl.ropeSpeed = this._fight(dt);
    else if (hk.state === 'shock') {
      hk.shockT -= dt;
      if (hk.shockT <= 0) hk.state = 'idle';
    } else {
      ctl.swing = inp.x;
      ctl.trolley = inp.y;
      ctl.lower = inp.down('lower') && hk.rigT <= 0;
      ctl.raise = inp.down('raise');
      if (hk.autoReel) {
        ctl.ropeSpeed = -CRANE.raise * winchMul * 1.4;
        ctl.lower = false;
        if (cr.L <= CRANE.lMin + 0.35) hk.autoReel = false;
      }
      if (hk.state === 'fish') {
        swingMul = 0.85;
        winchMul *= 0.9;
      } else if (hk.state === 'crab') {
        swingMul = 0.8;
        winchMul *= 0.8;
      }
      if (hk.state === 'bite' && inp.pressed('raise')) this._startFight(hk.fish);
    }
    cr.bait.visible = hk.rigT <= 0 && hk.state !== 'fish' && hk.state !== 'crab';
    cr.update(dt, ctl, { waterY: this.waterY, winchMul, swingMul, t: this.t, look: this._look() });
  }

  // 猫的视线：先看螃蟹，否则看钩子
  _look() {
    let best = null, bd = 1e9;
    for (const c of this.crabs.crabs) {
      if (!c.active) continue;
      const d = Math.hypot(c.x - PIVOT.x, c.z - PIVOT.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    if (best) _v.set(best.x, best.y + 0.4, best.z);
    else _v.set(this.crane.hook.x, Math.max(this.crane.hook.y, this.waterY), this.crane.hook.z);
    this.crane.rot.worldToLocal(_v);
    _v.y -= 0.14;
    _v.z -= 0.7;
    return _v;
  }

  _startFight(f) {
    const sp = f.sp;
    const over = sp.weight / UPGRADES.line.vals[this.up.line];
    this.fish.hook(f);
    this.hook.state = 'fight';
    this.hook.fight = { tension: 0.45, stamina: sp.stamina, max: sp.stamina, phase: 'rest', phaseT: rnd(0.5, 1.0), slack: 0, snap: 0, dir: rnd(TAU), over };
    if (this.tut === 1 || this.tut === 2) this.tut = 2;
    if (over > 1.35) this._lose('snap');
    else if (over > 1.02) this.ui.tip(`线太细了，${sp.name}拉起来很吃力`, 2.2);
  }

  _fight(dt) {
    const hk = this.hook, F = hk.fight, f = hk.fish, sp = f.sp, h = this.crane.hook;
    const reel = this.input.down('raise');
    const winch = UPGRADES.winch.vals[this.up.winch];
    F.phaseT -= dt;
    if (F.phaseT <= 0) {
      if (F.phase === 'rest') {
        F.phase = 'warn';
        F.phaseT = 0.5;
      } else if (F.phase === 'warn') {
        F.phase = 'run';
        F.phaseT = rnd(sp.runLen[0], sp.runLen[1]);
        F.dir = Math.atan2(h.z - PIVOT.z, h.x - PIVOT.x) + rnd(-0.9, 0.9);
      } else {
        F.phase = 'rest';
        F.phaseT = rnd(sp.run[0], sp.run[1]) * 0.55;
      }
    }
    let rope = 0;
    if (reel) {
      const k = F.phase === 'run' ? 2.2 : F.phase === 'warn' ? 1.3 : 1;
      F.tension += (0.34 + 0.5 * sp.pull * k) * F.over * dt;
      rope = (-CRANE.raise * winch * 0.9) / (0.6 + sp.weight * 0.12);
    } else F.tension -= (F.phase === 'run' ? 0.16 : 0.5) * dt;
    if (F.phase === 'run') {
      rope += (reel ? 0.25 : 1) * (0.7 + 1.4 * sp.pull);
      const pull = (2 + 9 * sp.pull) * dt;
      h.vx += Math.cos(F.dir) * pull;
      h.vz += Math.sin(F.dir) * pull;
    }
    F.tension = clamp(F.tension, 0, 1.08);
    if (F.tension > 0.2 && F.tension < 0.82) F.stamina -= dt * (F.tension > 0.5 && F.tension < 0.7 ? 1.5 : 1);
    if (F.tension < 0.14) {
      F.slack += dt;
      if (F.slack > 2.4) {
        this._lose('escape');
        return 0;
      }
    } else F.slack = Math.max(0, F.slack - dt * 0.7);
    if (F.tension > 0.93) {
      F.snap += dt;
      if (F.snap > 0.6) {
        this._lose('snap');
        return 0;
      }
    } else F.snap = Math.max(0, F.snap - dt * 0.6);
    this.reelT = (this.reelT || 0) - dt;
    if (reel && this.reelT <= 0) {
      this.audio.reel();
      this.reelT = 0.07;
    }
    this.warnT = (this.warnT || 0) - dt;
    if (F.tension > 0.88 && this.warnT <= 0) {
      this.audio.warn();
      this.warnT = 0.14;
    }
    if (F.stamina <= 0) {
      this._landed();
      return -CRANE.raise * winch * 1.4;
    }
    return rope;
  }

  _lose(kind) {
    const hk = this.hook, f = hk.fish, h = this.crane.hook;
    const over = hk.fight ? hk.fight.over : 1;
    if (f.managed !== false) this.fish.flee(f, h);
    else this.scene.remove(f.g);
    hk.state = 'idle';
    hk.fish = null;
    hk.fight = null;
    if (kind === 'snap') {
      this.audio.snap();
      hk.rigT = 2.5;
      this.stats.lost++;
      this.dayStats.lost++;
      this.fx.text(h.x, h.y + 0.9, h.z, over > 1.02 ? '线太细，断了！' : '线断了！', 'bad');
      this.fx.burst(h.x, h.y, h.z, '#efe2b8', 8, 2);
    } else {
      this.audio.escape();
      this.fx.text(h.x, h.y + 0.9, h.z, '脱钩了…', 'bad');
    }
  }

  _landed() {
    const hk = this.hook, f = hk.fish;
    if (f.managed !== false) this.fish.land(f);
    hk.state = 'fish';
    hk.fight = null;
    hk.autoReel = true;
    this.audio.land();
    this.fx.text(f.x, f.y + 1, f.z, `${f.sp.name} 上钩！`, 'good');
    this.stats.caught++;
    this.meta.codex[f.id] = true;
    if (!this.stats.biggest || f.value > this.stats.biggest.value) this.stats.biggest = { id: f.id, value: f.value };
    if (this.tut === 2) this.tut = 3;
  }

  _shock() {
    const hk = this.hook, h = this.crane.hook;
    if (hk.state === 'shock') return;
    this.audio.shock();
    this.fx.flash(h.x, h.y, h.z, 0x9fe8ff, 3, 0.5);
    this.fx.burst(h.x, h.y, h.z, '#bff0ff', 14, 3);
    this.fx.text(h.x, h.y + 0.9, h.z, '被水母电到了！', 'bad');
    if (hk.fish) {
      if (hk.fish.managed !== false) this.fish.flee(hk.fish, h);
      else this.scene.remove(hk.fish.g);
      hk.fish = null;
      hk.fight = null;
      this.stats.lost++;
      this.dayStats.lost++;
    }
    hk.state = 'shock';
    hk.shockT = 2.6;
  }

  // ---------- 鱼 ----------
  _fish(dt) {
    const hk = this.hook, h = this.crane.hook, cr = this.crane, fe = this.fishEnv;
    fe.waterY = this.waterY;
    fe.hookActive = (hk.state === 'idle' && hk.rigT <= 0) || hk.state === 'bite';
    fe.bait = this.up.bait;
    fe.biteMul = this.wx.bite * (this.mods.lucky ? 1.6 : 1);
    fe.noticeMul = 1 + 0.2 * this.up.lantern * this.sky.night;
    fe.night = this.night;
    if (hk.fish) {
      hk.fish.hx = h.x;
      hk.fish.hy = h.y;
      hk.fish.hz = h.z;
      if (hk.fish.managed === false) this.fish._poseHeld(hk.fish, dt, this.t);
      else if (hk.state === 'bite' && hk.fish.state !== 'bite') {
        hk.state = 'idle';
        hk.fish = null;
      }
    }
    // 保险：钩子没在搏鱼却还挂着一条"上钩"的鱼时，放它走
    const eng = this.fish.engaged;
    if (eng && eng.state === 'hooked' && hk.state !== 'fight') {
      this.fish.flee(eng, h);
      if (hk.fish === eng) {
        hk.fish = null;
        hk.fight = null;
        if (hk.state === 'fish' || hk.state === 'bite') hk.state = 'idle';
      }
    }
    this.fish.update(dt, this.t, fe);
    if (cr.inWater && hk.state === 'idle') {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubbleT = rnd(0.25, 0.6);
        this.fx.bubble(h.x, h.y, h.z);
      }
    }
    if (hk.state === 'fish' && !hk.autoReel) {
      const hy = h.y - DECK_Y;
      if (Math.hypot(h.x - BASKET.x, h.z - BASKET.z) < BASKET.r * 1.05 && hy > 0.1 && hy < 1.5 && (this.input.down('lower') || h.vy < -0.3 || cr.grounded)) this._deposit();
    }
  }

  _deposit() {
    const hk = this.hook, f = hk.fish, sp = f.sp, need = sp.puff ? 2 : 1;
    let used = 0;
    for (const it of this.basket) used += it.slots || 1;
    if (used + need > this.basketCap) {
      this.ui.tip('鱼篓满了！按 E 卖鱼');
      this.audio.deny();
      return;
    }
    this.basket.push({ id: f.id, value: f.value, slots: need });
    if (f.managed !== false) this.fish.remove(f);
    else this.scene.remove(f.g);
    hk.state = 'idle';
    hk.fish = null;
    this.audio.plop();
    this.fx.burst(BASKET.x, DECK_Y + 0.95, BASKET.z, '#bfe6f7', 6, 1.6);
    this.fx.text(BASKET.x, DECK_Y + 1.5, BASKET.z, `${sp.name} +${this.itemValue(this.basket[this.basket.length - 1])}`, 'good');
    if (this.tut === 3) this.tut = 5;
    if (this.crabs.hold && this.firstCrabT < 0) this.firstCrabT = 3.5;
  }

  // ---------- 螃蟹 ----------
  _crabs(dt) {
    const h = this.crane.hook, hk = this.hook, ce = this.crabEnv;
    ce.waterY = this.waterY;
    ce.tide = this.tide;
    ce.hook.x = h.x;
    ce.hook.y = h.y;
    ce.hook.z = h.z;
    ce.hook.waterY = this.waterY;
    ce.basket = this.basket.length;
    ce.night = this.night;
    ce.nightT = this.nightT;
    ce.crabMul = this.wx.crab * (this.mods.lazy ? 0.75 : 1);
    this.crabs.update(dt, this.t, ce);
    const lowering = this.input.down('lower');
    for (const c of this.crabs.crabs) {
      if (c.state === 'hooked') {
        c.poseHooked(h.x, h.y - 1.1, h.z, dt, this.t);
        continue;
      }
      if (!c.active) continue;
      const d = Math.hypot(h.x - c.x, h.z - c.z), hy = h.y - c.y;
      if (c.state === 'stunned') {
        if (hk.state === 'idle' && this.cageCap > 0 && this.cageToday < this.cageCap && d < 0.8 * c.lv.size && hy > 0.05 && hy < 1.0 && (lowering || h.vy < -0.3)) {
          c.state = 'hooked';
          c.clearCarry();
          c.emoteSprite.visible = false;
          hk.state = 'crab';
          hk.crab = c;
          this.audio.bonk();
          this.fx.text(c.x, c.y + 1.4, c.z, '钩起来了！', 'good');
        }
        continue;
      }
      if (d < 0.62 * c.lv.size + 0.14 && hy > 0.05 && hy < 0.95 && (h.vy < -0.6 || lowering || Math.hypot(h.vx, h.vz) > 2.5)) this._bonk(c);
    }
    if (hk.state === 'crab') {
      const hy = h.y - DECK_Y;
      if (Math.hypot(h.x - CAGE.x, h.z - CAGE.z) < CAGE.r + 0.2 && hy > 0.1 && hy < 1.6 && (lowering || h.vy < -0.3 || this.crane.grounded)) this._cage();
    }
  }

  _bonk(c) {
    const h = this.crane.hook;
    const res = c.bonk();
    if (!res) return;
    if (c.carry.length) this._dropFish(c);
    this.stats.bonks++;
    if (res === 'helmet') this.audio.clang();
    else this.audio.bonk();
    this.fx.burst(c.x, c.y + 0.5, c.z, res === 'helmet' ? '#c9ced6' : '#ffd75a', 14, 3.2);
    this.fx.flash(c.x, c.y + 0.5, c.z, 0xfff2b0, 2.6, 0.3);
    this.fx.text(c.x, c.y + 1.5, c.z, res === 'helmet' ? '哐当！' : '砰！', 'bonk');
    this.fx.shake = 0.45;
    h.vy = 3.2;
    if (this.tut === 4) this.tut = 5;
  }

  _cage() {
    const hk = this.hook, c = hk.crab;
    const v = Math.round(c.lv.value * (this.mods.crabfeast ? 1.5 : 1));
    this.coins += v;
    this.stats.caged++;
    this.stats.earned += v;
    this.dayStats.caged++;
    this.dayStats.cagedValue += v;
    this.cageToday++;
    const slot = this.hut.cageSlots[(this.cageToday - 1) % this.hut.cageSlots.length];
    slot.add(c.g);
    c.g.position.set(0, 0, 0);
    c.g.rotation.set(0, rnd(TAU), 0);
    c.g.scale.multiplyScalar(0.42);
    c.g.visible = true;
    c.inner.rotation.z = 0;
    c.inner.position.y = 0;
    c.state = 'caged';
    hk.state = 'idle';
    hk.crab = null;
    this.audio.caged();
    this.audio.coin();
    this.fx.text(CAGE.x, DECK_Y + 1.7, CAGE.z, `活捉${c.lv.name} +${v}`, 'gold');
    this.ui.coinPulse();
  }

  _steal(n) {
    const sorted = [...this.basket].sort((a, b) => b.value - a.value);
    const items = sorted.slice(0, n);
    this.basket = this.basket.filter((it) => !items.includes(it));
    return items;
  }

  _dropFish(c) {
    const items = c.takeCarry();
    items.forEach((it, i) => {
      const g = this.fish.display(it.id);
      g.scale.setScalar(1.0);
      this.scene.add(g);
      const x = clamp(c.x + rnd(-0.4, 0.4), PIER.x0 + 0.3, BASKET.x - 1.2), z = clamp(c.z + rnd(-0.3, 0.3), PIER.z0 + 0.2, PIER.z1 - 0.2);
      this.flops.push({ item: it, g, x, z, y: surfaceY(x, z), t: 0, ph: rnd(TAU) });
      this.fx.text(x, DECK_Y + 1.2, z, `${SPECIES[it.id].name} 掉地上了`, 'good');
    });
  }

  _flops(dt) {
    const h = this.crane.hook, hk = this.hook;
    for (let i = this.flops.length - 1; i >= 0; i--) {
      const fl = this.flops[i];
      fl.t += dt;
      const hop = Math.abs(Math.sin(fl.t * 9 + fl.ph)) * 0.14 * Math.max(0, 1 - fl.t / 8);
      fl.g.position.set(fl.x, fl.y + 0.14 + hop, fl.z);
      fl.g.rotation.set(0, fl.ph, Math.PI / 2 + Math.sin(fl.t * 22 + fl.ph) * 0.5);
      if (hk.state === 'idle' && Math.hypot(h.x - fl.x, h.z - fl.z) < 0.8 && h.y - fl.y > 0 && h.y - fl.y < 1.05 && (this.input.down('lower') || h.vy < -0.3 || this.crane.grounded)) {
        hk.state = 'fish';
        hk.fish = { id: fl.item.id, sp: SPECIES[fl.item.id], value: fl.item.value, size: fl.item.size || 1, g: fl.g, tail: fl.g.children[1] || null, segs: null, phase: fl.ph, state: 'held', managed: false, hx: h.x, hy: h.y, hz: h.z, puff: 0 };
        fl.g.scale.setScalar(1.5);
        hk.autoReel = true;
        this.audio.land();
        this.flops.splice(i, 1);
      } else if (fl.t > 8) {
        this.fx.text(fl.x, DECK_Y + 1, fl.z, '鱼跳回海里了', 'bad');
        this.audio.escape();
        this.stats.lost++;
        this.dayStats.lost++;
        this.scene.remove(fl.g);
        this.flops.splice(i, 1);
      }
    }
  }

  _gull(dt) {
    const g = this.gull;
    if (!g.on) return;
    const flap = Math.sin(this.t * 16) * 0.6;
    if (g.state === 'perch') {
      g.wl.rotation.x = -0.9;
      g.wr.rotation.x = 0.9;
      g.g.rotation.y = -0.6;
      g.t -= dt;
      if (g.t <= 0) {
        let best = null, bd = 3.6;
        for (const c of this.crabs.crabs) {
          if (c.state !== 'walk' && c.state !== 'grab' && c.state !== 'carry') continue;
          const d = Math.hypot(c.x - BASKET.x, c.z - BASKET.z);
          if (d < bd) {
            bd = d;
            best = c;
          }
        }
        if (best) {
          g.state = 'swoop';
          g.target = best;
          g.st = 0.45;
          this.audio.gull();
        } else g.t = 0.5;
      }
    } else if (g.state === 'swoop' || g.state === 'return') {
      g.wl.rotation.x = -flap;
      g.wr.rotation.x = flap;
      g.st -= dt;
      const c = g.target;
      const dur = g.state === 'swoop' ? 0.45 : 0.6;
      const k = clamp(1 - g.st / dur, 0, 1);
      const tx = g.state === 'swoop' ? c.x : g.perch.x, ty = (g.state === 'swoop' ? c.y + 0.7 : g.perch.y) + Math.sin(k * Math.PI) * 1.2, tz = g.state === 'swoop' ? c.z : g.perch.z;
      g.g.position.lerp(_v.set(tx, ty, tz), Math.min(1, dt * 14));
      g.g.rotation.y = Math.atan2(-(tz - g.g.position.z), tx - g.g.position.x);
      if (g.st <= 0) {
        if (g.state === 'swoop') {
          if (c.active) {
            const had = c.carry.length;
            const res = c.bonk();
            if (had) this._dropFish(c);
            this.fx.burst(c.x, c.y + 0.5, c.z, '#ffffff', 8, 2.4);
            this.fx.text(c.x, c.y + 1.5, c.z, '啄！', 'bonk');
            if (res) this.audio.bonk();
          }
          g.state = 'return';
          g.st = 0.6;
          g.t = g.interval;
        } else {
          g.state = 'perch';
          g.g.position.copy(g.perch);
        }
      }
    }
  }

  ringBell() {
    if (this.bellCd > 0) {
      this.audio.deny();
      return;
    }
    this.bellCd = this.bellMax;
    this.hut.ringBell();
    this.audio.bell();
    this.fx.ringBell(BELL.x, DECK_Y + 2, BELL.z);
    const h = this.crane.hook;
    for (const c of this.crabs.crabs) {
      if (!c.active) continue;
      const had = c.carry.length;
      if (c.scare()) {
        if (had) this._dropFish(c);
        this.stats.scared++;
      }
    }
    for (const f of this.fish.fish) {
      if ((f.state === 'swim' || f.state === 'curious' || f.state === 'nibble') && Math.hypot(f.x - h.x, f.z - h.z) < 4.5) this.fish.flee(f, h);
    }
    if (this.tut === 4) this.tut = 5;
  }

  // ---------- 买卖 ----------
  sell(silent) {
    if (!this.basket.length) {
      if (!silent) {
        this.audio.deny();
        this.ui.tip('鱼篓是空的');
      }
      return 0;
    }
    let v = 0;
    for (const it of this.basket) v += this.itemValue(it);
    this.coins += v;
    this.stats.earned += v;
    this.dayStats.sold += this.basket.length;
    this.dayStats.soldValue += v;
    this.basket = [];
    if (!silent) {
      this.audio.coin();
      this.fx.text(BASKET.x, DECK_Y + 1.7, BASKET.z, `卖出 +${v}`, 'gold');
      this.ui.coinPulse();
      if (this.tut === 5) this.tutT = 99;
    }
    return v;
  }

  deliver(i) {
    const o = this.orders[i];
    if (!o || o.done) return;
    const have = {};
    for (const it of this.basket) have[it.id] = (have[it.id] || 0) + 1;
    const miss = Object.keys(o.needs).filter((id) => (have[id] || 0) < o.needs[id]);
    if (miss.length) {
      this.audio.deny();
      this.ui.tip(`${o.customer}的订单还差：${miss.map((id) => `${SPECIES[id].name}×${o.needs[id] - (have[id] || 0)}`).join('、')}`);
      return;
    }
    for (const id in o.needs) {
      let n = o.needs[id];
      this.basket = this.basket.filter((it) => !(it.id === id && n-- > 0));
    }
    const v = Math.round(o.reward * this.sellMul());
    this.coins += v;
    this.stats.earned += v;
    this.stats.orders++;
    this.dayStats.orders++;
    this.dayStats.orderValue += v;
    o.done = true;
    this.audio.order();
    this.ui.banner(`${o.customer}：订单完成 +${v}`, 'good');
    this.ui.coinPulse();
  }

  buy(key) {
    const u = UPGRADES[key], lv = this.up[key];
    if (!u || lv >= u.cost.length || this.coins < u.cost[lv]) {
      this.audio.deny();
      return;
    }
    this.coins -= u.cost[lv];
    this.up[key]++;
    this.audio.buy();
    this._applyUpgrades();
    this._save();
    this.ui.showMarket(this);
  }

  // ---------- 收工 ----------
  _endDay() {
    if (this.state !== 'playing') return;
    this.state = 'ending';
    this.endT = 1.9;
    this.ui.hint('');
    this.ui.banner('收工！', 'day', 1.8);
    this.sell(true);
    this.crabs.clear();
    this.fish.clear();
    for (const f of this.flops) this.scene.remove(f.g);
    this.flops = [];
    this.hook.state = 'idle';
    this.hook.fish = null;
    this.hook.crab = null;
    this.hook.fight = null;
  }

  endDayEarly() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.screen(null);
    this._endDay();
  }

  _market() {
    this.state = 'market';
    if (!this.endless && this.day >= DAYS.length) return this._finish();
    this._save();
    this.ui.showMarket(this);
  }

  nextDay() {
    if (this.state !== 'market') return;
    if (!this.endless && this.day >= DAYS.length) return this._finish();
    this.day++;
    const keys = Object.keys(PERKS);
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    keys.length = 3;
    this.state = 'perk';
    this.ui.showPerks(keys);
  }

  pickPerk(key) {
    if (this.state !== 'perk') return;
    this.perk = { [key]: true };
    this.audio.buy();
    this._setupDay();
  }

  _finish() {
    const win = this.coins >= this.debt;
    this.state = 'ended';
    if (this.coins > this.meta.best) this.meta.best = this.coins;
    this._saveMeta();
    this._clearSave();
    if (win) this.audio.win();
    else this.audio.lose();
    this.ui.hud(false);
    this.ui.showEnd(this, win);
  }

  continueEndless() {
    if (this.state !== 'ended') return;
    this.endless = true;
    this.state = 'market';
    this._save();
    this.ui.showMarket(this);
  }

  restart() {
    this._clearSave();
    this.crabs.clear();
    this.fish.clear();
    for (const f of this.flops) this.scene.remove(f.g);
    this.flops = [];
    for (const s of this.hut.cageSlots) for (const m of [...s.children]) s.remove(m);
    this.state = 'title';
    this.ui.showTitle(this.meta, this.loadSave());
  }

  // ---------- 杂项 ----------
  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.overlay = null;
      this.ui.showPause();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.screen(null);
    }
  }

  toggleCodex() {
    if (this.overlay === 'codex') {
      const from = this.overlayFrom;
      this.overlay = null;
      this.ui.screen(from === 'title' ? 'title' : from === 'paused' ? 'pause' : null);
      if (from === 'playing') this.state = 'playing';
      return;
    }
    if (this.state !== 'playing' && this.state !== 'paused' && this.state !== 'title') return;
    this.overlay = 'codex';
    this.overlayFrom = this.state;
    if (this.state === 'playing') this.state = 'paused';
    this.ui.showCodex(this.meta);
  }

  cycleSound() {
    this.meta.sound = (this.meta.sound + 1) % 3;
    this.audio.setMode(this.meta.sound);
    this.ui.setSound(this.meta.sound);
    this._saveMeta();
  }

  _tutorial(dt) {
    if (this.tut < 0) return;
    const hk = this.hook, cr = this.crane, ui = this.ui;
    const K = (k) => `<kbd>${k}</kbd>`;
    switch (this.tut) {
      case 0:
        ui.hint(`${K('A')}${K('D')} 转动吊臂，${K('W')}${K('S')} 伸缩，把钩子移到鱼群上方`);
        if (cr.inWater) this.tut = 1;
        break;
      case 1:
        if (hk.state === 'bite' || hk.state === 'fight') this.tut = 2;
        else ui.hint(`按住 ${K('空格')} 放线，把钩子沉到鱼的深度，等它咬钩`);
        break;
      case 2:
        if (hk.state === 'bite') ui.hint(`咬钩了！马上按 ${K('↑')} 或 ${K('Shift')} 提竿`);
        else if (hk.state === 'fight') ui.hint(`按住 ${K('↑')} 收线，松开放线。让指针留在绿色区，别进红色`);
        else if (hk.state === 'fish') this.tut = 3;
        else this.tut = 1;
        break;
      case 3:
        ui.hint(`把鱼吊到左边的鱼篓上方，按住 ${K('空格')} 放下去`);
        if (this.basket.length) this.tut = 5;
        break;
      case 4:
        ui.hint(`螃蟹来了！把钩子砸到它头上，或者按 ${K('F')} 敲铃吓退它`);
        break;
      case 5:
        this.tutT += dt;
        ui.hint(`按 ${K('E')} 卖掉整篓鱼。攒够金币还给债主，渔屋就是你的了`);
        if (this.tutT > 10) {
          this.tut = -1;
          this.meta.tutDone = true;
          this._saveMeta();
          ui.hint('');
        }
        break;
      default:
        break;
    }
  }

  _tag() {
    if (this.state !== 'playing') return this.ui.tag('');
    const h = this.crane.hook, hk = this.hook;
    let text = '', cls = '';
    if (hk.state === 'bite') {
      text = '提竿！↑';
      cls = 'alert';
    } else if (hk.state === 'idle' && this.crane.inWater) {
      const e = this.fish.engaged;
      text = e && e.state === 'curious' ? `${e.sp.name} 在试探…` : `钩深 ${(this.waterY - h.y).toFixed(1)} 米`;
    } else if (hk.state === 'fish' && hk.autoReel) text = hk.fish.sp.name;
    if (!text) return this.ui.tag('');
    const p = toScreen(this.camera, h.x, h.y + 0.5, h.z, window.innerWidth, window.innerHeight);
    if (p.behind) return this.ui.tag('');
    this.ui.tag(text, p.x, p.y, cls);
  }

  _camera(dt) {
    const c = this.cam, h = this.crane.hook;
    let yaw = c.yaw, pitch = c.pitch, dist = c.dist, fy = c.base.y;
    if (this.state === 'title') {
      yaw = 0.42 * Math.sin(this.t * 0.13) + 0.1;
      pitch = 0.27;
      dist = 20;
      fy = 2.4;
    } else if (this.state !== 'playing' && this.state !== 'ending') {
      pitch = 0.4;
      dist = 22;
      fy = 1.2;
    }
    const k = this.state === 'playing' || this.state === 'ending' ? 0.3 : 0;
    c.focus.x = damp(c.focus.x, lerp(c.base.x + (this.state === 'title' ? -4.5 : 0), clamp(h.x, -13, 14), k), 2.5, dt);
    c.focus.y = damp(c.focus.y, fy, 2, dt);
    c.focus.z = damp(c.focus.z, lerp(c.base.z, clamp(h.z, -13, 1), k), 2.5, dt);
    const cp = Math.cos(pitch), sp = Math.sin(pitch), sh = this.fx.shake;
    this.camera.position.set(
      c.focus.x + Math.sin(yaw) * cp * dist + (Math.random() - 0.5) * sh * 0.5,
      c.focus.y + sp * dist + (Math.random() - 0.5) * sh * 0.5,
      c.focus.z + Math.cos(yaw) * cp * dist
    );
    this.camera.lookAt(c.focus);
  }
}
