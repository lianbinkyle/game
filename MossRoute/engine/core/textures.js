// MossRoute — 纹理加载：PNG（回退）与 ASTC（移动端主路径）
// 设计：构建期由 tools/pipeline 产出 textures/index.json，
// 运行时按设备能力选择 astc / etc2 / png。

const ASTC_FORMATS = {
  '4x4': 0x93B0, '5x4': 0x93B1, '5x5': 0x93B2, '6x5': 0x93B3,
  '6x6': 0x93B4, '8x5': 0x93B5, '8x6': 0x93B6, '8x8': 0x93B7,
  '10x5': 0x93B8, '10x6': 0x93B9, '10x8': 0x93BA, '10x10': 0x93BB,
  '12x10': 0x93BC, '12x12': 0x93BD,
};

export class TextureLibrary {
  constructor(ctx, basePath = 'assets/scene/') {
    this.ctx = ctx;
    this.gl = ctx.gl;
    this.basePath = basePath;
    this.cache = new Map();
    this.index = null;
    this.bytes = 0;
    this.format = ctx.preferredCompressedFormat();
  }

  async loadIndex() {
    if (this.index) return this.index;
    try {
      const r = await fetch(this.basePath + 'textures/index.json');
      if (!r.ok) throw new Error('no index');
      this.index = await r.json();
    } catch (e) {
      this.index = { textures: {} };
    }
    return this.index;
  }

  /** 逻辑名（如 moss_ground_albedo）→ 具体文件路径 */
  resolvePath(logicalName) {
    const entry = this.index && this.index.textures && this.index.textures[logicalName];
    if (entry) {
      if (this.format === 'astc' && entry.astc) return { path: this.basePath + entry.astc, kind: 'astc' };
      if (this.format === 'etc' && entry.etc2) return { path: this.basePath + entry.etc2, kind: 'etc2' };
      if (this.format === 'bptc' && entry.bptc) return { path: this.basePath + entry.bptc, kind: 'bptc' };
      if (this.format === 's3tc' && entry.s3tc) return { path: this.basePath + entry.s3tc, kind: 's3tc' };
      if (entry.png) return { path: this.basePath + entry.png, kind: 'png' };
      if (entry.astc) return { path: this.basePath + entry.astc, kind: 'astc' };
    }
    // 没有索引时直接按 materials.json 给的路径
    return null;
  }

  async load(logicalName, opts = {}) {
    const key = logicalName + '|' + (opts.srgb ? 's' : 'l');
    if (this.cache.has(key)) return this.cache.get(key);
    await this.loadIndex();
    const resolved = this.resolvePath(logicalName);
    let tex;
    if (resolved) {
      tex = await this._loadPath(resolved, opts);
    } else {
      tex = this._createFallback(opts);
    }
    this.cache.set(key, tex);
    return tex;
  }

  async _loadPath({ path, kind }, opts) {
    const gl = this.gl;
    if (kind === 'astc') {
      const res = await fetch(path);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        try {
          const tex = this._uploadASTC(new Uint8Array(buf), opts);
          this.bytes += buf.byteLength;
          return tex;
        } catch (e) {
          console.warn('[texture] ASTC 上传失败，回退 PNG:', e.message);
        }
      }
      // 回退必须换回真正的 PNG 路径。
      // 原来这里仍然用 ASTC 的 URL 去 new Image()，
      // 浏览器解不出 ASTC，纹理加载直接失败。
      const pngPath = path.replace(/\.astc$/i, '.png');
      const img = await this._loadImage(pngPath);
      return this._uploadImage(img, opts);
    }
    // PNG 路径
    const img = await this._loadImage(path);
    const tex = this._uploadImage(img, opts);
    return tex;
  }

  _loadImage(path) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('纹理加载失败: ' + path));
      img.src = path;
    });
  }

  _uploadImage(img, opts) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const internal = opts.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    const levels = Math.max(1, Math.floor(Math.log2(Math.max(img.width, img.height))) + 1);
    // 这里必须走不可变存储（texStorage2D + texSubImage2D），不能用
    // texImage2D + generateMipmap：部分 ANGLE/D3D11 驱动在后者路径下
    // 会把 mip 链第 3~6 层算成黑块，而地形贴图每 3m 平铺一次、
    // 远景正好缩小采样到这些层，结果就是地面上成片的黑色斑块。
    // texStorage2D 路径的 mip 结果与原图一致（已在本机实测）。
    if (gl.texStorage2D) {
      gl.texStorage2D(gl.TEXTURE_2D, levels, internal, img.width, img.height);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, img);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, img);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opts.wrap || gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opts.wrap || gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (this.ctx.ext.textureFilterAnisotropic) {
      gl.texParameterf(gl.TEXTURE_2D, this.ctx.ext.textureFilterAnisotropic.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(opts.aniso || 4, this.ctx.maxAniso));
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.bytes += img.width * img.height * 4;
    return { tex, width: img.width, height: img.height, kind: 'png', levels };
  }

  /** 解析 .astc 容器头并上传为压缩纹理 */
  _uploadASTC(bytes, opts) {
    const gl = this.gl;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // ASTC 容器头：magic(4B) + blockdim(3B) + xsize(3B) + ysize(3B) + zsize(3B)
    // magic 在文件里是 13 AB A1 5C，按小端读出来是 0x5CA1AB13。
    // 之前这里写成了 0x13ABA15C（字节序颠倒），导致每次上传都抛异常。
    const magic = dv.getUint32(0, true);
    if (magic !== 0x5CA1AB13) throw new Error('非法 ASTC 头 0x' + magic.toString(16));
    const bx = bytes[4], by = bytes[5], bz = bytes[6];
    const key = `${bx}x${by}x${bz}`;
    const internalFormat = ASTC_FORMATS[key];
    if (internalFormat === undefined) throw new Error('不支持的 ASTC 块尺寸 ' + key);
    // 尺寸是 3 字节小端，分别从第 7 / 10 / 13 字节开始。
    // 之前按 4 字节 int 读（偏移 8/12/16），把宽高读成了 2 和 0。
    const w = bytes[7] | (bytes[8] << 8) | (bytes[9] << 16);
    const h = bytes[10] | (bytes[11] << 8) | (bytes[12] << 16);
    const d = bytes[13] | (bytes[14] << 8) | (bytes[15] << 16);
    if (!w || !h || d !== 1) throw new Error(`非法 ASTC 尺寸 ${w}x${h}x${d}`);
    const data = bytes.subarray(16);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const levels = Math.max(1, Math.floor(Math.log2(Math.max(w, h))) + 1);
    if (gl.texStorage2D) {
      gl.texStorage2D(gl.TEXTURE_2D, levels, internalFormat, w, h);
      gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, internalFormat, data);
    } else {
      gl.compressedTexImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, data);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opts.wrap || gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opts.wrap || gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { tex, width: w, height: h, kind: 'astc', levels };
  }

  _createFallback(opts) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, opts.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, 1, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(opts.srgb ? [255, 255, 255, 255] : [255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { tex, width: 1, height: 1, kind: 'fallback' };
  }

  /** 用材质表里的具体路径直接加载（materials.json 已知文件名的场景） */
  async loadByPath(relPath, opts = {}) {
    const logical = relPath.replace(/^.*\//, '').replace(/\.(png|astc|etc2|bptc|s3tc)$/i, '');
    if (this.index && this.index.textures && this.index.textures[logical]) {
      return this.load(logical, opts);
    }
    const key = 'path:' + relPath + (opts.srgb ? 's' : 'l');
    if (this.cache.has(key)) return this.cache.get(key);
    const tex = await this._loadPath({ path: this.basePath + relPath, kind: 'png' }, opts);
    this.cache.set(key, tex);
    return tex;
  }

  dispose() {
    const gl = this.gl;
    for (const t of this.cache.values()) gl.deleteTexture(t.tex);
    this.cache.clear();
    this.bytes = 0;
  }
}
