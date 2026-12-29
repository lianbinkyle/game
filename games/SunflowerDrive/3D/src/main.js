import {T,group,mesh,mat,box,orb,cyl,tube,ring,bake,geometry,instances,PI,TAU,sin,cos,abs,V,clamp,lerp,plain,wind,clock,rng,road,slope,path,height,smooth,min,max,floor,hypot,pos,delta,atan2,sqrt,focus} from './lib.js'
import {carModel,walkerModel} from './models.js'
import {countryside,lights,sky} from './environment.js'
import {places} from './places.js'
import {emblem,swipe,dial} from './hud.js'
const $=id=>document.getElementById(id)
const world=$('world')
const renderer=new T.WebGLRenderer({canvas:world,antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.075,790),dome=sky(scene),light=lights(scene)
const land=countryside(scene),props=places(scene),car=carModel(scene),human=walkerModel(scene)
function resize(){
 let pixel=Math.min(1.8,devicePixelRatio,Math.sqrt(1850000/(innerWidth*innerHeight)))
 renderer.setSize(Math.round(innerWidth*pixel),Math.round(innerHeight*pixel),false)
 cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?68:54;cam.updateProjectionMatrix()
}
window.addEventListener('resize',resize);resize()
document.querySelectorAll('.paint canvas').forEach(c=>swipe(c,false));swipe($('underline'),true);emblem($('badge'),false);emblem($('token'),false);dial(0,false)
$('loading').style.opacity=0

import {keys,clearKeys,controls,unlock,ping,motor} from './controls.js'
const storeKey='sunflower-valley-webgl-v1'
let save={}
try{save=JSON.parse(localStorage.getItem(storeKey))||{}}catch{}
const fresh=(x=0,s=0)=>({x,s,h:0,speed:0,steer:0,lift:0,vy:0})
const driver=fresh(),walker=fresh()
let hero=driver,foot=false,state='ready',last=0,timer=0,sound=save.sound!==false,walkOrigin=save.origin??null
let az=.35,pitch=0,orbitTime=0,zoom=1,cameraDist=8.65,heading=.35,view=0,stepSound=0,radarTime=0

const roadTrip={step:clamp(Number(save.road)||0,0,4),best:Number(save.far)||0,gates:props.gates,tokens:props.coins,got:new Set(save.flowers||[])}
const hike={step:clamp(Number(save.hike)||0,0,4),gates:props.walkGates,tokens:[],got:new Set(save.leaves||[])}
let trip=roadTrip
const logs=[]
function layTrail(){
 const start=walkOrigin??0,dir=start>1016?-1:1
 hike.tokens=[]
 for(let i=0;i<4;i++){
  let s=start+dir*(18+i*52),x=path(s),g=hike.gates[i]
  g.s=s;g.x=x;g.root.position.copy(pos(x,s,.06))
  g.root.rotation.y=i?-Math.atan((path(s+.1)-path(s-.1))*5):-atan2(x-road(start),s-start)
 }
 for(let [i,root] of props.leaves.entries()){
  let s=start+dir*(5+i*11),x=path(s)+.65*sin(i*2)
  hike.tokens.push({s,x,root})
 }
 for(let i=0;i<6;i++){
  let s=start+dir*(31+i*25),x=path(s)+.54*(i%2?1:-1)
  if(!logs[i]){
   let g=group(scene)
   cyl(g,0x613124,0,.29,0,.29,.29,2.88,11).rotation.z=PI/2
   for(let j of [-1,1]){
    cyl(g,0xf9b15d,1.445*j,.29,0,.245,.245,.024,11).rotation.z=PI/2
    cyl(g,0x9e4c19,1.463*j,.29,0,.135,.135,.024,11).rotation.z=PI/2
    tube(g,0x542817,V(j*.57,.33,0),V(.72*j,.693,.046),.1,.064)
   }
   bake(g);logs.push({root:g})
  }
  Object.assign(logs[i],{x,s})
  logs[i].root.position.copy(pos(x,s,.04))
 }
}
layTrail()
const distance=(a,b)=>hypot(a.x-b.x,a.s-b.s)
const target=()=>trip.gates[min(3,trip.step)]
const on=(id)=>keys.has(id)?1:0
const effects=(...args)=>{if(sound)ping(...args)}
function remember(){
 try{
  localStorage.setItem(storeKey,JSON.stringify({road:roadTrip.step,hike:hike.step,far:roadTrip.best,origin:walkOrigin,flowers:[...roadTrip.got],leaves:[...hike.got],sound}))
 }catch{}
}
function icon(id,symbol,label){
 const el=$(id);el.querySelector('use').setAttribute('href','#'+symbol)
 if(label){el.title=label;el.setAttribute('aria-label',label)}
}
function text(id,v){let el=$(id);if(el.textContent!==String(v))el.textContent=v}
function notice(str,t=1.6){
 text('notice',str);$('notice').classList.add('on');timer=t
}
function flash(color){
 $('flash').animate([{background:color,opacity:.42},{background:color,opacity:0}],{duration:365})
}
function stateTo(mode){
 state=mode;last=0;clearKeys();$('game').dataset.state=mode
 if($('modal').open)$('modal').close()
 $('notice').classList.remove('on');timer=0
 icon('menu',mode==='playing'?'pause':'info',mode==='playing'?'暂停':'玩法说明')
 motor(false,foot,0)
 if(mode==='ready')dial(0,foot)
}
function sync(){
 hero=foot?walker:driver;trip=foot?hike:roadTrip
 human.root.visible=foot
 $('game').dataset.foot=foot?'yes':'no'
 text('title',foot?'秋林漫步':'向日葵公路')
 $('start').querySelector('span').textContent=trip.step?'继续旅程':foot?'开始漫步':'开始驾驶'
 icon('switch',foot?'vehicle':'step')
 icon('audio',sound?'sound':'muted',sound?'关闭音效':'开启音效')
 emblem($('badge'),foot);emblem($('token'),foot)
 for(let route of [roadTrip,hike]){
  route.gates.forEach((g,i)=>g.root.visible=i>=route.step&&route===trip)
  route.tokens.forEach((o,i)=>{o.root.visible=!route.got.has(i)&&trip===route})
 }
 radarTime=0
}
function resetCamera(angle=hero.h){
 view=0;az=heading=angle;orbitTime=0;pitch=0;zoom=1;cameraDist=foot?5.15:8.65
}
function checkpoint(){
 if(foot){
  const g=hike.gates[max(0,hike.step-1)],dir=walkOrigin>1016?-1:1
  const s=hike.step?g.s+dir*1.2:walkOrigin
  Object.assign(walker,fresh(path(s),s))
  walker.h=atan2(path(s+dir*4)-walker.x,dir*4)
 }else{
  let s=roadTrip.step*300
  for(let b of props.blocks)b.passed=b.s<s
  Object.assign(driver,fresh(road(s),s))
  driver.h=Math.atan(slope(s))
 }
 resetCamera()
}
if(roadTrip.step)checkpoint()

function play(){
 if(sound)unlock()
 const resume=state==='paused'
 if(state==='failed')checkpoint()
 if(trip.step===4&&!resume){trip.step=0;trip.got.clear();checkpoint();remember()}
 stateTo('playing');sync();effects(398,.11)
 if(!resume)notice(foot?'沿小径寻找彩旗 · 空格跳跃':matchMedia('(pointer:coarse)').matches?'按住 ↑ 前进 · 滑动环视':'按住 ↑ 或 W 前进 · 拖动环视',2.7)
}
function openPanel(mode){
 if(state==='playing')remember()
 stateTo(mode)
 const failed=mode==='failed',done=mode==='complete',help=mode==='help'
 const title=failed?(foot?'碰到了横木':'碰到了路障'):done?(foot?'穿过秋林':'穿过花田'):help?'玩法说明':'旅程暂停'
 text('headline',title)
 let intro=foot?'W A S D 移动，Shift 奔跑，空格跳跃。\n绕过横木或跳过去，收集枫叶，穿过彩旗。':'W 前进，S 刹车或倒车，A / D 连续转向。\n空格手刹，穿过四道彩旗，避开红白路障。'
 if(matchMedia('(pointer:coarse)').matches)intro='按住屏幕方向键移动，滑动画面环视。\n'+(foot?'绕开或跳过横木，沿小径穿过彩旗。':'可以倒车、驶入花田，也可以下车探索。')
 const note=failed?'收集物已保留，从最近的检查点重新出发。':done?(roadTrip.step===4&&hike.step===4?'两条路线均已走完，可以留在山谷自由探索。':foot?'已走完林间小径，可以回到车旁继续旅行。':'已驶过花田。下车后，沿着指针前往秋林。'):
 intro+'\n拖动环视，滚轮缩放，C 归位，V 切换视角。\nE 上下车，R 重试，P 暂停。'
 text('note',note)
 text('tally','花田  '+roadTrip.step+' / 4 站　 ·　向日葵  '+roadTrip.got.size+' / 20\n秋林  '+hike.step+' / 4 站　 ·　枫叶  '+hike.got.size+' / 16')
 $('primary').querySelector('span').textContent=failed?'重试本段':done?(foot?'回到车上':'下车漫步'):help&&!trip.step?'开始驾驶':'继续旅程'
 icon('primary',failed?'retry':done?(foot?'vehicle':'step'):'play')
 text('secondary',help?'返回':done?'继续探索':failed?'从起点重新收集':'重试本段')
 $('modal').showModal();$('primary').focus({preventScroll:true})
}
const solids=[...land.woods,...props.solid]
function blocked(x,s,r){
 for(let b of solids)if(abs(b.s-s)<r+b.r&&abs(b.x-x)<r+b.r&&hypot(x-b.x,s-b.s)<r+b.r)return true
 return false
}
function switchMode(){
 if(sound)unlock()
 if(!foot){
  driver.speed=driver.steer=0
  if(walkOrigin===null){walkOrigin=clamp(driver.s,0,1200);layTrail()}
  let p
  for(let j=0;j<16;j++){
   let a=driver.h-PI/2+j*PI/8
   let len=2.85+abs(sin(j*PI/8))*.56
   p=fresh(driver.x+len*sin(a),driver.s+len*cos(a))
   if(!blocked(p.x,p.s,.45)&&!logs.some(b=>abs(b.s-p.s)<1&&abs(b.x-p.x)<2))break
  }
  Object.assign(walker,p)
  const g=hike.gates[min(3,hike.step)]
  walker.h=atan2(g.x-walker.x,g.s-walker.s)
 }else if(distance(driver,walker)>3.78&&state!=='complete'){
  let side=driver.h-PI/2
  Object.assign(walker,fresh(driver.x+2.12*sin(side),driver.s+2.12*cos(side)))
  walker.h=side+PI/2
  resetCamera(driver.h);notice('已回到车旁 · 按 E 上车');flash('#ffda81');return
 }
 foot=!foot
 stateTo('playing');sync();resetCamera();effects(648,.13);flash('#ffe294')
 notice(foot?'已下车 · 朝彩旗方向走进树林':'已上车 · 按住 ↑ 或 W 出发',2.1)
}
function action(a){
 const running=state==='playing',ready=state==='ready'
 if(a==='hidden'){if(running)openPanel('paused');return}
 if(a==='screen'&&document.fullscreenEnabled){(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>notice('浏览器不支持全屏'));return}
 if(a==='audio'){sound=!sound;if(sound){unlock();effects(580)}icon('audio',sound?'sound':'muted',sound?'关闭音效':'开启音效');remember();return}
 if(a==='cancel'||a==='pause'){
  if(running)openPanel('paused');else if(ready)openPanel('help')
  else if(state==='paused')play();else if(state==='help')stateTo('ready')
  return
 }
 if(a==='secondary'){
  if(state==='help'){stateTo('ready');return}
  if(state==='complete'){stateTo('playing');return}
  if(state==='failed'){trip.step=0;trip.got.clear()}
  a='retry'
 }
 if(a==='play'||a==='primary'){
  if(state==='complete')switchMode();else if(!running)play()
  return
 }
 if(a==='retry'){
  if(trip.step===4){trip.step=0;trip.got.clear()}
  checkpoint();stateTo('playing');sync();remember();notice('已回到检查点');effects(363);return
 }
 if(!running&&!ready)return
 if(a==='switch'){switchMode();return}
 if(a==='camera'){resetCamera();notice('镜头已归位',.75);return}
 if(a==='view'){
  if(ready)play()
  view=(view+1)%3;pitch=0;zoom=1
  if(!foot){az=heading=driver.h;orbitTime=0}
  notice(view===2?(foot?'第一人称':'车头视角'):view?'高位视角':'跟随视角',1.2);return
 }
 if(ready&&['up','down','left','right'].includes(a))play()
 if(foot&&a==='space'&&walker.lift<=0){walker.vy=5.82;effects(339,.2)}
}
controls(action,(dx,dy)=>{
 if(state!=='playing'&&state!=='ready')return
 az+=dx*.0065;pitch=clamp(pitch+dy*.005,view===2?-.85:-.19,.91);orbitTime=2.55
},d=>zoom=clamp(zoom+d*.001,.56,1.89))
document.addEventListener('fullscreenchange',()=>icon('screen',document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'全屏'))
if(!document.fullscreenEnabled)$('screen').hidden=true
window.addEventListener('pagehide',remember)
const confetti=[],chip=new T.OctahedronGeometry(.088,0)
function burst(x,s,y,count){
 for(let i=0;i<count;i++){
  const o=mesh(scene,chip,[0xffda0a,0xff8007,0xfff4a3,0xe23710][i%4])
  o.position.copy(pos(x,s,y));o.scale.y=1.9
  let a=TAU*Math.random(),r=1+Math.random()*3
  confetti.push({o,v:V(r*cos(a),Math.random()*3+2,r*sin(a)),life:.44+Math.random()*.55})
 }
}
function hit(){
 hero.speed=0;flash('#ef2716');effects(135,.42,24,.27);remember();openPanel('failed')
}
function progress(){
 for(let [i,item] of trip.tokens.entries())if(!trip.got.has(i)&&distance(hero,item)<(foot?1.14:1.98)){
  trip.got.add(i);item.root.visible=false;burst(item.x,item.s,1.31,24);effects(923)
  notice(foot?'枫叶  +1':'向日葵  +1',.95)
  $('loot').animate([{scale:1},{scale:1.21},{scale:1}],{duration:420});remember()
 }
 let g=target()
 if(trip.step<4){
  let dx=hero.x-g.x,ds=hero.s-g.s,dir=-g.root.rotation.y
  if(abs(dx*sin(dir)+ds*cos(dir))<(foot?.87:1.62)&&abs(dx*cos(dir)-ds*sin(dir))<(foot?2.57:5.63)){
   burst(g.x,g.s,1.84,68);effects(657,.59,1645);flash('#ffd035')
   trip.step++;remember()
   if(trip.step===4){hero.speed=0;openPanel('complete')}
   else notice('已通过第 '+trip.step+' 站 · 已保存',2)
  }
 }
}
function step(dt){
 const h=hero,oldHeading=hero.h,turn=on('right')-on('left'),forward=on('up')-on('down')
 let vx,vs
 if(foot){
  const mag=hypot(turn,forward)
  const speed=mag?(on('run')?6.7:3.64)/mag:0
  vx=(sin(az)*forward+cos(az)*turn)*speed
  vs=(cos(az)*forward-sin(az)*turn)*speed
  if(mag)h.h+=delta(h.h,atan2(vx,vs))*(1-Math.exp(-dt*16))
  h.speed=mag*speed
  h.vy-=13*dt;h.lift=max(0,h.lift+dt*h.vy)
  if(!h.lift)h.vy=0
  stepSound+=h.speed*dt
  if(stepSound>.97&&!h.lift){stepSound=0;effects(113,.073,48,.025)}
 }else{
  const off=smooth(5,8,abs(h.x-road(h.s)))
  let v=h.speed,steerRate=10+abs(v)*.39
  h.steer=lerp(h.steer,turn,1-Math.exp(-dt*steerRate))
  let accel=forward*v<0?16:forward>0?9.4:7
  if(forward&&!on('space'))v+=forward*accel*dt
  const friction=on('space')?23:forward?0:2.79
  v=Math.sign(v)*max(0,abs(v)-friction*dt)
  const top=lerp(25.6,9,off)
  if(v>top)v=max(top,v-dt*(12+12*off))
  h.speed=max(-8,v)
  h.h+=h.steer*Math.sign(v)*min(abs(v)*.196,1.52)*(on('space')?1.58:1)*dt
  vx=sin(h.h)*h.speed;vs=cos(h.h)*h.speed
 }
 let x=h.x+vx*dt,s=h.s+vs*dt
 const x1=clamp(x,-78,111),s1=clamp(s,-32,1233)
 if(x1!==x||s1!==s){notice('已到山谷边缘 · 请转向',.55);if(!foot)h.speed=0}
 x=x1;s=s1
 if(foot){
  const intersects=(x,s)=>{
   if(blocked(x,s,.31))return true
   let dx=x-driver.x,ds=s-driver.s
   return abs(dx*cos(driver.h)-ds*sin(driver.h))<1.39&&abs(dx*sin(driver.h)+ds*cos(driver.h))<2.36
  }
  if(intersects(x,s)){
   if(!intersects(x,h.s))s=h.s;else if(!intersects(h.x,s))x=h.x;else{x=h.x;s=h.s;h.speed=0}
  }
  for(let b of logs)if(abs(x-b.x)<1.51&&abs(s-b.s)<.44&&h.lift<.52){hit();return}
 }else{
  const samples=[-1.1,0,1.1]
  let stopped=false
  for(let z of samples){
   let px=x+z*sin(h.h),ps=s+z*cos(h.h)
   for(let b of props.blocks){
    let dx=px-b.x,ds=ps-b.s
    if(abs(ds)>3.8||abs(dx)>3.8)continue
    let width=max(0,abs(dx*cos(b.yaw)-ds*sin(b.yaw))-b.w*.5)
    let depth=max(0,abs(dx*sin(b.yaw)+ds*cos(b.yaw))-.18)
    if(width*width+depth*depth<.81){hit();return}
   }
   if(blocked(px,ps,.91))stopped=true
  }
  if(stopped){
   if(abs(h.speed)>1.4){effects(102,.15,50);notice('前方受阻 · 倒车或转向',1)}
   h.h=oldHeading;h.speed=-h.speed*.16
   return
  }
  for(let b of props.blocks){
   if(!b.passed&&b.s>h.s-3.7&&b.s<=s-3.7&&abs(b.x-x)<7){
    b.passed=true
    effects(449,.14);notice('成功避让',.75);burst(h.x,h.s,.47,9)
   }
  }
  roadTrip.best=max(roadTrip.best,floor(s))
 }
 h.x=x;h.s=s;progress()
}
const paper=new T.MeshBasicMaterial({color:0xffc719}),arrow=group(scene)
cyl(arrow,paper,0,0,0,.53,.012,1.04,5)
ring(arrow,0xfff3a0,0,.54,0,.61,.043,16).rotation.x=PI/2
const leaves=new T.InstancedMesh(new T.OctahedronGeometry(1,0),new T.MeshBasicMaterial(),250),leafMat=new T.Object3D()
leaves.frustumCulled=false;scene.add(leaves)
for(let i=0;i<250;i++)leaves.setColorAt(i,new T.Color([0xffd035,0xdf471a,0xff8a16,0xfbca59][i%4]))
function decor(t,dt){
 for(let i=confetti.length-1;i>=0;i--){
  const p=confetti[i];p.life-=dt;p.o.position.addScaledVector(p.v,dt);p.v.y-=10*dt;p.o.rotation.x+=dt*5
  if(p.life<=0){scene.remove(p.o);confetti.splice(i,1)}
 }
 const g=target()
 arrow.visible=trip.step<4&&distance(hero,g)<115
 arrow.position.copy(pos(g.x,g.s,(foot?4.94:7.2)+.35*sin(t*3)))
 arrow.rotation.y=t*1.4
 for(let [i,coin] of trip.tokens.entries()){
  coin.root.visible=!trip.got.has(i)&&distance(hero,coin)<100
  if(!coin.root.visible)continue
  coin.root.position.copy(pos(coin.x,coin.s,1.15+.15*sin(t*3+i)))
  coin.root.rotation.y=sin(t*2+i)*.79-az
 }
 leaves.visible=hero.x<road(hero.s)-4
 if(!leaves.visible)return
 for(let i=0;i<250;i++){
  const mod=(a,b)=>a-b*floor(a/b)
  let x=hero.x+mod(i*12.1307-hero.x+sin(t+i)+t*.65,42)-21
  let s=hero.s+mod(i*29.729-hero.s+t*.39,45)-22.5
  let y=mod(i*6.314-t*(.82+.33*cos(i)),8)
  leafMat.position.set(x,height(x,s)+y,-s);leafMat.rotation.set(t*1.85+i,i+t,t*3.14)
  let w=x>road(s)-9?0:.095+.045*sin(i)
  leafMat.scale.set(w,.048*w,.58*w);leafMat.updateMatrix();leaves.setMatrixAt(i,leafMat.matrix)
 }
 leaves.instanceMatrix.needsUpdate=true
}
function models(dt){
 let {x,s,h,speed,steer}=driver
 car.root.position.copy(pos(x,s,.061))
 const rise=(fx,fs)=>(height(x+fx,s+fs)-height(x-fx,s-fs))*.5
 car.root.rotation.set(Math.atan(rise(sin(h),cos(h))),-h,Math.atan(rise(cos(h),-sin(h))),'YXZ')
 car.animate(dt,speed,steer,on('down')||on('space'))
 if(foot){
  human.root.position.copy(pos(walker.x,walker.s,.067+walker.lift))
  human.root.rotation.y=-walker.h
  human.animate(dt,walker.speed,walker.lift>0)
 }
}
function camera(dt){
 const {x,s,h}=hero
 const high=view===1
 if(on('cw')||on('ccw')){az+=dt*(on('cw')-on('ccw'))*2.6;orbitTime=2}
 orbitTime-=dt
 if(!foot&&state==='playing'&&orbitTime<0&&abs(hero.speed)>.2){
  az+=delta(az,h)*(1-Math.exp(-dt*5.3))
 }
 heading+=delta(heading,az)*(1-Math.exp(-dt*16))
 human.root.visible=foot&&view!==2
 if(view===2){
  const a=foot?heading:h
  const tip=foot?0:1.21
  const cy=height(x,s)+(foot?1.69+hero.lift:1.66)+(foot?0:Math.sin(car.root.rotation.x)*tip)
  cam.position.set(x+tip*sin(a),cy,-s-tip*cos(a))
  const look=foot?heading:h+clamp(delta(h,heading),-1.01,1.01)
  cam.rotation.set((foot?0:car.root.rotation.x)-.124-clamp(pitch,-.8,.55),-look,0,'YXZ')
  focus.value.copy(cam.position);dome.position.copy(cam.position)
  return
 }
 let distance=(foot?5.22:9.06)*zoom*(high?1.48:1)*(cam.aspect<.74?1.24:1)
 let lift=0
 if(foot){
  let dx=driver.x-walker.x,ds=driver.s-walker.s
  let behind=-dx*sin(heading)-ds*cos(heading)
  lift=.52*smooth(.6,2.9,behind)*(1-smooth(1.2,2.53,abs(dx*cos(heading)-ds*sin(heading))))*(1-smooth(4,6,behind))
 }
 let angle=clamp((foot?.29:state==='ready'?.296:.361)+pitch+(high?.29:0)+lift,.06,1.24)
 let tx=x,ty=height(x,s)+(foot?1.21:1.07)+hero.lift*.52
 const vx=-sin(heading)*cos(angle),vs=-cos(heading)*cos(angle)
 for(let b of props.solid){
  if(b.r<1||abs(b.s-s)>distance+5)continue
  let dx=b.x-x,ds=b.s-s,along=(vx*dx+vs*ds)/cos(angle)
  const across=abs(ds*vx-dx*vs)/cos(angle)
  if(along>0&&across<b.r+.25){
   distance=min(distance,max(1.55,(along-sqrt((b.r+.25)**2-across**2))/cos(angle)-.2))
  }
 }
 cameraDist=lerp(cameraDist,distance,1-Math.exp(-dt*(distance<cameraDist?13:6)))
 let cx=tx+vx*cameraDist,cs=s+vs*cameraDist
 let cy=max(ty+sin(angle)*cameraDist,height(cx,cs)+.66)
 cam.position.set(cx,cy,-cs)
 cam.rotation.set(-atan2(cy-ty,cameraDist*cos(angle))+(foot?.106:.109),-heading,0,'YXZ')
 focus.value.set(hero.x,ty,-hero.s);dome.position.copy(cam.position)
}
function radar(){
 const c=$('dial').getContext('2d')
 c.clearRect(0,0,400,400);c.save();c.translate(200,200)
 c.beginPath();c.arc(0,0,196,0,TAU);c.clip();c.fillStyle='#183754';c.fillRect(-200,-200,400,400)
 const scale=foot?7:3.1
 c.save();c.rotate(-heading)
 const line=(fn,w,color)=>{
  c.beginPath();for(let ds=-76;ds<=76;ds+=2)c.lineTo((fn(hero.s+ds)-hero.x)*scale,-ds*scale)
  c.lineWidth=w;c.strokeStyle=color;c.stroke()
 }
 line(path,21*scale,'#664738');line(path,2.7*scale,'#f7bc4e');line(road,10*scale,'#9ea9bc');line(road,9*scale,'#4c6480')
 const marker=(b,r,color,edge=false)=>{
  let x=(b.x-hero.x)*scale,y=(hero.s-b.s)*scale,d=hypot(x,y)
  if(d>177&&edge){x=x*177/d;y=y*177/d}
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill()
 }
 if(foot)marker(driver,12,'#73f2ff',true)
 for(let i of foot?logs:props.blocks)marker(i,6,'#ff6346')
 for(let [i,item] of trip.tokens.entries())if(!trip.got.has(i))marker(item,4.7,'#ffcd34')
 if(trip.step<4){marker(target(),14,'#ffbd16',true);marker(target(),7,'white',true)}
 c.restore()
 c.rotate((foot?walker.h:driver.h)-heading)
 c.fillStyle='white';c.strokeStyle='#172c43';c.lineWidth=3;c.beginPath();c.moveTo(0,-24);c.lineTo(17,19);c.lineTo(0,11);c.lineTo(-17,19);c.closePath();c.fill();c.stroke()
 c.restore()
}
const markers=[...document.querySelectorAll('#rail i')]
function hud(dt){
 if(timer>0&&(timer-=dt)<=0)$('notice').classList.remove('on')
 let g=target(),d=distance(hero,g),done=trip.step===4
 let speed=Math.round(abs(hero.speed)*3.6)
 text('speed',speed);document.querySelector('#miniSpeed strong').textContent=speed
 text('next',done?'已抵达':trip.step===3?'距终点':'距下一站');text('distance',done?0:Math.ceil(d))
 text('count',String(trip.got.size).padStart(2,'0'))
 let prev=trip.step?trip.gates[trip.step-1]:{x:foot?path(walkOrigin??0):0,s:foot?walkOrigin??0:0}
 $('fill').style.width=(25*(trip.step+(done?0:clamp(1-d/max(distance(prev,g),1),0,.99))))+'%'
 markers.forEach((m,i)=>m.classList.toggle('lit',i<=trip.step))
 let angle=atan2(g.x-hero.x,g.s-hero.s)-heading-PI*.5
 $('compass').style.visibility=done?'hidden':'visible'
 $('compass').firstChild.style.transform='rotate('+angle+'rad)'
 $('switch').querySelector('span').textContent=foot?(distance(driver,walker)>3.78?'回到车旁':'回到车上'):'下车漫步'
 radarTime-=dt
 if(radarTime<=0&&state==='playing'){radar();radarTime=.083;motor(sound,foot,abs(hero.speed))}
}
sync()
function frame(ms){
 if((state==='paused'||state==='failed'||state==='complete'||state==='help')&&ms-last<170){
  requestAnimationFrame(frame);return
 }
 let dt=last?min(.095,(ms-last)*.001):.016;last=ms
 let running=state==='playing'
 if(running){
  let remain=dt
  while(remain>0&&state==='playing'){let d=min(.012,remain);step(d);remain-=d}
 }
 if(running||state==='ready')clock.value+=dt
 let t=clock.value
 models(running?dt:0);camera(dt);light(hero.x,hero.s);land.update(hero.x,hero.s);props.update(hero.x,hero.s,t)
 decor(t,dt);hud(dt)
 renderer.render(scene,cam)
 requestAnimationFrame(frame)
}
frame(performance.now())