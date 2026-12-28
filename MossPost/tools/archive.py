from pathlib import Path
import os,zipfile,shutil
os.chdir(Path(__file__).resolve().parents[1])
Path('licenses').mkdir(exist_ok=True)
for package,license in [('gl-matrix','LICENSE.md'),('meshoptimizer','LICENSE.md'),('@gpu-tex-enc/astc','LICENSE'),('playwright-core','LICENSE')]:
    shutil.copy(Path('node_modules')/package/license,Path('licenses')/(package.split('/')[-1]+'.txt'))
files=[Path(f) for f in ['LICENSE','README.md','package.json','package-lock.json','.gitignore','release/MossPost.apk','release/MossPost.html']]
for parent in ['tools','www','android','qa','licenses','art']:
    for f in Path(parent).rglob('*'):
        if not f.is_file() or f.suffix in ('.blend1','.pyc'):continue
        if f.suffix=='.log' and f.stem not in ('desktop','mobile'):continue
        if f.name in ('ref.png','ref2.png','light.png'):continue
        files.append(f)
out=Path('release/MossPost-source.zip')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    for f in files:z.write(f,'MossPost/'+f.as_posix())
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    assert all(not any(v in f for v in ['.p12','.sdk/','node_modules/']) for f in z.namelist())
    print('Verified',len(z.namelist()),'files',out.stat().st_size,'bytes')
