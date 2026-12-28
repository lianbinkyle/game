'use strict';
const startTime=performance.now()
const params=new URLSearchParams(location.search)
const stages=[{y:15.5,name:'溪畔花房',weight:38},{y:27,name:'蕨叶小屋',weight:14}]
const road=y=>{const t=clamp((abs(y-5)-3)/4);return sin((y+9)*.225)*2.48*t*t*(3-2*t)}
const tangent=y=>Math.atan((road(y+.3)-road(y-.3))/.6)
const keys=new Set(), car={body:M.create(),wheels:Array.from({length:4},()=>M.create())}
const touches=new Map()
let gfx,stage=0,paused=false,won=false,steering=0,camYaw=.334,camZ=0,spin=0,elapsed=0,clock=0,rain=0,squall=false
let quality=0,actual=1,scale=1,active=false,assistEnabled=true,bump=0,damage=0,toastEnd=0
let maxTri=0,maxCalls=0
let throttle=0,slip=0,acc=0,frameTimes=[],frames=[],nextSample=0,waitQuality=3
const texts=['自动','省电','均衡','精细']
function ground(x,y){
  if(abs(y-5)<3.245&&abs(x)<1.64)return .24*cos((y-5)*.48)
  const u=clamp((x+14)*6,0,167.999),v=clamp((y+16)*6,0,335.999)
  const a=Math.floor(u),b=Math.floor(v),k=b*169+a
  const h=gfx.heights
  return ((1-u+a)*h[k]+(u-a)*h[k+1])*(1-v+b)+((1-u+a)*h[k+169]+(u-a)*h[k+170])*(v-b)
}
function message(text,seconds=2){
  $('notice').textContent=text;$('notice').hidden=false;toastEnd=clock+seconds
}
function stopKeys(){
  keys.clear();touches.clear()
  for(let b of document.querySelectorAll('[data-key]'))b.classList.remove('down')
}
function respawn(y){
  const x=road(y)
  Object.assign(car,{x,y,z:ground(x,y),yaw:tangent(y),speed:0,up:0,pitch:0,roll:0,loaded:true})
  steering=0;slip=0;camYaw=tangent(y)*.7;camZ=car.z;bump=0;throttle=0
  stopKeys()
}
function start(){
  stage=damage=elapsed=spin=0
  won=paused=active=false
  respawn(-8.5)
  $('sheet').hidden=true;$('hud').hidden=false;$('guide').hidden=false
  $('notice').hidden=true
}
function ready(){
  return hypot(car.x-road(stages[stage].y),car.y-stages[stage].y)<1.65
}
function deliver(){
  if(!ready()||paused||abs(car.speed)>.74)return
  car.speed=0
  if(stage===0){
    stage=1
    message('花房已签收 · 还剩 1 件',2.2)
  }else{
    won=true;car.loaded=false;paint()
    showMenu()
  }
}
function showMenu(){
  paused=true;stopKeys()
  $('sheet').hidden=false;$('hud').hidden=true
  $('title').textContent=won?'全程送达':'苔间邮路'
  $('desc').innerHTML=won?'两处收件人都已签收<br>用时 '+elapsed.toFixed(1)+' 秒　货物完好度 '+Math.round(100-damage)+'%<br>'+(damage<1?'无磕碰 · 完美配送':'下次试试无磕碰配送'):'抵达邮筒附近后减速，点击交付。<br>左侧转向，右侧前进和刹车，长按可倒车。'
  $('settings').hidden=won
  $('again').hidden=won
  $('resume').textContent=won?'再跑一趟':'继续驾驶'
}
function resume(){
  if(won)return start()
  paused=false;$('sheet').hidden=true;$('hud').hidden=false
}
function recenter(){
  if(paused)return
  respawn(clamp(car.y,-8.5,stages[stage].y))
  message('已回到路中央',1.15)
}
function key(k,on){
  if(on){keys.add(k);if(k===' ')deliver()}else keys.delete(k)
  const b=document.querySelector('[data-key="'+k+'"]')
  if(b)b.classList.toggle('down',on)
}
function events(){
  const map={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'}
  window.onkeydown=e=>{
    if(e.repeat)return
    const k=map[e.key]||e.key.toLowerCase()
    if(k==='escape'||k==='p')return paused?resume():showMenu()
    if(paused)return
    if(k==='r')return recenter()
    if('wasd '.includes(k)){e.preventDefault();key(k,true)}
  }
  window.onkeyup=e=>{let k=map[e.key]||e.key.toLowerCase();if('wasd '.includes(k))key(k,false)}
  for(let b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.key);key(b.dataset.key,true)
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      let k=touches.get(e.pointerId)
      if(k){touches.delete(e.pointerId);if(![...touches.values()].includes(k))key(k,false)}
    }
  }
  window.onblur=stopKeys
  document.onvisibilitychange=()=>{if(document.hidden&&!paused)showMenu()}
  window.oncontextmenu=e=>e.preventDefault()
  $('menu').onclick=showMenu;$('reset').onclick=recenter;$('action').onclick=deliver
  $('again').onclick=start;$('resume').onclick=resume
  $('monitor').onclick=()=>{$('perf').hidden=!$('perf').hidden;$('monitor').textContent=$('perf').hidden?'关闭':'开启'}
  $('quality').onclick=()=>{quality=(quality+1)%4;setQuality()}
  $('assist').onclick=()=>{assistEnabled=!assistEnabled;$('assist').textContent=assistEnabled?'开启':'关闭'}
  $('weather').onclick=()=>{squall=!squall;$('weather').textContent=squall?'细雨':'晴天'}
}
function setQuality(){
  actual=quality===0?1:quality-1;scale=1
  $('quality').textContent=texts[quality];gfx.resize(actual,scale)
}
function step(dt){
  const c=car
  clock+=dt
  rain+=((squall?1:0)-rain)*dt*2
  if(clock>toastEnd)$('notice').hidden=true
  const axis=+keys.has('d')-keys.has('a'),pedal=+keys.has('w')-keys.has('s')
  if(pedal&&!active){active=true;$('guide').hidden=true}
  if(active)elapsed+=dt
  const bridge=abs(c.y-5)<3.27,d=c.x-road(c.y),moss=abs(d)>1.13&&!bridge
  const grip=(bridge?.81:moss?.52:1)*(1-rain*.24)
  const weight=stages[stage].weight/100
  const slope=(ground(c.x+sin(c.yaw)*.57,c.y+cos(c.yaw)*.57)-ground(c.x-sin(c.yaw)*.57,c.y-cos(c.yaw)*.57))/1.14
  const braking=keys.has(' ')||pedal*c.speed<-.02
  const prev=c.speed
  if(braking)c.speed=Math.sign(c.speed)*Math.max(0,abs(c.speed)-dt*9.8*grip)
  else if(pedal){
    c.speed+=dt*(pedal*5.1*grip/(1+weight)-slope*6-c.speed*(moss?1.5:.46))
  }else c.speed=Math.sign(c.speed)*Math.max(0,abs(c.speed)-dt*(2.42+slope*4*Math.sign(c.speed)))
  let approach=stages[stage].y-c.y
  let limit=approach<3.3&&approach>-1.8?1.3:5.2
  c.speed=clamp(c.speed,-2.35,Math.max(limit,prev-dt*6))
  if(ready()&&keys.has(' '))deliver()
  const target=tangent(c.y+Math.sign(c.speed)*.92)
  const assist=(target-c.yaw)*1.28-clamp(d*.66,-.68,.68)
  steering+=(clamp(axis*.55+(assistEnabled?assist*(axis?.32:1)*Math.sign(c.speed):0),-.67,.67)-steering)*dt*7.6
  c.yaw=clamp(c.yaw+Math.tan(steering)*c.speed/1.344*dt*grip,-1.09,1.09)
  slip+=((sin(c.yaw)*c.speed)-slip)*dt*10*grip
  c.y=clamp(c.y+cos(c.yaw)*c.speed*dt,-9.15,stages[stage].y+1.32)
  if(c.y<=-9.15&&c.speed<0||c.y>=stages[stage].y+1.32&&c.speed>0){c.speed=0;slip=0}
  c.x+=slip*dt
  const border=abs(c.y-5)<3.6?.857:1.55
  let dx=c.x-road(c.y)
  if(abs(dx)>border){
    c.x=road(c.y)+Math.sign(dx)*border
    if(abs(c.speed)>1.75&&bump<.02){
      bump=.16;damage=Math.min(65,damage+abs(c.speed)*1.6);message('轻碰路沿 · 注意货物',1)
    }
    slip*=.22;c.yaw+=(tangent(c.y)-c.yaw)*dt*6
    c.speed*=1-dt*3
  }
  bump*=1-dt*9
  spin-=c.speed*dt/.289
  throttle+=((c.speed-prev)/dt-throttle)*dt*7
  let avg=0,pitch=0,roll=0
  const ax=cos(c.yaw),ay=sin(c.yaw)
  let i=0
  for(let u of [-.56,.56])for(let v of [-.672,.672]){
    let wx=c.x+ax*u+ay*v,wy=c.y-ay*u+ax*v
    let h=ground(wx,wy)+(bridge?.009*sin(wy*29):.004*cos(wy*23))
    let wm=c.wheels[i++]
    M.fromTranslation(wm,[wx,wy,h+.289]);M.rotateZ(wm,wm,-c.yaw-(v>0?steering:0));M.rotateX(wm,wm,spin)
    avg+=h*.25;pitch+=h*Math.sign(v)/2.688;roll-=h*Math.sign(u)/2.24
  }
  c.up+=((avg-c.z-.046*weight)*112-c.up*15)*dt
  c.z+=c.up*dt
  c.pitch+=(pitch+.01*throttle-c.pitch)*dt*9
  c.roll+=(roll-.017*c.speed*c.speed*steering-c.roll)*dt*8
  M.fromTranslation(c.body,[c.x,c.y,c.z])
  M.rotateZ(c.body,c.body,-c.yaw);M.rotateX(c.body,c.body,c.pitch);M.rotateY(c.body,c.body,c.roll)
  camYaw+=((c.yaw*.42+tangent(c.y+1.45)*.36+tangent(c.y-2)*.1)-camYaw)*dt*3.6
  camZ+=(c.z-camZ)*dt*4.6
  c.ground=bridge?'木桥':moss?'苔藓':rain>.5?'湿土路':'泥土路'
}
function paint(){
  const c=car
  c.first=stage===0
  const shake=(bump+abs(c.speed)*.0022)*sin(clock*33)
  let eye=[c.x-sin(camYaw)*6.42+shake,c.y-cos(camYaw)*6.42,camZ+4.88+shake]
  let look=[c.x+sin(camYaw)*2.27,c.y+cos(camYaw)*2.27,camZ+.4]
  gfx.render(c,eye,look,clock,rain)
  let dest=stages[stage],dist=hypot(c.x-road(dest.y),c.y-dest.y)
  $('stage').textContent='苔间邮路　 0'+(stage+1)+' / 02'
  $('distance').textContent=dist<1.65?'到站':Math.round(dist)+' m'
  $('task').textContent=dest.name
  $('progress').style.width=100*clamp((c.y+8.5)/35.5)+'%'
  $('km').textContent=(c.speed<-.15?'R ':'')+Math.round(abs(c.speed)*3.6)
  $('surface').textContent=c.ground
  const can=ready()
  $('action').hidden=!can
  $('action').textContent=abs(c.speed)>.74?'松开油门减速':'交付包裹'
  let gy=Math.min(dest.y,c.y+7.15),gx=road(gy)
  const [u,v,z]=gfx.project(gx,gy,ground(gx,gy)+.38+sin(clock*2.9)*.09)
  const pin=$('pinpoint')
  pin.hidden=can||gy<c.y+2||z<=0
  pin.style.left=clamp(u,.12,.88)*100+'%'
  pin.style.top=clamp(v,.23,.69)*100+'%'
}
function frame(now){
  requestAnimationFrame(frame)
  const ms=now-last
  last=now
  if(paused)return
  acc+=clamp(ms/1000,0,.12)
  while(acc>=1/90){step(1/90);acc-=1/90}
  paint()
  let s=gfx.stats
  maxTri=Math.max(maxTri,s.tri);maxCalls=Math.max(maxCalls,s.calls)
  if(!s.load)s.load=Math.round(performance.now()-startTime)
  if(ms>0&&ms<2000){frameTimes.push(ms);frames.push(ms);if(frames.length>600)frames.shift()}
  if(now>nextSample&&frameTimes.length>=10){
    const mean=frameTimes.reduce((a,b)=>a+b,0)/frameTimes.length
    s.fps=+(1000/mean).toFixed(1);s.ms=+mean.toFixed(1)
    $('perf').textContent=s.fps+' FPS   '+s.ms+' ms  '+s.res+'\n'+Math.round(s.tri/100)/10+'k tris  '+s.calls+' calls\n'+s.mb+' MiB   '+s.format+'\n首帧提交 '+s.load+' ms'
    if(!quality&&--waitQuality<=0){
      if(mean>36&&scale>.68){scale-=.12;actual=0;gfx.resize(actual,scale);waitQuality=3}
      else if(mean<19&&scale<1){scale=Math.min(1,scale+.06);gfx.resize(actual,scale);waitQuality=5}
    }
    nextSample=now+1000;frameTimes=[]
  }
}
let last=0
engine($('view')).then(r=>{
  gfx=r;quality=clamp(Number(params.get('q'))||0,0,3);setQuality()
  if(params.has('stats'))$('perf').hidden=false
  if(params.has('clean'))$('hud').style.visibility='hidden'
  events();start();step(1/90)
  $('loading').hidden=true;last=performance.now()
  window.runInfo=()=>({x:car.x,y:car.y,yaw:car.yaw,speed:car.speed,stage,won,paused,ready:ready(),damage,elapsed,assistEnabled,maxTri,maxCalls,...gfx.stats,frames,err:gfx.gl.getError()})
  requestAnimationFrame(frame)
}).catch(e=>{$('loadingText').textContent=e.message;console.error(e)})
