import assert from 'node:assert/strict'
export default async(p,snap)=>{
 await p.evaluate(()=>window.testCove.stop())
 const advance=t=>p.evaluate(t=>{window.testCove.advance(t);return window.testCove.read()},t)
 let s=await advance(.2)
 for(const i of [0,2,4,3,5]){
 await p.mouse.click(...s.fish[i])
 for(let j=0;j<14;j++){
 s=await advance(.15)
 if(s.phase=='bite')break
 }
 assert.equal(s.phase,'bite')
 await advance(s.g.center/s.g.speed-s.elapsed)
 await p.keyboard.press('Space')
 s=await advance(1.24)
 if(s.crabState!='rest'&&s.cool===0){await p.keyboard.press('f');s=await advance(.08)}
 if(i===4){assert.ok((await p.locator('#profit').textContent()).includes('拼盘'))}
 }
 assert.equal(s.bag,5)
 assert.equal(await p.locator('#verb').textContent(),'卖鱼')
 const price=+(await p.locator('#profit').textContent()).match(/[0-9]+/)[0]
 console.log('full price',price)
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.equal((await advance(13)).seconds,s.seconds)
 await p.keyboard.press('Escape')
 await p.waitForTimeout(1810)
 await snap('full')
 await p.keyboard.press('Space')
 s=await advance(.21)
 assert.equal(s.money,price)
 assert.equal(s.bag,0)
 await p.keyboard.press('Space')
 s=await advance(1.34)
 assert.equal(s.phase,'bite')
 await p.setViewportSize({width:390,height:844})
 s=await advance(s.g.center/s.g.speed-s.elapsed)
 await p.keyboard.press('Space')
 s=await advance(1.27)
 assert.equal(s.bag,1)
 console.log('Full catch, combo, blur, sale, rotate and recast passed')
}
