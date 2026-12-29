import * as T from 'three'
import {generate,H,D,M,N,S,unit,at,height,lines,goals,start,noise,rnd,river,PI,sin,cos,abs,atan2,hypot,round,floor,sqrt,clamp,max,min,mix,smooth} from './world.mjs'
import {landscape,lod,populate,objects,anchors,tickWater} from './land.mjs'
import {equipment,weatherCar,group,truck,sites,box,rod,mat} from './model.mjs'
import {V,step,setup,reset,rescue} from './drive.mjs'
const $=id=>document.getElementById(id),vec=T.Vector3,deg=180/PI,angle=a=>atan2(sin(a),cos(a)),ease=(rate,dt)=>1-Math.exp(-rate*dt)
let coating,renderer,scene,camera,car,sun,flags,shadow,tex={},clock=0,loaded=false,quality=1
let keys={},paused='',photo=false,drone=false,dr={x:0,z:0,h:38},follow=0,drag=false,camAngle=-.32,camPitch=.203,camDist=9.6,camMode=0,camY=null,idle=0,driven=false,manual=false
let completed=[],target=0,pin=null,timer=0,progress=0,actionId=-1,won=false,muted=false,survey=false,log=[],saved=0
let topo,toastTime=0,info='',frame=0,shake=0,blob
let gps=()=>pin||goals[target]||start,dist=(g,o=V)=>hypot(g[0]-o.x,g[1]-o.z)
function say(t,d=3){$('toast').textContent=t;$('toast').hidden=false;toastTime=d}
function resize(){
 if(!renderer)return
 renderer.setPixelRatio(min(devicePixelRatio,quality==2?1.6:quality?1:.76))
 renderer.setSize(innerWidth,innerHeight,false)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
function radial(){
 let c=document.createElement('canvas');c.width=c.height=128
 let p=c.getContext('2d'),g=p.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#ffffffff');g.addColorStop(.36,'#ffffffb3');g.addColorStop(.76,'#ffffff33');g.addColorStop(1,'#ffffff00')
 p.fillStyle=g;p.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
async function init(){
 renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 scene=new T.Scene();scene.fog=new T.FogExp2(0xe8cdb6,.00238)
 camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.1,1300)
 resize();window.onresize=resize
 let loader=new T.TextureLoader()
 let [sky,rock,sand,stones]=await Promise.all(FILES.map(s=>loader.loadAsync(s)))
 tex={sky,rock,sand,stones}
 for(let t of [rock,sand,stones]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4}
 sky.colorSpace=T.SRGBColorSpace
 let env=document.createElement('canvas');env.width=512;env.height=256
 env.getContext('2d').drawImage(sky.image,0,0,512,256)
 let reflection=new T.CanvasTexture(env);reflection.colorSpace=T.SRGBColorSpace;reflection.mapping=T.EquirectangularReflectionMapping
 scene.environment=reflection
 let dome=new T.Mesh(new T.SphereGeometry(928,64,36),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{pano:{value:sky}},vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D pano;varying vec3 dir;
 void main(){vec3 r=normalize(dir);vec2 uv=vec2(atan(r.z,r.x)*.159155+.5,.51+asin(r.y)*.31831);
 vec3 c=texture2D(pano,uv).rgb;
 c=pow(c,vec3(1.25))*vec3(.94,1.38,1.76);
 c=mix(vec3(1.,.77,.625),c,smoothstep(-.08,.215,r.y));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`}))
 scene.add(dome)
 scene.add(new T.HemisphereLight(0xc5e1ff,0xffc498,1.63))
 sun=new T.DirectionalLight(0xffe2b9,2.68);scene.add(sun,sun.target);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:.2,far:144})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.026;sun.shadow.bias=-.00024;sun.shadow.radius=2
 generate();blob=radial()
 $('status').textContent='布设测站 · 装载野外装备'
 await new Promise(r=>setTimeout(r,30))
 landscape(scene,tex);populate(scene,tex,blob);setup(objects);flags=sites(scene);car=truck(scene);coating=weatherCar(car,tex);equipment(scene)
 shadow=new T.Mesh(new T.PlaneGeometry(4.3,7.46).rotateX(-PI/2),new T.MeshBasicMaterial({map:blob,color:0x180e0a,transparent:true,depthWrite:false,opacity:.97}))
 scene.add(shadow)
 reset(...start,0);restore();renderer.shadowMap.enabled=quality!==0;follow=V.yaw
 createFx();createMap();controls();mission();resize()
 loaded=true;let last=performance.now(),accum=0
 function loop(now){
  let dt=clamp((now-last)*.001,.001,.11);last=now
  if(!paused){
   clock+=dt
   accum+=dt
   while(accum>=1/90){simulate(1/90);accum-=1/90}
   animate(dt);view(dt);tickWater(clock)
   dome.position.copy(camera.position)
   let pos=drone?dr:V
   sun.target.position.set(pos.x,height(pos.x,pos.z),pos.z)
   sun.position.copy(sun.target.position).add(new vec(-47,47,24))
   if(frame%7===0||drone)lod(pos.x,pos.z,quality>0)
   hud(dt);effects(dt)
   renderer.render(scene,camera)
   frame++
   if(frame===1){
    $('loading').hidden=true;window.ready=true
    window.probe=()=>[renderer.info.render,renderer.getContext().getParameter(7937),V.x,V.z,V.v,frame]
   }
  }
  requestAnimationFrame(loop)
 }
 requestAnimationFrame(loop)
}
function animate(dt){
 coating.value=V.dirt
 let {root,body,wheels,lamp}=car
 root.position.set(V.x,V.y,V.z);root.rotation.y=-V.yaw
 body.rotation.set(V.pitch,0,V.roll,'ZXY')
 wheels.forEach(({pivot,w,i,z},n)=>{
  pivot.position.y=V.contacts[n]+.515-V.y-V.sink*.093-(V.soft?.04:0)
  pivot.rotation.y=z<0?-V.steer:0
  pivot.rotation.z=V.roll*.68
  w.rotation.x=V.spin
 })
 lamp.emissiveIntensity=keys.Space||V.v*V.gas<0?2.5:.36
 shadow.position.set(V.x,height(V.x,V.z)+.122,V.z);shadow.rotation.set(V.pitch,-V.yaw,V.roll,'YZX')
 flags.forEach((f,i)=>{f.rotation.y=.32*sin(clock*3+i);f.position.y=completed.includes(i)?3.34:4.77})
}
function view(dt){
 if(drone){
  camera.position.set(dr.x,height(dr.x,dr.z)+dr.h,dr.z+.01);camera.lookAt(dr.x,height(dr.x,dr.z),dr.z)
  return
 }
 if(!drag)idle+=dt
 if(driven&&idle>1.45&&abs(V.v)>.4&&!manual)camAngle*=Math.exp(-dt*2.71)
 follow+=angle(V.yaw-follow)*ease(5.2,dt)
 let a=follow+camAngle
 if(camMode===1){
  let pos=new vec(-.414,2.42,-.85).applyQuaternion(car.body.quaternion).applyQuaternion(car.root.quaternion).add(car.root.position)
  camera.position.copy(pos);a=V.yaw+camAngle
  camera.lookAt(pos.x+sin(a),pos.y+Math.tan(V.pitch-.186),pos.z-cos(a))
  return
 }
 let length=camDist*(camMode===2?1.63:1),pitch=clamp(camPitch+V.pitch*-.56+(camMode===2?.19:0),.05,1.33)
 let x=V.x-sin(a)*length*cos(pitch),z=V.z+cos(a)*length*cos(pitch)
 let y=V.y+1.44+sin(pitch)*length
 for(let i=.25;i<=1;i+=.125)y=max(y,V.y+1.5+(height(mix(V.x,x,i),mix(V.z,z,i))+.72-V.y-1.5)/i)
 camY=camY===null?y:mix(camY,y,ease(9,dt))
 camera.position.set(x,max(camY,height(x,z)+.57)+V.damage*.029*sin(clock*90),z)
 camera.lookAt(V.x+sin(a)*1.88,V.y+1.84+V.pitch*1.25,V.z-cos(a)*1.88)
 camera.rotateZ(-V.roll*.095)
}
function simulate(dt){
 let axis=(a,b,c,d)=>Number(!!(keys[a]||keys[c]))-Number(!!(keys[b]||keys[d]))
 let gas=axis('KeyW','KeyS','ArrowUp','ArrowDown'),turn=axis('KeyD','KeyA','ArrowRight','ArrowLeft')
 if(drone){
  dr.x+=turn*dt*19;dr.z-=gas*dt*19
  let d=hypot(dr.x-V.x,dr.z-V.z)
  if(d>112){dr.x=V.x+(dr.x-V.x)*112/d;dr.z=V.z+(dr.z-V.z)*112/d}
 }else{
  if(gas||V.anchor)driven=true
  step(dt,gas,turn,keys.Space)
 }
 if(driven&&!won&&!V.stuck)timer+=dt
 interact(dt)
}

function createMap(){
 topo=document.createElement('canvas');topo.width=topo.height=N
 let c=topo.getContext('2d'),buf=c.createImageData(N,N),data=buf.data
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  let k=j*S+i,h=H[k],l=(j*N+i)*4,shadow=clamp(.89+(H[k+1]-h)*.42+(H[k+S]-h)*.18,.41,1.35)
  if(floor(h/5)!=floor(H[k+1]/5)||floor(h/5)!=floor(H[k+S]/5))shadow*=.71
  let u=smooth(0,58,h),v=M[k]
  let rgb=h<0?[48,129,143]:[124+u*103-v*27,129+u*39,94+u*32]
  for(let a=0;a<3;a++)data[l+a]=shadow*rgb[a]
  data[l+3]=255
 }
 c.putImageData(buf,0,0);c.translate(N/2,N/2);c.scale(1/unit,1/unit)
 for(let o of objects)if(o.r>7){
  c.beginPath();c.ellipse(o.x,o.z,o.r,o.r*o.stretch,0,0,PI*2);c.fillStyle='#654530cb';c.fill()
  c.strokeStyle='#e8bc7c';c.lineWidth=.94;c.stroke()
 }
 for(let line of lines){
  c.beginPath();for(let p of line)c.lineTo(p.x,p.z)
  c.lineWidth=3;c.strokeStyle='#36291f9a';c.stroke()
  c.lineWidth=1.5;c.strokeStyle='#ffe2a4';c.stroke()
 }
}
function mapDraw(large){
 let canvas=large?$('map'):$('mini'),c=canvas.getContext('2d'),w=canvas.width,mid=w/2,f=large?w/602:1.92
 let center=large?{x:0,z:0}:drone?dr:V
 c.save();c.fillStyle='#273732';c.fillRect(0,0,w,w)
 c.translate(mid-center.x*f,mid-center.z*f)
 c.drawImage(topo,-324*f,-324*f,648*f,648*f)
 c.lineWidth=1;c.strokeStyle='#f4ecd132'
 for(let i=-300;i<=300;i+=50){
  c.beginPath();c.moveTo(i*f,-300*f);c.lineTo(i*f,300*f);c.moveTo(-300*f,i*f);c.lineTo(300*f,i*f);c.stroke()
 }
 c.lineJoin='round'
 if(log.length>1){
  c.beginPath();for(let p of log)c.lineTo(p[0]*f,p[1]*f)
  c.strokeStyle='#f8faf9a9';c.lineWidth=large?2:3;c.stroke()
 }
 let g=gps()
 c.beginPath();c.moveTo(V.x*f,V.z*f);c.lineTo(g[0]*f,g[1]*f);c.setLineDash([9,8]);c.lineWidth=3;c.strokeStyle='#ffca53';c.stroke();c.setLineDash([])
 function mark(x,z,color,label,selected){
  x*=f;z*=f
  c.save();c.translate(x,z);c.rotate(PI/4)
  c.fillStyle=color;c.strokeStyle='#19232a';c.lineWidth=3;c.fillRect(-12,-12,24,24);c.strokeRect(-12,-12,24,24)
  if(selected){c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(-16,-16,32,32)}
  c.restore();c.font='bold 19px Arial';c.textAlign='center';c.fillStyle='#132222';c.fillText(label,x,z+6)
 }
 goals.forEach(([x,z],i)=>mark(x,z,completed.includes(i)?'#d6dee0':i<5?'#ffb532':'#71edc0',completed.includes(i)?'✓':i+1,target===i&&!pin))
 if(pin)mark(...pin,'#fff','+',true)
 mark(...start,'#f4e1ba','⌂',false)
 if(large){
  c.font='bold 18px Microsoft YaHei';c.textAlign='center'
  for(let [t,x,z] of [['白 石 河',-15,66],['风 蚀 台 地',-201,229],['东 部 盆 地',194,202],['北 部 山 脊',-37,-269],['浅滩',-116,53],['浅滩',162,61]]){
   c.strokeStyle='#14242698';c.strokeText(t,x*f,z*f);c.fillStyle='white';c.fillText(t,x*f,z*f)
  }
 }
 c.translate(V.x*f,V.z*f);c.rotate(V.yaw)
 c.fillStyle='#fff';c.strokeStyle='#162425';c.lineWidth=4;c.beginPath();c.moveTo(0,-22);c.lineTo(-15,16);c.lineTo(0,9);c.lineTo(15,16);c.closePath();c.stroke();c.fill();c.restore()
 c.fillStyle='#192326bb';c.beginPath();c.arc(mid,23,21,0,PI*2);c.fill();c.fillStyle='white';c.font='bold 23px Arial';c.textAlign='center';c.fillText('N',mid,31)
 if(large){c.fillStyle='#182422b3';c.fillRect(16,w-54,125,35);c.fillStyle='white';c.fillRect(29,w-30,f*50,3);c.font='bold 18px Arial';c.fillText('50 m',76,w-34)}
}
function compass(){
 let c=$('dial').getContext('2d'),a=drone?0:follow+camAngle
 c.clearRect(0,0,708,94);c.textAlign='center';c.shadowColor='#1825369e';c.shadowBlur=5
 let directions=['N','NE','E','SE','S','SW','W','NW']
 for(let i=-11;i<=11;i++){
  let n=round(a*deg/5)+i,x=354+(n*5-a*deg)*6
  c.globalAlpha=clamp(1.4-abs(x-354)/247);c.fillStyle='white';c.fillRect(x,53,2,n%3?9:17)
  if(n%3===0){c.font=n%9?'bold 19px Consolas':'bold 27px Arial';c.fillText(n%9?(n*5%360+360)%360:directions[(n/9%8+8)%8],x,42)}
 }
 c.globalAlpha=1;c.fillStyle='#ffb52c';c.beginPath();c.moveTo(354,67);c.lineTo(345,84);c.lineTo(363,84);c.fill()
 let [x,z]=gps(),b=angle(atan2(x-V.x,V.z-z)-a)*deg
 c.save();c.translate(354+clamp(b*6,-342,342),57);c.rotate(PI/4);c.fillRect(-8,-8,16,16);c.restore()
}
const total=()=>completed.filter(i=>i<5).length
function mission(){
 let g=goals[target],done=total()
 $('chapter').textContent=pin?'自定义航点  /  GPS':target<0?'探索完成   '+completed.length+' / 8':(target<5?'科考进度  '+done+' / 5':'支线调查  '+(completed.length-done)+' / 3')+'    •    0'+(target+1)
 $('objective').textContent=pin?'前往标记点':g?g[2]:'自由探索'
 $('summary').textContent=pin?'到达后恢复任务导航。按 M 调整航点。':g?g[4]:'全部样本已收录。返回营地补给或继续自由驾驶。'
}
function hud(dt){
 if((toastTime-=dt)<=0)$('toast').hidden=true
 if(photo&&!V.stuck)return
 if(photo){photo=false;$('hud').hidden=$('shade').hidden=false}
 let g=gps(),d=dist(g),pos=new vec(g[0],height(...g)+2.1,g[1])
 camera.updateMatrixWorld()
 pos.project(camera)
 let el=$('pin'),behind=pos.z>1,off=abs(pos.x)>.87||behind
 let x=clamp((1+pos.x)*50,8,92),y=clamp((1-pos.y)*50,32,74)
 if(behind)x=pos.x>0?8:92
 el.hidden=d<9||drone
 el.style.left=x+'%';el.style.top=(off?52:y)+'%'
 el.firstChild.innerHTML=(off&&x<50?'◀ ':'')+(pin?'航点':g[2]||'营地')+'<b>'+round(d)+' m</b>'+(off&&x>=50?' ▶':'')
 el.lastChild.style.height=off?'0px':'44px'
 compass()
 if(frame%3===0)mapDraw(false)
 if(frame%2===0){
  $('spd').textContent=String(round(abs(V.v)*3.6)).padStart(2,'0')
  $('ratio').textContent=keys.Space?'P':V.v<-.1?'R':V.low?'L':'D'
  $('slope').innerHTML='纵坡　'+round(V.pitch*deg)+'°<br>侧倾　'+round(V.roll*deg)+'°'
  $('place').innerHTML='<b>'+(V.water>.04?'涉水 '+V.water.toFixed(2)+' m':V.wet>.44?'湿泥':V.road<2?'沙砾车辙':V.y>24?'裸岩':'松散沙地')+'</b><br>海拔 '+round(1060+V.y)+' m'
  for(let [k,v] of [['fuel',V.fuel],['hp',V.health]]){
   $(k).style.width=clamp(v,0,100)+'%';$(k+'v').textContent=Math.ceil(max(0,v))+'%'
  }
  for(let k of ['awd','low','lock','soft'])$(k).classList.toggle('on',V[k])
  $('soft').textContent=V.soft?'1.2 BAR':'2.4 BAR';$('awd').textContent=V.awd?'4×4':'4×2'
 }
 $('event').hidden=!info;$('action').innerHTML=info;$('progress').style.width=progress*100+'%'
 let warning=V.stuck?V.stuck+'　按 R 救援':V.deep?'深水！ '+(3.6-V.deep).toFixed(1)+' s 后熄火，请倒车':V.tilt?'临界倾角，请退回':V.damage>.54?'碰撞受损':V.anchor?'绞盘牵引中 · F 解挂':max(abs(V.x),abs(V.z))>290?'勘测边界，请调头':V.sink>.38?'轮胎下陷 · L 低速挡 · T 降胎压':V.slip>.55&&V.gas&&!V.soft?'车轮打滑 · T 降胎压 · F 绞盘':V.fuel<14?'燃油不足 · 返回营地补给':''
 $('warning').hidden=!warning;$('warning').textContent=warning
 $('dronebar').hidden=$('reticle').hidden=!drone
 if(drone){let h=height(dr.x,dr.z);$('dronebar').textContent='航测  ●  高度 '+round(dr.h)+' m　距离 '+round(hypot(V.x-dr.x,V.z-dr.z))+' / 112 m　'+(h<0?'水深 '+(-h).toFixed(2)+' m'+(h< -1?' · 危险':' · 可涉水'):'地面 '+round(h+1060)+' m')}
 let guide=drone?[['WASD','移动'],['滚轮','高度'],['E','标记'],['Q','收回']]:!driven?[['WASD','驾驶'],['空格','刹车'],['C','视角'],['Esc','手册']]:[['L','低速'],['T','胎压'],['F','绞盘'],['R','救援']]
 let html=guide.map(([k,s])=>'<span><kbd>'+k+'</kbd>'+s+'</span>').join('')
 if($('guide').innerHTML!==html)$('guide').innerHTML=html
}
const saveKey='red-basin-field-v1'
function save(){
 if(!loaded)return
 let {x,z,yaw,low,awd,lock,soft,dist,health,fuel,dirt,history,recoveries}=V
 if(V.stuck||V.deep||V.tilt)return
 try{localStorage.setItem(saveKey,JSON.stringify({v:{x,z,yaw,low,awd,lock,soft,dist,health,fuel,dirt,history,recoveries},target,completed,pin,won,timer,muted,quality,log:log.slice(-1100)}))}catch{}
}
function restore(){
 try{
  let data=JSON.parse(localStorage.getItem(saveKey))
  if(!data?.v)return
  ;({target,completed,pin,won,timer,muted,quality,log}=data)
  Object.assign(V,data.v);reset(V.x,V.z,V.yaw)
  say('已恢复野外记录 · Esc 打开勘探手册')
 }catch{}
}
function droneMode(v){
 drone=v;keys={};V.anchor=null;dr.x=V.x;dr.z=V.z;camY=null
 if(v){V.v=V.side=0;say('无人机已起飞 · W A S D 移动，E 放置航点')}
}
function interact(dt){
 if(V.stuck){info='';return}
 if((saved+=dt)>5){save();saved=0}
 if(!log.length||dist(log.at(-1))>3)log.push([round(V.x),round(V.z)])
 if(pin&&dist(pin)<5&&!drone){pin=null;mission();say('已抵达航点，恢复任务导航')}
 let i=goals.findIndex((g,j)=>!completed.includes(j)&&dist(g)<9)
 if(i!==actionId){progress=0;actionId=i}
 info=''
 if(i<0){
  if(dist(start)<7&&driven&&!drone&&(V.fuel<99||V.health<99)){
   info='<kbd>E</kbd>营地补给 · 加油维修'
   if(keys.KeyE){V.dirt=0;V.health=V.fuel=100;say('燃油与车况已补满');save()}
  }
  progress=0;return
 }
 let g=goals[i],ready=abs(V.v)<.64&&!drone
 if(i===2){
  if(!drone){info=ready?'<kbd>Q</kbd>升空扫描断层':'刹车停稳，准备航测';return}
  ready=dist(g,dr)<14&&dr.h>=45
  if(!ready){info=dist(g,dr)>=14?'回到测站上空 · 参考左下地图':'向下滚动滚轮，升至 45 m 以上';return}
 }else if(drone)return
 if(!ready){info='刹车停稳 · '+g[3];return}
 let key=i===3?'F':'E'
 info='<kbd>'+key+'</kbd>按住'+(i===3?'绞盘':'')+g[3]
 progress=clamp(progress+dt*(keys['Key'+key]?(i===2?.41:.62):-1.3))
 if(progress<1)return
 if(drone)droneMode(false)
 progress=0;info='';completed.push(i);pin=null;V.anchor=null
 V.fuel=min(100,V.fuel+10);V.health=min(100,V.health+6)
 target=goals.findIndex((_,q)=>!completed.includes(q))
 mission();say('✓ '+g[2]+'　'+g[5],6)
 if(total()===5&&!won){won=true;panel('win')}
 save()
}
function winch(){
 if(V.anchor){V.anchor=null;say('牵引缆已收回');return}
 let a=V.yaw+camAngle,fx=sin(a),fz=-cos(a),best=9,chosen
 for(let p of anchors){
  let x=p.x-V.x,z=p.z-V.z,d=hypot(x,z),c=(x*fx+z*fz)/d
  if(d<6||d>27||c<.88)continue
  let score=(1-c)*11+abs(16-d)*.036
  if(score<best){best=score;chosen=p}
 }
 if(chosen)V.anchor=chosen
 else{
  let x=V.x+fx*15,z=V.z+fz*15
  V.anchor={x,z,y:height(x,z)+.5};say('已在视线前方部署地锚')
 }
}
function closePanel(){
 $('layer').hidden=true;$('layer').innerHTML='';paused='';keys={};save()
}
function panel(type){
 if(photo){photo=false;$('hud').hidden=$('shade').hidden=false}
 paused=type;if(engine)engine.master.gain.setTargetAtTime(0,engine.ac.currentTime,.07);keys={};drag=false;let layer=$('layer')
 layer.hidden=false
 let close='<button class="close" id="back">×</button>',html=''
 if(type==='map'){
  html='<div id="atlas" class="panel"><canvas id="map" width="960" height="960"></canvas><div id="side">'+close+'<div class="tag">FIELD MAP　/　01</div><h2>赤岩盆地</h2><p>点击地图放置航点，点击测站追踪任务。虚线指向目标，浅色实线为车辙。</p>'
  goals.forEach((g,i)=>{
   html+='<button data-goal="'+i+'" class="'+(target===i&&!pin?'primary':i>4?'mint':'')+'"><span>'+(completed.includes(i)?'✓':round(dist(g))+' m')+'</span>0'+(i+1)+'　'+g[2]+'</button>'
  })
  html+='<p>橙色为主线，绿色为支线。等高距 5 m，褐色区域为陡峭岩壁。</p><button id="clear">清除航点</button><button id="camp">导航至营地</button></div></div>'
 }else if(type==='win'){
  html='<div class="panel">'+close+'<div class="tag">SURVEY COMPLETE　/　05</div><h2>科考完成 · 全域信号接通</h2><p>五座测站的记录已归档。'+(completed.length<8?'山谷里还有 '+(8-completed.length)+' 处独立调查点，打开地图可继续追踪。':'你还找齐了所有支线样本。')+'</p><div class="grid">'+[['里程',(V.dist/1000).toFixed(2)+' km'],['野外时间',formatTime()],['救援次数',V.recoveries],['样本',completed.length+' / 8']].map(([l,v])=>'<div class="row">'+l+'<b>'+v+'</b></div>').join('')+'</div><button class="primary" id="go">继续自由探索</button></div>'
 }else{
  html='<div class="panel">'+close+'<div class="tag">RED BASIN　 /　FIELD GUIDE</div><h2>勘探手册</h2><p>完成五处主线调查，顺序自选。浅水区有红白标杆。遇到松软的上坡先降胎压，再挂低速挡。差速锁能改善交叉轴路况下的牵引力，但会加大转弯半径。</p><div class="grid">'
  for(let [k,t] of [['W S','前进 / 刹车后倒车'],['A D','左右转向'],['Space','手刹'],['E','长按调查 / 营地补给'],['L','低速挡 / 自动挡'],['T','胎压 1.2 / 2.4 bar'],['Z','后驱 / 四驱'],['X','差速锁'],['F','朝镜头前方牵引 / 解挂'],['R','救援至上个安全点'],['Q','无人机 · E 放置航点'],['M','地图与任务追踪'],['拖动 / 滚轮','环视 / 缩放'],['C / H','视角 / 隐藏界面']])html+='<div class="row"><kbd>'+k+'</kbd>'+t+'</div>'
  html+='</div><p>调查 '+completed.length+' / 8　　行程 '+round(V.dist)+' m　　用时 '+formatTime()+'　　救援 '+V.recoveries+' 次　　·　　本地自动保存</p><button id="go" class="primary">继续驾驶</button> <button id="audio">音效 '+(muted?'关':'开')+'</button> <button id="quality">画质 '+['流畅','标准','精细'][quality]+'</button> <button id="home">返回营地补给</button> <button id="new">重新探险</button></div>'
 }
 layer.innerHTML=html;$('back').onclick=closePanel
 if($('go'))$('go').onclick=closePanel
 if(type==='map'){
  mapDraw(true)
  $('map').onclick=e=>{
   let r=e.target.getBoundingClientRect(),x=round((e.clientX-r.left)/r.width*602-301),z=round((e.clientY-r.top)/r.height*602-301)
   let i=goals.findIndex(g=>hypot(x-g[0],z-g[1])<12&&!completed.includes(goals.indexOf(g)))
   if(i>=0){target=i;pin=null}else pin=[clamp(x,-293,293),clamp(z,-293,293)]
   mission();closePanel()
  }
  layer.querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>{
   let n=Number(b.dataset.goal)
   if(completed.includes(n))pin=goals[n].slice(0,2)
   else{pin=null;target=n}
   closePanel();mission()
  })
  $('clear').onclick=()=>{pin=null;closePanel();mission()}
  $('camp').onclick=()=>{pin=start;closePanel();mission()}
 }else if(type==='pause'){
  $('audio').onclick=()=>{muted=!muted;panel('pause')}
  $('quality').onclick=()=>{quality=(quality+1)%3;resize();renderer.shadowMap.enabled=quality!==0;panel('pause')}
  $('home').onclick=()=>{recover(true);closePanel()}
  $('new').onclick=()=>{
   $('new').textContent='确认清空进度'
   $('new').onclick=()=>{
    try{localStorage.removeItem(saveKey)}catch{}
    loaded=false;location.reload()
   }
  }
 }
}
function formatTime(){return floor(timer/60)+' 分 '+floor(timer%60)+' 秒'}
function recover(home=false){
 droneMode(false);rescue(home);camAngle=0;follow=V.yaw;camY=null;clearTracks()
 say(home?'已返回营地，完成补给':'车辆已恢复到安全位置');save()
}
function key(k){
 if(k==='Escape'||k==='KeyM'){
  if(paused)closePanel()
  else if(drone&&k==='Escape')droneMode(false)
  else panel(k==='KeyM'?'map':'pause')
  return
 }
 if(paused)return
 if(k==='KeyH'){photo=!photo;$('hud').hidden=$('shade').hidden=photo}
 if(k==='KeyR'){recover();return}
 if(V.stuck)return
 if(k==='KeyQ'){droneMode(!drone);return}
 if(drone){
  if(k==='KeyE'&&actionId!==2){pin=[round(dr.x),round(dr.z)];say('已标记地面航点');mission()}
  return
 }
 if(k==='KeyC'){
  camMode=(camMode+1)%3;camAngle=0;camY=null;manual=false
  say(['追尾视角','车顶视角','高位视角'][camMode],1.5)
 }
 if(k==='KeyF'&&!(dist(goals[3])<9&&!completed.includes(3)))winch()
 for(let [a,b,on,off] of [['KeyL','low','低速挡 · 大扭矩','自动挡'],['KeyZ','awd','四轮驱动','后轮驱动'],['KeyX','lock','差速锁已锁止','差速锁已释放'],['KeyT','soft','低胎压 1.2 bar · 沙地增抓','标准胎压 2.4 bar']]){
  if(k!==a)continue
  V[b]=!V[b];say(V[b]?on:off,1.9)
 }
}
function controls(){
 window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(!e.repeat){soundStart();key(e.code)}
  keys[e.code]=true
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
 }
 window.onkeyup=e=>keys[e.code]=false
 window.onblur=()=>{keys={};drag=false;save();if(driven&&!paused)panel('pause')}
 window.onpagehide=save
 document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{soundStart();b.blur();key(b.dataset.key)})
 let w=$('world')
 w.onpointerdown=e=>{soundStart();drag=true;w.setPointerCapture(e.pointerId);idle=0}
 w.onpointermove=e=>{
  if(!drag||drone)return
  camAngle=angle(camAngle-e.movementX*.005);camPitch=clamp(camPitch+e.movementY*.004,.05,1.19);idle=0
 }
 w.onpointerup=w.onpointercancel=()=>drag=false
 w.onwheel=e=>{
  if(drone)dr.h=clamp(dr.h+Math.sign(e.deltaY)*5,14,98)
  else camDist=clamp(camDist+Math.sign(e.deltaY)*.67,5.2,15)
 }
}
let cable,stake,trail,puffs=[],nextPuff=0,puffClock=0,lastTracks=[],segment=0,engine
function createFx(){
 let g=new T.BufferGeometry().setFromPoints([new vec(),new vec()])
 cable=new T.Line(g,new T.LineBasicMaterial({color:0x28231b}));cable.frustumCulled=false;scene.add(cable)
 stake=rod(scene,0xff6c0b,[0,-.54,0],[0,.14,0],.084)
 let geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(360*18),3).setUsage(T.DynamicDrawUsage))
 let tread=document.createElement('canvas');tread.width=tread.height=64
 let ctx=tread.getContext('2d')
 ctx.fillStyle='#ffffff69';ctx.fillRect(0,0,64,64);ctx.fillStyle='#fff'
 for(let j=-1;j<4;j++)for(let i=0;i<2;i++){
  ctx.save();ctx.translate(i*33,j*21.333);ctx.rotate(i?.24:-.24);ctx.fillRect(0,0,29,10);ctx.restore()
 }
 let trackMap=new T.CanvasTexture(tread);trackMap.anisotropy=4
 let uv=[]
 for(let j=0;j<360;j++)uv.push(0,0,1,0,1,1,0,0,1,1,0,1)
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 trail=new T.Mesh(geometry,new T.MeshBasicMaterial({map:trackMap,color:0x402415,transparent:true,opacity:.52,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}))
 trail.frustumCulled=false;scene.add(trail)
 for(let j=0;j<68;j++){
  let o=new T.Sprite(new T.SpriteMaterial({map:blob,transparent:true,depthWrite:false}))
  puffs.push({o,t:0});o.visible=false;scene.add(o)
 }
}
function clearTracks(){lastTracks=[];trail.geometry.attributes.position.array.fill(0);trail.geometry.attributes.position.needsUpdate=true}
function effects(dt){
 cable.visible=stake.visible=!!V.anchor
 if(V.anchor){
  let p=cable.geometry.attributes.position
  p.setXYZ(0,V.x+sin(V.yaw)*2.36,V.y+.82,V.z-cos(V.yaw)*2.36)
  let {x,y,z}=V.anchor;p.setXYZ(1,x,y,z);p.needsUpdate=true;stake.position.set(x,y,z)
 }
 if(!lastTracks.length||hypot(V.x-lastTracks[0],V.z-lastTracks[1])>.26){
  let next=[V.x,V.z],p=trail.geometry.attributes.position
  for(let i of [1,-1])for(let w of [.178,-.178]){
   let x=V.x+(i*.99+w)*cos(V.yaw)-1.37*sin(V.yaw),z=V.z+(i*.99+w)*sin(V.yaw)+1.37*cos(V.yaw)
   next.push([x,height(x,z)+.043,z])
  }
  if(lastTracks.length&&hypot(next[0]-lastTracks[0],next[1]-lastTracks[1])<3){
   for(let j of [2,4]){
    let a=lastTracks[j],b=lastTracks[j+1],c=next[j],d=next[j+1]
    p.array.set([...a,...b,...d,...a,...d,...c],segment*18);segment=(segment+1)%360
   }
   p.needsUpdate=true
  }
  lastTracks=next
 }
 let speed=abs(V.v),water=V.water>.01
 puffClock+=dt*min(54,(speed+V.slip*6)*5)
 while(puffClock>1){
  puffClock--
  let p=puffs[nextPuff++%puffs.length],i=nextPuff%2?1:-1,a=V.yaw,q=p.o
  q.visible=true;q.position.set(V.x+cos(a)*i-sin(a)*1.53,max(.08,V.y+.15),V.z+sin(a)*i+cos(a)*1.53)
  p.t=1;p.life=water?.57:.92+rnd()*.9;p.vx=cos(a)*i*rnd()-sin(a)*V.v*.15;p.vz=sin(a)*i*rnd()+cos(a)*V.v*.15;p.vy=water?1.72+rnd()*2:.48+rnd()
  p.scale=water?.32+rnd()*.73:1.24+rnd()*2.12;p.opacity=water?.86:V.wet>.52?.24:.5
  q.material.color.set(water?0xd2f7ff:V.wet>.5?0x633c24:0xe7b27d)
 }
 for(let p of puffs)if(p.t>0){
  p.t-=dt/p.life;let o=p.o;o.visible=p.t>0
  o.position.x+=p.vx*dt;o.position.z+=p.vz*dt;o.position.y+=p.vy*dt
  if(p.life<.6)p.vy-=8*dt
  o.scale.setScalar(.19+p.scale*(1-p.t));o.material.opacity=max(0,p.t*p.opacity)
 }
 if(engine){
  let {ac,motor,noise,master,tones}=engine,t=ac.currentTime,rpm=24+speed*(V.low?9:3.68)+abs(V.gas)*9+V.slip*15
  tones.forEach((o,i)=>o.frequency.setTargetAtTime(rpm*[1,2.02,3,.51][i],t,.089))
  motor.gain.setTargetAtTime(drone?.013:.044+abs(V.gas)*.08+speed*.004,t,.09)
  noise.gain.setTargetAtTime(.012+speed*(water?.031:.0072),t,.06)
  master.gain.setTargetAtTime(muted||paused?0:.52,t,.07)
 }
}
function soundStart(){
 if(engine){if(engine.ac.state==='suspended')engine.ac.resume();return}
 try{
  let ac=new AudioContext(),motor=ac.createGain(),master=ac.createGain(),noise=ac.createGain()
  master.gain.value=noise.gain.value=motor.gain.value=0;master.connect(ac.destination)
  let filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=219;motor.connect(filter).connect(master)
  let tones=['sawtooth','triangle','sine','triangle'].map(type=>{let o=ac.createOscillator();o.type=type;o.connect(motor);o.start();return o})
  let b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),a=b.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
  let n=ac.createBufferSource();n.buffer=b;n.loop=true
  let air=ac.createBiquadFilter();air.frequency.value=1180
  n.connect(air).connect(noise).connect(master);n.start()
  engine={ac,motor,noise,master,tones}
 }catch{}
}
init().catch(e=>{console.error(e);$('status').textContent='初始化失败，请在支持 WebGL 2 的浏览器中打开。'+e.message})
