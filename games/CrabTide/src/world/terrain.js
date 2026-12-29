import * as THREE from 'three';
import { seabedY, REEF, BEACH, BURROW, ZONES, TAU, TIDE } from '../config.js';
import { Builder, MAT, jitter, loft, xform } from '../geo.js';
import { rnd } from '../util.js';

const GRAD = [
  [1.5, '#f0e2b6'], [0.25, '#e8d6a4'], [-0.2, '#d6c492'], [-1.5, '#bcc096'], [-2.8, '#84b7a8'], [-4.5, '#4f8e99'], [-6.5, '#2e5e7a'], [-9, '#1f425f'],
].map(([h, c]) => [h, new THREE.Color(c)]);

function bedColor(h, out) {
  if (h >= GRAD[0][0]) return out.copy(GRAD[0][1]);
  for (let i = 1; i < GRAD.length; i++) {
    if (h >= GRAD[i][0]) {
      const a = GRAD[i - 1], b = GRAD[i];
      return out.copy(a[1]).lerp(b[1], (a[0] - h) / (a[0] - b[0]));
    }
  }
  return out.copy(GRAD[GRAD.length - 1][1]);
}

function rock(b, x, y, z, s, color, flat = 0.75) {
  b.add(new THREE.IcosahedronGeometry(s, 0), jitter(color, 0.06), xform(x, y, z, rnd(TAU), rnd(TAU), 0, 1, flat + rnd(0.4), 1));
}

export class Terrain {
  constructor(scene) {
    // 海底与沙滩
    const X0 = -66, X1 = 48, Z0 = -66, Z1 = 32, step = 0.85;
    const nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
    const col = new Float32Array((nx + 1) * (nz + 1) * 3);
    const c = new THREE.Color();
    let k = 0;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = X0 + (i / nx) * (X1 - X0), z = Z0 + (j / nz) * (Z1 - Z0);
        const h = seabedY(x, z);
        pos[k] = x;
        pos[k + 1] = h;
        pos[k + 2] = z;
        bedColor(h + rnd(-0.12, 0.12), c);
        col[k] = c.r;
        col[k + 1] = c.g;
        col[k + 2] = c.b;
        k += 3;
      }
    }
    const idx = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, cc = a + nx + 1, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const bed = new THREE.Mesh(geo, MAT.flat);
    bed.receiveShadow = true;
    scene.add(bed);

    const b = new Builder();

    // 蟹穴
    const by = seabedY(BURROW.x, BURROW.z);
    b.torus(0.5, 0.2, '#e2cf9c', BURROW.x, by + 0.02, BURROW.z, Math.PI / 2, 0, 0, 6, 12);
    b.cyl(0.36, 0.36, 0.06, 12, '#2e2118', BURROW.x, by + 0.12, BURROW.z);
    for (let i = 0; i < 4; i++) {
      const a = rnd(TAU), r = rnd(0.8, 1.5);
      const x = BURROW.x + Math.cos(a) * r, z = BURROW.z + Math.sin(a) * r;
      rock(b, x, seabedY(x, z) + 0.05, z, rnd(0.12, 0.24), '#b9a37a', 0.7);
    }

    // 沙滩：石头、枯木、海星、草丛
    for (const [x, z, s] of [[-16.6, -0.6, 0.8], [-17.2, 2.4, 1.1], [-15.6, 3.6, 0.6], [-12.6, 3.0, 0.5], [-13.2, -1.4, 0.7], [-16.0, 1.0, 0.35]]) {
      rock(b, x, seabedY(x, z) + s * 0.3, z, s, '#9a8f80');
    }
    b.cyl(0.11, 0.14, 2.2, 6, '#8a6a4a', -13.6, seabedY(-13.6, -0.4) + 0.1, -0.4, 0, 0.5, Math.PI / 2);
    b.cyl(0.05, 0.08, 0.9, 5, '#8a6a4a', -13.1, seabedY(-13.1, -0.6) + 0.3, -0.6, 0.3, 0.5, 1.0);
    for (const [x, z, colr] of [[-12.3, 1.9, '#ff8a5c'], [-15.2, -0.9, '#f26d85'], [-14.0, 2.9, '#ffb347']]) {
      b.cone(0.2, 0.07, 5, colr, x, seabedY(x, z) + 0.04, z, 0, rnd(TAU), 0);
    }
    for (let i = 0; i < 16; i++) {
      const x = BEACH.x + rnd(-2.6, 2.2), z = BEACH.z + rnd(1.6, 2.9);
      const y = seabedY(x, z);
      for (let j = 0; j < 4; j++) {
        b.cone(0.05, rnd(0.35, 0.7), 4, jitter('#9fb85a', 0.08), x + rnd(-0.15, 0.15), y + 0.25, z + rnd(-0.15, 0.15), rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3));
      }
    }

    // 礁石
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + rnd(0.5), r = 0.3 + rnd(2.1);
      const x = REEF.x + Math.cos(a) * r, z = REEF.z + Math.sin(a) * r;
      const s = 0.5 + rnd(0.8);
      rock(b, x, seabedY(x, z) + s * 0.3, z, s, '#857a6c');
    }
    for (let i = 0; i < 22; i++) {
      const x = rnd(-12, 13), z = rnd(-14, -2.5);
      const s = rnd(0.18, 0.5);
      rock(b, x, seabedY(x, z) + s * 0.2, z, s, '#7f8a86');
    }

    // 珊瑚
    const coralCols = ['#ff7f8f', '#ffa25c', '#c77dff', '#ff6fa3', '#ffd166'];
    for (let i = 0; i < 16; i++) {
      const a = rnd(TAU), r = 2.0 + rnd(2.4);
      const x = REEF.x + Math.cos(a) * r, z = REEF.z + Math.sin(a) * r;
      const y = seabedY(x, z);
      const colr = coralCols[i % coralCols.length];
      const n = 3 + Math.floor(rnd(3));
      for (let j = 0; j < n; j++) {
        const h = rnd(0.3, 0.75), lean = rnd(0.5);
        const an = rnd(TAU);
        b.cyl(0.045, 0.07, h, 5, colr, x + Math.cos(an) * lean * 0.2, y + h * 0.45, z + Math.sin(an) * lean * 0.2, Math.sin(an) * lean, 0, -Math.cos(an) * lean);
        b.ball(0.085, colr, x + Math.cos(an) * lean * 0.42, y + h * 0.9, z + Math.sin(an) * lean * 0.42, 1, 1, 1, 0);
      }
    }

    // 深沟里的沉船
    {
      const wx = 7.2, wz = -11.4, wy = seabedY(wx, wz);
      const hull = loft(
        [{ x: -1.8, ry: 0.35, rz: 0.5 }, { x: -0.8, ry: 0.55, rz: 0.9 }, { x: 0.5, ry: 0.55, rz: 0.95 }, { x: 1.5, ry: 0.45, rz: 0.6 }, { x: 2.1, ry: 0.2, rz: 0.1 }],
        7,
        (i, j) => (j === 1 || j === 2 ? '#3b2d22' : '#5a4634')
      );
      b.add(hull, null, xform(wx, wy + 0.25, wz, 0.2, 0.5, 0.32));
      b.cyl(0.07, 0.09, 1.9, 5, '#4a3a2c', wx + 0.3, wy + 1.1, wz + 0.1, 0.3, 0, 0.5);
      for (let i = 0; i < 5; i++) rock(b, wx + rnd(-2.6, 2.6), wy + 0.1, wz + rnd(-1.6, 1.6), rnd(0.2, 0.45), '#56606a');
    }

    const decor = b.build(MAT.flat);
    scene.add(decor);

    // 海草（会随水流摆动）
    this.sway = [];
    const spots = [];
    const sh = ZONES.shallows;
    for (let i = 0; i < 22; i++) spots.push([rnd(sh.x0, sh.x1), rnd(sh.z0, sh.z1)]);
    for (let i = 0; i < 14; i++) {
      const a = rnd(TAU), r = 1.6 + rnd(3.6);
      spots.push([REEF.x + Math.cos(a) * r, REEF.z + Math.sin(a) * r]);
    }
    for (const [x, z] of spots) {
      const y = seabedY(x, z);
      const room = TIDE.high - y - 0.35;
      if (room < 0.6) continue;
      const sb = new Builder();
      const n = 3 + Math.floor(rnd(3));
      for (let j = 0; j < n; j++) {
        const h = Math.min(room, rnd(0.6, 1.5));
        const g = new THREE.ConeGeometry(rnd(0.06, 0.1), h, 5);
        g.translate(0, h / 2, 0);
        sb.add(g, jitter(j % 2 ? '#3f8f4f' : '#2f7a58', 0.08), xform(rnd(-0.22, 0.22), 0, rnd(-0.22, 0.22), rnd(-0.18, 0.18), 0, rnd(-0.18, 0.18)));
      }
      const m = sb.build(MAT.flat, false, false);
      m.position.set(x, y, z);
      scene.add(m);
      this.sway.push({ obj: m, f: rnd(0.8, 1.5), p: rnd(TAU), a: rnd(0.07, 0.14) });
    }
  }

  update(t) {
    for (const s of this.sway) {
      s.obj.rotation.z = Math.sin(t * s.f + s.p) * s.a;
      s.obj.rotation.x = Math.cos(t * s.f * 0.8 + s.p) * s.a * 0.6;
    }
  }
}
