from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np
import shutil
root=Path(__file__).resolve().parents[1]
a=root/'art'
d=root/'www/assets'
for n in ['light','ao']:
    if (d/(n+'.png')).exists():shutil.move(d/(n+'.png'),a/(n+'.png'))
L=Image.open(a/'light.png').convert('RGB').filter(ImageFilter.GaussianBlur(1.06))
A=Image.open(a/'ao.png').convert('L').resize(L.size).filter(ImageFilter.GaussianBlur(.85))
print('Light AO percentiles',np.percentile(np.asarray(L),[0,25,50,95,100]),np.percentile(np.asarray(A),[0,25,50,95,100]))
L=Image.merge('RGB',(L.convert('L'),A,L.getchannel('B')))
L.save(d/'illum.png')
L.save(d/'illum.jpg',quality=91,subsampling=0)
for n in ['soil','relief','grain']:
    f=d/(n+'.jpg')
    if not (a/f.name).exists() or Image.open(f).width>1024:shutil.copy(f,a/f.name)
    im=Image.open(a/f.name)
    im=im.resize((1024,2048) if n=='soil' else (768,1536) if n=='relief' else im.size,Image.Resampling.LANCZOS)
    im.save(d/(n+'.png'))
    im.save(f,quality=86,subsampling=0 if n=='relief' else 2)
