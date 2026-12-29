from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
here=Path(__file__).resolve().parent
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel="chrome",headless=True,args=["--enable-unsafe-swiftshader","--disable-background-timer-throttling"])
 page=browser.new_page(viewport={"width":1440,"height":900})
 page.on("pageerror",lambda e: print('ERROR',e,e.stack,flush=True))
 page.on("console",lambda e: print(e.type,e.text[:500],flush=True))
 page.goto((here.parent/"星夜漫骑.html").as_uri(),wait_until="load")
 page.wait_for_selector("#boot",state="hidden",timeout=30000)
 def snap(name):
  page.screenshot(path=here/(name+".jpg"),quality=94,timeout=30000)
 snap("street")
 if 'flight' in sys.argv:
  for i in range(3): page.keyboard.press('Space')
  page.wait_for_function("document.querySelector('#status').innerText=='飞行'")
  page.evaluate('''()=>new Promise(resolve=>{let i=0;function tick(){if(++i>28)resolve();else requestAnimationFrame(tick)}tick()})''')
  page.wait_for_timeout(2300)
  snap("flight")
 browser.close()
