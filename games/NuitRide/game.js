import * as T from 'three'
import {world,height,road,overlaps,tower,glow} from './village.js'
import {rider} from './rider.js'
import {orbArt,pi,tau,r} from './paint.js'
const {abs,min,max,sin,cos,atan2,hypot,exp}=Math
const $=id=>document.getElementById(id),icon=id=>'<svg><use href="#'+id+'"/></svg>'
function setup(){
 try{return new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false})}
 catch(e){$('boot').textContent='无法启动 WebGL，请开启浏览器硬件加速后重新加载。';throw e}
}
const renderer=setup()
document.body.prepend(renderer.domElement)
const scene=new T.Scene(),rig=new T.Group(),headset=new T.PerspectiveCamera(70,1,.05,280)
rig.add(headset);scene.add(rig)
world(scene)
const clamp=(n,a,b)=>min(b,max(a,n)),lerp=(a,b,t)=>a+(b-a)*t,follow=(v,w,k,dt)=>lerp(v,w,1-exp(-dt*k))
const keys=new Set()
const controls=[['KeyW','KeyS','KeyA','KeyD','Space','KeyE','KeyF'],['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyJ','KeyK','KeyL']]
let mode='',t=0,elapsed=0,coop=false,sound=true,view='chase',last=0,finished=false,active=false,startOffset=1
const players=controls.map((codes,i)=>({codes,i,actor:rider(scene,i===1),camera:new T.PerspectiveCamera(61,1,.065,270)}))
function reset(p){
 p.actor.parked.visible=p.actor.trail.visible=false
 Object.assign(p,{x:coop?(p.i?1.1:-1.1):-.13,z:0,angle:0,speed:0,alt:0,vy:0,walk:false,fly:false,turn:0,phase:1,dist:0,trick:0,taps:[],carry:0,sent:0,camY:0,camYaw:0,camDist:5.17,camPitch:0,init:true,target:null})
}
const stars=[],map=orbArt(),orbMaterial=new T.SpriteMaterial({map,depthWrite:false,transparent:true,fog:false}),sunPool=new T.MeshBasicMaterial({map:glow,blending:T.AdditiveBlending,transparent:true,color:0xffb52a,depthWrite:false})
function orb(x,z,high=false){
 if(!high&&overlaps(x,z,.5))return
 let ball=new T.Sprite(orbMaterial),pool
 scene.add(ball)
 const base=height(x,z)
 if(!high){
 pool=new T.Mesh(new T.PlaneGeometry(3.6,3.6),sunPool)
 pool.rotation.set(-pi/2-Math.atan(height(x,z+.5)-height(x,z-.5)),0,-Math.atan(height(x+.5,z)-height(x-.5,z)))
 pool.position.set(x,base+.046,z);scene.add(pool)
 }
 stars.push({x,z,base:base+(high?10.9:1.04),high,ball,pool,delay:0})
}
for(let j=0;j<11;j++)orb(road(-5.1-j*5.04)+[1.18,.57,-.12,-.72,-.93,-.69,.21,.47,.5,.23,0][j],-5.1-j*5.04)
for(let s of [-1,1]){
 for(let j=0;j<10;j++){orb(s*21.55,2-j*8);orb(s*32.5,-5-j*8,true)}
 for(let j=0;j<9;j++)orb(s*(6+6*j),-23.1)
 for(let j=0;j<8;j++)orb(s*(6+5.5*j),-43.1)
 for(let j=0;j<9;j++)orb(s*(7+2*sin(j*.8)),-11-j*6,true)
}
for(let j=0;j<8;j++)orb(1.4*sin(j*.79),-9-j*6.7,true)
for(let j=0;j<6;j++)orb(road(-71-j*4),-71-j*4)
const flecks=new T.BufferGeometry(),dust=[]
for(let i=0;i<1600;i++){let x=r(-35,35),z=r(-90,17);dust.push(x,height(x,z)+r(.35,12),z)}
flecks.setAttribute('position',new T.Float32BufferAttribute(dust,3))
let motes=new T.Points(flecks,new T.PointsMaterial({map:glow,color:0xffdf85,size:.12,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));scene.add(motes)
const bursts=[]
function burst(x,y,z,n){
 for(let j=0;j<n;j++){
 let m=bursts.find(b=>b.life<=0)
 if(!m){let dot=new T.Sprite(orbMaterial);scene.add(dot);m={dot};bursts.push(m)}
 m.dot.visible=true;m.dot.position.set(x,y,z)
 m.v=new T.Vector3(r(-1,1),r(-.4,1.8),r(-1,1)).multiplyScalar(n>20?3.4:1.7);m.life=r(.38,.91)
 }
}
let ctx,wind,vol
function unlock(){
 if(!sound)return
 if(!window.AudioContext)return
 if(!ctx){
 ctx=new AudioContext();vol=ctx.createGain();vol.gain.value=.23;vol.connect(ctx.destination)
 const data=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),a=data.getChannelData(0)
 for(let i=0;i<a.length;i++)a[i]=2*Math.random()-1
 let source=ctx.createBufferSource();source.buffer=data;source.loop=true
 let filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=690
 wind=ctx.createGain();wind.gain.value=0;source.connect(filter).connect(wind).connect(vol);source.start()
 }
 if(ctx.state==='suspended')ctx.resume()
}
function chime(f,len=.5){
 if(!sound||!ctx)return
 for(let n of [1,2.012,3.16]){
 let o=ctx.createOscillator(),g=ctx.createGain(),a=ctx.currentTime;o.frequency.value=f*n
 g.gain.setValueAtTime(.21/n,a);g.gain.exponentialRampToValueAtTime(.0001,a+len/n)
 o.connect(g).connect(vol);o.start();o.stop(a+len)
 }
}
let toastTimer
function say(msg){$('notice').textContent=msg;$('notice').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').style.opacity=0,2200)}
function land(p){
 if(overlaps(p.x,p.z,.85)){
 let found=false
 for(let k=.5;k<=12&&!found;k+=.5)for(let s=0;s<24;s++){
 let x=p.x+k*sin(s*pi/12),z=p.z+k*cos(s*pi/12)
 if(abs(x)<51.9&&z<14.9&&z>-94.9&&!overlaps(x,z,1)){p.target={x,z};found=true;break}
 }
 }
 p.fly=false;p.speed*=.38;p.taps.length=0
}
function press(p,code){
 const action=p.codes.indexOf(code)
 if(action===4){
 const now=performance.now()
 p.taps=p.taps.filter(x=>now-x<840);p.taps.push(now)
 if(p.taps.length===3){
 p.taps.length=0
 if(p.fly){land(p);say('返回街道')}
 else {p.walk=false;p.fly=true;p.target=null;p.vy=0;chime(392,.92);say('飞越屋顶　·　再连按三次降落')}
 }else if(!p.fly&&p.alt<.04){p.vy=6.9;chime(280,.25)}
 }else if(action===5&&!p.trick&&!p.walk&&(p.fly||p.alt<.1)){
 p.trick=.001;if(!p.fly)p.vy=max(p.vy,7.5);chime(460,.36)
 }else if(action===6){
 if(p.fly){land(p);p.walk=true}
 else {p.walk=!p.walk;p.speed=min(p.speed,2.4)}
 p.trick=0;chime(375,.22)
 }
}
function step(p,dt){
 const [go,brake,left,right]=p.codes,up=keys.has(go),stop=keys.has(brake),axis=Number(keys.has(left))-Number(keys.has(right))
 let vmax=p.walk?3.65:p.fly?16:11.3
 p.turn=follow(p.turn,axis,11,dt)
 p.angle+=p.turn*dt*(p.walk?2.55:p.fly?1.72:2.08-.051*p.speed)
 p.speed=clamp(p.speed+(stop?-18:up?(p.walk?6:5.7):-(p.walk?9:1.12+.13*p.speed))*dt,0,vmax)
 if(p.target){p.x=follow(p.x,p.target.x,6,dt);p.z=follow(p.z,p.target.z,6,dt);if(hypot(p.target.x-p.x,p.target.z-p.z)<.32)p.target=null}
 if(p.fly){p.alt=follow(p.alt,10,2.65,dt);p.vy=0}
 else if(p.target){p.alt=follow(p.alt,9.5,4,dt);p.vy=0}
 else if(p.alt>3){p.alt=follow(p.alt,0,2.55,dt);p.vy=-6}
 else {p.vy-=17.2*dt;p.alt=max(0,p.alt+p.vy*dt);if(!p.alt)p.vy=0}
 if(p.trick){p.trick+=dt*1.23;if(p.trick>=1)p.trick=0}
 let d=p.speed*dt,dx=-sin(p.angle)*d,dz=-cos(p.angle)*d
 function clear(x,z){
 return abs(x)<52&&z<15&&z>-95&&(p.fly&&p.alt>8.9?!(abs(x)<2.65&&z>tower-12&&z<tower+2.65):!overlaps(x,z,p.walk?.37:.71))
 }
 if(!p.target){
 const x=p.x,z=p.z
 if(clear(x+dx,z))p.x+=dx
 if(clear(p.x,z+dz))p.z+=dz
 if(d>0&&hypot(p.x-x,p.z-z)<.08*d)p.speed=0
 }
 p.dist+=d;p.phase+=d*(p.walk?2.96:1.16)
 const proximity=hypot(p.x,p.z-tower)
 if(proximity<4.8&&p.carry&&!p.walk){
 let n=p.carry;p.sent+=n;p.carry=0;burst(p.x,height(p.x,p.z)+p.alt+1,p.z,40);chime(330,2)
 say((coop?(p.i?'P2  ':'P1  '):'')+'交付 '+n+' 颗光球　✦　+'+(100*n)+' 分')
 }
}
function objects(dt){
 const flying=min(1,max(players[0].alt,coop?players[1].alt:0)/8)
 motes.position.y=.24*sin(t*.55);motes.position.x=sin(t*.4)*.34
 for(let b of bursts)if(b.life>0){b.life-=dt;b.dot.visible=b.life>0;b.dot.scale.setScalar(max(0,b.life)*.35);b.dot.position.addScaledVector(b.v,dt);b.v.y-=3*dt}
 for(let [i,o] of stars.entries()){
 if(o.delay>t)continue
 o.ball.visible=true;if(o.pool)o.pool.visible=true
 let y=o.base+.12*sin(t*2+i*1.9)
 o.ball.position.set(o.x,y,o.z);o.ball.scale.setScalar((o.high?lerp(.69,2.08,flying):1.76)+.09*sin(t*2.4+i))
 for(let p of players){
 if(p.i&&!coop)break
 if(hypot(p.x-o.x,p.z-o.z)<(o.high?2.5:1.55)&&abs(height(p.x,p.z)+p.alt+1-y)<2.25){
 o.delay=t+38;o.ball.visible=false;if(o.pool)o.pool.visible=false;p.carry++;chime(690+(p.carry%6)*74,.92);burst(o.x,y,o.z,14)
 if(p.carry===1&&!p.sent)say('拾取光球　·　送往教堂尖塔')
 break
 }
 }
 }
}
function camera(p,dt,ratio){
 let cam=p.camera,first=view!=='chase',alt=p.alt,x=p.x,z=p.z,fly=min(1,alt/9)
 let a=p.camYaw=follow(p.camYaw,p.angle,8.4,dt),d=p.walk?4.16:5.17+p.speed*.035+fly*1.34
 let limit=Infinity
 if(first)d=-.32
 if(!first){
 for(let l=.58;l<max(p.camDist,d)+.22;l+=.16){
 const u=x+sin(a)*l,v=z+cos(a)*l
 if(alt<8.5?overlaps(u,v,.35):abs(u)<2.42&&v>tower-12&&v<tower+2.42){limit=l-.18;break}
 }
 }
 p.camDist=min(limit,p.init||first?d:follow(p.camDist,d,6.4,dt))
 d=p.camDist
 let y=height(x,z)+alt+(first?1.81:p.walk?1.86:2.11+fly*1.52)
 p.camY=p.init?y:follow(p.camY,y,p.fly||first?12:7,dt)
 p.init=false
 let pitch=first?-.03:.005-.191*fly
 if(!first&&d<3.88)pitch-=.2*min(1,(3.88-d)/2.5)
 p.camPitch=follow(p.camPitch,pitch,5.6,dt)
 cam.position.set(x+sin(a)*d,p.camY,z+cos(a)*d)
 cam.rotation.set(p.camPitch,a,first?0:p.turn*p.speed*.0016,'YXZ')
 cam.fov=follow(cam.fov,(first?77:65)+p.speed*.24+(ratio<1?8:0),4,dt)
 cam.aspect=ratio;cam.updateProjectionMatrix()
 p.actor.root.visible=!first&&d>1.04
 if(renderer.xr.isPresenting){rig.position.set(cam.position.x,p.camY,cam.position.z);rig.rotation.y=a}
 return cam
}
const putText=(id,val)=>{let e=$(id);if(e.textContent!==String(val))e.textContent=val}
function hud(){
 const p=players[0],kind=p.fly?'飞行':p.walk?'步行':'骑行'
 putText('km',Math.round(3.6*p.speed));putText('carry',p.carry);putText('sent',p.sent)
 putText('status',kind);$('rideIcon').setAttribute('href',p.fly?'#wing':p.walk?'#walk':'#bike')
 putText('distance',Math.round(hypot(p.x,p.z-tower))+' m')
 $('arrow').setAttribute('transform','rotate('+(p.angle+atan2(-p.x,p.z-tower))*180/pi+' 27 27)')
 if(coop)for(let q of players){
 const a=q.angle+atan2(-q.x,q.z-tower),dir='↑↗→↘↓↙←↖'[(Math.round(a*4/pi)%8+8)%8]
 putText('p'+(q.i+1),'P'+(q.i+1)+'　携带 '+q.carry+'　已交付 '+q.sent+'　'+dir+'　'+Math.round(hypot(q.x,q.z-tower))+' m')
 }
 let legend=coop?'P1　WASD · 空格 · E · F　　P2　方向键 · J · K · L':[
 ['W',p.walk?'前进':p.fly?'加速':'踩踏'],['A D','转向'],['S','刹车'],['E','特技'],['F',p.walk?'上车':'下车'],['空格','跳跃'],['空格','×3 '+(p.fly?'降落':'飞行')],['Enter','结束']
 ].map(([key,v],i)=>'<label class="'+(i==6?'flykey':'')+'">'+key.split(' ').map(k=>'<kbd>'+k+'</kbd>').join('')+v+'</label>').join('')
 if($('help').dataset.kind!==kind+coop){$('help').innerHTML=legend;$('help').dataset.kind=kind+coop}
}
function resize(){
 renderer.setPixelRatio(min(devicePixelRatio,1.5,1920/innerWidth))
 renderer.setSize(innerWidth,innerHeight)
}
addEventListener('resize',resize);resize()
function draw(dt){
 const w=innerWidth,h=innerHeight,split=coop||view==='stereo',width=split?w/2:w
 const cam=camera(players[0],dt,width/h)
 if(renderer.xr.isPresenting){renderer.render(scene,headset);return}
 renderer.setScissorTest(split)
 for(let i=0;i<(split?2:1);i++){
 const c=i&&coop?camera(players[1],dt,width/h):cam
 if(view==='stereo')c.translateX(i?.064:-.032)
 renderer.setViewport(i*width,0,width,h);if(split)renderer.setScissor(i*width,0,width,h)
 renderer.render(scene,c)
 }
 renderer.setScissorTest(false)
}
function frame(ms){
 let dt=last?clamp((ms-last)*.001,.0001,.09):.016;last=ms
 if(!mode){
 t+=dt;if(active)elapsed+=dt
 if(active)startOffset=follow(startOffset,0,4,dt)
 for(let p of players){
 if(p.i&&!coop)continue
 let sub=Math.ceil(dt/.016);for(let j=0;j<sub;j++)step(p,dt/sub)
 p.actor.animate(p,t);if(!p.i)p.actor.root.rotation.y-=.35*startOffset
 }
 objects(dt);hud()
 }
 if(wind)wind.gain.setTargetAtTime(mode?0:players[0].speed*.046,ctx.currentTime,.08)
 draw(dt);$('boot').hidden=true
}
function start(){
 players.forEach(reset);players[1].actor.root.visible=players[1].actor.shadow.visible=coop
 stars.forEach(o=>o.delay=0);bursts.forEach(b=>{b.life=0;b.dot.visible=false})
 $('duo').hidden=!coop;$('totals').hidden=coop;$('coop').classList.toggle('on',coop)
 $('guide').hidden=coop;$('speed').hidden=coop;$('notice').style.top=coop?'25%':'16%'
 $('notice').style.opacity=0
 active=false;finished=false;startOffset=1;elapsed=t=0;close()
}
function close(){mode='';$('veil').hidden=true;keys.clear();document.activeElement?.blur()}
function show(name,title,body,logo='sun'){
 mode=name;keys.clear();$('veil').hidden=false;$('close').hidden=finished
 $('panel').innerHTML=icon(logo)+'<h2>'+title+'</h2>'+body
}
const btn=(id,name,bright=false)=>'<button id="'+id+'" class="'+(bright?'primary':'')+'">'+name+'</button>'
const listen=(id,fn)=>$(id).onclick=fn
function pause(){
 show('pause','稍歇片刻','<p>穿过光球，骑车抵达教堂门前或飞向尖塔。<br>每交付一颗得 100 分，携带中的光球不计分。</p><p>空格跳跃，快速连按三次起飞或降落。<br>E 翻转特技，F 下车或重新骑行。<br>Esc 暂停，Enter 结束本趟。</p>'+btn('resume','继续漫骑',true)+btn('home','回到起点 · 保留光球')+btn('end','结束并计分'))
 listen('resume',close);listen('home',()=>{for(let p of players){const {sent,carry}=p;reset(p);Object.assign(p,{sent,carry})}close()});listen('end',finish)
}
let scores=[]
try{scores=JSON.parse(localStorage.getItem('nuitRideV1')||'[]')}catch{}
function safe(a){return String(a).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
const duration=s=>Math.floor(s/60)+' 分 '+Math.floor(s%60)+' 秒'
function rank(){
 show('rank','本机排行榜',scores.length?'<table><tr><th>名次</th><th>骑手</th><th>得分</th><th>用时</th></tr>'+scores.slice(0,10).map((s,i)=>'<tr><td>'+(i+1)+'</td><td>'+safe(s.name)+'</td><td>'+s.score+'</td><td>'+duration(s.time)+'</td></tr>').join('')+'</table>':'<p>这里还没有骑行记录。<br>按 Enter 结束一趟骑行即可留名。</p>','cup')
 $('panel').insertAdjacentHTML('beforeend',btn('again',finished?'再骑一趟':'继续漫骑',true))
 listen('again',finished?start:close)
}
function finish(){
 if(renderer.xr.isPresenting)renderer.xr.getSession().end()
 if(finished)return
 finished=true
 let riders=players.slice(0,coop?2:1)
 show('end','星夜留影','<p>本趟用时 '+duration(elapsed)+'</p>'+riders.map(p=>'<strong>'+p.sent*100+' 分</strong><div>已交付 '+p.sent+' 颗　·　未交付 '+p.carry+' 颗</div><input id="name'+p.i+'" maxlength="10" aria-label="骑手名字" value="'+(coop?'骑手 '+(p.i+1):'夜行者')+'">').join('')+btn('again','再骑一趟',true)+btn('save','记录成绩并查看排行榜'),'orb')
 const record=()=>{
 for(let p of riders)scores.push({name:$('name'+p.i).value.trim()||'夜行者',score:p.sent*100,time:elapsed})
 scores.sort((a,b)=>b.score-a.score||a.time-b.time);scores=scores.slice(0,10)
 try{localStorage.setItem('nuitRideV1',JSON.stringify(scores))}catch{say('浏览器禁止存储，记录仅在本次打开期间有效')}
 }
 listen('again',()=>{record();start()});listen('save',()=>{record();rank()})
}
listen('menu',pause);listen('close',close);listen('rank',rank)
listen('coop',()=>{
 show('coop','双人同游','<p>共用一副键盘，左右分屏收集，分别计分。<br>切换人数将从起点重新出发。</p><table><tr><th>操作</th><th>左屏 P1</th><th>右屏 P2</th></tr><tr><td>移动</td><td>W A S D</td><td>方向键</td></tr><tr><td>跳跃 / 三连飞行</td><td>空格</td><td>J</td></tr><tr><td>特技 / 上下车</td><td>E / F</td><td>K / L</td></tr></table>'+btn('join',coop?'切换单人':'一起出发',true),'friends')
 listen('join',()=>{coop=!coop;changeView('chase');start()})
})
function changeView(v){
 view=v;$('view').classList.toggle('on',view!=='chase')
 $('ui').hidden=v==='stereo'||v==='xr';close()
}
listen('view',()=>{
 if(coop){say('双人分屏中，请先切回单人模式');return}
 show('view','选择视角','<p>双目预览适合左右分屏观看。按 V 返回跟拍。<br>沉浸式 VR 需要支持 WebXR 的头显与浏览器，骑行仍使用键盘。</p>'+btn('third','第三人称跟拍',view==='chase')+btn('first','第一人称骑行')+btn('stereo','双目预览')+btn('xr','进入沉浸式 VR')+'<p id="xrInfo"></p>','vr')
 listen('third',()=>changeView('chase'));for(let v of ['first','stereo'])listen(v,()=>changeView(v))
 listen('xr',async()=>{
 try{
 if(!navigator.xr)throw Error()
 let session=await navigator.xr.requestSession('immersive-vr')
 renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local')
 session.addEventListener('end',()=>{renderer.xr.enabled=false;view='chase';$('ui').hidden=false;$('view').classList.remove('on');resize()})
 await renderer.xr.setSession(session);changeView('xr')
 }catch{$('xrInfo').textContent='无法启动 VR，请检查头显连接、浏览器权限和安全环境。'}
 })
})
listen('audio',()=>{sound=!sound;$('audio').innerHTML=icon(sound?'sound':'mute');if(sound)unlock();if(vol)vol.gain.value=sound?.23:0;$('audio').blur()})
addEventListener('keydown',e=>{
 if(e.isComposing)return
 let k=e.code
 if(k==='Escape'){
 if(finished)return
 if(mode)close();else if(view==='stereo')changeView('chase');else pause()
 return
 }
 if(mode){if(k==='Enter'&&finished&&!e.repeat)$('again')?.click();return}
 if(k==='KeyV'&&!coop){if(renderer.xr.isPresenting)renderer.xr.getSession().end();else changeView(view==='chase'?'first':'chase');return}
 if(!controls.flat().includes(k)&&k!=='Enter')return
 e.preventDefault();if(e.repeat)return
 unlock()
 if(k==='Enter'){finish();return}
 active=true;keys.add(k)
 for(let p of players)if(!p.i||coop)press(p,k)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();if(active&&!mode&&!renderer.xr.isPresenting)pause()})
start();renderer.setAnimationLoop(frame)
