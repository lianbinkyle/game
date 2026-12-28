"""Verify the actual packaged build and summarize the two latest Playwright runs."""
from pathlib import Path
from zipfile import ZipFile
import os,json,struct,hashlib,numpy as np
from PIL import Image
os.chdir(Path(__file__).resolve().parents[1])
d=Path('www/assets')
report={}
with ZipFile('release/MossPost.apk') as z:
    assert z.testzip() is None
    assert z.read('assets/index.html')==Path('release/MossPost.html').read_bytes()
    assert z.read('classes.dex')[:3]==b'dex'
mesh=(d/'mesh.bin').read_bytes()
for levels in json.loads((d/'mesh.json').read_text()).values():
    for start,count,size in levels:
        vertices=np.frombuffer(mesh,dtype='i1',count=count*20,offset=start).reshape(-1,20)
        normals=vertices[:,12:15].astype(float)
        assert np.min(np.linalg.norm(normals,axis=-1))>120
        assert np.frombuffer(mesh,dtype='<u2',offset=start+20*count,count=size).max()<count
astc=0
for f in d.glob('*.astc'):
    b=f.read_bytes()
    i=0
    for level in range(5):
        assert b[i:i+7]==bytes.fromhex('13aba15c060601')
        w=int.from_bytes(b[i+7:i+10],'little')
        h=int.from_bytes(b[i+10:i+13],'little')
        if level:assert (w,h)==(ww//2,hh//2)
        ww,hh=w,h
        n=((w+5)//6)*((h+5)//6)*16
        astc+=n
        i+=16+n
    assert i==len(b)
report['astcBytes']=astc
def rgb(file):
    return np.array(Image.open(file).convert('RGB').resize((400,250)),dtype='f')/255
ref=rgb('art/reference.png')
for f in ['art/reference','qa/realtime-01','qa/realtime']:
    im=rgb(f+'.png')
    report[f]={'meanLuma':float(np.mean(im@[.2126,.7152,.0722])),'meanAbsoluteRGBError':float(np.abs(im-ref).mean())}
for mode in ['desktop','mobile']:
    record=json.loads(Path('qa/'+mode+'-run.json').read_text())
    assert record['won'] and record['err']==0
    assert 'PASS:' in Path('qa/'+mode+'.log').read_text()
    record['samples']=len(record.pop('frames'))-3
    report[mode]=record
for f in ['MossPost.apk','MossPost.html']:
    report[f]=hashlib.sha256(Path('release',f).read_bytes()).hexdigest()
Path('qa/summary.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
print(json.dumps(report,indent=2,ensure_ascii=False))
