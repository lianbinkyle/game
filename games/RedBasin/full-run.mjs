import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {generate,goals,lines} from './world.mjs'
import assert from 'node:assert/strict'
generate()
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader']})
try {
 const page=await browser.newPage({viewport:{width:1100,height:700}})
 let errors=[]
 page.on('pageerror',e=>{console.error(e);errors.push(e)})
 page.on('console',m=>{if(['error','log'].includes(m.type()))console.log(m.text().slice(0,500))})
 await page.addInitScript(()=>{
   let q=[],now
   window.requestAnimationFrame=cb=>q.push(cb)
   window.tick=()=>{now=now===undefined?performance.now()+125:now+100;let batch=q;q=[];batch.forEach(cb=>cb(now))}
   window.startTest=async()=>{while(!window.ready){window.tick();await new Promise(r=>setTimeout(r,25))}}
 })
 await page.goto(pathToFileURL('../赤岩荒境.html').href)
 await page.evaluate(()=>window.startTest())
 let result=await page.evaluate(async({path,goals})=>{
   const {hypot,atan2,sin,cos,abs,sign}=Math
   const data=()=>JSON.parse(localStorage.getItem('red-basin-field-v1'))
   const event=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}))
   function press(code){event(code,true);event(code,false)}
   let down=new Set()
   function keys(...input){
    for(let k of down)if(!input.includes(k))event(k,false)
    for(let k of input)if(!down.has(k))event(k,true)
    down=new Set(input)
   }
   const advance=n=>{while(n--)window.tick()}
   press('KeyL');press('KeyX');press('KeyT')
   let index=path.findIndex(p=>p[1]<218),n=0,prev=[0,218],yaw=0,stalled=0
   for(let frame=0;frame<4000;frame++){
    let [,,x,z,v]=window.probe()
    if(hypot(x-prev[0],z-prev[1])>.04)yaw=atan2(x-prev[0],prev[1]-z)
    prev=[x,z]
    let target=goals[n],range=([i,j])=>hypot(i-x,j-z)
    if(range(target)<4.8){
      keys('Space');advance(9)
      keys()
      if(n===2){
       press('KeyQ')
       for(let j=0;j<2;j++)document.getElementById('world').dispatchEvent(new WheelEvent('wheel',{deltaY:120}))
       advance(2)
      }
      keys(n===3?'KeyF':'KeyE');advance(n===2?28:20);keys()
      let stored=data()
      if(!stored?.completed.includes(n))throw Error('survey failed '+n+' '+document.getElementById('action').innerText+' '+JSON.stringify(stored))
      console.log('station '+(n+1)+' '+JSON.stringify({x,z,dist:stored.v.dist,fuel:stored.v.fuel,completed:stored.completed,won:stored.won}))
      n++;if(n===5)return {stored,screen:document.getElementById('layer').innerText}
      continue
    }
    while(index<path.length-1&&range(path[index])<5.7)index++
    let [tx,tz]=path[index],ang=atan2(tx-x,z-tz)-yaw,delta=atan2(sin(ang),cos(ang))
    keys('KeyW',...(abs(delta)>.062?[delta>0?'KeyD':'KeyA']:[]))
    window.tick()
    stalled=abs(v)<.08?stalled+1:0
    if(stalled>40||range(path[index])>14)throw Error('drive stopped '+JSON.stringify({x,z,yaw,v,index,tx,tz,warning:document.getElementById('warning').innerText}))
    if(frame%60===0)await new Promise(r=>setTimeout(r,0))
   }
   throw Error('timeout')
 },{path:lines[0].map(p=>[p.x,p.z]),goals})
 console.log(result.screen)
 assert(result.stored.won&&result.screen.includes('科考完成'))
 assert.equal(result.stored.v.recoveries,0)
 await page.screenshot({path:'full-run.jpg',quality:92})
 await page.reload()
 await page.evaluate(()=>window.startTest())
 let after=await page.evaluate(()=>[window.probe().slice(2,4),document.getElementById('objective').innerText])
 console.log('reloaded',after)
 assert.deepEqual(after[0],[result.stored.v.x,result.stored.v.z])
 assert.equal(after[1],goals[5][2])
 assert.equal(errors.length,0)
 console.log('PASS')
} finally {await browser.close()}
