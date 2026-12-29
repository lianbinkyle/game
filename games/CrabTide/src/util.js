import * as THREE from 'three';

// 可复现的随机数（测试用），默认用 Math.random
let _rng = Math.random;
export function seedRandom(seed) {
  let a = seed >>> 0;
  _rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rnd = (a = 1, b) => (b === undefined ? _rng() * a : a + _rng() * (b - a));
export const rndInt = (a, b) => Math.floor(a + _rng() * (b - a + 1));
export const rndPick = (arr) => arr[Math.floor(_rng() * arr.length)];

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _glow;
export function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
  return _glow;
}

// 表情气泡：螃蟹和鱼头顶的小图标
const _emotes = {};
export function emoteTex(kind) {
  if (_emotes[kind]) return _emotes[kind];
  const F = '"Microsoft YaHei","PingFang SC",sans-serif';
  _emotes[kind] = canvasTex(128, 128, (g, w) => {
    const c = w / 2;
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(c, c - 4, 50, 0, Math.PI * 2);
    g.fillStyle = '#fffaf0';
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = '#17384f';
    g.stroke();
    g.beginPath();
    g.moveTo(c - 14, c + 40);
    g.lineTo(c, c + 60);
    g.lineTo(c + 14, c + 40);
    g.fillStyle = '#fffaf0';
    g.fill();
    g.stroke();
    g.fillStyle = '#fffaf0';
    g.fillRect(c - 11, c + 34, 22, 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 76px ${F}`;
    if (kind === 'alert') {
      g.fillStyle = '#ea3725';
      g.fillText('!', c, c);
    } else if (kind === 'question') {
      g.fillStyle = '#2a7fb8';
      g.fillText('?', c, c);
    } else if (kind === 'sleep') {
      g.fillStyle = '#5a6f9a';
      g.font = `900 54px ${F}`;
      g.fillText('Z', c - 12, c + 8);
      g.font = `900 38px ${F}`;
      g.fillText('z', c + 20, c - 16);
    } else if (kind === 'eyes') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(c + s * 18, c - 4, 13, 17, 0, 0, Math.PI * 2);
        g.fillStyle = '#17384f';
        g.fill();
        g.beginPath();
        g.arc(c + s * 18 + 4, c - 10, 5, 0, Math.PI * 2);
        g.fillStyle = '#fff';
        g.fill();
      }
    } else if (kind === 'sweat') {
      g.beginPath();
      g.moveTo(c, c - 34);
      g.bezierCurveTo(c + 30, c + 6, c + 22, c + 30, c, c + 30);
      g.bezierCurveTo(c - 22, c + 30, c - 30, c + 6, c, c - 34);
      g.fillStyle = '#58b9ee';
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = '#17384f';
      g.stroke();
    } else if (kind === 'angry') {
      g.strokeStyle = '#ea3725';
      g.lineWidth = 11;
      g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        g.beginPath();
        g.arc(c + Math.cos(a) * 24, c - 4 + Math.sin(a) * 24, 14, a + Math.PI * 0.72, a + Math.PI * 1.28);
        g.stroke();
      }
    } else if (kind === 'note') {
      g.fillStyle = '#f08a24';
      g.font = `900 70px ${F}`;
      g.fillText('♪', c, c);
    } else if (kind === 'dizzy') {
      g.strokeStyle = '#17384f';
      g.lineWidth = 7;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        g.beginPath();
        g.ellipse(c + Math.cos(a) * 20, c - 4 + Math.sin(a) * 20, 13, 6, a, 0, Math.PI * 2);
        g.stroke();
      }
    }
  });
  return _emotes[kind];
}

const _v = new THREE.Vector3();
export function toScreen(camera, x, y, z, w, h) {
  _v.set(x, y, z).project(camera);
  return { x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, behind: _v.z > 1 };
}

export function fmtClock(h) {
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(Math.floor(mm / 10) * 10).padStart(2, '0')}`;
}
