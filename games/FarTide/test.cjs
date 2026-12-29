const {chromium}=require('playwright-core');
const file=require('url').pathToFileURL(require('path').resolve('../远汐航线.html')).href;
(async()=>{
let browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--allow-file-access-from-files']})
try{
let page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>console.log('ERROR',e.message));page.on('console',m=>console.log(m.text().slice(0,1500)))
await page.goto(file);await page.waitForTimeout(1100);await page.screenshot({path:'view.jpg',quality:92,timeout:45000})
if(process.argv[2]){await page.keyboard.press('c');await page.waitForTimeout(2500);await page.screenshot({path:'bow.jpg'});await page.keyboard.press('c');await page.waitForTimeout(2500);await page.screenshot({path:'side.jpg'});await page.setViewportSize({width:390,height:844});await page.keyboard.press('r');await page.waitForTimeout(1400);await page.screenshot({path:'phone.jpg'})}
}finally{await browser.close()}})()
