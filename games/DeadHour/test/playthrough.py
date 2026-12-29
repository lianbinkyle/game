"""Exercise the packaged file. Drive the real input handlers with a controlled animation clock."""
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 page=b.new_page(viewport=dict(width=1280,height=720))
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("""window.requestAnimationFrame=f=>{window.nextFrame=f}
 window.tick=(n=1)=>{while(n--)nextFrame(prev+1000/30)}""")
 page.goto((base.parent.parent/'日落尸潮.html').as_uri())
 def snap(name):
  page.screenshot(path=str(base/(name+'.png')),animations="disabled")
 def tick(n):
  return page.evaluate('n=>{tick(n);return [state,game.check,game.player.x,game.player.y,game.left,game.falls]}',n)
 page.keyboard.press('Enter')
 page.evaluate('audioBus.loading')
 assert page.evaluate('!!audioBus.snarl && !!audioBus.street')
 page.keyboard.down('ArrowUp')
 assert tick(55)[3]<130
 page.keyboard.up('ArrowUp')
 page.keyboard.down('Space')
 assert tick(4)[0]=='playing'
 assert page.evaluate('game.focus>.6')
 page.keyboard.up('Space')
 page.keyboard.press('Escape')
 assert tick(1)[0]=='paused'
 page.keyboard.press('Enter')
 assert tick(1)[0]=='playing'
 tick(100)
 snap('chase')
 for i in range(120):
  if tick(1)[0]=='dead':break
 assert tick(1)[0]=='dead'
 assert tick(100)[0]=='playing'
 print('initial collision, pause, horde, recovery passed')
 held=set()
 def runblock(c):
  global held
  targets=[[130,49,-128,101],[-50,130,-50,-125],[-130,47,-45,134]][c]
  row=0
  for n in range(640):
   s,check,x,y,rem,deaths=tick(1)
   if check!=c or s!='playing':break
   y-=c*1056
   if row<4 and y>146+row*222+56:row+=1
   aim=targets[row] if row<4 else 0
   buttons={'ArrowUp'}
   if abs(x-aim)>2:buttons.add('ArrowRight' if x<aim else 'ArrowLeft')
   if 65<n%115<80:buttons.add('Space')
   for k in held-buttons:page.keyboard.up(k)
   for k in buttons-held:page.keyboard.down(k)
   held=buttons
   if n==88:snap('block'+str(c))
   if c==2 and 967<y<971:snap('shelter')
  for k in held:page.keyboard.up(k)
  held=set()
  print(c,s,check,int(y),rem,deaths)
  assert (c<2 and check==c+1) or (c==2 and s=='won')
 runblock(0)
 tick(90)
 snap('horde')
 tick(60)
 assert tick(1)[0]=='dead'
 tick(100)
 assert page.evaluate("state==='playing'&&game.check===1&&game.player.y===BLOCK")
 print('checkpoint restoration passed')
 runblock(1)
 runblock(2)
 snap('end')
 page.keyboard.press('Enter')
 assert page.evaluate("state==='home'")
 assert errors==[],errors
 b.close()
