const {chromium}=require('playwright-core')
const verify=process.argv[2]==='verify'
require("child_process").execFileSync(process.execPath,verify?['build.cjs','debug']:['build.cjs'])
;(async()=>{
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--allow-file-access-from-files']})
try {
const page=await b.newPage({viewport:{width:+process.env.W||1366,height:+process.env.H||768}})
page.on("console",m=>console.log(m.text().slice(0,700)));page.on('pageerror',e=>console.log(e.stack))
await page.goto(require("url").pathToFileURL(require('path').resolve(verify?'debug.html':'../爆破街区.html')).href)
await page.waitForSelector('#load',{state:'hidden',timeout:12000})
require('fs').mkdirSync('checks',{recursive:true})
let shot=async name=>page.screenshot({path:'checks/'+name+'.jpg',quality:92,timeout:20000})
if(verify)await require('./verify.js')(page,shot)
else await require('./live.js')(page,shot)
}finally{await b.close()}
})()
