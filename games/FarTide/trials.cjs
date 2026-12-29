const fs=require('fs'),es=require('esbuild'),path=require('path'),assert=require('assert')
const {chromium}=require('playwright-core')
const src=fs.readFileSync('game.js','utf8')+`
window.runTrial=(i,fps)=>{
 retry();choose(i%6);speed=0;throttle=1;started=true;dt=1/fps
 let log=[],time=0,bumps=0,top=0
 for(let frame=0;frame<fps*150&&state==='sail';frame++){
  let [a,b]=gates[stage],angle=atan2(a-x,z-b)-yaw
  let err=atan2(sin(angle),cos(angle))-turn/(2+4*ship.helm)
  let delta=Math.abs(err)
  pressed={w:true,d:err>.012,a:err<-.012};let old=stage
  step();if(impact===1)bumps++
  if(stage!==old){
    log.push(stage)
    if(i===6&&stage<6){
     let old=[x,z,yaw,throttle,stage,elapsed].join()
     choose(stage)
     if(old!==[x,z,yaw,throttle,stage,elapsed].join())throw Error('switched position')
    }
  }
  if(speed>ship.limit+1e-6)throw Error('cap')
  if(!time&&speed>=ship.limit-1e-6)time=elapsed
  top=Math.max(top,speed*1.943844)
 }
 return [ship.name,top.toFixed(1),time.toFixed(2),log.join(''),bumps,elapsed.toFixed(2)]
}
window.atSpeed=(i,phase,m=0)=>{
 retry();choose(i);throttle=1;started=true;dt=1/60;t=phase;speed=ship.limit;mode=m;camDist=0
 lastNote=0;swell=height(0,0);world();gl.render(scene,camera);hudFrame()
}
`
const js=es.buildSync({stdin:{contents:src,resolveDir:__dirname},bundle:true,write:false,minify:true,alias:{three:path.resolve('node_modules/three/build/three.module.js')}}).outputFiles[0].text
;(async()=>{
let browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:1024,height:630}});page.on('pageerror',e=>console.log(e.message))
await page.addInitScript(()=>{window.requestAnimationFrame=()=>1})
await page.goto(require('url').pathToFileURL(path.resolve('shell.html')).href)
await page.addScriptTag({content:js})
await page.keyboard.press('m')
for(let fps of [60,15])for(let i=0;i<=6;i++){
let res=await page.evaluate(([i,f])=>runTrial(i,f),[i,fps]);console.log(fps,i,...res)
}
for(let i=0;i<6;i++){
 for(let m=0;m<2;m++){
 await page.evaluate(([i,m])=>atSpeed(i,1.45,m),[i,m]);await page.screenshot({path:(m?'front':'ship')+(i+1)+'.jpg',quality:91})
 }
}
}finally{await browser.close()}})()

