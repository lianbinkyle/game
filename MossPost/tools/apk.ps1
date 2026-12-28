param([string]$JavaHome="D:\javajdk",[string]$SDK=".sdk")
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$build=Join-Path $SDK 'android-15'
$android=Join-Path $SDK 'android-35/android.jar'
$java=Join-Path $JavaHome 'bin/java.exe'
function Invoke-BuildStep([string]$exe,[string[]]$params) {
  & $exe @params
  if ($LASTEXITCODE -ne 0) { throw "$exe failed" }
}
New-Item -Force -ItemType Directory build,build/classes,build/assets,release | Out-Null
Invoke-BuildStep 'node' @('tools/offline.mjs')
Copy-Item release/MossPost.html build/assets/index.html -Force
Invoke-BuildStep "$build/aapt2.exe" @('compile','--dir','android/res','-o','build/res.zip')
Invoke-BuildStep "$build/aapt2.exe" @('link','-I',$android,'--manifest','android/AndroidManifest.xml','-A','build/assets','-o','build/base.apk','build/res.zip')
Invoke-BuildStep "$JavaHome/bin/javac.exe" @('-source','8','-target','8','-encoding','UTF-8','-bootclasspath',$android,'-d','build/classes','android/Main.java')
$classes=Get-ChildItem 'build/classes/studio/moss/post/*.class' | Select-Object -ExpandProperty FullName
Invoke-BuildStep $java (@('-cp',"$build/lib/d8.jar",'com.android.tools.r8.D8','--lib',$android,'--min-api','26','--output','build')+$classes)
Invoke-BuildStep "$JavaHome/bin/jar.exe" @('uf','build/base.apk','-C','build','classes.dex')
Invoke-BuildStep "$build/zipalign.exe" @('-f','4','build/base.apk','build/aligned.apk')
if (!(Test-Path build/debug.p12)){
  Invoke-BuildStep "$JavaHome/bin/keytool.exe" @('-genkeypair','-keystore','build/debug.p12','-storepass','android','-alias','prototype','-dname','CN=MossPost Debug','-keyalg','RSA','-keysize','2048','-validity','3650')
}
Invoke-BuildStep $java @('-jar',"$build/lib/apksigner.jar",'sign','--ks','build/debug.p12','--ks-pass','pass:android','--out','release/MossPost.apk','build/aligned.apk')
Invoke-BuildStep $java @('-jar',"$build/lib/apksigner.jar",'verify','--verbose','release/MossPost.apk')
Invoke-BuildStep "$build/aapt.exe" @('dump','badging','release/MossPost.apk')
