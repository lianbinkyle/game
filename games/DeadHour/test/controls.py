from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 page=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((base.parent.parent/'日落尸潮.html').as_uri())
 def snap(name):
  page.screenshot(path=str(base/(name+'.png')))
 snap('phone')
 page.tap('#guide')
 snap('phguide')
 page.tap('#accept')
 page.tap('#sound')
 assert page.evaluate('muted')
 page.tap('#sound')
 assert page.evaluate('!muted')
 session=page.context.new_cdp_session(page)
 r=page.locator('#stick').bounding_box()
 l=page.locator('#look').bounding_box()
 stick=dict(x=r['x']+r['width']/2+22,y=r['y']+10,id=2)
 view=dict(x=l['x']+30,y=l['y']+30,id=3)
 for pts in [[stick],[stick,view]]:
  session.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=pts))
 page.wait_for_timeout(450)
 snap('phrun')
 assert page.evaluate('game.player.x>0&&game.player.y>0&&game.focus>.5')
 session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
 page.wait_for_timeout(250)
 assert page.evaluate('stick.x===0&&game.focus<.5')
 page.evaluate('game.left=.2')
 page.wait_for_function("state==='dead'",timeout=3000)
 assert page.evaluate("$('eyebrow').textContent.includes('日落')")
 page.tap('#accept')
 page.tap('#pause')
 page.tap('#back')
 assert page.evaluate("state==='home'")
 print('Mobile touch, mute, unmute, sunset, retry passed')
 print(errors)
 assert not errors
 b.close()
