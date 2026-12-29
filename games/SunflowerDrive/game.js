"use strict";
let woods=false,state='loading',trip,braking=false,particles=[],held={},sound=true,ac,hum,volume,noticeTime=0;
let settle=0,lastFootstep=0;
const storageKey='impasto-journey-1';
let record={};
try{record=JSON.parse(localStorage.getItem(storageKey))||{};sound=record.sound!==false}catch{}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(record));return true}catch{return false}
}
function build(wood){
 const step=wood?45:300, name=wood?'forest':'road';
 let data=record[name]||{},items=[];
 // Each row is one stretch between two flags. Lanes are left, center, right.
 const layout=wood?[
 [[40,-1,1],[92,0,-1],[163,-1,0],[231,1,-1]],
 [[41,0,1],[87,1,0],[131,0,-1],[176,1,0],[246,-1,1]],
 [[39,-1,1],[76,1,0],[117,0,1],[169,-1,0],[213,0,-1],[254,1,0]],
 [[33,1,0],[69,0,-1],[110,-1,0],[152,1,-1],[193,0,1],[230,1,0],[265,-1,1]]
 ]:[
 [[39,-1,1],[102,0,-1],[168,-1,0],[226,1,-1],[269,0,1]],
 [[39,0,-1],[91,-1,1],[142,1,0],[191,0,-1],[234,1,0],[273,0,-1]],
 [[35,-1,0],[75,0,1],[119,1,-1],[166,0,1],[207,1,-1],[244,-1,0],[277,0,1]],
 [[33,0,1],[71,1,0],[109,0,-1],[145,-1,1],[178,1,0],[209,0,-1],[244,-1,1],[276,1,0]]
 ];
 for(let n=0;n<4;n++){
  for(let [v,h,g] of layout[n]){
   items.push({at:(n+v/300)*step,kind:'block',lane:h*.63},{at:(n+(v-10)/300)*step,kind:'gift',lane:g*.63})
  }
  items.push({at:(n+1)*step,kind:'gate',lane:0})
 }
 items.sort((a,b)=>a.at-b.at);
 let cp=limit(+data.cp||0,0,3);
 return {name,step,total:step*4,items,cp,pos:cp*step,x:0,lane:0,turn:0,speed:0,count:data.count||0,base:data.count||0,best:data.best||0,won:!!data.won}
}
const trips=[build(false),build(true)];
trip=trips[0];
function remember(){
 let t=trip;
 t.best=max(t.best,Math.floor(t.pos));
 record[t.name]={cp:t.cp,count:t.base,best:t.best,won:t.won};return save()
}
function unlock(){
 if(!sound)return;
 try{
  if(!ac){
   ac=new AudioContext();
   let noise=ac.createBuffer(1,2*ac.sampleRate,ac.sampleRate),channel=noise.getChannelData(0);
   for(let i=0;i<channel.length;i++)channel[i]=2*Math.random()-1;
   let src=ac.createBufferSource();src.buffer=noise;src.loop=true;
   hum=ac.createBiquadFilter();hum.type='lowpass';volume=ac.createGain();volume.gain.value=0;
   src.connect(hum).connect(volume).connect(ac.destination);src.start()
  }
  if(ac.state==='suspended')ac.resume()
 }catch{}
}
function ping(pitch=690,duration=.12,end=pitch*1.44,vol=.065){
 if(!ac||!sound)return;
 let o=ac.createOscillator(),g=ac.createGain(),now=ac.currentTime;
 o.type=pitch<200?'triangle':'sine';o.frequency.setValueAtTime(pitch,now);o.frequency.exponentialRampToValueAtTime(end,now+duration);
 g.gain.setValueAtTime(vol,now);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
 o.connect(g).connect(ac.destination);o.start();o.stop(now+duration)
}
function setIcon(id,icon,title){
 let btn=$(id);btn.querySelector('use').setAttribute('href','#'+icon);
 if(title){btn.title=title;btn.setAttribute('aria-label',title)}
}
function setState(next){
 held={};braking=false;state=next;redraw=true;settle=0;
 document.querySelectorAll('#touch .pressed').forEach(b=>b.classList.remove('pressed'));$('game').dataset.state=next;
 if(state!=='playing'){if(volume)volume.gain.setTargetAtTime(0,ac.currentTime,.044);$('notice').classList.remove('on');noticeTime=0}
 setIcon('menu',state==='playing'?'pause':'info',state==='playing'?'暂停游戏':'玩法说明');
 if($('modal').open)$('modal').close();
 updateHUD()
}
function sync(){
 let t=trip;
 $('title').textContent=woods?'秋林漫步':'向日葵公路';
 document.title=$('title').textContent+' · 油画之旅';
 $('switch').querySelector('span').textContent=woods?'回到车上':'下车漫步';
 $('start').querySelector('span').textContent=t.pos>0?'继续旅程':woods?'开始漫步':'开始驾驶';
 $('keys').querySelector('label').textContent=woods?'移动':'转向';
 setIcon('switch',woods?'vehicle':'step');setIcon('audio',sound?'sound':'muted',sound?'关闭音效':'开启音效');
 emblem($('badge'),woods);emblem($('token'),woods);viewX=trip.x;particles=[];lastSpeed=-1;
 updateHUD()
}
const milestones=[...document.querySelectorAll('#rail i')];
function label(id,value){
 let el=$(id),txt=String(value);
 if(el.textContent!==txt)el.textContent=txt
}
let lastSpeed=-1;
function updateHUD(){
 let t=trip,v=state==='playing'&&settle<=0?Math.round(t.speed*3.6):0;
 if(v!==lastSpeed){label('speed',v);document.querySelector('#miniSpeed strong').textContent=v;dial(v,woods);lastSpeed=v}
 let to=min(t.total,(t.cp+1)*t.step);
 label('next',t.pos>=t.total?'已抵达':t.cp===3?'距终点':'距下一站');
 label('distance',max(0,Math.ceil(to-t.pos)));
 $('fill').style.width=(t.pos*100/t.total)+'%';
 milestones.forEach((p,i)=>p.classList.toggle('lit',i<=t.cp||t.pos>=t.total));
 label('count',String(t.count).padStart(2,'0'))
}
function notify(text,duration=1){
 $('notice').textContent=text;$('notice').classList.add('on');noticeTime=duration
}
function burst(x,y,n,tall=false){
 for(let j=0;j<n;j++)particles.push({x,y,vx:(random()-.5)*(tall?780:340),vy:-50-random()*(tall?480:200),life:random()*.6+.33,size:random()*9+5,shape:j%3===1,color:colors[j%6]})
}
function flash(color){
 $('flash').animate([{background:color,opacity:.55},{background:color,opacity:0}],{duration:360})
}
function resetSegment(all=false){
 let t=trip;
 t.streak=0;
 if(all){t.cp=0;t.base=0}
 t.pos=t.cp*t.step;t.count=t.base;t.speed=t.x=t.lane=t.turn=viewX=0;particles=[];
 t.items.forEach(obj=>{obj.taken=false;obj.done=obj.at<=t.pos});
 remember()
}
function play(){
 unlock();if(trip.pos>=trip.total)resetSegment(true);
 if(state==='failed')resetSegment();
 let was=state;setState('playing');
 if(was!=='paused')trip.speed=woods?1.15:8;
 // Let the player steer before moving when returning close to an obstacle.
 if((was==='paused'||was==='ready')&&trip.pos>trip.cp*trip.step){
  let danger=trip.items.find(o=>o.kind==='block'&&!o.done&&o.at>=trip.pos-.2);
  if(danger&&danger.at-trip.pos<(woods?3.6:32))settle=.85
 }
 lastFootstep=floor(trip.pos/.78);
 ping(430,.2);noticeTime=0;
 if(was==='failed')notify('从检查点出发',1.2);
 else if(settle>0)notify('准备出发 · 可提前换道',.85);
 else if(was==='ready'&&trip.pos===0)notify(woods?'收集枫叶，绕开横木':'收集向日葵，避开路障',1.85)
}
function swap(){
 if(state==='loading')return;
 let transition=null;
 if(!reduced){
  transition=make(world.width,world.height,c=>c.drawImage(world,0,0));
  transition.className="transition";$('game').insertBefore(transition,$('shade'))
 }
 if(state==='failed')resetSegment();else remember();
 let moving=state==='playing';
 woods=!woods;trip=trips[+woods];if(trip.pos>=trip.total)resetSegment(true);
 setState('ready');sync();render(0);
 if(transition){
  const edge=p=>'polygon(0 0,'+Array.from({length:91},(_,i)=>
    (p+hash(i*5.951)*8-i/9)+'% '+(100*i/90)+'%').join(',')+',0 100%)';
  let motion=transition.animate([{clipPath:edge(112)},{clipPath:edge(-9)}],{duration:510,easing:'ease-in-out',fill:'both'});
  motion.onfinish=()=>transition.remove()
 }
 unlock();ping(620,.22);
 if(moving){play();settle+=transition?.53:0}
}
function panel(type){
 const t=trip,dead=type==='failed',won=type==='complete',help=type==='help';
 setState(type);
 $('headline').textContent=dead?(woods?'碰到了横木':'碰到了路障'):won?(woods?'穿过秋林':'穿过花田'):help?'玩法说明':'旅程暂停';
 const target=woods?'枫叶':'向日葵',obstacle=woods?'横木':'路障';
 $('note').textContent=dead?'将从 '+(t.cp*t.step)+' 米处重试，已通过的路段会保留。':won?
 (trips[+!woods].won?'你已走完花田与秋林的全部旅程。':woods?'秋林小径已走完，回到车上继续旅行吧。':'驶过了整片花田，下车去秋林走走吧。'):
 '沿路自动前进，绕开'+obstacle+'，收集'+target+'。\n左右方向键或 A / D 换道，上下键调速。\n触屏左右滑动换道，按住上下箭头调速。\n按 E '+(woods?'回到车上':'下车漫步')+'，空格暂停，R 重试本段。';
 $('tally').textContent='本次 '+floor(t.pos)+' / '+t.total+' m　 ·　'+target+' × '+t.count+'\n最远记录　花田 '+trips[0].best+' m　秋林 '+trips[1].best+' m';
 $('primary').querySelector('span').textContent=dead?'重试本段':won?(woods?'回到车上':'下车漫步'):help&&t.pos===0?(woods?'开始漫步':'开始驾驶'):'继续旅程';
 setIcon('primary',dead?'retry':won?(woods?'vehicle':'step'):'play');
 $('secondary').textContent=won?'重新出发':help?'返回':dead?(woods?'回到车上':'下车漫步'):'重试本段';
 $('modal').showModal();$('primary').focus({preventScroll:true})
}
function primary(){if(state==='complete')swap();else play()}
function secondary(){
 if(state==='help'){setState('ready');return}
 if(state==='failed'){swap();return}
 resetSegment(state==='complete');play()
}
function pause(){
 if(state==='playing'){remember();panel('paused')}
 else if(state==='ready')panel('help');
 else if(state==='paused')play();
 else if(state==='help')setState('ready')
}
function step(dt){
 const t=trip,slow=held.ArrowDown||held.KeyS||held.brake,fast=held.ArrowUp||held.KeyW||held.boost;
 let desired=woods?(slow?.84:fast?3.12:1.78):(slow?7.5:fast?29:16.6);
 braking=!!slow;
 if(settle<=0)t.speed+=(desired-t.speed)*(1-Math.exp(-dt*(slow?5:2.6)));
 if(volume&&sound){
  hum.frequency.setTargetAtTime(woods?620+120*sin(clock):100+t.speed*7,ac.currentTime,.12);
  volume.gain.setTargetAtTime(woods?.075:.21,ac.currentTime,.15)
 }
 if(held.repeat&&clock>=held.repeat){t.lane=held.dir;held.repeat=0}
 let diff=t.lane*.63-t.x,change=limit(diff,-dt*2.75,dt*2.75);
 t.turn+=(change/dt/2.75-t.turn)*(1-Math.exp(-dt*14));t.x+=change;
 if(settle>0){settle=max(0,settle-dt);return}
 t.pos=min(t.total,t.pos+dt*t.speed);
 if(woods&&floor(t.pos/.78)!==lastFootstep){
  lastFootstep=floor(t.pos/.78);
  ping(lastFootstep%2?146:121,.075,58,.029)
 }
 let ratio=woods?.215:1;
 for(let obj of t.items){
  if(obj.done||obj.at<=t.cp*t.step)continue;
  let gap=(obj.at-t.pos)/ratio;
  if(gap>6)break;
  let delta=abs(t.x-obj.lane);
  if(obj.kind==='gate'){
   if(gap>0)continue;
   obj.done=true;
   burst(W*.5,foot-100,58,true);ping(720,.5,1670);flash('#ffcf43');
   if(t.pos>=t.total){
    t.won=true;t.cp=0;t.base=0;remember();panel('complete');return
   }
   t.cp++;t.base=t.count;let saved=remember();notify('已到达第 '+t.cp+' 站  ·  '+(saved?'进度已保存':'本次可重试'),1.68)
  }else if(obj.kind==='gift'){
   if(gap< -1){obj.done=true;t.streak=0;continue}
   if(gap<=4.6&&delta<.31){
    obj.done=obj.taken=true;t.count++;t.streak=(t.streak||0)+1;
    ping(930+min(5,t.streak)*33,.23,1640);
    burst(W*.5-offset+t.x*span,foot-109,21);
    notify((woods?'枫叶':'向日葵')+'  +1'+(t.streak>1?'   ·   连收 '+t.streak+' 枚':''),1);
    $('loot').animate([{scale:1},{scale:1.19},{scale:1}],{duration:380})
   }
  }else{
   if(gap<3.1&&gap>-.65&&delta<(woods?.37:.446)){
    remember();ping(143,.36,32,.24);flash('#f8481e');panel('failed');return
   }
   if(gap<=-.65){obj.done=true;burst(W*.5-offset+t.x*span,foot-67,8);if(noticeTime<.25)notify(woods?'成功绕开':'成功避让',.72);ping(450,.13,678,.034)}
  }
 }
}
function warning(){
 if(state!=='playing')return;
 let item=trip.items.find(o=>o.kind==='block'&&!o.done&&o.at>=trip.pos);
 if(!item||abs(item.lane-trip.x)>.46)return;
 let gap=(item.at-trip.pos)/(woods?.215:1);
 if(gap>max(woods?16:26,trip.speed*1.52))return;
 let x=W*.5-offset+trip.x*span,y=foot-(woods?min(225,span*.69):min(span*.445,193)*.92)-32;
 oval(ctx,x,y,20,20,'#fff0b4');oval(ctx,x,y,17,17,'#c63212');
 ctx.fillStyle='white';ctx.font='bold 26px Arial';ctx.textAlign='center';ctx.fillText('!',x,y+9)
}
function turn(dir,hold=false){
 if(state!=='playing')return;
 if(dir!==0)trip.lane=limit(trip.lane+dir,-1,1);
 if(hold){held.dir=dir;held.repeat=clock+.34}
 ping(260,.09,336,.035)
}
function retry(){
 if(state==='loading')return;
 remember();resetSegment(state==='complete');play();notify('重新出发',.75)
}
function toggleSound(){
 sound=!sound;record.sound=sound;save();setIcon('audio',sound?'sound':'muted',sound?'关闭音效':'开启音效');
 if(sound){unlock();ping()}else if(volume)volume.gain.setTargetAtTime(0,ac.currentTime,.02)
}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{notify('此浏览器不支持全屏')}
}
document.addEventListener('fullscreenchange',()=>setIcon('screen',document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'全屏'));
if(!document.fullscreenEnabled)$('screen').hidden=true;
for(let [id,fn] of Object.entries({start:play,switch:swap,menu:pause,primary,secondary,audio:toggleSound,screen:fullscreen})){
 $(id).onclick=e=>{e.currentTarget.blur();if(state!=='loading')fn()}
}
$('modal').oncancel=e=>{e.preventDefault();if(state==='help'||state==='paused')pause()};
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||state==='loading')return;
 let k=e.code;
 if(e.target.tagName==='BUTTON'&&(k==='Space'||k==='Enter'))return;
 if(k==='Escape'&&$('modal').open)return;
 if(!/^(Arrow(Up|Down|Left|Right)|Key[WASDEPRMF]|Space|Enter|Escape)$/.test(k))return;
 e.preventDefault();if(e.repeat||held[k])return;
 if(k==='KeyE')swap();else if(k==='KeyR')retry();else if(k==='KeyM')toggleSound();else if(k==='KeyF')fullscreen();
 else if(k==='KeyP'||k==='Escape')pause();
 else if(k==='Space'||k==='Enter'){if(state==='playing')pause();else primary()}
 else if(state==='playing'||state==='ready'){
  if(state==='ready')play();held[k]=true;
  if(k==='ArrowLeft'||k==='KeyA')turn(-1,true);
  if(k==='ArrowRight'||k==='KeyD')turn(1,true)
 }
});
window.addEventListener('keyup',e=>{delete held[e.code];if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(e.code))held.repeat=0});
for(let [id,dir] of [['turnL',-1],['turnR',1],['boost',0],['brake',0]]){
 let btn=$(id);
 btn.onpointerdown=e=>{
  if(state!=='playing')return;
  e.preventDefault();btn.setPointerCapture(e.pointerId);btn.classList.add('pressed');
  if(dir)turn(dir,true);else held[id]=true
 };
 btn.onlostpointercapture=()=>{
  btn.classList.remove('pressed');
  if(dir){if(held.dir===dir)held.repeat=0}else delete held[id]
 }
}
let finger;
world.onpointerdown=e=>{
 if(!e.isPrimary||state!=='playing')return;
 finger=e.clientX;world.setPointerCapture(e.pointerId)
};
world.onpointercancel=()=>finger=null;
world.onpointermove=e=>{
 if(!e.isPrimary||finger==null||state!=='playing')return;
 if(abs(e.clientX-finger)>27){turn(Math.sign(e.clientX-finger));finger=null}
};
world.onpointerup=e=>{
 if(!e.isPrimary||finger==null||state!=='playing')return;
 const dx=e.clientX-finger;finger=null;
 if(abs(dx)>22)turn(Math.sign(dx));else turn(e.clientX<innerWidth*.5?-1:1)
};
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});
window.addEventListener('blur',()=>{held={};if(state==='playing')pause()});
window.addEventListener('pagehide',()=>{if(state!=='loading')remember()});
let last=0;
function frame(ms){
 let dt=min(.08,(ms-last)*.001);
 if(state!=='playing'&&state!=='ready'&&!redraw){last=ms;requestAnimationFrame(frame);return}
 if(state!=='playing'&&ms-last<32){requestAnimationFrame(frame);return}
 last=ms;
 if(state==='ready'||state==='playing')clock+=dt;
 if(state==='playing'){
  let left=dt;while(left>.00001&&state==='playing'){let s=min(left,1/60);step(s);left-=s}
  if(state==='playing')updateHUD()
 }
 if(noticeTime>0&&(noticeTime-=dt)<=0)$('notice').classList.remove('on');
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=dt*410;p.life-=dt}
 particles=particles.filter(p=>p.life>0);
 render(dt);warning();redraw=false;requestAnimationFrame(frame)
}
resize();
preload().then(()=>{
 sync();setState('ready');render(0);$('loading').style.opacity=0;requestAnimationFrame(frame)
}).catch(e=>{$('loading').textContent='画布加载失败，请检查素材文件';console.error(e)});