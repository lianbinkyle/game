// MossRoute — 材质系统：纹理加载、通道绑定、每材质渲染参数

import { TextureLibrary } from '../core/textures.js';

export const SURFACE_TYPES = {
  moss: 0, soil: 1, gravel: 2, grass: 3, wood: 4, stone: 5, water: 6, road: 7,
};

export class Material {
  constructor(name, def = {}) {
    this.name = name;
    this.albedoPath = def.albedo || null;
    this.normalPath = def.normal || null;
    this.ormPath = def.orm || null;
    this.lightPath = def.lightmap || null;
    this.uvScale = def.uvScale || [1, 1];
    this.normalStrength = def.normalStrength ?? 1.0;
    this.roughness = def.roughness ?? 0.9;
    this.metallic = def.metallic ?? 0.0;
    this.surface = def.surface || 'stone';
    this.doubleSided = !!(def.flags && def.flags.doubleSided);
    this.foliage = !!(def.flags && def.flags.foliage);
    this.water = !!(def.flags && def.flags.water);
    this.emissive = !!(def.flags && def.flags.emissive);
    this.alphaCutoff = def.alphaCutoff ?? 0.0;

    this.albedo = null;
    this.normal = null;
    this.orm = null;
    this.lightmap = null;
    this._loaded = false;
  }

  get hasLightmap() { return !!this.lightmap; }
}

export class MaterialSystem {
  constructor(ctx, basePath = 'assets/scene/') {
    this.ctx = ctx;
    this.gl = ctx.gl;
    this.basePath = basePath;
    this.textures = new TextureLibrary(ctx, basePath);
    this.materials = new Map();
    this._white = null;
  }

  async loadFromJson(json) {
    const list = (json && json.materials) || [];
    for (const def of list) {
      this.materials.set(def.name, new Material(def.name, def));
    }
    await this.loadAll();
    return this.materials;
  }

  async loadAll() {
    const jobs = [];
    for (const mat of this.materials.values()) {
      jobs.push((async () => {
        const opts = { wrap: this.ctx.gl.REPEAT, aniso: 4 };
        if (mat.albedoPath) mat.albedo = await this.textures.loadByPath(mat.albedoPath, { ...opts, srgb: true });
        if (mat.normalPath) mat.normal = await this.textures.loadByPath(mat.normalPath, { ...opts, srgb: false });
        if (mat.ormPath) mat.orm = await this.textures.loadByPath(mat.ormPath, { ...opts, srgb: false });
        if (mat.lightPath) mat.lightmap = await this.textures.loadByPath(mat.lightPath, { ...opts, srgb: false });
        mat._loaded = true;
      })());
    }
    await Promise.all(jobs);
    return this.materials;
  }

  get(name) {
    if (this.materials.has(name)) return this.materials.get(name);
    // 未知材质回退到默认地表材质，避免整批物体消失
    if (!this._fallback) {
      this._fallback = new Material('__fallback__', { surface: 'stone', roughness: 0.9 });
    }
    return this._fallback;
  }

  /** 取 1×1 白色贴图（缺贴图时的占位） */
  get whiteTexture() {
    if (this._white) return this._white;
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this._white = { tex, width: 1, height: 1 };
    return this._white;
  }

  /** 平坦法线贴图占位（128,128,255 → 切线空间 +Z） */
  get flatNormalTexture() {
    if (this._flatNormal) return this._flatNormal;
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([128, 128, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this._flatNormal = { tex, width: 1, height: 1 };
    return this._flatNormal;
  }

  /** 无 ORM 贴图时，按材质参数生成 1×1 的 AO/Rough/Metal 占位 */
  getOrmTexture(material) {
    if (!material._ormFallback) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const rough = Math.round(clamp01(material.roughness) * 255);
      const metal = Math.round(clamp01(material.metallic) * 255);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([255, rough, metal, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.bindTexture(gl.TEXTURE_2D, null);
      material._ormFallback = { tex, width: 1, height: 1 };
    }
    return material._ormFallback;
  }

  /** 把材质纹理绑定到当前程序的纹理单元 */
  bind(material, program, unitBase = 0) {
    const gl = this.gl;
    const u = program.uniforms;
    const white = this.whiteTexture;

    const bindTex = (name, tex, unit) => {
      if (!u[name]) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, (tex && tex.tex) || white.tex);
      gl.uniform1i(u[name], unit);
    };

    bindTex('uAlbedo', material.albedo, unitBase + 0);
    bindTex('uNormalMap', material.normal || this.flatNormalTexture, unitBase + 1);
    bindTex('uORM', material.orm || this.getOrmTexture(material), unitBase + 2);
    bindTex('uLightmap', material.lightmap, unitBase + 3);
    return unitBase + 4;
  }
}

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
