module.exports=async(page,shot)=>{
let goto=async(a,p,d,name)=>{await page.evaluate(([a,p,d])=>cam(a,p,d),[a,p,d]);await shot(name)}
let tick=t=>page.evaluate(t=>advance(t,true),t)
let click=async(x,y,z)=>{let [u,v]=await page.evaluate(p=>aimWorld(...p),[x,y,z]);console.log('click',u,v);await page.mouse.click(u,v)}
await goto(.625,.64,43,"orbit")
await goto(.04,.06,37,"side")
await goto(3.85,.11,36,"rear")
await goto(.625,-.047,50,"far")
await goto(.625,.64,43,"top")
await click(4.6,.7,6)
await tick(9)
await click(-20.55,12,3)
await click(3,9,-20.6)
await tick(12)
for(let i=0;i<12;i++){
 let pt=await page.evaluate(()=>{let el=[...document.querySelectorAll(".pin")].find(e=>!e.hidden&&e.bad);if(el){let r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}});if(!pt)break
 console.log('clearing',pt)
 await page.mouse.click(...pt,{button:'right'})
 await tick(3)
}
await page.evaluate(()=>advance(.6))
await shot('end');if(!await page.locator('#done').isVisible())throw new Error('Course incomplete')
await page.click('#reset')
await page.evaluate(()=>advance(.1))
await shot('reset')

}