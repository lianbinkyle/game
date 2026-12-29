import {chromium} from 'playwright-core'
import {pathToFileURL,fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--allow-file-access-from-files']})
const p=await browser.newPage({hasTouch:+process.argv[2]<601,viewport:{width:+process.argv[2]||1440,height:+process.argv[3]||900}})
p.on('pageerror',e=>console.log('error',e.message,e.stack));p.on('console',m=>console.log(m.type(),m.text().slice(0,600)))
await p.context().setOffline(true)
await p.goto(pathToFileURL('../小钳渔屋.html').href+(process.argv[4]?'?test':''))
await p.waitForTimeout(700)
const snap=async(n='shot')=>p.screenshot({path:n+'.png',timeout:20000})
if(process.argv[4])await (await import('./'+process.argv[4]+'.mjs')).default(p,snap)
else await snap()
await browser.close()
