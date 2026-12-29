import {spray,scene,makeFish,fishShadow,render,screen,point,renderer} from './world.js'
import {icon,$,fishPic} from './ui.js'

const types=[
 ['蓝鳍鲹',18,.88,.44],['橘花鱼',26,1,.38],['翡翠鲈',23,.94,.41],
 ['紫霞鲷',38,.96,.316],['皇冠金鱼',80,1.07,.24],['风帆剑鱼',52,1.14,.281],['龙须鱼王',200,1.71,.39]
]
const items=[
 ['hook','精密绞盘','每级扩大 6% 起钩区域',80],
 ['basket','橡木鱼箱','每级多装一条鱼',100],
 ['hammer','响铃木槌','每级缩短 1.5 秒冷却',90],
 ['coin','鱼市招牌','每级增加 15% 卖价',140]
]
const saveKey='CrabCove.captain.v1'
let file={day:1,coins:0,up:[0,0,0,0],book:[0,0,0,0,0,0,0],mute:false,best:0}
try{Object.assign(file,JSON.parse(localStorage.getItem(saveKey)))}catch{}
file.book[6]??=0
function save(){try{localStorage.setItem(saveKey,JSON.stringify(file))}catch{}}
let ctx,surf
function ambience(){
 if(!ctx)return
 if(!surf){
 const noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate)
 const data=noise.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 const sea=ctx.createBufferSource(),wind=ctx.createBiquadFilter(),swell=ctx.createOscillator(),depth=ctx.createGain(),level=ctx.createGain()
 sea.buffer=noise;sea.loop=true
 wind.type='lowpass';wind.frequency.value=760;wind.Q.value=-3
 level.gain.value=.047;swell.frequency.value=.185;depth.gain.value=.022
 swell.connect(depth).connect(level.gain)
 surf=ctx.createGain();surf.gain.value=0
 sea.connect(wind).connect(level).connect(surf).connect(ctx.destination)
 sea.start();swell.start()
 }
 surf.gain.setTargetAtTime(file.mute||document.hidden||modal?0:1,ctx.currentTime,.128)
}
function audioInit(){
 if(file.mute)return
 try{ctx??=new AudioContext();if(ctx.state=='suspended')ctx.resume();ambience()}catch{}
}
window.addEventListener('pointerdown',audioInit,true)
function sound(a,b,len=.12,gain=.06,delay=0,kind='sine'){
 if(!ctx||file.mute)return
 let osc=ctx.createOscillator(),vol=ctx.createGain(),time=ctx.currentTime+delay
 osc.type=kind;osc.frequency.setValueAtTime(a,time);osc.frequency.exponentialRampToValueAtTime(b,time+len)
 vol.gain.setValueAtTime(.0001,time);vol.gain.exponentialRampToValueAtTime(gain,time+.009);vol.gain.exponentialRampToValueAtTime(.0001,time+len)
 osc.connect(vol).connect(ctx.destination);osc.start(time);osc.stop(time+len+.02)
}
function splash(){
 for(let j=0;j<8;j++)sound(145+Math.random()*490,700+Math.random()*780,.1,.026,j*.019)
}
const {min,max,sin,cos,abs,PI,hypot}=Math,clamp=(v,a,b)=>min(b,max(v,a)),mix=(a,b,v)=>a+(b-a)*v
const quota=()=>min(750,180+(file.day-1)*55),capacity=()=>5+file.up[1]
let g,fish=[],bag=[],phase,elapsed,focused,held,started,seconds,money,stolen,success,perfects,combo,bestCombo,crabState,crabTimer,cool,loot,modal='',worldTime=0,keys=new Set(),rush=0,rushStep=0,catchItem,hover=false
let bossSeen=false, pulling=false
const portrait=()=>innerWidth<innerHeight
function change(s){phase=s;elapsed=0}
function reset(){
 for(const a of [...fish,...bag,loot,catchItem].filter(Boolean))scene.remove(a.obj,a.shadow||a.obj)
 fish=[];bag=[];loot=null;catchItem=null;started=false;crabState='rest';crabTimer=6.7;cool=0
 bossSeen=pulling=hover=false;seconds=120;money=stolen=success=perfects=combo=bestCombo=rush=rushStep=0
 change('idle');focused=null;held=null
 g={x:3.53,z:.5,y:.68,crabPos:[-4.42,.955,2.805],run:0,attack:0,lock:true,tx:3.53,tz:.5}
 ;[[3.53,.5,1],[1.59,-.39,0],[5.81,-1.23,3],[5.37,1.68,4],[2.26,2.52,2],[3.35,-2.92,5],[6.94,.11,0]].forEach(([x,z,k],i)=>spawn(i,k,x,z))
 $('tips').replaceChildren();hud()
}
const wide=[[2.54,4.72,.46],[.98,2.43,-.58],[4.84,6.76,-1.49],[4.46,6.2,1.81],[1.07,3.54,2.52],[2.4,4.6,-2.89],[6.57,7.22,.01]]
const tall=[[2.47,4.51,1.09],[1.01,2.12,-1.54],[3.32,5.08,-3.63],[3.3,4.69,5.92],[.28,2.67,4.68],[1.1,2.96,-4.73],[.42,3.32,8.16]]
function lane(i){
 if(!portrait())return wide[i]
 const [a,b,z]=tall[i]
 return [a,b,z>3?z*clamp(.51*innerHeight/innerWidth,.69,1):z]
}
function spawn(i,k,x,z){
 let [a,b,depth]=lane(i),scale=types[k][2]
 if(portrait()){x=(a+b)/2;z=depth}
 let obj=makeFish(k,scale),shadow=fishShadow(scale)
 fish[i]={obj,shadow,k,i,scale,x:x??mix(a,b,Math.random()),z:z??depth,dir:i%3==2?-1:1,speed:.43+k*.062+Math.random()*.24,rot:0,age:0}
}
function respawn(f){
 scene.remove(f.obj,f.shadow)
 const a=rush?[4,4,5,3]:[0,0,0,1,1,1,2,2,3,3,5,4]
 spawn(f.i,a[Math.floor(Math.random()*a.length)])
}
function label(text,x=.5*innerWidth,y=.325*innerHeight,color='#fff6c5'){
 for(const old of $('tips').children)if(abs(old.offsetLeft-x)<innerWidth*.226&&abs(old.offsetTop-y)<innerHeight*.103)old.remove()
 const p=document.createElement('div');p.className='pop';p.textContent=text;p.style.color=color
 $('tips').appendChild(p);place(p,x,y)
 p.onanimationend=()=>p.remove()
}
function place(o,x,y){
 const half=o.offsetWidth/2+6
 o.style.left=clamp(x,half,innerWidth-half)+'px';o.style.top=y+'px'
}
function focusText(text){
 if($('tag').textContent!=text)$('tag').textContent=text
 $('tag').hidden=!text
}
const variety=()=>new Set(bag.map(f=>f.k)).size
const premium=()=>max(0,bag.length-1)*10+(variety()>=3?30:0)
function value(){
 return Math.round(bag.reduce((a,b)=>a+b.value,0)*(1+file.up[3]*.15)*(1+premium()/100))
}
function text(id,s){
 const el=$(id);if(el.textContent!=s)el.textContent=s
}
function hud(){
 let t=Math.ceil(seconds)
 text('clock',String(Math.floor(t/60)).padStart(2,0)+':'+String(t%60).padStart(2,0))
 $('clock').style.color=seconds<=15?'#d73e1f':''
 text('coins',file.coins);text('quota',money+' / '+quota());text('day','第 '+file.day+' 天')
 $('quota').style.color=money>=quota()?'#008664':''
 text('count',bag.length+' / '+capacity())
 $('profit').hidden=!bag.length
 text('profit','售价 '+value()+(variety()>=3?' · 拼盘 +'+premium()+'%':' · '+variety()+'/3 种'))
 text('verb',phase=='duel'?(pulling?'松开':'按住'):phase=='bite'?'起钩':phase=='idle'?bag.length>=capacity()?'卖鱼':'下钩':({aim:'瞄准中',drop:'放线中',wait:'等咬钩',miss:'收线中',reel:'收鱼中'})[phase])
 const warning=['alert','grab','escape'].includes(crabState)
 $('cast').classList.toggle('active',phase=='bite')
 $('bonk').classList.toggle('active',warning&&!cool)
 text('smash',cool>0?Math.ceil(cool)+' 秒':loot?'追回':'赶蟹')
 $('bonk').disabled=cool>0
 $('danger').hidden=!warning
 if(warning){
 text('danger',loot?'快追回！':'！')
 let [x,y]=screen(g.crabPos[0],g.crabPos[1]+1.11,g.crabPos[2]);place($('danger'),x,y+sin(worldTime*9)*5)
 }
 $('meter').hidden=phase!='bite'&&phase!='duel'
 let [x,y]=screen(g.x,1.44,g.z)
 if(phase=='bite'||phase=='duel'){
 place($('meter'),x,y)
 $('arrow').style.left=g.pointer*100+'%'
 $('life').style.width=(phase=='duel'?g.fight/3:max(0,1-elapsed/4.5))*100+'%'
 if(phase=='duel')text('rule','按住收线，松开放线 · '+Math.ceil(10-elapsed)+'秒')
 }
 let hint=''
 if(phase=='idle'){
 if(bag.length>=capacity())hint='鱼箱满啦，先卖鱼'
 else if(!started&&!hover)hint='点击鱼群下钩'
 else if(focused)hint=types[focused.k][0]+' · '+types[focused.k][1]+' 金'
 else if(!started)hint='点击鱼群下钩'
 else if(rush>0)hint='金潮 '+Math.ceil(rush)+' 秒'
 }
 focusText(hint)
 if(hint)place($('tag'),x,y-innerHeight*(portrait()?.108:.084)+Math.sin(worldTime*2)*3)
}
function sell(auto=false){
 if(modal)return
 if(!bag.length){if(!auto)label('鱼箱还是空的');return}
 let n=value(),before=money
 money+=n;file.coins+=n
 for(const b of bag)scene.remove(b.obj)
 bag=[]
 if(!auto){
 label('卖鱼 +'+n+' 金',...screen(-2.75,1.94,2.27),'#ffeb65')
 if(before<quota()&&money>=quota())label('目标达成！继续挑战最高收益')
 }
 sound(900,1750,.18);sound(1600,2280,.28,.053,.113)
 if(crabState!='escape'&&crabState!='stun'){crabState='rest';crabTimer=6.91}
 save();hud()
}
function nearest(x,z,range=1.28){
 let candidate=null
 for(let f of fish){
 let d=hypot(f.x-x,f.z-z)
 if(d<range){candidate=f;range=d}
 }
 return candidate
}
function pickFish(x,y){
 let found=null,dist=1.15
 for(let f of fish){
 let [a,b]=screen(f.x,.1,f.z),w=max(36,abs(screen(f.x+.74,.1,f.z)[0]-a))
 let d=hypot((a-x)/w,(b-y)/max(24,w*.55))/(f.k===6?1.24:1)
 if(d<dist){dist=d;found=f}
 }
 return found
}
function aim(x,y){
 const f=pickFish(x,y),p=point(x,y)
 if(!f&&(!p||p.x<.16||p.x>8.43||p.z< -5.9||p.z>(portrait()?9.13:4.68)))return false
 g.tx=f?f.x:clamp(p.x,portrait()?.28:.94,portrait()?5.1:7.17);g.tz=f?f.z:clamp(p.z,portrait()?-4.9:-3.11,portrait()?8.39:2.63)
 hover=true;focused=f||nearest(g.tx,g.tz,.91);return true
}
function cast(){
 if(modal)return
 if(phase=='bite'){
 const gap=abs(g.pointer-g.center)
 if(gap<=g.width/2)catchFish(gap<.049+file.up[0]*.005)
 else miss('起钩偏了')
 return
 }
 if(phase!='idle'||modal)return
 if(bag.length>=capacity()){sell();return}
 if(loot&&bag.length+1>=capacity()){label('先追回渔获，或卖掉箱中鱼');return}
 started=true
 held=focused||nearest(g.tx,g.tz,1.23)
 change('aim');sound(410,120,.27,.046,0,'triangle')
}
function miss(msg){
 label(msg,...screen(g.x,1.37,g.z));sound(361,98,.35)
 change('miss');combo=0
 if(held)held.dir*=-1
 held=focused=null
}
function bite(){
 if(held.k===6){
 change('duel');g.fight=0;pulling=false;g.pointer=.22
 $('green').style.left='30%';$('green').style.width='40%';$('perfect').style.width='0%'
 label('鱼王！把指针保持在绿区 3 秒',innerWidth*.5,innerHeight*.26,'#ffeb75')
 splash();return
 }
 text('rule','指针到绿色时起钩')
 change('bite')
 g.pointer=.01;g.center=.39+Math.random()*.22
 g.width=types[held.k][3]+file.up[0]*.06
 g.speed=.625+held.k*.045
 const goldWidth=.098+file.up[0]*.01
 for(let [id,w] of [['green',g.width],['perfect',goldWidth]]){
 $(id).style.left=(g.center-w/2)*100+'%';$(id).style.width=w*100+'%'
 }
 splash();sound(640,1270,.216)
}
function catchFish(perfect){
 if(perfect)perfects++
 bestCombo=max(bestCombo,++combo);success++
 const k=held.k
 let value=Math.round(types[k][1]*(perfect?1.6:1)*(1+.05*min(6,combo-1)))
 catchItem={k,value,obj:makeFish(k,held.scale)}
 label((perfect?'完美！':'')+types[k][0]+' +'+value+(combo>1?'  '+combo+' 连钓':''),...screen(g.x,1.59,g.z),perfect?'#ffdf3b':'#fff9cb')
 file.book[k]++;save()
 spray(worldTime,g.x,g.z);respawn(held);held=focused=null
 change('reel');splash();sound(410,1274,.413,.086,.11)
 if(perfect)sound(1200,2490,.48,.077,.26)
}
function arrange(){
 bag.forEach(({obj},i)=>{
 obj.scale.setScalar(.68);obj.rotation.set(0,(i%2?PI:0)+.23*sin(i),.127*sin(2*i))
 obj.position.set(-2.73+(i%2?-.21:.21),1.55+Math.floor(i/2)*.182,2.36+(i%2?-.151:.144))
 })
}
function updateHook(dt){
 const moving=x=>keys.has(x)?1:0
 elapsed+=dt
 if(phase=='idle'){
 const vx=moving('KeyD')+moving('ArrowRight')-moving('KeyA')-moving('ArrowLeft'),vz=moving('KeyS')+moving('ArrowDown')-moving('KeyW')-moving('ArrowUp')
 if(vx||vz){
 hover=true;g.tx=clamp(g.tx+vx*dt*3.68,portrait()?.28:.94,portrait()?5.1:7.22);g.tz=clamp(g.tz+vz*dt*4,portrait()?-4.95:-3.18,portrait()?8.39:2.72)
 }
 if(!started&&!hover){g.tx=fish[0].x;g.tz=fish[0].z}
 focused=nearest(g.tx,g.tz,1.11);g.lock=!!focused
 g.y=.699+sin(worldTime*2.7)*.07
 }
 if(phase=='aim'||phase=='idle'){
 if(held){g.tx=held.x;g.tz=held.z}
 const f=min(1,dt*10.4/max(.45,hypot(g.tx-g.x,g.tz-g.z)))
 g.x=mix(g.x,g.tx,f);g.z=mix(g.z,g.tz,f)
 if(phase=='aim'&&hypot(g.tx-g.x,g.tz-g.z)<.031)change('drop')
 }else if(phase=='drop'){
 g.y=.69-.676*min(1,elapsed/.38)
 if(elapsed>=.38){spray(worldTime,g.x,g.z);splash();change('wait')}
 }else if(phase=='wait'){
 g.y=.04+.05*sin(worldTime*10)
 if(!held)held=nearest(g.x,g.z,1.37)
 if(elapsed>.449&&held)bite()
 else if(elapsed>1.57)miss('附近没有鱼')
 }else if(phase=='bite'){
 g.y=.018+.104*sin(worldTime*19)
 g.pointer=1-abs((elapsed*g.speed)%2-1)
 if(elapsed>=4.5)miss('鱼溜走了')
 }else if(phase=='duel'){
 g.y=.074+.14*sin(22*worldTime)
 g.pointer=clamp(g.pointer+dt*((pulling?.56:-.46)+.129*sin(5*worldTime)),.01,.99)
 if(g.pointer>=.3&&g.pointer<=.7)g.fight+=dt
 if(g.fight>=3)catchFish(false)
 else if(elapsed>10)miss('鱼王挣脱了')
 }else if(phase=='miss'){
 g.y=min(.69,elapsed*1.6)
 if(elapsed>.455)change('idle')
 }else if(phase=='reel'){
 const u=min(1,elapsed/1.21),v=clamp((u-.27)/.73,0,1)
 g.y=.07+min(u/.27,1)*1.91-v*1.28
 let obj=catchItem.obj
 obj.position.set(mix(g.x,-2.73,v),mix(.152+min(1,u/.27)*1.67,1.66,v)+sin(PI*v)*1.96,mix(g.z,2.36,v))
 obj.rotation.set(0,.44+v*PI*2,.47*sin(4*PI*u))
 if(u>=1){
 const mixed=variety()<3
 bag.push(catchItem);catchItem=null;arrange();change('idle')
 if(mixed&&variety()>=3){
 label('三鲜拼盘！整箱再加价 30%',...screen(-2.54,2.615,2.3),'#ffef76')
 sound(840,1770,.26,.052,.13)
 }
 sound(280,79,.153,.1)
 if(success==1&&file.day==1)label('攒齐 3 种鱼，拼盘再加价 30%！',innerWidth*.33,innerHeight*.42)
 }
 }
}

function swim(dt){
 for(let f of fish){
 const {i,obj,shadow}=f,[a,b,d]=lane(i)
 f.age+=dt
 if(held!==f){
 f.x+=dt*f.speed*f.dir*(started?1:.33)
 if(f.x>b||f.x<a){f.dir=f.x>b?-1:1;f.x=clamp(f.x,a,b)}
 f.z=d+.199*sin(worldTime*.887+7*i)
 }else if(phase!='aim'&&phase!='drop'){
 f.x=mix(f.x,g.x+(phase=="duel"?.38*sin(worldTime*8):0),min(1,5*dt));f.z=mix(f.z,g.z,min(1,5*dt))
 }
 f.rot=mix(f.rot,f.dir>0?0:PI,min(1,dt*6.063))
 f.obj.rotation.y=f.rot+.145*sin(worldTime*6.13+i)
 obj.rotation.z=.046*sin(worldTime*4+i)
 obj.position.set(f.x,.087+.026*sin(worldTime*3+i),f.z)
 obj.scale.setScalar(f.scale*min(1,.47+f.age*1.8))
 shadow.position.set(f.x-.056,.019,f.z+.166)
 shadow.rotation.y=obj.rotation.y
 }
}
function knock(){
 if(cool||modal)return
 const wasStealing=!!loot
 if(loot){bag.push(loot);loot=null;arrange()}
 const threat=wasStealing||crabState=='alert'||crabState=='grab'
 g.hitAt=worldTime;cool=7.5-file.up[2]*1.5
 crabState='stun';crabTimer=2.55
 sound(294,49,.254,.214,0,'triangle');sound(1027,336,.176,.057,.083)
 label(wasStealing?'追回渔获！':threat?'赶跑了！':'小钳晕了',...screen(g.crabPos[0],2.22,2.81),'#ffea73')
 hud()
}
function updateCrab(dt){
 cool=max(0,cool-dt)
 g.run=0;g.attack=0;g.stunned=crabState=='stun'
 let x=-4.42
 if(crabState=='rest'){
 x+=.17*sin(worldTime*1.6)
 if(bag.length){
 crabTimer-=dt*(1+.141*bag.length+.035*min(7,file.day-1))
 if(crabTimer<=0){
 crabState='alert';crabTimer=2.14;sound(470,820,.21);sound(470,820,.21,.067,.24)
 }
 }
 }else if(crabState=='alert'){
 g.run=1;g.attack=1;crabTimer-=dt;x=-4.47+.916*(1-crabTimer/2.14)
 if(crabTimer<=0){crabState='grab';crabTimer=.748}
 }else if(crabState=='grab'){
 g.attack=1;x=-3.526;crabTimer-=dt
 if(crabTimer<=0&&bag.length){
 loot=bag.splice(bag.indexOf(bag.reduce((a,b)=>a.value>b.value?a:b)),1)[0];arrange()
 crabState='escape';crabTimer=2.32;sound(710,208,.36)
 }
 }else if(crabState=='escape'){
 g.run=1;g.attack=1;crabTimer-=dt;x=-3.52-2.23*(1-crabTimer/2.32)
 if(crabTimer<=0){
 label('小钳偷走了'+types[loot.k][0],...screen(-4.93,2.25,2.5),'#ff9371')
 scene.remove(loot.obj);loot=null;stolen++;crabState='rest';crabTimer=6.28
 sound(205,62,.417)
 }
 }else{
 crabTimer-=dt;x=-4.99+.036*sin(25*worldTime)
 if(crabTimer<=0){crabState='rest';crabTimer=6.59}
 }
 g.crabPos=[mix(g.crabPos[0],x,min(1,dt*5)),.952+(crabState=='stun'?max(0,sin((2.55-crabTimer)*PI/.51))*.642*max(0,(crabTimer-2.04)/.51):0),2.78]
 if(loot){loot.obj.position.set(g.crabPos[0]+.375,1.79+.069*sin(worldTime*9),3.214);loot.obj.rotation.set(0,.2,.172)}
}
function tick(dt){
 if(modal)return
 worldTime+=dt
 if(started){
 g.evening=clamp((39-seconds)/26,0,1)
 seconds=max(0,seconds-dt)
 if(rush>0)rush=max(0,rush-dt)
 if(!bossSeen&&seconds<=61&&held!==fish[0]){
 bossSeen=true
 const old=fish[0];scene.remove(old.obj,old.shadow);spawn(0,6)
 label('龙须鱼王现身！钓到值 200 金',innerWidth*.5,innerHeight*.28,'#ffdf5b')
 sound(97,681,.617,.166,0,'triangle')
 }
 if(rushStep<2&&seconds<84-49*rushStep){
 rushStep++;rush=12
 for(let f of fish)if(f!=held&&(f.i==2||f.i==4||f.i==5))respawn(f)
 label('金潮来啦！稀有鱼出没 12 秒',innerWidth*.5,innerHeight*.285,'#ffe563')
 splash()
 }
 }
 swim(dt);updateHook(dt);updateCrab(dt);hud()
 if(seconds<=0)finish()
}
function finish(){
 if(catchItem){bag.push(catchItem);catchItem=null}
 if(loot){stolen++;scene.remove(loot.obj);loot=null}
 sell(true)
 const won=money>=quota()
 file.best=max(file.best,money)
 const day=file.day
 if(won)file.day++
 save();modal='finish'
 ambience();$('cover').hidden=false;$('close').hidden=true
 $('content').innerHTML=`<h2>${icon(won?'sun':'crab')} 第 ${day} 天 · ${won?'满载而归':'明天再战'}</h2><p>卖鱼收入　${money} / ${min(750,180+(day-1)*55)} 金币</p><div class="grid">${[['钓到',success],['完美起钩',perfects],['被偷走',stolen]].map(([s,v])=>'<div class="entry">'+v+' 条<small>'+s+'</small></div>').join('')}</div><p>最高连钓 ${bestCombo} 次　·　单日纪录 ${file.best} 金</p><p>${won?'下一天的目标是 '+quota()+' 金币':'金币和升级已保留，再试一次吧'}</p><button class="action" id="next">${won?'迎接第 '+file.day+' 天':'再试一次'}</button>`
 $('next').onclick=()=>{modal='';ambience();$('cover').hidden=true;keys.clear();reset()}
}
function close(){
 if(modal=='finish')return
 modal='';ambience();$('cover').hidden=true
}
function open(name){
 if(modal=='finish')return
 modal=name;ambience();keys.clear();pulling=false
 const el=$('content')
 $('cover').hidden=false;$('close').hidden=false
 if(name=='shop'){
 const price=i=>items[i][3]*(file.up[i]+1)
 el.innerHTML=`<h2>${icon('shop')} 渔具铺</h2><p>可用金币　${icon('coin')} ${file.coins}</p>`+
 items.map(([ic,title,desc],i)=>`<div class="row">${icon(ic)}<div>${title}　${file.up[i]} / 3<small>${desc}</small></div><button data-buy="${i}" class="action" ${file.coins<price(i)||file.up[i]>=3?'disabled':''}>${file.up[i]>=3?'已满级':icon('coin')+price(i)}</button></div>`).join('')+'<p>升级永久生效，花费不影响今日目标。</p>'
 el.querySelectorAll('[data-buy]').forEach(btn=>btn.onclick=()=>{
 let i=Number(btn.dataset.buy)
 if(file.coins>=price(i)&&file.up[i]<3){
 file.coins-=price(i);file.up[i]++;sound(430,1470,.31);save();hud();open(name)
 }
 })
 }else if(name=='book'){
 el.innerHTML=`<h2>${icon('book')} 渔获图鉴　${file.book.filter(Boolean).length} / 7</h2><div class="grid">`+types.map(([n,v],i)=>`<div class="entry ${file.book[i]?'':'unknown'}">${fishPic(i)}${n}<small>${v} 金 / 条<br>${file.book[i]?'钓获 '+file.book[i]+' 条':'尚未钓到'}</small></div>`).join('')+'</div><p>金潮期间稀有鱼更常出现。<br>后半场龙须鱼王现身，按住收线、松开放线，<br>指针累计停在绿区 3 秒即可钓获。</p>'
 }else{
 el.innerHTML=`<h2>${icon('sun')} 第 ${file.day} 天 · ${started?'已暂停':'出海指南'}</h2><p>两分钟内卖出 ${quota()} 金币的鱼即可过关。</p>`+
 [['hook','操作木吊机','点击鱼直接下钩，或用方向键、WASD 瞄准后按空格。'],['flag','看准时机起钩','指针进入绿区时再点一次或按空格。命中金区多赚 60%，连续钓中还有加成。'],['basket','攒鱼卖个好价钱','按 E 整箱出售。多一条加价 10%，集齐三种鱼再加 30%。收工时自动卖掉余鱼。'],['crab','守住鱼箱','小钳头顶冒出叹号时按 F 或点它。被夹走的鱼在它逃跑前还能追回。']].map(([k,title,desc])=>'<div class="row">'+icon(k)+'<div>'+title+'<small>'+desc+'</small></div></div>').join('')
 }
 el.insertAdjacentHTML('beforeend','<button class="action" id="resume">'+(started?'继续钓鱼':'回到渔屋')+'</button>')
 $('resume').onclick=close
}
$('close').onclick=close
$('cover').onclick=e=>{if(e.target==$('cover'))close()}
$('goal').onclick=$('pause').onclick=()=>open('pause')
$('money').onclick=$('shop').onclick=()=>open('shop')
$('book').onclick=()=>open('book')
const showAudio=()=>$('sound').innerHTML=icon(file.mute?'mute':'sound')
$('sound').onclick=()=>{file.mute=!file.mute;audioInit();ambience();sound(550,1090);save();showAudio()}
$('cast').onclick=cast;$('sell').onclick=()=>sell();$('bonk').onclick=knock
function isCrab(x,y){
 const [cx,cy]=screen(g.crabPos[0],g.crabPos[1]+.52,2.814),w=max(34,abs(screen(g.crabPos[0]+1.065,1.471,2.8)[0]-cx))
 return hypot((cx-x)/w,(cy-y)/(w*.85))<=1.17
}
const canvas=renderer.domElement
canvas.onpointermove=e=>{
 if(modal||e.pointerType=='touch')return
 const x=e.clientX,y=e.clientY
 canvas.style.cursor=isCrab(x,y)||pickFish(x,y)?'pointer':'crosshair'
 if(phase=='idle')aim(x,y)
}
$('cast').onpointerdown=e=>{if(phase=='duel'){pulling=true;e.preventDefault()}}
window.addEventListener('pointerup',()=>pulling=false)
window.addEventListener('pointercancel',()=>pulling=false)
canvas.onpointerdown=e=>{
 if(modal||e.button!=0)return
 const x=e.clientX,y=e.clientY
 if(isCrab(x,y)){knock();return}
 if(phase=='duel'){pulling=true;return}
 if(phase=='bite'||(phase=='idle'&&aim(x,y)))cast()
}
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey)return
 if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
 if(e.repeat)return
 audioInit()
 if(e.code=='Escape'||e.code=='KeyP'){modal?close():open('pause');return}
 if(modal)return
 keys.add(e.code)
 if(e.code=='Space'){if(phase=='duel')pulling=true;else cast()}
 if(e.code=='KeyF')knock()
 if(e.code=='KeyE')sell()
 if(e.code=='KeyB')open('book')
})
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code=='Space')pulling=false})
window.addEventListener('blur',()=>{keys.clear();pulling=false;if(started&&!modal)open('pause')})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started&&!modal)open('pause');ambience()})
let testing=false,last=performance.now()
function frame(now){
 const dt=min(.5,max(0,(now-last)/1000));last=now
 if(!modal&&!testing){let remaining=dt;while(remaining>.05){tick(.05);remaining-=.05}tick(remaining);render(worldTime,g)}
 requestAnimationFrame(frame)
}
let wasTall=portrait()
window.addEventListener('resize',()=>{
 if(wasTall!==portrait()){
 wasTall=portrait()
 const [a,b,d]=lane(held?.i??0)
 g.x=g.tx=(a+b)/2;g.z=g.tz=d
 if(held){held.x=g.x;held.z=d}
 swim(0)
 }
 hud();render(worldTime,g)
})
showAudio();reset();requestAnimationFrame(frame)
if(location.search=='?test')window.testCove={
 read:()=>({phase,elapsed,seconds,crabState,modal,cool,bag:bag.length,loot:!!loot,money,stolen,g,file,fish:fish.map(f=>screen(f.x,.1,f.z)),draws:renderer.info.render.calls}),
 advance:t=>{while(t>0){tick(min(t,.02));t-=.02}render(worldTime,g)},
 stop:()=>{testing=true}
}

