// MossRoute — WebGL2 底层封装：着色器程序、缓冲区、纹理、帧缓冲

export class GLContext {
  constructor(canvas, options = {}) {
    const attrs = {
      alpha: false,
      antialias: false,          // 自己做 FXAA，省 MSAA 带宽
      depth: true,
      stencil: false,
      powerPreference: options.powerPreference || 'high-performance',
      preserveDrawingBuffer: options.preserveDrawingBuffer || false,
      desynchronized: true,
    };
    const gl = canvas.getContext('webgl2', attrs);
    if (!gl) throw new Error('WebGL2 不可用：当前设备/浏览器不支持 WebGL2');
    this.gl = gl;
    this.canvas = canvas;

    // 移动端关键扩展探测
    this.ext = {
      colorBufferFloat: gl.getExtension('EXT_color_buffer_float'),
      floatBlend: gl.getExtension('EXT_float_blend'),
      textureFilterAnisotropic: gl.getExtension('EXT_texture_filter_anisotropic'),
      astc: gl.getExtension('WEBGL_compressed_texture_astc'),
      etc: gl.getExtension('WEBGL_compressed_texture_etc'),
      s3tc: gl.getExtension('WEBGL_compressed_texture_s3tc'),
      bptc: gl.getExtension('EXT_texture_compressed_bptc'),
      ptc: gl.getExtension('WEBGL_compressed_texture_pvrtc'),
      debugRenderer: gl.getExtension('WEBGL_debug_renderer_info'),
    };
    this.maxAniso = this.ext.textureFilterAnisotropic
      ? gl.getParameter(this.ext.textureFilterAnisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT)
      : 1;
    this.rendererName = this.ext.debugRenderer
      ? gl.getParameter(this.ext.debugRenderer.UNMASKED_RENDERER_WEBGL)
      : (gl.getParameter(gl.RENDERER) || 'unknown');
  }

  /** 移动端可用的压缩纹理格式优先级：ASTC > ETC2 > S3TC > BPTC > 原始 */
  preferredCompressedFormat() {
    if (this.ext.astc) return 'astc';
    if (this.ext.etc) return 'etc';
    if (this.ext.bptc) return 'bptc';
    if (this.ext.s3tc) return 's3tc';
    return 'raw';
  }
}

export function createProgram(gl, vsSource, fsSource, defines = {}) {
  const defs = Object.entries(defines)
    .filter(([, v]) => v)
    .map(([k, v]) => `#define ${k} ${v === true ? 1 : v}`)
    .join('\n');
  const inject = (src) => {
    const i = src.indexOf('\n', src.indexOf('#version'));
    const head = src.slice(0, i + 1);
    return head + defs + '\n' + src.slice(i + 1);
  };
  const vs = compileShader(gl, gl.VERTEX_SHADER, inject(vsSource), 'vertex');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, inject(fsSource), 'fragment');
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error('着色器链接失败: ' + log);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  // 缓存 uniform / attribute 位置
  const uniforms = {};
  const nU = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nU; i++) {
    const info = gl.getActiveUniform(prog, i);
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(prog, name);
  }
  const attribs = {};
  const nA = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < nA; i++) {
    const info = gl.getActiveAttrib(prog, i);
    attribs[info.name] = gl.getAttribLocation(prog, info.name);
  }
  return { program: prog, uniforms, attribs, use: () => gl.useProgram(prog) };
}

function compileShader(gl, type, source, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    const lines = source.split('\n');
    const nums = [...log.matchAll(/ERROR:\s*\d+:(\d+)/g)].map((m) => parseInt(m[1], 10));
    const focus = nums.slice(0, 6);
    const snippet = focus.length
      ? focus.map((n) => `  ${n}: ${(lines[n - 1] || '').trim()}`).join('\n')
      : lines.slice(0, 8).map((l, i) => `  ${i + 1}: ${l}`).join('\n');
    gl.deleteShader(sh);
    throw new Error(`${label} 着色器编译失败: ${log.split('\n')[0]}\n${snippet}`);
  }
  return sh;
}

export function createTexture2D(gl, opts) {
  const {
    width, height, data = null,
    internalFormat = gl.RGBA8, format = gl.RGBA, type = gl.UNSIGNED_BYTE,
    min = gl.LINEAR, mag = gl.LINEAR,
    wrapS = gl.REPEAT, wrapT = gl.REPEAT,
    mipmap = true, aniso = 0, ctx = null,
    source = null, flipY = true, srgb = false,
  } = opts;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (source) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : internalFormat, format, type, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, data);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
  if (mipmap && source) gl.generateMipmap(gl.TEXTURE_2D);
  if (aniso > 1 && ctx && ctx.ext.textureFilterAnisotropic) {
    gl.texParameterf(gl.TEXTURE_2D, ctx.ext.textureFilterAnisotropic.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(aniso, ctx.maxAniso));
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

/** 创建浮点/半浮点渲染目标（场景 HDR 缓冲）
 *  opts.depthTexture = true 时使用深度纹理（景深需要采样深度） */
export function createRenderTarget(gl, width, height, opts = {}) {
  const { float = false, depth = true, depthTexture = false, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = opts;
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

  const internal = float ? (gl.RGBA16F) : gl.RGBA8;
  const type = float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  const color = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, color);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, gl.RGBA, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);

  let depthBuf = null;
  let depthTex = null;
  if (depth) {
    if (depthTexture) {
      depthTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0,
        gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    } else {
      depthBuf = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuf);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuf);
    }
  }
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) throw new Error('帧缓冲不完整');
  return { fbo, color, depthBuf, depthTex, width, height, float };
}

/** 阴影贴图：深度纹理 + 采样比较 */
export function createShadowTarget(gl, size) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0,
    gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, size };
}

/** 立方体反射探针 */
export function createCubemapTarget(gl, size, mips) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
  for (let i = 0; i < 6; i++) {
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, size, size, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  if (mips) gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
  const fbo = gl.createFramebuffer();
  return { tex, fbo, size };
}

/** 全屏三角形（无 VBO，用 gl_VertexID） */
export function createFullscreenTriangle(gl) {
  const vao = gl.createVertexArray();
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
  };
}
