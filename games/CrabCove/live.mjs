import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL,fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try {
 const p=await browser.newPage({viewport:{width:1366,height:768}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
 await p.context().setOffline(true)
 await p.goto(pathToFileURL('../小钳渔屋.html').href)
 await p.waitForSelector('#cast')
 console.log('boot',await p.locator('#clock').textContent())
 const data=await p.evaluate(async()=>{
 const frames=[]
 let prev=performance.now()
 const start=prev
 while(prev-start<2100){await new Promise(requestAnimationFrame);const t=performance.now();frames.push(t-prev);prev=t}
 return {fps:1000*frames.length/(prev-start),frames:frames.slice(-8)}
 })
 console.log(data)
 await p.keyboard.press('Space')
 await p.waitForFunction(()=>!document.getElementById('meter').hidden)
 await p.evaluate(()=>new Promise((resolve,reject)=>{
 const el=id=>document.getElementById(id)
 function loop(){
 const a=parseFloat(el('arrow').style.left),l=parseFloat(el('green').style.left),w=parseFloat(el('green').style.width)
 if(el('meter').hidden){reject(new Error('missed'));return}
 if(a>l&&a<l+w){el('cast').click();resolve();return}
 requestAnimationFrame(loop)
 }
 loop()
 }))
 await p.waitForFunction(()=>document.getElementById('count').textContent.startsWith('1'))
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('#cover').isVisible(),true)
 let value=await p.locator('#clock').textContent()
 await p.waitForTimeout(1200)
 assert.equal(await p.locator('#clock').textContent(),value)
 await p.keyboard.press('Escape')
 await p.keyboard.press('e')
 const coins=await p.locator('#coins').textContent()
 assert.ok(+coins>=26)
 await p.reload();await p.waitForSelector('#cast')
 assert.equal(await p.locator('#coins').textContent(),coins)
 assert.deepEqual(errors,[])
 console.log('Production offline, timed cast, pause and saved sale passed',coins)
}finally{await browser.close()}
