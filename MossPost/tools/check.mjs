import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const server=createServer((req,res)=>{
  if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
  const file=path.resolve('www','.'+new URL(req.url,'http://localhost').pathname)
  if(!file.startsWith(path.resolve('www')+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return}
  const ext=path.extname(file).slice(1)
  res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',jpg:'image/jpeg',png:'image/png'})[ext]||'application/octet-stream')
  res.end(fs.readFileSync(file))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let browser
const mobile=process.argv.includes('mobile'),smoke=process.argv.includes('smoke')
try{
  browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
  const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1200,height:750},hasTouch:mobile,isMobile:mobile})
  p.on('pageerror',e=>console.error('page',e));p.on('console',m=>console.log(m.text()))
  const url=process.env.GAME||'http://127.0.0.1:'+server.address().port+'/index.html'
  await p.goto(url+'?q='+(process.env.QUALITY||(mobile?1:2)),{timeout:90000})
  await p.waitForFunction(()=>window.runInfo?.().tri>0,null,{timeout:90000})
  const state=()=>p.evaluate(()=>runInfo())
  const log=async name=>{
    let info=await state()
    let sorted=info.frames.slice(3).sort((a,b)=>a-b)
    info.p95=sorted[Math.floor(sorted.length*.95)];info.mean=sorted.reduce((a,b)=>a+b,0)/sorted.length
    fs.writeFileSync('qa/'+name+'.json',JSON.stringify(info,null,2))
    delete info.frames;console.log(name,info)
    if(info.err)throw Error('GL error')
  }
  const snap=name=>p.screenshot({path:'qa/'+(mobile&&name!=='touch'?'mobile-':'')+name+'.png',timeout:90000})
  await p.waitForTimeout(1000)
  await snap(mobile?'touch':'start')
  await log(mobile?'touch':'start')
  if(!mobile){
    await p.evaluate(()=>document.querySelector('main').style.visibility='hidden')
    await snap('realtime')
    await p.evaluate(()=>document.querySelector('main').style.visibility='visible')
  }
  if(!smoke){
    const until=fn=>p.waitForFunction(fn,null,{timeout:150000})
    const client=await p.context().newCDPSession(p)
    const press=async down=>{
      if(!mobile)return down?p.keyboard.down('w'):p.keyboard.up('w')
      const b=await p.locator('[data-key=w]').boundingBox()
      await client.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:down?[{x:b.x+b.width/2,y:b.y+b.height/2}]:[]})
    }
    await press(true)
    await until(()=>runInfo().y>=-.8)
    await snap('bridge')
    await until(()=>runInfo().y>=3.8)
    await snap('stream')
    await until(()=>runInfo().y>14.45)
    await press(false)
    await until(()=>runInfo().ready&&Math.abs(runInfo().speed)<.1)
    await snap('arrival');await log(mobile?'mobile-arrival':'arrival')
    await p.locator('#action').click()
    await until(()=>runInfo().stage===1)
    await p.locator('#menu').click()
    await p.locator('#weather').click()
    await p.locator('#resume').click()
    await press(true)
    await until(()=>runInfo().y>=26)
    await press(false)
    await until(()=>runInfo().ready&&Math.abs(runInfo().speed)<.1)
    await snap('rain')
    await p.locator('#action').click()
    await until(()=>runInfo().won)
    await snap('delivered')
    await log(mobile?'mobile-run':'desktop-run')
    await p.locator('#resume').click()
    await until(()=>runInfo().stage===0&&!runInfo().won)
    await p.locator('#menu').click()
    await p.locator('#assist').click()
    await p.locator('#quality').click()
    await p.locator('#monitor').click()
    await p.locator('#resume').click()
    await p.keyboard.down('w');await p.keyboard.down('a')
    await until(()=>runInfo().yaw<.28)
    await p.keyboard.up('a');await p.keyboard.up('w');await p.keyboard.down('s')
    await until(()=>runInfo().speed<-.3)
    await p.keyboard.up('s')
    await p.keyboard.press('r')
    await until(()=>Math.abs(runInfo().speed)<.01)
    await p.waitForTimeout(1300)
    await snap('telemetry')
    console.log('PASS: restart, manual steering, reverse, reset')
  }
}finally{if(browser)await browser.close();server.close()}
