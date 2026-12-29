// 全部音效用 Web Audio 现场合成，不依赖任何音频文件
const MOTIFS = [
  [0, -1, 2, -1, 4, 2, -1, 1, 0, -1, -1, 2, 4, -1, 2, -1],
  [4, -1, 2, 4, -1, 2, 0, -1, 1, 2, -1, 0, -1, -1, 2, -1],
  [0, 2, 4, -1, 2, -1, 0, -1, 4, -1, 2, -1, 1, -1, 0, -1],
  [-1, -1, 0, 2, -1, 4, 2, -1, -1, 0, -1, 2, 0, -1, -1, -1],
];
const SCALE = [0, 2, 4, 7, 9];

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.mode = 0; // 0 全部，1 关音乐，2 静音
    this.nextBeat = 0;
    this.beat = 0;
    this.motif = 0;
    this.t = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    this.music.connect(this.master);
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.ocean = this._loop('lowpass', 520, 0.14);
    this.rain = this._loop('highpass', 2600, 0);
    this.wind = this._loop('bandpass', 380, 0);
    this.ready = true;
    this.nextBeat = ctx.currentTime + 0.4;
  }

  _loop(type, freq, vol) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
    return { g, f };
  }

  setMode(m) {
    this.mode = m;
    if (!this.ready) return;
    this.master.gain.setTargetAtTime(m === 2 ? 0 : 0.9, this.ctx.currentTime, 0.05);
    this.music.gain.setTargetAtTime(m === 0 ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, to = null, at = 0, attack = 0.006, bus = null } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  burst(dur, { type = 'lowpass', freq = 1000, to = null, vol = 0.3, at = 0, q = 0.7 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.03);
  }

  click() { this.tone(660, 0.05, { type: 'triangle', vol: 0.1 }); }
  nibble() { this.tone(720, 0.05, { vol: 0.12, to: 600 }); }
  bite() {
    this.tone(520, 0.12, { vol: 0.26, to: 980 });
    this.tone(1320, 0.26, { type: 'triangle', vol: 0.18, at: 0.05 });
  }
  splash(str = 2) { this.burst(0.42, { freq: 1500, to: 300, vol: Math.min(0.4, 0.1 + str * 0.03) }); }
  plop() {
    this.tone(320, 0.14, { vol: 0.3, to: 140 });
    this.tone(880, 0.08, { type: 'triangle', vol: 0.1, at: 0.05 });
  }
  reel() { this.burst(0.022, { type: 'highpass', freq: 3200, vol: 0.05 }); }
  warn() { this.tone(1050, 0.07, { type: 'square', vol: 0.06 }); }
  snap() {
    this.tone(700, 0.3, { type: 'sawtooth', vol: 0.22, to: 90 });
    this.burst(0.12, { type: 'highpass', freq: 2000, vol: 0.2 });
  }
  escape() { this.tone(500, 0.26, { vol: 0.18, to: 220 }); }
  bonk() {
    this.tone(190, 0.22, { vol: 0.5, to: 55 });
    this.burst(0.08, { freq: 900, vol: 0.35 });
    this.tone(950, 0.09, { type: 'triangle', vol: 0.16, to: 1500, at: 0.03 });
  }
  clang() {
    this.tone(1250, 0.3, { type: 'square', vol: 0.1, to: 1180 });
    this.tone(1870, 0.22, { vol: 0.12 });
  }
  bell() {
    for (const at of [0, 0.24]) {
      [[880, 0.3], [1320, 0.18], [2217, 0.12], [2960, 0.06]].forEach(([f, v]) => this.tone(f, 1.7, { vol: v, at }));
    }
  }
  coin() {
    this.tone(988, 0.07, { type: 'square', vol: 0.08 });
    this.tone(1319, 0.22, { type: 'square', vol: 0.08, at: 0.07 });
  }
  crabAlert() {
    for (let i = 0; i < 3; i++) this.tone(1250, 0.04, { type: 'triangle', vol: 0.16, at: i * 0.09 });
  }
  grabbed() {
    this.tone(520, 0.2, { type: 'sawtooth', vol: 0.14, to: 330 });
    this.tone(330, 0.3, { type: 'sawtooth', vol: 0.14, to: 196, at: 0.2 });
  }
  stolen() {
    this.tone(392, 0.22, { type: 'triangle', vol: 0.2, to: 294 });
    this.tone(294, 0.42, { type: 'triangle', vol: 0.2, to: 196, at: 0.22 });
  }
  order() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.26, { type: 'triangle', vol: 0.2, at: i * 0.08 }));
  }
  buy() {
    [784, 1047, 1319].forEach((f, i) => this.tone(f, i === 2 ? 0.22 : 0.08, { type: 'triangle', vol: 0.18, at: i * 0.08 }));
  }
  deny() { this.tone(170, 0.16, { type: 'square', vol: 0.09 }); }
  land() {
    this.tone(784, 0.1, { type: 'triangle', vol: 0.2 });
    this.tone(1175, 0.26, { type: 'triangle', vol: 0.2, at: 0.1 });
  }
  caged() {
    this.tone(660, 0.1, { type: 'triangle', vol: 0.2 });
    this.tone(880, 0.2, { type: 'triangle', vol: 0.2, at: 0.1 });
  }
  shock() {
    this.tone(95, 0.45, { type: 'sawtooth', vol: 0.2, to: 70 });
    this.burst(0.4, { type: 'bandpass', freq: 1800, vol: 0.12, q: 2 });
  }
  gull() {
    this.tone(1500, 0.18, { vol: 0.14, to: 950 });
    this.tone(1450, 0.2, { vol: 0.12, to: 900, at: 0.22 });
  }
  tide() { this.burst(1.3, { freq: 350, to: 900, vol: 0.16 }); }
  dayStart() {
    [392, 494, 587].forEach((f, i) => this.tone(f, 0.9, { type: 'triangle', vol: 0.12, at: i * 0.05, attack: 0.03 }));
  }
  night() {
    [220, 277, 330].forEach((f, i) => this.tone(f, 1.2, { type: 'triangle', vol: 0.12, at: i * 0.08, attack: 0.05 }));
  }
  win() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, at: i * 0.11 }));
    [523, 659, 784].forEach((f) => this.tone(f, 1.2, { type: 'triangle', vol: 0.12, at: 0.6, attack: 0.03 }));
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', vol: 0.18, at: i * 0.2 }));
  }

  // env: { rain, storm, night }
  update(dt, env) {
    if (!this.ready) return;
    this.t += dt;
    const now = this.ctx.currentTime;
    this.ocean.g.gain.setTargetAtTime(0.13 + Math.sin(this.t * 0.55) * 0.05 + env.storm * 0.08, now, 0.3);
    this.rain.g.gain.setTargetAtTime(env.rain * 0.11, now, 0.5);
    this.wind.g.gain.setTargetAtTime(env.storm * 0.1, now, 0.5);
    if (this.mode !== 0) return;
    const spb = env.night ? 60 / 62 : 60 / 80;
    if (this.nextBeat < now - 1) this.nextBeat = now + 0.1;
    while (this.nextBeat < now + 0.25) {
      const step = this.beat % 16;
      const at = this.nextBeat - now;
      if (step === 0) this.motif = (Math.random() * MOTIFS.length) | 0;
      const root = env.night ? 196 : 261.63;
      if (step % 8 === 0) this.tone((step === 0 ? root : root * 1.5) / 2, spb * 3.4, { type: 'triangle', vol: 0.1, at, attack: 0.04, bus: this.music });
      const deg = MOTIFS[this.motif][step];
      if (deg >= 0) {
        const f = root * Math.pow(2, SCALE[deg] / 12);
        this.tone(f, 0.95, { vol: 0.07, at, attack: 0.008, bus: this.music });
        if (Math.random() < 0.3) this.tone(f * 2, 0.5, { vol: 0.022, at: at + 0.02, bus: this.music });
      }
      this.beat++;
      this.nextBeat += spb / 2;
    }
  }
}
