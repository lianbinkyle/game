from pathlib import Path
from PIL import Image
Path('build').mkdir(exist_ok=True)
for name in ('soil','relief','grain','illum','probe'):
    img=Image.open('www/assets/'+name+'.png')
    for level in range(1,5):
        img=img.resize((img.width//2,img.height//2),Image.Resampling.LANCZOS)
        img.save('build/'+name+str(level)+'.png')
