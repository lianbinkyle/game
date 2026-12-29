import assert from 'node:assert/strict'
export default async(p,snap)=>{
 await p.evaluate(()=>window.testCove.stop())
 const advance=t=>p.evaluate(t=>{window.testCove.advance(t);return window.testCove.read()},t)
 let s=await advance(.5)
 console.log(s.fish)
 await snap('portrait')
 for(const [x,y] of s.fish){
 assert.ok(x>10&&x<380&&y<690)
 }
 await p.touchscreen.tap(...s.fish[3])
 s=await advance(1.57)
 assert.equal(s.phase,'bite')
 await advance(s.g.center/s.g.speed-s.elapsed)
 await p.locator('#cast').tap()
 s=await advance(1.39)
 assert.equal(s.bag,1)
 await p.locator('#sell').tap()
 s=await advance(.11)
 assert.ok(s.money>100)
 await p.locator('#pause').tap()
 let t=await advance(3)
 assert.equal(s.seconds,t.seconds)
 console.log('Touch passed')
}
