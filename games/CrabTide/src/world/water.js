import * as THREE from 'three';
import { seabedY } from '../config.js';

export function waveAt(x, z, t, amp) {
  return (0.06 * (Math.sin(x * 0.42 + t * 1.1) + Math.sin(z * 0.55 - t * 0.9)) + 0.03 * Math.sin((x + z) * 0.9 + t * 1.7)) * amp;
}

export class Water {
  constructor(scene) {
    // 把海底高度烘焙成贴图，片元着色器据此算水深、浅滩颜色和岸边浪花
    const N = 384, X0 = -48, X1 = 40, Z0 = -52, Z1 = 28;
    const data = new Uint16Array(N * N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        data[j * N + i] = THREE.DataUtils.toHalfFloat(seabedY(X0 + ((i + 0.5) / N) * (X1 - X0), Z0 + ((j + 0.5) / N) * (Z1 - Z0)));
      }
    }
    const bed = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
    bed.magFilter = bed.minFilter = THREE.LinearFilter;
    bed.needsUpdate = true;

    // 中心密、远处疏的网格
    const seg = 150;
    const pos = new Float32Array((seg + 1) * (seg + 1) * 3);
    const warp = (u) => Math.sign(u) * (Math.abs(u) * 44 + Math.abs(u) ** 3 * 520);
    let k = 0;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        pos[k++] = warp((i / seg) * 2 - 1) - 2;
        pos[k++] = 0;
        pos[k++] = warp((j / seg) * 2 - 1) - 6;
      }
    }
    const idx = [];
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);

    this.uni = {
      uTime: { value: 0 },
      uAmp: { value: 1 },
      uWaterY: { value: 0 },
      uShallow: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color() },
      uSunSpec: { value: 1 },
      uFoam: { value: new THREE.Color(1, 1, 1) },
      uFog: { value: new THREE.Color() },
      uFogNear: { value: 70 },
      uFogFar: { value: 330 },
      uBed: { value: bed },
      uBedRect: { value: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) },
      uLamp: { value: new THREE.Vector4(0, 0, 1, 0) },
      uLampCol: { value: new THREE.Color('#ffcf7a') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uAmp; varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = 0.06 * (sin(wp.x * 0.42 + uTime * 1.1) + sin(wp.z * 0.55 - uTime * 0.9)) + 0.03 * sin((wp.x + wp.z) * 0.9 + uTime * 1.7);
          wp.y += w * uAmp;
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime, uAmp, uWaterY, uSunSpec, uFogNear, uFogFar;
        uniform vec3 uShallow, uDeep, uSky, uSunDir, uSunCol, uFoam, uFog, uLampCol;
        uniform vec4 uBedRect, uLamp;
        uniform sampler2D uBed;
        varying vec3 vWorld;
        void main(){
          vec2 p = vWorld.xz;
          float t = uTime;
          float dist = length(cameraPosition - vWorld);
          vec2 g = vec2(0.0);
          float w = 0.0;
          w += sin(p.x * 0.42 + t * 1.1); g += 0.060 * 0.42 * cos(p.x * 0.42 + t * 1.1) * vec2(1.0, 0.0);
          w += sin(p.y * 0.55 - t * 0.9); g += 0.060 * 0.55 * cos(p.y * 0.55 - t * 0.9) * vec2(0.0, 1.0);
          w += 0.5 * sin((p.x + p.y) * 0.9 + t * 1.7); g += 0.030 * 0.9 * cos((p.x + p.y) * 0.9 + t * 1.7) * vec2(0.7071, 0.7071);
          g += 0.020 * 1.9 * cos((p.x * 0.6 - p.y * 0.8) * 1.9 + t * 2.3) * vec2(0.6, -0.8);
          g += 0.012 * 3.7 * cos((p.x * -0.8 + p.y * 0.6) * 3.7 - t * 3.1) * vec2(-0.8, 0.6);
          g += 0.006 * 7.1 * cos((p.x * 0.3 + p.y * 0.95) * 7.1 + t * 4.3) * vec2(0.3, 0.95);
          g *= uAmp * 2.4 * (1.0 - smoothstep(60.0, 170.0, dist) * 0.85);
          vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          float bed = texture2D(uBed, (p - uBedRect.xy) * uBedRect.zw).r;
          float d = max(uWaterY - bed, 0.0);
          vec3 col = mix(mix(uShallow, uDeep, smoothstep(0.5, 6.5, d)), uSky, clamp(fres * 0.8 + 0.05, 0.0, 1.0));
          col += uSunCol * pow(max(dot(N, normalize(uSunDir + V)), 0.0), 260.0) * uSunSpec;

          float ld = length(p - uLamp.xy);
          col += uLampCol * uLamp.w * exp(-ld * ld / (uLamp.z * uLamp.z));

          float edge = d - 0.10 * sin(t * 1.4 + p.x * 1.3 + p.y * 0.7) - 0.05 * sin(t * 2.3 - p.x * 2.1);
          float shore = smoothstep(0.34, 0.02, edge);
          float crest = smoothstep(0.78, 1.0, w * 0.4) * smoothstep(0.6, 2.5, d) * clamp(uAmp - 0.75, 0.0, 1.0) * 0.55;
          float foam = clamp(shore * 0.95 + crest, 0.0, 1.0);
          col = mix(col, uFoam, foam);

          float alpha = mix(0.40, 0.93, fres);
          alpha = mix(0.18, alpha, smoothstep(0.0, 1.4, d));
          alpha = max(alpha, foam * 0.95);
          col = mix(col, uFog, smoothstep(uFogNear, uFogFar, dist));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(t, level, amp, pal, sunDir, fog, night) {
    const u = this.uni;
    this.mesh.position.y = level;
    u.uTime.value = t;
    u.uAmp.value = amp;
    u.uWaterY.value = level;
    u.uShallow.value.copy(pal.ws);
    u.uDeep.value.copy(pal.wd);
    u.uSky.value.copy(pal.hor).lerp(pal.zen, 0.35);
    u.uSunDir.value.copy(sunDir);
    u.uSunCol.value.copy(pal.sun);
    u.uSunSpec.value = 1.1 - night * 0.7;
    u.uFoam.value.copy(pal.hor).lerp(pal.hs, 0.5).lerp(pal.sun, 0.25 * (1 - night));
    u.uFog.value.copy(fog.color);
    u.uFogNear.value = fog.near;
    u.uFogFar.value = fog.far;
  }
}
