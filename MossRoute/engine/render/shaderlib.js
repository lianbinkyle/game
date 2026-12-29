// MossRoute — 着色器加载与程序变体缓存
// 支持 `//#include "common.glsl"` 形式的简单预处理，避免重复代码。

const INCLUDE_RE = /^\s*\/\/#include\s+"([^"]+)"\s*$/gm;

export class ShaderLibrary {
  constructor(baseUrl = 'engine/render/shaders/') {
    this.baseUrl = baseUrl;
    this.sources = new Map();
    this.programs = new Map();
    this.compileCount = 0;
  }

  async loadSource(name) {
    if (this.sources.has(name)) return this.sources.get(name);
    const res = await fetch(this.baseUrl + name);
    if (!res.ok) throw new Error(`着色器加载失败 ${name}: HTTP ${res.status}`);
    const text = await res.text();
    this.sources.set(name, text);
    return text;
  }

  async resolve(name, seen = new Set()) {
    if (seen.has(name)) return '';
    seen.add(name);
    const src = await this.loadSource(name);
    const dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '';
    const deps = [];
    src.replace(INCLUDE_RE, (m, inc) => { deps.push(dir + inc); return m; });
    const resolvedDeps = await Promise.all(deps.map((d) => this.resolve(d, seen)));
    let i = 0;
    const out = src.replace(INCLUDE_RE, () => resolvedDeps[i++]);
    return out;
  }

  /** 获取（并缓存）一个程序变体；defines 相同即复用 */
  async program(gl, vsName, fsName, defines = {}, helper = null) {
    const key = vsName + '|' + fsName + '|' + JSON.stringify(defines);
    if (this.programs.has(key)) return this.programs.get(key);
    const [vs, fs] = await Promise.all([this.resolve(vsName), this.resolve(fsName)]);
    const prog = helper ? helper(gl, vs, fs, defines) : null;
    this.programs.set(key, prog);
    this.compileCount++;
    return prog;
  }
}
