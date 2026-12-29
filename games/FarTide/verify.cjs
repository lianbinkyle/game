const fs=require('fs'),es=require('esbuild'),path=require('path'),assert=require('assert')
const {chromium}=require('playwright-core')
const source=fs.readFileSync('game.js','utf8')+`
window.test={
 info:()=>({x,z,stage,state,mode,yaw,throttle,speed,stats,t,elapsed,impact}),
 render:()=>{world();gl.render(scene,camera);hudFrame()},
 advance(n){dt=1/60;for(let i=0;i<n&&state==='sail';i++)step();this.render();return this.info()},
 pilot(){
 let log=[],frames=0
 while(state==='sail'&&frames++<10000){
 let [a,b]=gates[stage],angle=atan2(a-x,z-b)-yaw
 let err=atan2(sin(angle),cos(angle))-.18*turn
 pressed={w:true,d:err>.012,a:err<-.012};started=true;dt=1/60
 let last=stage;step()
 if(last!==stage||impact===1)log.push(this.info())
 }
 return log
 }
}
`
const js=es.buildSync({stdin:{contents:source,resolveDir:__dirname},bundle:true,write:false,minify:true,alias:{three:path.resolve('node_modules/three/build/three.module.js')}}).outputFiles[0].text
;(async()=>{
let browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:1280,height:720}})
let errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.addInitScript(()=>{window.requestAnimationFrame=()=>1})
await page.goto(require('url').pathToFileURL(path.resolve('shell.html')).href)
await page.addScriptTag({content:js})
const advance=n=>page.evaluate(n=>test.advance(n),n)
const snap=name=>page.screenshot({path:name+'.jpg',quality:93})
const key=k=>page.keyboard.press(k)
await advance(20);await snap('view')
await page.keyboard.down('w');await page.keyboard.down('d');let a=await advance(52)
assert(a.throttle>.6&&a.yaw>.2);await page.keyboard.up('d');await page.keyboard.up('w')
await key('c');assert((await advance(45)).mode===1);await snap('bow')
await key('c');assert((await advance(60)).mode===2);await snap('side')
await key('Escape');let p=await advance(2);assert(p.state==='pause');assert((await advance(30)).t===p.t)
await key('Escape');await key('r');assert((await advance(0)).stage===0)
await page.keyboard.down('w');await advance(137);await snap('cruise');await page.keyboard.up('w')
let log=await page.evaluate(()=>test.pilot());console.log('gates',log.map(a=>[a.stage,a.elapsed.toFixed(1),a.state,a.impact]))
assert(log.at(-1).stage===6);assert(log.length===6);await key('r');let reset=await advance(0);assert(reset.stage===0&&reset.stats.best===6&&reset.state==='sail'&&reset.mode===0)
await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await advance(110);await snap('phone')
assert.deepEqual(errors,[]);console.log('passed')
}finally{await browser.close()}})()
