from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader'])
 page=browser.new_page(viewport={'width':1280,'height':720})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.add_init_script("""let queue=[],now=100
 window.requestAnimationFrame=f=>queue.push(f);
 window.advance=(n=1)=>{for(let i=0;i<n;i++){let old=queue;queue=[];now+=89;old.forEach(fn=>fn(now))}}
 """)
 page.goto((here.parent/'星夜漫骑.html').as_uri())
 def step(n=1):
  page.evaluate('advance('+str(n)+')')
  assert not errors,errors
 def press(k,n=1):
  for _ in range(n):page.keyboard.press(k)
 def val(id):return page.evaluate("document.getElementById('"+id+"').textContent")
 def click(id):page.evaluate("document.getElementById('"+id+"').click()")
 def snap(tag):page.screenshot(path=here/(tag+'.jpg'),quality=92)
 def printval():
  print(*[val(s) for s in ['status','km','distance','carry','sent']],flush=True)
 step(5)
 printval()
 page.keyboard.down('w')
 step(30);printval()
 step(50);page.keyboard.up('w')
 printval();assert int(val('sent'))>0
 press('Enter');assert '分' in val('panel');snap('result')
 click('save');print(val('panel'),flush=True);click('again');step()
 assert val('sent')=='0'
 press('f');step(6);assert val('status')=='步行';snap('walk')
 page.keyboard.down('a');step(6);page.keyboard.up('a')
 press('f');step();press('e');step(15)
 press('Space',3);step(20);printval();assert val('status')=='飞行'
 press('Space',3);step(23);assert val('status')=='骑行'
 click('menu');click('home');step()
 press('Space',3);step(16);page.keyboard.down('w');step(62);page.keyboard.up('w');printval()
 assert int(val('sent'))>0
 press('Enter');click('again');step()
 click('coop');click('join');step()
 page.keyboard.down('ArrowUp');step(18);page.keyboard.up('ArrowUp')
 print(val('p1'),val('p2'),flush=True)
 assert val('p2').split('　')[-1]!='62 m'
 snap('duo')
 press('j',3);step(15);press('Enter')
 print(val('panel'),flush=True)
 click('again');click('coop');click('join')
 click('view');click('first');step(7)
 click('view');click('stereo');step(5)
 press('v');step()
 page.keyboard.down('w');step(13);page.keyboard.up('w')
 page.keyboard.down('s');step(14);page.keyboard.up('s');assert int(val('km'))==0
 press('w');step();press('Escape');assert '稍歇' in val('panel');click('resume')
 page.reload();step();click('rank');assert '夜行者' in val('panel')
 print('All tests passed',flush=True);browser.close()
