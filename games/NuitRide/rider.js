import * as T from 'three'
import {r,pi,tau,paint} from './paint.js'
import {height,glow} from './village.js'
const {sin,cos,hypot,abs,sqrt}=Math
const weave=paint(256,256,(g,w,h)=>{
 g.fillStyle='#eeeaff';g.fillRect(0,0,w,h)
 for(let i=0;i<3400;i++){
 let x=r(0,w),y=r(0,h)
 g.strokeStyle=i%3?'#25408025':'#ffffe074';g.lineWidth=r(.4,2.5);g.beginPath();g.moveTo(x,y);g.lineTo(x+r(1,20),y+r(-3,6));g.stroke()
 }
})
const sphere=new T.SphereGeometry(1,20,14),box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,12)
const materials={},Y=new T.Vector3(0,1,0),v=new T.Vector3()
function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function model(p,geo,c,x,y,z,w=1,h=1,d=1){
 const mat=materials[c]??=new T.MeshStandardMaterial({map:weave,color:c,roughness:.78})
 const m=new T.Mesh(geo,mat);p.add(m);m.scale.set(w,h,d);m.position.set(x,y,z);return m
}
function ell(p,c,...a){return model(p,sphere,c,...a)}
function part(p,c,...a){return model(p,box,c,...a)}
function ring(p,c,x,y,z,R,t,ax=0,ay=0){
 let m=model(p,new T.TorusGeometry(R,t,8,48),c,x,y,z);m.rotation.set(ax,ay,0);return m
}
function link(m,a,b,rad){
 v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
 m.position.set(...a).addScaledVector(v,.5);m.scale.set(rad,v.length(),rad);m.quaternion.setFromUnitVectors(Y,v.normalize());return m
}
function line(p,c,rad,a,b,ratio=1){return link(model(p,ratio===1?rod:new T.CylinderGeometry(ratio,1,1,12),c,0,0,0),a,b,rad)}
export function rider(scene,second=false){
 const root=group(scene),bank=group(root),rig=group(bank,0,1),pivot=group(rig,0,-1),bike=group(pivot)
 const navy=0x101930,black=0x101222,silver=0xb2cdd6,gold=0xffac3c,brass=0xdc7730,leather=0x713422,skin=0xe69860,shirt=second?0x17b998:0x1974e7,fold=second?0x04746b:0x0a3999,lit=second?0x67f6aa:0x4fc4ff,red=second?0xa343cf:0xeb3822
 const wheels=[]
 for(let i of [-1,1]){
 let z=i*.57,w=group(bike,0,.368,z);wheels.push(w)
 ring(w,black,0,0,0,.332,.039,0,pi/2)
 ring(w,silver,0,0,0,.295,.013,0,pi/2)
 ring(w,brass,0,0,0,.311,.008,0,pi/2)
 for(let j=0;j<22;j++){let a=j*tau/22;line(w,0x889db6,.0034,[j%2?.037:-.037,0,0],[0,sin(a)*.29,cos(a)*.29])}
 line(w,silver,.036,[-.083,0,0],[.083,0,0])
 for(let s of [-1,1]){
 line(bike,gold,.021,[s*.065,.36,z],[s*.039,.836,i>0?.139:-.43])
 if(i>0)line(bike,gold,.022,[s*.06,.36,z],[s*.06,.372,.023])
 }
 }
 const crank=[0,.39,.035],seat=[0,.99,.185],fork=[0,.87,-.412]
 line(bike,brass,.039,crank,seat);line(bike,gold,.036,crank,[0,.73,-.46])
 line(bike,gold,.031,[0,.8,.135],fork);line(bike,silver,.028,[0,.72,-.465],[0,1.106,-.35])
 line(bike,silver,.024,[-.36,1.11,-.35],[.36,1.11,-.35])
 for(let s of [-1,1]){line(bike,leather,.031,[s*.36,1.11,-.35],[s*.36,1.104,-.24]);line(bike,black,.008,[.09,.36,.57],[.09,.49,.035])}
 ell(bike,leather,0,.974,.17,.133,.048,.185)
 ring(bike,silver,.084,.39,.035,.103,.015,0,pi/2)
 // Curved rear mudguard and a small ruby lamp.
 let arch=model(bike,new T.TorusGeometry(.398,.034,8,44,2.25),brass,0,.37,.57);arch.rotation.set(.46,pi/2,0)
 part(bike,navy,0,.70,.798,.118,.12,.09)
 let tail=ell(bike,red,0,.702,.85,.045,.046,.03);tail.material=new T.MeshBasicMaterial({color:0xff4023})
 let spark=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff2c0b,blending:T.AdditiveBlending,depthWrite:false}));spark.scale.setScalar(.48);spark.position.set(0,.704,.9);bike.add(spark)
 const body=group(pivot,0,1.057,.167)
 ell(body,navy,0,.005,0,.197,.128,.161)
 const torso=group(body)
 const coat=model(torso,new T.LatheGeometry([[.02,.04],[.202,.044],[.236,.09],[.21,.21],[.225,.42],[.236,.56],[.206,.63],[.12,.684],[.043,.7]].map(a=>new T.Vector2(...a)),24),shirt,0,0,0,1,1,.759)
 ell(torso,fold,0,.077,0,.233,.051,.182)
 for(let s of [-1,1]){
 line(torso,lit,.007,[s*.06,.647,.127],[s*.205,.576,.089])
 line(torso,fold,.013,[s*.19,.44,.09],[s*.12,.081,.136])
 }
 // Leather cross-body mail pouch with hand stitched gold edges.
 line(torso,leather,.025,[-.16,.66,.13],[.167,.13,.174])
 let pouch=group(torso,.12,.192,.178);pouch.rotation.z=-.13
 part(pouch,leather,0,0,0,.267,.18,.088);part(pouch,0xab5629,0,.034,.05,.28,.105,.037)
 part(pouch,0xffc363,0,-.009,.074,.045,.049,.012)
 for(let i=-5;i<=5;i++)part(pouch,gold,i*.023,.009,.071,.011,.006,.004)
 const head=group(torso,0,.68,0)
 ell(head,skin,0,.149,-.01,.15,.19,.153)
 ell(head,0x382031,0,.204,.04,.169,.173,.153)
 for(let i=0;i<13;i++){let a=i*2.4;ell(head,0x442031,.123*cos(a),.117+r(0,.04),.062+.093*sin(a),.057,.074,.057)}
 for(let s of [-1,1]){
 ell(head,skin,s*.147,.147,-.025,.025,.042,.024)
 ell(head,navy,s*.065,.16,-.145,.014,.021,.01)
 }
 const hat=group(head,0,.264,.014);hat.rotation.x=.098;hat.rotation.z=-.07
 const straw=0xffbe4d
 model(hat,new T.LatheGeometry([[.01,.183],[.123,.189],[.169,.165],[.193,.036],[.209,.01],[.284,-.016],[.37,-.033],[.407,-.024],[.408,-.009],[.374,-.013],[.283,.003],[.19,.028]].map(u=>new T.Vector2(...u)),48),straw,0,0,0)
 ell(hat,straw,0,.085,0,.193,.109,.191)
 ell(hat,0xf2ae42,0,-.006,0,.4,.022,.4)
 for(let j=0;j<12;j++)ring(hat,j%2?0xe79c3c:0xffdc79,0,.011-j*.0022,0,.222+j*.0159,.0052,pi/2)
 ring(hat,0xffdf75,0,-.015,0,.409,.008,pi/2)
 model(hat,new T.CylinderGeometry(.19,.204,.052,42),0xa02b24,0,.053,0)
 ring(hat,gold,0,.081,0,.189,.005,pi/2)
 for(let j=0;j<5;j++)ring(hat,0xebad45,0,.09+j*.017,0,.188-j*.0047,.004,pi/2)
 ell(head,red,0,.006,0,.197,.072,.196);ell(head,0xff5424,-.115,.008,.134,.073,.061,.066)
 const tails=[]
 for(let j=0;j<2;j++){
 let seg=group(head,-.119,.005,.143)
 let chain=[]
 for(let i=0;i<10;i++){
 let node=group(seg,0,0,i?.078:0)
 part(node,j?0xbf241c:i===8?gold:red,0,0,.04,(j?.061:.102)*(1-.032*i),.02,.089)
 chain.push(node);seg=node
 }
 tails.push(chain)
 }
 const limbs=[]
 for(let s of [-1,1]){
 let a=[s*.19,.56,0],b=[s*.301,.32,0]
 limbs.push({s,upper:line(pivot,shirt,.102,a,b,.82),elbow:ell(pivot,shirt,0,0,0,.084,.083,.084),lower:line(pivot,shirt,.084,b,a,.68),hand:ell(pivot,leather,0,0,0,.064,.064,.074),
 thigh:line(pivot,0x253359,.103,a,b,.798),knee:ell(pivot,0x253359,0,0,0,.084,.085,.087),calf:line(pivot,navy,.083,b,a,.7),shoe:ell(pivot,0x8d4526,0,0,0,.078,.066,.148),sole:ell(pivot,0xeaad6a,0,0,0,.08,.028,.15),pedal:part(bike,black,0,0,0,.14,.034,.106),crank:line(bike,silver,.02,a,b)})
 }
 const shadow=new T.Mesh(new T.PlaneGeometry(2.6,4.4),new T.MeshBasicMaterial({map:glow,transparent:true,color:0x02031f,depthWrite:false}))
 scene.add(shadow)
 const parked=bike.clone()
 for(let l of limbs){
 const s=l.s,foot=[s*.143,.39+s*.17,.035]
 parked.children[bike.children.indexOf(l.pedal)].position.set(...foot)
 link(parked.children[bike.children.indexOf(l.crank)],[s*.098,.39,.035],[s*.098,foot[1],foot[2]],.019)
 }
 scene.add(parked);parked.visible=false
 const trailPos=new Float32Array(54*3),trailGeo=new T.BufferGeometry()
 const trailAttr=new T.BufferAttribute(trailPos,3)
 trailGeo.setAttribute('position',trailAttr)
 const trail=new T.Points(trailGeo,new T.PointsMaterial({color:second?0x84fff2:0xffda65,map:glow,blending:T.AdditiveBlending,size:.116,transparent:true,depthWrite:false}))
 trail.frustumCulled=false;trail.visible=false;scene.add(trail)
 let wasWalking=false
 function animate(p,t){
 const {x,z,angle,speed,phase,walk,alt,turn}=p,spin=p.trick
 const ground=height(x,z),moving=Math.min(1,speed*.55),slope=Math.atan(height(x-.5*sin(angle),z-.5*cos(angle))-height(x+.5*sin(angle),z+.5*cos(angle)))
 root.position.set(x,ground+alt+.016,z);root.rotation.y=angle
 shadow.position.set(x,ground+.039,z);shadow.rotation.set(-pi/2+slope,angle,Math.atan(height(x+.5*cos(angle),z-.5*sin(angle))-height(x-.5*cos(angle),z+.5*sin(angle))),'YXZ')
 shadow.material.opacity=.96/(1+alt*.73)
 bank.rotation.z=turn*moving*(p.fly?.45:.23)
 bank.rotation.x=slope/(1+alt)+Math.sin(spin*pi)*.26
 rig.rotation.x=spin*tau
 for(let w of wheels)w.rotation.x=-p.dist/.368
 bike.visible=!walk
 if(walk&&!wasWalking){
 const u=x+.76*cos(angle),v=z-.76*sin(angle)
 parked.position.set(u,height(u,v)+.02,v)
 parked.rotation.set(slope,angle-.21,-.13,'YXZ')
 }
 wasWalking=walk
 parked.visible=walk
 trail.visible=p.fly&&alt>1
 if(trail.visible){
 for(let i=0;i<54;i++){
 const f=(t*1.42+i*.618)%1,s=i%2?1:-1
 const u=s*(.15+f*.43+.14*sin(i*87+t*4)),v=.64+f*(.79+.24*speed)
 trailAttr.setXYZ(i,x+u*cos(angle)+v*sin(angle),ground+alt+.34+f*.48*cos(i*17+t*2),z-u*sin(angle)+v*cos(angle))
 }
 trailAttr.needsUpdate=true
 }
 let bob=walk?abs(sin(phase))*.05*moving:.012*sin(phase*2)*moving
 body.position.set(.022*sin(phase)*moving,1.057+bob,walk?0:.167)
 torso.rotation.x=walk?-.074:-.53+.026*sin(t*2)
 head.rotation.x=walk?.04:.41;head.rotation.y=turn*.23
 tails.forEach((chain,j)=>chain.forEach((o,i)=>{
 o.rotation.x=i?.094*cos(i*.77-t*7+j):.2+.78*(1-speed/16)+j*.135
 o.rotation.y=i?.074*sin(t*5-i*.63+j):-.54-j*.36
 o.rotation.z=.13*sin(t*4-i*.44)
 }))
 for(let l of limbs){
 let s=l.s,q=phase+(s>0?pi:0),u=sin(q),b=cos(q),x=s*.143
 let pedal=[x,.39+b*.17,.035-u*.17]
 l.pedal.position.set(...pedal);link(l.crank,[s*.098,.39,.035],[s*.098,pedal[1],pedal[2]],.019)
 let foot=walk?[x,.123+max0(b)*.21*moving,-.364*u*moving]:[x,pedal[1]+.102,pedal[2]+.064]
 let hip=[s*.119,body.position.y,body.position.z],dy=foot[1]-hip[1],dz=foot[2]-hip[2],D=hypot(dy,dz),bend=sqrt(max0(.47**2-D*D*.25))
 let knee=[s*.166,hip[1]+dy*.5-dz/D*bend,hip[2]+dz*.5+dy/D*bend]
 link(l.thigh,hip,knee,.104);link(l.calf,knee,foot,.081);l.knee.position.set(...knee)
 l.shoe.position.set(x,foot[1]-.02,foot[2]-.05);l.sole.position.set(x,foot[1]-.066,foot[2]-.05)
 let shoulder=[s*.203+body.position.x,body.position.y+.54*cos(torso.rotation.x),body.position.z+.54*sin(torso.rotation.x)]
 let hand=walk?[s*.278,1.012,u*.36*moving]:[s*.361,1.127,-.281]
 let elbow=walk?[s*.302,1.266,.102+u*.21*moving]:[s*.374,1.334,.015]
 link(l.upper,shoulder,elbow,.106);link(l.lower,elbow,hand,.084);l.elbow.position.set(...elbow);l.hand.position.set(...hand)
 }
 }
 return {root,animate,shadow,parked,trail}
}
function max0(n){return Math.max(0,n)}
