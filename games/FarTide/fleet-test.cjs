const {chromium}=require('playwright-core'),assert=require('assert')
const file=require('url').pathToFileURL(require('path').resolve('../远汐航线.html')).href
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  let page=await browser.newPage({viewport:{width:1220,height:730},hasTouch:true}),errors=[]
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,600))})
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  await page.context().setOffline(true)
  await page.addInitScript(()=>{
   window.requestAnimationFrame=f=>window.tick=f
   window.advance=(n=1)=>{window.tm??=performance.now();while(n--)tick(window.tm+=79)}
   const Base=AudioContext
   window.AudioContext=class extends Base{
    constructor(){
     super();window.audioCtx=this
     const gain=this.createGain()
     const a=window.monitor=this.createAnalyser()
     a.fftSize=8192;a.smoothingTimeConstant=0
     gain.connect(a);a.connect(this.destination)
     Object.defineProperty(this,'destination',{value:gain})
    }
   }
   window.signature=()=>{
    let a=window.monitor,data=new Float32Array(a.frequencyBinCount)
    a.getFloatFrequencyData(data);let peak=Math.max(...data)
    return [Math.round(peak),Math.round(data.indexOf(peak)*audioCtx.sampleRate/a.fftSize)]
   }
  })
  const key=k=>page.keyboard.press(k)
  const snap=name=>page.screenshot({path:name+'.jpg',quality:91})
  const tick=(n=1)=>page.evaluate(n=>advance(n),n)
  await page.goto(file);await tick()
  await key('v');assert(await page.isVisible('#dock'));await snap('fleet')
  let tones=[]
  for(let i=1;i<=6;i++){
   if(i===1)await page.locator('.craft').first().dispatchEvent('click')
   else await key(''+i)
   await tick(2);await page.waitForTimeout(320)
   assert.equal(await page.locator('#shipName').textContent(),['近海渔船','救援艇','水上摩托','竞速快艇','巡航游艇','电动水翼艇'][i-1])
   const [db,hz]=await page.evaluate(()=>signature())
   tones.push(hz);console.log(i,db,hz)
   assert(db>-65);await snap('ship'+i)
   await key('c');await tick();await snap('front'+i)
   await key('c');await tick();await key('c')
  }
  assert(new Set(tones).size>=5)
  await key('m');await page.waitForTimeout(520);assert((await page.evaluate(()=>signature()))[0]<-75)
  await key('m');await key('Escape');await key('v');await key('Escape');assert(await page.isVisible('#cover'))
  await key('Escape')
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>dispatchEvent(new Event('resize')));await tick()
  await page.touchscreen.tap(222,32);assert(await page.isVisible('#dock'));await snap('dock-phone')
  let b=await page.locator('.craft').nth(2).boundingBox();await page.touchscreen.tap(b.x+40,b.y+40);await tick()
  assert.equal(await page.textContent('#shipName'),'水上摩托');await snap('ski-phone')
  await page.reload();await tick();assert.equal(await page.textContent('#shipName'),'水上摩托')
  assert.deepEqual(errors,[]);console.log('OK')
 }finally{await browser.close()}
})()
