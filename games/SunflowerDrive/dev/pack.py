from pathlib import Path
import base64,re,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
def source(n):
 return (root/n).read_text(encoding="utf-8-sig")
def embed_font(m):
 return 'url(data:font/woff2;base64,'+base64.b64encode((root/m.group(1)).read_bytes()).decode()+')'
html=source("index.html")
for sheet in ("type.css","style.css"):
 css=re.sub(r'url\((assets/[^)]+)\)',embed_font,source(sheet))
 html=html.replace('<link rel="stylesheet" href="'+sheet+'">', '<style>'+css+'</style>')
assets={}
with sync_playwright() as p:
 browser=p.chromium.launch(channel="chrome",args=['--allow-file-access-from-files'])
 page=browser.new_page()
 for src in sorted((root/'assets').glob('*.png')):
  page.goto(src.as_uri())
  assets[src.stem]=page.evaluate("""async()=>{
    const a=document.images[0];await a.decode();const canvas=document.createElement('canvas');
    canvas.width=a.naturalWidth;canvas.height=a.naturalHeight;
    canvas.getContext('2d').drawImage(a,0,0);
    return canvas.toDataURL('image/webp',.936)
  }""")
  print(src.stem,len(assets[src.stem]))
 browser.close()
for script in ('paint.js','scene.js','game.js'):
 code=source(script)
 if script=='paint.js':
  code=code.replace("image.src='assets/'+name+'.png'","image.src=embeddedArt[name]")
  code="const embeddedArt="+json.dumps(assets)+";\n"+code
 html=html.replace('<script src="'+script+'"></script>','<script>\n'+code+'\n</script>')
html=html.replace('</head>', '<!--\n'+source('assets/font-license.txt')+'\n-->\n</head>')
file=root/'向日葵公路.html'
file.write_text(html,encoding="utf-8")
print(file.stat().st_size)