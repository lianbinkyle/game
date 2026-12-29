import * as THREE from 'three';
import { Game } from './game.js';
import { UI } from './ui.js';
import { AudioSys } from './audio.js';
import { Input } from './input.js';
import { seedRandom } from './util.js';
import { clamp } from './config.js';

const params = new URLSearchParams(location.search);
if (params.has('seed')) seedRandom(+params.get('seed'));
if (params.has('hold')) window.__ctHold = true; // 测试用：暂停实时推进，由脚本逐步驱动

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 0.85;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 1600);
const ui = new UI(document.getElementById('ui'));
const audio = new AudioSys();
const input = new Input();
const game = new Game({ scene, camera, ui, audio, input });

const wake = () => {
  audio.init();
  audio.setMode(game.meta.sound);
};
ui.on.start = () => {
  wake();
  game.startRun(ui.diff, null);
};
ui.on.cont = () => {
  wake();
  const s = game.loadSave();
  if (s) game.startRun(s.diff, s);
};
ui.on.resume = () => game.togglePause();
ui.on.endDay = () => game.endDayEarly();
ui.on.restart = () => game.restart();
ui.on.pause = () => game.togglePause();
ui.on.sound = () => {
  audio.init();
  game.cycleSound();
};
ui.on.codex = () => game.toggleCodex();
ui.on.deliver = (i) => game.deliver(i);
ui.on.buy = (k) => game.buy(k);
ui.on.next = () => game.nextDay();
ui.on.perk = (k) => game.pickPerk(k);
ui.on.endCont = () => game.continueEndless();
ui.showTitle(game.meta, game.loadSave());
audio.setMode(game.meta.sound);
ui.setSound(game.meta.sound);
window.addEventListener('keydown', wake);
window.addEventListener('pointerdown', wake);

// 鼠标拖动转视角，滚轮缩放
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, c = game.cam;
  drag.x = e.clientX;
  drag.y = e.clientY;
  c.yaw = clamp(c.yaw - dx * 0.005, -0.95, 0.95);
  c.pitch = clamp(c.pitch + dy * 0.004, 0.2, 1.2);
});
const endDrag = (e) => {
  if (drag && e.pointerId === drag.id) drag = null;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  game.cam.dist = clamp(game.cam.dist + Math.sign(e.deltaY) * 1.5, 15, 34);
}, { passive: false });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') game.togglePause();
});

const speed = +(params.get('speed') || 1);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  if (game.state !== 'paused' && !window.__ctHold) {
    const n = Math.max(1, Math.round(dt / (1 / 60)));
    for (let i = 0; i < n; i++) {
      game.update(dt / n);
      input.endFrame();
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (params.has('play')) game.startRun(params.get('diff') || 'normal', null);

if (params.has('debug')) {
  window.__ct = {
    THREE, game, renderer, scene, camera, input, ui, audio,
    step(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        game.update(dt);
        input.endFrame();
      }
    },
    render() {
      renderer.render(scene, camera);
    },
  };
}
