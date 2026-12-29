import * as THREE from 'three';
import { clamp, lerp, smooth, TAU } from '../config.js';
import { canvasTex } from '../util.js';

// [小时, 天顶, 地平线, 日光色, 日光强度, 半球天空色, 半球地面色, 半球强度, 浅水色, 深水色, 雾色]
const KEYS = [
  [5.0, '#1c2b55', '#f29b6b', '#ffb07a', 0.45, '#6f7fb0', '#3a3550', 0.6, '#3f8f9a', '#16304f', '#c98f7a'],
  [6.5, '#3f7fd0', '#ffd9a8', '#ffd9a8', 1.6, '#bcd6ff', '#7a6a58', 0.85, '#49c0c4', '#1d5a86', '#f3d3ae'],
  [9.0, '#2f8fe6', '#cfeeff', '#fff6e0', 2.3, '#cfe8ff', '#8f8068', 0.95, '#4fd0d0', '#1b6aa0', '#cfeeff'],
  [13.0, '#2a86e0', '#c8e8ff', '#ffffff', 2.4, '#d4ecff', '#93836a', 1.0, '#55d6d2', '#1b6aa6', '#c8e8ff'],
  [16.5, '#3a86d6', '#ffe1b3', '#ffe2b0', 2.2, '#d0e2ff', '#8f7f66', 0.95, '#58cfc6', '#1c6298', '#f6dfb8'],
  [18.2, '#46468c', '#ff9150', '#ff9c5a', 1.5, '#c7a9c9', '#6a5a55', 0.8, '#d99a7a', '#3a4a80', '#f5a56c'],
  [19.4, '#161d44', '#6a4f80', '#9a86c0', 0.7, '#6a6aa0', '#35304a', 0.75, '#3f6f8f', '#142a4c', '#5c4a74'],
  [20.6, '#070d24', '#16264a', '#9fb8ff', 0.9, '#5568a8', '#1c2238', 0.7, '#2f6585', '#0b1c38', '#16264a'],
  [24.0, '#060b20', '#132244', '#9fb8ff', 0.9, '#5568a8', '#1c2238', 0.7, '#2f6585', '#0b1c38', '#132244'],
].map((k) => ({
  h: k[0],
  zen: new THREE.Color(k[1]),
  hor: new THREE.Color(k[2]),
  sun: new THREE.Color(k[3]),
  sunI: k[4],
  hs: new THREE.Color(k[5]),
  hg: new THREE.Color(k[6]),
  hi: k[7],
  ws: new THREE.Color(k[8]),
  wd: new THREE.Color(k[9]),
  fog: new THREE.Color(k[10]),
}));

const GREY = { day: new THREE.Color('#8f9aa6'), night: new THREE.Color('#1a2233') };
const _a = new THREE.Color();

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.pal = {
      zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), sunI: 1,
      hs: new THREE.Color(), hg: new THREE.Color(), hi: 1, ws: new THREE.Color(), wd: new THREE.Color(), fog: new THREE.Color(),
    };
    this.night = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0); // 渲染用光照方向
    this.skySun = new THREE.Vector3(0, 1, 0); // 天空里太阳的位置

    this.uni = {
      uZen: { value: this.pal.zen },
      uHor: { value: this.pal.hor },
      uSunDir: { value: this.skySun },
      uSunCol: { value: new THREE.Color() },
      uSunGlow: { value: 1 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(600, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.uni,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uZen, uHor, uSunDir, uSunCol; uniform float uSunGlow; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            vec3 col = mix(uHor, uZen, pow(clamp(d.y, 0.0, 1.0), 0.45));
            float s = max(dot(d, uSunDir), 0.0);
            col += uSunCol * (pow(s, 900.0) * 5.0 + pow(s, 40.0) * 0.45 + pow(s, 6.0) * 0.16) * uSunGlow;
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // 星星
    const n = 700;
    const sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, y = Math.random() * 0.95 + 0.04, r = Math.sqrt(1 - y * y);
      sp[i * 3] = Math.cos(a) * r * 560;
      sp[i * 3 + 1] = y * 560;
      sp[i * 3 + 2] = Math.sin(a) * r * 560;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })
    );
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // 月亮
    const mt = canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#f4f1de';
      g.beginPath();
      g.arc(w / 2, w / 2, 54, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(180,180,160,0.55)';
      for (const [x, y, r] of [[44, 46, 12], [78, 38, 8], [70, 80, 14], [38, 84, 7], [90, 62, 5]]) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    });
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.moon.scale.set(46, 46, 1);
    this.moon.renderOrder = -8;
    scene.add(this.moon);
    this.moonDir = new THREE.Vector3(-0.5, 0.36, -0.78).normalize();

    // 光照
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -26;
    sc.right = 22;
    sc.top = 22;
    sc.bottom = -22;
    sc.near = 1;
    sc.far = 90;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(-2, 0, -3);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    scene.add(this.hemi);

    // 云
    this.clouds = new THREE.Group();
    this.cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, fog: false });
    const cg = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 11; i++) {
      const g = new THREE.Group();
      const k = 3 + Math.floor(Math.random() * 4);
      for (let j = 0; j < k; j++) {
        const m = new THREE.Mesh(cg, this.cloudMat);
        m.position.set((j - k / 2) * 9 + Math.random() * 4, Math.random() * 3, Math.random() * 6);
        m.scale.set(9 + Math.random() * 7, 4 + Math.random() * 3, 7 + Math.random() * 4);
        g.add(m);
      }
      const a = -Math.PI * (0.08 + Math.random() * 0.84);
      const r = 190 + Math.random() * 170;
      g.position.set(Math.cos(a) * r, 60 + Math.random() * 50, Math.sin(a) * r);
      this.clouds.add(g);
    }
    scene.add(this.clouds);

    scene.fog = new THREE.Fog(0xffffff, 110, 420);
  }

  update(hours, weather, camera, dt) {
    const h = clamp(hours, KEYS[0].h, KEYS[KEYS.length - 1].h);
    let i = 0;
    while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = clamp((h - a.h) / (b.h - a.h), 0, 1);
    const p = this.pal;
    p.zen.lerpColors(a.zen, b.zen, t);
    p.hor.lerpColors(a.hor, b.hor, t);
    p.sun.lerpColors(a.sun, b.sun, t);
    p.hs.lerpColors(a.hs, b.hs, t);
    p.hg.lerpColors(a.hg, b.hg, t);
    p.ws.lerpColors(a.ws, b.ws, t);
    p.wd.lerpColors(a.wd, b.wd, t);
    p.fog.lerpColors(a.fog, b.fog, t);
    p.sunI = lerp(a.sunI, b.sunI, t);
    p.hi = lerp(a.hi, b.hi, t);

    this.night = smooth(18.3, 20.4, hours);
    const grey = { clear: 0, cloudy: 0.42, rain: 0.62, storm: 0.78 }[weather] || 0;
    if (grey > 0) {
      _a.copy(GREY.day).lerp(GREY.night, this.night);
      p.zen.lerp(_a, grey * 0.85);
      p.hor.lerp(_a, grey * 0.7);
      p.fog.lerp(_a, grey * 0.75);
      p.ws.lerp(_a, grey * 0.35);
      p.sunI *= 1 - 0.62 * grey;
      p.hi *= 1 - 0.18 * grey;
    }

    // 天空中的太阳：白天划过海面，夜里换成月亮
    const ang = (Math.PI * (hours - 6)) / 12;
    const day = hours < 18.6;
    if (day) this.skySun.set(Math.cos(ang) * 0.9, Math.sin(ang) * 0.8 + 0.02, -0.6).normalize();
    else this.skySun.copy(this.moonDir);
    const glow = day ? smooth(18.6, 17.2, hours) * smooth(5.2, 6.4, hours) : 0;
    this.uni.uSunCol.value.copy(p.sun);
    this.uni.uSunGlow.value = glow * (1 - grey * 0.8);

    // 渲染用的光：始终从镜头一侧打来，保证看得清
    if (day) this.sunDir.set(this.skySun.x * 0.9, Math.max(this.skySun.y, 0.35) * 0.9 + 0.25, 0.55).normalize();
    else this.sunDir.set(-0.35, 0.8, 0.45).normalize();
    this.sun.color.copy(p.sun);
    this.sun.intensity = p.sunI;
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 45);
    this.hemi.color.copy(p.hs);
    this.hemi.groundColor.copy(p.hg);
    this.hemi.intensity = p.hi;

    this.scene.fog.color.copy(p.fog);
    this.scene.fog.near = lerp(110, 60, grey);
    this.scene.fog.far = lerp(420, 230, grey);

    this.dome.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.stars.material.opacity = this.night * (1 - grey * 0.9);
    this.stars.visible = this.night > 0.01;
    this.moon.position.copy(camera.position).addScaledVector(this.moonDir, 520);
    this.moon.material.opacity = this.night * (1 - grey * 0.7);
    this.moon.visible = this.night > 0.01;

    this.cloudMat.color.copy(p.hor).lerp(_a.set(0xffffff), 0.55 * (1 - this.night)).lerp(p.zen, this.night * 0.5);
    if (grey > 0) this.cloudMat.color.lerp(_a.copy(GREY.day).lerp(GREY.night, this.night), grey * 0.6);
    for (const c of this.clouds.children) {
      c.position.x += dt * 1.2;
      if (c.position.x > 360) c.position.x = -360;
    }
  }
}

