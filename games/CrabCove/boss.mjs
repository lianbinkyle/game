import assert from 'node:assert/strict'
export default async(p,snap)=>{
 const state=()=>p.evaluate(()=>window.testCove.read())
 const advance=async t=>{await p.evaluate(t=>window.testCove.advance(t),t);return state()}
 await p.evaluate(()=>window.testCove.stop())
 await snap('preview')
 await p.keyboard.press('Space')
 let s=await advance(62)
 let [x,y]=s.fish[0]
 await p.mouse.click(x,y)
 s=await advance(1.8)
 assert.equal(s.phase,'duel')
 await p.waitForTimeout(1780);await snap('king')
 const {x:left,y:top,width,height}=await p.locator('#cast').boundingBox()
 await p.mouse.move(left+width/2,top+height/2)
 for(let i=0;i<26&&s.phase=='duel';i++){
 if(s.g.pointer<.47)await p.mouse.down()
 else await p.mouse.up()
 s=await advance(.23)
 }
 await p.mouse.up()
 console.log('king',s.phase,s.file.book)
 assert.equal(s.file.book[6],1)
 s=await advance(13)
 assert.equal(s.stolen,1)
 await advance(32);await p.waitForTimeout(1850);await snap('sunset')
 s=await advance(120)
 assert.equal(s.file.day,1)
 await p.locator('#next').click()
 await advance(.25)
 await p.keyboard.press('Escape')
 await snap('guide')
 console.log('passed')
}
