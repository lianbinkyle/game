import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from './config.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export function xform(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

// 把许多带颜色的小几何体合并成一个网格（顶点色），减少绘制调用
export class Builder {
  constructor() {
    this.parts = [];
  }
  add(geo, color, m) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (m) g.applyMatrix4(m);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    if (color == null && g.attributes.color) {
      this.parts.push(g);
      return this;
    }
    if (typeof color === 'function') {
      for (let i = 0; i < pos.count; i++) {
        _c.set(color(pos.getX(i), pos.getY(i), pos.getZ(i)));
        col[i * 3] = _c.r;
        col[i * 3 + 1] = _c.g;
        col[i * 3 + 2] = _c.b;
      }
    } else {
      _c.set(color);
      for (let i = 0; i < pos.count; i++) {
        col[i * 3] = _c.r;
        col[i * 3 + 1] = _c.g;
        col[i * 3 + 2] = _c.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, xform(x, y, z, rx, ry, rz));
  }
  cyl(rt, rb, h, seg, color, x, y, z, rx, ry, rz) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, xform(x, y, z, rx, ry, rz));
  }
  cone(r, h, seg, color, x, y, z, rx, ry, rz) {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, xform(x, y, z, rx, ry, rz));
  }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, xform(x, y, z, 0, 0, 0, sx, sy, sz));
  }
  torus(r, t, color, x, y, z, rx, ry, rz, rs = 6, ts = 14, arc = TAU) {
    return this.add(new THREE.TorusGeometry(r, t, rs, ts, arc), color, xform(x, y, z, rx, ry, rz));
  }
  // 三棱柱（山墙、鳍等）：底面三角形 (a,b,c) 沿厚度方向拉伸
  prism(a, b, c, thick, color, m) {
    const sh = new THREE.Shape();
    sh.moveTo(a[0], a[1]);
    sh.lineTo(b[0], b[1]);
    sh.lineTo(c[0], c[1]);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.translate(0, 0, -thick / 2);
    return this.add(g, color, m);
  }
  get empty() {
    return this.parts.length === 0;
  }
  geometry() {
    return mergeGeometries(this.parts, false);
  }
  build(mat, cast = true, receive = true) {
    const mesh = new THREE.Mesh(this.geometry(), mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

// 放样：沿 x 轴的一串椭圆截面连成封闭形体。sections: [{x, ry, rz, cy, cz}]，colorFn(i, j) 返回颜色
export function loft(sections, segs, colorFn) {
  const pos = [], col = [];
  const n = sections.length;
  const P = (i, j) => {
    const s = sections[i];
    const a = (j / segs) * TAU;
    return [s.x, (s.cy || 0) + s.ry * Math.cos(a), (s.cz || 0) + s.rz * Math.sin(a)];
  };
  const C = (i, j) => {
    const c = new THREE.Color(colorFn ? colorFn(i, ((j % segs) + segs) % segs) : 0xffffff);
    return [c.r, c.g, c.b];
  };
  const tri = (a, b, c, ca, cb, cc) => {
    pos.push(...a, ...b, ...c);
    col.push(...ca, ...cb, ...cc);
  };
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const A = P(i, j), B = P(i, j + 1), Cc = P(i + 1, j + 1), D = P(i + 1, j);
      const ca = C(i, j), cb = C(i, j + 1), cc = C(i + 1, j + 1), cd = C(i + 1, j);
      tri(A, B, D, ca, cb, cd);
      tri(B, Cc, D, cb, cc, cd);
    }
  }
  const cap = (i, flip) => {
    const s = sections[i];
    const c0 = [s.x, s.cy || 0, s.cz || 0];
    const cc = C(i, 0);
    for (let j = 0; j < segs; j++) {
      if (flip) tri(c0, P(i, j + 1), P(i, j), cc, C(i, j + 1), C(i, j));
      else tri(c0, P(i, j), P(i, j + 1), cc, C(i, j), C(i, j + 1));
    }
  };
  cap(0, true);
  cap(n - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export const MAT = {
  flat: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 }),
  flatDS: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
  smooth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.55 }),
  fish: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.1 }),
};

const _up = new THREE.Vector3(0, 1, 0);
// 两点之间的细圆柱（绳子、支撑杆）
export function tube(b, a, c, r, color, radial = 5) {
  const va = new THREE.Vector3(...a), vc = new THREE.Vector3(...c);
  const d = vc.clone().sub(va);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize());
  const m = new THREE.Matrix4().compose(va.add(vc).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  return b.add(new THREE.CylinderGeometry(r, r, len, radial), color, m);
}

// 下垂的绳子
export function rope(b, a, c, sag, color, r = 0.025, n = 8) {
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (c[2] - a[2]) * t];
    tube(b, prev, p, r, color, 4);
    prev = p;
  }
}

// 颜色抖动：给木板、石块一点色差
export function jitter(hex, amt, rng = Math.random) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h + (rng() - 0.5) * amt * 0.3, hsl.s + (rng() - 0.5) * amt, hsl.l + (rng() - 0.5) * amt);
  return c;
}
