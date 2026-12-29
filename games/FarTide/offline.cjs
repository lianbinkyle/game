const {chromium}=require('playwright-core'),assert=require('assert');
const file=require('url').pathToFileURL(require('path').resolve('../远汐航线.html')).href;
(async()=>{
let browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});let errors=[]
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.context().setOffline(true)
await page.addInitScript(()=>{
 window.requestAnimationFrame=f=>window.tick=f
 window.advance=(n,dt=80)=>{window.tm??=performance.now();while(n--)tick(window.tm+=dt)}
})
await page.goto(file)
await page.evaluate(()=>advance(1));await page.keyboard.down('w')
await page.evaluate(()=>advance(1));await page.keyboard.up('w')
await page.tap('#cam',{force:true,timeout:2500}).catch(async()=>page.dispatchEvent('#cam','click'))
await page.evaluate(()=>advance(1))
assert((await page.textContent('#note')).includes('船头'))
await page.keyboard.press('r')
await page.evaluate(()=>advance(1))
await page.keyboard.down('w')
await page.evaluate(()=>{
 const gl=document.querySelector('#view').getContext('webgl2')
 gl.drawElements=gl.drawArrays=gl.clear=()=>{}
 advance(127)
})
assert.equal(await page.textContent('#count'),'1')
await page.keyboard.up('w')
await page.keyboard.press('r')
assert.equal(await page.textContent('#count'),'0')
await page.reload()
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.farTide01).best),1)
await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{dispatchEvent(new Event('resize'));advance(1)})
await page.touchscreen.tap(342,796)
await page.evaluate(()=>advance(1))
await page.screenshot({path:'touch.jpg',quality:92})
await page.touchscreen.tap(354,34)
assert(await page.isVisible('#cover'))
await page.touchscreen.tap(191,550)
assert.deepEqual(errors,[]);console.log('Offline HTML, progress, retry and touch checked')
}finally{await browser.close()}})()
