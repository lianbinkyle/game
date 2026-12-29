'use strict'
const app=$('app'), BLOCK=1056, GOAL=3*BLOCK, TILE=716, LIMIT=54
const keys=new Set(), stick={x:0,y:0}
let state='home',game,muted=false,autoRetry=0
let clockTime=0,prev=performance.now(),lastPaint=-1
const cars=[]
// Each row spans four lanes. A V indicates a taxi parked lengthwise.
const layout=[
 ['.XX.','XV.X','.XXX','XX..'],
 ['X.XX','XXX.','V.XX','.XXV'],
 ['.XXX','XX.V','X.XX','XXX.']
]
layout.forEach((rows,i)=>rows.forEach((row,j)=>{
 Array.from(row).forEach((slot,k)=>{
  if(slot==='.')return
  const id=cars.length,vertical=slot==='V',a=(vertical?Math.PI/2:0)+(id%2?Math.PI:0)+Math.sin(id*7)*.085
  cars.push({x:(k-1.5)*92,y:i*BLOCK+146+j*222+(id*11%17)-8,a,id,vertical,
    hw:vertical?24:45,hh:vertical?46:23})
 })
}))

const audioBus={
 ctx:null,active:new Set(),loading:null,
 init(){
  const AC=window.AudioContext||window.webkitAudioContext
  if(!AC)return
  if(this.ctx){this.ctx.resume();return}
  const ac=this.ctx=new AC()
  this.master=ac.createGain()
  this.master.gain.value=muted?0:.83
  const limiter=ac.createDynamicsCompressor()
  this.master.connect(limiter);limiter.connect(ac.destination)
  this.loading=Promise.all(['street','snarl'].map(async name=>{
   const bytes=Uint8Array.from(atob(media[name].split(',')[1]),c=>c.charCodeAt(0))
   this[name]=await ac.decodeAudioData(bytes.buffer)
  })).then(()=>{
   this.ambience=ac.createBufferSource();this.ambience.buffer=this.street
   this.ambience.loop=true
   this.bed=ac.createGain();this.bed.gain.value=.42
   this.ambience.connect(this.bed).connect(this.master);this.ambience.start()
  }).catch(()=>{this.failed=true})
 },
 // Non-musical impacts, heartbeats, radio clicks and footfalls.
 thud(f,d,level,noise=false){
  const ac=this.ctx
  if(!ac||muted)return
  const now=ac.currentTime,g=ac.createGain()
  let src
  if(noise){
   src=ac.createBufferSource()
   src.buffer=ac.createBuffer(1,Math.ceil(ac.sampleRate*d),ac.sampleRate)
   const data=src.buffer.getChannelData(0)
   for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
   const filter=ac.createBiquadFilter()
   filter.frequency.value=f;src.connect(filter).connect(g)
  }else{
   src=ac.createOscillator();src.frequency.setValueAtTime(f,now)
   src.frequency.exponentialRampToValueAtTime(f*.36,now+d);src.connect(g)
  }
  g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(level,now+.007)
  g.gain.exponentialRampToValueAtTime(.0001,now+d)
  g.connect(this.master);src.start(now);src.stop(now+d)
 },
 position(pan,x,y){
  // Use the listener's local coordinates. Negative Z is ahead.
  pan.setPosition(x/48,0,-y/95)
 },
 growl(z,loud=1){
  const ac=this.ctx
  if(!this.snarl)return
  const pan=ac.createPanner(),src=ac.createBufferSource(),gain=ac.createGain()
  pan.panningModel='HRTF';pan.distanceModel='inverse';pan.refDistance=1.8;pan.rolloffFactor=.34
  this.position(pan,z.x-game.player.x,z.y-game.player.y)
  gain.gain.value=2.7*loud
  src.buffer=this.snarl;src.playbackRate.value=.72+z.id%6*.09
  src.connect(pan).connect(gain).connect(this.master)
  const item={src,pan,z}
  this.active.add(item)
  src.onended=()=>this.active.delete(item);src.start()
 },
 stop(){for(const a of this.active)a.src.stop();this.active.clear()},
 update(){
  for(let a of this.active)this.position(a.pan,a.z.x-game.player.x,a.z.y-game.player.y)
 }
}
function setState(next){
 state=app.dataset.state=next
 keys.clear();resetStick()
 $('shade').hidden=!['paused','guide','dead'].includes(next)
 $('close').hidden=next==='dead'
 if(next==='home'||next==='won')$('scene').style.backgroundImage='url('+media[next==='home'?'cover':'ending']+')'
 if(audioBus.ctx&&next!=='playing')audioBus.stop()
 if(audioBus.bed)audioBus.bed.gain.setTargetAtTime(next==='playing'?.45:.16,audioBus.ctx.currentTime,.12)
 document.activeElement?.blur()
}
function showPanel(type,title,tag,copy,action){
 setState(type)
 $('eyebrow').textContent=tag;$('heading').textContent=title
 $('copy').innerHTML=copy;$('accept').textContent=action
 $('back').hidden=type==='guide'
}
function guide(){
 showPanel('guide','生存指南','NYC  /  第七大道',
 '<p>日落前沿第七大道<strong>向上</strong>，绕开出租车，进入第 42 街中央的绿色避难所。</p>'+
 '<p><strong>方向键 / WASD</strong>　移动，可斜向跑动。<br><strong>按住空格</strong>　放慢脚步，拉远视野，查看伏击位置。触屏可用摇杆和查看键。</p>'+
 '<p>听到哪边嘶吼，就往另一边绕。别让身后的尸群追上。通过绿色横街会自动存档。</p>','开始逃生')
}
function pause(){
 if(state!=='playing')return
 showPanel('paused','已暂停','W '+(39+game.check)+' ST  /  第七大道',
 '<p>向上走，赶在日落前进入绿色避难所。</p><p>方向键或 WASD 移动，按住空格查看伏击位置。听到嘶吼就往另一侧绕。</p>','继续逃生')
}
function resume(){setState('playing');audioBus.init();prev=performance.now()}
function announce(s,d=2){game.banner=s;game.notice=d}
function spawnEnemies(check){
 // Timed ambushes. Each starts with a sound cue at the actual point of origin.
 const ambushes=[
 [[276,-1],[695,1],[929,-1]],
 [[261,1],[477,-1],[690,1],[931,1]],
 [[252,1],[459,-1],[688,1],[900,-1],[955,1]]
 ]
 return ambushes.flatMap((rows,i)=>i<check?[]:rows.map(([y,s],k)=>({
   id:i*5+k,x:s*177,y:y+i*BLOCK,home:y+i*BLOCK,side:s,age:0,
   speed:44+i*7+k%2*7,delay:i===2&&k===4?1.64:1.12,trigger:208+(k%2)*19
 })))
}
function reset(newRun){
 if(newRun){
  game={check:0,saved:LIMIT,falls:0,elapsed:0}
 }
 const c=game.check,y=c*BLOCK
 Object.assign(game,{
  player:{x:0,y,dir:1,front:false,moving:false,stride:0},left:game.saved,
  enemies:spawnEnemies(c),wave:y-246,focus:0,beat:0,step:0,notice:0,
  cue:0,caption:'',elapsed:0,roar:0
 })
 resume()
 announce(c?'已返回检查点  ·  西 '+(39+c)+' 街':'曼哈顿  ·  第七大道　 ↑　向上逃往避难所',2.2)
 updateHUD()
}
function caught(reason){
 game.falls++
 showPanel('dead','被尸群吞没',reason,'<p>即将返回西 '+(39+game.check)+' 街检查点。<br>按住查看键，提前找出丧尸藏身的位置。</p>','立即重试')
 autoRetry=3.2
 audioBus.thud(103,.9,.6);audioBus.thud(1700,.42,.28,true)
 audioBus.growl({...game.player,id:2},1.2)
}
function won(){
 setState('won')
 $('stats').textContent='成功逃脱　 /　 剩余 '+Math.ceil(game.left)+' 秒　 /　 倒下 '+game.falls+' 次'
 audioBus.thud(89,1.15,.5);audioBus.thud(1600,.66,.31,true)
 setTimeout(()=>{if(state==='won')audioBus.thud(3800,.72,.13,true)},3700)
}
function activate(){
 switch(state){
  case 'guide':case 'home':reset(true);break
  case 'paused':resume();break
  case 'dead':reset(false);break
  case 'won':setState('home');break
 }
}
function clear(x,y,r){
 if(Math.abs(x)>176||y<game.check*BLOCK-40||y>GOAL+1)return false
 for(const car of cars){
  if(Math.abs(car.y-y)>car.hh+r||Math.abs(car.x-x)>car.hw+r)continue
  const dx=Math.max(0,Math.abs(x-car.x)-car.hw+4)
  const dy=Math.max(0,Math.abs(y-car.y)-car.hh+4)
  if(dx*dx+dy*dy<(r+4)**2)return false
 }
 return true
}
function move(p,dx,dy,r){
 if(clear(p.x+dx,p.y,r))p.x+=dx
 if(clear(p.x,p.y+dy,r))p.y+=dy
}
function step(dt){
 const g=game,p=g.player
 g.elapsed+=dt;g.left=Math.max(0,g.left-dt)
 g.notice-=dt;g.cue-=dt;g.beat-=dt;g.step-=dt;g.roar-=dt
 const focus=keys.has('Space')
 g.focus+=((focus?1:0)-g.focus)*(1-Math.exp(-dt*10))
 const has=(a,b)=>Number(keys.has(a)||keys.has(b))
 let dx=has('ArrowRight','KeyD')-has('ArrowLeft','KeyA')+stick.x
 let dy=has('ArrowUp','KeyW')-has('ArrowDown','KeyS')+stick.y
 const len=Math.max(1,Math.hypot(dx,dy)),speed=dt*(focus?56:105)/len
 const beforeX=p.x,beforeY=p.y
 if(g.left>0)move(p,dx*speed,dy*speed,8)
 if(dx)p.dir=Math.sign(dx)
 if(dy)p.front=dy<0
 const dist=Math.hypot(p.x-beforeX,p.y-beforeY)
 p.moving=dist>.01
 if(p.moving){
  p.stride+=dist*.155
  if(g.step<=0){
   g.step=focus?.36:.213
   audioBus.thud(126,.12,.096);audioBus.thud(1400,.083,.058,true)
  }
 }
 if(p.y>=GOAL-3&&Math.abs(p.x)<52&&g.left>0){won();return}
 if(p.y>GOAL-72)announce('进入中央绿色通道',.15)
 if(g.left>0&&g.check<2&&p.y>=(g.check+1)*BLOCK){
  g.check++
  g.saved=Math.max(g.left,(3-g.check)*18)
  g.enemies=g.enemies.filter(z=>z.home>p.y)
  g.wave=Math.min(g.wave,p.y-210)
  announce('检查点已保存  ·  西 '+(39+g.check)+' 街')
  audioBus.thud(1020,.16,.14)
 }
 g.wave=Math.max(p.y-265,g.wave+dt*(g.left>0?54:245))
 if(g.left<=0)g.wave=Math.max(g.wave,p.y-155)
 if(p.y-g.wave<9){caught(g.left?'身后的尸群追上了你':'日落了，避难所已封闭');return}
 let danger=p.y-g.wave
 for(let z of g.enemies){
  if(!z.age&&z.home-p.y<z.trigger){
   audioBus.growl(z)
   g.caption=g.cue>0?'◀　两侧有嘶吼　▶':z.side<0?'◀　左侧有嘶吼':'右侧有嘶吼　▶'
   g.cue=z.delay+.12
   z.age=.001
  }
  if(!z.age)continue
  z.age+=dt
  if(z.age<z.delay)continue
  let vx=p.x-z.x,vy=p.y-z.y,d=Math.hypot(vx,vy)
  if(d<15){caught('丧尸从车阵里扑了出来');return}
  danger=Math.min(danger,d)
  if(d>490)continue
  if(z.age<z.delay+.71){
   z.x-=z.side*dt*z.speed*1.52
  }else{
   const u=dt*z.speed/d
   move(z,vx*u,vy*u,7)
  }
 }
 if(g.roar<0&&p.y-g.wave<155){
  g.roar=2.4
  audioBus.growl({id:0,x:p.x,y:g.wave},.7)
 }
 if(g.beat<=0&&(danger<118||g.left<11)){
  g.beat=danger<60?.38:.68;audioBus.thud(91,.26,.26)
 }
}
function updateHUD(){
 let g=game,seconds=Math.ceil(g.left)
 $('timer').textContent='00:'+String(seconds).padStart(2,'0')
 $('timer').style.color=seconds<=10?'#ff462c':''
 $('distance').textContent='避难所 '+Math.max(0,Math.ceil((GOAL-g.player.y)/16))+' m'
 $('street').textContent='西 '+(39+g.check)+' 街'
 $('progress').style.width=clamp(g.player.y/GOAL*100,0,100)+'%'
 $('banner').textContent=g.notice>0?g.banner:''
 $('warning').textContent=g.left<=0?'日落  ·  尸潮来袭':g.cue>0?g.caption:g.player.y-g.wave<155?'身后有尸群　快跑！':''
}
function resetStick(){
 stick.x=stick.y=0
 $('stick').firstElementChild.style.transform=''
}
$('stick').onpointerdown=e=>{
 const el=e.currentTarget
 el.setPointerCapture(e.pointerId)
 const r=el.getBoundingClientRect()
 el.onpointermove=ev=>{
  const x=ev.clientX-r.left-r.width/2,y=ev.clientY-r.top-r.height/2
  const len=Math.max(32,Math.hypot(x,y))
  stick.x=x/len;stick.y=-y/len
  el.firstElementChild.style.transform='translate('+stick.x*32+'px,'+(-stick.y*32)+'px)'
 }
 el.onpointermove(e)
}
$('stick').onlostpointercapture=()=>{$('stick').onpointermove=null;resetStick()}
$('look').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.add('Space')}
$('look').onlostpointercapture=()=>keys.delete('Space')
$('start').onclick=$('accept').onclick=activate
$('back').onclick=$('replay').onclick=()=>setState('home')
$('close').onclick=()=>state==='paused'?resume():setState('home')
$('guide').onclick=guide
$('pause').onclick=pause
$('sound').onclick=()=>{
 muted=!muted
 audioBus.init()
 if(audioBus.ctx)audioBus.master.gain.setTargetAtTime(muted?0:.83,audioBus.ctx.currentTime,.01)
 $('sound').innerHTML=icon(muted?'mute':'sound')
 $('sound').ariaLabel=$('sound').title=muted?'开启声音':'静音'
}
if(!document.fullscreenEnabled)$('full').hidden=true
$('full').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
 }catch{$('full').hidden=true}
}
document.onfullscreenchange=()=>{
 const full=!!document.fullscreenElement
 $('full').innerHTML=icon(full?'exit':'full')
 $('full').ariaLabel=$('full').title=full?'退出全屏':'全屏'
}
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return
 const k=e.code
 if(k==='Escape'){
  if(state==='playing')pause()
  else if(state==='paused')resume()
  else if(state==='guide')setState('home')
  return
 }
 if(e.target.tagName==='BUTTON'&&(k==='Enter'||k==='Space')&&e.target.matches(':focus-visible')&&state!=='playing')return
 if(k==='Enter'&&state!=='playing'){if(!e.repeat)activate();return}
 if(!['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(k))return
 e.preventDefault()
 if(state==='playing')keys.add(k)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();resetStick();pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function frame(now){
 const dt=clamp((now-prev)/1000,0,.1)
 prev=now;clockTime+=dt
 if(state==='playing'){
  for(let left=dt;left>0&&state==='playing';left-=1/120)step(Math.min(left,1/120))
  audioBus.update()
  updateHUD()
  drawGame(clockTime)
 }else if(state==='dead'&&!document.hidden){
  autoRetry-=dt
  if(autoRetry<=0)reset(false)
 }
 if(now-lastPaint>32){
  particles(clockTime,state!=='home'&&state!=='won')
  lastPaint=now
 }
 requestAnimationFrame(frame)
}
setState('home')
requestAnimationFrame(frame)
