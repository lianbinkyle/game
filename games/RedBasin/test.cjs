const {chromium}=require('playwright-core'), {pathToFileURL}=require('url')
;(async()=>{
 let browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--allow-file-access-from-files']})
 try{
 let p=await browser.newPage({viewport:{width:1440,height:900}})
 p.on('console',m=>console.log(m.text().slice(0,2000)));p.on('pageerror',e=>console.log(e))
 await p.goto(pathToFileURL('../赤岩荒境.html').href,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ready,undefined,{timeout:60000})
 console.log(await p.evaluate(()=>window.probe()))
 await p.screenshot({path:'first.jpg',quality:94,timeout:45000})
 if(process.argv[2])await eval('(async()=>{'+require('fs').readFileSync(process.argv[2],'utf8')+'})()')
 }finally{await browser.close()}
})()
