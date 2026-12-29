// MossRoute — 自研 WebGL2 渲染器
// 能力：材质系统 / 实例化渲染 / 视锥剔除 / 光照贴图 / 反射探针 / 动态阴影 / 后期处理
// 渲染顺序：阴影贴图 → 反射探针(低频) → 主通道(天空→不透明→水) → 泛光 → 后期(景深·调色) → FXAA

import {
  GLContext, createProgram, createRenderTarget, createShadowTarget,
  createCubemapTarget, createFullscreenTriangle,
} from '../core/gl.js';
import { ShaderLibrary } from './shaderlib.js';
import { m4, v3, frustumFromViewProj, sphereInFrustum } from '../core/math.js';

export const QUALITY_PRESETS = {
  low: {
    label: '低', renderScale: 0.6, shadowSize: 1024, bloom: false, dof: false, fxaa: false,
    probeSize: 64, probeInterval: 180, probeIntervalMeters: 14, instanceRatio: 0.4,
    drawDistance: 48, maxPixelRatio: 1.0, foliageDensity: 0.4, instanceFade: 0.62,
  },
  medium: {
    label: '中', renderScale: 0.8, shadowSize: 1536, bloom: true, dof: true, fxaa: true,
    probeSize: 96, probeInterval: 90, probeIntervalMeters: 10, instanceRatio: 0.7,
    drawDistance: 64, maxPixelRatio: 1.25, foliageDensity: 0.7, instanceFade: 0.82,
  },
  high: {
    label: '高', renderScale: 1.0, shadowSize: 2048, bloom: true, dof: true, fxaa: true,
    probeSize: 128, probeInterval: 45, probeIntervalMeters: 7, instanceRatio: 1.0,
    drawDistance: 88, maxPixelRatio: 2.0, foliageDensity: 1.0, instanceFade: 1.0,
  },
};

const CUBE_FACES = [
  { dir: [1, 0, 0], up: [0, -1, 0] },
  { dir: [-1, 0, 0], up: [0, -1, 0] },
  { dir: [0, 1, 0], up: [0, 0, 1] },
  { dir: [0, -1, 0], up: [0, 0, -1] },
  { dir: [0, 0, 1], up: [0, -1, 0] },
  { dir: [0, 0, -1], up: [0, -1, 0] },
];

export class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = new GLContext(canvas, opts);
    this.gl = this.ctx.gl;
    this.shaderLib = new ShaderLibrary(opts.shaderBase || 'engine/render/shaders/');
    this.qualityName = opts.quality || 'medium';
    this.quality = QUALITY_PRESETS[this.qualityName];

    this.materials = null;           // 由外部注入 MaterialSystem
    this.stats = {
      drawCalls: 0, triangles: 0, programs: 0, textureBytes: 0,
      fps: 0, frameMs: 0, instances: 0, culled: 0,
      resolutionScale: 1, culledInstances: 0, probeFrame: false,
    };
    this._frameTimes = [];
    this._lastTime = 0;

    // 光照基准对齐 Blender 侧（blender/mssr/lighting.py）：
    //   太阳 3.6W + 世界光 0.38 + 顶部 1400W 大面积冷色补光
    // 引擎没有独立补光灯，用「抬高的半球环境光」近似那盏补光的作用，
    // 阴影区才不会死黑（草地上那一片黑点就是这么来的）。
    this.sun = {
      dir: v3.normalize(v3.create(), v3.create(0.42, 0.78, 0.32)),
      color: v3.create(1.0, 0.94, 0.82),
      intensity: 1.85,
      skyColor: v3.create(0.52, 0.60, 0.74),
      groundColor: v3.create(0.20, 0.19, 0.155),
      ambient: 0.62,
      // 顶部柔光补光：对齐 Blender 的 Fill_Soft（1400W / 20m 面光 / 冷色）
      fillDir: v3.normalize(v3.create(), v3.create(0.20, 1.0, 0.35)),
      fillColor: v3.create(0.26, 0.29, 0.34),
      fogColor: v3.create(0.62, 0.69, 0.76),
      fogDensity: 0.0018,
      exposure: 0.66,
    };

    this.windStrength = 0.035;
    this.shadowsEnabled = true;   // 可在调试接口里关闭（低端设备省一整个 Pass）
    this.probePosition = v3.create(0, 2, 0);
    this._probeCounter = 0;
    this._shadowRadius = 26;
    // 动态分辨率倍率（1 = 用画质档的原始分辨率）
    this.resolutionScale = 1;

    this._viewMat = m4.create();
    this._projMat = m4.create();
    this._viewProj = m4.create();
    this._invViewProj = m4.create();
    this._lightViewProj = m4.create();
    this._planes = [];
    this._tmpM = m4.create();
    this._tmpV = v3.create();
  }

  async init() {
    const gl = this.gl;
    // 预热着色器源码
    await Promise.all([
      'common.glsl', 'pbr.vert', 'pbr.frag', 'shadow.vert',
      'water.vert', 'water.frag', 'sky.frag', 'post.frag',
      'bright.frag', 'blur.frag', 'fxaa.frag', 'fullscreen.vert',
    ].map((f) => this.shaderLib.loadSource(f)));

    this.fsq = createFullscreenTriangle(gl);
    this._createPrograms();
    await this._ensurePrograms();
    this._createShadow();
    this._createProbe();
    this.resize();
    return this;
  }

  /** 注入材质系统 */
  setMaterials(materials) {
    this.materials = materials;
  }

  _createPrograms() {
    const gl = this.gl;
    const helper = (gl2, vs, fs, defines) => createProgram(gl2, vs, fs, defines);
    this.progs = {
      pbr: new Map(),      // key: flags → program
      shadow: new Map(),
      water: null,
      sky: null,
      bright: null,
      blur: null,
      post: null,
      fxaa: null,
    };
    this._programHelper = helper;
  }

  async _ensurePrograms() {
    const gl = this.gl;
    const lib = this.shaderLib;
    const helper = this._programHelper;
    if (!this.progs.water) {
      this.progs.water = await lib.program(gl, 'water.vert', 'water.frag', {}, helper);
      this.progs.sky = await lib.program(gl, 'fullscreen.vert', 'sky.frag', {}, helper);
      this.progs.bright = await lib.program(gl, 'fullscreen.vert', 'bright.frag', {}, helper);
      this.progs.blur = await lib.program(gl, 'fullscreen.vert', 'blur.frag', {}, helper);
      this.progs.post = await lib.program(gl, 'fullscreen.vert', 'post.frag', {}, helper);
      this.progs.fxaa = await lib.program(gl, 'fullscreen.vert', 'fxaa.frag', {}, helper);
      this.progs.shadowInstanced = await lib.program(gl, 'shadow.vert', 'shadow.frag',
        { INSTANCED: true }, helper);
      this.progs.shadowStatic = await lib.program(gl, 'shadow.vert', 'shadow.frag', {}, helper);
    }
  }

  _createShadow() {
    const gl = this.gl;
    if (this.shadowTarget) {
      gl.deleteFramebuffer(this.shadowTarget.fbo);
      gl.deleteTexture(this.shadowTarget.tex);
    }
    this.shadowTarget = createShadowTarget(gl, this.quality.shadowSize);
  }

  _createProbe() {
    const gl = this.gl;
    if (this.probeTarget) {
      gl.deleteFramebuffer(this.probeTarget.fbo);
      gl.deleteTexture(this.probeTarget.tex);
    }
    this.probeTarget = createCubemapTarget(gl, this.quality.probeSize, true);

    // 占位 cubemap：探针 Pass 正在把 probeTarget 当作渲染目标，
    // 这时若再把同一张纹理绑给 uProbe 采样器，就会构成
    // "Feedback loop formed between Framebuffer and active Texture"，
    // 整趟探针绘制都会作废。这里准备一张 1×1 的空 cubemap 顶替。
    if (!this.probeFallbackCube) {
      const cube = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
      const face = new Uint8Array([0, 0, 0, 255]);
      for (let f = 0; f < 6; f++) {
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, gl.RGBA, 1, 1, 0,
          gl.RGBA, gl.UNSIGNED_BYTE, face);
      }
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
      this.probeFallbackCube = cube;
    }
  }

  // ------------------------------------------------------------ 网格
  /** 由 glTF primitive 构建 GPU 网格 */
  createMesh(prim, opts = {}) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const buffers = [];
    const attach = (loc, array, size, normalized = false) => {
      if (!array || !array.length) return;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, normalized, 0, 0);
      buffers.push(buf);
    };

    attach(0, prim.positions, 3);
    attach(1, prim.normals, 3);
    attach(2, prim.uvs, 2);
    attach(3, prim.uv1s, 2);
    if (prim.colors) {
      const arr = prim.colors instanceof Float32Array ? prim.colors : new Float32Array(prim.colors);
      attach(4, arr, arr.length / prim.vertexCount >= 4 ? 4 : 3);
    }

    let indexCount = prim.vertexCount;
    let indexType = 0;
    let ibo = null;
    if (prim.indices) {
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, prim.indices, gl.STATIC_DRAW);
      indexCount = prim.indices.length;
      indexType = gl.UNSIGNED_INT;
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    return {
      vao, ibo, buffers, indexCount, indexType,
      triangles: indexCount / 3,
      vertexCount: prim.vertexCount,
      bounds: opts.bounds || { center: [0, 0, 0], radius: 1 },
      instanceBuffer: null,
    };
  }

  /** 为网格创建实例数据（每实例 3×vec4） */
  createInstanceSet(mesh, instances, opts = {}) {
    const gl = this.gl;
    const n = instances.length;
    const data = new Float32Array(n * 12);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const it = instances[i];
      const o = i * 12;
      const c = Math.cos(it.ry || 0), s = Math.sin(it.ry || 0);
      data[o] = it.p[0]; data[o + 1] = it.p[1]; data[o + 2] = it.p[2]; data[o + 3] = it.s ?? 1;
      data[o + 4] = c; data[o + 5] = s;
      data[o + 6] = it.wind ?? 1; data[o + 7] = it.phase ?? 0;
      const t = it.tint || [1, 1, 1];
      data[o + 8] = t[0]; data[o + 9] = t[1]; data[o + 10] = t[2]; data[o + 11] = 0;
      const r = (it.s ?? 1) * (mesh.bounds ? mesh.bounds.radius : 1);
      minX = Math.min(minX, it.p[0] - r); maxX = Math.max(maxX, it.p[0] + r);
      minY = Math.min(minY, it.p[1] - r); maxY = Math.max(maxY, it.p[1] + r);
      minZ = Math.min(minZ, it.p[2] - r); maxZ = Math.max(maxZ, it.p[2] + r);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(mesh.vao);
    const stride = 48;
    const setup = (loc, offset) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, 1);
    };
    setup(5, 0); setup(6, 16); setup(7, 32);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    return {
      mesh, buffer, count: n,
      // CPU 端保留一份原始数据，逐实例距离剔除时从这里挑选
      srcData: data,
      scratch: new Float32Array(n * 12),
      total: n,
      // 距离淡出（基础值，实际距离按 quality.instanceFade 缩放，切换画质即时生效）
      fadeBase: [opts.fadeStart ?? 0, opts.fadeEnd ?? 0],
      name: opts.name || '',
      lastCullX: NaN, lastCullY: NaN, lastCullZ: NaN,
      bounds: {
        center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
        radius: 0.5 * Math.hypot(maxX - minX, maxY - minY, maxZ - minZ),
      },
    };
  }

  /** 实例组当前生效的淡出区间（基础值 × 画质系数） */
  _effectiveFade(set) {
    const s = this.quality.instanceFade;
    return [set.fadeBase[0] * s, set.fadeBase[1] * s];
  }

  /**
   * 逐实例距离剔除。
   *
   * 场景里的实例（草簇 760 个、苔藓球、蘑菇…）是分散在整张地图上的，
   * 而一个 instance set 只有**一个**包围球 —— 整体剔除对它们几乎无效，
   * 远处的草簇照样要跑完顶点着色器，还会在俯视图里形成暗色噪点。
   *
   * 这里按到相机的距离把超出 fadeEnd 的实例从实例缓冲里剔掉，
   * 同时把剩余实例重新上传（草簇总量 760 × 48 B ≈ 36 KB，代价可忽略）。
   * 顶点着色器再按 fadeStart..fadeEnd 做渐变缩小，消除硬切时的跳变。
   */
  _updateInstanceSets(scene, camera) {
    const gl = this.gl;
    const cam = camera.position;
    // 相机没怎么动时不必重传（原地转向不改变可见性）
    const moved = Math.hypot(cam[0] - this._lastCullX, cam[1] - this._lastCullY, cam[2] - this._lastCullZ);
    const needRefresh = moved > 0.4 || this._cullFrame === undefined;
    this._cullFrame = (this._cullFrame || 0) + 1;
    let culled = 0;

    for (const set of scene.instances) {
      const fade = this._effectiveFade(set);
      const [, fadeEnd] = fade;
      // 画质档变化会改淡出区间 → 可见集合也变了，必须重算
      const fadeChanged = !set.fadeApplied
        || set.fadeApplied[0] !== fade[0] || set.fadeApplied[1] !== fade[1];
      set.fadeApplied = [fade[0], fade[1]];
      if (!fadeEnd) {
        // 淡出关闭：必须把上一次剔除掉的实例补回缓冲。
        // 否则 set.count 一直停在「上一次剔除后的子集」上，
        // 实例会凭空少一截（调试接口 setInstanceFade(name, null, null) 会触发这个）。
        if (set.count !== set.total) {
          gl.bindBuffer(gl.ARRAY_BUFFER, set.buffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, set.srcData);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          set.count = set.total;
        }
        continue;
      }
      if (!needRefresh && !fadeChanged && set.count === set.total) {
        culled += set.total - set.count;
        continue;
      }
      const src = set.srcData;
      const dst = set.scratch;
      const limit = fadeEnd * fadeEnd;
      let n = 0;
      for (let i = 0; i < set.total; i++) {
        const o = i * 12;
        const dx = src[o] - cam[0];
        const dy = src[o + 1] - cam[1];
        const dz = src[o + 2] - cam[2];
        if (dx * dx + dy * dy + dz * dz > limit) continue;
        dst.set(src.subarray(o, o + 12), n * 12);
        n++;
      }
      if (n !== set.count) {
        gl.bindBuffer(gl.ARRAY_BUFFER, set.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, dst, 0, n * 12);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        set.count = n;
      }
      culled += set.total - n;
    }
    // 统计的是「当前被剔除的实例数」，而不是这一帧的增量：
    // 增量式统计在相机静止时会归零，看起来像没剔除。
    this.stats.culledInstances = culled;
    if (needRefresh) {
      this._lastCullX = cam[0]; this._lastCullY = cam[1]; this._lastCullZ = cam[2];
    }
  }

  // ------------------------------------------------------------ 尺寸
  setQuality(name) {
    if (!QUALITY_PRESETS[name] || name === this.qualityName) return;
    this.qualityName = name;
    this.quality = QUALITY_PRESETS[name];
    this._createShadow();
    this._createProbe();
    this.resize();
    this._probeCounter = 0;
  }

  resize() {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    // 动态分辨率：分辨率倍率由自适应逻辑实时调整（0.5 ~ 1.0）
    const scale = this.quality.renderScale * this.resolutionScale;
    const w = Math.max(2, Math.round(cssW * dpr * scale));
    const h = Math.max(2, Math.round(cssH * dpr * scale));
    if (this.width === w && this.height === h) return;
    this.width = w; this.height = h;
    this.cssWidth = cssW; this.cssHeight = cssH;
    this.canvas.width = w;
    this.canvas.height = h;

    const float = !!this.ctx.ext.colorBufferFloat;
    if (this.sceneRT) {
      gl.deleteFramebuffer(this.sceneRT.fbo);
      gl.deleteTexture(this.sceneRT.color);
      if (this.sceneRT.depthTex) gl.deleteTexture(this.sceneRT.depthTex);
      if (this.sceneRT.depthBuf) gl.deleteRenderbuffer(this.sceneRT.depthBuf);
    }
    if (this.ldrRT) {
      gl.deleteFramebuffer(this.ldrRT.fbo);
      gl.deleteTexture(this.ldrRT.color);
      if (this.ldrRT.depthBuf) gl.deleteRenderbuffer(this.ldrRT.depthBuf);
    }
    if (this.bloomA) {
      gl.deleteFramebuffer(this.bloomA.fbo);
      gl.deleteTexture(this.bloomA.color);
      gl.deleteFramebuffer(this.bloomB.fbo);
      gl.deleteTexture(this.bloomB.color);
    }
    this.sceneRT = createRenderTarget(gl, w, h, { float, depth: true, depthTexture: true });
    this.ldrRT = createRenderTarget(gl, w, h, { float: false, depth: false });
    const bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    this.bloomA = createRenderTarget(gl, bw, bh, { float, depth: false });
    this.bloomB = createRenderTarget(gl, bw, bh, { float, depth: false });
  }

  // ------------------------------------------------------------ 主渲染
  render(scene, camera, time, dt) {
    const gl = this.gl;
    this.stats.drawCalls = 0;
    this.stats.triangles = 0;
    this.stats.culled = 0;
    this.stats.instances = 0;
    this.stats.culledInstances = 0;
    // 反射探针重拍那一帧要把整个场景重画 6 遍，draw call 与三角面会暴涨，
    // 属于周期性尖峰而不是常态帧 —— 单独标记，性能统计里剔除掉。
    this.stats.probeFrame = false;

    const aspect = this.width / this.height;
    m4.perspective(this._projMat, camera.fov, aspect, camera.near, camera.far);
    m4.lookAt(this._viewMat, camera.position, camera.target, camera.up || [0, 1, 0]);
    m4.multiply(this._viewProj, this._projMat, this._viewMat);
    m4.invert(this._invViewProj, this._viewProj);
    frustumFromViewProj(this._planes, this._viewProj);

    // 逐实例距离剔除：必须在阴影 Pass 之前完成，否则远处实例仍会写阴影贴图
    this._updateInstanceSets(scene, camera);

    this._updateShadowMatrix(scene.shadowFocus || camera.position, this._shadowRadius);
    this._maybeCaptureProbe(scene, camera);

    this._shadowPass(scene, camera);
    this._mainPass(scene, camera, time);
    this._postPass(camera);
  }

  _updateShadowMatrix(focus, radius) {
    const eye = v3.create(
      focus[0] + this.sun.dir[0] * 70,
      focus[1] + this.sun.dir[1] * 70,
      focus[2] + this.sun.dir[2] * 70,
    );
    const up = Math.abs(this.sun.dir[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
    const view = m4.create();
    m4.lookAt(view, eye, focus, up);
    const proj = m4.create();
    m4.ortho(proj, -radius, radius, -radius, radius, 1, 160);
    m4.multiply(this._lightViewProj, proj, view);
  }

  _shadowPass(scene, camera) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget.fbo);
    gl.viewport(0, 0, this.shadowTarget.size, this.shadowTarget.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (!this.shadowsEnabled) {
      // 阴影被关掉时也要把深度清成"全亮"，否则上一帧的阴影会残留
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);   // 正面剔除可减少 peter-panning

    for (const obj of scene.statics) {
      if (!obj.castShadow) continue;
      if (!this._visible(obj.bounds)) continue;
      const mesh = this._pickLod(obj, camera);
      const prog = this.progs.shadowStatic;
      prog.use();
      gl.uniformMatrix4fv(prog.uniforms.uModel, false, obj.matrix);
      gl.uniformMatrix4fv(prog.uniforms.uLightViewProj, false, this._lightViewProj);
      gl.bindVertexArray(mesh.vao);
      this._drawMesh(mesh);
    }
    for (const set of scene.instances) {
      if (!set.castShadow) continue;
      if (!this._visible(set.bounds)) continue;
      const prog = this.progs.shadowInstanced;
      prog.use();
      gl.uniformMatrix4fv(prog.uniforms.uModel, false, IDENTITY);
      gl.uniformMatrix4fv(prog.uniforms.uLightViewProj, false, this._lightViewProj);
      // 阴影与主通道共用同一套距离淡出，否则远处会留下「有影无形」的黑斑
      if (prog.uniforms.uCameraPos) gl.uniform3fv(prog.uniforms.uCameraPos, camera.position);
      if (prog.uniforms.uInstanceFade) {
        const fade = this._effectiveFade(set);
        gl.uniform2f(prog.uniforms.uInstanceFade, fade[0], fade[1]);
      }
      gl.bindVertexArray(set.mesh.vao);
      this._drawMesh(set.mesh, set.count);
    }
    gl.bindVertexArray(null);
    gl.cullFace(gl.BACK);
  }

  _mainPass(scene, camera, time) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneRT.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // --- 天空背景
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    const sky = this.progs.sky;
    sky.use();
    gl.uniformMatrix4fv(sky.uniforms.uInvViewProj, false, this._invViewProj);
    this._setCommonUniforms(sky, camera, time);
    this.fsq.draw();
    this.stats.drawCalls++;

    // --- 不透明物体
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    for (const obj of scene.statics) {
      if (!this._visible(obj.bounds)) { this.stats.culled++; continue; }
      this._drawObject(obj, camera, time, false);
    }
    for (const set of scene.instances) {
      if (!this._visible(set.bounds)) { this.stats.culled++; continue; }
      this._drawObject(set, camera, time, true);
    }

    // --- 水面
    for (const water of scene.waters) {
      if (!this._visible(water.bounds)) continue;
      const prog = this.progs.water;
      prog.use();
      gl.uniformMatrix4fv(prog.uniforms.uModel, false, water.matrix);
      gl.uniformMatrix4fv(prog.uniforms.uViewProj, false, this._viewProj);
      gl.uniform1f(prog.uniforms.uTime, time);
      gl.uniform3fv(prog.uniforms.uDeepColor, water.deepColor);
      gl.uniform3fv(prog.uniforms.uShallowColor, water.shallowColor);
      gl.uniform1f(prog.uniforms.uReflectivity, water.reflectivity ?? 1.0);
      this._setCommonUniforms(prog, camera, time);
      this._bindProbe(prog, 4);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(water.mesh.vao);
      this._drawMesh(water.mesh);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  _drawObject(obj, camera, time, instanced) {
    const gl = this.gl;
    const material = this.materials.get(obj.materialName);
    const mesh = this._pickLod(obj, camera);
    const defines = {
      INSTANCED: instanced,
      FOLIAGE: material.foliage,
      LIGHTMAP: material.hasLightmap,
      DOUBLE_SIDED: material.doubleSided,
      EMISSIVE: material.emissive,
    };
    const key = JSON.stringify(defines);
    let prog = this.progs.pbr.get(key);
    if (!prog) {
      // 同步编译（变体少，初始化阶段即可确定）
      const lib = this.shaderLib;
      const vs = lib.sources.get('pbr.vert');
      const fs = lib.sources.get('pbr.frag');
      const resolved = vs.replace(/^\s*\/\/#include.*$/gm, '');
      prog = createProgram(gl, vs, this._resolveFrag(fs), defines);
      this.progs.pbr.set(key, prog);
    }
    prog.use();

    gl.uniformMatrix4fv(prog.uniforms.uModel, false, instanced ? IDENTITY : obj.matrix);
    gl.uniformMatrix4fv(prog.uniforms.uViewProj, false, this._viewProj);
    gl.uniformMatrix4fv(prog.uniforms.uLightViewProj, false, this._lightViewProj);
    gl.uniform1f(prog.uniforms.uTime, time);
    gl.uniform1f(prog.uniforms.uWindStrength, this.windStrength);
    gl.uniform1f(prog.uniforms.uNormalStrength, material.normalStrength);
    gl.uniform2fv(prog.uniforms.uUVScale, material.uvScale);
    gl.uniform1f(prog.uniforms.uShadowTexel, 1 / this.shadowTarget.size);
    gl.uniform1f(prog.uniforms.uShadowStrength, this.shadowsEnabled ? 0.78 : 0.0);
    gl.uniform1f(prog.uniforms.uProbeIntensity, 1.0);
    gl.uniform1f(prog.uniforms.uProbeMaxLod, 4.0);
    gl.uniform1f(prog.uniforms.uAlphaCutoff, material.alphaCutoff);
    gl.uniform1f(prog.uniforms.uEmissiveStrength, 1.0);
    // 实例组的距离淡出区间（顶点着色器据此把远处实例缩到 0）
    if (prog.uniforms.uInstanceFade) {
      const fade = instanced ? this._effectiveFade(obj) : [0, 0];
      gl.uniform2f(prog.uniforms.uInstanceFade, fade[0], fade[1]);
    }
    this._setCommonUniforms(prog, camera, time);

    // 光照贴图
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, (material.lightmap && material.lightmap.tex) || this.materials.whiteTexture.tex);
    if (prog.uniforms.uLightmap) gl.uniform1i(prog.uniforms.uLightmap, 3);

    // albedo / normal / orm
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, (material.albedo && material.albedo.tex) || this.materials.whiteTexture.tex);
    if (prog.uniforms.uAlbedo) gl.uniform1i(prog.uniforms.uAlbedo, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, (material.normal && material.normal.tex) || this.materials.flatNormalTexture.tex);
    if (prog.uniforms.uNormalMap) gl.uniform1i(prog.uniforms.uNormalMap, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, (material.orm && material.orm.tex) || this.materials.getOrmTexture(material).tex);
    if (prog.uniforms.uORM) gl.uniform1i(prog.uniforms.uORM, 2);

    // 阴影贴图
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTarget.tex);
    if (prog.uniforms.uShadowMap) gl.uniform1i(prog.uniforms.uShadowMap, 4);

    this._bindProbe(prog, 5);

    if (material.doubleSided) gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(mesh.vao);
    this._drawMesh(mesh, instanced ? obj.count : 0);
    if (material.doubleSided) gl.enable(gl.CULL_FACE);
  }

  /**
   * 动态分辨率：帧率不够时降采样，富余时升回去。
   * 只改渲染目标尺寸，不重建任何资源，切换几乎没有成本。
   */
  setResolutionScale(s) {
    const v = Math.max(0.5, Math.min(1, s));
    if (Math.abs(v - this.resolutionScale) < 0.01) return this.resolutionScale;
    this.resolutionScale = v;
    this.stats.resolutionScale = v;
    this.resize();
    return v;
  }

  /** 按距离选择 LOD（obj.lods 为减面链，lodDistances 为切换距离） */
  _pickLod(obj, camera) {
    if (!obj.lods || !obj.lods.length) return obj.mesh;
    const c = obj.bounds.center;
    const d = Math.hypot(camera.position[0] - c[0], camera.position[1] - c[1], camera.position[2] - c[2]);
    const dists = obj.lodDistances || [34, 72];
    let idx = 0;
    if (d > dists[0]) idx = 1;
    if (d > dists[1]) idx = 2;
    if (idx >= obj.lods.length) idx = obj.lods.length - 1;
    return obj.lods[idx] || obj.mesh;
  }

  _resolveFrag(fs) {
    // 片元着色器包含 common.glsl，这里做一次内联展开
    const common = this.shaderLib.sources.get('common.glsl');
    return fs.replace(/^\s*\/\/#include\s+"common\.glsl"\s*$/m, common);
  }

  _setCommonUniforms(prog, camera, time) {
    const gl = this.gl;
    const u = prog.uniforms;
    if (u.uCameraPos) gl.uniform3fv(u.uCameraPos, camera.position);
    if (u.uSunDir) gl.uniform3fv(u.uSunDir, this.sun.dir);
    if (u.uSunColor) {
      const s = this.sun.color;
      gl.uniform3f(u.uSunColor, s[0] * this.sun.intensity, s[1] * this.sun.intensity, s[2] * this.sun.intensity);
    }
    if (u.uSkyColor) gl.uniform3fv(u.uSkyColor, this.sun.skyColor);
    if (u.uGroundColor) gl.uniform3fv(u.uGroundColor, this.sun.groundColor);
    if (u.uAmbient) gl.uniform1f(u.uAmbient, this.sun.ambient);
    if (u.uFillDir) gl.uniform3fv(u.uFillDir, this.sun.fillDir);
    if (u.uFillColor) gl.uniform3fv(u.uFillColor, this.sun.fillColor);
    if (u.uTime) gl.uniform1f(u.uTime, time);
    if (u.uFogDensity) gl.uniform1f(u.uFogDensity, this.sun.fogDensity);
    if (u.uFogColor) gl.uniform3fv(u.uFogColor, this.sun.fogColor);
    if (u.uExposure) gl.uniform1f(u.uExposure, this.sun.exposure);
    if (u.uSkyIntensity) gl.uniform1f(u.uSkyIntensity, 1.15);
  }

  _bindProbe(prog, unit) {
    const gl = this.gl;
    if (!prog.uniforms.uProbe) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.probeTarget.tex);
    gl.uniform1i(prog.uniforms.uProbe, unit);
  }

  _drawMesh(mesh, instanceCount = 0) {
    const gl = this.gl;
    if (mesh.indexType) {
      if (instanceCount > 0) {
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0, instanceCount);
        this.stats.triangles += (mesh.triangles * instanceCount);
        this.stats.instances += instanceCount;
      } else {
        gl.drawElements(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0);
        this.stats.triangles += mesh.triangles;
      }
    } else {
      if (instanceCount > 0) {
        gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.vertexCount, instanceCount);
        this.stats.triangles += (mesh.vertexCount / 3) * instanceCount;
        this.stats.instances += instanceCount;
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
        this.stats.triangles += mesh.vertexCount / 3;
      }
    }
    this.stats.drawCalls++;
  }

  _visible(bounds) {
    if (!bounds) return true;
    return sphereInFrustum(this._planes, bounds.center[0], bounds.center[1], bounds.center[2], bounds.radius);
  }

  // ------------------------------------------------------------ 反射探针
  _maybeCaptureProbe(scene, camera) {
    const p = camera.position;
    const dx = p[0] - this.probePosition[0];
    const dy = p[1] - this.probePosition[1];
    const dz = p[2] - this.probePosition[2];
    const dist = Math.hypot(dx, dy, dz);
    this._probeCounter++;
    if (this._probeCounter < this.quality.probeInterval && dist < this.quality.probeIntervalMeters) return;
    this._probeCounter = 0;
    v3.set(this.probePosition, p[0], Math.max(p[1] - 1.5, 0.6), p[2]);
    this.stats.probeFrame = true;
    this._captureProbe(scene);
  }

  _captureProbe(scene) {
    const gl = this.gl;
    const size = this.probeTarget.size;
    const fbo = gl.createFramebuffer();
    const view = m4.create();
    const proj = m4.create();
    const vp = m4.create();
    const invVP = m4.create();
    const center = this.probePosition;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);

    for (let f = 0; f < 6; f++) {
      const face = CUBE_FACES[f];
      const target = [center[0] + face.dir[0], center[1] + face.dir[1], center[2] + face.dir[2]];
      m4.lookAt(view, center, target, face.up);
      m4.perspective(proj, Math.PI / 2, 1, 0.1, 220);
      m4.multiply(vp, proj, view);
      m4.invert(invVP, vp);

      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.probeTarget.tex, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 天空
      const sky = this.progs.sky;
      sky.use();
      gl.uniformMatrix4fv(sky.uniforms.uInvViewProj, false, invVP);
      gl.uniform3f(sky.uniforms.uCameraPos, center[0], center[1], center[2]);
      gl.uniform3fv(sky.uniforms.uSunDir, this.sun.dir);
      const s = this.sun.color;
      gl.uniform3f(sky.uniforms.uSunColor, s[0] * this.sun.intensity, s[1] * this.sun.intensity, s[2] * this.sun.intensity);
      gl.uniform3fv(sky.uniforms.uSkyColor, this.sun.skyColor);
      gl.uniform3fv(sky.uniforms.uFogColor, this.sun.fogColor);
      gl.uniform1f(sky.uniforms.uSkyIntensity, 1.15);
      this.fsq.draw();

      // 场景（简化：无阴影，仅环境光）
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      for (const obj of scene.statics) {
        const material = this.materials.get(obj.materialName);
        const defines = {
          INSTANCED: false,
          FOLIAGE: false,
          LIGHTMAP: false,
          DOUBLE_SIDED: material.doubleSided,
          EMISSIVE: false,
        };
        const key = 'probe|' + JSON.stringify(defines);
        let prog = this.progs.pbr.get(key);
        if (!prog) {
          prog = createProgram(gl, this.shaderLib.sources.get('pbr.vert'),
            this._resolveFrag(this.shaderLib.sources.get('pbr.frag')), defines);
          this.progs.pbr.set(key, prog);
        }
        prog.use();
        gl.uniformMatrix4fv(prog.uniforms.uModel, false, obj.matrix);
        gl.uniformMatrix4fv(prog.uniforms.uViewProj, false, vp);
        gl.uniformMatrix4fv(prog.uniforms.uLightViewProj, false, this._lightViewProj);
        gl.uniform1f(prog.uniforms.uTime, 0);
        gl.uniform1f(prog.uniforms.uWindStrength, 0);
        gl.uniform1f(prog.uniforms.uNormalStrength, material.normalStrength);
        gl.uniform2fv(prog.uniforms.uUVScale, material.uvScale);
        gl.uniform1f(prog.uniforms.uShadowTexel, 1 / this.shadowTarget.size);
        gl.uniform1f(prog.uniforms.uShadowStrength, 0.0);   // 探针内不做阴影，省一次采样
        gl.uniform1f(prog.uniforms.uProbeIntensity, 0.0);
        gl.uniform1f(prog.uniforms.uProbeMaxLod, 4.0);
        gl.uniform3f(prog.uniforms.uCameraPos, center[0], center[1], center[2]);
        gl.uniform3fv(prog.uniforms.uSunDir, this.sun.dir);
        gl.uniform3f(prog.uniforms.uSunColor, s[0] * this.sun.intensity, s[1] * this.sun.intensity, s[2] * this.sun.intensity);
        gl.uniform3fv(prog.uniforms.uSkyColor, this.sun.skyColor);
        gl.uniform3fv(prog.uniforms.uGroundColor, this.sun.groundColor);
        gl.uniform1f(prog.uniforms.uAmbient, this.sun.ambient * 1.2);
        if (prog.uniforms.uFillDir) gl.uniform3fv(prog.uniforms.uFillDir, this.sun.fillDir);
        if (prog.uniforms.uFillColor) gl.uniform3fv(prog.uniforms.uFillColor, this.sun.fillColor);
        gl.uniform1f(prog.uniforms.uFogDensity, 0.0);
        gl.uniform3fv(prog.uniforms.uFogColor, this.sun.fogColor);
        gl.uniform1f(prog.uniforms.uExposure, this.sun.exposure);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, (material.albedo && material.albedo.tex) || this.materials.whiteTexture.tex);
        if (prog.uniforms.uAlbedo) gl.uniform1i(prog.uniforms.uAlbedo, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (material.normal && material.normal.tex) || this.materials.flatNormalTexture.tex);
        if (prog.uniforms.uNormalMap) gl.uniform1i(prog.uniforms.uNormalMap, 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, (material.orm && material.orm.tex) || this.materials.getOrmTexture(material).tex);
        if (prog.uniforms.uORM) gl.uniform1i(prog.uniforms.uORM, 2);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.materials.whiteTexture.tex);
        if (prog.uniforms.uLightmap) gl.uniform1i(prog.uniforms.uLightmap, 3);

        // 探针 Pass 用的着色器仍声明了 uShadowMap(sampler2DShadow) 与 uProbe(samplerCube)，
        // 若不显式指定纹理单元，它们会默认指向单元 0（albedo，TEXTURE_2D），
        // 触发 "Two textures of different types use the same sampler location"，
        // 导致整个探针 Pass 的绘制调用失效、探针内容变成垃圾。
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, this.shadowTarget.tex);
        if (prog.uniforms.uShadowMap) gl.uniform1i(prog.uniforms.uShadowMap, 4);
        gl.activeTexture(gl.TEXTURE5);
        // 绑占位 cubemap 而不是 probeTarget —— 后者此刻正是渲染目标，
        // 同时又当采样源会触发反馈循环（Feedback loop），让整趟探针绘制作废。
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.probeFallbackCube);
        if (prog.uniforms.uProbe) gl.uniform1i(prog.uniforms.uProbe, 5);

        gl.bindVertexArray(obj.mesh.vao);
        this._drawMesh(obj.mesh);
      }
      gl.disable(gl.DEPTH_TEST);
    }
    gl.deleteFramebuffer(fbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.probeTarget.tex);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
  }

  // ------------------------------------------------------------ 后期
  _postPass(camera) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    // 泛光
    if (this.quality.bloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
      gl.viewport(0, 0, this.bloomA.width, this.bloomA.height);
      const bright = this.progs.bright;
      bright.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneRT.color);
      gl.uniform1i(bright.uniforms.uSource, 0);
      gl.uniform1f(bright.uniforms.uThreshold, 1.05);
      gl.uniform1f(bright.uniforms.uKnee, 0.45);
      this.fsq.draw();

      const blur = this.progs.blur;
      blur.use();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA.color);
      gl.uniform1i(blur.uniforms.uSource, 0);
      gl.uniform2f(blur.uniforms.uDirection, 1 / this.bloomA.width, 0);
      this.fsq.draw();

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomB.color);
      gl.uniform1i(blur.uniforms.uSource, 0);
      gl.uniform2f(blur.uniforms.uDirection, 0, 1 / this.bloomA.height);
      this.fsq.draw();
    }

    // 后期合成
    const target = this.quality.fxaa ? this.ldrRT : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, this.width, this.height);
    const post = this.progs.post;
    post.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneRT.color);
    gl.uniform1i(post.uniforms.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.quality.bloom ? this.bloomA.color : this.materials.whiteTexture.tex);
    gl.uniform1i(post.uniforms.uBloom, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneRT.depthTex);
    gl.uniform1i(post.uniforms.uDepth, 2);
    gl.uniform2f(post.uniforms.uTexel, 1 / this.width, 1 / this.height);
    gl.uniform1f(post.uniforms.uFocusDistance, camera.focusDistance ?? 8);
    gl.uniform1f(post.uniforms.uFocusRange, camera.focusRange ?? 14);
    gl.uniform1f(post.uniforms.uAperture, this.quality.dof ? (camera.aperture ?? 0.55) : 0);
    gl.uniform1f(post.uniforms.uBloomStrength, this.quality.bloom ? (camera.bloomStrength ?? 0.5) : 0);
    gl.uniform1f(post.uniforms.uVignette, 0.32);
    gl.uniform1f(post.uniforms.uGrain, 0.012);
    gl.uniform1f(post.uniforms.uNear, camera.near);
    gl.uniform1f(post.uniforms.uFar, camera.far);
    gl.uniform1f(post.uniforms.uExposure, this.sun.exposure);
    gl.uniform1f(post.uniforms.uTime, performance.now() * 0.001);
    this.fsq.draw();

    // FXAA
    if (this.quality.fxaa) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.width, this.height);
      const fxaa = this.progs.fxaa;
      fxaa.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.ldrRT.color);
      gl.uniform1i(fxaa.uniforms.uSource, 0);
      gl.uniform2f(fxaa.uniforms.uTexel, 1 / this.width, 1 / this.height);
      this.fsq.draw();
    }
    gl.bindVertexArray(null);
  }

  // ------------------------------------------------------------ 统计
  beginFrame(now) {
    if (this._lastTime) {
      const dt = now - this._lastTime;
      this._frameTimes.push(dt);
      if (this._frameTimes.length > 60) this._frameTimes.shift();
    }
    this._lastTime = now;
  }

  endFrame() {
    const t = this._frameTimes;
    if (!t.length) return;
    const sorted = [...t].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    this.stats.frameMs = p50;
    this.stats.fps = 1000 / Math.max(p50, 0.001);
    this.stats.frameMsP95 = p95;
    this.stats.programs = this.shaderLib.programs.size + this.progs.pbr.size;
    if (this.materials) this.stats.textureBytes = this.materials.textures.bytes;
  }
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
