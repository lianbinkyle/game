import {generate,lines,height,goals,atan2,cos,sin,hypot,clamp,round} from './world.mjs'
import {V,step,setup,collision,reset} from './drive.mjs'
import {objects,populate,landscape} from './land.mjs'
import * as T from 'three'
generate()
let scene=new T.Scene(),tex={rock:new T.Texture(),sand:new T.Texture(),sky:new T.Texture()}
landscape(scene,tex);populate(scene,tex,new T.Texture())
setup(objects)
for(let path of lines){
 let errors=path.filter(p=>collision(p.x,p.z))
 console.log('Blocked points:',errors.length,errors.slice(0,4))
}
console.log('Stations free:',goals.map(([x,z])=>!collision(x,z)))
let line=lines[0],idx=line.findIndex(p=>p.z<218)
reset(0,218,0)
V.soft=V.low=V.lock=true
let maxWater=0,near=Array(5).fill(1000),stall=0
for(let k=0;k<90*600;k++){
 let p=line[idx],x=p.x-V.x,z=p.z-V.z
 if(hypot(x,z)<5){
  idx++;if(idx===line.length)break;continue
 }
 let error=atan2(x,-z)-V.yaw
 step(1/90,1,clamp(atan2(sin(error),cos(error))*2,-1,1),false)
 maxWater=Math.max(V.water,maxWater)
 goals.slice(0,5).forEach(([x,z],i)=>near[i]=Math.min(near[i],hypot(x-V.x,z-V.z)))
 if(Math.abs(V.v)<.1)stall++;else stall=0
 if(V.stuck||stall>300||hypot(x,z)>14){console.log('interrupt',p,V.x,V.z,V.v,V.stuck,V.pitch,V.water);break}
}
console.log({idx,end:line.length,near,meters:V.dist,maxWater,fuel:V.fuel,health:V.health})
