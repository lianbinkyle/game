# 贴图说明

本目录是运行时贴图（已按移动端显存预算降过分辨率）：

| 文件 | 分辨率 | 用途 |
| --- | --- | --- |
| `<name>_albedo.png` / `.astc` | 512² | 基色（sRGB） |
| `<name>_normal.png` / `.astc` | 512² | 切线空间法线 |
| `<name>_orm.png` / `.astc` | 128² | R=AO, G=Roughness, B=Metallic |
| `terrain_light.png` / `.astc` | 1024² | Cycles 预烘焙的静态光照 / AO（UV2） |

`index.json` 记录每张贴图可用的格式，运行时按
`ASTC → ETC2 → BPTC → S3TC → PNG` 的顺序探测，取第一个设备支持的压缩格式。

## 关于 `src/` 目录

`src/` 存的是**降分辨率之前**的高分辨率原图（约 25 MB）。

贴图是**解析式生成**的 —— `blender/mssr/textures.py` 用 numpy 与 Blender 节点同构的噪声配方
直接算出 albedo / normal / ORM，不依赖任何外部素材，也不依赖 Cycles bake。
所以这份留档是可再生的：

```powershell
& "D:\Blender\blender.exe" --background --factory-startup `
  --python "MossRoute\blender\build_scene.py" -- --out "MossRoute\assets\scene" --ref "MossRoute\assets\reference"
```

约 3.6 分钟可重新烘焙全套贴图（含 Cycles 参考渲染约 2.1 分钟）。

交付 ZIP 默认**不含** `src/`（移动端 APK 不该带这 25 MB）；
需要完整留档时用 `node tools/package.mjs --with-sources`。
