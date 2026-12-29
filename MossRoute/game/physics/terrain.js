// MossRoute — 地形场：高度图与表面类型采样
// 数据来自 Blender 导出的 terrain_height.bin / terrain_surface.bin（见 ASSET_CONTRACT.md §5.1）

export const SURFACE = {
  MOSS: 0, SOIL: 1, GRAVEL: 2, GRASS: 3, WOOD: 4, STONE: 5, WATER: 6, ROAD: 7,
};

// 每种表面的物理参数：抓地系数、滚动阻力、颠簸粗糙度
export const SURFACE_PROPS = {
  0: { name: '苔藓', grip: 0.78, roll: 0.030, rough: 0.10, sound: 'soft' },
  1: { name: '泥土', grip: 0.72, roll: 0.038, rough: 0.18, sound: 'soft' },
  2: { name: '碎石', grip: 0.62, roll: 0.055, rough: 0.30, sound: 'gravel' },
  3: { name: '草地', grip: 0.86, roll: 0.026, rough: 0.08, sound: 'soft' },
  4: { name: '木栈道', grip: 1.00, roll: 0.018, rough: 0.05, sound: 'wood' },
  5: { name: '石面', grip: 0.92, roll: 0.022, rough: 0.12, sound: 'stone' },
  6: { name: '溪水', grip: 0.22, roll: 0.42, rough: 0.35, sound: 'water' },
  7: { name: '土路', grip: 0.95, roll: 0.024, rough: 0.07, sound: 'dirt' },
};

export class TerrainField {
  constructor(height, surface, meta) {
    this.height = height;       // Float32Array
    this.surface = surface;     // Uint8Array
    this.res = meta.resolution;
    this.minX = meta.min[0];
    this.minZ = meta.min[1];
    this.maxX = meta.max[0];
    this.maxZ = meta.max[1];
    this.spanX = this.maxX - this.minX;
    this.spanZ = this.maxZ - this.minZ;
  }

  static async load(basePath = 'assets/scene/', fetchImpl = fetch) {
    const [meta, hBuf, sBuf] = await Promise.all([
      fetch(basePath + 'terrain_height.json').then((r) => {
        if (!r.ok) throw new Error('缺少 terrain_height.json');
        return r.json();
      }),
      fetch(basePath + 'terrain_height.bin').then((r) => {
        if (!r.ok) throw new Error('缺少 terrain_height.bin');
        return r.arrayBuffer();
      }),
      fetch(basePath + 'terrain_surface.bin').then((r) => {
        if (!r.ok) throw new Error('缺少 terrain_surface.bin');
        return r.arrayBuffer();
      }),
    ]);
    const height = new Float32Array(hBuf);
    const surface = new Uint8Array(sBuf);
    return new TerrainField(height, surface, meta);
  }

  /** 双线性插值取高度（世界 XZ，单位米） */
  heightAt(x, z) {
    const u = (x - this.minX) / this.spanX * (this.res - 1);
    const v = (z - this.minZ) / this.spanZ * (this.res - 1);
    if (u < 0 || v < 0 || u > this.res - 1 || v > this.res - 1) return 0;
    const x0 = Math.floor(u), z0 = Math.floor(v);
    const x1 = Math.min(x0 + 1, this.res - 1);
    const z1 = Math.min(z0 + 1, this.res - 1);
    const fx = u - x0, fz = v - z0;
    const h00 = this.height[z0 * this.res + x0];
    const h10 = this.height[z0 * this.res + x1];
    const h01 = this.height[z1 * this.res + x0];
    const h11 = this.height[z1 * this.res + x1];
    const a = h00 + (h10 - h00) * fx;
    const b = h01 + (h11 - h01) * fx;
    return a + (b - a) * fz;
  }

  /** 表面类型（最近邻） */
  surfaceAt(x, z) {
    const u = Math.round((x - this.minX) / this.spanX * (this.res - 1));
    const v = Math.round((z - this.minZ) / this.spanZ * (this.res - 1));
    if (u < 0 || v < 0 || u >= this.res || v >= this.res) return SURFACE.STONE;
    return this.surface[v * this.res + u];
  }

  propsAt(x, z) {
    return SURFACE_PROPS[this.surfaceAt(x, z)] || SURFACE_PROPS[5];
  }

  /** 有限差分求法线（引擎空间，Y-up） */
  normalAt(x, z, out = [0, 1, 0]) {
    const e = 0.35;
    const hL = this.heightAt(x - e, z), hR = this.heightAt(x + e, z);
    const hD = this.heightAt(x, z - e), hU = this.heightAt(x, z + e);
    const dx = (hR - hL) / (2 * e);
    const dz = (hU - hD) / (2 * e);
    const len = Math.hypot(dx, 1, dz);
    out[0] = -dx / len; out[1] = 1 / len; out[2] = -dz / len;
    return out;
  }

  /** 坡度（弧度，0=平坦） */
  slopeAt(x, z) {
    const n = this.normalAt(x, z);
    return Math.acos(Math.min(1, Math.max(-1, n[1])));
  }
}
