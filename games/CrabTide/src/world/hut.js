import * as THREE from 'three';
import { DECK_Y, PLATFORM as PF, HUT as H, PIER, BASKET, CAGE, BELL, seabedY, TAU } from '../config.js';
import { Builder, MAT, jitter, loft, xform, tube, rope } from '../geo.js';
import { rnd, canvasTex, glowTex } from '../util.js';
import { waveAt } from './water.js';

const WOOD = '#b8834f', WOOD_D = '#8a5a34', WOOD_DD = '#6a4326', WALL = '#a8673c', TRIM = '#f3e6c8', ROOF = '#c4533a', ROPE = '#e8d9a8';
const mid = (a, c) => (a + c) / 2;

// 渔屋：平台、小屋、栈桥和上面的摆设
export class Hut {
  constructor(scene) {
    const b = new Builder();
    const post = (x, z, top, r = 0.15) => {
      const y0 = seabedY(x, z) - 0.4;
      b.cyl(r, r * 1.15, top - y0, 7, jitter(WOOD_DD, 0.06), x, (top + y0) / 2, z);
    };

    // 平台
    const pw = PF.x1 - PF.x0, pd = PF.z1 - PF.z0, pcx = mid(PF.x0, PF.x1), pcz = mid(PF.z0, PF.z1);
    const n = 12, w = pw / n;
    for (let i = 0; i < n; i++) b.box(w - 0.03, 0.12, pd + 0.16, jitter(WOOD, 0.07), PF.x0 + (i + 0.5) * w, DECK_Y - 0.06 + rnd(-0.008, 0.008), pcz);
    for (const z of [PF.z0 + 0.15, PF.z1 - 0.15]) b.box(pw, 0.22, 0.22, WOOD_D, pcx, DECK_Y - 0.23, z);
    for (const x of [PF.x0 + 0.15, pcx, PF.x1 - 0.15]) b.box(0.22, 0.22, pd, WOOD_D, x, DECK_Y - 0.23, pcz);
    for (const x of [PF.x0 + 0.25, pcx, PF.x1 - 0.25]) for (const z of [PF.z0 + 0.25, pcz, PF.z1 - 0.25]) post(x, z, DECK_Y - 0.12);
    const corners = [[PF.x0 + 0.18, PF.z0 + 0.18], [PF.x1 - 0.18, PF.z0 + 0.18], [PF.x0 + 0.18, PF.z1 - 0.18], [PF.x1 - 0.18, PF.z1 - 0.18]];
    for (const [x, z] of corners) b.cyl(0.11, 0.13, 0.95, 7, WOOD_DD, x, DECK_Y + 0.47, z);
    rope(b, [PF.x0 + 0.18, DECK_Y + 0.82, PF.z1 - 0.18], [PF.x1 - 0.18, DECK_Y + 0.82, PF.z1 - 0.18], 0.3, ROPE);
    rope(b, [PF.x1 - 0.18, DECK_Y + 0.82, PF.z1 - 0.18], [PF.x1 - 0.18, DECK_Y + 0.82, PF.z0 + 0.18], 0.22, ROPE);

    // 栈桥
    const pl = PIER.x1 - PIER.x0, pn = Math.round(pl / 0.5), pwid = pl / pn;
    for (let i = 0; i < pn; i++) b.box(pwid - 0.03, 0.1, PIER.z1 - PIER.z0 + 0.1, jitter(WOOD, 0.07), PIER.x0 + (i + 0.5) * pwid, DECK_Y - 0.05 + rnd(-0.008, 0.008), mid(PIER.z0, PIER.z1));
    for (const z of [PIER.z0 + 0.12, PIER.z1 - 0.12]) b.box(pl, 0.16, 0.16, WOOD_D, mid(PIER.x0, PIER.x1), DECK_Y - 0.18, z);
    for (let x = PIER.x0 + 0.3; x < PIER.x1 - 0.5; x += 1.75) for (const z of [PIER.z0 + 0.08, PIER.z1 - 0.08]) post(x, z, DECK_Y - 0.1, 0.12);
    const bol = [PIER.x0 + 0.3, PIER.x0 + 3.6, PIER.x0 + 6.9];
    for (const x of bol) b.cyl(0.09, 0.11, 0.8, 6, WOOD_DD, x, DECK_Y + 0.4, PIER.z1 + 0.02);
    rope(b, [bol[0], DECK_Y + 0.72, PIER.z1 + 0.02], [bol[1], DECK_Y + 0.72, PIER.z1 + 0.02], 0.2, ROPE);
    rope(b, [bol[1], DECK_Y + 0.72, PIER.z1 + 0.02], [bol[2], DECK_Y + 0.72, PIER.z1 + 0.02], 0.2, ROPE);

    // 小屋
    const hx = mid(H.x0, H.x1), hz = mid(H.z0, H.z1), hw = H.x1 - H.x0, hd = H.z1 - H.z0;
    const wallY = DECK_Y + H.wall / 2, top = DECK_Y + H.wall;
    for (let i = 0; i < 8; i++) {
      const x = H.x0 + ((i + 0.5) * hw) / 8, c = jitter(WALL, 0.06);
      b.box(hw / 8 - 0.015, H.wall, 0.1, c, x, wallY, H.z1);
      b.box(hw / 8 - 0.015, H.wall, 0.1, jitter(WALL, 0.06), x, wallY, H.z0);
    }
    for (let i = 0; i < 6; i++) {
      const z = H.z0 + ((i + 0.5) * hd) / 6;
      b.box(0.1, H.wall, hd / 6 - 0.015, jitter(WALL, 0.06), H.x0, wallY, z);
      b.box(0.1, H.wall, hd / 6 - 0.015, jitter(WALL, 0.06), H.x1, wallY, z);
    }
    for (const [x, z] of [[H.x0, H.z0], [H.x1, H.z0], [H.x0, H.z1], [H.x1, H.z1]]) b.box(0.2, H.wall + 0.06, 0.2, WOOD_DD, x, wallY, z);
    b.box(hw + 0.3, 0.12, 0.16, WOOD_D, hx, top, H.z0);
    b.box(hw + 0.3, 0.12, 0.16, WOOD_D, hx, top, H.z1);
    b.box(0.16, 0.12, hd + 0.3, WOOD_D, H.x0, top, hz);
    b.box(0.16, 0.12, hd + 0.3, WOOD_D, H.x1, top, hz);
    const apex = [hx, top + H.ridge];
    b.prism([H.x0, top], [H.x1, top], apex, 0.1, jitter(WALL, 0.04), xform(0, 0, H.z1));
    b.prism([H.x0, top], [H.x1, top], apex, 0.1, jitter(WALL, 0.04), xform(0, 0, H.z0));

    // 屋顶
    const ang = Math.atan(H.ridge / (hw / 2));
    const half = hw / 2 + H.over, sl = half / Math.cos(ang), rd = hd + 2 * H.over, ridgeY = top + H.ridge;
    for (const s of [-1, 1]) {
      const nx = s * Math.sin(ang), ny = Math.cos(ang);
      const cx = hx + s * (sl / 2) * Math.cos(ang), cy = ridgeY - (sl / 2) * Math.sin(ang);
      b.box(sl, 0.1, rd, WOOD_D, cx - nx * 0.05, cy - ny * 0.05, hz, 0, 0, -s * ang);
      for (let k = 0; k < 5; k++) {
        const t = ((k + 0.5) / 5) * sl;
        b.box(sl / 5 + 0.09, 0.06, rd + 0.05, jitter(ROOF, 0.07), hx + s * t * Math.cos(ang) + nx * 0.07, ridgeY - t * Math.sin(ang) + ny * 0.07, hz, 0, 0, -s * (ang - 0.07));
      }
      b.box(sl, 0.13, 0.08, TRIM, cx, cy - 0.02, H.z1 + H.over + 0.03, 0, 0, -s * ang);
      b.box(sl, 0.13, 0.08, TRIM, cx, cy - 0.02, H.z0 - H.over - 0.03, 0, 0, -s * ang);
      b.box(0.1, 0.14, rd, TRIM, hx + s * half, ridgeY - half * Math.tan(ang) - 0.02, hz);
    }
    b.box(0.36, 0.16, rd + 0.1, '#8f3a2a', hx, ridgeY + 0.07, hz);
    b.box(0.42, 1.0, 0.42, '#8a7a6a', hx + 0.75, ridgeY - 0.35, hz - 0.5);
    b.box(0.54, 0.1, 0.54, '#5a4a40', hx + 0.75, ridgeY + 0.2, hz - 0.5);
    this.chimney = new THREE.Vector3(hx + 0.75, ridgeY + 0.4, hz - 0.5);

    // 门、圆窗、侧窗（朝镜头的一面）
    const bx = hx - 0.75;
    b.box(0.8, 1.4, 0.08, '#3f8f8a', bx, DECK_Y + 0.7, H.z1 + 0.05);
    b.box(0.98, 0.1, 0.1, TRIM, bx, DECK_Y + 1.45, H.z1 + 0.05);
    for (const s of [-1, 1]) b.box(0.08, 1.4, 0.1, TRIM, bx + s * 0.44, DECK_Y + 0.7, H.z1 + 0.05);
    b.ball(0.05, '#f2c14a', bx + 0.26, DECK_Y + 0.7, H.z1 + 0.11, 1, 1, 1, 0);
    b.box(1.1, 0.1, 0.4, WOOD_D, bx, DECK_Y + 0.05, H.z1 + 0.25);
    const wx = hx + 0.75, wy = DECK_Y + 1.15;
    b.torus(0.34, 0.06, TRIM, wx, wy, H.z1 + 0.07, 0, 0, 0, 6, 18);
    b.box(0.62, 0.05, 0.05, TRIM, wx, wy, H.z1 + 0.11);
    b.box(0.05, 0.62, 0.05, TRIM, wx, wy, H.z1 + 0.11);
    b.box(0.1, 0.74, 0.86, TRIM, H.x1 + 0.04, DECK_Y + 1.1, hz + 0.2);
    b.box(0.06, 0.05, 0.8, TRIM, H.x1 + 0.09, DECK_Y + 1.1, hz + 0.2);
    b.box(0.06, 0.66, 0.05, TRIM, H.x1 + 0.09, DECK_Y + 1.1, hz + 0.2);
    for (let i = 0; i < 4; i++) {
      b.add(new THREE.TorusGeometry(0.24, 0.085, 6, 5, Math.PI / 2), i % 2 ? '#f7f3ea' : '#e2483a', xform(hx + 0.03, DECK_Y + 1.3, H.z1 + 0.1, 0, 0, (i * Math.PI) / 2));
    }
    b.box(0.06, 0.06, 0.32, WOOD_DD, hx - 1.35, DECK_Y + 1.76, H.z1 + 0.15);
    b.cone(0.13, 0.1, 6, '#3a4650', hx - 1.35, DECK_Y + 1.66, H.z1 + 0.3);
    b.cyl(0.1, 0.1, 0.04, 6, '#3a4650', hx - 1.35, DECK_Y + 1.38, H.z1 + 0.3);

    // 彩旗
    const flag = (a, c, sag) => {
      rope(b, a, c, sag, ROPE, 0.018, 10);
      const cols = ['#e2483a', '#f2c14a', '#3f8f8a', '#f7f3ea', '#5aa9e6'];
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, z = a[2] + (c[2] - a[2]) * t;
        b.prism([-0.13, 0], [0.13, 0], [0, -0.3], 0.02, cols[i % cols.length], xform(x, y, z));
      }
    };
    flag([hx, ridgeY - 0.02, H.z1 + H.over], [PF.x1 - 0.18, DECK_Y + 0.95, PF.z1 - 0.18], 0.42);
    flag([hx, ridgeY - 0.02, H.z1 + H.over], [PF.x0 + 0.18, DECK_Y + 0.95, PF.z1 - 0.18], 0.5);

    // 杂物
    const brx = PF.x1 - 0.75, brz = PF.z1 - 0.8;
    b.cyl(0.34, 0.3, 0.8, 10, '#a8683c', brx, DECK_Y + 0.4, brz);
    b.torus(0.345, 0.03, '#5a5f66', brx, DECK_Y + 0.2, brz, Math.PI / 2, 0, 0, 5, 12);
    b.torus(0.35, 0.03, '#5a5f66', brx, DECK_Y + 0.6, brz, Math.PI / 2, 0, 0, 5, 12);
    b.box(0.7, 0.6, 0.7, '#c79a5e', -3.05, DECK_Y + 0.3, 2.75, 0, 0.2, 0);
    b.box(0.5, 0.45, 0.5, '#b98a4e', -2.98, DECK_Y + 0.82, 2.7, 0, 0.6, 0);
    b.torus(0.26, 0.07, ROPE, 0.75, DECK_Y + 0.07, -1.25, Math.PI / 2, 0, 0, 5, 12);
    b.torus(0.22, 0.06, ROPE, 0.75, DECK_Y + 0.17, -1.25, Math.PI / 2, 0, 0, 5, 12);
    b.cyl(0.2, 0.16, 0.3, 8, '#8a9aa6', 1.0, DECK_Y + 0.15, 0.25);
    // 晾鱼架
    for (const x of [-3.3, -2.25]) b.cyl(0.05, 0.05, 1.5, 5, WOOD_DD, x, DECK_Y + 0.75, 2.2);
    tube(b, [-3.3, DECK_Y + 1.45, 2.2], [-2.25, DECK_Y + 1.45, 2.2], 0.015, ROPE, 4);
    for (let i = 0; i < 4; i++) {
      const x = -3.15 + i * 0.25, c = i % 2 ? '#9fb7c9' : '#c9a36a';
      b.ball(0.1, c, x, DECK_Y + 1.2, 2.2, 0.45, 1.5, 0.3, 0);
      b.cone(0.08, 0.14, 3, c, x, DECK_Y + 1.0, 2.2, Math.PI, 0, 0);
    }

    // 铜铃架
    b.cyl(0.07, 0.09, 2.15, 6, WOOD_DD, BELL.x, DECK_Y + 1.07, BELL.z);
    b.box(0.62, 0.08, 0.08, WOOD_DD, BELL.x + 0.22, DECK_Y + 2.08, BELL.z);
    tube(b, [BELL.x, DECK_Y + 1.6, BELL.z], [BELL.x + 0.35, DECK_Y + 2.05, BELL.z], 0.03, WOOD_DD, 4);

    scene.add(b.build(MAT.flat));

    // 通缉令
    const poster = canvasTex(128, 160, (g, w) => {
      g.fillStyle = '#f1e2b6';
      g.fillRect(0, 0, w, 160);
      g.strokeStyle = '#6a4a2c';
      g.lineWidth = 6;
      g.strokeRect(3, 3, w - 6, 154);
      g.fillStyle = '#b8322a';
      g.font = '900 32px "Microsoft YaHei",sans-serif';
      g.textAlign = 'center';
      g.fillText('通 缉', w / 2, 40);
      g.strokeStyle = '#e2483a';
      g.lineWidth = 5;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(w / 2 + s * 24, 86 + i * 6);
          g.lineTo(w / 2 + s * (44 + i * 2), 78 + i * 10);
          g.stroke();
        }
        g.beginPath();
        g.arc(w / 2 + s * 36, 68, 9, 0, TAU);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(w / 2 + s * 10, 76, 6, 0, TAU);
        g.fill();
        g.fillStyle = '#222';
        g.beginPath();
        g.arc(w / 2 + s * 10, 77, 3, 0, TAU);
        g.fill();
        g.fillStyle = '#e2483a';
      }
      g.beginPath();
      g.ellipse(w / 2, 90, 30, 20, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#4a3526';
      g.font = '700 17px "Microsoft YaHei",sans-serif';
      g.fillText('偷鱼惯犯', w / 2, 140);
    });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.58), new THREE.MeshStandardMaterial({ map: poster, roughness: 1 }));
    pm.position.set(hx + 0.03, DECK_Y + 0.56, H.z1 + 0.065);
    pm.rotation.z = -0.06;
    scene.add(pm);

    // 发光的窗和灯
    this.glowMat = new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffb84a', emissiveIntensity: 0.2, roughness: 0.5 });
    const glass = new Builder();
    glass.cyl(0.31, 0.31, 0.06, 16, '#fff', wx, wy, H.z1 + 0.04, Math.PI / 2, 0, 0);
    glass.box(0.06, 0.6, 0.72, '#fff', H.x1 + 0.07, DECK_Y + 1.1, hz + 0.2);
    glass.cyl(0.09, 0.09, 0.22, 6, '#fff', hx - 1.35, DECK_Y + 1.5, H.z1 + 0.3);
    const gm = glass.build(this.glowMat, false, false);
    gm.material.vertexColors = false;
    scene.add(gm);
    this.lantern = new THREE.PointLight(0xffb866, 0, 11, 1.5);
    this.lantern.position.set(hx - 1.35, DECK_Y + 1.45, H.z1 + 0.7);
    scene.add(this.lantern);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc070, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.position.copy(this.lantern.position);
    this.halo.scale.set(2.6, 2.6, 1);
    scene.add(this.halo);

    // 鱼篓
    this.basket = new THREE.Group();
    this.basket.position.set(BASKET.x, DECK_Y, BASKET.z);
    const kb = new Builder();
    const shell = new THREE.CylinderGeometry(0.62, 0.46, 0.7, 12, 1, true);
    shell.translate(0, 0.35, 0);
    kb.add(shell, (x, y) => (Math.round(y * 10) % 2 ? '#c99a52' : '#b98a46'));
    kb.cyl(0.46, 0.46, 0.05, 12, '#a87a3c', 0, 0.025, 0);
    kb.torus(0.62, 0.055, '#8a6230', 0, 0.7, 0, Math.PI / 2, 0, 0, 6, 16);
    kb.torus(0.565, 0.03, '#8a6230', 0, 0.46, 0, Math.PI / 2, 0, 0, 5, 16);
    kb.torus(0.51, 0.03, '#8a6230', 0, 0.2, 0, Math.PI / 2, 0, 0, 5, 16);
    for (const s of [-1, 1]) kb.torus(0.12, 0.03, ROPE, s * 0.64, 0.62, 0, 0, Math.PI / 2, 0, 5, 8, Math.PI);
    this.basket.add(kb.build(MAT.flatDS));
    this.basketSlots = [];
    for (const [y, cnt, r] of [[0.2, 5, 0.3], [0.42, 4, 0.22], [0.64, 4, 0.2]]) {
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * TAU + y * 3;
        const o = new THREE.Object3D();
        o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        o.rotation.set(rnd(-0.5, 0.5), rnd(TAU), Math.PI / 2 + rnd(-0.5, 0.5));
        this.basket.add(o);
        this.basketSlots.push(o);
      }
    }
    scene.add(this.basket);

    // 蟹笼
    this.cage = new THREE.Group();
    this.cage.position.set(CAGE.x, DECK_Y, CAGE.z);
    const cb = new Builder();
    const cw = 1.3, ch = 0.8, cd = 0.95, bar = '#aab3bb';
    cb.box(cw, 0.06, cd, '#7a6a58', 0, 0.03, 0);
    for (let i = 0; i <= 8; i++) {
      const x = -cw / 2 + (i / 8) * cw;
      for (const z of [-cd / 2, cd / 2]) cb.box(0.035, ch, 0.035, bar, x, ch / 2, z);
    }
    for (let i = 1; i < 6; i++) {
      const z = -cd / 2 + (i / 6) * cd;
      for (const x of [-cw / 2, cw / 2]) cb.box(0.035, ch, 0.035, bar, x, ch / 2, z);
      cb.box(0.035, 0.035, cd, bar, -cw / 2 + (i / 6) * cw, ch, 0);
    }
    for (const z of [-cd / 2, cd / 2]) cb.box(cw, 0.045, 0.045, '#7f8890', 0, ch, z);
    for (const x of [-cw / 2, cw / 2]) cb.box(0.045, 0.045, cd, '#7f8890', x, ch, 0);
    cb.torus(0.14, 0.025, ROPE, 0, ch + 0.12, 0, 0, 0, 0, 5, 10, Math.PI);
    this.cage.add(cb.build(MAT.metal));
    this.cageSlots = [[-0.38, 0.06, 0.02], [0, 0.06, 0.1], [0.38, 0.06, -0.04]].map(([x, y, z]) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      this.cage.add(o);
      return o;
    });
    this.cage.visible = false;
    scene.add(this.cage);

    // 铜铃
    this.bell = new THREE.Group();
    this.bell.position.set(BELL.x + 0.45, DECK_Y + 2.02, BELL.z);
    const bb = new Builder();
    const bellBody = new THREE.CylinderGeometry(0.09, 0.24, 0.34, 10, 1, true);
    bellBody.translate(0, -0.24, 0);
    bb.add(bellBody, '#e0a93a');
    bb.ball(0.1, '#e0a93a', 0, -0.07, 0, 1, 0.8, 1, 1);
    bb.ball(0.05, '#8a6a2a', 0, -0.42, 0, 1, 1, 1, 0);
    tube(bb, [0, 0, 0], [0, -0.06, 0], 0.012, ROPE, 4);
    tube(bb, [0.02, -0.4, 0], [0.06, -0.95, 0], 0.012, ROPE, 4);
    this.bell.add(bb.build(MAT.flatDS));
    scene.add(this.bell);
    this.bellT = 0;

    // 小船
    this.boat = new THREE.Group();
    const ob = new Builder();
    ob.add(
      loft(
        [{ x: -1.1, ry: 0.2, rz: 0.3 }, { x: -0.5, ry: 0.3, rz: 0.55 }, { x: 0.4, ry: 0.3, rz: 0.58 }, { x: 1.0, ry: 0.24, rz: 0.36 }, { x: 1.45, ry: 0.1, rz: 0.05 }],
        8,
        (i, j) => (j === 0 || j === 7 ? '#2a3f4a' : j % 2 ? '#3f8fa8' : '#35809a')
      )
    );
    ob.box(1.5, 0.04, 0.74, '#27404c', 0.0, 0.27, 0);
    ob.box(0.12, 0.05, 0.9, '#c79a5e', -0.35, 0.3, 0);
    ob.box(0.12, 0.05, 0.8, '#c79a5e', 0.45, 0.3, 0);
    ob.cyl(0.03, 0.03, 1.7, 5, '#c79a5e', 0.1, 0.36, 0.5, 0.1, 0.25, Math.PI / 2);
    ob.cyl(0.03, 0.03, 1.7, 5, '#c79a5e', 0.1, 0.36, -0.5, -0.1, -0.25, Math.PI / 2);
    this.boat.add(ob.build(MAT.flat));
    this.boat.position.set(PF.x1 + 1.25, 0, 1.2);
    this.boat.rotation.y = Math.PI / 2;
    scene.add(this.boat);
  }

  ringBell() {
    this.bellT = 1.8;
  }

  setCage(level) {
    this.cage.visible = level > 0;
  }

  setBasketScale(level) {
    this.basket.scale.setScalar(1 + level * 0.07);
  }

  update(t, dt, night, level, amp) {
    this.glowMat.emissiveIntensity = 0.15 + night * 1.7;
    this.lantern.intensity = night * 22;
    this.halo.material.opacity = night * 0.55;
    this.halo.visible = night > 0.02;
    if (this.bellT > 0) {
      this.bellT -= dt;
      this.bell.rotation.z = Math.sin(t * 14) * 0.55 * Math.max(0, this.bellT / 1.8);
    } else this.bell.rotation.z = 0;
    this.boat.position.y = level + waveAt(this.boat.position.x, this.boat.position.z, t, amp) - 0.02;
    this.boat.rotation.z = Math.sin(t * 0.8) * 0.05 * amp;
    this.boat.rotation.x = Math.cos(t * 0.65) * 0.04 * amp;
  }
}
