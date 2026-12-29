import {D,M,at,height,start,clamp,sin,cos,abs,hypot,sqrt,PI,min,max,mix,smooth} from './world.mjs'
export const V={dirt:.048,x:start[0],z:start[1],yaw:0,y:0,pitch:0,roll:0,steer:0,v:0,side:0,vy:0,spin:0,low:false,awd:true,soft:false,lock:false,fuel:100,health:100,dist:0,water:0,slip:0,wet:0,road:0,deep:0,tilt:0,stuck:'',sink:0,damage:0,acc:0,gas:0,contacts:[0,0,0,0],anchor:null,history:[],recoveries:0}
export const steerAngle=.57
export function footprint(o=V){
 let {x,z,yaw}=o,f=sin(yaw),g=cos(yaw)
 let get=(i,j)=>height(x+i*.991*g+j*1.363*f,z+i*.991*f-j*1.363*g)
 let a=get(-1,1),b=get(1,1),c=get(-1,-1),d=get(1,-1)
 o.contacts[0]=a;o.contacts[1]=b;o.contacts[2]=c;o.contacts[3]=d
 return {ground:(a+b+c+d)/4,grade:(a+b-c-d)/5.452,bank:(b+d-a-c)/3.964,twist:abs(a-b-c+d)}
}
export function reset(x,z,yaw){
 Object.assign(V,{x,z,yaw,anchor:null,v:0,side:0,vy:0,acc:0,sink:0,tilt:0,deep:0,stuck:'',steer:0,slip:0,gas:0})
 let {ground,grade,bank}=footprint()
 V.y=ground;V.pitch=Math.atan(grade);V.roll=Math.atan(bank);V.water=max(0,-ground)
}
export function rescue(home=false){
 let p=home?null:V.history.pop()
 while(p&&hypot(V.x-p.x,V.z-p.z)<6)p=V.history.pop()
 reset(...(p||[...start,0]));V.recoveries++
 V.fuel=p?max(V.fuel,18):100;V.health=p?max(V.health,62):100
 if(!p){V.history=[];V.dirt=.04}
}
const zones=new Map()
export function setup(objects){
 for(let b of objects){
  let r=b.r*max(1,b.stretch)+3
  for(let x=Math.floor((b.x-r)/10);x<=Math.floor((b.x+r)/10);x++)for(let z=Math.floor((b.z-r)/10);z<=Math.floor((b.z+r)/10);z++){
   let k=x*1000+z;if(!zones.has(k))zones.set(k,[]);zones.get(k).push(b)
  }
 }
}
export function collision(x,z){
 for(let b of zones.get(Math.floor(x/10)*1000+Math.floor(z/10))||[]){
  let dx=x-b.x,dz=(z-b.z)/b.stretch,r=b.r+.92
  if(dx*dx+dz*dz<r*r)return {dx,dz:dz/b.stretch,r}
 }
}
export function step(dt,gas,turn,brake,objects=V){
 const o=objects;if(o.stuck)return
 let {ground,grade,bank,twist}=footprint(o),speed=abs(o.v),f=sin(o.yaw),g=cos(o.yaw)
 o.wet=at(M,o.x,o.z);o.road=at(D,o.x,o.z);o.water=max(0,-ground)
 let sand=smooth(1.6,4,o.road),wet=o.wet,deep=o.water
 o.steer=mix(o.steer,turn*steerAngle/(1+.0055*speed*speed),1-Math.exp(-dt*(turn?4.9:7.6)))
 let grip=(.82-.22*sand-.39*wet)*(o.awd?1:.58)*(o.soft?1+.28*sand+.29*wet:1)
 grip*=o.lock?1.13:1-.31*clamp(twist*1.35)
 if(o.low)grip*=1.12
 // Spinning on wet soil digs the tyres in. Airing down and using low range lets the tread clear.
 let dig=wet>.53&&deep<.22&&gas&&speed<2.45&&!brake&&!o.anchor&&!o.soft&&!o.low
 o.sink=clamp(o.sink+dt*(dig?(.43+wet*.27):o.soft||o.low||o.anchor||wet<.35?-.84:-.12))
 grip*=1-.23*o.sink
 let drag=o.sink*2.41+.43+sand*(o.soft?.38:.83)+wet*(o.soft?.91:1.48)+deep*2.31
 let maxV=(o.low?5.45:o.soft?12.8:17.6)*(gas<0?.58:1)*(o.health<35?.62:1)
 let reversing=gas*o.v<-.15
 let thrust=gas*(reversing?10:min(grip*10,(o.low?7.1:5.1)*clamp(1-(speed/maxV)**2)))
 let ax=thrust-9.81*grade/hypot(1,grade)
 if(o.anchor){
  let dx=o.anchor.x-o.x,dz=o.anchor.z-o.z,l=hypot(dx,dz)
  if(l<3.1||l>36)o.anchor=null
  else{
   let forward=(dx*f-dz*g)/l,right=(dx*g+dz*f)/l
   ax+=forward*clamp(3.6-o.v*forward,0,1)*8.7
   o.yaw+=right*dt*.57
  }
 }
 let damping=drag+speed*(.064+.013*speed+.105*sand+.36*wet+.75*deep)
 if(brake)damping+=14
 else if(!gas&&!o.anchor)damping+=speed<.56?6:o.low?3.6:1.24
 let vel=o.v+ax*dt
 vel=Math.sign(vel)*max(0,abs(vel)-damping*dt)
 if(gas&&abs(vel)>maxV)vel=mix(vel,Math.sign(vel)*maxV,dt*1.9)
 let yawRate=vel*Math.tan(o.steer)/2.726*(o.lock?.76:1)
 let slide=-(9.81*bank+yawRate*vel)
 o.side+=slide*dt
 o.side=Math.sign(o.side)*max(0,abs(o.side)-dt*(grip*9+.4))
 o.side*=Math.exp(-dt*2.9)
 o.yaw+=yawRate*dt
 let x=o.x+(f*vel+g*o.side)*dt,z=o.z+(-g*vel+f*o.side)*dt
 o.damage=max(0,o.damage-dt)
 for(let j of [-1.24,0,1.24]){
  let b=collision(x+j*sin(o.yaw),z-j*cos(o.yaw))
  if(b){
   let len=hypot(b.dx,b.dz)||1
   let push=min(.24,max(.012,b.r-len+.005))
   x+=b.dx*push/len;z+=b.dz*push/len
   if((b.dx*f-b.dz*g)*vel<0){
    if(speed>4.6&&!o.damage){o.health-=min(24,(speed-3)*1.68);o.damage=1.15}
    vel*=.22
   }
   o.side*=.6;break
  }
 }
 if(max(abs(x),abs(z))>294){x=clamp(x,-294,294);z=clamp(z,-294,294);vel=0}
 o.x=x;o.z=z;o.dist+=abs(vel)*dt
 o.acc=mix(o.acc,clamp((vel-o.v)/dt,-9,8),dt*5)
 o.v=vel;o.gas=gas
 o.dirt=clamp(o.dirt+speed*dt*(.00056+wet*.012-(deep>.2?.044:0)),.04,.75)
 o.slip=gas&&!brake&&!reversing?clamp((5.3-grip*9)/4+(speed<1?.19:0)+(speed<.3?.35:0)):0
 o.spin-=(vel+gas*o.slip*3.7)*dt/.517
 let target=ground-o.sink*.093-(o.soft?.039:0)-wet*.054
 o.vy+=clamp((target-o.y)*163-o.vy*16,-15,60)*dt
 o.y+=o.vy*dt
 if(o.y<target-.149){if(o.vy< -5.8&&!o.damage){o.health-=9;o.damage=1}o.y=target-.149;o.vy=max(o.vy,0)}
 o.pitch=mix(o.pitch,Math.atan(grade)+o.acc*.006,dt*10)
 o.roll=mix(o.roll,Math.atan(bank)+yawRate*vel*.009,dt*9)
 o.deep=deep>1.04?o.deep+dt:max(0,o.deep-dt*1.2)
 o.tilt=abs(o.roll)>.827||abs(o.pitch)>1.03?o.tilt+dt:max(0,o.tilt-dt*2)
 if(speed>.2||gas||o.anchor)o.fuel=max(0,o.fuel-dt*(.024+abs(gas)*.072+speed*.007+.042*wet+(o.awd?.027:0)+(o.low?.028:0)))
 if(o.deep>3.6)o.stuck='进气口进水'
 if(o.tilt>.92)o.stuck='坡度过大，车辆侧翻'
 if(o.health<=0)o.stuck='车辆受损'
 if(!o.fuel)o.stuck='燃油耗尽'
 let last=o.history.at(-1)
 if(!deep&&wet<.4&&abs(bank)<.28&&abs(grade)<.36&&(!last||hypot(o.x-last[0],o.z-last[1])>12)){
  o.history.push([o.x,o.z,o.yaw]);if(o.history.length>48)o.history.shift()
 }
}
