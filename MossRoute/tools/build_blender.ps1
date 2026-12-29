<#
  MossRoute - Blender 资产生成封装脚本
  用法：
    powershell -ExecutionPolicy Bypass -File tools\build_blender.ps1
    powershell -ExecutionPolicy Bypass -File tools\build_blender.ps1 -Quick -SkipRender
#>
param(
  [string]$Blender = "D:\Blender\blender.exe",
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [switch]$Quick,
  [switch]$SkipRender,
  [int]$Samples = 64
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Blender)) {
  throw "找不到 Blender：$Blender（用 -Blender 参数指定可执行文件路径）"
}

$sceneOut = Join-Path $ProjectRoot 'assets\scene'
$refOut = Join-Path $ProjectRoot 'assets\reference'
New-Item -ItemType Directory -Force -Path $sceneOut, $refOut | Out-Null

$blenderArgs = @(
  '--background', '--factory-startup',
  '--python', (Join-Path $ProjectRoot 'blender\build_scene.py'),
  '--',
  '--out', $sceneOut,
  '--ref', $refOut,
  '--samples', $Samples
)
if ($Quick) { $blenderArgs += '--quick' }
if ($SkipRender) { $blenderArgs += '--skip-render' }

Write-Host "[build:blender] $Blender $($blenderArgs -join ' ')"
& $Blender @blenderArgs
$code = $LASTEXITCODE

if ($code -ne 0) {
  throw "Blender 退出码 $code"
}

# --- 资产转换流水线：减面 / LOD 链 / ASTC 压缩 ---
Write-Host '[build:blender] 接着运行资产转换流水线…'
& node (Join-Path $ProjectRoot 'tools\pipeline.mjs')
if ($LASTEXITCODE -ne 0) { throw "资产流水线失败（退出码 $LASTEXITCODE）" }

# --- 契约校验：材质 / 实例 / 高度图轴序 / 轮子锚点 ---
Write-Host '[build:blender] 接着校验资产契约…'
& node (Join-Path $ProjectRoot 'tools\validate_scene.mjs')
if ($LASTEXITCODE -ne 0) { throw "资产契约校验未通过（退出码 $LASTEXITCODE）" }

Write-Host '[build:blender] 全部完成。启动游戏：node tools\serve.cjs --port 8787'
