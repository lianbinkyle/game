import * as T from 'three'
import {r,pick,pi,tau,sky,stones,glass,lightMap,plaster,paint} from './paint.js'
const {sin,cos,abs,max,min,exp,hypot}=Math
export const tower=-62
export function height(x,z){return 2.6-3.2*Math.tanh((z+29)/31)+.6*sin(x*.148+z*.104)+.55*cos(.13*z)+3.3*exp(-((z+64)**2+x*x)/550)}
export function road(z){return 1.65*sin(z*.117)*sin(z*pi/62)}
export const obstacles=[]
export function overlaps(x,z,pad=.36){return obstacles.find(b=>abs(x-b.x)<b.w+pad&&abs(z-b.z)<b.d+pad)}
export const glow=lightMap()
export function world(scene){
 scene.background=new T.Color(0x6ba7ce);scene.fog=new T.FogExp2(0x4b79af,.0106)
 scene.add(sky())
 scene.add(new T.HemisphereLight(0xfff4ec,0x8993df,1.57))
 let key=new T.DirectionalLight(0xffdfaa,1.81);key.position.set(-8,11,4);scene.add(key)
 let rim=new T.DirectionalLight(0x83cbff,1.75);rim.position.set(4,5,-10);scene.add(rim)
 const maps={wall:plaster(),tile:stones(true),gold:glass(),ground:stones(),glow}
 maps.wall.repeat.set(1.55,1.6);maps.tile.repeat.set(1.25,.68)
 let batches=new Map(),dummy=new T.Object3D()
 const box=new T.BoxGeometry(),ball=new T.SphereGeometry(1,7,5),leaf=new T.IcosahedronGeometry(1,0),plane=new T.PlaneGeometry(),pyr=new T.ConeGeometry(1,1,4),pole=new T.CylinderGeometry(1,1,1,8)
 function put(geo,x,y,z,w,h,d,col,map='',ax=0,ay=0,az=0){
 const tile=geo===leaf||geo===ball||geo===box?Math.floor((x+12)/24)+'/'+Math.floor((z+10)/28):''
 const id=geo.id+map+':'+tile;let batch=batches.get(id)
 if(!batch){batch={geo,map,items:[]};batches.set(id,batch)}
 dummy.position.set(x,y,z);dummy.rotation.set(ax,ay,az,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix()
 batch.items.push([dummy.matrix.clone(),new T.Color(col)])
 }
 function block(...args){put(box,...args)}
 function bloom(x,y,z,w,h,c,a=0,ax=0){put(plane,x,y,z,w,h,1,c,'glow',ax,a)}
 function ground(poolX,z,w,d,color){
 let y=height(poolX,z)
 put(plane,poolX,y+.045,z,w,d,1,color,'pool',-pi/2-Math.atan((height(poolX,z+.15)-height(poolX,z-.15))/.3),0,-Math.atan((height(poolX+.15,z)-height(poolX-.15,z))/.3))
 }
 // Model a rolling hillside with UVs fixed to world distances.
 function land(size,z0,mat,dy,scale){
 const mesh=new T.PlaneGeometry(size,size,160,160);mesh.rotateX(-pi/2);mesh.translate(0,0,z0)
 const p=mesh.attributes.position
 for(let i=0;i<p.count;i++){
 let x=p.getX(i),z=p.getZ(i)
 p.setY(i,height(x,z)+dy);mesh.attributes.uv.setXY(i,(x+.22*sin(z*.51)+.15*sin(z*1.2+x*.21))/scale,(z+.24*cos(.62*x)+.12*sin(.8*z+x*.6))/scale)
 }
 mesh.computeVertexNormals();scene.add(new T.Mesh(mesh,mat))
 }
 land(164,-32,new T.MeshLambertMaterial({map:maps.ground,color:0xf0f4ff}),0,6.3)
 land(400,-32,new T.MeshLambertMaterial({map:maps.wall,color:0x175468}),-.24,9)
 // Several ridges with broken silhouettes surround the valley.
 for(let j=0;j<3;j++){
 let geo=new T.CylinderGeometry(118+j*35,80+j*25,65,176,6,true)
 const p=geo.attributes.position
 for(let i=0;i<p.count;i++){
 let a=Math.atan2(p.getX(i),p.getZ(i)),f=(p.getY(i)+32.5)/65
 let H=12+8*j+6*sin(a*6+j)+3*cos(a*16-j)+1.35*sin(a*53+j)
 p.setY(i,-8+f*(8+H))
 }
 geo.computeVertexNormals()
 let m=maps.wall.clone();m.repeat.set(22,2)
 const obj=new T.Mesh(geo,new T.MeshBasicMaterial({map:m,color:[0x164368,0x266794,0x4986ad][j],side:T.DoubleSide,fog:false}));obj.position.z=-30;scene.add(obj)
 }
 function tree(x,z,h,slim=1){
 const y=height(x,z)-.32,tilt=r(-.08,.08)
 put(pole,x,y+h*.23,z,.1,h*.46,.1,0x142337)
 const shade=pick([0x073245,0x0d2a40,0x063643,0x16384c])
 for(let j=0;j<6;j++){
 const f=j/6,rad=(.13-.086*f)*h*slim,k=x+tilt*h*f
 put(ball,k,y+h*(.32+f*.7),z,rad,.17*h,rad,shade,'wall',0,r(0,4),tilt)
 for(let i=0;i<7;i++){
 const a=i*2.4+f
 put(leaf,k+rad*.74*cos(a),y+h*(.35+f*.7+r(-.05,.05)),z+rad*.74*sin(a),rad*.32,h*r(.09,.18),rad*.32,pick([0x0c4050,0x164c5a,0x07263a,0x256156,shade]),'wall',r(-.19,.19),a,tilt+r(-.15,.15))
 }
 }
 }
 function garden(x,z,s=1){
 const y=height(x,z)
 for(let j=0;j<9;j++){
 let a=r(-.52,.52)*s,b=r(-.55,.55)*s,h=r(.19,.49)*s
 put(ball,x+a,y+h*.38,z+b,.28*s,h,.28*s,pick([0x195447,0x306956,0x418268,0x162f41]),'wall')
 for(let k=0;k<3;k++)put(ball,x+a+r(-.16,.16),y+h*1.23+r(0,.09),z+b+r(-.15,.15),.064*s,.077*s,.06*s,pick([0xffb034,0xff763d,0xffdd67,0xe65c58,0xe69eb9]))
 }
 }
 const ink=0x111c37,edge=0x405776
 function house(x,z,w,d,h,turn=false,detail=true,church=false){
 const y=height(x,z)-.16,Y=y+h,wall=church?0xb5bfca:pick([0x6b93cb,0x5387c1,0x4576a6,0x8bacca,0x507cab,0x4f699c,0x799abb])
 obstacles.push({x,z,w:w/2+.08,d:d/2+.08})
 block(x,y+h/2-.57,z,w,h+1.14,d,wall,'wall')
 block(x,y-.11,z,w+.18,1.28,d+.16,edge,'wall')
 const W=turn?d:w,D=turn?w:d,rise=church?4.5:W*r(.285,.51),tilt=Math.atan2(rise,W*.5),l=hypot(W*.5,rise),A=turn?pi/2:0
 function local(geo,u,v,t,a,b,c,color,map='',ang=0){
 put(geo,x+cos(A)*u+sin(A)*t,Y+v,z-sin(A)*u+cos(A)*t,a,b,c,color,map,0,A,ang)
 }
 // Triangular gable and two separate overhanging tiled slopes.
 const geo=gable
 local(geo,0,0,0,W,rise,D,wall,'wall')
 for(let s of [-1,1]){
 local(box,s*W*.25,rise*.5,0,l+.56,.17,D+.68,0xccccff,'tile',-s*tilt)
 local(box,s*(W*.5+.2),-.13,0,.19,.22,D+.7,ink)
 local(box,s*W*.25,rise*.5-.04,(D/2+.33),l+.5,.17,.14,edge,'',-s*tilt)
 }
 local(box,0,rise+.08,0,.23,.2,D+.76,edge)
 if(!church){
 local(box,-W*.28,rise*.6+.32,-D*.24,.74,2.35,.68,edge,'wall')
 local(box,-W*.28,rise*.6+1.49,-D*.24,.91,.17,.84,ink)
 }
 for(let side=0;side<4;side++){
 let a=side*pi/2,L=side%2?d:w,B=(side%2?w:d)*.5,front=side===(x<0?1:3)
 if(!detail&&!front&&side!=0)continue
 function part(u,v,t,ww,hh,dd,col,m='',ang=0){put(box,x+cos(a)*u+sin(a)*(B+t),y+v,z-sin(a)*u+cos(a)*(B+t),ww,hh,dd,col,m,0,a,ang)}
 const n=max(2,Math.round(L/2.12)),floors=Math.max(1,Math.round(h/2.85))
 if(detail){
 for(let s of [-1,1])part(s*(L*.5-.12),h*.5,.045,.19,h+.6,.11,edge,'wall')
 if(floors>=2)part(0,h/floors,.045,L,.13,.16,edge)
 if(front&&!church){
 // Vines cling to the corner nearest the lane.
 for(let k=0;k<40;k++){
 const u=(L*.5-.3+.139*cos(k*.71)+.09*sin(k*1.67))*Math.sign(-x)
 const v=.56+.083*k+.06*sin(k*2.5)
 put(leaf,x+cos(a)*u+sin(a)*(B+.18),y+v,z-sin(a)*u+cos(a)*(B+.18),.135,.225,.076,[0x0a383e,0x0f5652,0x366651,0x337555][k%4],'wall',0,a,k%2?.72:-.72)
 }
 }
 }
 function window(u,v,ww,hh,extra){
 let on=r()>.16||front
 part(u,v,.06,ww+.21,hh+.22,.15,ink)
 part(u,v,.15,ww,hh,.04,on?pick([0xfff3bb,0xffdf91,0xffffff]):0x32487a,on?'gold':'')
 part(u,v,.19,.062,hh,.05,ink)
 part(u,v+hh*.12,.19,ww,.057,.05,ink)
 if(detail){
 part(u,v-hh*.5-.1,.12,ww+.38,.13,.38,edge,'wall')
 if(front&&v>2.6&&u<0&&ww>.78){
 const sill=v-hh*.5-.18
 part(u,sill,.32,ww+.26,.25,.28,0xad532e,'wall')
 part(u,sill+.09,.32,ww+.32,.06,.33,0xefa550,'wall')
 for(let k=0;k<20;k++){
 let off=u+(k/19-.5)*(ww+.12),t=B+.33+.096*sin(k*47)
 for(let j=0;j<2;j++){
 let rad=j?.055:.104
 put(leaf,x+cos(a)*off+sin(a)*t,y+sill+.21+.074*cos(k*2.19)+j*.089,z-sin(a)*off+cos(a)*t,rad,rad,rad,j?[0xff4c3b,0xffb145,0xf66149,0xffdf84][k%4]:0x226854)
 }
 }
 }
 part(u,v+hh*.5+.1,.12,ww+.35,.105,.25,edge)
 if(extra)for(let s of [-1,1]){
 part(u+s*(ww/2+.25),v,.085,.33,hh+.16,.115,0x163753,'wall')
 for(let l of [-.36,.36])part(u+s*(ww/2+.25),v+l,.15,.33,.06,.03,edge)
 }
 if(on){
 bloom(x+cos(a)*u+sin(a)*(B+.25),y+v,z-sin(a)*u+cos(a)*(B+.25),ww*3.1,hh*2.4,0x9c4e13,a)
 if(v<2.4)ground(x+cos(a)*u+sin(a)*(B+.8),z-sin(a)*u+cos(a)*(B+.8),3.3,3.3,0xb37326)
 }
 }
 }
 for(let f=0;f<floors;f++)for(let j=0;j<n;j++){
 let u=((j+.5)/n-.5)*L,v=(f+.58)*h/floors
 if(!f&&j===floorHalf(n)&&detail){
 part(u,.97,.08,1.34,2.72,.19,ink);part(u,.96,.2,1.08,2.45,.09,0x654141,'wall')
 part(u,1.84,.26,.77,.38,.045,0xffda85,'gold');part(u+.39,1,.29,.095,.11,.05,0xffc356)
 part(u,.18,.24,1.55,.22,.57,edge)
 }else window(u,v,.83,min(1.32,h/floors*.48),L/n>2&&r()>.24)
 }
 if((side%2===Number(turn))&&rise>1.7)window(0,h+rise*.38,.66,.83,false)
 }
 }
 function floorHalf(n){return Math.floor(n*.5)}
 const shape=new T.Shape();shape.moveTo(-.5,0);shape.lineTo(0,1);shape.lineTo(.5,0);shape.closePath()
 const gable=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});gable.translate(0,0,-.5)
 function lamp(x,z){
 const y=height(x,z),c=0x112037
 put(pole,x,y+1.46,z,.058,2.92,.058,c)
 for(const [v,rad,h] of [[.2,.15,.4],[.45,.1,.19],[2.69,.14,.12],[2.81,.27,.12],[3.49,.31,.08],[3.83,.056,.19]])put(pole,x,y+v,z,rad,h,rad,c)
 put(pyr,x,y+3.64,z,.48,.28,.48,c,'',0,pi/4)
 block(x,y+3.16,z,.406,.58,.41,0xfff8a2,'gold')
 for(let i of [-.21,.21])for(let j of [-.21,.21])block(x+i,y+3.16,z+j,.044,.62,.044,c)
 const sp=new T.Sprite(new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,color:0xff9c36,depthWrite:false}))
 sp.position.set(x,y+3.16,z);sp.scale.setScalar(3.35);sp.material.depthTest=true;sp.center.set(.5,.5)
 sp.position.x+=x<0?.29:-.29;sp.position.z+=.25;scene.add(sp)
 ground(x,z,10,10,0xff9928)
 }
 for(let s of [-1,1]){
 const list=[8,-2,-10.6,-18,-30,-38,-50,-58,-69,-78,-86]
 for(let i=0;i<list.length;i++){
 let z=list[i]+r(-.75,.75),d=r(5.6,6.8),w=r(5.4,7.2),offset=i===1?5.4:i===2?5.1:i>=7?6.8:r(3.85,4.6)
 const x=road(z)+s*(offset+w/2)
 house(x,z,w,d,i===1?5.65:i===2?(s>0?4.3:5.1):pick([3.38,5.43,5.75,6.2]),i%3!==2)
 garden(x-s*(w/2+.54),z+d*.4,1.25)
 if(i%2==1||i===2)lamp(x-s*(w/2+.78),z+d*.1)
 if(i===1||i===2||i===5||i===8)tree(x-s*(w/2-1.6),z-d*.62,r(6.8,10),.87)
 for(let j=0;j<Math.round(d*1.6);j++){
 let t=z+d*.5-j*.63,u=x-s*(w*.5+1.14)
 block(u,height(u,t)+.045,t,.27,.16,.59,0x7c8ba1,'wall')
 }
 }
 for(let row=0;row<4;row++){
 const x=s*(16+row*11)
 for(let j=0;j<13;j++){
 let z=14-j*8.15
 if(j==4||j==7||j==10||r()<.18)continue
 let u=x+r(-.68,.68)
 house(u,z,6.65,6.6,r(3.9,6.4),r()>.5,false)
 if(r()>.6)tree(u+s*3.85,z+3,r(6,11))
 }
 }
 for(let i=0;i<54;i++){let a=r(-1.5,1.5);tree(s*r(57,75)*cos(a),-32+sin(a)*r(64,79),r(6,15))}
 }
 // Bell tower with clock, gilded spire, arched belfry and a lit front portal.
 const z=tower,y=height(0,z)
 house(0,z-6.6,9,10,6.2,false,true,true)
 obstacles.push({x:0,z,w:1.97,d:1.97})
 function stone(v,w,h,c=0x9cb0c4){block(0,y+v,z,w,h,w,c,'wall')}
 stone(5.8,4,12.6);stone(12,4.46,.5,edge);stone(13.85,3.9,3.3)
 stone(15.66,4.46,.45,ink);stone(15.91,4.12,.18,0xffb649)
 for(let i=0;i<4;i++){
 const a=i*pi/2
 function panel(u,v,t,w,h,c,m=''){put(box,cos(a)*u+sin(a)*t,y+v,z-sin(a)*u+cos(a)*t,w,h,.115,c,m,0,a)}
 for(let s of [-1,1]){
 panel(s*1.82,6.02,2.05,.29,12.2,edge,'wall')
 panel(s*.77,13.82,1.97,1.02,2.68,ink)
 panel(s*.77,13.84,2.05,.79,2.4,0xffef8c,'gold')
 panel(s*.77,13.84,2.13,.069,2.4,ink)
 }
 for(let j=0;j<2;j++)put(new T.CircleGeometry(1,36),sin(a)*(2.07+j*.035),y+9.65,z+cos(a)*(2.07+j*.035),1.39-j*.19,1.39-j*.19,1,j?0xffed99:ink,j?'gold':'',0,a)
 for(let j=0;j<12;j++)panel(sin(j*pi/6)*.98,9.65+cos(j*pi/6)*.98,2.15,.075,.14,ink)
 panel(0,10,2.16,.1,.76,ink);panel(.28,9.65,2.16,.64,.109,ink)
 panel(0,2,2.07,2.6,4.8,ink);panel(0,2,2.15,2.26,4.51,0xffde8d,'gold');panel(0,2,2.23,.13,4.5,ink)
 bloom(sin(a)*2.32,y+2,z+cos(a)*2.32,9,10,0xffa738,a)
 bloom(sin(a)*2.28,y+13.9,z+cos(a)*2.28,7,7,0xff9c29,a)
 }
 put(pyr,0,y+20.48,z,3.3,9.15,3.3,0xabc4e6,'tile',0,pi/4)
 for(let i=0;i<4;i++){let a=i*pi/2+pi/4;put(pyr,sin(a)*2.61,y+17.23,z+cos(a)*2.61,.54,3.1,.54,0x253354,'wall',0,a)}
 put(ball,0,y+25,z,.28,.28,.28,0xffeb7d,'lit')
 block(0,y+25.94,z,.12,1.95,.12,0xffef86,'lit');block(0,y+26.15,z,1.17,.12,.12,0xffef86,'lit')
 ground(0,z+3,11,12,0xffae34)
 for(let s of [-1,1]){tree(5*s,z-2,11);lamp(3.4*s,z+4);garden(s*4,z+3,1.65)}
 for(let {geo,map,items} of batches.values()){
 let opts={map:maps[map]||null}
 if(map==='pool'||map==='glow')Object.assign(opts,{map:glow,transparent:true,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
 let mat=['pool','glow','gold','lit'].includes(map)?new T.MeshBasicMaterial(opts):new T.MeshLambertMaterial(opts)
 let mesh=new T.InstancedMesh(geo,mat,items.length)
 items.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
 scene.add(mesh)
 }
}
