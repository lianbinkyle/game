function crossing(y,number){
 ctx.save();ctx.translate(0,-y)
 const rand=randomStream(28)
 box(-184,-31,368,62,'#292334bb')
 for(let x=-176;x<175;x+=23){
  box(x,-24,13,47,'#bdb49e73')
  for(let p=0;p<38;p++)box(x+rand()*12,rand()*44-23,1+Math.floor(rand()*4),2,'#30223288')
 }
 for(const side of [-1,1]){
  let x=side*190
  box(x-3,-42,6,60,'#100c16');box(x-9,-43,18,23,'#17171d')
  box(x-6,-38,12,10,'#49ffb3')
  glow(x,-33,55,'#29f7a3',.65)
 }
 if(number>0){
  box(-182,-2,364,2,'#9cffe4ab')
  box(-40,-15,80,19,'#0a262a');words('W '+(39+number)+' ST',0,-2,'#abffd6',12)
 }
 ctx.restore()
}
function shelter(){
 ctx.save();ctx.translate(0,-GOAL)
 box(-210,-800,420,802,'#121322')
 for(let k=-204;k<202;k+=24){
  box(k,-127,22,123,'#27313a')
  box(k+2,-122,2,120,'#435055')
  box(k,0,24,7,'#090c14')
  box(k,-17,22,10,'#a0742a')
  box(k+6,-17,9,10,'#16141c')
 }
 box(-71,-103,142,110,'#0c111a');box(-57,-80,114,82,'#356361')
 for(let i=0;i<10;i++)box(-51,-68+i*7,102,5,'#15292d')
 box(-66,-103,132,25,'#1c403b');words('+ SHELTER 07',0,-85,'#caffe4',17)
 for(const s of [-1,1]){
  box(s*58-2,-72,4,76,'#8effce')
  glow(s*58,-36,75,'#46ffb5',.5)
 }
 glow(0,0,100,'#5fffd6',.42);box(-55,1,110,3,'#bcffce')
 for(let j=0;j<3;j++)for(let i=-10;i<=10;i++)box(i,20+j*13+Math.abs(i)*.7,1,5,'#98ffca')
 ctx.restore()
}
function drawGame(t){
 const p=game.player,focus=game.focus
 scale=(w<550?1:1.12)-focus*.20
 const px=w/2,py=h*(.665+.08*focus)
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#080812';ctx.fillRect(0,0,w,h)
 ctx.save()
 ctx.translate(Math.round(px),Math.round(py+p.y*scale))
 ctx.scale(scale,scale)
 const top=p.y+py/scale,bottom=p.y-(h-py)/scale
 for(let n=Math.floor(-top/TILE);n<=Math.floor(-bottom/TILE);n++){
  ctx.save();ctx.translate(0,n*TILE)
  if(n%2)ctx.scale(-1,1)
  ctx.drawImage(road,-TILE/2,0,TILE,TILE+1)
  glow(-224,269,56,'#ff8831',.26)
  glow(253,342,64,'#ff6311',.29)
  glow(-262,194,66,'#ff0a22',.18+.07*Math.sin(t*5))
  ctx.restore()
 }
 // A last band of sunset between the towers travels along the avenue.
 for(let k=Math.floor(bottom/530);k<=Math.ceil(top/530);k++){
  ctx.save();ctx.translate(0,-530*k+160)
  ctx.transform(1,-.42,0,1,0,0)
  const beam=ctx.createLinearGradient(0,-112,0,110)
  beam.addColorStop(0,'#ff430000');beam.addColorStop(.07,'#ff450031')
  beam.addColorStop(.51,'#ff6c2040');beam.addColorStop(.91,'#ff4c0023')
  beam.addColorStop(1,'#ff610000')
  ctx.globalAlpha=game.left/LIMIT
  ctx.fillStyle=beam;ctx.fillRect(-264,-112,528,222)
  for(let n=0;n<5;n++)box(-264,n*13-65,528,n===0?6:2,'#05051c3b')
  ctx.restore()
 }
 if(game.left<38)box(-400,-top,800,top-bottom,'rgba(5,8,35,'+(.30*(1-game.left/38))+')')
 for(let i=0;i<3;i++)if(i*BLOCK<top+100&&i*BLOCK>bottom-80)crossing(i*BLOCK,i)
 if(top>GOAL-100)shelter()
 if(p.y<30){
  for(let i=-9;i<=9;i++)box(i,-63+Math.abs(i),1,4,'#f8dd95')
 }
 glow(p.x,-p.y-18,92,'#ffab59',.16)
 ctx.save();ctx.translate(p.x,-p.y-21)
 if(p.front)ctx.scale(1,-1)
 const len=150+focus*155,spread=49+focus*42
 const cone=ctx.createLinearGradient(0,0,0,-len)
 cone.addColorStop(0,'#fff3af55');cone.addColorStop(1,'#ffeaa000')
 ctx.fillStyle=cone;ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(-spread,-len)
 ctx.lineTo(spread,-len);ctx.lineTo(6,0);ctx.fill()
 ctx.restore()
 const actors=[]
 for(const car of cars){
  if(car.y<bottom-70||car.y>top+70)continue
  for(let i=0;i<23;i++){
   box(car.x-car.hw+Math.round(i*.52),-car.y+car.hh+i,car.hw*2,1,'#08051a6b')
  }
  actors.push({y:car.y-car.hh,paint:()=>taxi(car,t)})
 }
 for(const z of game.enemies){
  if(z.y<bottom-60||z.y>top+70)continue
  if(z.age>=z.delay){
   actors.push({y:z.y,paint:()=>{
    glow(z.x,-z.y-12,26,'#ff2406',.24)
    person(z.x,-z.y,t*10+z.id,z.id+1,p.x-z.x)
   }})
  }else if(z.age>0&&focus>.35){
   const r=16+(t*28)%20
   glow(z.x,-z.y,r,'#ff421a',.55)
   words('!',z.x,-z.y-7,'#ffdf96',20)
  }
 }
 const wave=game.wave
 if(wave>bottom-20){
  for(let i=0;i<75;i++){
   const x=((i*41)%363)-180+Math.sin(t*5+i)*5
   const y=wave-Math.floor(i/9)*16-Math.abs(Math.sin(i*8))*12
   if(y>bottom-40)actors.push({y,paint:()=>person(x,-y,t*13+i,i+1,Math.sin(i))})
  }
 }
 actors.push({y:p.y,paint:()=>{
  person(p.x,-p.y,p.stride,0,p.dir,p.moving,p.front)
  if(game.elapsed<4||focus>.1){
   for(let i=0;i<5;i++)box(p.x-5+i,-p.y-48+i+Math.sin(t*5)*2,11-i*2,1,'#fff2cd')
  }
 }})
 actors.sort((a,b)=>b.y-a.y).forEach(a=>a.paint())
 for(const car of cars)if(car.y>=bottom-90&&car.y<=top+50)fumes(car,t)
 ctx.restore()
 const vig=ctx.createRadialGradient(px,py,25,px,py,Math.max(300,h*.81))
 vig.addColorStop(0,'#07031100');vig.addColorStop(.63,'#05051522');vig.addColorStop(1,'#030310d8')
 ctx.fillStyle=vig;ctx.fillRect(0,0,w,h)
 const curtain=(w-660*scale)/2
 if(curtain>-75){
  for(let side of [-1,1]){
   ctx.save();ctx.translate(side<0?0:w,0);ctx.scale(-side,1)
   let wall=ctx.createLinearGradient(Math.max(curtain,0),0,curtain+108,0)
   wall.addColorStop(0,'#070810');wall.addColorStop(1,'#07081000')
   ctx.fillStyle=wall;ctx.fillRect(0,0,curtain+108,h);ctx.restore()
  }
 }
 if(p.y-wave<190||game.left<10){
  let red=ctx.createLinearGradient(0,h*.6,0,h)
  red.addColorStop(0,'#d9210700');red.addColorStop(1,'#d92107bb')
  ctx.globalAlpha=.66+.23*Math.sin(t*6)
  ctx.fillStyle=red;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1
 }
}
