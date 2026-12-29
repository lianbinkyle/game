module.exports=async(page,shot)=>{
const keys=async()=>{for(let k of ['m','Space'])await page.keyboard.press(k)
 console.log('toggles',await page.evaluate(()=>[document.querySelector('#slow').className,document.querySelector('#sound').className]))
 for(let k of ['m','Space'])await page.keyboard.press(k)}
await keys()
await page.mouse.click(718,514)
const times=await page.evaluate(async()=>{let times=[];for(let i=0;i<80;i++)times.push(await new Promise(requestAnimationFrame));return [times[0],times.at(-1),Math.round(79000/(times.at(-1)-times[0]))]})
console.log('80 frames',times)
await shot('live')
await page.waitForFunction(()=>document.querySelector('#score').textContent==='3',null,{timeout:25000})
console.log(await page.locator('header').innerText())
await page.mouse.move(718,514);await page.mouse.down();await page.mouse.move(550,670,{steps:6});await page.mouse.up()
await page.mouse.wheel(0,270);await page.waitForTimeout(460);await shot('drag')
await page.locator('#reset').click()
await page.waitForTimeout(200)
console.log(await page.locator('header').innerText())
await shot('original')

}