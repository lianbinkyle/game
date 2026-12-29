import * as T from 'three'
import {generate,H,D,M,N,S,unit,at,height,lines,goals,start,noise,rnd,river,PI,sin,cos,abs,atan2,hypot,round,floor,sqrt,clamp,max,min,mix,smooth} from './world.mjs'
import {landscape,lod,populate,objects,anchors,tickWater} from './land.mjs'
import {group,truck,sites,box,rod,mat} from './model.mjs'
import {V,step,setup,reset,rescue} from './drive.mjs'
const $=id=>document.getElementById(id),vec=T.Vector3,deg=180/PI,angle=a=>atan2(sin(a),cos(a)),ease=(rate,dt)=>1-Math.exp(-rate*dt)
let renderer,scene,camera,car,sun,flags,shadow,tex={},clock=0,loaded=false,quality=1
let keys={},paused='',photo=false,drone=false,dr={x:0,z:0,h:38},follow=0,drag=false,camAngle=-.43,camPitch=.296,camDist=8.55,camMode=0,camY=null,idle=0,driven=false,manual=false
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
 scene=new T.Scene();scene.fog=new T.FogExp2(0xf1d4ba,.00292)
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
 c=pow(c,vec3(1.25))*vec3(.77,.96,1.15);
 c=mix(vec3(.94,.72,.55),c,smoothstep(-.025,.23,r.y));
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
 landscape(scene,tex);populate(scene,tex,blob);setup(objects);flags=sites(scene);car=truck(scene)
 shadow=new T.Mesh(new T.PlaneGeometry(4.3,7.46).rotateX(-PI/2),new T.MeshBasicMaterial({map:blob,color:0x180e0a,transparent:true,depthWrite:false,opacity:.97}))
 scene.add(shadow)
 reset(...start,0);restore();follow=V.yaw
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
 let {root,body,wheels,lamp}=car
 root.position.set(V.x,V.y,V.z);root.rotation.y=-V.yaw
 body.rotation.set(V.pitch,0,V.roll,'ZXY')
 wheels.forEach(({pivot,w,i,z},n)=>{
  pivot.position.y=V.contacts[n]+.515-V.y-(V.soft?.04:0)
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
 camera.lookAt(V.x+sin(a)*1.88,V.y+1.29+V.pitch*1.25,V.z-cos(a)*1.88)
}
function simulate(dt){
 let axis=(a,b,c,d)=>Number(!!(keys[a]||keys[c]))-Number(!!(keys[b]||keys[d]))
 let gas=axis('KeyW','KeyS','ArrowUp','ArrowDown'),turn=axis('KeyD','KeyA','ArrowRight','ArrowLeft')
 if(drone){
  dr.x+=turn*dt*19;dr.z-=gas*dt*19
  let d=hypot(dr.x-V.x,dr.z-V.z)
  if(d>112){dr.x=V.x+(dr.x-V.x)*112/d;dr.z=V.z+(dr.z-V.z)*112/d}
 }else{
  if(gas)driven=true
  step(dt,gas,turn,keys.Space)
 }
 if(driven&&!won)timer+=dt
 interact(dt)
}

